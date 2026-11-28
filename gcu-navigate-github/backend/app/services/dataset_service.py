import io
import math
from typing import Any, Optional
import pandas as pd
from sqlalchemy.orm import Session

from app.config import DATASET_DIR
from app.models.models import CampusLocation, CampusPath

DASHBOARD_CATEGORIES = [
    "Academic Blocks",
    "Departments",
    "Laboratories",
    "Libraries",
    "Restrooms",
    "Administrative Offices",
    "Food and Dining",
    "Hostels",
    "Sports Facilities",
    "Other Campus Facilities",
]

LOCATION_REQUIRED_COLUMNS = [
    "Location_ID",
    "Signboard_No",
    "Location_Name",
    "Category",
    "Subcategory",
    "Building_Block",
    "Floor",
    "Room_Number",
    "Latitude",
    "Longitude",
    "Coordinate_Source",
    "Coordinate_Status",
    "Notes",
]

PATH_REQUIRED_COLUMNS = [
    "Path_ID",
    "From_Location_ID",
    "From_Location_Name",
    "To_Location_ID",
    "To_Location_Name",
    "Distance_m",
    "Path_Type",
    "Bidirectional",
    "Accessible",
    "Estimated_Walking_Time_min",
    "Survey_Status",
    "Notes",
]


def map_dashboard_category(category: str, subcategory: str = "", name: str = "") -> str:
    """Map raw Excel dataset categories onto the 10 standardized Student Dashboard groups."""
    cat = (category or "").strip().lower()
    sub = (subcategory or "").strip().lower()
    nm = (name or "").strip().lower()

    if "restroom" in cat or "washroom" in nm or "restroom" in sub:
        return "Restrooms"
    if "library" in sub or "library" in nm:
        return "Libraries"
    if "laboratory" in cat or "lab" in sub or "laboratory" in nm:
        return "Laboratories"
    if "academic department" in cat or "department" in nm:
        return "Departments"
    if cat.startswith("building"):
        return "Academic Blocks"
    if "administrative" in cat or "office" in sub or "directorate" in nm:
        return "Administrative Offices"
    if "food" in cat or "dining" in cat or "restaurant" in sub or "food court" in nm:
        return "Food and Dining"
    if "accommodation" in cat or "hostel" in sub or "hostel" in nm:
        return "Hostels"
    if "sports" in cat or "court" in nm or "ground" in nm or "gym" in nm:
        return "Sports Facilities"
    return "Other Campus Facilities"


def _clean_str(val: Any) -> str:
    if val is None:
        return ""
    if isinstance(val, float) and math.isnan(val):
        return ""
    s = str(val).strip()
    return "" if s.lower() == "nan" else s


def _clean_int(val: Any) -> Optional[int]:
    if val is None:
        return None
    if isinstance(val, float) and math.isnan(val):
        return None
    s = str(val).strip()
    if not s or s.lower() == "nan":
        return None
    try:
        return int(float(s))
    except (ValueError, TypeError):
        return None


def _clean_float(val: Any) -> Optional[float]:
    if val is None:
        return None
    if isinstance(val, float) and math.isnan(val):
        return None
    s = str(val).strip()
    if not s or s.lower() == "nan":
        return None
    try:
        return float(s)
    except (ValueError, TypeError):
        return None


def _clean_bool(val: Any, default: bool = True) -> bool:
    if val is None or (isinstance(val, float) and math.isnan(val)):
        return default
    if isinstance(val, bool):
        return val
    s = str(val).strip().lower()
    if s in ("true", "1", "yes", "y"):
        return True
    if s in ("false", "0", "no", "n"):
        return False
    return default


def serialize_location(loc: CampusLocation) -> dict:
    has_coords = loc.latitude is not None and loc.longitude is not None
    return {
        "id": loc.id,
        "location_id": loc.location_id,
        "signboard_no": loc.signboard_no,
        "location_name": loc.location_name,
        "category": loc.category,
        "subcategory": loc.subcategory or "",
        "building_block": loc.building_block or "",
        "floor": loc.floor or "",
        "room_number": loc.room_number or "",
        "latitude": loc.latitude,
        "longitude": loc.longitude,
        "coordinate_source": loc.coordinate_source or "",
        "coordinate_status": loc.coordinate_status or "Coordinate pending",
        "notes": loc.notes or "",
        "dashboard_category": map_dashboard_category(loc.category, loc.subcategory or "", loc.location_name),
        "has_coordinates": has_coords,
        "updated_at": loc.updated_at,
    }


