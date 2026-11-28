import math
from dataclasses import dataclass, field
from typing import Optional
from sqlalchemy.orm import Session

from app.models.models import CampusLocation, CampusPath


def haversine_meters(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Great-circle distance between two WGS-84 coordinates in meters."""
    r = 6_371_000.0
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2.0) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2.0) ** 2
    return 2.0 * r * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))


@dataclass
class GraphNode:
    location_id: str
    location_name: str
    category: str
    latitude: Optional[float]
    longitude: Optional[float]
    building_block: str = ""
    floor: str = ""
    coordinate_status: str = ""

    @property
    def has_coordinates(self) -> bool:
        return self.latitude is not None and self.longitude is not None


@dataclass
class GraphEdge:
    path_id: str
    from_id: str
    to_id: str
    distance_m: float
    path_type: str = "Walkway"
    accessible: bool = True
    estimated_walking_time_min: Optional[float] = None
    survey_status: str = "Verified"


@dataclass
class CampusGraph:
    nodes: dict[str, GraphNode] = field(default_factory=dict)
    adj: dict[str, list[GraphEdge]] = field(default_factory=dict)
    is_demo: bool = False
    dataset_label: str = "Verified GCU Campus Graph"
    verified_edge_count: int = 0
    pending_edge_count: int = 0

    def add_node(self, node: GraphNode) -> None:
        self.nodes[node.location_id] = node
        self.adj.setdefault(node.location_id, [])

    def add_edge(self, edge: GraphEdge) -> None:
        self.adj.setdefault(edge.from_id, []).append(edge)

    def check_heuristic_admissibility(self) -> bool:
        """Haversine h(n) is admissible if every edge weight >= straight-line Haversine distance."""
        for u_id, edges in self.adj.items():
            u = self.nodes.get(u_id)
            if not u or not u.has_coordinates:
                continue
            for e in edges:
                v = self.nodes.get(e.to_id)
                if not v or not v.has_coordinates:
                    continue
                straight = haversine_meters(u.latitude, u.longitude, v.latitude, v.longitude)
                if e.distance_m + 1e-6 < straight:
                    return False
        return True


def build_verified_graph(
    db: Session,
    accessible_only: bool = False,
    include_pending: bool = False,
) -> CampusGraph:
    """
    Build the GCU campus pedestrian graph.
    - Verified paths (Survey_Status == 'Verified' and distance_m > 0) always use exact surveyed weights.
    - When include_pending=True, Pending candidate links between GPS-pinned nodes are included with
      temporary candidate estimates (~1.2x Haversine, min 8 m) and explicitly tagged as
      'Pending (Estimated Candidate)' so users are never misled into thinking they are field-surveyed.
    """
    label = (
        "GCU Campus Graph (Verified + Candidate Walkways Pending Survey)"
        if include_pending
        else "Verified GCU Campus Graph"
    )
    graph = CampusGraph(is_demo=False, dataset_label=label)

    locations = db.query(CampusLocation).all()
    for loc in locations:
        graph.add_node(
            GraphNode(
                location_id=loc.location_id,
                location_name=loc.location_name,
                category=loc.category,
                latitude=loc.latitude,
                longitude=loc.longitude,
                building_block=loc.building_block or "",
                floor=loc.floor or "",
                coordinate_status=loc.coordinate_status or "",
            )
        )

    paths = db.query(CampusPath).all()
    for p in paths:
        if accessible_only and not p.accessible:
            continue
        if p.from_location_id not in graph.nodes or p.to_location_id not in graph.nodes:
            continue

        is_verified = p.survey_status == "Verified" and p.distance_m is not None and p.distance_m > 0
        if is_verified:
            dist_val = float(p.distance_m)
            walk_time = p.estimated_walking_time_min
            status_tag = "Verified"
            graph.verified_edge_count += 1
        else:
            graph.pending_edge_count += 1
            if not include_pending:
                continue
            u_node = graph.nodes[p.from_location_id]
            v_node = graph.nodes[p.to_location_id]
            if not (u_node.has_coordinates and v_node.has_coordinates):
                continue
            straight_m = haversine_meters(
                u_node.latitude, u_node.longitude, v_node.latitude, v_node.longitude
            )
            # Candidate detour estimate (>= 1.2x straight-line, min 8m for same-pin indoor links)
            dist_val = round(max(8.0, straight_m * 1.2), 1)
            walk_time = round(dist_val / 78.0, 2)
            status_tag = "Pending (Estimated Candidate)"

        graph.add_edge(
            GraphEdge(
                path_id=p.path_id,
                from_id=p.from_location_id,
                to_id=p.to_location_id,
                distance_m=dist_val,
                path_type=p.path_type or "Walkway",
                accessible=bool(p.accessible),
                estimated_walking_time_min=walk_time,
                survey_status=status_tag,
            )
        )
        if p.bidirectional:
            graph.add_edge(
                GraphEdge(
                    path_id=p.path_id,
                    from_id=p.to_location_id,
                    to_id=p.from_location_id,
                    distance_m=dist_val,
                    path_type=p.path_type or "Walkway",
                    accessible=bool(p.accessible),
                    estimated_walking_time_min=walk_time,
                    survey_status=status_tag,
                )
            )

    return graph


def build_demo_graph(accessible_only: bool = False) -> CampusGraph:
    """
    Build a clearly labeled SAMPLE / DEMONSTRATION pedestrian network for algorithm
    benchmarking and interactive pathfinding demonstrations when real campus path surveys
    are still pending. Coordinates are sample grid points near campus; edge weights are
    synthetic demonstration distances >= 1.2x Haversine to guarantee heuristic admissibility.
    """
    graph = CampusGraph(
        is_demo=True,
        dataset_label="Sample / Demonstration Campus Graph (Not Surveyed GCU Data)",
    )

    demo_nodes = [
        ("DEMO_GATE", "Main Gate (Demo)", "Administrative", 13.02520, 77.70765),
        ("DEMO_FRONT", "Front Office Plaza (Demo)", "Administrative", 13.02524, 77.70734),
        ("DEMO_LIB", "Central Library Hub (Demo)", "Academic", 13.02518, 77.70710),
        ("DEMO_INC", "Incubation Wing (Demo)", "Innovation / Research", 13.02527, 77.70760),
        ("DEMO_CRYSTAL", "Crystal Block Hub (Demo)", "Building", 13.02485, 77.70678),
        ("DEMO_CS", "CS Dept Junction (Demo)", "Academic Department", 13.02481, 77.70673),
        ("DEMO_AUD", "Auditorium Plaza (Demo)", "Auditorium", 13.02468, 77.70690),
        ("DEMO_LIFE", "Life Science Wing (Demo)", "Academic Department", 13.02485, 77.70740),
        ("DEMO_BHM", "BHM Block Courtyard (Demo)", "Building", 13.02563, 77.70702),
        ("DEMO_PG", "PG Block East (Demo)", "Building", 13.02574, 77.70663),
        ("DEMO_FOOD", "Food Court Plaza (Demo)", "Food / Dining", 13.02568, 77.70637),
        ("DEMO_HOSTEL", "Hostel A Gate (Demo)", "Accommodation", 13.02563, 77.70634),
        ("DEMO_FUTSAL", "Futsal Turf Path (Demo)", "Sports", 13.02515, 77.70640),
        ("DEMO_WEST", "West Block Entrance (Demo)", "Building", 13.02513, 77.70604),
    ]

    for nid, name, cat, lat, lon in demo_nodes:
        graph.add_node(
            GraphNode(
                location_id=nid,
                location_name=name,
                category=cat,
                latitude=lat,
                longitude=lon,
                coordinate_status="Sample Demo Point",
            )
        )

    # Pairs: (u, v, factor_over_haversine, path_type, accessible)
    # Using >= 1.25x straight-line distance guarantees pedestrian detour > straight line,
    # keeping Haversine h(n) strictly admissible.
    # Also includes a long direct bridge vs shorter multi-hop walkway so BFS (min hops)
    # and A*/SPFA/Dijkstra (min distance) can diverge meaningfully!
    demo_edges = [
        ("DEMO_GATE", "DEMO_FRONT", 1.25, "Main Walkway", True),
        ("DEMO_GATE", "DEMO_INC", 1.30, "Side Path", True),
        ("DEMO_INC", "DEMO_FRONT", 1.25, "Courtyard Path", True),
        ("DEMO_FRONT", "DEMO_LIB", 1.22, "Covered Walkway", True),
        ("DEMO_FRONT", "DEMO_LIFE", 1.28, "East Corridor", True),
        ("DEMO_LIFE", "DEMO_AUD", 1.35, "Garden Path", True),
        ("DEMO_LIB", "DEMO_CRYSTAL", 1.24, "Academic Spine", True),
        ("DEMO_LIB", "DEMO_BHM", 1.26, "North Walkway", True),
        ("DEMO_CRYSTAL", "DEMO_CS", 1.20, "Indoor Corridor", True),
        ("DEMO_CRYSTAL", "DEMO_AUD", 1.30, "Plaza Steps", False),
        ("DEMO_CS", "DEMO_FUTSAL", 1.32, "Campus Trail", True),
        ("DEMO_FUTSAL", "DEMO_WEST", 1.25, "Sports Walkway", True),
        ("DEMO_FUTSAL", "DEMO_FOOD", 1.28, "Student Path", True),
        ("DEMO_WEST", "DEMO_HOSTEL", 1.30, "Perimeter Path", True),
        ("DEMO_HOSTEL", "DEMO_FOOD", 1.22, "Hostel Link", True),
        ("DEMO_FOOD", "DEMO_PG", 1.24, "Quad Walkway", True),
        ("DEMO_PG", "DEMO_BHM", 1.25, "Academic Link", True),
        # Deliberate long scenic perimeter shortcut (1 hop from DEMO_GATE to DEMO_WEST, long distance)
        ("DEMO_GATE", "DEMO_WEST", 2.40, "Outer Campus Road (Long Detour)", True),
    ]

    for idx, (u, v, mult, ptype, access) in enumerate(demo_edges, start=1):
        if accessible_only and not access:
            continue
        nu = graph.nodes[u]
        nv = graph.nodes[v]
        dist = round(max(12.0, haversine_meters(nu.latitude, nu.longitude, nv.latitude, nv.longitude) * mult), 1)
        walk_min = round(dist / 78.0, 2)  # ~1.3 m/s = 78 m/min average pedestrian speed
        pid = f"DEMO_P{idx:02d}"
        graph.verified_edge_count += 1
        graph.add_edge(GraphEdge(pid, u, v, dist, ptype, access, walk_min, "Sample Demo"))
        graph.add_edge(GraphEdge(pid, v, u, dist, ptype, access, walk_min, "Sample Demo"))

    return graph
