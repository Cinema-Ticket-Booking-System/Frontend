import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Check,
  Grid3X3,
  Layers,
  Minus,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Wrench,
  X,
} from "lucide-react";
import SeatGrid from "../../components/seats/SeatGrid";
import {
  DEFAULT_TIER_CHIP,
  TIER_CHIP_STYLES,
} from "../../components/seats/seatStates";
import { StatusBadge } from "../../components/admin";
import AuditoriumFormModal from "../../components/admin/auditoriums/AuditoriumFormModal";
import { cinemaService } from "../../services/cinemaService";
import {
  buildSeats as buildHallSeats,
  resolveRowTier as resolveHallRowTier,
} from "../../utils/hallLayout";

const ROW_LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const ROWS_MIN = 2;
const ROWS_MAX = 12;
const COLUMNS_MIN = 4;
const COLUMNS_MAX = 24;
const ZOOM_MIN = 50;
const ZOOM_MAX = 150;
const ZOOM_STEP = 10;

const SEAT_STATUS = Object.freeze({
  AVAILABLE: "AVAILABLE",
  BLOCKED: "BLOCKED",
});

function makeRows(count) {
  return ROW_LETTERS.slice(0, count).split("");
}

function cloneTiers(tiers = {}) {
  const next = {};
  Object.entries(tiers).forEach(([tier, meta]) => {
    next[tier] = {
      label: meta?.label || tier,
      price: Number(meta?.price) || 0,
    };
  });
  return next;
}

/** Resets the editor back to the hall's stored layout. */
function createDraft(hall) {
  if (!hall) return null;
  const columns = Number(hall.matrix?.columns) || 16;
  const overrides = {};
  (hall.seats || []).forEach((seat) => {
    if (!seat?.id) return;
    overrides[seat.id] = {
      tier: seat.tier,
      status: seat.status || SEAT_STATUS.AVAILABLE,
    };
  });

  return {
    matrix: {
      rows:
        Array.isArray(hall.matrix?.rows) && hall.matrix.rows.length
          ? [...hall.matrix.rows]
          : makeRows(8),
      columns,
      aisleAfterColumn:
        Number(hall.matrix?.aisleAfterColumn) || Math.floor(columns / 2),
    },
    tiers: cloneTiers(hall.pricingTiers),
    overrides,
  };
}

function serializeDraft(draft) {
  if (!draft) return "";
  const ids = Object.keys(draft.overrides).sort();
  return JSON.stringify({
    matrix: draft.matrix,
    tiers: draft.tiers,
    overrides: ids.map((id) => [
      id,
      draft.overrides[id].tier,
      draft.overrides[id].status,
    ]),
  });
}

const buildSeats = (draft) => buildHallSeats(draft);

function summarizeSeats(seats) {
  let bookable = 0;
  let maxGross = 0;
  seats.forEach((seat) => {
    if (seat.status === SEAT_STATUS.BLOCKED) return;
    bookable += 1;
    maxGross += Number(seat.price) || 0;
  });
  return { bookable, total: seats.length, maxGross };
}

function buildLayoutPayload(draft, seats, totals) {
  return {
    matrix: draft.matrix,
    pricingTiers: draft.tiers,
    seats,
    totalSeats: totals.total,
    bookableSeats: totals.bookable,
    calculatedMaxGross: Number(totals.maxGross.toFixed(2)),
  };
}

/**
 * Merges an updateHallLayout response over the persisted hall. Live endpoints
 * normally return the stored seats, but if a response omits them, keep the
 * layout just saved so the editor and derived totals stay authoritative.
 */
function mergeLayoutResult(hall, updated, draft, seats, totals) {
  const hasSeats = Array.isArray(updated?.seats) && updated.seats.length > 0;
  const merged = {
    ...hall,
    ...updated,
    id: String(updated?.id ?? hall.id),
  };
  if (!Object.keys(updated?.specs || {}).length) {
    merged.specs = hall.specs;
  }
  if (hasSeats) return merged;
  return {
    ...merged,
    matrix: draft.matrix,
    pricingTiers: draft.tiers,
    seats,
    totalSeats: totals.total,
    bookableSeats: totals.bookable,
    calculatedMaxGross: Number(totals.maxGross.toFixed(2)),
  };
}

function getDefaultNodeId(matrix) {
  const rows = matrix?.rows || [];
  if (!rows.length || !matrix?.columns) return null;
  return `${rows[Math.min(rows.length - 1, 5)]}${Math.ceil(matrix.columns / 2)}`;
}

