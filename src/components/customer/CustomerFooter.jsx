import { Link } from "react-router-dom";
import { ArrowUpRight, Clapperboard, Mail, ShieldCheck } from "lucide-react";

const FOOTER_GROUPS = [
  {
    title: "Discover",
    links: [
      { label: "Now Showing", to: "/now-showing" },
      { label: "Coming Soon", to: "/coming-soon" },
      { label: "VIP Auds & Tech", to: "/now-showing?format=IMAX" },
    ],
  },
  {
    title: "Your Account",
    links: [
      { label: "My Tickets", to: "/my-tickets" },
      { label: "Sign In / Register", to: "/login" },
      { label: "Booking Support", href: "mailto:support@cinelux.io" },
    ],
  },
];

/**
 * T-21 customer footer (Figma node 1:6207): brand block, link groups and legal bar.
 */
export default function CustomerFooter() {
  return (
    <footer className="no-print border-t border-[#1E2436] bg-[#0B0E14]">
      <div className="mx-auto w-full max-w-[1440px] px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid gap-8 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div className="space-y-3">
            <Link to="/" className="inline-flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#F59E0B]/35 bg-[#F59E0B]/12 text-[#FFC174]">
                <Clapperboard className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="flex flex-col leading-none">
                <span className="text-[17px] font-extrabold tracking-tight text-[#F8FAFC]">
                  Cine<span className="text-[#F59E0B]">Lux</span>
                </span>
                <span className="mt-1 font-mono text-[9px] uppercase tracking-[0.28em] text-[#64748B]">
                  Cinema Experience
                </span>
              </span>
            </Link>
            <p className="max-w-xs text-[12px] leading-relaxed text-[#94A3B8]">
              Premium large-format screens, recliner seating and instant digital
              passes across three auditoriums.
            </p>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#30C88F]/25 bg-[#30C88F]/10 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-[#56E5A9]">
              <ShieldCheck className="w-3 h-3" aria-hidden="true" />
              Secured checkout
            </div>
          </div>

          {FOOTER_GROUPS.map((group) => (
            <nav key={group.title} aria-label={group.title} className="space-y-2.5">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[#64748B]">
                {group.title}
              </p>
              <ul className="space-y-1.5">
                {group.links.map((link) => (
                  <li key={link.label}>
                    {link.to ? (
                      <Link
                        to={link.to}
                        className="text-[12px] font-medium text-[#94A3B8] transition hover:text-[#FFC174]"
                      >
                        {link.label}
                      </Link>
                    ) : (
                      <a
                        href={link.href}
                        className="inline-flex items-center gap-1 text-[12px] font-medium text-[#94A3B8] transition hover:text-[#FFC174]"
                      >
                        {link.label}
                        <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </nav>
          ))}

          <div className="space-y-2.5">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[#64748B]">
              Venue
            </p>
            <p className="text-[12px] leading-relaxed text-[#94A3B8]">
              CineLux Multiplex
              <br />
              128 Marquee Avenue, Downtown
            </p>
            <a
              href="mailto:support@cinelux.io"
              className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#94A3B8] transition hover:text-[#FFC174]"
            >
              <Mail className="w-3.5 h-3.5" aria-hidden="true" />
              support@cinelux.io
            </a>
          </div>
        </div>

        <div className="mt-9 flex flex-col gap-2 border-t border-[#1E2436] pt-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[11px] text-[#64748B]">
            © 2026 CineLux Entertainment Group. All rights reserved.
          </p>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#475569]">
            University MVP Project • CS Capstone Initiative
          </p>
        </div>
      </div>
    </footer>
  );
}
