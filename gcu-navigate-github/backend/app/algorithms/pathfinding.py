from collections import deque
import heapq
import time
import tracemalloc
from typing import Any, Callable, Optional

from app.algorithms.graph import CampusGraph, GraphEdge, haversine_meters


def _measure_execution(fn: Callable[[], dict[str, Any]]) -> dict[str, Any]:
    """Run an algorithm and measure real wall-clock execution time (ms) and peak Python memory (KB)."""
    was_tracing = tracemalloc.is_tracing()
    if not was_tracing:
        tracemalloc.start()
    tracemalloc.reset_peak()
    t0 = time.perf_counter_ns()
    result = fn()
    elapsed_ms = (time.perf_counter_ns() - t0) / 1_000_000.0
    _, peak_bytes = tracemalloc.get_traced_memory()
    if not was_tracing:
        tracemalloc.stop()

    result["execution_time_ms"] = round(elapsed_ms, 4)
    result["peak_memory_kb"] = round(peak_bytes / 1024.0, 3)
    return result


def _validate_endpoints(graph: CampusGraph, start_id: str, goal_id: str) -> Optional[dict[str, Any]]:
    if start_id not in graph.nodes:
        return {
            "connected": False,
            "reason": f"Starting location '{start_id}' was not found in the active campus dataset.",
        }
    if goal_id not in graph.nodes:
        return {
            "connected": False,
            "reason": f"Destination '{goal_id}' was not found in the active campus dataset.",
        }
    if start_id == goal_id:
        node = graph.nodes[start_id]
        return {
            "connected": True,
            "same_node": True,
            "path": [start_id],
            "path_nodes": [_serialize_node(node)],
            "edges_used": [],
            "instructions": [f"You are already at {node.location_name}."],
            "total_distance_m": 0.0,
            "estimated_walking_time_min": 0.0,
            "path_cost": 0.0,
            "hop_count": 0,
            "nodes_explored": 1,
            "edges_processed": 0,
            "execution_time_ms": 0.0,
            "peak_memory_kb": 0.0,
            "negative_cycle_detected": False,
            "reason": "Origin and destination are the same location.",
        }
    return None


def _serialize_node(node) -> dict[str, Any]:
    return {
        "location_id": node.location_id,
        "location_name": node.location_name,
        "category": node.category,
        "latitude": node.latitude,
        "longitude": node.longitude,
        "has_coordinates": node.has_coordinates,
        "building_block": node.building_block,
        "floor": node.floor,
    }


def _build_route_payload(
    graph: CampusGraph,
    algorithm: str,
    node_ids: list[str],
    edge_map: dict[str, GraphEdge],
    nodes_explored: int,
    edges_processed: int,
    path_cost: float,
    negative_cycle: bool = False,
    heuristic_details: Optional[dict[str, Any]] = None,
) -> dict[str, Any]:
    path_nodes = [_serialize_node(graph.nodes[nid]) for nid in node_ids]
    edges_used: list[dict[str, Any]] = []
    instructions: list[str] = []
    total_distance = 0.0
    total_time = 0.0
    all_times_known = True
    has_estimated_segments = False

    for i in range(len(node_ids) - 1):
        u = node_ids[i]
        v = node_ids[i + 1]
        edge = edge_map.get(v)
        if edge:
            total_distance += edge.distance_m
            if edge.survey_status != "Verified":
                has_estimated_segments = True
            if edge.estimated_walking_time_min is not None:
                total_time += edge.estimated_walking_time_min
            else:
                all_times_known = False
            edges_used.append({
                "path_id": edge.path_id,
                "from_id": u,
                "from_name": graph.nodes[u].location_name,
                "to_id": v,
                "to_name": graph.nodes[v].location_name,
                "distance_m": round(edge.distance_m, 2),
                "path_type": edge.path_type,
                "accessible": edge.accessible,
                "estimated_walking_time_min": edge.estimated_walking_time_min,
                "survey_status": edge.survey_status,
            })
            acc_label = "wheelchair-accessible" if edge.accessible else "non-accessible (stairs/step)"
            status_suffix = "Verified" if edge.survey_status == "Verified" else "Estimated - Pending Survey"
            instructions.append(
                f"Step {i + 1}: Walk ~{edge.distance_m:.1f} m from {graph.nodes[u].location_name} "
                f"to {graph.nodes[v].location_name} via {edge.path_type} ({acc_label}) [{status_suffix}]."
            )

    if not all_times_known and total_distance > 0:
        # Reliable walking speed estimate only when verified distance exists
        est_time = round(total_distance / 78.0, 2)
        time_note = "Estimated from walking distance at 1.3 m/s"
    elif all_times_known and len(edges_used) > 0:
        est_time = round(total_time, 2)
        time_note = (
            "Estimated from candidate walkway distances (Pending survey)"
            if has_estimated_segments
            else "Sum of surveyed segment walking times"
        )
    else:
        est_time = None
        time_note = "Walking time unavailable"

    if graph.is_demo:
        verification_status = "Sample / Demonstration Graph"
    elif has_estimated_segments:
        verification_status = "Candidate Estimate (Pending Field Survey)"
    else:
        verification_status = "Verified Surveyed"

    return {
        "algorithm": algorithm,
        "connected": True,
        "dataset_is_demo": graph.is_demo,
        "dataset_label": graph.dataset_label,
        "route_verification_status": verification_status,
        "has_estimated_segments": has_estimated_segments,
        "path": node_ids,
        "path_nodes": path_nodes,
        "edges_used": edges_used,
        "instructions": instructions,
        "total_distance_m": round(total_distance, 2),
        "estimated_walking_time_min": est_time,
        "time_basis": time_note,
        "path_cost": round(path_cost, 2),
        "hop_count": max(0, len(node_ids) - 1),
        "nodes_explored": nodes_explored,
        "edges_processed": edges_processed,
        "negative_cycle_detected": negative_cycle,
        "heuristic_details": heuristic_details,
        "reason": "Route calculated successfully.",
    }


