import {
  LayoutDashboard,
  Film,
  Armchair,
  CalendarDays,
  TicketCheck,
  Settings,
} from "lucide-react";

export const ADMIN_NAV = [
  {
    name: "Dashboard & Reports",
    path: "/admin/dashboard",
    icon: LayoutDashboard,
    keywords: ["sales", "occupancy", "kpi", "analytics", "overview"],
  },
  {
    name: "Movies",
    path: "/admin/movies",
    icon: Film,
    keywords: ["catalog", "films", "dcp", "releases", "genres"],
  },
  {
    name: "Auditoriums & Seats",
    path: "/admin/auditoriums",
    icon: Armchair,
    keywords: ["halls", "seating", "layout", "imax", "vip"],
  },
  {
    name: "Showtimes",
    path: "/admin/showtimes",
    icon: CalendarDays,
    keywords: ["schedule", "gantt", "sessions", "slots"],
  },
  {
    name: "Bookings",
    path: "/admin/bookings",
    icon: TicketCheck,
    keywords: ["orders", "tickets", "qr", "scanner", "refunds"],
  },
  {
    name: "Settings",
    path: "/admin/settings",
    icon: Settings,
    keywords: ["access", "roles", "system", "preferences"],
  },
];
