import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import Navbar from "../components/Navbar";
import AssistantPanel from "../components/AssistantPanel";
import { api } from "../services/api";

export default function AssistantPage() {
  const navigate = useNavigate();
  const [locations, setLocations] = useState([]);
  const [originId, setOriginId] = useState("GCU023");

  useEffect(() => {
    api
      .getLocations()
      .then((res) => setLocations(res.locations || []))
      .catch(() => {});
  }, []);

  const handleStartNav = (destId) => {
    navigate(`/dashboard?from=${encodeURIComponent(originId)}&to=${encodeURIComponent(destId)}&autostart=1`);
  };

  return (
    <div className="min-h-screen bg-[#FAF9F7]">
      <Navbar />
      <main className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">AI & Voice Campus Assistant</h1>
            <p className="text-sm text-slate-600">
              Ask natural-language questions or use single-turn voice commands grounded in the GCU dataset.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-slate-600">Your Current Location:</label>
            <select
              value={originId}
              onChange={(e) => setOriginId(e.target.value)}
              className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 outline-none focus:border-gcu-maroon"
            >
              {locations.map((l) => (
                <option key={l.location_id} value={l.location_id}>
                  {l.location_name} ({l.location_id})
                </option>
              ))}
            </select>
          </div>
        </div>

        <AssistantPanel
          currentLocationId={originId}
          onSelectDestination={(destId) =>
            navigate(`/dashboard?from=${encodeURIComponent(originId)}&to=${encodeURIComponent(destId)}`)
          }
          onStartNavigation={handleStartNav}
        />
      </main>
    </div>
  );
}