def _disconnected_payload(
    graph: CampusGraph,
    algorithm: str,
    start_id: str,
    goal_id: str,
    nodes_explored: int,
    edges_processed: int,
    negative_cycle: bool = False,
) -> dict[str, Any]:
    start_name = graph.nodes[start_id].location_name
    goal_name = graph.nodes[goal_id].location_name
    if graph.verified_edge_count == 0 and not graph.is_demo:
        reason = (
            "No verified walking paths are available in the GCU campus dataset yet "
            f"({graph.pending_edge_count} candidate paths are currently marked Pending field survey). "
            "Administrators can survey and verify paths in the Admin Dashboard, or switch to the "
            "clearly labeled Sample / Demonstration Graph to preview algorithm routing."
        )
    else:
        reason = (
            f"No connected verified pedestrian route exists between '{start_name}' and '{goal_name}' "
            "under the current constraints."
        )
    return {
        "algorithm": algorithm,
        "connected": False,
        "dataset_is_demo": graph.is_demo,
        "dataset_label": graph.dataset_label,
        "path": [],
        "path_nodes": [],
        "edges_used": [],
        "instructions": [],
        "total_distance_m": None,
        "estimated_walking_time_min": None,
        "path_cost": None,
        "hop_count": 0,
        "nodes_explored": nodes_explored,
        "edges_processed": edges_processed,
        "negative_cycle_detected": negative_cycle,
        "heuristic_details": None,
        "reason": reason,
    }