def seed_initial_dataset(db: Session) -> dict:
    """Seed database from dataset/campus_locations.xlsx if tables are currently empty."""
    existing_loc_count = db.query(CampusLocation).count()
    existing_path_count = db.query(CampusPath).count()
    if existing_loc_count > 0:
        return {"seeded": False, "locations": existing_loc_count, "paths": existing_path_count}

    xlsx_path = DATASET_DIR / "campus_locations.xlsx"
    if not xlsx_path.exists():
        xlsx_path = DATASET_DIR / "original_campus_locations.xlsx"
    if not xlsx_path.exists():
        return {"seeded": False, "locations": 0, "paths": 0, "error": "Dataset workbook not found"}

    xl = pd.ExcelFile(xlsx_path)
    loc_sheet = "Campus_Locations" if "Campus_Locations" in xl.sheet_names else xl.sheet_names[0]
    df_loc = pd.read_excel(xl, sheet_name=loc_sheet)

    inserted_locs = 0
    for _, row in df_loc.iterrows():
        loc_id = _clean_str(row.get("Location_ID"))
        if not loc_id:
            continue
        loc = CampusLocation(
            location_id=loc_id,
            signboard_no=_clean_int(row.get("Signboard_No")),
            location_name=_clean_str(row.get("Location_Name")),
            category=_clean_str(row.get("Category")) or "Other",
            subcategory=_clean_str(row.get("Subcategory")),
            building_block=_clean_str(row.get("Building_Block")),
            floor=_clean_str(row.get("Floor")),
            room_number=_clean_str(row.get("Room_Number")),
            latitude=_clean_float(row.get("Latitude")),
            longitude=_clean_float(row.get("Longitude")),
            coordinate_source=_clean_str(row.get("Coordinate_Source")),
            coordinate_status=_clean_str(row.get("Coordinate_Status")) or "Coordinate pending",
            notes=_clean_str(row.get("Notes")),
        )
        db.add(loc)
        inserted_locs += 1

    db.flush()

    inserted_paths = 0
    if "Campus_Paths" in xl.sheet_names:
        df_paths = pd.read_excel(xl, sheet_name="Campus_Paths")
        for _, row in df_paths.iterrows():
            path_id = _clean_str(row.get("Path_ID"))
            from_id = _clean_str(row.get("From_Location_ID"))
            to_id = _clean_str(row.get("To_Location_ID"))
            if not path_id or not from_id or not to_id:
                continue
            status_val = _clean_str(row.get("Survey_Status")) or "Pending"
            if status_val not in ("Verified", "Pending"):
                status_val = "Pending"
            path = CampusPath(
                path_id=path_id,
                from_location_id=from_id,
                from_location_name=_clean_str(row.get("From_Location_Name")),
                to_location_id=to_id,
                to_location_name=_clean_str(row.get("To_Location_Name")),
                distance_m=_clean_float(row.get("Distance_m")),
                path_type=_clean_str(row.get("Path_Type")) or "Walkway",
                bidirectional=_clean_bool(row.get("Bidirectional"), True),
                accessible=_clean_bool(row.get("Accessible"), True),
                estimated_walking_time_min=_clean_float(row.get("Estimated_Walking_Time_min")),
                survey_status=status_val,
                notes=_clean_str(row.get("Notes")),
            )
            db.add(path)
            inserted_paths += 1

    db.commit()
    return {"seeded": True, "locations": inserted_locs, "paths": inserted_paths}


