import React, { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertTriangle, BarChart3, Play, ShieldAlert } from "lucide-react";
import Navbar from "../components/Navbar";
import { api } from "../services/api";

export default function ComparisonPage() {
  const [datasetMode, setDatasetMode] = useState("verified"); // 'verified' | 'demo'
  const [strictVerifiedOnly, setStrictVerifiedOnly] = useState(false);
  const [demoNodes, setDemoNodes] = useState([]);
  const [verifiedNodes, setVerifiedNodes] = useState([]);
  const [verifiedPathsCount, setVerifiedPathsCount] = useState(0);

  const [fromId, setFromId] = useState("GCU023");
  const [toId, setToId] = useState("GCU004");
  const [accessibleOnly, setAccessibleOnly] = useState(false);

  const [comparison, setComparison] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([api.getDemoGraph(), api.getLocations(), api.getPaths()])
      .then(([demoRes, locRes, pathRes]) => {
        setDemoNodes(demoRes.nodes || []);
        setVerifiedNodes(locRes.locations || []);
        setVerifiedPathsCount(pathRes.verified_count || 0);
      })
      .catch((err) => setError(err.message));
  }, []);

  const activeNodes = datasetMode === "demo" ? demoNodes : verifiedNodes;

  const switchMode = (mode) => {
    setDatasetMode(mode);
    setComparison(null);
    setError("");
    if (mode === "demo") {
      setFromId("DEMO_GATE");
      setToId("DEMO_WEST");
    } else {
      setFromId("GCU023");
      setToId("GCU004");
    }
  };

  const runComparison = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.compareAlgorithms({
        from_location_id: fromId,
        to_location_id: toId,
        accessible_only: accessibleOnly,
        dataset_mode: datasetMode,
        include_pending_candidates: !strictVerifiedOnly,
      });
      setComparison(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (activeNodes.length > 0 && !comparison) {
      runComparison();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeNodes.length]);

  const chartData = (comparison?.results || []).map((r) => ({
    algorithm: r.algorithm,
    "Nodes Explored": r.nodes_explored,
    "Edges Processed": r.edges_processed,
    "Execution Time (ms)": r.execution_time_ms,
    "Distance (m)": r.total_distance_m ?? 0,
    "Peak Memory (KB)": r.peak_memory_kb ?? 0,
  }));

  return (
    <div className="min-h-screen bg-[#FAF9F7]">
      <Navbar />
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {/* Header */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
                <BarChart3 className="h-6 w-6 text-gcu-maroon" />
                Shortest-Path Algorithm Comparison
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Real-time execution benchmark comparing <strong>A*</strong>, <strong>SPFA</strong>,{" "}
                <strong>Dijkstra</strong>, and <strong>BFS</strong> on the identical graph,
                source, destination, and edge weights.
              </p>
            </div>
            <div className="flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => switchMode("verified")}
                className={`rounded-lg px-3 py-1.5 transition ${
                  datasetMode === "verified"
                    ? "bg-gcu-maroon text-white shadow-sm"
                    : "text-slate-600"
                }`}
              >
                GCU Campus Graph ({verifiedPathsCount} verified)
              </button>
              <button
                type="button"
                onClick={() => switchMode("demo")}
                className={`rounded-lg px-3 py-1.5 transition ${
                  datasetMode === "demo"
                    ? "bg-gcu-amber text-white shadow-sm"
                    : "text-slate-600"
                }`}
              >
                Sample / Demonstration Graph
              </button>
            </div>
          </div>

          {datasetMode === "demo" ? (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
              <span>
                <strong>Labelled Sample / Demonstration Dataset:</strong> Executing real Python
                pathfinding algorithms against a 14-node sample pedestrian graph.
              </span>
            </div>
          ) : (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-700">
              <span>
                <strong>GCU Campus Graph:</strong> Comparing algorithms across real Garden City
                University nodes ({verifiedPathsCount} surveyed Verified edges; pending candidate
                walkways use ~1.2× GPS estimates unless strict mode is checked).
              </span>
              <label className="flex cursor-pointer items-center gap-1.5 font-semibold text-gcu-maroon">
                <input
                  type="checkbox"
                  checked={strictVerifiedOnly}
                  onChange={(e) => setStrictVerifiedOnly(e.target.checked)}
                />
                <span>Verified surveyed edges only</span>
              </label>
            </div>
          )}

          {/* Controls */}
          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Source Node</label>
              <select
                value={fromId}
                onChange={(e) => setFromId(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-gcu-maroon"
              >
                {datasetMode === "demo" ? (
                  activeNodes.map((n) => (
                    <option key={n.location_id} value={n.location_id}>
                      {n.location_name} ({n.location_id})
                    </option>
                  ))
                ) : (
                  <>
                    <optgroup label="GPS-Mapped GCU Locations (Routable)">
                      {activeNodes
                        .filter((n) => n.has_coordinates !== false)
                        .map((n) => (
                          <option key={n.location_id} value={n.location_id}>
                            {n.location_name} ({n.location_id})
                          </option>
                        ))}
                    </optgroup>
                    <optgroup label="Signboard Locations — Coordinates Pending">
                      {activeNodes
                        .filter((n) => n.has_coordinates === false)
                        .map((n) => (
                          <option key={n.location_id} value={n.location_id}>
                            {n.location_name} ({n.location_id}) — No GPS
                          </option>
                        ))}
                    </optgroup>
                  </>
                )}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Destination Node
              </label>
              <select
                value={toId}
                onChange={(e) => setToId(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-gcu-maroon"
              >
                {datasetMode === "demo" ? (
                  activeNodes.map((n) => (
                    <option key={n.location_id} value={n.location_id}>
                      {n.location_name} ({n.location_id})
                    </option>
                  ))
                ) : (
                  <>
                    <optgroup label="GPS-Mapped GCU Locations (Routable)">
                      {activeNodes
                        .filter((n) => n.has_coordinates !== false)
                        .map((n) => (
                          <option key={n.location_id} value={n.location_id}>
                            {n.location_name} ({n.location_id})
                          </option>
                        ))}
                    </optgroup>
                    <optgroup label="Signboard Locations — Coordinates Pending">
                      {activeNodes
                        .filter((n) => n.has_coordinates === false)
                        .map((n) => (
                          <option key={n.location_id} value={n.location_id}>
                            {n.location_name} ({n.location_id}) — No GPS
                          </option>
                        ))}
                    </optgroup>
                  </>
                )}
              </select>
            </div>

            <label className="flex cursor-pointer items-center gap-2 self-end rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={accessibleOnly}
                onChange={(e) => setAccessibleOnly(e.target.checked)}
              />
              <span>Accessible paths only</span>
            </label>

            <button
              type="button"
              onClick={runComparison}
              disabled={loading}
              className="flex h-10 items-center justify-center gap-2 self-end rounded-xl bg-gcu-maroon px-4 text-sm font-bold text-white transition hover:bg-gcu-maroonDark disabled:opacity-50"
            >
              <Play className="h-4 w-4" />
              <span>{loading ? "Running..." : "Run Fair Comparison"}</span>
            </button>
          </div>

          {error && (
            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              {error}
            </div>
          )}
        </div>

        {/* Measured Results Table */}
        {comparison && (
          <>
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-100 px-5 py-3.5">
                <h2 className="text-sm font-bold text-slate-900">
                  Measured Execution Results — {comparison.from_name} → {comparison.to_name}
                </h2>
                <p className="text-xs text-slate-500">
                  Dataset: {comparison.dataset_label} ({comparison.graph_node_count} nodes,{" "}
                  {comparison.graph_verified_edge_count} verified edges)
                </p>
              </div>
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Algorithm</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Path Distance (m)</th>
                    <th className="px-4 py-3">Hops</th>
                    <th className="px-4 py-3">Nodes Explored</th>
                    <th className="px-4 py-3">Edges Processed</th>
                    <th className="px-4 py-3">Exec Time (ms)</th>
                    <th className="px-4 py-3">Peak Memory (KB)</th>
                    <th className="px-4 py-3">Path Sequence</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                  {comparison.results.map((r) => (
                    <tr key={r.algorithm} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-bold text-gcu-maroon">{r.algorithm}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                            r.connected
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-red-50 text-red-700"
                          }`}
                        >
                          {r.connected ? "Connected" : r.negative_cycle_detected ? "Neg. Cycle" : "Unreachable"}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono font-semibold">
                        {r.total_distance_m != null ? `${r.total_distance_m} m` : "—"}
                      </td>
                      <td className="px-4 py-3 font-mono">{r.hop_count}</td>
                      <td className="px-4 py-3 font-mono">{r.nodes_explored}</td>
                      <td className="px-4 py-3 font-mono">{r.edges_processed}</td>
                      <td className="px-4 py-3 font-mono">{r.execution_time_ms}</td>
                      <td className="px-4 py-3 font-mono">{r.peak_memory_kb}</td>
                      <td className="max-w-xs truncate px-4 py-3 text-xs text-slate-600" title={r.path.join(" → ")}>
                        {r.path.length > 0 ? r.path.join(" → ") : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Real Execution Charts */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h3 className="mb-4 text-sm font-bold text-slate-900">
                  Search Effort: Nodes Explored & Edges Processed
                </h3>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="algorithm" />
                      <YAxis allowDecimals={false} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="Nodes Explored" fill="#581327" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="Edges Processed" fill="#E88224" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h3 className="mb-4 text-sm font-bold text-slate-900">
                  Route Distance (m) & Measured Execution Time (ms)
                </h3>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="algorithm" />
                      <YAxis yAxisId="left" />
                      <YAxis yAxisId="right" orientation="right" />
                      <Tooltip />
                      <Legend />
                      <Bar yAxisId="left" dataKey="Distance (m)" fill="#0F766E" radius={[6, 6, 0, 0]} />
                      <Bar yAxisId="right" dataKey="Execution Time (ms)" fill="#1D4ED8" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {/* Algorithm Theoretical & Practical Notes */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {Object.entries(comparison.notes || {}).map(([name, desc]) => (
                <div key={name} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <h4 className="text-sm font-bold text-gcu-maroon">{name}</h4>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">{desc}</p>
                </div>
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
