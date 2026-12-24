import { Link, NavLink } from "react-router-dom";
import { Clapperboard, ShieldCheck, X } from "lucide-react";
import { ADMIN_NAV } from "./adminNav";
import { useAuth } from "../../context/useAuth";
import { canAccessRoute } from "../../config/accessControl";

function SidebarContent({ collapsed, onNavigate, onCloseMobile, isMobile = false }) {
  const showLabels = isMobile || !collapsed;
  const { role } = useAuth();
  const navItems = ADMIN_NAV.filter((item) => canAccessRoute(role, item.path));

  return (
    <div className="flex flex-col justify-between h-full">
      <div>
        {/* Brand Header */}
        <div
          className={`h-16 flex items-center border-b border-[#1E2638] ${
            showLabels ? "justify-between px-5" : "justify-center px-3"
          }`}
        >
          <Link
            to="/admin/dashboard"
            onClick={onNavigate}
            className="flex items-center gap-3 min-w-0"
            title="CineLux Operations Core"
          >
            <div className="w-8 h-8 rounded-lg bg-[#F59E0B] shadow-[0_0_20px_-5px_rgba(245,158,11,0.35)] flex items-center justify-center text-[#0B0E14] shrink-0">
              <Clapperboard className="w-4 h-4 stroke-[2.25]" />
            </div>
            {showLabels && (
              <div className="min-w-0">
                <div className="font-bold text-sm tracking-tight text-[#F8FAFC] leading-tight">
                  Cine<span className="text-[#F59E0B]">Lux</span>
                </div>
                <div className="text-[10px] uppercase font-mono tracking-[0.14em] text-[#94A3B8] truncate">
                  OPERATIONS CORE
                </div>
              </div>
            )}
          </Link>

          {isMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-[#161B26] transition"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Navigation Links */}
        <nav aria-label="Admin Navigation" className="px-3 py-5 space-y-1">
          {showLabels ? (
            <div className="px-3 pb-2 text-[10px] font-mono uppercase tracking-[0.14em] text-[#94A3B8]">
              Admin Navigation
            </div>
          ) : (
            <div className="pb-2 flex justify-center">
              <span className="w-6 h-px bg-[#1E2638]" aria-hidden="true" />
            </div>
          )}

          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                onClick={onNavigate}
                title={!showLabels ? item.name : undefined}
                aria-label={item.name}
                className={({ isActive }) =>
                  `flex items-center rounded-lg text-[13px] font-medium transition-colors ${
                    showLabels ? "gap-3 px-3.5 py-2.5" : "justify-center px-0 py-2.5"
                  } ${
                    isActive
                      ? "bg-[#F59E0B] text-[#0B0E14] font-semibold shadow-[0_0_20px_-5px_rgba(245,158,11,0.3)]"
                      : "text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#161B26]"
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                {showLabels && <span className="truncate">{item.name}</span>}
              </NavLink>
            );
          })}
        </nav>
      </div>

      {/* Operations Status Badge */}
      <div className="p-3">
        {showLabels ? (
          <div className="p-3.5 rounded-xl bg-[#111622] border border-[#1E2638] text-xs space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#94A3B8] font-mono text-[11px] min-w-0">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                <span className="truncate">CineLink v3.4</span>
              </div>
              <span className="text-[10px] font-mono font-semibold text-emerald-400 tracking-wider shrink-0">
                SECURE
              </span>
            </div>
            <p className="text-slate-500 text-[10px] font-mono truncate">
              Node: HALL-OPERATIONS-PRIME
            </p>
          </div>
        ) : (
          <div
            title="CineLink v3.4 SECURE • Node: HALL-OPERATIONS-PRIME"
            className="w-11 h-11 mx-auto rounded-xl bg-[#111622] border border-[#1E2638] flex items-center justify-center relative text-emerald-400"
          >
            <ShieldCheck className="w-4 h-4" />
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse absolute top-1.5 right-1.5" />
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Persistent collapsible sidebar for the CineLux Operations Core shell.
 */
export default function AdminSidebar({
  collapsed,
  mobileOpen,
  onCloseMobile,
}) {
  return (
    <>
      {/* Desktop Sticky Sidebar */}
      <aside
        className={`hidden lg:flex print:hidden flex-col shrink-0 bg-[#0B0E14] border-r border-[#1E2638] sticky top-0 h-screen transition-[width] duration-200 ease-out ${
          collapsed ? "w-[76px]" : "w-64"
        }`}
      >
        <SidebarContent collapsed={collapsed} />
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/65 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[85vw] bg-[#0B0E14] border-r border-[#1E2638] h-full flex flex-col shadow-2xl">
            <SidebarContent
              collapsed={false}
              isMobile
              onNavigate={onCloseMobile}
              onCloseMobile={onCloseMobile}
            />
          </aside>
        </div>
      )}
    </>
  );
}
