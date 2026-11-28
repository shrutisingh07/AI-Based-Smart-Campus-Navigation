import React, { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  BarChart3,
  Bot,
  Compass,
  LogOut,
  Menu,
  ShieldCheck,
  UserCircle2,
  X,
} from "lucide-react";
import { useAuth } from "../hooks/useAuth";

export default function Navbar() {
  const { user, isAdmin, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = [
    { to: "/dashboard", label: "Campus Map & Navigate", icon: Compass },
    { to: "/compare", label: "Algorithm Comparison", icon: BarChart3 },
    { to: "/assistant", label: "AI & Voice Assistant", icon: Bot },
    { to: "/profile", label: "Profile", icon: UserCircle2 },
  ];

  if (isAdmin) {
    navItems.push({ to: "/admin", label: "Admin Portal", icon: ShieldCheck });
  }

  const handleLogout = async () => {
    await logout();
    navigate("/auth");
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
        <Link to="/dashboard" className="flex items-center gap-3">
          <img
            src="/gcu-logo.jpg"
            alt="Garden City University Logo"
            className="h-10 w-10 rounded-lg border border-gcu-maroon/20 object-cover shadow-sm"
          />
          <div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-bold tracking-tight text-gcu-maroon">
                GCU Navigate
              </span>
              <span className="hidden rounded-full bg-gcu-amber/15 px-2 py-0.5 text-[11px] font-semibold text-amber-800 sm:inline-block">
                Smart Campus
              </span>
            </div>
            <p className="text-xs text-slate-500">Garden City University, Bengaluru</p>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-1 lg:flex">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition ${
                  active
                    ? "bg-gcu-maroon text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* User Controls */}
        <div className="hidden items-center gap-3 lg:flex">
          <div className="text-right">
            <div className="text-sm font-semibold text-slate-800">{user?.full_name}</div>
            <div className="flex items-center justify-end gap-1.5 text-xs text-slate-500">
              <span
                className={`inline-block h-1.5 w-1.5 rounded-full ${
                  isAdmin ? "bg-gcu-amber" : "bg-emerald-500"
                }`}
              />
              <span className="capitalize">{user?.role || "student"}</span>
            </div>
          </div>
          <button
            onClick={handleLogout}
            title="Sign out"
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700"
          >
            <LogOut className="h-4 w-4" />
            <span>Logout</span>
          </button>
        </div>

        {/* Mobile menu toggle */}
        <button
          onClick={() => setMobileOpen((v) => !v)}
          className="rounded-lg border border-slate-200 p-2 text-slate-700 lg:hidden"
          aria-label="Toggle navigation menu"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-3 lg:hidden">
          <div className="mb-3 flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
            <div>
              <div className="text-sm font-semibold text-slate-800">{user?.full_name}</div>
              <div className="text-xs capitalize text-slate-500">
                {user?.email} · {user?.role}
              </div>
            </div>
          </div>
          <div className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = location.pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium ${
                    active
                      ? "bg-gcu-maroon text-white"
                      : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
            <button
              onClick={handleLogout}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-red-600 hover:bg-red-50"
            >
              <LogOut className="h-4 w-4" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