def validate_and_preview_upload(file_bytes: bytes, filename: str) -> dict:
    """Validate uploaded Excel (.xlsx) or CSV (.csv) dataset without persisting yet."""
    lower = filename.lower()
    errors: list[str] = []
    warnings: list[str] = []
    locations_preview: list[dict[str, Any]] = []
    paths_preview: list[dict[str, Any]] = []
    sheet_type = "locations"

    if lower.endswith(".xlsx") or lower.endswith(".xls"):
        xl = pd.ExcelFile(io.BytesIO(file_bytes))
        has_loc = "Campus_Locations" in xl.sheet_names
        has_path = "Campus_Paths" in xl.sheet_names
        if has_loc and has_path:
            sheet_type = "workbook"
            df_loc = pd.read_excel(xl, sheet_name="Campus_Locations")
            df_path = pd.read_excel(xl, sheet_name="Campus_Paths")
            locations_preview, loc_err, loc_warn = _validate_locations_df(df_loc)
            paths_preview, path_err, path_warn = _validate_paths_df(df_path)
            errors.extend(loc_err + path_err)
            warnings.extend(loc_warn + path_warn)
        elif has_path and not has_loc:
            sheet_type = "paths"
            df_path = pd.read_excel(xl, sheet_name="Campus_Paths")
            paths_preview, path_err, path_warn = _validate_paths_df(df_path)
            errors.extend(path_err)
            warnings.extend(path_warn)
        else:
            df = pd.read_excel(xl, sheet_name=xl.sheet_names[0])
            if "Path_ID" in df.columns and "From_Location_ID" in df.columns:
                sheet_type = "paths"
                paths_preview, path_err, path_warn = _validate_paths_df(df)
                errors.extend(path_err)
                warnings.extend(path_warn)
            else:
                sheet_type = "locations"
                locations_preview, loc_err, loc_warn = _validate_locations_df(df)
                errors.extend(loc_err)
                warnings.extend(loc_warn)
    elif lower.endswith(".csv"):
        df = pd.read_csv(io.BytesIO(file_bytes))
        if "Path_ID" in df.columns and "From_Location_ID" in df.columns:
            sheet_type = "paths"
            paths_preview, path_err, path_warn = _validate_paths_df(df)
            errors.extend(path_err)
            warnings.extend(path_warn)
        else:
            sheet_type = "locations"
            locations_preview, loc_err, loc_warn = _validate_locations_df(df)
            errors.extend(loc_err)
            warnings.extend(loc_warn)
    else:
        raise ValueError("Unsupported file format. Please upload .xlsx or .csv.")

    return {
        "sheet_type": sheet_type,
        "valid": len(errors) == 0,
        "errors": errors,
        "warnings": warnings,
        "locations_count": len(locations_preview),
        "paths_count": len(paths_preview),
        "locations": locations_preview,
        "paths": paths_preview,
    }


def _validate_locations_df(df: pd.DataFrame) -> tuple[list[dict], list[str], list[str]]:
    errors: list[str] = []
    warnings: list[str] = []
    missing_cols = [c for c in ["Location_ID", "Location_Name", "Category"] if c not in df.columns]
    if missing_cols:
        errors.append(f"Campus_Locations missing required columns: {', '.join(missing_cols)}")
        return [], errors, warnings

    extra_missing = [c for c in LOCATION_REQUIRED_COLUMNS if c not in df.columns]
    if extra_missing:
        warnings.append(f"Optional standard columns absent (will default empty): {', '.join(extra_missing)}")

    seen_ids: set[str] = set()
    rows: list[dict] = []
    for idx, row in df.iterrows():
        row_num = idx + 2
        loc_id = _clean_str(row.get("Location_ID"))
        loc_name = _clean_str(row.get("Location_Name"))
        category = _clean_str(row.get("Category"))

        if not loc_id:
            errors.append(f"Row {row_num}: Missing Location_ID")
            continue
        if loc_id in seen_ids:
            errors.append(f"Row {row_num}: Duplicate Location_ID '{loc_id}'")
            continue
        seen_ids.add(loc_id)

        if not loc_name:
            errors.append(f"Row {row_num} ({loc_id}): Missing Location_Name")
        if not category:
            warnings.append(f"Row {row_num} ({loc_id}): Missing Category (defaulted to 'Other')")
            category = "Other"

        lat = _clean_float(row.get("Latitude"))
        lon = _clean_float(row.get("Longitude"))
        if (lat is None) != (lon is None):
            errors.append(f"Row {row_num} ({loc_id}): Partial coordinates (both Latitude and Longitude required together)")
        if lat is not None and not (-90.0 <= lat <= 90.0):
            errors.append(f"Row {row_num} ({loc_id}): Invalid Latitude {lat}")
        if lon is not None and not (-180.0 <= lon <= 180.0):
            errors.append(f"Row {row_num} ({loc_id}): Invalid Longitude {lon}")
        if lat is not None and lon is not None:
            # GCU Bengaluru campus is near 13.025 N, 77.707 E
            if not (12.90 <= lat <= 13.15 and 77.55 <= lon <= 77.85):
                warnings.append(f"Row {row_num} ({loc_id}): Coordinates ({lat}, {lon}) appear outside GCU Bengaluru vicinity")

        coord_status = _clean_str(row.get("Coordinate_Status")) or ("Provided" if lat is not None else "Coordinate pending")
        rows.append({
            "location_id": loc_id,
            "signboard_no": _clean_int(row.get("Signboard_No")),
            "location_name": loc_name,
            "category": category,
            "subcategory": _clean_str(row.get("Subcategory")),
            "building_block": _clean_str(row.get("Building_Block")),
            "floor": _clean_str(row.get("Floor")),
            "room_number": _clean_str(row.get("Room_Number")),
            "latitude": lat,
            "longitude": lon,
            "coordinate_source": _clean_str(row.get("Coordinate_Source")),
            "coordinate_status": coord_status,
            "notes": _clean_str(row.get("Notes")),
        })

    return rows, errors, warnings