def astar_search(graph: CampusGraph, start_id: str, goal_id: str) -> dict[str, Any]:
    """
    A* shortest-path search using f(n) = g(n) + h(n).
    g(n): actual accumulated walking distance (m) from start_id.
    h(n): Haversine great-circle distance (m) to goal_id (0 if coordinates are missing).
    """
    early = _validate_endpoints(graph, start_id, goal_id)
    if early:
        early["algorithm"] = "A*"
        early["dataset_is_demo"] = graph.is_demo
        early["dataset_label"] = graph.dataset_label
        return early

    goal_node = graph.nodes[goal_id]
    admissible = graph.check_heuristic_admissibility()

    def heuristic(nid: str) -> float:
        node = graph.nodes[nid]
        if node.has_coordinates and goal_node.has_coordinates:
            return haversine_meters(node.latitude, node.longitude, goal_node.latitude, goal_node.longitude)
        return 0.0

    def _run() -> dict[str, Any]:
        counter = 0
        h_start = heuristic(start_id)
        open_heap: list[tuple[float, float, int, str]] = [(h_start, 0.0, counter, start_id)]
        g_score: dict[str, float] = {start_id: 0.0}
        came_from: dict[str, str] = {}
        came_edge: dict[str, GraphEdge] = {}
        closed_set: set[str] = set()
        nodes_explored = 0
        edges_processed = 0

        while open_heap:
            f_curr, g_curr, _, curr = heapq.heappop(open_heap)
            if curr in closed_set:
                continue
            closed_set.add(curr)
            nodes_explored += 1

            if curr == goal_id:
                path: list[str] = []
                node = goal_id
                while node in came_from:
                    path.append(node)
                    node = came_from[node]
                path.append(start_id)
                path.reverse()

                trace = []
                for nid in path:
                    g_val = round(g_score[nid], 2)
                    h_val = round(heuristic(nid), 2)
                    trace.append({
                        "location_id": nid,
                        "location_name": graph.nodes[nid].location_name,
                        "g_m": g_val,
                        "h_m": h_val,
                        "f_m": round(g_val + h_val, 2),
                    })

                heuristic_details = {
                    "formula": "f(n) = g(n) + h(n)",
                    "heuristic_name": "Haversine Great-Circle Distance (m)"
                    if goal_node.has_coordinates
                    else "Zero Heuristic (goal coordinates unavailable)",
                    "admissible": admissible,
                    "path_f_g_h": trace,
                }
                return _build_route_payload(
                    graph,
                    "A*",
                    path,
                    came_edge,
                    nodes_explored,
                    edges_processed,
                    g_score[goal_id],
                    heuristic_details=heuristic_details,
                )

            for edge in graph.adj.get(curr, []):
                edges_processed += 1
                if edge.to_id in closed_set:
                    continue
                tentative_g = g_curr + edge.distance_m
                if tentative_g < g_score.get(edge.to_id, float("inf")):
                    came_from[edge.to_id] = curr
                    came_edge[edge.to_id] = edge
                    g_score[edge.to_id] = tentative_g
                    counter += 1
                    f_val = tentative_g + heuristic(edge.to_id)
                    heapq.heappush(open_heap, (f_val, tentative_g, counter, edge.to_id))

        return _disconnected_payload(graph, "A*", start_id, goal_id, nodes_explored, edges_processed)

    return _measure_execution(_run)


def spfa_search(graph: CampusGraph, start_id: str, goal_id: str) -> dict[str, Any]:
    """
    Shortest Path Faster Algorithm (SPFA): queue-optimized Bellman-Ford with
    distance tracking, predecessor tracking, path reconstruction, and negative-cycle detection.
    """
    early = _validate_endpoints(graph, start_id, goal_id)
    if early:
        early["algorithm"] = "SPFA"
        early["dataset_is_demo"] = graph.is_demo
        early["dataset_label"] = graph.dataset_label
        return early

    def _run() -> dict[str, Any]:
        dist: dict[str, float] = {start_id: 0.0}
        came_from: dict[str, str] = {}
        came_edge: dict[str, GraphEdge] = {}
        in_queue: set[str] = {start_id}
        relax_count: dict[str, int] = {start_id: 0}
        queue: deque[str] = deque([start_id])
        max_nodes = max(1, len(graph.nodes))

        nodes_explored = 0
        edges_processed = 0

        while queue:
            u = queue.popleft()
            in_queue.discard(u)
            nodes_explored += 1

            for edge in graph.adj.get(u, []):
                edges_processed += 1
                v = edge.to_id
                cand = dist[u] + edge.distance_m
                if cand < dist.get(v, float("inf")):
                    dist[v] = cand
                    came_from[v] = u
                    came_edge[v] = edge
                    if v not in in_queue:
                        relax_count[v] = relax_count.get(v, 0) + 1
                        if relax_count[v] >= max_nodes:
                            return _disconnected_payload(
                                graph, "SPFA", start_id, goal_id, nodes_explored, edges_processed, negative_cycle=True
                            )
                        queue.append(v)
                        in_queue.add(v)

        if goal_id not in dist:
            return _disconnected_payload(graph, "SPFA", start_id, goal_id, nodes_explored, edges_processed)

        path: list[str] = []
        node = goal_id
        while node in came_from:
            path.append(node)
            node = came_from[node]
        path.append(start_id)
        path.reverse()

        return _build_route_payload(
            graph, "SPFA", path, came_edge, nodes_explored, edges_processed, dist[goal_id], negative_cycle=False
        )

    return _measure_execution(_run)


