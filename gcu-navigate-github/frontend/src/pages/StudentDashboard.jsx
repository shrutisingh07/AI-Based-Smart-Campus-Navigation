import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRightLeft,
  Clock,
  Compass,
  Footprints,
  History,
  MapPin,
  Navigation,
  Search,
  Sparkles,
  Star,
  Trash2,
  Accessibility,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import Navbar from "../components/Navbar";
import CampusMap from "../components/CampusMap";
import AssistantPanel from "../components/AssistantPanel";
import { api } from "../services/api";
import { useAuth } from "../hooks/useAuth";
import { getCategoryStyle, haversineClient } from "../utils/categories";

export default function StudentDashboard() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();

  const [locationsData, setLocationsData] = useState({
    locations: [],
    categories: [],
    category_counts: {},
    total_count: 0,
    with_coordinates_count: 0,
    pending_coordinates_count: 0,
  });
  const [pathsSummary, setPathsSummary] = useState({ total_count: 0, verified_count: 0, pending_count: 0 });
  const [campusPaths, setCampusPaths] = useState([]);
  const [demoGraph, setDemoGraph] = useState({ nodes: [], edges: [] });

  const [datasetMode, setDatasetMode] = useState("verified"); // 'verified' | 'demo'
  const [strictVerifiedOnly, setStrictVerifiedOnly] = useState(false);
  const [algorithm, setAlgorithm] = useState("A*");
  const [accessibleOnly, setAccessibleOnly] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("All");
  const [selectedLocation, setSelectedLocation] = useState(null);

  const [originId, setOriginId] = useState("GCU023"); // Front Office
  const [destinationId, setDestinationId] = useState("GCU022"); // Library
  const [routeResult, setRouteResult] = useState(null);
  const [navLoading, setNavLoading] = useState(false);
  const [navError, setNavError] = useState("");

  const [favorites, setFavorites] = useState([]);
  const [history, setHistory] = useState([]);
  const [frequentlyVisited, setFrequentlyVisited] = useState([]);
  const [searchHistory, setSearchHistory] = useState([]);
  const [activeSideTab, setActiveSideTab] = useState("nearby"); // 'nearby' | 'favorites' | 'history' | 'assistant'
  const [loadingPage, setLoadingPage] = useState(true);

  const loadAll = useCallback(async () => {
    setLoadingPage(true);
    try {
      const [locRes, pathRes, demoRes, favRes, histRes, searchRes] = await Promise.all([
        api.getLocations(),
        api.getPaths(),
        api.getDemoGraph(),
        api.getFavorites(),
        api.getHistory(),
        api.getSearchHistory(),
      ]);
      setLocationsData(locRes);
      setPathsSummary({
        total_count: pathRes.total_count,
        verified_count: pathRes.verified_count,
        pending_count: pathRes.pending_count,
      });
      setCampusPaths(pathRes.paths || []);
      setDemoGraph(demoRes);
      setFavorites(favRes.favorites || []);
      setHistory(histRes.history || []);
      setFrequentlyVisited(histRes.frequently_visited || []);
      setSearchHistory(searchRes.searches || []);
    } catch (err) {
      setNavError(err.message);
    } finally {
      setLoadingPage(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Handle URL deep links from AI & Voice Assistant page
  useEffect(() => {
    const qFrom = searchParams.get("from");
    const qTo = searchParams.get("to");
    const auto = searchParams.get("autostart");
    if (qFrom) setOriginId(qFrom);
    if (qTo) setDestinationId(qTo);
    if (qTo && auto === "1" && locationsData.locations.length > 0) {
      runNavigation(qFrom || originId, qTo, algorithm, datasetMode);
    } else if (!routeResult && locationsData.locations.length > 0 && datasetMode === "verified") {
      runNavigation(originId, destinationId, algorithm, "verified");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, locationsData.locations.length]);

  const activeLocationsList = useMemo(() => {
    if (datasetMode === "demo") {
      return demoGraph.nodes || [];
    }
    return locationsData.locations || [];
  }, [datasetMode, demoGraph.nodes, locationsData.locations]);

  const routableGcuLocations = useMemo(
    () => (locationsData.locations || []).filter((l) => l.has_coordinates),
    [locationsData.locations]
  );
  const pendingGcuLocations = useMemo(
    () => (locationsData.locations || []).filter((l) => !l.has_coordinates),
    [locationsData.locations]
  );

  // Switch safe default endpoints when toggling between Verified GCU and Demo Graph
  const handleModeChange = (mode) => {
    setDatasetMode(mode);
    setRouteResult(null);
    setNavError("");
    if (mode === "demo") {
      setOriginId("DEMO_GATE");
      setDestinationId("DEMO_FOOD");
    } else {
      setOriginId("GCU023");
      setDestinationId("GCU022");
    }
  };

  const filteredLocations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeLocationsList.filter((loc) => {
      if (datasetMode === "verified" && activeCategory !== "All" && loc.dashboard_category !== activeCategory) {
        return false;
      }
      if (!q) return true;
      return (
        loc.location_name.toLowerCase().includes(q) ||
        loc.location_id.toLowerCase().includes(q) ||
        (loc.category || "").toLowerCase().includes(q) ||
        (loc.building_block || "").toLowerCase().includes(q) ||
        (loc.notes || "").toLowerCase().includes(q) ||
        (loc.signboard_no != null && String(loc.signboard_no) === q)
      );
    });
  }, [activeLocationsList, activeCategory, datasetMode, searchQuery]);

  const searchSuggestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return activeLocationsList
      .filter(
        (l) =>
          l.location_name.toLowerCase().includes(q) ||
          l.location_id.toLowerCase().includes(q) ||
          (l.building_block || "").toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [activeLocationsList, searchQuery]);

  const favoriteIds = useMemo(() => new Set(favorites.map((f) => f.location_id)), [favorites]);

  const originNode = useMemo(
    () => activeLocationsList.find((l) => l.location_id === originId) || null,
    [activeLocationsList, originId]
  );

  const destinationNode = useMemo(
    () => activeLocationsList.find((l) => l.location_id === destinationId) || null,
    [activeLocationsList, destinationId]
  );

  const nearbyFacilities = useMemo(() => {
    if (!originNode?.has_coordinates) return [];
    return activeLocationsList
      .filter((l) => l.has_coordinates && l.location_id !== originNode.location_id)
      .map((l) => ({
        ...l,
        gps_distance_m: Math.round(
          haversineClient(originNode.latitude, originNode.longitude, l.latitude, l.longitude)
        ),
      }))
      .sort((a, b) => a.gps_distance_m - b.gps_distance_m)
      .slice(0, 8);
  }, [activeLocationsList, originNode]);

  const runNavigation = async (
    fromId = originId,
    toId = destinationId,
    algo = algorithm,
    mode = datasetMode
  ) => {
    setNavError("");
    if (!fromId || !toId) {
      setNavError("Please select both a starting location and a destination.");
      return;
    }
    setNavLoading(true);
    try {
      const res = await api.navigate({
        from_location_id: fromId,
        to_location_id: toId,
        algorithm: algo,
        accessible_only: accessibleOnly,
        dataset_mode: mode,
        include_pending_candidates: !strictVerifiedOnly,
      });
      setRouteResult(res);
      const histRes = await api.getHistory();
      setHistory(histRes.history || []);
      setFrequentlyVisited(histRes.frequently_visited || []);
    } catch (err) {
      setNavError(err.message);
    } finally {
      setNavLoading(false);
    }
  };

  const handleSelectSuggestion = async (loc) => {
    setSelectedLocation(loc);
    setDestinationId(loc.location_id);
    setSearchQuery(loc.location_name);
    if (datasetMode === "verified") {
      try {
        await api.recordSearchHistory(loc.location_name, loc.location_id);
        const s = await api.getSearchHistory();
        setSearchHistory(s.searches || []);
      } catch {
        // non-blocking
      }
    }
  };

  const toggleFavorite = async (locId) => {
    if (datasetMode === "demo") return;
    try {
      if (favoriteIds.has(locId)) {
        await api.removeFavorite(locId);
      } else {
        await api.addFavorite(locId);
      }
      const favRes = await api.getFavorites();
      setFavorites(favRes.favorites || []);
    } catch {
      // ignore
    }
  };

  const handleClearSearchHistory = async () => {
    await api.clearSearchHistory();
    setSearchHistory([]);
  };

  const handleClearNavHistory = async () => {
    await api.clearHistory();
    setHistory([]);
    setFrequentlyVisited([]);
  };

  return (
    <div className="min-h-screen bg-[#FAF9F7]">
      <Navbar />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {/* Welcome Hero & Dataset Integrity Strip */}
        <section className="rounded-2xl border border-gcu-maroon/15 bg-gradient-to-r from-gcu-maroon via-gcu-maroonDark to-[#2D0813] p-5 text-white shadow-sm sm:p-6">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                Garden City University · Smart Campus Wayfinding
              </p>
              <h1 className="mt-1 text-2xl font-bold sm:text-3xl">
                Welcome back, {user?.full_name?.split(" ")[0] || "Student"}
              </h1>
              <p className="mt-1 text-sm text-white/80">
                Search {locationsData.total_count} campus locations, explore verified GPS pins, or
                compute optimal pedestrian routes with A* and SPFA.
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2.5 text-center sm:gap-3">
              <div className="rounded-xl bg-white/10 px-3 py-2.5 backdrop-blur-sm">
                <div className="text-lg font-bold">{locationsData.with_coordinates_count}</div>
                <div className="text-[11px] text-white/75">GPS Pinned</div>
              </div>
              <div className="rounded-xl bg-white/10 px-3 py-2.5 backdrop-blur-sm">
                <div className="text-lg font-bold">{locationsData.pending_coordinates_count}</div>
                <div className="text-[11px] text-white/75">GPS Pending</div>
              </div>
              <div className="rounded-xl bg-white/10 px-3 py-2.5 backdrop-blur-sm">
                <div className="text-lg font-bold text-amber-300">
                  {pathsSummary.verified_count}
                </div>
                <div className="text-[11px] text-white/75">Verified Paths</div>
              </div>
            </div>
          </div>

          {datasetMode === "verified" && pathsSummary.verified_count === 0 && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300/30 bg-amber-400/15 px-4 py-2.5 text-xs text-amber-100">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
                <span>
                  <strong>GCU Campus Routing Active (Candidate Walkways):</strong> Routing works
                  across all {locationsData.with_coordinates_count} GPS-pinned GCU locations using{" "}
                  {pathsSummary.pending_count} candidate pedestrian links. Distances are clearly
                  labeled as <em>Pending Survey Estimates</em> until verified by an administrator.
                </span>
              </div>
              <button
                type="button"
                onClick={() => runNavigation(originId, destinationId, algorithm, "verified")}
                className="rounded-lg bg-amber-400 px-3 py-1.5 font-bold text-slate-900 transition hover:bg-amber-300"
              >
                Test Route Now
              </button>
            </div>
          )}
        </section>

        {/* Search + Category Pills */}
        <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="relative">
            <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search buildings, departments, laboratories, restrooms, signboard numbers..."
              className="h-10 w-full rounded-xl border border-slate-200 pl-10 pr-4 text-sm outline-none transition focus:border-gcu-maroon"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-3 top-2.5 text-xs font-semibold text-slate-400 hover:text-slate-700"
              >
                Clear
              </button>
            )}

            {/* Live Search Suggestions */}
            {searchQuery.trim() && searchSuggestions.length > 0 && (
              <div className="absolute left-0 right-0 top-11 z-30 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
                {searchSuggestions.map((s) => (
                  <button
                    key={s.location_id}
                    type="button"
                    onClick={() => handleSelectSuggestion(s)}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-50"
                  >
                    <div>
                      <span className="font-semibold text-slate-900">{s.location_name}</span>
                      <span className="ml-2 text-xs text-slate-500">
                        {s.building_block || s.category}
                      </span>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        s.has_coordinates
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-amber-50 text-amber-700"
                      }`}
                    >
                      {s.has_coordinates ? "GPS Pinned" : "Coords Pending"}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Recent Search Chips */}
          {searchHistory.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="font-semibold text-slate-500">Recent searches:</span>
              {searchHistory.slice(0, 6).map((sh) => (
                <button
                  key={sh.id}
                  type="button"
                  onClick={() => {
                    setSearchQuery(sh.query);
                    if (sh.selected_location_id) setDestinationId(sh.selected_location_id);
                  }}
                  className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-200"
                >
                  {sh.query}
                </button>
              ))}
              <button
                type="button"
                onClick={handleClearSearchHistory}
                className="ml-auto flex items-center gap-1 text-slate-400 hover:text-red-600"
              >
                <Trash2 className="h-3.5 w-3.5" /> Clear search history
              </button>
            </div>
          )}

          {/* 10 Standardized Category Filters */}
          {datasetMode === "verified" && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => setActiveCategory("All")}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  activeCategory === "All"
                    ? "bg-gcu-maroon text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                All ({locationsData.total_count})
              </button>
              {locationsData.categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(cat)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    activeCategory === cat
                      ? "bg-gcu-maroon text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {cat} ({locationsData.category_counts?.[cat] || 0})
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Main Navigation + Map Grid */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Column: Route Planner + Filtered Locations */}
          <div className="space-y-5 lg:col-span-5">
            {/* Route Calculator Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <Navigation className="h-4 w-4 text-gcu-maroon" />
                  Route Planner
                </h2>
                <div className="flex rounded-lg bg-slate-100 p-0.5 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => handleModeChange("verified")}
                    className={`rounded-md px-2.5 py-1 transition ${
                      datasetMode === "verified"
                        ? "bg-white text-gcu-maroon shadow-sm"
                        : "text-slate-600"
                    }`}
                  >
                    GCU Campus
                  </button>
                  <button
                    type="button"
                    onClick={() => handleModeChange("demo")}
                    className={`rounded-md px-2.5 py-1 transition ${
                      datasetMode === "demo"
                        ? "bg-amber-500 text-white shadow-sm"
                        : "text-slate-600"
                    }`}
                  >
                    Sample Demo
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Starting Location
                  </label>
                  <select
                    value={originId}
                    onChange={(e) => setOriginId(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-gcu-maroon"
                  >
                    {datasetMode === "demo" ? (
                      activeLocationsList.map((loc) => (
                        <option key={loc.location_id} value={loc.location_id}>
                          {loc.location_name} ({loc.location_id})
                        </option>
                      ))
                    ) : (
                      <>
                        <optgroup label={`GPS-Mapped GCU Locations (Routable — ${routableGcuLocations.length})`}>
                          {routableGcuLocations.map((loc) => (
                            <option key={loc.location_id} value={loc.location_id}>
                              {loc.location_name} ({loc.location_id})
                            </option>
                          ))}
                        </optgroup>
                        {pendingGcuLocations.length > 0 && (
                          <optgroup label={`Signboard Locations — Coordinates Pending (${pendingGcuLocations.length})`}>
                            {pendingGcuLocations.map((loc) => (
                              <option key={loc.location_id} value={loc.location_id}>
                                {loc.location_name} ({loc.location_id}) — No GPS pin
                              </option>
                            ))}
                          </optgroup>
                        )}
                      </>
                    )}
                  </select>
                </div>

                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={() => {
                      const prevO = originId;
                      setOriginId(destinationId);
                      setDestinationId(prevO);
                    }}
                    className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                  >
                    <ArrowRightLeft className="h-3.5 w-3.5" /> Swap Start & Destination
                  </button>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Destination
                  </label>
                  <select
                    value={destinationId}
                    onChange={(e) => setDestinationId(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-gcu-maroon"
                  >
                    {datasetMode === "demo" ? (
                      activeLocationsList.map((loc) => (
                        <option key={loc.location_id} value={loc.location_id}>
                          {loc.location_name} ({loc.location_id})
                        </option>
                      ))
                    ) : (
                      <>
                        <optgroup label={`GPS-Mapped GCU Locations (Routable — ${routableGcuLocations.length})`}>
                          {routableGcuLocations.map((loc) => (
                            <option key={loc.location_id} value={loc.location_id}>
                              {loc.location_name} ({loc.location_id})
                            </option>
                          ))}
                        </optgroup>
                        {pendingGcuLocations.length > 0 && (
                          <optgroup label={`Signboard Locations — Coordinates Pending (${pendingGcuLocations.length})`}>
                            {pendingGcuLocations.map((loc) => (
                              <option key={loc.location_id} value={loc.location_id}>
                                {loc.location_name} ({loc.location_id}) — No GPS pin
                              </option>
                            ))}
                          </optgroup>
                        )}
                      </>
                    )}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Algorithm
                    </label>
                    <select
                      value={algorithm}
                      onChange={(e) => setAlgorithm(e.target.value)}
                      className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold outline-none focus:border-gcu-maroon"
                    >
                      <option value="A*">A* (Haversine Heuristic)</option>
                      <option value="SPFA">SPFA (Queue Relaxation)</option>
                    </select>
                  </div>

                  <label className="flex cursor-pointer items-center gap-2 self-end rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={accessibleOnly}
                      onChange={(e) => setAccessibleOnly(e.target.checked)}
                      className="rounded text-gcu-maroon"
                    />
                    <Accessibility className="h-3.5 w-3.5 text-gcu-maroon" />
                    <span>Accessible only</span>
                  </label>
                </div>

                {datasetMode === "verified" && (
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600">
                    <input
                      type="checkbox"
                      checked={strictVerifiedOnly}
                      onChange={(e) => setStrictVerifiedOnly(e.target.checked)}
                      className="rounded text-gcu-maroon"
                    />
                    <span>Strict verified surveyed paths only (exclude pending estimates)</span>
                  </label>
                )}

                {((originNode && !originNode.has_coordinates) ||
                  (destinationNode && !destinationNode.has_coordinates)) && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    Note: One or both selected locations do not yet have GPS coordinates on the
                    map (status: Coordinate pending).
                  </div>
                )}

                <button
                  type="button"
                  disabled={navLoading}
                  onClick={() => runNavigation()}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gcu-maroon text-sm font-bold text-white shadow-sm transition hover:bg-gcu-maroonDark disabled:opacity-50"
                >
                  <Compass className="h-4 w-4" />
                  <span>{navLoading ? "Calculating Route..." : "Start Navigation"}</span>
                </button>
              </div>

              {navError && (
                <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                  {navError}
                </div>
              )}

              {/* Route Output */}
              {routeResult && (
                <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
                  <div className="flex items-center justify-between">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${
                        routeResult.connected
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-red-50 text-red-700"
                      }`}
                    >
                      {routeResult.connected ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5" />
                      )}
                      {routeResult.connected ? `${routeResult.algorithm} Route Found` : "No Verified Route"}
                    </span>
                    <span className="text-[11px] font-medium text-slate-500">
                      {routeResult.execution_time_ms} ms · {routeResult.nodes_explored} nodes explored
                    </span>
                  </div>

                  {!routeResult.connected ? (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
                      {routeResult.reason}
                    </div>
                  ) : (
                    <>
                      {routeResult.has_estimated_segments && (
                        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
                          <strong>{routeResult.route_verification_status}:</strong> Distance &amp;
                          time below use temporary candidate walkway estimates (~1.2× GPS) awaiting
                          field distance verification in Admin Portal.
                        </div>
                      )}
                      {!routeResult.has_estimated_segments && !routeResult.dataset_is_demo && (
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-800">
                          Verified Surveyed Route — all path segments have confirmed field measurements.
                        </div>
                      )}
                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="rounded-xl bg-slate-50 p-2.5">
                          <div className="text-xs text-slate-500">Distance</div>
                          <div className="text-sm font-bold text-slate-900">
                            {routeResult.total_distance_m != null
                              ? `${routeResult.total_distance_m} m`
                              : "Unavailable"}
                          </div>
                        </div>
                        <div className="rounded-xl bg-slate-50 p-2.5">
                          <div className="text-xs text-slate-500">Walk Time</div>
                          <div className="text-sm font-bold text-slate-900">
                            {routeResult.estimated_walking_time_min != null
                              ? `${routeResult.estimated_walking_time_min} min`
                              : "Unavailable"}
                          </div>
                        </div>
                        <div className="rounded-xl bg-slate-50 p-2.5">
                          <div className="text-xs text-slate-500">Path Cost</div>
                          <div className="text-sm font-bold text-gcu-maroon">
                            {routeResult.path_cost}
                          </div>
                        </div>
                      </div>

                      {routeResult.heuristic_details && (
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                          <div className="font-semibold text-slate-800">
                            {routeResult.heuristic_details.formula} ·{" "}
                            {routeResult.heuristic_details.heuristic_name}
                          </div>
                          <div className="mt-0.5 text-slate-500">
                            Admissible:{" "}
                            {routeResult.heuristic_details.admissible ? "Yes (optimal)" : "No"}
                          </div>
                        </div>
                      )}

                      {routeResult.instructions?.length > 0 && (
                        <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
                          {routeResult.instructions.map((step, i) => (
                            <div
                              key={i}
                              className="flex items-start gap-2 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs text-slate-700"
                            >
                              <Footprints className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gcu-maroon" />
                              <span>{step}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Filtered Campus Directory List */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">
                  Campus Directory ({filteredLocations.length})
                </h3>
                {loadingPage && <span className="text-xs text-slate-400">Loading...</span>}
              </div>
              <div className="max-h-[340px] space-y-2 overflow-y-auto pr-1">
                {filteredLocations.map((loc) => {
                  const style = getCategoryStyle(loc.dashboard_category);
                  const isFav = favoriteIds.has(loc.location_id);
                  return (
                    <div
                      key={loc.location_id}
                      className={`rounded-xl border p-3 transition ${
                        selectedLocation?.location_id === loc.location_id
                          ? "border-gcu-maroon bg-gcu-maroon/5"
                          : "border-slate-100 hover:border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedLocation(loc)}
                          className="text-left"
                        >
                          <div className="text-sm font-semibold text-slate-900">
                            {loc.location_name}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span
                              className={`rounded-full px-2 py-0.5 font-semibold ${style.bg} ${style.text}`}
                            >
                              {loc.dashboard_category || loc.category}
                            </span>
                            <span className="font-mono text-slate-400">{loc.location_id}</span>
                            {loc.building_block && (
                              <span className="text-slate-600">· {loc.building_block}</span>
                            )}
                            {loc.floor && <span className="text-slate-600">· {loc.floor}</span>}
                          </div>
                        </button>
                        {datasetMode === "verified" && (
                          <button
                            type="button"
                            onClick={() => toggleFavorite(loc.location_id)}
                            title={isFav ? "Remove favorite" : "Add favorite"}
                            className="rounded-lg p-1 text-slate-400 hover:bg-amber-50 hover:text-amber-500"
                          >
                            <Star
                              className={`h-4 w-4 ${
                                isFav ? "fill-amber-400 text-amber-500" : ""
                              }`}
                            />
                          </button>
                        )}
                      </div>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span
                          className={
                            loc.has_coordinates ? "text-emerald-700" : "text-amber-700"
                          }
                        >
                          {loc.has_coordinates
                            ? `${loc.latitude.toFixed(5)}, ${loc.longitude.toFixed(5)}`
                            : "Coordinate pending (searchable only)"}
                        </span>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => setOriginId(loc.location_id)}
                            className="rounded bg-slate-100 px-2 py-0.5 font-semibold text-slate-700 hover:bg-emerald-100 hover:text-emerald-800"
                          >
                            Start
                          </button>
                          <button
                            type="button"
                            onClick={() => setDestinationId(loc.location_id)}
                            className="rounded bg-gcu-maroon/10 px-2 py-0.5 font-semibold text-gcu-maroon hover:bg-gcu-maroon hover:text-white"
                          >
                            Go
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Column: Interactive Map + Student Activity Tabs */}
          <div className="space-y-5 lg:col-span-7">
            <CampusMap
              locations={activeLocationsList}
              originId={originId}
              destinationId={destinationId}
              selectedLocation={selectedLocation}
              routeResult={routeResult}
              demoEdges={demoGraph.edges || []}
              campusPaths={campusPaths}
              isDemoMode={datasetMode === "demo"}
              favoriteIds={favoriteIds}
              onSetOrigin={setOriginId}
              onSetDestination={setDestinationId}
              onToggleFavorite={toggleFavorite}
            />

            {/* Student Activity & Assistant Tabs */}
            <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex flex-wrap border-b border-slate-100 px-3 pt-2">
                {[
                  { id: "nearby", label: "Nearby Facilities", icon: MapPin },
                  { id: "favorites", label: `Favorites (${favorites.length})`, icon: Star },
                  { id: "history", label: "History & Frequent", icon: History },
                  { id: "assistant", label: "AI & Voice Assistant", icon: Sparkles },
                ].map((t) => {
                  const Icon = t.icon;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActiveSideTab(t.id)}
                      className={`flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-semibold transition sm:text-sm ${
                        activeSideTab === t.id
                          ? "border-gcu-maroon text-gcu-maroon"
                          : "border-transparent text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="p-4">
                {activeSideTab === "nearby" && (
                  <div>
                    <p className="mb-3 text-xs text-slate-500">
                      Nearest GPS-pinned facilities to{" "}
                      <span className="font-semibold text-slate-800">
                        {originNode?.location_name || "selected origin"}
                      </span>{" "}
                      (straight-line GPS proximity — actual walking distance requires verified path survey):
                    </p>
                    {nearbyFacilities.length === 0 ? (
                      <p className="text-sm text-slate-500">
                        Select a starting location with GPS coordinates to view nearby facilities.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {nearbyFacilities.map((f) => (
                          <div
                            key={f.location_id}
                            className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2"
                          >
                            <div>
                              <div className="text-xs font-bold text-slate-900">
                                {f.location_name}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                ~{f.gps_distance_m} m GPS proximity · {f.category}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setDestinationId(f.location_id);
                                setSelectedLocation(f);
                              }}
                              className="rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-gcu-maroon shadow-sm hover:bg-gcu-maroon hover:text-white"
                            >
                              Select
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {activeSideTab === "favorites" && (
                  <div>
                    {favorites.length === 0 ? (
                      <p className="text-sm text-slate-500">
                        No favorite locations yet. Click the star icon on any location to save it here.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {favorites.map((fav) => (
                          <div
                            key={fav.id}
                            className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2"
                          >
                            <div>
                              <div className="text-xs font-bold text-slate-900">
                                {fav.location.location_name}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {fav.location.building_block || fav.location.category}
                              </div>
                            </div>
                            <div className="flex gap-1">
                              <button
                                type="button"
                                onClick={() => setDestinationId(fav.location_id)}
                                className="rounded-lg bg-gcu-maroon px-2.5 py-1 text-xs font-semibold text-white"
                              >
                                Destination
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleFavorite(fav.location_id)}
                                className="rounded-lg p-1 text-slate-400 hover:text-red-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {activeSideTab === "history" && (
                  <div className="space-y-4">
                    {frequentlyVisited.length > 0 && (
                      <div>
                        <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                          Frequently Visited Destinations
                        </h4>
                        <div className="flex flex-wrap gap-2">
                          {frequentlyVisited.map((fv) => (
                            <button
                              key={fv.location_id}
                              type="button"
                              onClick={() => setDestinationId(fv.location_id)}
                              className="rounded-full border border-gcu-maroon/20 bg-gcu-maroon/5 px-3 py-1 text-xs font-semibold text-gcu-maroon"
                            >
                              {fv.location_name} ({fv.visit_count}×)
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Recent Navigation History
                      </h4>
                      {history.length > 0 && (
                        <button
                          type="button"
                          onClick={handleClearNavHistory}
                          className="text-xs font-semibold text-red-600 hover:underline"
                        >
                          Clear History
                        </button>
                      )}
                    </div>

                    {history.length === 0 ? (
                      <p className="text-sm text-slate-500">No navigation history recorded yet.</p>
                    ) : (
                      <div className="max-h-52 space-y-2 overflow-y-auto">
                        {history.map((h) => (
                          <div
                            key={h.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
                          >
                            <div>
                              <div className="font-semibold text-slate-900">
                                {h.from_name} → {h.to_name}
                              </div>
                              <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-500">
                                <span>{h.algorithm_used}</span>
                                <span>·</span>
                                <span className="capitalize">{h.dataset_mode}</span>
                                {h.total_distance_m != null && (
                                  <>
                                    <span>·</span>
                                    <span>{h.total_distance_m} m</span>
                                  </>
                                )}
                                <span className="flex items-center gap-1">
                                  <Clock className="h-3 w-3" />
                                  {new Date(h.created_at).toLocaleDateString()}
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                handleModeChange(h.dataset_mode === "demo" ? "demo" : "verified");
                                setOriginId(h.from_location_id);
                                setDestinationId(h.to_location_id);
                              }}
                              className="rounded-lg bg-white px-2.5 py-1 font-semibold text-gcu-maroon shadow-sm hover:bg-gcu-maroon hover:text-white"
                            >
                              Load
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {activeSideTab === "assistant" && (
                  <AssistantPanel
                    compact
                    currentLocationId={datasetMode === "verified" ? originId : "GCU023"}
                    onSelectDestination={(destId) => {
                      if (datasetMode !== "verified") {
                        setDatasetMode("verified");
                        setOriginId("GCU023");
                      }
                      setDestinationId(destId);
                    }}
                    onStartNavigation={(destId) => {
                      const safeOrigin = datasetMode === "verified" ? originId : "GCU023";
                      if (datasetMode !== "verified") {
                        setDatasetMode("verified");
                        setOriginId("GCU023");
                      }
                      setDestinationId(destId);
                      runNavigation(safeOrigin, destId, algorithm, "verified");
                    }}
                  />
                )}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