def _validate_paths_df(df: pd.DataFrame) -> tuple[list[dict], list[str], list[str]]:
    errors: list[str] = []
    warnings: list[str] = []
    missing_cols = [c for c in ["Path_ID", "From_Location_ID", "To_Location_ID"] if c not in df.columns]
    if missing_cols:
        errors.append(f"Campus_Paths missing required columns: {', '.join(missing_cols)}")
        return [], errors, warnings

    seen_ids: set[str] = set()
    rows: list[dict] = []
    for idx, row in df.iterrows():
        row_num = idx + 2
        pid = _clean_str(row.get("Path_ID"))
        from_id = _clean_str(row.get("From_Location_ID"))
        to_id = _clean_str(row.get("To_Location_ID"))

        if not pid:
            errors.append(f"Path row {row_num}: Missing Path_ID")
            continue
        if pid in seen_ids:
            errors.append(f"Path row {row_num}: Duplicate Path_ID '{pid}'")
            continue
        seen_ids.add(pid)

        if not from_id or not to_id:
            errors.append(f"Path row {row_num} ({pid}): Missing From_Location_ID or To_Location_ID")
        if from_id == to_id:
            errors.append(f"Path row {row_num} ({pid}): Self-loop detected ({from_id} -> {to_id})")

        dist = _clean_float(row.get("Distance_m"))
        if dist is not None and dist < 0:
            errors.append(f"Path row {row_num} ({pid}): Negative distance ({dist}) is disallowed for walking paths")

        status = _clean_str(row.get("Survey_Status")) or "Pending"
        if status == "Verified" and (dist is None or dist <= 0):
            errors.append(f"Path row {row_num} ({pid}): Verified path must have a positive Distance_m")

        rows.append({
            "path_id": pid,
            "from_location_id": from_id,
            "from_location_name": _clean_str(row.get("From_Location_Name")),
            "to_location_id": to_id,
            "to_location_name": _clean_str(row.get("To_Location_Name")),
            "distance_m": dist,
            "path_type": _clean_str(row.get("Path_Type")) or "Walkway",
            "bidirectional": _clean_bool(row.get("Bidirectional"), True),
            "accessible": _clean_bool(row.get("Accessible"), True),
            "estimated_walking_time_min": _clean_float(row.get("Estimated_Walking_Time_min")),
            "survey_status": "Verified" if status == "Verified" else "Pending",
            "notes": _clean_str(row.get("Notes")),
        })

    return rows, errors, warnings


def export_workbook_bytes(db: Session) -> bytes:
    """Export current Campus_Locations and Campus_Paths from DB to a 2-sheet Excel workbook."""
    locs = db.query(CampusLocation).order_by(CampusLocation.location_id).all()
    paths = db.query(CampusPath).order_by(CampusPath.path_id).all()

    loc_records = [
        {
            "Location_ID": l.location_id,
            "Signboard_No": l.signboard_no,
            "Location_Name": l.location_name,
            "Category": l.category,
            "Subcategory": l.subcategory or "",
            "Building_Block": l.building_block or "",
            "Floor": l.floor or "",
            "Room_Number": l.room_number or "",
            "Latitude": l.latitude,
            "Longitude": l.longitude,
            "Coordinate_Source": l.coordinate_source or "",
            "Coordinate_Status": l.coordinate_status or "",
            "Notes": l.notes or "",
        }
        for l in locs
    ]

    path_records = [
        {
            "Path_ID": p.path_id,
            "From_Location_ID": p.from_location_id,
            "From_Location_Name": p.from_location_name,
            "To_Location_ID": p.to_location_id,
            "To_Location_Name": p.to_location_name,
            "Distance_m": p.distance_m,
            "Path_Type": p.path_type,
            "Bidirectional": p.bidirectional,
            "Accessible": p.accessible,
            "Estimated_Walking_Time_min": p.estimated_walking_time_min,
            "Survey_Status": p.survey_status,
            "Notes": p.notes or "",
        }
        for p in paths
    ]

    df_loc = pd.DataFrame(loc_records, columns=LOCATION_REQUIRED_COLUMNS)
    df_path = pd.DataFrame(path_records, columns=PATH_REQUIRED_COLUMNS)

    buf = io.BytesIO()
    with pd.ExcelWriter(buf, engine="openpyxl") as writer:
        df_loc.to_excel(writer, sheet_name="Campus_Locations", index=False)
        df_path.to_excel(writer, sheet_name="Campus_Paths", index=False)
    buf.seek(0)
    return buf.read()
