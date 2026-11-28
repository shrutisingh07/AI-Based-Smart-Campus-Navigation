import React, { useState } from "react";
import { CheckCircle2, Save, ShieldCheck, UserCircle2 } from "lucide-react";
import Navbar from "../components/Navbar";
import { useAuth } from "../hooks/useAuth";
import { api } from "../services/api";

export default function ProfilePage() {
  const { user, refreshProfile } = useAuth();
  const [fullName, setFullName] = useState(user?.full_name || "");
  const [department, setDepartment] = useState(user?.department || "");
  const [studentIdCode, setStudentIdCode] = useState(user?.student_id_code || "");
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");
  const [error, setError] = useState("");

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg("");
    setError("");
    try {
      await api.updateProfile({
        full_name: fullName,
        department,
        student_id_code: studentIdCode,
      });
      await refreshProfile();
      setSavedMsg("Profile updated successfully.");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9F7]">
      <Navbar />
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-5">
            <div className="flex items-center gap-3.5">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gcu-maroon/10 text-gcu-maroon">
                <UserCircle2 className="h-8 w-8" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-slate-900">{user?.full_name}</h1>
                <p className="text-sm text-slate-500">{user?.email}</p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-gcu-maroon/10 px-3 py-1 text-xs font-bold capitalize text-gcu-maroon">
              <ShieldCheck className="h-3.5 w-3.5" />
              {user?.role} Account
            </span>
          </div>

          <form onSubmit={handleSave} className="mt-6 space-y-4">
            {savedMsg && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
                <CheckCircle2 className="h-4 w-4" />
                <span>{savedMsg}</span>
              </div>
            )}
            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                {error}
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Full Name</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-gcu-maroon"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Department
                </label>
                <input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="e.g. Computer Science & Engineering"
                  className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-gcu-maroon"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Student / Employee ID
                </label>
                <input
                  type="text"
                  value={studentIdCode}
                  onChange={(e) => setStudentIdCode(e.target.value)}
                  placeholder="e.g. 22BTCS001"
                  className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-gcu-maroon"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-gcu-maroon px-5 text-sm font-semibold text-white transition hover:bg-gcu-maroonDark disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              <span>{saving ? "Saving..." : "Save Profile"}</span>
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
