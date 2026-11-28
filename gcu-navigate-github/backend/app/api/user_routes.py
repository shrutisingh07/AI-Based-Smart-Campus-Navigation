from collections import Counter
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.authentication.security import get_current_user
from app.database.session import get_db
from app.models.models import (
    CampusLocation,
    FavoriteLocation,
    NavigationHistory,
    SearchHistory,
    User,
)
from app.schemas.schemas import SearchHistoryCreate
from app.services.dataset_service import serialize_location

router = APIRouter(prefix="/api/user", tags=["User Activity"])


@router.get("/favorites")
def get_favorites(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    favs = (
        db.query(FavoriteLocation)
        .filter(FavoriteLocation.user_id == current_user.id)
        .order_by(FavoriteLocation.created_at.desc())
        .all()
    )
    loc_ids = [f.location_id for f in favs]
    locs = {
        l.location_id: serialize_location(l)
        for l in db.query(CampusLocation).filter(CampusLocation.location_id.in_(loc_ids)).all()
    } if loc_ids else {}
    return {
        "favorites": [
            {"id": f.id, "location_id": f.location_id, "created_at": f.created_at, "location": locs.get(f.location_id)}
            for f in favs
            if f.location_id in locs
        ]
    }


@router.post("/favorites/{location_id}", status_code=status.HTTP_201_CREATED)
def add_favorite(location_id: str, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    loc = db.query(CampusLocation).filter(CampusLocation.location_id == location_id).first()
    if not loc:
        raise HTTPException(status_code=404, detail="Campus location not found.")

    existing = (
        db.query(FavoriteLocation)
        .filter(FavoriteLocation.user_id == current_user.id, FavoriteLocation.location_id == location_id)
        .first()
    )
    if existing:
        return {"message": "Already in favorites.", "location_id": location_id}

    fav = FavoriteLocation(user_id=current_user.id, location_id=location_id)
    db.add(fav)
    db.commit()
    return {"message": "Added to favorites.", "location_id": location_id}


@router.delete("/favorites/{location_id}")
def remove_favorite(location_id: str, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    fav = (
        db.query(FavoriteLocation)
        .filter(FavoriteLocation.user_id == current_user.id, FavoriteLocation.location_id == location_id)
        .first()
    )
    if fav:
        db.delete(fav)
        db.commit()
    return {"message": "Removed from favorites.", "location_id": location_id}


@router.get("/history")
def get_navigation_history(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    entries = (
        db.query(NavigationHistory)
        .filter(NavigationHistory.user_id == current_user.id)
        .order_by(NavigationHistory.created_at.desc())
        .limit(30)
        .all()
    )
    dest_counts = Counter((e.to_location_id, e.to_name) for e in entries)
    frequent = [
        {"location_id": lid, "location_name": name, "visit_count": count}
        for (lid, name), count in dest_counts.most_common(5)
    ]
    return {
        "history": [
            {
                "id": e.id,
                "from_location_id": e.from_location_id,
                "to_location_id": e.to_location_id,
                "from_name": e.from_name,
                "to_name": e.to_name,
                "algorithm_used": e.algorithm_used,
                "dataset_mode": e.dataset_mode,
                "total_distance_m": e.total_distance_m,
                "estimated_time_min": e.estimated_time_min,
                "route_found": e.route_found,
                "created_at": e.created_at,
            }
            for e in entries
        ],
        "frequently_visited": frequent,
    }


@router.delete("/history")
def clear_navigation_history(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.query(NavigationHistory).filter(NavigationHistory.user_id == current_user.id).delete()
    db.commit()
    return {"message": "Navigation history cleared."}


@router.get("/search-history")
def get_search_history(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    items = (
        db.query(SearchHistory)
        .filter(SearchHistory.user_id == current_user.id)
        .order_by(SearchHistory.created_at.desc())
        .limit(15)
        .all()
    )
    return {
        "searches": [
            {
                "id": s.id,
                "query": s.query,
                "selected_location_id": s.selected_location_id,
                "created_at": s.created_at,
            }
            for s in items
        ]
    }


@router.post("/search-history", status_code=status.HTTP_201_CREATED)
def record_search_history(
    payload: SearchHistoryCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = payload.query.strip()
    if not q:
        raise HTTPException(status_code=400, detail="Search query cannot be empty.")
    entry = SearchHistory(
        user_id=current_user.id,
        query=q,
        selected_location_id=payload.selected_location_id,
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return {"id": entry.id, "query": entry.query, "selected_location_id": entry.selected_location_id}


@router.delete("/search-history")
def clear_search_history(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.query(SearchHistory).filter(SearchHistory.user_id == current_user.id).delete()
    db.commit()
    return {"message": "Search history cleared."}
