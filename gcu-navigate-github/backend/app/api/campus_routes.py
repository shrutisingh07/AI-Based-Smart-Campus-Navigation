from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.algorithms.graph import build_demo_graph, build_verified_graph
from app.algorithms.pathfinding import astar_search, compare_algorithms, spfa_search
from app.assistant.campus_assistant import query_campus_assistant
from app.authentication.security import get_optional_user
from app.database.session import get_db
from app.models.models import CampusLocation, CampusPath, NavigationHistory, User
from app.schemas.schemas import (
    AssistantQueryRequest,
    ComparisonRequest,
    NavigationRequest,
)
from app.services.dataset_service import (
    DASHBOARD_CATEGORIES,
    map_dashboard_category,
    serialize_location,
)
from app.voice.voice_parser import process_voice_transcript
from pydantic import BaseModel

router = APIRouter(prefix="/api", tags=["Campus Navigation"])


class VoiceCommandRequest(BaseModel):
    transcript: str
    pending_destination_id: Optional[str] = None
    current_location_id: Optional[str] = None


@router.get("/locations")
def list_locations(
    q: Optional[str] = Query(None),
    dashboard_category: Optional[str] = Query(None),
    has_coordinates: Optional[bool] = Query(None),
    db: Session = Depends(get_db),
):
    rows = db.query(CampusLocation).order_by(CampusLocation.location_id).all()
    all_serialized = [serialize_location(r) for r in rows]

    category_counts = {cat: 0 for cat in DASHBOARD_CATEGORIES}
    for item in all_serialized:
        category_counts[item["dashboard_category"]] = category_counts.get(item["dashboard_category"], 0) + 1

    filtered = all_serialized
    if q:
        ql = q.strip().lower()
        filtered = [
            item for item in filtered
            if ql in item["location_name"].lower()
            or ql in item["location_id"].lower()
            or ql in item["category"].lower()
            or ql in item["subcategory"].lower()
            or ql in item["building_block"].lower()
            or ql in item["notes"].lower()
            or (item["signboard_no"] is not None and ql == str(item["signboard_no"]))
        ]
    if dashboard_category and dashboard_category != "All":
        filtered = [item for item in filtered if item["dashboard_category"] == dashboard_category]
    if has_coordinates is not None:
        filtered = [item for item in filtered if item["has_coordinates"] is has_coordinates]

    return {
        "total_count": len(all_serialized),
        "filtered_count": len(filtered),
        "with_coordinates_count": sum(1 for item in all_serialized if item["has_coordinates"]),
        "pending_coordinates_count": sum(1 for item in all_serialized if not item["has_coordinates"]),
        "categories": DASHBOARD_CATEGORIES,
        "category_counts": category_counts,
        "locations": filtered,
    }


@router.get("/locations/{location_id}")
def get_location(location_id: str, db: Session = Depends(get_db)):
    loc = db.query(CampusLocation).filter(CampusLocation.location_id == location_id).first()
    if not loc:
        raise HTTPException(status_code=404, detail=f"Location '{location_id}' not found.")
    return serialize_location(loc)


@router.get("/paths")
def list_paths(
    survey_status: Optional[str] = Query(None),
    accessible_only: bool = Query(False),
    db: Session = Depends(get_db),
):
    query = db.query(CampusPath).order_by(CampusPath.path_id)
    if survey_status:
        query = query.filter(CampusPath.survey_status == survey_status)
    if accessible_only:
        query = query.filter(CampusPath.accessible == True)
    paths = query.all()

    total = db.query(CampusPath).count()
    verified = db.query(CampusPath).filter(CampusPath.survey_status == "Verified").count()
    pending = db.query(CampusPath).filter(CampusPath.survey_status != "Verified").count()

    return {
        "total_count": total,
        "verified_count": verified,
        "pending_count": pending,
        "paths": [
            {
                "id": p.id,
                "path_id": p.path_id,
                "from_location_id": p.from_location_id,
                "from_location_name": p.from_location_name,
                "to_location_id": p.to_location_id,
                "to_location_name": p.to_location_name,
                "distance_m": p.distance_m,
                "path_type": p.path_type,
                "bidirectional": p.bidirectional,
                "accessible": p.accessible,
                "estimated_walking_time_min": p.estimated_walking_time_min,
                "survey_status": p.survey_status,
                "notes": p.notes or "",
                "updated_at": p.updated_at,
            }
            for p in paths
        ],
    }