function Stepper({ label, value, min, max, onChange }) {
  return (
    <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#232A38] bg-[#111622] px-2 py-1">
      <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#94A3B8]">
        {label}
      </span>
      <button
        type="button"
        aria-label={`Decrease ${label}`}
        onClick={() => onChange(value - 1)}
        disabled={value <= min}
        className="p-0.5 text-[#94A3B8] transition hover:text-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Minus className="h-3 w-3" />
      </button>
      <span className="w-6 text-center font-mono text-[11px] font-semibold text-[#F8FAFC]">
        {value}
      </span>
      <button
        type="button"
        aria-label={`Increase ${label}`}
        onClick={() => onChange(value + 1)}
        disabled={value >= max}
        className="p-0.5 text-[#94A3B8] transition hover:text-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Plus className="h-3 w-3" />
      </button>
    </div>
  );
}

/**
 * Admin Auditoriums & Seating Configuration (/admin/auditoriums) — T-24 / T-25.
 * Hall cards plus the shared SeatGrid in editor mode with Excel-style cell
 * range selection, bulk tier/state assignment, matrix sizing and tier pricing.
 */
export default function AdminAuditoriumsPage() {
  const [halls, setHalls] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);

  const [selectedHallId, setSelectedHallId] = useState(null);
  const [drafts, setDrafts] = useState({});
  const [selection, setSelection] = useState([]);
  const [anchorId, setAnchorId] = useState(null);
  const [activeNodeId, setActiveNodeId] = useState(null);
  const [zoom, setZoom] = useState(100);
  const [gridSnapped, setGridSnapped] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [hallModal, setHallModal] = useState(null);
  const [pendingLayoutIds, setPendingLayoutIds] = useState({});
  const [layoutError, setLayoutError] = useState("");

  const canvasRef = useRef(null);
  const dragRef = useRef({ active: false, anchorId: null });
  const [canvasWidth, setCanvasWidth] = useState(0);

  useEffect(() => {
    let active = true;

    cinemaService
      .getHalls()
      .then((res) => {
        if (!active) return;
        setHalls(Array.isArray(res) ? res : []);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || "Unable to load auditorium layouts.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [refreshTick]);

  const selectedHall = useMemo(
    () => halls.find((hall) => hall.id === selectedHallId) || halls[0] || null,
    [halls, selectedHallId],
  );

  const draft = useMemo(
    () => (selectedHall ? drafts[selectedHall.id] || createDraft(selectedHall) : null),
    [drafts, selectedHall],
  );

  const savedDraft = useMemo(() => createDraft(selectedHall), [selectedHall]);
  const dirty = serializeDraft(draft) !== serializeDraft(savedDraft);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof ResizeObserver === "undefined") return undefined;

    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect?.width || 0;
      if (!width) return;
      setCanvasWidth((prev) =>
        Math.abs(prev - width) < 1 ? prev : Math.floor(width),
      );
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [selectedHall]);

  useEffect(() => {
    const endDrag = () => {
      dragRef.current.active = false;
    };
    window.addEventListener("mouseup", endDrag);
    return () => window.removeEventListener("mouseup", endDrag);
  }, []);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        setSelection([]);
        setAnchorId(null);
        dragRef.current = { active: false, anchorId: null };
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!feedback) return undefined;
    const timer = window.setTimeout(() => setFeedback(null), 3000);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  const editorSeats = useMemo(() => (draft ? buildSeats(draft) : []), [draft]);

  const seatMap = useMemo(
    () => new Map(editorSeats.map((seat) => [seat.id, seat])),
    [editorSeats],
  );

  const rowBands = useMemo(() => {
    if (!draft) return [];
    const grouped = new Map();
    draft.matrix.rows.forEach((row, rowIndex) => {
      const tier = resolveHallRowTier(
        rowIndex,
        draft.matrix.rows.length,
        draft.tiers,
      );
      grouped.set(tier, [...(grouped.get(tier) || []), row]);
    });
    return [...grouped.entries()].map(([tier, rows]) => ({ tier, rows }));
  }, [draft]);

  const totals = useMemo(() => summarizeSeats(editorSeats), [editorSeats]);

  const layoutPending = Boolean(
    selectedHall && pendingLayoutIds[selectedHall.id],
  );

  const nodeId = activeNodeId || getDefaultNodeId(draft?.matrix);
  const nodeSeat = nodeId ? seatMap.get(nodeId) : null;
  const nodeTierLabel = nodeSeat ? draft?.tiers?.[nodeSeat.tier]?.label : "";

  const rangeLabel = useMemo(() => {
    if (!selection.length || !draft) return "";
    if (selection.length === 1) return selection[0];
    let minRow = Infinity;
    let maxRow = -Infinity;
    let minCol = Infinity;
    let maxCol = -Infinity;
    selection.forEach((id) => {
      const seat = seatMap.get(id);
      if (!seat) return;
      const rowIndex = draft.matrix.rows.indexOf(seat.row);
      minRow = Math.min(minRow, rowIndex);
      maxRow = Math.max(maxRow, rowIndex);
      minCol = Math.min(minCol, seat.col);
      maxCol = Math.max(maxCol, seat.col);
    });
    return `${draft.matrix.rows[minRow]}${minCol}–${draft.matrix.rows[maxRow]}${maxCol}`;
  }, [selection, seatMap, draft]);

  const updateDraft = useCallback(
    (updater) => {
      if (!selectedHall) return;
      setDrafts((prev) => {
        const current = prev[selectedHall.id] || createDraft(selectedHall);
        return { ...prev, [selectedHall.id]: updater(current) };
      });
    },
    [selectedHall],
  );

  const handleRefresh = useCallback(() => {
    setLoading(true);
    setError("");
    setRefreshTick((prev) => prev + 1);
  }, []);

  const handleSelectHall = useCallback((hall) => {
    setSelectedHallId(hall.id);
    setSelection([]);
    setAnchorId(null);
    setActiveNodeId(getDefaultNodeId(hall.matrix));
    setZoom(100);
    setLayoutError("");
  }, []);

  const handleZoom = useCallback((delta) => {
    setZoom((prev) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, prev + delta)));
  }, []);

  const selectRectangle = useCallback(
    (anchor, target) => {
      if (!draft || !anchor || !target) return [];
      const a = seatMap.get(anchor);
      const b = seatMap.get(target);
      if (!a || !b) return [target];

      const rows = draft.matrix.rows;
      const startRow = Math.min(rows.indexOf(a.row), rows.indexOf(b.row));
      const endRow = Math.max(rows.indexOf(a.row), rows.indexOf(b.row));
      const startCol = Math.min(a.col, b.col);
      const endCol = Math.max(a.col, b.col);

      const ids = [];
      for (let r = startRow; r <= endRow; r += 1) {
        for (let c = startCol; c <= endCol; c += 1) {
          const id = `${rows[r]}${c}`;
          if (seatMap.has(id)) ids.push(id);
        }
      }
      return ids;
    },
    [draft, seatMap],
  );

  const handleSeatMouseDown = useCallback(
    (seat, event) => {
      if (!seat || event.button !== 0) return;
      event.preventDefault();
      setActiveNodeId(seat.id);

      if (event.shiftKey && anchorId) {
        setSelection(selectRectangle(anchorId, seat.id));
        dragRef.current = { active: true, anchorId };
        return;
      }

      if (event.metaKey || event.ctrlKey) {
        setSelection((prev) =>
          prev.includes(seat.id)
            ? prev.filter((id) => id !== seat.id)
            : [...prev, seat.id],
        );
        setAnchorId(seat.id);
        dragRef.current = { active: false, anchorId: seat.id };
        return;
      }

      setSelection([seat.id]);
      setAnchorId(seat.id);
      dragRef.current = { active: true, anchorId: seat.id };
    },
    [anchorId, selectRectangle],
  );

  const handleSeatMouseEnter = useCallback(
    (seat) => {
      if (!seat || !dragRef.current.active) return;
      setSelection(selectRectangle(dragRef.current.anchorId, seat.id));
    },
    [selectRectangle],
  );

  const handleSeatClick = useCallback((seat) => {
    if (seat) setActiveNodeId(seat.id);
  }, []);

  const clearSelection = useCallback(() => {
    setSelection([]);
    setAnchorId(null);
    dragRef.current = { active: false, anchorId: null };
  }, []);

  const applyToSelection = useCallback(
    (patch) => {
      if (!selection.length) return;
      updateDraft((current) => {
        const overrides = { ...current.overrides };
        selection.forEach((id) => {
          overrides[id] = { ...(overrides[id] || {}), ...patch };
        });
        return { ...current, overrides };
      });
    },
    [selection, updateDraft],
  );

  const assignTier = useCallback(
    (tier) => {
      applyToSelection({ tier });
      setFeedback(
        `${selection.length} seat${selection.length === 1 ? "" : "s"} → ${
          draft?.tiers?.[tier]?.label || tier
        }`,
      );
    },
    [applyToSelection, selection.length, draft],
  );

  const assignStatus = useCallback(
    (status) => {
      applyToSelection({ status });
      setFeedback(
        status === SEAT_STATUS.BLOCKED
          ? `${selection.length} seat${selection.length === 1 ? "" : "s"} flagged for maintenance`
          : `${selection.length} seat${selection.length === 1 ? "" : "s"} set active`,
      );
    },
    [applyToSelection, selection.length],
  );

  const setRowCount = useCallback(
    (next) => {
      const count = Math.min(ROWS_MAX, Math.max(ROWS_MIN, next));
      updateDraft((current) => ({
        ...current,
        matrix: { ...current.matrix, rows: makeRows(count) },
      }));
    },
    [updateDraft],
  );

  const setColumnCount = useCallback(
    (next) => {
      const columns = Math.min(COLUMNS_MAX, Math.max(COLUMNS_MIN, next));
      updateDraft((current) => ({
        ...current,
        matrix: {
          ...current.matrix,
          columns,
          aisleAfterColumn: Math.min(
            current.matrix.aisleAfterColumn,
            Math.max(1, columns - 1),
          ),
        },
      }));
    },
    [updateDraft],
  );

  const setAisle = useCallback(
    (next) => {
      updateDraft((current) => ({
        ...current,
        matrix: {
          ...current.matrix,
          aisleAfterColumn: Math.min(
            Math.max(1, next),
            Math.max(1, current.matrix.columns - 1),
          ),
        },
      }));
    },
    [updateDraft],
  );

  const updateTierPrice = useCallback(
    (tier, value) => {
      const price = Math.max(0, Number(value) || 0);
      updateDraft((current) => ({
        ...current,
        tiers: { ...current.tiers, [tier]: { ...current.tiers[tier], price } },
      }));
    },
    [updateDraft],
  );

  const handleResetDraft = useCallback(() => {
    if (!selectedHall) return;
    setDrafts((prev) => ({
      ...prev,
      [selectedHall.id]: createDraft(selectedHall),
    }));
    clearSelection();
    setFeedback("Layout reset to last saved state.");
  }, [selectedHall, clearSelection]);

  const handleSave = useCallback(async () => {
    if (!selectedHall || !draft) return;
    setSaving(true);
    setLayoutError("");
    try {
      // Pre-check: a hall with existing showtimes/holds/bookings cannot have its
      // seating inventory replaced (backend deletes + re-inserts seats).
      try {
        const allShowtimes = await cinemaService.getShowtimes();
        const list = Array.isArray(allShowtimes) ? allShowtimes : (allShowtimes?.showtimes || allShowtimes?.data || []);
        const hallId = String(selectedHall.id);
        const hasShowtimes = list.some((st) => String(st?.auditoriumId ?? st?.hallId ?? "") === hallId);
        if (hasShowtimes) {
          setLayoutError("Cannot save seating layout: this hall has scheduled showtimes. Layout and price changes are blocked while showtimes, holds, or bookings reference its seats.");
          setSaving(false);
          return;
        }
      } catch {
        // If the showtime lookup fails, continue and let the save attempt decide.
      }
      const updated = await cinemaService.updateHallLayout(
        selectedHall.id,
        buildLayoutPayload(draft, editorSeats, totals),
      );
      const savedHall = mergeLayoutResult(
        selectedHall,
        updated,
        draft,
        editorSeats,
        totals,
      );
      setHalls((prev) =>
        prev.map((hall) =>
          hall.id === savedHall.id ? savedHall : hall,
        ),
      );
      // Re-seed the draft from the persisted hall so stale overrides (e.g. seats
      // removed by a matrix resize) cannot keep the editor flagged as dirty.
      setDrafts((prev) => ({
        ...prev,
        [savedHall.id]: createDraft(savedHall),
      }));
      setPendingLayoutIds((prev) => {
        if (!prev[savedHall.id]) return prev;
        const next = { ...prev };
        delete next[savedHall.id];
        return next;
      });
      setActiveNodeId(null);
      setFeedback("Seating layout saved.");
    } catch (err) {
      const status = Number(err?.status);
      if (status === 409) {
        setLayoutError("Cannot save seating layout: this hall has existing showtimes, seat holds, or bookings referencing its seats. Clear those first or use a hall with no showtimes.");
      } else {
        setLayoutError(err?.message || "Unable to save seating layout.");
      }
    } finally {
      setSaving(false);
    }
  }, [selectedHall, draft, editorSeats, totals]);

  const handleHallSaved = useCallback(
    async (savedHall, { isEditing }) => {
      if (!savedHall) return;
      setLayoutError("");
      setError("");

      if (isEditing) {
        const existing = halls.find(
          (hall) => String(hall.id) === String(savedHall.id),
        );
        // Metadata/spec edits never resize the grid; keep the stored layout and
        // any in-progress draft for this hall.
        const merged = existing
          ? {
              ...existing,
              ...savedHall,
              id: existing.id,
              matrix: existing.matrix,
              pricingTiers: existing.pricingTiers,
              seats: existing.seats,
              totalSeats: existing.totalSeats,
              bookableSeats: existing.bookableSeats,
              calculatedMaxGross: existing.calculatedMaxGross,
              utilization: existing.utilization,
              specs: savedHall.specs?.spacing ? savedHall.specs : existing.specs,
            }
          : savedHall;
        setHalls((prev) =>
          prev.map((hall) =>
            String(hall.id) === String(merged.id) ? merged : hall,
          ),
        );
        setSelectedHallId(merged.id);
        setDrafts((prev) =>
          prev[merged.id] ? prev : { ...prev, [merged.id]: createDraft(merged) },
        );
        setFeedback("Auditorium details updated.");
        return;
      }

      const created = { ...savedHall, id: String(savedHall.id) };
      const initialDraft = createDraft(created);
      const initialSeats = buildSeats(initialDraft);
      const initialTotals = summarizeSeats(initialSeats);

      setHalls((prev) => [
        ...prev.filter((hall) => String(hall.id) !== created.id),
        created,
      ]);
      setSelectedHallId(created.id);
      setDrafts((prev) => ({ ...prev, [created.id]: initialDraft }));
      setSelection([]);
      setAnchorId(null);
      setActiveNodeId(getDefaultNodeId(initialDraft.matrix));
      setZoom(100);

      // POST /auditoriums does not store seats, so persist the initial layout
      // right away; the hall is then editable with a clean draft.
      try {
        const updated = await cinemaService.updateHallLayout(
          created.id,
          buildLayoutPayload(initialDraft, initialSeats, initialTotals),
        );
        const savedLayoutHall = mergeLayoutResult(
          created,
          updated,
          initialDraft,
          initialSeats,
          initialTotals,
        );
        setHalls((prev) =>
          prev.map((hall) =>
            hall.id === savedLayoutHall.id ? savedLayoutHall : hall,
          ),
        );
        setDrafts((prev) => ({
          ...prev,
          [savedLayoutHall.id]: createDraft(savedLayoutHall),
        }));
        setPendingLayoutIds((prev) => {
          if (!prev[created.id]) return prev;
          const next = { ...prev };
          delete next[created.id];
          return next;
        });
        setFeedback(
          `"${savedLayoutHall.name}" created with ${initialTotals.total} seats. Configure tiers or maintenance flags, then save.`,
        );
      } catch (err) {
        setPendingLayoutIds((prev) => ({ ...prev, [created.id]: true }));
        setLayoutError(
          `"${created.name}" was created, but its initial seating layout could not be saved: ${
            err?.message || "unknown error"
          }. Click Save Seating Layout to retry.`,
        );
      }
    },
    [halls],
  );

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap text-[11px] font-mono uppercase tracking-[0.12em]">
            <span className="inline-flex items-center gap-1.5 text-emerald-400 font-semibold">
              <span
                className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"
                aria-hidden="true"
              />
              LIVE
            </span>
            <span className="text-slate-600">•</span>
            <span className="text-[#F59E0B] font-semibold">
              AUDITORIUM CORE V1.8
            </span>
            <span className="text-slate-600 hidden sm:inline">•</span>
            <span className="text-[#94A3B8] hidden sm:inline">
              Auditoriums &amp; Floorplans
            </span>
          </div>
          <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-[#F8FAFC]">
            Auditoriums &amp; Seating Configuration
          </h1>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E2638] bg-[#111622] hover:border-[#2A344B] text-[#F8FAFC] font-medium text-xs sm:text-[13px] px-3.5 py-2 transition whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <RefreshCw
              className={`w-4 h-4 text-[#94A3B8] shrink-0 ${
                loading ? "animate-spin" : ""
              }`}
            />
            <span>Refresh Halls</span>
          </button>
          <button
            type="button"
            onClick={() => setHallModal({ mode: "create", hall: null })}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#F59E0B] px-3.5 py-2 text-xs font-semibold text-[#0B0E14] shadow-[0_0_20px_-5px_rgba(245,158,11,0.35)] transition hover:bg-[#D97706] whitespace-nowrap sm:text-[13px]"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Add Auditorium</span>
          </button>
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-[13px] text-rose-300"
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span className="truncate">{error}</span>
          </span>
          <button
            type="button"
            onClick={handleRefresh}
            className="shrink-0 rounded-md border border-rose-500/40 px-2.5 py-1 font-medium text-rose-200 hover:bg-rose-500/10 transition"
          >
            Retry
          </button>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 flex items-center gap-2 text-xs sm:text-[13px] text-emerald-300"
        >
          <Check className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Hall Overview Cards */}
      {loading && !halls.length ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {[0, 1, 2].map((key) => (
            <div
              key={key}
              className="h-56 rounded-xl border border-[#1E2638] bg-[#111622] animate-pulse"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {halls.map((hall) => {
            const isActive = selectedHall?.id === hall.id;
            return (
              <button
                key={hall.id}
                type="button"
                onClick={() => handleSelectHall(hall)}
                aria-pressed={isActive}
                className={`text-left rounded-xl border p-4 flex flex-col gap-3 transition ${
                  isActive
                    ? "border-[#F59E0B]/60 bg-[#1E2436] shadow-[0_0_0_1px_rgba(245,158,11,0.25),0_8px_24px_-12px_rgba(245,158,11,0.5)]"
                    : "border-[#1E2638] bg-[#111622] hover:border-[#2A344B]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#94A3B8]">
                    {hall.code}
                  </span>
                  <span className="flex items-center gap-1.5">
                    {isActive && (
                      <span className="rounded-full border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-[#FFC174]">
                        Focus
                      </span>
                    )}
                    <StatusBadge status={hall.status} dot />
                  </span>
                </div>

                <div className="space-y-1">
                  <span className="block text-base sm:text-lg font-semibold text-[#F8FAFC] truncate">
                    {hall.name}
                  </span>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#94A3B8]">
                    <span>
                      Utilization:{" "}
                      <span className="font-mono font-semibold text-[#F8FAFC]">
                        {Number(hall.utilization || 0).toFixed(1)}%
                      </span>
                    </span>
                    <span className="font-mono whitespace-nowrap">
                      {hall.totalSeats} Seats
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#0B0E14]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-400"
                      style={{
                        width: `${Math.min(100, Number(hall.utilization) || 0)}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(hall.features || []).map((feature) => (
                    <span
                      key={feature}
                      className="rounded-md border border-[#232A38] bg-[#151A23] px-2 py-0.5 text-[10px] text-[#94A3B8]"
                    >
                      {feature}
                    </span>
                  ))}
                </div>

                <div className="mt-auto flex items-center justify-between border-t border-[#1E2638] pt-2.5 text-[11px]">
                  <span className="font-mono text-[10px] text-[#94A3B8]">
                    Spacing {hall.specs?.spacing || "—"} ·{" "}
                    {hall.specs?.incline || "—"}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 font-medium ${
                      isActive ? "text-[#F59E0B]" : "text-[#94A3B8]"
                    }`}
                  >
                    Seat Map
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Theater Visual Editor Canvas */}
      {selectedHall && draft && (
        <section className="rounded-xl border border-[#1E2638] bg-[#111622] overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-[#1E2638] px-4 py-3.5 sm:px-5 xl:flex-row xl:items-center xl:justify-between">
            <div className="min-w-0 space-y-1">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-[#F8FAFC] sm:text-base">
                <Layers className="h-4 w-4 shrink-0 text-[#F59E0B]" />
                <span className="truncate">
                  {selectedHall.name} — Seating Grid Layout
                </span>
              </h2>
              <p className="font-mono text-[10px] text-[#94A3B8] sm:text-[11px]">
                Matrix: Rows {draft.matrix.rows[0] || "—"}–
                {draft.matrix.rows[draft.matrix.rows.length - 1] || "—"} •{" "}
                {totals.total} Verified Positions • Drag or Shift-click to
                select a block
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setHallModal({ mode: "edit", hall: selectedHall })
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#232A38] bg-[#0B0E14] px-2.5 py-1.5 text-[11px] font-medium text-[#94A3B8] transition hover:text-[#F8FAFC]"
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit Specs
              </button>

              {nodeSeat && (
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#232A38] bg-[#151A23] px-2.5 py-1.5 font-mono text-[10px] text-[#94A3B8]">
                  Node:
                  <span className="font-semibold text-[#FFC174]">
                    {nodeSeat.id}
                  </span>
                  <span className="text-[#94A3B8]">({nodeTierLabel})</span>
                  {nodeSeat.status === SEAT_STATUS.BLOCKED && (
                    <span className="text-rose-400">maint.</span>
                  )}
                </span>
              )}

              <div className="inline-flex items-center rounded-lg border border-[#232A38] bg-[#0B0E14]">
                <button
                  type="button"
                  onClick={() => handleZoom(-ZOOM_STEP)}
                  disabled={zoom <= ZOOM_MIN}
                  aria-label="Zoom out"
                  className="p-1.5 text-[#94A3B8] transition hover:text-[#F8FAFC] disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="w-11 text-center font-mono text-[11px] font-semibold text-[#F8FAFC]">
                  {zoom}%
                </span>
                <button
                  type="button"
                  onClick={() => handleZoom(ZOOM_STEP)}
                  disabled={zoom >= ZOOM_MAX}
                  aria-label="Zoom in"
                  className="p-1.5 text-[#94A3B8] transition hover:text-[#F8FAFC] disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => setZoom(100)}
                disabled={zoom === 100}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#232A38] bg-[#0B0E14] px-2.5 py-1.5 text-[11px] font-medium text-[#94A3B8] transition hover:text-[#F8FAFC] disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>

              <button
                type="button"
                role="switch"
                aria-checked={gridSnapped}
                onClick={() => setGridSnapped((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition ${
                  gridSnapped
                    ? "border-[#F59E0B]/40 bg-[#F59E0B]/10 text-[#FFC174]"
                    : "border-[#232A38] bg-[#0B0E14] text-[#94A3B8] hover:text-[#F8FAFC]"
                }`}
              >
                <Grid3X3 className="h-3.5 w-3.5" />
                Grid Snapped
              </button>
            </div>
          </div>

          {/* Matrix & tier pricing controls */}
          <div className="grid gap-3 border-b border-[#1E2638] px-4 py-3.5 sm:px-5 lg:grid-cols-2">
            <div className="space-y-2">
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#94A3B8]">
                Matrix
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Stepper
                  label="Rows"
                  value={draft.matrix.rows.length}
                  min={ROWS_MIN}
                  max={ROWS_MAX}
                  onChange={setRowCount}
                />
                <Stepper
                  label="Columns"
                  value={draft.matrix.columns}
                  min={COLUMNS_MIN}
                  max={COLUMNS_MAX}
                  onChange={setColumnCount}
                />
                <Stepper
                  label="Aisle"
                  value={draft.matrix.aisleAfterColumn}
                  min={1}
                  max={Math.max(1, draft.matrix.columns - 1)}
                  onChange={setAisle}
                />
              </div>
            </div>

            <div className="space-y-2">
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#94A3B8]">
                Tier Pricing
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {Object.entries(draft.tiers).map(([tier, meta]) => (
                  <label
                    key={tier}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#232A38] bg-[#151A23] px-2 py-1"
                  >
                    <span className="text-[11px] text-[#94A3B8]">
                      {meta.label}
                    </span>
                    <span className="font-mono text-[11px] text-[#94A3B8]">
                      $
                    </span>
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      value={meta.price}
                      aria-label={`${meta.label} price`}
                      onChange={(event) =>
                        updateTierPrice(tier, event.target.value)
                      }
                      className="w-16 bg-transparent font-mono text-[11px] text-[#F8FAFC] focus:outline-none"
                    />
                  </label>
                ))}
              </div>
            </div>
          </div>

          {/* Excel-style selection action bar */}
          <div className="flex flex-wrap items-center gap-2 border-b border-[#1E2638] bg-[#0B0E14]/60 px-4 py-2.5 sm:px-5">
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-[#94A3B8]">
              {selection.length ? (
                <>
                  <span className="rounded bg-[#F59E0B]/15 px-1.5 py-0.5 font-bold text-[#FFC174]">
                    {selection.length}
                  </span>
                  selected · {rangeLabel}
                </>
              ) : (
                "Click, drag, or Shift-click seats to edit a block"
              )}
            </span>

            {selection.length > 0 && (
              <span className="ml-auto flex flex-wrap items-center gap-1.5">
                {Object.entries(draft.tiers).map(([tier, meta]) => {
                  const style = TIER_CHIP_STYLES[tier] || DEFAULT_TIER_CHIP;
                  return (
                    <button
                      key={tier}
                      type="button"
                      onClick={() => assignTier(tier)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition hover:brightness-125 ${style.bg} ${style.border} ${style.label}`}
                    >
                      <span
                        className={`h-2 w-2 rounded-[2px] ${style.dot}`}
                        aria-hidden="true"
                      />
                      {meta.label}
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => assignStatus(SEAT_STATUS.AVAILABLE)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300 transition hover:brightness-125"
                >
                  <Check className="h-3 w-3" />
                  Active
                </button>
                <button
                  type="button"
                  onClick={() => assignStatus(SEAT_STATUS.BLOCKED)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11px] font-medium text-rose-300 transition hover:brightness-125"
                >
                  <Wrench className="h-3 w-3" />
                  Maintenance
                </button>
                <button
                  type="button"
                  onClick={clearSelection}
                  aria-label="Clear selection"
                  className="inline-flex items-center gap-1 rounded-lg border border-[#232A38] bg-[#111622] px-2 py-1 text-[11px] text-[#94A3B8] transition hover:text-[#F8FAFC]"
                >
                  <X className="h-3 w-3" />
                  Clear
                </button>
              </span>
            )}
          </div>

          <div
            ref={canvasRef}
            className="relative overflow-auto bg-[#0B0E14] p-4 sm:p-6"
          >
            {gridSnapped && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-40"
                style={{
                  backgroundImage:
                    "linear-gradient(to right, rgba(148,163,184,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.12) 1px, transparent 1px)",
                  backgroundSize: "24px 24px",
                }}
              />
            )}

            <div
              className="relative mx-auto select-none"
              style={{
                width: canvasWidth ? `${Math.min(900, canvasWidth)}px` : "100%",
                zoom: zoom / 100,
              }}
            >
              <SeatGrid
                seats={editorSeats}
                matrix={draft.matrix}
                pricingTiers={draft.tiers}
                rowBands={rowBands}
                mode="editor"
                selectedSeatIds={selection}
                onSeatClick={handleSeatClick}
                onSeatMouseDown={handleSeatMouseDown}
                onSeatMouseEnter={handleSeatMouseEnter}
                screenLabel={selectedHall.curvedScreenLabel}
                showScreen
                showRowLabels
                showTierLegend
                showStateLegend={false}
              />
            </div>
          </div>

          {layoutError && (
            <div
              role="alert"
              className="flex items-start gap-2 border-t border-rose-500/25 bg-rose-500/10 px-4 py-2.5 text-[11px] text-rose-300 sm:px-5"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{layoutError}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#1E2638] px-4 py-3 sm:px-5">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#94A3B8]">
              Bookable{" "}
              <span className="font-bold text-emerald-400">
                {totals.bookable}
              </span>{" "}
              / {totals.total} • Max Gross{" "}
              <span className="font-bold text-[#FFC174]">
                ${totals.maxGross.toFixed(2)}
              </span>
            </p>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleResetDraft}
                disabled={!dirty || saving}
                className="rounded-lg border border-[#1E2638] bg-[#111622] px-3 py-1.5 text-[11px] font-medium text-[#94A3B8] transition hover:text-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-40"
              >
                Discard Changes
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={(!dirty && !layoutPending) || saving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#F59E0B] px-3.5 py-1.5 text-[11px] font-semibold text-[#0B0E14] shadow-[0_0_20px_-5px_rgba(245,158,11,0.35)] transition hover:bg-[#D97706] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Save className="h-3.5 w-3.5" />
                {saving ? "Saving…" : "Save Seating Layout"}
              </button>
            </div>
          </div>
        </section>
      )}

      {hallModal && (
        <AuditoriumFormModal
          hall={hallModal.mode === "edit" ? hallModal.hall : null}
          onClose={() => setHallModal(null)}
          onSaved={handleHallSaved}
        />
      )}
    </div>
  );
}