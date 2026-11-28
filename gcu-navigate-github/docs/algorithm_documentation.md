# Algorithm Documentation — GCU Navigate

## 1. Graph Representation

Campus wayfinding is modeled as a weighted directed graph $G = (V, E)$:
- **Vertices ($V$):** Campus locations (`CampusLocation`) or demonstration nodes.
- **Edges ($E$):** Verified pedestrian connections (`Survey_Status == 'Verified'` and `Distance_m > 0`). Bidirectional paths insert symmetric directed edges `(u -> v)` and `(v -> u)`.
- **Edge Weights ($w(u, v)$):** Surveyed pedestrian walking distance in meters (strictly non-negative). Straight-line GPS distance is **never** substituted as a verified walking edge weight.

---

## 2. A* Pathfinding Algorithm

- **Evaluation Function:**
  $$f(n) = g(n) + h(n)$$
  - $g(n)$: Exact accumulated walking distance (m) from the starting node to node $n$.
  - $h(n)$: Haversine great-circle distance (m) from node $n$ to the goal node (or `0` when coordinates are unavailable for either node).
  - $f(n)$: Estimated total walking distance through node $n$.
- **Admissibility:** Because any physical pedestrian path between two Earth coordinates has walking length $\ge$ great-circle straight-line distance, $h(n) \le h^*(n)$ holds whenever edge weights are true pedestrian distances ($\ge$ straight-line distance), guaranteeing optimal shortest-path cost. The backend explicitly checks admissibility across all graph edges and reports `heuristic_details.admissible`.
- **Strengths & Limitations:** Explores significantly fewer nodes than Dijkstra by steering toward the destination coordinates; requires valid coordinates on nodes to realize heuristic speedup (gracefully falls back to $h(n) = 0$ otherwise).

---

## 3. Shortest Path Faster Algorithm (SPFA)

- **Mechanism:** Queue-based optimization of Bellman-Ford (`collections.deque` + `in_queue` tracking). Only vertices whose shortest distance estimate improved are enqueued to relax outgoing neighbors.
- **Included Features:**
  - Distance dictionary (`dist`)
  - Predecessor & edge tracking (`came_from`, `came_edge`)
  - Full path reconstruction
  - **Negative-cycle detection:** Tracks relaxation enqueue counts per vertex; if any vertex is enqueued $\ge |V|$ times, SPFA halts and reports `negative_cycle_detected = True`.
- **Why Included:** Campus walking distances are strictly non-negative, so no negative weights are added to walking routes. SPFA is included as an academic comparative baseline demonstrating queue-based label-correcting relaxation vs. A* and Dijkstra's label-setting priority queues.

---

## 4. Comparison Baselines: Dijkstra & BFS

- **Dijkstra:** Greedy min-heap label-setting baseline for non-negative edge weights (mathematically equivalent to A* with $h(n) = 0$). Guarantees optimal weighted distance but expands uniformly in all directions.
- **Breadth-First Search (BFS):** Unweighted graph traversal minimizing **edge count (hops)** rather than walking distance in meters. On campus graphs where a 1-hop perimeter road is longer than a 3-hop central courtyard shortcut, BFS can return a physically longer route—clearly illustrating why weighted shortest-path algorithms (A*, Dijkstra, SPFA) are essential for campus navigation.

---

## 5. Measured Performance Metrics

All comparison charts and tables are generated strictly from live backend executions:
- **Execution Time (ms):** `time.perf_counter_ns()`
- **Peak Memory (KB):** Python `tracemalloc.get_traced_memory()`
- **Nodes Explored & Edges Processed:** Exact loop/relaxation counters
- **Total Distance (m) & Path Cost:** Sum of verified edge weights along the reconstructed path
