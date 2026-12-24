import { useEffect, useState } from "react";
import { Mail, ShieldCheck, UserCheck, UserX, X, Send, Ban } from "lucide-react";
import { StatusBadge } from "../index";
import { ROLE_OPTIONS } from "../../../services/api/usersApi";

function formatDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString();
}

function getInitials(name) {
  return String(name || "?")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export default function UserDetailModal({
  user,
  actionLoading = "",
  onClose,
  onRoleChange,
  onStatusToggle,
  onResendVerification,
}) {
  const [busy, setBusy] = useState("");
  const [resendSent, setResendSent] = useState(false);
  useEffect(() => { setResendSent(false); }, [user?.id]);
  if (!user) return null;

  const isBusy = (key) => actionLoading === key || busy === key;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
      <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-[#111622] shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <h2 className="font-mono text-xs uppercase tracking-wider text-amber-400">User Details</h2>
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-800 p-1 text-slate-400 hover:text-slate-200"><X className="h-4 w-4" /></button>
        </div>

        <div className="max-h-[70vh] overflow-y-auto p-5 flex flex-col gap-5">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 overflow-hidden rounded-full border border-slate-700 bg-slate-800">
              {user.avatarUrl ? (<img src={user.avatarUrl} alt={user.name} className="h-full w-full object-cover" />) : (<span className="flex h-full w-full items-center justify-center text-lg font-bold text-amber-400">{getInitials(user.name)}</span>)}
            </div>
            <div className="min-w-0">
              <div className="truncate text-lg font-semibold text-white">{user.name || "—"}</div>
              <div className="truncate font-mono text-xs text-slate-400">{user.email}</div>
              <div className="mt-2 flex flex-wrap gap-2">
                <StatusBadge status={user.enabled ? "confirmed" : "cancelled"} label={user.enabled ? "Enabled" : "Disabled"} />
                <StatusBadge status={user.emailVerified ? "confirmed" : "pending"} label={user.emailVerified ? "Email Verified" : "Email Pending"} />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 rounded-xl border border-slate-800 bg-[#0B0E14] p-4 font-mono text-xs text-slate-400">
            <div className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-amber-400" /><span>User ID: {user.id}</span></div>
            <div className="flex items-center gap-2"><Mail className="h-4 w-4 text-amber-400" /><span>{user.email}</span></div>
            <div className="flex items-center gap-2"><span>Role: {user.role}</span></div>
            <div className="flex items-center gap-2"><span>Joined: {formatDate(user.createdAt)}</span></div>
            {user.emailVerifiedAt && (<div className="flex items-center gap-2"><span>Verified at: {formatDate(user.emailVerifiedAt)}</span></div>)}
          </div>

          <div className="flex flex-col gap-2">
            <label className="font-mono text-[10px] uppercase tracking-wider text-slate-500">Change Role</label>
            <select value={user.role} onChange={(e) => onRoleChange?.(user, e.target.value)} disabled={isBusy(`${user.id}:role`)} className="w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3 py-2 font-mono text-sm text-slate-100">
              {ROLE_OPTIONS.map((opt) => (<option key={opt.value} value={opt.value}>{opt.label}</option>))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button type="button" onClick={() => onStatusToggle?.(user, !user.enabled)} disabled={isBusy(`${user.id}:status`)} className={`inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2 font-mono text-xs uppercase tracking-wider transition-colors ${user.enabled ? "border border-rose-500/40 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20" : "border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"}`}>
              {user.enabled ? (<><UserX className="h-4 w-4" />Disable Account</>) : (<><UserCheck className="h-4 w-4" />Enable Account</>)}
            </button>
            {!user.emailVerified ? (
              <button type="button" disabled={isBusy(`${user.id}:resend`) || resendSent} onClick={async () => { setBusy(`${user.id}:resend`); try { await onResendVerification?.(user); setResendSent(true); } finally { setBusy(""); } }} className="inline-flex items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 font-mono text-xs uppercase tracking-wider text-amber-300 hover:bg-amber-500/20 disabled:opacity-60 disabled:cursor-not-allowed">
                <Send className="h-4 w-4" />
                {isBusy(`${user.id}:resend`) ? "Sending…" : resendSent ? "Sent — Check Email" : "Resend Verification"}
              </button>
            ) : null}
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0B0E14] p-4 flex flex-col gap-2">
            <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">Not Available Yet (Backend)</span>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Ban className="h-3.5 w-3.5" /><span>Edit name / email — no admin endpoint (BLOCK)</span>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Ban className="h-3.5 w-3.5" /><span>View user tickets / bookings — no endpoint (BLOCK)</span>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Ban className="h-3.5 w-3.5" /><span>Force verify email — no admin endpoint (BLOCK)</span>
            </div>
          </div>
        </div>

        <div className="flex justify-end border-t border-slate-800 px-5 py-3">
          <button type="button" onClick={onClose} className="rounded-xl border border-slate-800 bg-[#0B0E14] px-4 py-2 font-mono text-xs uppercase tracking-wider text-slate-300 hover:text-amber-400">Close</button>
        </div>
      </div>
    </div>
  );
}