def dijkstra_search(graph: CampusGraph, start_id: str, goal_id: str) -> dict[str, Any]:
    """Standard Dijkstra shortest-path algorithm for non-negative edge weights."""
    early = _validate_endpoints(graph, start_id, goal_id)
    if early:
        early["algorithm"] = "Dijkstra"
        early["dataset_is_demo"] = graph.is_demo
        early["dataset_label"] = graph.dataset_label
        return early

    def _run() -> dict[str, Any]:
        counter = 0
        pq: list[tuple[float, int, str]] = [(0.0, counter, start_id)]
        dist: dict[str, float] = {start_id: 0.0}
        came_from: dict[str, str] = {}
        came_edge: dict[str, GraphEdge] = {}
        visited: set[str] = set()
        nodes_explored = 0
        edges_processed = 0

        while pq:
            d_u, _, u = heapq.heappop(pq)
            if u in visited:
                continue
            visited.add(u)
            nodes_explored += 1

            if u == goal_id:
                path: list[str] = []
                node = goal_id
                while node in came_from:
                    path.append(node)
                    node = came_from[node]
                path.append(start_id)
                path.reverse()
                return _build_route_payload(
                    graph, "Dijkstra", path, came_edge, nodes_explored, edges_processed, dist[goal_id]
                )

            for edge in graph.adj.get(u, []):
                edges_processed += 1
                if edge.to_id in visited:
                    continue
                cand = d_u + edge.distance_m
                if cand < dist.get(edge.to_id, float("inf")):
                    dist[edge.to_id] = cand
                    came_from[edge.to_id] = u
                    came_edge[edge.to_id] = edge
                    counter += 1
                    heapq.heappush(pq, (cand, counter, edge.to_id))

        return _disconnected_payload(graph, "Dijkstra", start_id, goal_id, nodes_explored, edges_processed)

    return _measure_execution(_run)


def bfs_search(graph: CampusGraph, start_id: str, goal_id: str) -> dict[str, Any]:
    """
    Breadth-First Search (BFS): minimizes number of edges (hops) for unweighted graphs.
    Weighted walking distance along the selected hop-minimal path is still reported for comparison.
    """
    early = _validate_endpoints(graph, start_id, goal_id)
    if early:
        early["algorithm"] = "BFS"
        early["dataset_is_demo"] = graph.is_demo
        early["dataset_label"] = graph.dataset_label
        return early

    def _run() -> dict[str, Any]:
        queue: deque[str] = deque([start_id])
        visited: set[str] = {start_id}
        came_from: dict[str, str] = {}
        came_edge: dict[str, GraphEdge] = {}
        nodes_explored = 0
        edges_processed = 0

        while queue:
            u = queue.popleft()
            nodes_explored += 1
            if u == goal_id:
                path: list[str] = []
                node = goal_id
                while node in came_from:
                    path.append(node)
                    node = came_from[node]
                path.append(start_id)
                path.reverse()
                hops = float(max(0, len(path) - 1))
                return _build_route_payload(
                    graph, "BFS", path, came_edge, nodes_explored, edges_processed, path_cost=hops
                )

            for edge in graph.adj.get(u, []):
                edges_processed += 1
                if edge.to_id not in visited:
                    visited.add(edge.to_id)
                    came_from[edge.to_id] = u
                    came_edge[edge.to_id] = edge
                    queue.append(edge.to_id)

        return _disconnected_payload(graph, "BFS", start_id, goal_id, nodes_explored, edges_processed)

    return _measure_execution(_run)


def compare_algorithms(graph: CampusGraph, start_id: str, goal_id: str) -> dict[str, Any]:
    """Execute A*, SPFA, Dijkstra, and BFS on the exact same graph, source, and destination."""
    results = [
        astar_search(graph, start_id, goal_id),
        spfa_search(graph, start_id, goal_id),
        dijkstra_search(graph, start_id, goal_id),
        bfs_search(graph, start_id, goal_id),
    ]
    return {
        "dataset_is_demo": graph.is_demo,
        "dataset_label": graph.dataset_label,
        "from_location_id": start_id,
        "to_location_id": goal_id,
        "from_name": graph.nodes[start_id].location_name if start_id in graph.nodes else start_id,
        "to_name": graph.nodes[goal_id].location_name if goal_id in graph.nodes else goal_id,
        "graph_node_count": len(graph.nodes),
        "graph_verified_edge_count": graph.verified_edge_count,
        "graph_pending_edge_count": graph.pending_edge_count,
        "results": results,
        "notes": {
            "A*": "Informed best-first search using f(n) = g(n) + h(n) with Haversine distance heuristic; explores fewer nodes toward the goal while remaining optimal when h(n) is admissible.",
            "SPFA": "Queue-based relaxation variant of Bellman-Ford; supports general graphs including negative edge detection (campus walking weights remain non-negative). Useful as an academic comparative baseline.",
            "Dijkstra": "Standard greedy shortest-path baseline for graphs with non-negative edge weights (equivalent to A* with h(n) = 0).",
            "BFS": "Intended strictly for unweighted graphs; minimizes edge hops rather than walking distance in meters, so it may return a longer physical route.",
        },
    }
