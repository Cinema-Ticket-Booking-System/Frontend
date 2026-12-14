import { Link } from "react-router-dom";

import brandClapperIcon from "../../assets/auth/brand-clapper.svg";
import masksBadgeIcon from "../../assets/auth/masks-badge.svg";
import footerShieldIcon from "../../assets/auth/footer-shield.svg";

/**
 * Shared dark auth frame (brand header, card heading, security meta, footer)
 * used by the password recovery screens. Mirrors the LoginPage visual system.
 */
export default function AuthShell({ title, description, icon, children }) {
  return (
    <div className="min-h-screen w-full bg-[#0B0E14] text-[#F8FAFC] flex flex-col justify-between">
      <header className="w-full flex flex-col items-center justify-center py-8 px-4">
        <Link to="/" className="flex items-center gap-2 group">
          <img
            src={brandClapperIcon}
            alt="CineLux logo"
            className="w-[23.33px] h-[18.67px] shrink-0"
          />
          <span className="font-['Plus_Jakarta_Sans',Inter,sans-serif] font-bold text-[28px] leading-[36px] tracking-[1.4px] uppercase text-[#F8FAFC]">
            CINE<span className="text-[#FFC174]">LUX</span>
          </span>
        </Link>
        <div className="pt-1 flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-[#FFC174]" />
          <span className="font-mono font-medium text-[11px] leading-[14px] tracking-[1.1px] uppercase text-[#94A3B8]">
            AUDITORIUM ACCESS GATE
          </span>
        </div>
      </header>

      <main className="w-full flex-1 flex flex-col items-center justify-center px-4 py-4">
        <div className="relative w-full max-w-[460px] flex flex-col gap-4">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-32 left-1/2 -translate-x-1/2 w-96 h-72 rounded-full bg-[#FFC174]/10 blur-[64px]"
          />

          <section className="relative w-full bg-[#151A23] rounded-[12px] p-6 shadow-[0_20px_25px_-5px_rgba(0,0,0,0.35),0_8px_10px_-6px_rgba(0,0,0,0.25)] border border-[#1E2638] overflow-hidden flex flex-col gap-4">
            <div
              aria-hidden="true"
              className="absolute top-0 left-0 right-0 h-[4px] bg-gradient-to-r from-transparent via-[#F59E0B] to-transparent opacity-60"
            />

            <div className="flex flex-col items-center pb-2 text-center">
              <div className="mb-2 w-12 h-12 rounded-[12px] bg-[#1E2436] shadow-inner flex items-center justify-center">
                <img
                  src={icon || masksBadgeIcon}
                  alt=""
                  className="w-[25.67px] h-[23.33px]"
                />
              </div>
              <h1 className="font-['Plus_Jakarta_Sans',Inter,sans-serif] font-semibold text-[20px] leading-[26px] tracking-[-0.5px] text-[#F8FAFC]">
                {title}
              </h1>
              {description && (
                <p className="mt-1 text-[12px] leading-[16px] text-[#94A3B8]">
                  {description}
                </p>
              )}
            </div>

            {children}

            <div className="pt-3 flex flex-col items-center gap-1 text-center">
              <span className="font-mono font-medium text-[11px] leading-[14px] tracking-[0.44px] text-[#94A3B8]">
                SHA-256 HMAC • Session Handshake v2.4
              </span>
              <p className="text-[11px] leading-[16.5px] text-[#94A3B8]/70">
                Academic Capstone Prototype • Multi-tier RBAC Enforcement Active
              </p>
            </div>
          </section>
        </div>
      </main>

      <footer className="w-full py-6 px-4 flex flex-wrap items-center justify-center gap-3 text-[12px] leading-[16px] text-[#94A3B8]">
        <span className="flex items-center gap-2">
          <img
            src={footerShieldIcon}
            alt=""
            className="w-[9.33px] h-[11.67px] shrink-0"
          />
          <span>Encrypted Cinematic Identity Services</span>
        </span>
        <span className="text-[#32353C]">•</span>
        <span>© 2026 CineLux Multiplex Theatres. All rights reserved.</span>
      </footer>
    </div>
  );
}
