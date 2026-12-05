import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Bell,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  X,
} from "lucide-react";
import { useAuth } from "../../context/useAuth";
import { cinemaService } from "../../services/cinemaService";
import { ADMIN_NAV } from "./adminNav";

function getInitials(name) {
  if (!name || typeof name !== "string") return "OP";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getRoleSubtitle(user) {
  if (user?.title) return user.title;
  if (user?.role === "scanner") {
    return user.assignedGate ? `Scanner • ${user.assignedGate}` : "Gate Scanner";
  }
  return "Super Administrator";
}

/**
 * Sticky topbar for AdminLayout with sidebar controls, quick search, live pill, notifications, and profile menu.
 */
export default function AdminTopbar({
  collapsed,
  onToggleCollapse,
  onOpenMobile,
  searchQuery,
  onSearchChange,
  activeNavItem,
}) {
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const [searchFocused, setSearchFocused] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [opsNotifications, setOpsNotifications] = useState([]);

  const searchInputRef = useRef(null);
  const searchBoxRef = useRef(null);
  const notifRef = useRef(null);
  const profileRef = useRef(null);

  const quickMatches = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    if (!term) return [];
    return ADMIN_NAV.filter(
      (item) =>
        item.name.toLowerCase().includes(term) ||
        item.keywords.some((kw) => kw.includes(term)),
    );
  }, [searchQuery]);

  useEffect(() => {
    let active = true;
    cinemaService
      .getDashboardMetrics()
      .then((metrics) => {
        if (!active) return;
        const alerts = [];
        if (metrics?.turnoverAlert) {
          alerts.push({
            id: "notif_turnover",
            title: `${metrics.turnoverAlert.hall} • Turnover Clean`,
            detail: `${metrics.turnoverAlert.countdownText} • ${metrics.turnoverAlert.subtext}`,
            tone: "emerald",
          });
        }
        for (const session of metrics?.showtimesOccupancy || []) {
          if (session.status !== "Sold Out") continue;
          alerts.push({
            id: `notif_${session.id}`,
            title: `${session.hall} • ${session.format}`,
            detail: `${session.time} ${session.movieTitle} reached 100% capacity`,
            tone: "amber",
          });
          if (alerts.length >= 4) break;
        }
        setOpsNotifications(alerts);
      })
      .catch(() => {
        if (active) setOpsNotifications([]);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setSearchFocused(false);
        setNotifOpen(false);
        setProfileOpen(false);
        return;
      }

      if (
        event.key === "/" &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey
      ) {
        const tag = document.activeElement?.tagName;
        if (tag !== "INPUT" && tag !== "TEXTAREA" && tag !== "SELECT") {
          event.preventDefault();
          searchInputRef.current?.focus();
        }
      }
    }

    function handleClickOutside(event) {
      if (searchBoxRef.current && !searchBoxRef.current.contains(event.target)) {
        setSearchFocused(false);
      }
      if (notifRef.current && !notifRef.current.contains(event.target)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(event.target)) {
        setProfileOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const handleSelectNav = (path) => {
    setSearchFocused(false);
    navigate(path);
  };

  const handleLogout = () => {
    setProfileOpen(false);
    logout();
    navigate("/login", { replace: true });
  };

  const initials = getInitials(user?.name);
  const displayName = user?.name || "Alex Vance";
  const roleSubtitle = getRoleSubtitle(user);

  return (
    <header className="h-16 sticky top-0 z-30 print:hidden border-b border-[#1E2638] bg-[#0F141F]/85 backdrop-blur-xl px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
      {/* Left: Sidebar Toggle & Breadcrumb */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobile}
          aria-label="Open sidebar navigation"
          className="lg:hidden p-2 rounded-lg bg-[#161B26] border border-[#1E2638] text-slate-300 hover:text-white hover:border-slate-700 transition"
        >
          <Menu className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="hidden lg:inline-flex p-2 rounded-lg bg-[#161B26] border border-[#1E2638] text-slate-400 hover:text-[#F8FAFC] hover:border-slate-700 transition"
        >
          {collapsed ? (
            <PanelLeftOpen className="w-4 h-4" />
          ) : (
            <PanelLeftClose className="w-4 h-4" />
          )}
        </button>

        <div className="flex items-center gap-1.5 text-xs font-mono min-w-0">
          <span className="text-[#94A3B8] shrink-0">Admin</span>
          <span className="text-slate-600 shrink-0">/</span>
          <span className="text-[#F59E0B] font-medium truncate">
            {activeNavItem?.name || "Console"}
          </span>
        </div>
      </div>

      {/* Center: Topbar Quick Search */}
      <div ref={searchBoxRef} className="hidden sm:block flex-1 max-w-md relative">
        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onFocus={() => setSearchFocused(true)}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Quick search movies, halls, orders..."
            aria-label="Quick search admin workspace"
            className="w-full bg-[#161B26] border border-[#1E2638] rounded-lg pl-9 pr-14 py-1.5 text-xs text-[#F8FAFC] placeholder:text-slate-500 focus:outline-none focus:border-[#F59E0B]/60 transition"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="Clear search"
              className="absolute right-2.5 p-0.5 rounded text-slate-400 hover:text-slate-100"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : (
            <kbd className="hidden md:inline-flex items-center px-1.5 py-0.5 rounded bg-[#111622] border border-[#1E2638] text-[10px] font-mono text-slate-500 absolute right-2.5 pointer-events-none">
              /
            </kbd>
          )}
        </div>

        {searchFocused && searchQuery.trim() && (
          <div className="absolute left-0 right-0 mt-2 rounded-xl bg-[#111622] border border-[#1E2638] shadow-2xl overflow-hidden z-40">
            <div className="px-3 py-2 border-b border-[#1E2638] text-[10px] font-mono uppercase tracking-wider text-slate-500">
              Jump to Operations Section
            </div>
            {quickMatches.length > 0 ? (
              <div className="py-1">
                {quickMatches.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.path}
                      type="button"
                      onClick={() => handleSelectNav(item.path)}
                      className="w-full px-3 py-2 flex items-center justify-between text-xs text-slate-200 hover:bg-[#161B26] transition text-left"
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="w-3.5 h-3.5 text-[#F59E0B]" />
                        <span>{item.name}</span>
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="px-3 py-3 text-xs text-slate-400">
                Filtering active view for{" "}
                <span className="font-mono text-[#F59E0B]">
                  &ldquo;{searchQuery.trim()}&rdquo;
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right: Live Pill, Notifications, Profile */}
      <div className="flex items-center gap-3 shrink-0">
        {/* Live Pill */}
        <div
          title="Node: HALL-OPERATIONS-PRIME"
          className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#111622] border border-emerald-500/25 text-[11px] font-mono text-emerald-400"
        >
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
          <span className="hidden xl:inline tracking-wider">
            LIVE OPERATIONS ACTIVE
          </span>
          <span className="xl:hidden tracking-wider">LIVE</span>
        </div>

        {/* Notifications */}
        <div ref={notifRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setNotifOpen((prev) => !prev);
              setProfileOpen(false);
            }}
            aria-label="Operations notifications"
            className="p-2 rounded-lg bg-[#161B26] border border-[#1E2638] text-slate-400 hover:text-[#F8FAFC] hover:border-slate-700 transition relative"
          >
            <Bell className="w-4 h-4" />
            {opsNotifications.length > 0 && (
              <span className="w-2 h-2 rounded-full bg-[#F59E0B] absolute top-1.5 right-1.5" />
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-72 rounded-xl bg-[#111622] border border-[#1E2638] shadow-2xl overflow-hidden z-40">
              <div className="px-3.5 py-2.5 border-b border-[#1E2638] flex items-center justify-between">
                <span className="text-[11px] font-mono uppercase tracking-wider text-slate-300">
                  Operations Alerts
                </span>
                <span className="text-[10px] font-mono text-emerald-400">
                  {opsNotifications.length} Active
                </span>
              </div>
              <div className="divide-y divide-[#1E2638]">
                {opsNotifications.length === 0 ? (
                  <p className="px-3.5 py-3 text-[11px] text-slate-400">
                    No live operations alerts.
                  </p>
                ) : (
                  opsNotifications.map((item) => (
                    <div key={item.id} className="px-3.5 py-2.5 space-y-0.5">
                      <div className="flex items-center gap-2 text-xs font-medium text-slate-200">
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            item.tone === "emerald"
                              ? "bg-emerald-400"
                              : "bg-[#F59E0B]"
                          }`}
                        />
                        <span>{item.title}</span>
                      </div>
                      <p className="text-[11px] text-slate-400 pl-3.5">
                        {item.detail}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Profile Menu */}
        <div ref={profileRef} className="relative pl-3 border-l border-[#1E2638]">
          <button
            type="button"
            onClick={() => {
              setProfileOpen((prev) => !prev);
              setNotifOpen(false);
            }}
            aria-expanded={profileOpen}
            aria-haspopup="menu"
            className="flex items-center gap-2.5 rounded-lg py-1 px-1.5 hover:bg-[#161B26] transition text-left"
          >
            <div className="hidden lg:block text-right">
              <div className="text-xs font-semibold text-[#F8FAFC] leading-tight">
                {displayName}
              </div>
              <div className="text-[10px] font-mono text-[#94A3B8]">
                {roleSubtitle}
              </div>
            </div>

            <div className="w-8 h-8 rounded-full bg-[#F59E0B]/20 border border-[#F59E0B]/40 flex items-center justify-center text-[#F59E0B] font-bold text-xs shrink-0 overflow-hidden">
              {initials}
            </div>

            <ChevronDown className="w-3.5 h-3.5 text-slate-500 hidden sm:block" />
          </button>

          {profileOpen && (
            <div
              role="menu"
              className="absolute right-0 mt-2 w-60 rounded-xl bg-[#111622] border border-[#1E2638] shadow-2xl py-1.5 z-40"
            >
              <div className="px-3.5 py-2.5 border-b border-[#1E2638]">
                <div className="text-xs font-semibold text-[#F8FAFC] truncate">
                  {displayName}
                </div>
                <div className="text-[11px] font-mono text-slate-400 truncate">
                  {user?.email || "admin@cinelux.com"}
                </div>
                {user?.badge && (
                  <div className="mt-1.5 inline-flex items-center px-2 py-0.5 rounded bg-[#161B26] border border-[#1E2638] text-[10px] font-mono text-[#F59E0B]">
                    {user.badge}
                  </div>
                )}
              </div>

              <div className="py-1">
                <Link
                  to="/admin/settings"
                  role="menuitem"
                  onClick={() => setProfileOpen(false)}
                  className="flex items-center gap-2.5 px-3.5 py-2 text-xs text-slate-300 hover:text-white hover:bg-[#161B26] transition"
                >
                  <Settings className="w-3.5 h-3.5 text-slate-400" />
                  <span>System Settings</span>
                </Link>
                <Link
                  to="/"
                  role="menuitem"
                  onClick={() => setProfileOpen(false)}
                  className="flex items-center gap-2.5 px-3.5 py-2 text-xs text-slate-300 hover:text-white hover:bg-[#161B26] transition"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                  <span>Customer Portal</span>
                </Link>
              </div>

              <div className="border-t border-[#1E2638] pt-1">
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 transition text-left"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
