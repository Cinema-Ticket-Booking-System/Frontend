import { useEffect, useMemo, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  ChevronDown,
  Clapperboard,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Search,
  Ticket,
  X,
} from "lucide-react";
import { useAuth } from "../../context/useAuth";
import { cinemaService } from "../../services/cinemaService";

const NAV_LINKS = [
  { to: "/now-showing", label: "Now Showing" },
  { to: "/coming-soon", label: "Coming Soon" },
];

const TICKET_STATUSES = new Set(["CONFIRMED", "HELD"]);

function getInitials(name) {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "CL";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function navLinkClass({ isActive }) {
  return `whitespace-nowrap rounded-full px-3 py-1.5 text-[13px] font-semibold transition-colors border ${
    isActive
      ? "border-[#F59E0B]/25 bg-[#F59E0B]/10 text-[#FFC174]"
      : "border-transparent text-[#94A3B8] hover:bg-[#151A23] hover:text-[#F8FAFC]"
  }`;
}

function TicketCountBadge({ count }) {
  if (!count) return null;
  return (
    <span
      className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#F59E0B] text-[#0B0E14] text-[10px] font-bold font-mono leading-[18px] text-center"
      aria-label={`${count} active tickets`}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

/**
 * T-21 responsive customer navbar: brand, discovery nav, search,
 * My Tickets badge, and profile menu (Figma node 1:6233).
 */
export default function CustomerNavbar() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [searchParams] = useSearchParams();
  const { user, role, isAuthenticated, logout } = useAuth();

  const paramSearch = searchParams.get("search") || "";
  const [searchTerm, setSearchTerm] = useState(paramSearch);
  const [lastParamSearch, setLastParamSearch] = useState(paramSearch);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [ticketSnapshot, setTicketSnapshot] = useState({
    userId: null,
    count: 0,
  });

  // Mirror navigation-driven ?search= changes into the input (adjust during render, not in an effect).
  if (paramSearch !== lastParamSearch) {
    setLastParamSearch(paramSearch);
    setSearchTerm(paramSearch);
  }

  const profileRef = useRef(null);
  const userId = user?.id || null;

  // Badge follows the same upcoming rule as MyTicketsPage (CONFIRMED + HELD).
  useEffect(() => {
    if (!userId) return undefined;
    let active = true;
    cinemaService
      .getBookings({ accountId: userId, accountEmail: user?.email })
      .then((list) => {
        if (!active) return;
        const count = (Array.isArray(list) ? list : []).reduce((sum, booking) => {
          const status = String(booking?.status || "").toUpperCase();
          if (!TICKET_STATUSES.has(status)) return sum;
          return sum + (booking.seats?.length || 0);
        }, 0);
        setTicketSnapshot({ userId, count });
      })
      .catch(() => {
        if (active) setTicketSnapshot({ userId, count: 0 });
      });
    return () => {
      active = false;
    };
  }, [userId, user?.email]);

  const ticketCount =
    userId && ticketSnapshot.userId === userId ? ticketSnapshot.count : 0;

  const initials = useMemo(() => getInitials(user?.name), [user?.name]);
  const dashboardPath =
    role === "scanner" ? "/admin/bookings" : "/admin/dashboard";
  const showsNowShowingAtRoot = pathname === "/" || pathname === "/movies";

  useEffect(() => {
    if (!profileOpen) return undefined;
    const handlePointerDown = (event) => {
      if (!profileRef.current?.contains(event.target)) setProfileOpen(false);
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setProfileOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [profileOpen]);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileOpen]);

  const submitSearch = (event) => {
    event.preventDefault();
    const term = searchTerm.trim();
    const target = pathname === "/coming-soon" ? "/coming-soon" : "/now-showing";
    navigate(
      term ? `${target}?search=${encodeURIComponent(term)}` : target,
    );
    setMobileOpen(false);
  };

  const handleLogout = () => {
    logout();
    setProfileOpen(false);
    setMobileOpen(false);
    navigate("/");
  };

  const searchField = (id) => (
    <form role="search" onSubmit={submitSearch} className="relative w-full">
      <Search
        aria-hidden="true"
        className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
      />
      <input
        id={id}
        type="search"
        value={searchTerm}
        onChange={(event) => setSearchTerm(event.target.value)}
        placeholder="Search movies by title, genre..."
        aria-label="Search movies by title or genre"
        className="w-full rounded-full border border-[#1E2436] bg-[#151A23] pl-9 pr-9 py-2 text-[13px] text-[#F8FAFC] placeholder:text-[#64748B] outline-none transition focus:border-[#F59E0B]/50 focus:ring-2 focus:ring-[#F59E0B]/20 [&::-webkit-search-cancel-button]:hidden"
      />
      {searchTerm && (
        <button
          type="button"
          onClick={() => setSearchTerm("")}
          aria-label="Clear search"
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#F8FAFC] transition"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </form>
  );

  return (
    <>
      <header className="no-print sticky top-0 z-40 border-b border-[#1E2436] bg-[#0B0E14]/85 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-[1440px] items-center gap-3 px-4 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            aria-expanded={mobileOpen}
            className="md:hidden inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#1E2436] bg-[#151A23] text-[#94A3B8] hover:text-[#F8FAFC] transition"
          >
            <Menu className="w-4 h-4" />
          </button>

          <Link to="/" className="group flex items-center gap-2.5 shrink-0">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#F59E0B]/35 bg-[#F59E0B]/12 text-[#FFC174] shadow-[0_0_18px_-6px_rgba(245,158,11,0.6)]">
              <Clapperboard className="w-4 h-4" aria-hidden="true" />
            </span>
            <span className="flex flex-col leading-none">
              <span className="text-[19px] font-extrabold tracking-tight text-[#F8FAFC]">
                Cine<span className="text-[#F59E0B]">Lux</span>
              </span>
              <span className="mt-1 hidden sm:block font-mono text-[9px] uppercase tracking-[0.28em] text-[#64748B]">
                Cinema Experience
              </span>
            </span>
          </Link>

          <nav aria-label="Primary" className="ml-2 hidden items-center gap-1 md:flex">
            {NAV_LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                className={({ isActive }) =>
                  navLinkClass({
                    isActive:
                      isActive ||
                      (link.to === "/now-showing" && showsNowShowingAtRoot),
                  })
                }
              >
                {link.label}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto hidden min-w-0 max-w-md flex-1 sm:block">
            {searchField("customer-search-desktop")}
          </div>

          <div className="ml-auto flex shrink-0 items-center gap-2 sm:ml-0">
            <Link
              to="/my-tickets"
              className="hidden whitespace-nowrap lg:inline-flex items-center gap-1.5 rounded-full border border-[#1E2436] bg-[#151A23] px-3 py-2 text-[12px] font-semibold text-[#F8FAFC] transition hover:border-[#F59E0B]/40 hover:text-[#FFC174]"
            >
              <Ticket className="w-3.5 h-3.5 text-[#F59E0B]" aria-hidden="true" />
              <span>My Tickets</span>
              <TicketCountBadge count={ticketCount} />
            </Link>

            {isAuthenticated ? (
              <div className="relative" ref={profileRef}>
                <button
                  type="button"
                  onClick={() => setProfileOpen((open) => !open)}
                  aria-haspopup="menu"
                  aria-expanded={profileOpen}
                  aria-label="Open profile menu"
                  className="flex items-center gap-2 rounded-full border border-[#1E2436] bg-[#151A23] py-1 pl-1 pr-2 transition hover:border-[#F59E0B]/40"
                >
                  {user?.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt=""
                      className="h-7 w-7 rounded-full object-cover"
                    />
                  ) : (
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#F59E0B]/15 font-mono text-[11px] font-bold text-[#FFC174]">
                      {initials}
                    </span>
                  )}
                  <span className="hidden max-w-[110px] truncate text-[13px] font-semibold text-[#F8FAFC] lg:block">
                    {user?.name}
                  </span>
                  <ChevronDown
                    aria-hidden="true"
                    className={`hidden h-3.5 w-3.5 text-[#64748B] transition-transform sm:block ${
                      profileOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {profileOpen && (
                  <div
                    role="menu"
                    aria-label="Profile"
                    className="absolute right-0 mt-2 w-60 overflow-hidden rounded-xl border border-[#1E2436] bg-[#111622] p-1.5 shadow-[0_18px_40px_-15px_rgba(0,0,0,0.85)]"
                  >
                    <div className="px-2.5 py-2">
                      <p className="truncate text-[13px] font-semibold text-[#F8FAFC]">
                        {user?.name}
                      </p>
                      <p className="truncate font-mono text-[11px] text-[#64748B]">
                        {user?.email}
                      </p>
                      <p className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-[#1E2436] px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[#94A3B8]">
                        {role}
                        {Number.isFinite(user?.cinePassBalance) && (
                          <span className="text-[#56E5A9]">
                            • ${Number(user.cinePassBalance).toFixed(2)}
                          </span>
                        )}
                      </p>
                    </div>

                    <div className="my-1 border-t border-[#1E2436]" />

                    <Link
                      to="/my-tickets"
                      role="menuitem"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-[12px] font-medium text-[#F8FAFC] transition hover:bg-[#151A23]"
                    >
                      <span className="flex items-center gap-2">
                        <Ticket className="w-3.5 h-3.5 text-[#F59E0B]" />
                        My Tickets
                      </span>
                      <TicketCountBadge count={ticketCount} />
                    </Link>

                    {(role === "admin" || role === "scanner") && (
                      <Link
                        to={dashboardPath}
                        role="menuitem"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-[12px] font-medium text-[#F8FAFC] transition hover:bg-[#151A23]"
                      >
                        <LayoutDashboard className="w-3.5 h-3.5 text-[#F59E0B]" />
                        Admin Console
                      </Link>
                    )}

                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12px] font-medium text-rose-300 transition hover:bg-rose-500/10"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Sign Out
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#F59E0B] px-3.5 py-2 text-[12px] font-semibold text-[#0B0E14] transition hover:bg-[#D97706]"
              >
                <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                Sign In
              </Link>
            )}
          </div>
        </div>

        <div className="border-t border-[#1E2436] px-4 pb-2.5 pt-2 sm:hidden">
          {searchField("customer-search-mobile")}
        </div>
      </header>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setMobileOpen(false)}
            className="absolute inset-0 bg-[#0B0E14]/80 backdrop-blur-sm"
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Customer navigation"
            className="absolute right-0 top-0 flex h-full w-[86%] max-w-xs flex-col gap-4 border-l border-[#1E2436] bg-[#0B0E14] p-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <span className="text-[16px] font-extrabold tracking-tight text-[#F8FAFC]">
                Cine<span className="text-[#F59E0B]">Lux</span>
              </span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#1E2436] bg-[#151A23] text-[#94A3B8] hover:text-[#F8FAFC] transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {searchField("customer-search-drawer")}

            <nav aria-label="Mobile primary" className="flex flex-col gap-1">
              {NAV_LINKS.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    navLinkClass({
                      isActive:
                        isActive ||
                        (link.to === "/now-showing" && showsNowShowingAtRoot),
                    })
                  }
                >
                  {link.label}
                </NavLink>
              ))}
              <Link
                to="/my-tickets"
                onClick={() => setMobileOpen(false)}
                className="flex items-center justify-between gap-2 rounded-full px-3 py-2 text-[13px] font-semibold text-[#94A3B8] transition hover:bg-[#151A23] hover:text-[#F8FAFC]"
              >
                <span className="flex items-center gap-2">
                  <Ticket className="w-4 h-4 text-[#F59E0B]" />
                  My Tickets
                </span>
                <TicketCountBadge count={ticketCount} />
              </Link>
            </nav>

            <div className="mt-auto rounded-xl border border-[#1E2436] bg-[#111622] p-3">
              {isAuthenticated ? (
                <>
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F59E0B]/15 font-mono text-[12px] font-bold text-[#FFC174]">
                      {initials}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-semibold text-[#F8FAFC]">
                        {user?.name}
                      </p>
                      <p className="truncate font-mono text-[10px] text-[#64748B]">
                        {user?.email}
                      </p>
                    </div>
                  </div>
                  {(role === "admin" || role === "scanner") && (
                    <Link
                      to={dashboardPath}
                      onClick={() => setMobileOpen(false)}
                      className="mt-3 flex items-center gap-2 rounded-lg border border-[#1E2436] px-2.5 py-2 text-[12px] font-medium text-[#F8FAFC] transition hover:border-[#F59E0B]/40"
                    >
                      <LayoutDashboard className="w-3.5 h-3.5 text-[#F59E0B]" />
                      Admin Console
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="mt-2 flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[12px] font-medium text-rose-300 transition hover:bg-rose-500/10"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign Out
                  </button>
                </>
              ) : (
                <Link
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center justify-center gap-1.5 rounded-lg bg-[#F59E0B] px-3 py-2 text-[12px] font-semibold text-[#0B0E14]"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Sign In
                </Link>
              )}
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
