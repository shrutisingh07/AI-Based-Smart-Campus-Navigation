import React, { useEffect, useMemo, useRef } from "react";
import L from "leaflet";
import {
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  useMap,
} from "react-leaflet";
import { Minus, Plus, RotateCcw, Star } from "lucide-react";
import { getCategoryStyle } from "../utils/categories";

const GCU_CENTER = [13.02518, 77.70695];
const DEFAULT_ZOOM = 18;

function createPinIcon(color, badgeText, roleHighlight = null) {
  const ring =
    roleHighlight === "origin"
      ? "box-shadow: 0 0 0 4px rgba(16,185,129,0.4), 0 4px 10px rgba(0,0,0,0.3); background:#059669;"
      : roleHighlight === "destination"
      ? "box-shadow: 0 0 0 4px rgba(232,130,36,0.45), 0 4px 10px rgba(0,0,0,0.3); background:#581327;"
      : roleHighlight === "waypoint"
      ? "box-shadow: 0 0 0 3px rgba(88,19,39,0.3); background:#E88224;"
      : `background:${color};`;

  const size = roleHighlight ? 32 : 26;
  const label =
    roleHighlight === "origin"
      ? "A"
      : roleHighlight === "destination"
      ? "B"
      : badgeText;

  return L.divIcon({
    className: "",
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
    html: `<div class="gcu-marker-pin" style="width:${size}px;height:${size}px;${ring}color:#fff;font-size:9px;font-weight:700;letter-spacing:-0.02em;">${label}</div>`,
  });
}

function MapController({ selectedLocation, routeCoordinates, resetTrigger }) {
  const map = useMap();

  useEffect(() => {
    if (routeCoordinates && routeCoordinates.length >= 2) {
      const bounds = L.latLngBounds(routeCoordinates);
      map.fitBounds(bounds, { padding: [45, 45], maxZoom: 19 });
    }
  }, [routeCoordinates, map]);

  useEffect(() => {
    if (selectedLocation?.has_coordinates) {
      map.flyTo([selectedLocation.latitude, selectedLocation.longitude], 19, {
        duration: 0.6,
      });
    }
  }, [selectedLocation, map]);

  useEffect(() => {
    if (resetTrigger > 0) {
      map.setView(GCU_CENTER, DEFAULT_ZOOM);
    }
  }, [resetTrigger, map]);

  return null;
}

function MapControlButtons({ onReset }) {
  const map = useMap();
  return (
    <div className="leaflet-top leaflet-right pointer-events-auto m-3 flex flex-col gap-1.5">
      <button
        type="button"
        onClick={() => map.zoomIn()}
        title="Zoom in"
        className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 shadow-md transition hover:bg-slate-50"
      >
        <Plus className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={() => map.zoomOut()}
        title="Zoom out"
        className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 shadow-md transition hover:bg-slate-50"
      >
        <Minus className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={onReset}
        title="Reset map view"
        className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-gcu-maroon shadow-md transition hover:bg-gcu-maroon hover:text-white"
      >
        <RotateCcw className="h-4 w-4" />
      </button>
    </div>
  );
}

