const API_BASE = import.meta.env.VITE_API_BASE_URL || "";

export function getStoredToken() {
  return localStorage.getItem("gcu_nav_token") || "";
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem("gcu_nav_token", token);
  } else {
    localStorage.removeItem("gcu_nav_token");
  }
}

async function request(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  const token = getStoredToken();
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  if (!(options.body instanceof FormData) && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (options.responseType === "blob") {
    if (!res.ok) {
      throw new Error(`Export failed (${res.status})`);
    }
    return res.blob();
  }

  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { detail: text };
  }

  if (!res.ok) {
    const msg =
      (Array.isArray(data?.detail)
        ? data.detail.map((d) => d.msg || d.detail || JSON.stringify(d)).join("; ")
        : data?.detail) ||
      data?.message ||
      `Request failed (${res.status})`;
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  health: () => request("/api/health"),

  // Auth
  register: (payload) => request("/api/auth/register", { method: "POST", body: JSON.stringify(payload) }),
  login: (payload) => request("/api/auth/login", { method: "POST", body: JSON.stringify(payload) }),
  logout: () => request("/api/auth/logout", { method: "POST" }),
  adminSetupStatus: () => request("/api/auth/admin-setup-status"),
  bootstrapAdmin: (payload) => request("/api/auth/bootstrap-admin", { method: "POST", body: JSON.stringify(payload) }),
  forgotPassword: (email) => request("/api/auth/forgot-password", { method: "POST", body: JSON.stringify({ email }) }),
  resetPassword: (payload) => request("/api/auth/reset-password", { method: "POST", body: JSON.stringify(payload) }),
  getProfile: () => request("/api/auth/me"),
  updateProfile: (payload) => request("/api/auth/me", { method: "PUT", body: JSON.stringify(payload) }),

  // Campus data & navigation
  getLocations: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.q) qs.set("q", params.q);
    if (params.dashboard_category && params.dashboard_category !== "All") {
      qs.set("dashboard_category", params.dashboard_category);
    }
    if (params.has_coordinates !== undefined && params.has_coordinates !== null) {
      qs.set("has_coordinates", String(params.has_coordinates));
    }
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request(`/api/locations${suffix}`);
  },
  getPaths: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.survey_status) qs.set("survey_status", params.survey_status);
    if (params.accessible_only) qs.set("accessible_only", "true");
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request(`/api/paths${suffix}`);
  },
  getDemoGraph: () => request("/api/demo-graph"),
  navigate: (payload) => request("/api/navigate", { method: "POST", body: JSON.stringify(payload) }),
  compareAlgorithms: (payload) => request("/api/compare-algorithms", { method: "POST", body: JSON.stringify(payload) }),

  // Assistant & voice
  askAssistant: (query, currentLocationId = null) =>
    request("/api/assistant/query", {
      method: "POST",
      body: JSON.stringify({ query, current_location_id: currentLocationId }),
    }),
  sendVoiceCommand: (transcript, pendingDestinationId = null, currentLocationId = null) =>
    request("/api/voice/command", {
      method: "POST",
      body: JSON.stringify({
        transcript,
        pending_destination_id: pendingDestinationId,
        current_location_id: currentLocationId,
      }),
    }),

  // Student activity
  getFavorites: () => request("/api/user/favorites"),
  addFavorite: (locationId) => request(`/api/user/favorites/${encodeURIComponent(locationId)}`, { method: "POST" }),
  removeFavorite: (locationId) => request(`/api/user/favorites/${encodeURIComponent(locationId)}`, { method: "DELETE" }),
  getHistory: () => request("/api/user/history"),
  clearHistory: () => request("/api/user/history", { method: "DELETE" }),
  getSearchHistory: () => request("/api/user/search-history"),
  recordSearchHistory: (query, selectedLocationId = null) =>
    request("/api/user/search-history", {
      method: "POST",
      body: JSON.stringify({ query, selected_location_id: selectedLocationId }),
    }),
  clearSearchHistory: () => request("/api/user/search-history", { method: "DELETE" }),

  // Admin
  getAdminStats: () => request("/api/admin/stats"),
  createLocation: (payload) => request("/api/admin/locations", { method: "POST", body: JSON.stringify(payload) }),
  updateLocation: (id, payload) => request(`/api/admin/locations/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(payload) }),
  deleteLocation: (id) => request(`/api/admin/locations/${encodeURIComponent(id)}`, { method: "DELETE" }),
  createPath: (payload) => request("/api/admin/paths", { method: "POST", body: JSON.stringify(payload) }),
  updatePath: (id, payload) => request(`/api/admin/paths/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(payload) }),
  deletePath: (id) => request(`/api/admin/paths/${encodeURIComponent(id)}`, { method: "DELETE" }),
  previewImport: (file) => {
    const fd = new FormData();
    fd.append("file", file);
    return request("/api/admin/dataset/preview", { method: "POST", body: fd });
  },
  confirmImport: (payload) => request("/api/admin/dataset/confirm", { method: "POST", body: JSON.stringify(payload) }),
  exportDataset: () => request("/api/admin/dataset/export", { responseType: "blob" }),
};