@router.get("/demo-graph")
def get_demo_graph_info():
    graph = build_demo_graph()
    nodes = [
        {
            "location_id": n.location_id,
            "location_name": n.location_name,
            "category": n.category,
            "latitude": n.latitude,
            "longitude": n.longitude,
            "has_coordinates": n.has_coordinates,
            "coordinate_status": n.coordinate_status,
            "dashboard_category": map_dashboard_category(n.category, "", n.location_name),
        }
        for n in graph.nodes.values()
    ]
    seen_pids: set[str] = set()
    edges = []
    for edge_list in graph.adj.values():
        for e in edge_list:
            if e.path_id in seen_pids:
                continue
            seen_pids.add(e.path_id)
            edges.append({
                "path_id": e.path_id,
                "from_location_id": e.from_id,
                "from_location_name": graph.nodes[e.from_id].location_name,
                "to_location_id": e.to_id,
                "to_location_name": graph.nodes[e.to_id].location_name,
                "distance_m": e.distance_m,
                "path_type": e.path_type,
                "accessible": e.accessible,
                "estimated_walking_time_min": e.estimated_walking_time_min,
                "survey_status": e.survey_status,
            })
    return {
        "is_demo": True,
        "dataset_label": graph.dataset_label,
        "nodes": nodes,
        "edges": edges,
    }


@router.post("/navigate")
def calculate_route(
    payload: NavigationRequest,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_user),
):
    if payload.dataset_mode == "demo":
        graph = build_demo_graph(accessible_only=payload.accessible_only)
    else:
        graph = build_verified_graph(
            db,
            accessible_only=payload.accessible_only,
            include_pending=payload.include_pending_candidates,
        )

    if payload.from_location_id not in graph.nodes:
        raise HTTPException(
            status_code=404,
            detail=f"Starting location '{payload.from_location_id}' not found in selected graph.",
        )
    if payload.to_location_id not in graph.nodes:
        raise HTTPException(
            status_code=404,
            detail=f"Destination '{payload.to_location_id}' not found in selected graph.",
        )

    from_node = graph.nodes[payload.from_location_id]
    to_node = graph.nodes[payload.to_location_id]

    if payload.algorithm == "A*":
        result = astar_search(graph, payload.from_location_id, payload.to_location_id)
    else:
        result = spfa_search(graph, payload.from_location_id, payload.to_location_id)

    result["coordinate_warnings"] = []
    if not from_node.has_coordinates:
        result["coordinate_warnings"].append(
            f"Origin '{from_node.location_name}' does not have verified GPS coordinates yet."
        )
    if not to_node.has_coordinates:
        result["coordinate_warnings"].append(
            f"Destination '{to_node.location_name}' does not have verified GPS coordinates yet."
        )

    # Record navigation history for authenticated students/users
    if current_user:
        hist = NavigationHistory(
            user_id=current_user.id,
            from_location_id=from_node.location_id,
            to_location_id=to_node.location_id,
            from_name=from_node.location_name,
            to_name=to_node.location_name,
            algorithm_used=payload.algorithm,
            dataset_mode=payload.dataset_mode,
            total_distance_m=result.get("total_distance_m"),
            estimated_time_min=result.get("estimated_walking_time_min"),
            route_found=bool(result.get("connected")),
        )
        db.add(hist)
        db.commit()

    return result


@router.post("/compare-algorithms")
def run_algorithm_comparison(payload: ComparisonRequest, db: Session = Depends(get_db)):
    if payload.dataset_mode == "demo":
        graph = build_demo_graph(accessible_only=payload.accessible_only)
    else:
        graph = build_verified_graph(
            db,
            accessible_only=payload.accessible_only,
            include_pending=payload.include_pending_candidates,
        )

    if payload.from_location_id not in graph.nodes or payload.to_location_id not in graph.nodes:
        raise HTTPException(
            status_code=404,
            detail="One or both selected locations were not found in the chosen graph dataset.",
        )

    return compare_algorithms(graph, payload.from_location_id, payload.to_location_id)


@router.post("/assistant/query")
def assistant_query(payload: AssistantQueryRequest, db: Session = Depends(get_db)):
    return query_campus_assistant(db, payload.query, current_location_id=payload.current_location_id)


@router.post("/voice/command")
def voice_command(payload: VoiceCommandRequest, db: Session = Depends(get_db)):
    return process_voice_transcript(
        db,
        transcript=payload.transcript,
        pending_destination_id=payload.pending_destination_id,
        current_location_id=payload.current_location_id,
    )