export default function CampusMap({
  locations = [],
  originId = "",
  destinationId = "",
  selectedLocation = null,
  routeResult = null,
  demoEdges = [],
  campusPaths = [],
  isDemoMode = false,
  favoriteIds = new Set(),
  onSetOrigin,
  onSetDestination,
  onToggleFavorite,
}) {
  const [resetTrigger, setResetTrigger] = React.useState(0);
  const mapWrapperRef = useRef(null);

  // Group locations sharing exact GPS coordinates so overlapping pins stay accessible without inventing coordinates
  const pinGroups = useMemo(() => {
    const groups = new Map();
    for (const loc of locations) {
      if (!loc.has_coordinates || loc.latitude == null || loc.longitude == null) continue;
      const key = `${Number(loc.latitude).toFixed(6)},${Number(loc.longitude).toFixed(6)}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(loc);
    }
    return Array.from(groups.values());
  }, [locations]);

  const routePathSet = useMemo(() => new Set(routeResult?.path || []), [routeResult]);

  const routeCoordinates = useMemo(() => {
    if (!routeResult?.connected || !routeResult?.path_nodes?.length) return [];
    return routeResult.path_nodes
      .filter((n) => n.latitude != null && n.longitude != null)
      .map((n) => [n.latitude, n.longitude]);
  }, [routeResult]);

  const nodeMap = useMemo(() => {
    const m = new Map();
    for (const loc of locations) m.set(loc.location_id, loc);
    return m;
  }, [locations]);

  return (
    <div
      ref={mapWrapperRef}
      className="relative h-[430px] w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-sm sm:h-[500px]"
    >
      <MapContainer
        center={GCU_CENTER}
        zoom={DEFAULT_ZOOM}
        maxZoom={21}
        minZoom={15}
        zoomControl={false}
        className="h-full w-full"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={21}
          maxNativeZoom={19}
        />

        <MapController
          selectedLocation={selectedLocation}
          routeCoordinates={routeCoordinates}
          resetTrigger={resetTrigger}
        />
        <MapControlButtons
          onReset={() => setResetTrigger((n) => n + 1)}
        />

        {/* Render campus pedestrian network edges (Sample Demo or GCU Campus) */}
        {(isDemoMode ? demoEdges : campusPaths).map((edge) => {
          const u = nodeMap.get(edge.from_location_id);
          const v = nodeMap.get(edge.to_location_id);
          if (!u?.has_coordinates || !v?.has_coordinates) return null;
          const isVerifiedEdge = edge.survey_status === "Verified";
          return (
            <Polyline
              key={edge.path_id}
              positions={[
                [u.latitude, u.longitude],
                [v.latitude, v.longitude],
              ]}
              pathOptions={{
                color: isVerifiedEdge ? "#059669" : "#94A3B8",
                weight: isVerifiedEdge ? 2.5 : 2,
                dashArray: isVerifiedEdge ? undefined : "4 6",
                opacity: isVerifiedEdge ? 0.75 : 0.65,
              }}
            />
          );
        })}

        {/* Active calculated route polyline */}
        {routeCoordinates.length >= 2 && (
          <Polyline
            positions={routeCoordinates}
            pathOptions={{
              color: "#581327",
              weight: 5,
              opacity: 0.92,
            }}
          />
        )}

        {/* Markers grouped by exact coordinate */}
        {pinGroups.map((group) => {
          const primary = group[0];
          const hasOrigin = group.some((l) => l.location_id === originId);
          const hasDest = group.some((l) => l.location_id === destinationId);
          const hasWaypoint = group.some(
            (l) =>
              routePathSet.has(l.location_id) &&
              l.location_id !== originId &&
              l.location_id !== destinationId
          );

          const roleHighlight = hasOrigin
            ? "origin"
            : hasDest
            ? "destination"
            : hasWaypoint
            ? "waypoint"
            : null;

          const style = getCategoryStyle(primary.dashboard_category);
          const badge = group.length > 1 ? `${group.length}x` : style.short;

          return (
            <Marker
              key={`${primary.latitude}-${primary.longitude}`}
              position={[primary.latitude, primary.longitude]}
              icon={createPinIcon(style.color, badge, roleHighlight)}
            >
              <Popup maxWidth={310}>
                <div className="space-y-2.5 py-1">
                  {group.length > 1 && (
                    <div className="rounded bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-800">
                      {group.length} campus entries share this GPS pin ({primary.latitude.toFixed(5)},{" "}
                      {primary.longitude.toFixed(5)})
                    </div>
                  )}
                  {group.map((loc) => {
                    const isFav = favoriteIds.has(loc.location_id);
                    const catStyle = getCategoryStyle(loc.dashboard_category);
                    return (
                      <div
                        key={loc.location_id}
                        className="border-b border-slate-100 pb-2 last:border-none last:pb-0"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-sm font-bold text-slate-900">
                              {loc.location_name}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1">
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${catStyle.bg} ${catStyle.text}`}
                              >
                                {loc.dashboard_category}
                              </span>
                              <span className="text-[11px] text-slate-500">
                                {loc.location_id}
                                {loc.signboard_no ? ` · Sign #${loc.signboard_no}` : ""}
                              </span>
                            </div>
                          </div>
                          {onToggleFavorite && (
                            <button
                              type="button"
                              onClick={() => onToggleFavorite(loc.location_id)}
                              title={isFav ? "Remove favorite" : "Add to favorites"}
                              className="rounded p-1 text-slate-400 hover:bg-amber-50 hover:text-amber-500"
                            >
                              <Star
                                className={`h-4 w-4 ${
                                  isFav ? "fill-amber-400 text-amber-500" : ""
                                }`}
                              />
                            </button>
                          )}
                        </div>
                        {(loc.building_block || loc.floor || loc.room_number) && (
                          <div className="mt-1 text-xs text-slate-600">
                            {[loc.building_block, loc.floor, loc.room_number && `Rm ${loc.room_number}`]
                              .filter(Boolean)
                              .join(" · ")}
                          </div>
                        )}
                        <div className="mt-1 text-[11px] text-slate-500">
                          Status: {loc.coordinate_status}
                        </div>
                        <div className="mt-2 flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => onSetOrigin?.(loc.location_id)}
                            className="rounded bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                          >
                            Set Start
                          </button>
                          <button
                            type="button"
                            onClick={() => onSetDestination?.(loc.location_id)}
                            className="rounded bg-gcu-maroon px-2 py-1 text-[11px] font-semibold text-white hover:bg-gcu-maroonDark"
                          >
                            Set Destination
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>

      {/* Map Legend Overlay */}
      <div className="pointer-events-none absolute bottom-3 left-3 z-[400] flex flex-wrap gap-1.5 rounded-xl border border-slate-200/90 bg-white/95 px-3 py-2 text-[11px] font-medium text-slate-700 shadow-md backdrop-blur">
        <span className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> Origin (A)
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-gcu-maroon" /> Destination (B)
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-gcu-amber" /> Waypoint
        </span>
        {isDemoMode && (
          <span className="rounded bg-amber-100 px-1.5 py-0.5 font-semibold text-amber-800">
            Sample Demo Graph Mode
          </span>
        )}
      </div>
    </div>
  );
}
