import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  Edit3,
  FileSpreadsheet,
  MapPin,
  Plus,
  Route,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import Navbar from "../components/Navbar";
import { api } from "../services/api";

const EMPTY_LOC = {
  location_id: "",
  signboard_no: "",
  location_name: "",
  category: "Building",
  subcategory: "",
  building_block: "",
  floor: "",
  room_number: "",
  latitude: "",
  longitude: "",
  coordinate_source: "Admin Entry",
  coordinate_status: "Provided",
  notes: "",
};

const EMPTY_PATH = {
  path_id: "",
  from_location_id: "",
  to_location_id: "",
  distance_m: "",
  path_type: "Walkway",
  bidirectional: true,
  accessible: true,
  estimated_walking_time_min: "",
  survey_status: "Pending",
  notes: "",
};

export default function AdminDashboard() {
  const [tab, setTab] = useState("locations"); // 'locations' | 'paths' | 'dataset'
  const [stats, setStats] = useState(null);
  const [locations, setLocations] = useState([]);
  const [paths, setPaths] = useState([]);
  const [locSearch, setLocSearch] = useState("");
  const [pathFilter, setPathFilter] = useState("All");

  // Modals / forms
  const [locModalOpen, setLocModalOpen] = useState(false);
  const [editingLocId, setEditingLocId] = useState(null);
  const [locForm, setLocForm] = useState(EMPTY_LOC);

  const [pathModalOpen, setPathModalOpen] = useState(false);
  const [editingPathId, setEditingPathId] = useState(null);
  const [pathForm, setPathForm] = useState(EMPTY_PATH);

  // Import/export
  const [importPreview, setImportPreview] = useState(null);
  const [replaceExisting, setReplaceExisting] = useState(false);
  const [importing, setImporting] = useState(false);

  const [feedback, setFeedback] = useState({ type: "", text: "" });
  const [loading, setLoading] = useState(true);

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    try {
      const [st, locs, pths] = await Promise.all([
        api.getAdminStats(),
        api.getLocations(),
        api.getPaths(),
      ]);
      setStats(st);
      setLocations(locs.locations || []);
      setPaths(pths.paths || []);
    } catch (err) {
      setFeedback({ type: "error", text: err.message });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  const showMsg = (type, text) => setFeedback({ type, text });

  // --- Location CRUD ---
  const openCreateLoc = () => {
    setEditingLocId(null);
    setLocForm(EMPTY_LOC);
    setLocModalOpen(true);
  };

  const openEditLoc = (loc) => {
    setEditingLocId(loc.location_id);
    setLocForm({
      location_id: loc.location_id,
      signboard_no: loc.signboard_no ?? "",
      location_name: loc.location_name,
      category: loc.category,
      subcategory: loc.subcategory || "",
      building_block: loc.building_block || "",
      floor: loc.floor || "",
      room_number: loc.room_number || "",
      latitude: loc.latitude ?? "",
      longitude: loc.longitude ?? "",
      coordinate_source: loc.coordinate_source || "",
      coordinate_status: loc.coordinate_status || "Coordinate pending",
      notes: loc.notes || "",
    });
    setLocModalOpen(true);
  };

  const saveLocation = async (e) => {
    e.preventDefault();
    try {
      const lat = locForm.latitude === "" ? null : Number(locForm.latitude);
      const lon = locForm.longitude === "" ? null : Number(locForm.longitude);
      if ((lat === null) !== (lon === null)) {
        showMsg("error", "Provide both Latitude and Longitude, or leave both blank.");
        return;
      }
      if (lat !== null && (Number.isNaN(lat) || lat < -90 || lat > 90)) {
        showMsg("error", "Latitude must be a valid number between -90 and 90.");
        return;
      }
      if (lon !== null && (Number.isNaN(lon) || lon < -180 || lon > 180)) {
        showMsg("error", "Longitude must be a valid number between -180 and 180.");
        return;
      }

      const payload = {
        ...locForm,
        signboard_no: locForm.signboard_no === "" ? null : Number(locForm.signboard_no),
        latitude: lat,
        longitude: lon,
      };

      if (editingLocId) {
        const { location_id: _, ...updates } = payload;
        await api.updateLocation(editingLocId, updates);
        showMsg("success", `Updated location ${editingLocId}.`);
      } else {
        await api.createLocation(payload);
        showMsg("success", `Created location ${payload.location_id}.`);
      }
      setLocModalOpen(false);
      await loadAdminData();
    } catch (err) {
      showMsg("error", err.message);
    }
  };

  const handleDeleteLoc = async (locId) => {
    if (!window.confirm(`Delete location ${locId} and any attached paths?`)) return;
    try {
      await api.deleteLocation(locId);
      showMsg("success", `Deleted location ${locId}.`);
      await loadAdminData();
    } catch (err) {
      showMsg("error", err.message);
    }
  };

  // --- Path CRUD ---
  const openCreatePath = () => {
    setEditingPathId(null);
    setPathForm({
      ...EMPTY_PATH,
      from_location_id: locations[0]?.location_id || "",
      to_location_id: locations[1]?.location_id || "",
    });
    setPathModalOpen(true);
  };

  const openEditPath = (p) => {
    setEditingPathId(p.path_id);
    setPathForm({
      path_id: p.path_id,
      from_location_id: p.from_location_id,
      to_location_id: p.to_location_id,
      distance_m: p.distance_m ?? "",
      path_type: p.path_type || "Walkway",
      bidirectional: Boolean(p.bidirectional),
      accessible: Boolean(p.accessible),
      estimated_walking_time_min: p.estimated_walking_time_min ?? "",
      survey_status: p.survey_status || "Pending",
      notes: p.notes || "",
    });
    setPathModalOpen(true);
  };

  const savePath = async (e) => {
    e.preventDefault();
    try {
      const dist = pathForm.distance_m === "" ? null : Number(pathForm.distance_m);
      const walkTime =
        pathForm.estimated_walking_time_min === ""
          ? null
          : Number(pathForm.estimated_walking_time_min);

      if (pathForm.survey_status === "Verified" && (!dist || dist <= 0)) {
        showMsg("error", "A Verified path must have a positive surveyed distance (meters).");
        return;
      }

      const payload = {
        ...pathForm,
        distance_m: dist,
        estimated_walking_time_min: walkTime,
      };

      if (editingPathId) {
        const { path_id: _, ...updates } = payload;
        await api.updatePath(editingPathId, updates);
        showMsg("success", `Updated path ${editingPathId}.`);
      } else {
        await api.createPath(payload);
        showMsg("success", `Created path ${payload.path_id}.`);
      }
      setPathModalOpen(false);
      await loadAdminData();
    } catch (err) {
      showMsg("error", err.message);
    }
  };

  const handleDeletePath = async (pid) => {
    if (!window.confirm(`Delete path ${pid}?`)) return;
    try {
      await api.deletePath(pid);
      showMsg("success", `Deleted path ${pid}.`);
      await loadAdminData();
    } catch (err) {
      showMsg("error", err.message);
    }
  };

  // --- Dataset Import / Export ---
  const handleFilePreview = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback({ type: "", text: "" });
    try {
      const prev = await api.previewImport(file);
      setImportPreview(prev);
    } catch (err) {
      showMsg("error", err.message);
    }
  };

  const handleConfirmImport = async () => {
    if (!importPreview?.valid) return;
    setImporting(true);
    try {
      const res = await api.confirmImport({
        sheet_type: importPreview.sheet_type,
        locations: importPreview.locations,
        paths: importPreview.paths,
        replace_existing: replaceExisting,
      });
      showMsg(
        "success",
        `${res.message} (${res.locations_processed} locations, ${res.paths_processed} paths)`
      );
      setImportPreview(null);
      await loadAdminData();
    } catch (err) {
      showMsg("error", err.message);
    } finally {
      setImporting(false);
    }
  };

  const handleExport = async () => {
    try {
      const blob = await api.exportDataset();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "gcu_campus_dataset.xlsx";
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      showMsg("error", err.message);
    }
  };

  const filteredLocations = locations.filter((l) => {
    const q = locSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      l.location_name.toLowerCase().includes(q) ||
      l.location_id.toLowerCase().includes(q) ||
      l.category.toLowerCase().includes(q) ||
      (l.building_block || "").toLowerCase().includes(q)
    );
  });

  const filteredPaths = paths.filter((p) => {
    if (pathFilter === "All") return true;
    return p.survey_status === pathFilter;
  });

  return (
    <div className="min-h-screen bg-[#FAF9F7]">
      <Navbar />
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gcu-maroon">
              <ShieldCheck className="h-4 w-4" /> Administrator Control Center
            </div>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">
              Campus Dataset & Path Network Manager
            </h1>
          </div>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-2 rounded-xl border border-gcu-maroon bg-white px-4 py-2 text-sm font-semibold text-gcu-maroon shadow-sm transition hover:bg-gcu-maroon hover:text-white"
          >
            <Download className="h-4 w-4" />
            <span>Export 2-Sheet Workbook (.xlsx)</span>
          </button>
        </div>

        {feedback.text && (
          <div
            className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm ${
              feedback.type === "error"
                ? "border-red-200 bg-red-50 text-red-700"
                : "border-emerald-200 bg-emerald-50 text-emerald-800"
            }`}
          >
            <span>{feedback.text}</span>
            <button onClick={() => setFeedback({ type: "", text: "" })}>
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Stats Row */}
        {stats && (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500">Total Locations</div>
              <div className="mt-1 text-2xl font-bold text-slate-900">{stats.total_locations}</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500">Verified Paths</div>
              <div className="mt-1 text-2xl font-bold text-emerald-700">{stats.verified_paths}</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500">Pending Coordinates</div>
              <div className="mt-1 text-2xl font-bold text-amber-600">
                {stats.pending_coordinates}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500">Pending Paths</div>
              <div className="mt-1 text-2xl font-bold text-amber-600">{stats.pending_paths}</div>
            </div>
            <div className="col-span-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:col-span-1">
              <div className="text-xs font-medium text-slate-500">Validation Status</div>
              <div className="mt-1 text-sm font-bold text-gcu-maroon">
                {stats.dataset_validation_status}
              </div>
            </div>
          </div>
        )}

        {stats?.validation_issues?.length > 0 && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
            <div className="mb-1 flex items-center gap-1.5 font-bold">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              Dataset Integrity Notes
            </div>
            <ul className="list-disc space-y-0.5 pl-5">
              {stats.validation_issues.map((issue, idx) => (
                <li key={idx}>{issue}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
          {[
            { id: "locations", label: `Locations (${locations.length})`, icon: MapPin },
            { id: "paths", label: `Pedestrian Paths (${paths.length})`, icon: Route },
            { id: "dataset", label: "Excel / CSV Import & Export", icon: Database },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
                  tab === t.id
                    ? "bg-gcu-maroon text-white shadow-sm"
                    : "bg-white text-slate-600 hover:bg-slate-100"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Locations Tab */}
        {tab === "locations" && (
          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
              <div className="relative w-full max-w-sm">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={locSearch}
                  onChange={(e) => setLocSearch(e.target.value)}
                  placeholder="Filter locations by ID, name, block..."
                  className="h-9 w-full rounded-xl border border-slate-200 pl-9 pr-3 text-sm outline-none focus:border-gcu-maroon"
                />
              </div>
              <button
                type="button"
                onClick={openCreateLoc}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gcu-maroon px-4 py-2 text-xs font-bold text-white hover:bg-gcu-maroonDark"
              >
                <Plus className="h-4 w-4" /> Add Location
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">ID</th>
                    <th className="px-4 py-3">Name</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Block / Floor</th>
                    <th className="px-4 py-3">Coordinates</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLocations.map((loc) => (
                    <tr key={loc.location_id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono font-semibold text-gcu-maroon">
                        {loc.location_id}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        {loc.location_name}
                        {loc.signboard_no && (
                          <span className="ml-1.5 text-xs text-slate-400">
                            #{loc.signboard_no}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{loc.category}</td>
                      <td className="px-4 py-3 text-slate-600">
                        {[loc.building_block, loc.floor, loc.room_number].filter(Boolean).join(" · ") || "—"}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">
                        {loc.has_coordinates
                          ? `${loc.latitude.toFixed(5)}, ${loc.longitude.toFixed(5)}`
                          : "—"}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            loc.coordinate_status === "Provided"
                              ? "bg-emerald-50 text-emerald-700"
                              : loc.coordinate_status === "Coordinate pending"
                              ? "bg-amber-50 text-amber-700"
                              : "bg-blue-50 text-blue-700"
                          }`}
                        >
                          {loc.coordinate_status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex gap-1">
                          <button
                            type="button"
                            onClick={() => openEditLoc(loc)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-gcu-maroon"
                            title="Edit location"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteLoc(loc.location_id)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                            title="Delete location"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Paths Tab */}
        {tab === "paths" && (
          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
              <div className="flex gap-1.5 text-xs font-semibold">
                {["All", "Verified", "Pending"].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setPathFilter(st)}
                    className={`rounded-lg px-3 py-1.5 ${
                      pathFilter === st
                        ? "bg-gcu-maroon text-white"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={openCreatePath}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gcu-maroon px-4 py-2 text-xs font-bold text-white hover:bg-gcu-maroonDark"
              >
                <Plus className="h-4 w-4" /> Add Pedestrian Path
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Path ID</th>
                    <th className="px-4 py-3">From → To</th>
                    <th className="px-4 py-3">Distance (m)</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Properties</th>
                    <th className="px-4 py-3">Survey Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPaths.map((p) => (
                    <tr key={p.path_id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono font-semibold text-gcu-maroon">
                        {p.path_id}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">
                          {p.from_location_name} → {p.to_location_name}
                        </div>
                        <div className="font-mono text-[11px] text-slate-400">
                          {p.from_location_id} → {p.to_location_id}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono">
                        {p.distance_m != null ? `${p.distance_m} m` : "Pending survey"}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{p.path_type}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {p.bidirectional ? "Bidirectional" : "One-way"} ·{" "}
                        {p.accessible ? "Accessible" : "Stairs/Step"}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            p.survey_status === "Verified"
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-amber-50 text-amber-700"
                          }`}
                        >
                          {p.survey_status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex gap-1">
                          <button
                            type="button"
                            onClick={() => openEditPath(p)}
                            className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-gcu-maroon hover:text-white"
                          >
                            Edit / Verify
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeletePath(p.path_id)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Dataset Import / Export Tab */}
        {tab === "dataset" && (
          <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <FileSpreadsheet className="h-5 w-5 text-gcu-maroon" />
                  Import Excel (.xlsx) or CSV Dataset
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Validates required columns, duplicate IDs, negative distances, and coordinate
                  ranges before committing to the database.
                </p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-gcu-maroon px-4 py-2.5 text-sm font-semibold text-white hover:bg-gcu-maroonDark">
                <Upload className="h-4 w-4" />
                <span>Select .xlsx or .csv File</span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleFilePreview}
                  className="hidden"
                />
              </label>
            </div>

            {importPreview && (
              <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-bold text-slate-900">
                    Preview ({importPreview.sheet_type}) — {importPreview.locations_count} locations,{" "}
                    {importPreview.paths_count} paths
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                      importPreview.valid
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-red-100 text-red-800"
                    }`}
                  >
                    {importPreview.valid ? "Validation Passed" : "Validation Failed"}
                  </span>
                </div>

                {importPreview.errors?.length > 0 && (
                  <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                    <div className="font-bold">Errors (must fix before import):</div>
                    <ul className="mt-1 list-disc pl-5">
                      {importPreview.errors.map((e, i) => (
                        <li key={i}>{e}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {importPreview.warnings?.length > 0 && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                    <div className="font-bold">Warnings:</div>
                    <ul className="mt-1 list-disc pl-5">
                      {importPreview.warnings.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {importPreview.valid && (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={replaceExisting}
                        onChange={(e) => setReplaceExisting(e.target.checked)}
                      />
                      <span>Replace existing rows (otherwise upsert by ID)</span>
                    </label>
                    <button
                      type="button"
                      disabled={importing}
                      onClick={handleConfirmImport}
                      className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>{importing ? "Importing..." : "Confirm & Persist to Database"}</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {loading && (
          <div className="text-center text-xs text-slate-400">Refreshing dataset...</div>
        )}
      </main>

      {/* Location Modal */}
      {locModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                {editingLocId ? `Edit Location (${editingLocId})` : "Add Campus Location"}
              </h3>
              <button onClick={() => setLocModalOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={saveLocation} className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Location ID *</label>
                  <input
                    required
                    disabled={Boolean(editingLocId)}
                    value={locForm.location_id}
                    onChange={(e) => setLocForm({ ...locForm, location_id: e.target.value })}
                    placeholder="GCU076"
                    className="h-9 w-full rounded-lg border border-slate-200 px-3 disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Signboard No</label>
                  <input
                    type="number"
                    value={locForm.signboard_no}
                    onChange={(e) => setLocForm({ ...locForm, signboard_no: e.target.value })}
                    className="h-9 w-full rounded-lg border border-slate-200 px-3"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Location Name *</label>
                <input
                  required
                  value={locForm.location_name}
                  onChange={(e) => setLocForm({ ...locForm, location_name: e.target.value })}
                  className="h-9 w-full rounded-lg border border-slate-200 px-3"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Category *</label>
                  <input
                    required
                    value={locForm.category}
                    onChange={(e) => setLocForm({ ...locForm, category: e.target.value })}
                    className="h-9 w-full rounded-lg border border-slate-200 px-3"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Subcategory</label>
                  <input
                    value={locForm.subcategory}
                    onChange={(e) => setLocForm({ ...locForm, subcategory: e.target.value })}
                    className="h-9 w-full rounded-lg border border-slate-200 px-3"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Block</label>
                  <input
                    value={locForm.building_block}
                    onChange={(e) => setLocForm({ ...locForm, building_block: e.target.value })}
                    className="h-9 w-full rounded-lg border border-slate-200 px-2.5"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Floor</label>
                  <input
                    value={locForm.floor}
                    onChange={(e) => setLocForm({ ...locForm, floor: e.target.value })}
                    className="h-9 w-full rounded-lg border border-slate-200 px-2.5"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Room</label>
                  <input
                    value={locForm.room_number}
                    onChange={(e) => setLocForm({ ...locForm, room_number: e.target.value })}
                    className="h-9 w-full rounded-lg border border-slate-200 px-2.5"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Latitude</label>
                  <input
                    type="number"
                    step="any"
                    value={locForm.latitude}
                    onChange={(e) => setLocForm({ ...locForm, latitude: e.target.value })}
                    placeholder="13.02518"
                    className="h-9 w-full rounded-lg border border-slate-200 px-3"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Longitude</label>
                  <input
                    type="number"
                    step="any"
                    value={locForm.longitude}
                    onChange={(e) => setLocForm({ ...locForm, longitude: e.target.value })}
                    placeholder="77.70710"
                    className="h-9 w-full rounded-lg border border-slate-200 px-3"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Coordinate Source</label>
                  <input
                    value={locForm.coordinate_source}
                    onChange={(e) => setLocForm({ ...locForm, coordinate_source: e.target.value })}
                    className="h-9 w-full rounded-lg border border-slate-200 px-3"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Coordinate Status</label>
                  <select
                    value={locForm.coordinate_status}
                    onChange={(e) => setLocForm({ ...locForm, coordinate_status: e.target.value })}
                    className="h-9 w-full rounded-lg border border-slate-200 px-2.5"
                  >
                    <option value="Provided">Provided</option>
                    <option value="Coordinate pending">Coordinate pending</option>
                    <option value="Verify shared pin">Verify shared pin</option>
                    <option value="Verify pin">Verify pin</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Notes</label>
                <input
                  value={locForm.notes}
                  onChange={(e) => setLocForm({ ...locForm, notes: e.target.value })}
                  className="h-9 w-full rounded-lg border border-slate-200 px-3"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setLocModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-gcu-maroon px-4 py-2 text-xs font-bold text-white"
                >
                  Save Location
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Path Modal */}
      {pathModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                {editingPathId ? `Edit / Verify Path (${editingPathId})` : "Add Pedestrian Path"}
              </h3>
              <button onClick={() => setPathModalOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={savePath} className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Path ID *</label>
                  <input
                    required
                    disabled={Boolean(editingPathId)}
                    value={pathForm.path_id}
                    onChange={(e) => setPathForm({ ...pathForm, path_id: e.target.value })}
                    placeholder="PATH019"
                    className="h-9 w-full rounded-lg border border-slate-200 px-3 disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Survey Status *</label>
                  <select
                    value={pathForm.survey_status}
                    onChange={(e) => setPathForm({ ...pathForm, survey_status: e.target.value })}
                    className="h-9 w-full rounded-lg border border-slate-200 px-2.5"
                  >
                    <option value="Pending">Pending</option>
                    <option value="Verified">Verified</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold">From Location *</label>
                <select
                  value={pathForm.from_location_id}
                  onChange={(e) => setPathForm({ ...pathForm, from_location_id: e.target.value })}
                  className="h-9 w-full rounded-lg border border-slate-200 px-2.5"
                >
                  {locations.map((l) => (
                    <option key={l.location_id} value={l.location_id}>
                      {l.location_name} ({l.location_id})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">To Location *</label>
                <select
                  value={pathForm.to_location_id}
                  onChange={(e) => setPathForm({ ...pathForm, to_location_id: e.target.value })}
                  className="h-9 w-full rounded-lg border border-slate-200 px-2.5"
                >
                  {locations.map((l) => (
                    <option key={l.location_id} value={l.location_id}>
                      {l.location_name} ({l.location_id})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Distance (m)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={pathForm.distance_m}
                    onChange={(e) => setPathForm({ ...pathForm, distance_m: e.target.value })}
                    placeholder="45.0"
                    className="h-9 w-full rounded-lg border border-slate-200 px-2.5"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Walk Time (min)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={pathForm.estimated_walking_time_min}
                    onChange={(e) =>
                      setPathForm({ ...pathForm, estimated_walking_time_min: e.target.value })
                    }
                    placeholder="Auto if empty"
                    className="h-9 w-full rounded-lg border border-slate-200 px-2.5"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Path Type</label>
                  <select
                    value={pathForm.path_type}
                    onChange={(e) => setPathForm({ ...pathForm, path_type: e.target.value })}
                    className="h-9 w-full rounded-lg border border-slate-200 px-2"
                  >
                    <option value="Walkway">Walkway</option>
                    <option value="Corridor">Corridor</option>
                    <option value="Ramp">Ramp</option>
                    <option value="Stairs">Stairs</option>
                  </select>
                </div>
              </div>

              <div className="flex gap-5 pt-1 text-xs font-semibold">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={pathForm.bidirectional}
                    onChange={(e) => setPathForm({ ...pathForm, bidirectional: e.target.checked })}
                  />
                  <span>Bidirectional</span>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={pathForm.accessible}
                    onChange={(e) => setPathForm({ ...pathForm, accessible: e.target.checked })}
                  />
                  <span>Wheelchair Accessible</span>
                </label>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold">Notes</label>
                <input
                  value={pathForm.notes}
                  onChange={(e) => setPathForm({ ...pathForm, notes: e.target.value })}
                  className="h-9 w-full rounded-lg border border-slate-200 px-3"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPathModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-gcu-maroon px-4 py-2 text-xs font-bold text-white"
                >
                  Save Path
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
