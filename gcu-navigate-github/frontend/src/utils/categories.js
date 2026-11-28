export const CATEGORY_STYLES = {
  "Academic Blocks": {
    color: "#581327",
    bg: "bg-[#581327]/10",
    text: "text-[#581327]",
    border: "border-[#581327]/25",
    short: "BLK",
  },
  Departments: {
    color: "#1D4ED8",
    bg: "bg-blue-50",
    text: "text-blue-700",
    border: "border-blue-200",
    short: "DEPT",
  },
  Laboratories: {
    color: "#7C3AED",
    bg: "bg-violet-50",
    text: "text-violet-700",
    border: "border-violet-200",
    short: "LAB",
  },
  Libraries: {
    color: "#0F766E",
    bg: "bg-teal-50",
    text: "text-teal-700",
    border: "border-teal-200",
    short: "LIB",
  },
  Restrooms: {
    color: "#0284C7",
    bg: "bg-sky-50",
    text: "text-sky-700",
    border: "border-sky-200",
    short: "WC",
  },
  "Administrative Offices": {
    color: "#B45309",
    bg: "bg-amber-50",
    text: "text-amber-800",
    border: "border-amber-200",
    short: "ADM",
  },
  "Food and Dining": {
    color: "#EA580C",
    bg: "bg-orange-50",
    text: "text-orange-700",
    border: "border-orange-200",
    short: "FOOD",
  },
  Hostels: {
    color: "#BE185D",
    bg: "bg-pink-50",
    text: "text-pink-700",
    border: "border-pink-200",
    short: "HSTL",
  },
  "Sports Facilities": {
    color: "#15803D",
    bg: "bg-emerald-50",
    text: "text-emerald-700",
    border: "border-emerald-200",
    short: "SPRT",
  },
  "Other Campus Facilities": {
    color: "#475569",
    bg: "bg-slate-100",
    text: "text-slate-700",
    border: "border-slate-200",
    short: "FAC",
  },
};

export function getCategoryStyle(dashboardCategory) {
  return CATEGORY_STYLES[dashboardCategory] || CATEGORY_STYLES["Other Campus Facilities"];
}

export function haversineClient(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
