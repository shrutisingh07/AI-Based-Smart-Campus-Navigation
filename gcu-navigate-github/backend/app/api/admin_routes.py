from collections import Counter
from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile, status
from sqlalchemy.orm import Session

from app.authentication.security import require_admin
from app.database.session import get_db
from app.models.models import CampusLocation, CampusPath, User
from app.schemas.schemas import (
    DatasetImportConfirmRequest,
    LocationCreate,
    LocationUpdate,
    PathCreate,
    PathUpdate,
)
from app.services.dataset_service import (
    export_workbook_bytes,
    serialize_location,
    validate_and_preview_upload,
)

router = APIRouter(prefix="/api/admin", tags=["Administrator"])


@router.get("/stats")
def get_admin_stats(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    locations = db.query(CampusLocation).all()
    paths = db.query(CampusPath).all()

    with_coords = [l for l in locations if l.latitude is not None and l.longitude is not None]
    pending_coords = [l for l in locations if l.latitude is None or l.longitude is None]
    verified_paths = [p for p in paths if p.survey_status == "Verified" and p.distance_m and p.distance_m > 0]
    pending_paths = [p for p in paths if p.survey_status != "Verified" or not p.distance_m]

    coord_pairs = Counter((round(l.latitude, 6), round(l.longitude, 6)) for l in with_coords)
    shared_pin_count = sum(cnt for cnt in coord_pairs.values() if cnt > 1)
    status_counts = Counter(l.coordinate_status for l in locations)

    validation_issues = []
    if len(pending_coords) > 0:
        validation_issues.append(f"{len(pending_coords)} signboard locations are awaiting GPS coordinates.")
    if shared_pin_count > 0:
        validation_issues.append(f"{shared_pin_count} locations share identical GPS pins (marked for verification).")
    if len(verified_paths) == 0:
        validation_issues.append("0 pedestrian paths are marked Verified yet; field distance survey is required.")

    return {
        "total_locations": len(locations),
        "with_coordinates": len(with_coords),
        "pending_coordinates": len(pending_coords),
        "total_paths": len(paths),
        "verified_paths": len(verified_paths),
        "pending_paths": len(pending_paths),
        "shared_pin_locations": shared_pin_count,
        "coordinate_status_breakdown": dict(status_counts),
        "dataset_validation_status": "Ready (Partial Survey)" if len(verified_paths) == 0 or len(pending_coords) > 0 else "Fully Verified",
        "validation_issues": validation_issues,
    }


@router.post("/locations", status_code=status.HTTP_201_CREATED)
def create_location(
    payload: LocationCreate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    existing = db.query(CampusLocation).filter(CampusLocation.location_id == payload.location_id).first()
    if existing:
        raise HTTPException(status_code=409, detail=f"Location_ID '{payload.location_id}' already exists.")
    if (payload.latitude is None) != (payload.longitude is None):
        raise HTTPException(status_code=400, detail="Both latitude and longitude must be provided together.")

    loc = CampusLocation(**payload.model_dump())
    db.add(loc)
    db.commit()
    db.refresh(loc)
    return serialize_location(loc)


@router.put("/locations/{location_id}")
def update_location(
    location_id: str,
    payload: LocationUpdate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    loc = db.query(CampusLocation).filter(CampusLocation.location_id == location_id).first()
    if not loc:
        raise HTTPException(status_code=404, detail=f"Location '{location_id}' not found.")

    updates = payload.model_dump(exclude_unset=True)
    new_lat = updates.get("latitude", loc.latitude)
    new_lon = updates.get("longitude", loc.longitude)
    if (new_lat is None) != (new_lon is None):
        raise HTTPException(status_code=400, detail="Both latitude and longitude must be provided together.")
    if new_lat is not None and not (-90.0 <= new_lat <= 90.0):
        raise HTTPException(status_code=400, detail="Latitude must be between -90 and 90.")
    if new_lon is not None and not (-180.0 <= new_lon <= 180.0):
        raise HTTPException(status_code=400, detail="Longitude must be between -180 and 180.")

    for key, val in updates.items():
        setattr(loc, key, val)

    # Keep path cached names in sync if location_name changed
    if "location_name" in updates:
        db.query(CampusPath).filter(CampusPath.from_location_id == location_id).update(
            {"from_location_name": loc.location_name}
        )
        db.query(CampusPath).filter(CampusPath.to_location_id == location_id).update(
            {"to_location_name": loc.location_name}
        )

    db.commit()
    db.refresh(loc)
    return serialize_location(loc)


@router.delete("/locations/{location_id}")
def delete_location(
    location_id: str,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    loc = db.query(CampusLocation).filter(CampusLocation.location_id == location_id).first()
    if not loc:
        raise HTTPException(status_code=404, detail=f"Location '{location_id}' not found.")
    db.query(CampusPath).filter(
        (CampusPath.from_location_id == location_id) | (CampusPath.to_location_id == location_id)
    ).delete(synchronize_session=False)
    db.delete(loc)
    db.commit()
    return {"message": f"Location '{location_id}' and connected path entries deleted."}


@router.post("/paths", status_code=status.HTTP_201_CREATED)
def create_path(
    payload: PathCreate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    if payload.from_location_id == payload.to_location_id:
        raise HTTPException(status_code=400, detail="From and To locations must be different.")
    if db.query(CampusPath).filter(CampusPath.path_id == payload.path_id).first():
        raise HTTPException(status_code=409, detail=f"Path_ID '{payload.path_id}' already exists.")

    from_loc = db.query(CampusLocation).filter(CampusLocation.location_id == payload.from_location_id).first()
    to_loc = db.query(CampusLocation).filter(CampusLocation.location_id == payload.to_location_id).first()
    if not from_loc or not to_loc:
        raise HTTPException(status_code=404, detail="Both From_Location_ID and To_Location_ID must exist.")

    if payload.survey_status == "Verified" and (payload.distance_m is None or payload.distance_m <= 0):
        raise HTTPException(status_code=400, detail="A Verified path must have a positive Distance_m.")

    walk_time = payload.estimated_walking_time_min
    if walk_time is None and payload.survey_status == "Verified" and payload.distance_m:
        walk_time = round(payload.distance_m / 78.0, 2)

    path = CampusPath(
        path_id=payload.path_id,
        from_location_id=from_loc.location_id,
        from_location_name=from_loc.location_name,
        to_location_id=to_loc.location_id,
        to_location_name=to_loc.location_name,
        distance_m=payload.distance_m,
        path_type=payload.path_type,
        bidirectional=payload.bidirectional,
        accessible=payload.accessible,
        estimated_walking_time_min=walk_time,
        survey_status=payload.survey_status,
        notes=payload.notes or "",
    )
    db.add(path)
    db.commit()
    db.refresh(path)
    return path


@router.put("/paths/{path_id}")
def update_path(
    path_id: str,
    payload: PathUpdate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    path = db.query(CampusPath).filter(CampusPath.path_id == path_id).first()
    if not path:
        raise HTTPException(status_code=404, detail=f"Path '{path_id}' not found.")

    updates = payload.model_dump(exclude_unset=True)
    new_status = updates.get("survey_status", path.survey_status)
    new_dist = updates.get("distance_m", path.distance_m)
    if new_status == "Verified" and (new_dist is None or new_dist <= 0):
        raise HTTPException(status_code=400, detail="Cannot mark path Verified without a positive Distance_m.")

    if "from_location_id" in updates:
        fl = db.query(CampusLocation).filter(CampusLocation.location_id == updates["from_location_id"]).first()
        if not fl:
            raise HTTPException(status_code=404, detail="From_Location_ID not found.")
        path.from_location_name = fl.location_name
    if "to_location_id" in updates:
        tl = db.query(CampusLocation).filter(CampusLocation.location_id == updates["to_location_id"]).first()
        if not tl:
            raise HTTPException(status_code=404, detail="To_Location_ID not found.")
        path.to_location_name = tl.location_name

    for k, v in updates.items():
        setattr(path, k, v)

    if path.survey_status == "Verified" and path.estimated_walking_time_min is None and path.distance_m:
        path.estimated_walking_time_min = round(path.distance_m / 78.0, 2)

    db.commit()
    db.refresh(path)
    return path


@router.delete("/paths/{path_id}")
def delete_path(
    path_id: str,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    path = db.query(CampusPath).filter(CampusPath.path_id == path_id).first()
    if not path:
        raise HTTPException(status_code=404, detail=f"Path '{path_id}' not found.")
    db.delete(path)
    db.commit()
    return {"message": f"Path '{path_id}' deleted."}


@router.post("/dataset/preview")
async def preview_dataset_import(
    file: UploadFile = File(...),
    admin: User = Depends(require_admin),
):
    content = await file.read()
    try:
        return validate_and_preview_upload(content, file.filename or "upload.xlsx")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Failed to parse uploaded dataset: {exc}")


@router.post("/dataset/confirm")
def confirm_dataset_import(
    payload: DatasetImportConfirmRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    if payload.replace_existing:
        if payload.sheet_type in ("paths", "workbook"):
            db.query(CampusPath).delete()
        if payload.sheet_type in ("locations", "workbook"):
            db.query(CampusPath).delete()
            db.query(CampusLocation).delete()
        db.flush()

    loc_upserted = 0
    for row in payload.locations:
        lid = row["location_id"]
        existing = db.query(CampusLocation).filter(CampusLocation.location_id == lid).first()
        if existing:
            for k, v in row.items():
                setattr(existing, k, v)
        else:
            db.add(CampusLocation(**row))
        loc_upserted += 1

    db.flush()
    all_locs = {l.location_id: l.location_name for l in db.query(CampusLocation).all()}

    path_upserted = 0
    for row in payload.paths:
        pid = row["path_id"]
        if row["from_location_id"] not in all_locs or row["to_location_id"] not in all_locs:
            raise HTTPException(
                status_code=400,
                detail=f"Path '{pid}' references unknown Location_ID ({row['from_location_id']} -> {row['to_location_id']}).",
            )
        row["from_location_name"] = row.get("from_location_name") or all_locs[row["from_location_id"]]
        row["to_location_name"] = row.get("to_location_name") or all_locs[row["to_location_id"]]
        existing = db.query(CampusPath).filter(CampusPath.path_id == pid).first()
        if existing:
            for k, v in row.items():
                setattr(existing, k, v)
        else:
            db.add(CampusPath(**row))
        path_upserted += 1

    db.commit()
    return {
        "message": "Dataset imported and persisted successfully.",
        "locations_processed": loc_upserted,
        "paths_processed": path_upserted,
    }


@router.get("/dataset/export")
def export_dataset(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    xlsx_bytes = export_workbook_bytes(db)
    return Response(
        content=xlsx_bytes,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": 'attachment; filename="gcu_campus_dataset.xlsx"'},
    )
