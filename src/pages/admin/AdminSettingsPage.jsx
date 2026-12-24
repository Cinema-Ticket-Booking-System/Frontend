import { useCallback, useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { ChevronLeft, ChevronRight, RefreshCw, Search, ShieldCheck, UserCheck, UserX } from "lucide-react";
import { KpiCard, SplitInspectorLayout, StatusBadge } from "../../components/admin";
import { cinemaService } from "../../services/cinemaService";
import { useAuth } from "../../context/useAuth";
import { ROLE_OPTIONS } from "../../services/api/usersApi";
import UserDetailModal from "../../components/admin/users/UserDetailModal";

const PAGE_SIZE = 10;

function formatDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString();
}

function getInitials(name) {
  return String(name || "?")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}
export default function AdminSettingsPage() {
  const outletContext = useOutletContext() || {};
  const globalSearch = outletContext.searchQuery || "";
  const { user: currentUser } = useAuth();

  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState([]);
  const [totalElements, setTotalElements] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [selected, setSelected] = useState(null);
  const [inspectorLoading, setInspectorLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState("");
  const [detailUser, setDetailUser] = useState(null);
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, tone = "emerald") => {
    setToast({ message, tone });
    window.setTimeout(() => setToast(null), 3000);
  }, []);

  const fetchUsers = useCallback(async (pageNum, searchTerm) => {
    setLoading(true);
    setError("");
    try {
      const res = await cinemaService.getUsers({ page: pageNum, size: PAGE_SIZE, search: searchTerm });
      const list = Array.isArray(res) ? res : res?.content || [];
      setRows(list);
      setTotalElements(Number(res?.totalElements ?? list.length));
      setTotalPages(Number(res?.totalPages ?? 1));
    } catch (err) {
      setError(err?.message || "Unable to load users.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUsers(page, search);
  }, [page, search, fetchUsers]);

  useEffect(() => {
    if (globalSearch && globalSearch !== search) {
      setSearch(globalSearch);
      setPage(0);
    }
  }, [globalSearch]);

  const handleRoleChange = useCallback(async (user, newRole) => {
    if (newRole === user.role) return;
    if (currentUser && String(currentUser.id) === String(user.id) && newRole !== "ADMIN") {
      showToast("You cannot demote your own admin access.", "rose");
      return;
    }
    const label = ROLE_OPTIONS.find((o) => o.value === newRole)?.label || newRole;
    if (!window.confirm(`Change ${user.name} to ${label}?`)) return;
    setActionLoading(`${user.id}:role`);
    try {
      const updated = await cinemaService.updateUserRole(user.id, newRole);
      setRows((prev) => prev.map((r) => (String(r.id) === String(user.id) ? { ...r, role: updated.role } : r)));
      if (String(selectedId) === String(user.id)) {
        setSelected((prev) => (prev ? { ...prev, role: updated.role } : prev));
      }
      showToast(`${user.name} is now ${label}.`);
    } catch (err) {
      showToast(err?.message || "Unable to update role.", "rose");
    } finally {
      setActionLoading("");
    }
  }, [currentUser, selectedId, showToast]);

  const handleStatusToggle = useCallback(async (user, nextEnabled) => {
    if (currentUser && String(currentUser.id) === String(user.id) && !nextEnabled) {
      showToast("You cannot disable your own account.", "rose");
      return;
    }
    if (!window.confirm(`${nextEnabled ? "Enable" : "Disable"} ${user.name} (${user.email})?`)) return;
    setActionLoading(`${user.id}:status`);
    try {
      const updated = await cinemaService.updateUserStatus(user.id, nextEnabled);
      setRows((prev) => prev.map((r) => (String(r.id) === String(user.id) ? { ...r, enabled: updated.enabled } : r)));
      if (String(selectedId) === String(user.id)) {
        setSelected((prev) => (prev ? { ...prev, enabled: updated.enabled } : prev));
      }
      showToast(`${user.name} is now ${nextEnabled ? "enabled" : "disabled"}.`);
    } catch (err) {
      showToast(err?.message || "Unable to update status.", "rose");
    } finally {
      setActionLoading("");
    }
  }, [currentUser, selectedId, showToast]);

  const openDetail = useCallback(async (row) => {
    setDetailUser(row);
    try {
      const detail = await cinemaService.getUserById(row.id);
      setDetailUser(detail);
    } catch (e) {
      showToast(e?.message || "Unable to load user detail.", "rose");
    }
  }, [showToast]);

  const openInspector = useCallback(async (row) => {
    setSelectedId(row.id);
    setSelected(row);
    setInspectorLoading(true);
    try {
      const detail = await cinemaService.getUserById(row.id);
      setSelected(detail);
    } catch (e) {
      showToast(e?.message || "Unable to load user detail.", "rose");
    } finally {
      setInspectorLoading(false);
    }
  }, [showToast]);

  const closeInspector = () => {
    setSelectedId(null);
    setSelected(null);
  };

  const handleResendVerification = useCallback(async (user) => { setActionLoading(`${user.id}:resend`); try { await cinemaService.resendVerification(user.email); showToast(`Verification email sent to ${user.email}.`); } catch (err) { showToast(err?.message || "Unable to resend verification.", "rose"); } finally { setActionLoading(""); } }, [showToast]);

  const stats = useMemo(() => {
    const enabled = rows.filter((r) => r.enabled).length;
    const admins = rows.filter((r) => r.role === "ADMIN").length;
    const staff = rows.filter((r) => r.role === "STAFF").length;
    const verified = rows.filter((r) => r.emailVerified).length;
    return { enabled, admins, staff, verified };
  }, [rows]);

  const totalPagesCount = Math.max(1, totalPages || 1);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold text-white">Settings &amp; Access Control</h1>
        <p className="text-sm text-slate-400">Manage user accounts, roles, and access for the cinema platform.</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Total Users" value={String(totalElements)} delta="all accounts" />
        <KpiCard label="Enabled" value={String(stats.enabled)} delta="active" />
        <KpiCard label="Admins" value={String(stats.admins)} delta="full access" />
        <KpiCard label="Staff" value={String(stats.staff)} delta="scanner role" />
      </div>

      {toast && (
        <div className={`px-4 py-3 rounded-lg text-sm border ${toast.tone === "rose" ? "bg-rose-500/10 border-rose-500/30 text-rose-300" : "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"}`}>
          {toast.message}
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">{error}</div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-60">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
          <input type="text" value={search} onChange={(e) => { setSearch(e.target.value); setPage(0); }} placeholder="Search by name or email..." className="w-full rounded-xl border border-slate-800 bg-[#111622] py-2 pl-9 pr-4 font-mono text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-500/40 focus:outline-none" />
        </div>
        <button type="button" onClick={() => fetchUsers(page, search)} className="inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-[#111622] px-3 py-2 font-mono text-xs uppercase tracking-wider text-slate-300 hover:border-amber-500/40 hover:text-amber-400">
          <RefreshCw className="h-4 w-4" />
          Reload
        </button>
      </div>
      <SplitInspectorLayout>
        <div className="overflow-x-hidden rounded-2xl border border-slate-800 bg-[#111622]">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 bg-[#111622] text-[11px] font-mono uppercase tracking-widest text-slate-500">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Joined</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={5} className="px-4 py-12 text-center text-sm text-slate-400">Loading users...</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-12 text-center text-sm text-slate-400">No users found.</td></tr>
              ) : (
                rows.map((row) => {
                  const isSelected = String(selectedId) === String(row.id);
                  return (
                    <tr key={row.id} onClick={() => openDetail(row)} className={`cursor-pointer border-b border-slate-800/60 transition-colors ${isSelected ? "bg-amber-500/10" : "hover:bg-[#161B26]"}`}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 overflow-hidden rounded-full border border-slate-700 bg-slate-800">
                            {row.avatarUrl ? (<img src={row.avatarUrl} alt={row.name} className="h-full w-full object-cover" />) : (<span className="flex h-full w-full items-center justify-center text-xs font-bold text-amber-400">{getInitials(row.name)}</span>)}
                          </div>
                          <div className="min-w-0">
                            <div className="truncate font-medium text-slate-100">{row.name || "—"}</div>
                            <div className="truncate font-mono text-[11px] text-slate-500">{row.email}</div>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <select value={row.role} onClick={(e) => e.stopPropagation()} onChange={(e) => { e.stopPropagation(); handleRoleChange(row, e.target.value); }} disabled={actionLoading === `${row.id}:role`} className="rounded-lg border border-slate-700 bg-[#0B0E14] px-2 py-1 font-mono text-xs text-slate-200 focus:border-amber-500/40 focus:outline-none">
                          {ROLE_OPTIONS.map((opt) => (<option key={opt.value} value={opt.value}>{opt.label}</option>))}
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <label className="inline-flex items-center gap-2">
                          <input type="checkbox" checked={row.enabled} onClick={(e) => e.stopPropagation()} onChange={(e) => { e.stopPropagation(); handleStatusToggle(row, e.target.checked); }} disabled={actionLoading === `${row.id}:status`} className="h-4 w-4 accent-amber-500" />
                          <span className={row.enabled ? "text-emerald-300" : "text-rose-300"}>{row.enabled ? "Enabled" : "Disabled"}</span>
                        </label>
                      </td>
                      <td className="px-4 py-3">
                        <span className={row.emailVerified ? "text-emerald-300" : "text-slate-400"}>{row.emailVerified ? "Verified" : "Pending"}</span>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-400">{formatDate(row.createdAt)}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {selectedId && (
          <div className="sticky top-4 rounded-2xl border border-slate-800 bg-[#111622] p-4">
            <div className="flex items-center justify-between">
              <h3 className="font-mono text-xs uppercase tracking-wider text-amber-400">User Inspector</h3>
              <button type="button" onClick={closeInspector} className="rounded-lg border border-slate-800 p-1 text-slate-400 hover:text-slate-200">×</button>
              <button type="button" onClick={() => openDetail(selected)} className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-amber-300 hover:bg-amber-500/20">Details</button>
            </div>
            {inspectorLoading || !selected ? (
              <div className="py-8 text-center text-sm text-slate-400">Loading user...</div>
            ) : (
              <div className="mt-4 flex flex-col gap-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 overflow-hidden rounded-full border border-slate-700 bg-slate-800">
                    {selected.avatarUrl ? (<img src={selected.avatarUrl} alt={selected.name} className="h-full w-full object-cover" />) : (<span className="flex h-full w-full items-center justify-center font-bold text-amber-400">{getInitials(selected.name)}</span>)}
                  </div>
                  <div className="min-w-0">
                    <div className="text-lg font-semibold text-white">{selected.name}</div>
                    <div className="truncate font-mono text-xs text-slate-400">{selected.email}</div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <StatusBadge status={selected.enabled ? "confirmed" : "cancelled"} label={selected.enabled ? "Enabled" : "Disabled"} />
                  <StatusBadge status={selected.emailVerified ? "confirmed" : "pending"} label={selected.emailVerified ? "Email Verified" : "Email Pending"} />
                </div>
                <div className="grid grid-cols-1 gap-2 rounded-xl border border-slate-800 bg-[#0B0E14] p-3 font-mono text-xs text-slate-400">
                  <div className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-amber-400" /><span>Role: {selected.role}</span></div>
                  <div className="flex items-center gap-2"><span>ID: {selected.id}</span></div>
                  <div className="flex items-center gap-2"><span>Joined: {formatDate(selected.createdAt)}</span></div>
                </div>

                <div className="flex flex-col gap-2">
                  <label className="font-mono text-[10px] uppercase tracking-wider text-slate-500">Change Role</label>
                  <select value={selected.role} onChange={(e) => handleRoleChange(selected, e.target.value)} disabled={actionLoading === `${selected.id}:role`} className="w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3 py-2 font-mono text-sm text-slate-100">
                    {ROLE_OPTIONS.map((opt) => (<option key={opt.value} value={opt.value}>{opt.label}</option>))}
                  </select>
                </div>
                <button type="button" onClick={() => handleStatusToggle(selected, !selected.enabled)} disabled={actionLoading === `${selected.id}:status`} className={`inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2 font-mono text-xs uppercase tracking-wider transition-colors ${selected.enabled ? "border border-rose-500/40 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20" : "border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"}`}>
                  {selected.enabled ? (<><UserX className="h-4 w-4" />Disable Account</>) : (<><UserCheck className="h-4 w-4" />Enable Account</>)}
                </button>
              </div>
            )}
          </div>
        )}
      </SplitInspectorLayout>

      <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#111622] px-3 py-2">
        <span className="font-mono text-[11px] text-slate-500">Page {page + 1} of {totalPagesCount} ({totalElements} total)</span>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page <= 0 || loading} className="rounded-lg border border-slate-800 bg-[#0B0E14] p-2 text-slate-300 hover:text-amber-400 disabled:opacity-40"><ChevronLeft className="h-4 w-4" /></button>
          <button type="button" onClick={() => setPage((p) => Math.min(totalPagesCount - 1, p + 1))} disabled={page >= totalPagesCount - 1 || loading} className="rounded-lg border border-slate-800 bg-[#0B0E14] p-2 text-slate-300 hover:text-amber-400 disabled:opacity-40"><ChevronRight className="h-4 w-4" /></button>
        </div>
      </div>
      <UserDetailModal user={detailUser} actionLoading={actionLoading} onClose={() => setDetailUser(null)} onRoleChange={handleRoleChange} onStatusToggle={handleStatusToggle} onResendVerification={handleResendVerification} />
    </div>
  );
}

