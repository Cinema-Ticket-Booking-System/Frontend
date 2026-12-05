import { useState } from "react";
import { BadgeCheck, ChevronDown, QrCode, Timer } from "lucide-react";

const POLICIES = [
  {
    id: "hold-window",
    icon: Timer,
    title: "10-Minute Hold Window",
    body: "Selected seats remain reserved under your session ticket lock for 10 minutes without double-booking.",
  },
  {
    id: "fast-track-entry",
    icon: QrCode,
    title: "Fast-Track Entry",
    body: "Instant digital ticket barcode sent via SMS & Apple/Google Wallet for contactless scanning at the gate.",
  },
  {
    id: "zero-fee-cancellation",
    icon: BadgeCheck,
    title: "Zero-Fee Cancellation",
    body: "Full refund or reschedule credits are available up to 45 minutes prior to the listed showtime start.",
  },
];

/**
 * T-23 quick cinema-policy accordion snippet under the schedule matrix.
 */
export default function PolicyAccordion() {
  const [openId, setOpenId] = useState(POLICIES[0].id);

  return (
    <section aria-labelledby="cinema-policy-title" className="space-y-3">
      <h2
        id="cinema-policy-title"
        className="text-[15px] font-bold tracking-tight text-[#F8FAFC]"
      >
        Cinema policies
      </h2>
      <div className="divide-y divide-[#1E2436] overflow-hidden rounded-2xl border border-[#1E2436] bg-[#111622]">
        {POLICIES.map((policy) => {
          const Icon = policy.icon;
          const open = openId === policy.id;
          return (
            <div key={policy.id}>
              <button
                type="button"
                onClick={() => setOpenId(open ? null : policy.id)}
                aria-expanded={open}
                aria-controls={`policy-panel-${policy.id}`}
                className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-[#151A23]"
              >
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#1E2436] bg-[#0B0E14] text-[#FFC174]">
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span className="flex-1 text-[13px] font-semibold text-[#F8FAFC]">
                  {policy.title}
                </span>
                <ChevronDown
                  aria-hidden="true"
                  className={`h-4 w-4 shrink-0 text-[#64748B] transition-transform ${open ? "rotate-180" : ""}`}
                />
              </button>
              {open && (
                <p
                  id={`policy-panel-${policy.id}`}
                  className="px-4 pb-3 pl-14 text-[12px] leading-relaxed text-[#94A3B8]"
                >
                  {policy.body}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
