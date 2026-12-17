import { useEffect, useState } from "react";
import { AlertCircle, Layers, X } from "lucide-react";
import { cinemaService } from "../../../services/cinemaService";

const TIER_KEYS = [
  "STANDARD",
  "SWEET_SPOT",
  "VIP_RECLINER",
  "ADA_ACCESSIBLE",
];

const TIER_DEFAULTS = {
  STANDARD: { label: "Standard", price: 12 },
  SWEET_SPOT: { label: "Sweet Spot", price: 15 },
  VIP_RECLINER: { label: "VIP Recliner", price: 18 },
  ADA_ACCESSIBLE: { label: "ADA Accessible", price: 12 },
};

const STATUS_OPTIONS = [
  { value: "ACTIVE", label: "Active" },
  { value: "MAINTENANCE", label: "Maintenance" },
  { value: "CLOSED", label: "Closed" },
];

const ROWS_MIN = 2;
const ROWS_MAX = 12;
const COLUMNS_MIN = 4;
const COLUMNS_MAX = 24;

function parseSpecNumber(text, fallback) {
  const match = String(text ?? "").match(/-?\d+(\.\d+)?/);
  return match ? Number(match[0]) : fallback;
}

function toApiStatus(status) {
  const key = String(status || "ACTIVE").trim().toUpperCase();
  return STATUS_OPTIONS.some((option) => option.value === key)
    ? key
    : "ACTIVE";
}

function defaultTiersState(existingTiers) {
  const tiers = {};
  TIER_KEYS.forEach((key) => {
    const existing = existingTiers?.[key];
    const defaults = TIER_DEFAULTS[key];
    tiers[key] = {
      enabled: existing ? true : key === "STANDARD" || key === "ADA_ACCESSIBLE",
      label: existing?.label || defaults.label,
      price: String(Number(existing?.price ?? defaults.price).toFixed(2)),
    };
  });
  return tiers;
}

function buildInitialState(hall) {
  if (!hall) {
    const columnCount = 16;
    return {
      name: "",
      code: "",
      tag: "Standard",
      status: "ACTIVE",
      curvedScreenLabel: "",
      featuresText: "Dolby Atmos 7.1, 4K Laser Projection",
      seatSpacingMm: "1000",
      aisleWidthMm: "1200",
      inclineDegrees: "15.0",
      rowCount: 8,
      columnCount,
      aisleAfterColumn: Math.floor(columnCount / 2),
      tiers: defaultTiersState(null),
    };
  }

  const rows = Array.isArray(hall.matrix?.rows) ? hall.matrix.rows.length : 0;
  const columnCount = Number(hall.matrix?.columns) || 16;
  return {
    name: hall.name || "",
    code: hall.code || "",
    tag: hall.tag || "Standard",
    status: toApiStatus(hall.status),
    curvedScreenLabel: hall.curvedScreenLabel || "",
    featuresText: (hall.features || []).join(", "),
    seatSpacingMm: String(
      hall.seatSpacingMm ?? parseSpecNumber(hall.specs?.spacing, 1000),
    ),
    aisleWidthMm: String(
      hall.aisleWidthMm ?? parseSpecNumber(hall.specs?.aisle, 1200),
    ),
    inclineDegrees: String(
      hall.inclineDegrees ?? parseSpecNumber(hall.specs?.incline, 15),
    ),
    rowCount: rows || Number(hall.rowCount) || 8,
    columnCount,
    aisleAfterColumn:
      Number(hall.matrix?.aisleAfterColumn) ||
      Number(hall.aisleAfterColumn) ||
      Math.floor(columnCount / 2),
    tiers: defaultTiersState(hall.pricingTiers),
  };
}

function validate(form, isEditing) {
  const errors = {};
  const name = form.name.trim();
  if (!name) errors.name = "Auditorium name is required.";
  else if (name.length > 50) errors.name = "Use 50 characters or fewer.";
  else if (!/[a-z0-9]/i.test(name))
    errors.name = "Include at least one letter or number.";
  if (form.code.trim().length > 20)
    errors.code = "Use 20 characters or fewer.";
  if (form.tag.trim().length > 50) errors.tag = "Use 50 characters or fewer.";
  if (form.curvedScreenLabel.trim().length > 100)
    errors.curvedScreenLabel = "Use 100 characters or fewer.";

  const features = form.featuresText
    .split(",")
    .map((feature) => feature.trim())
    .filter(Boolean);
  if (features.some((feature) => feature.length > 100)) {
    errors.featuresText = "Each feature must be 100 characters or fewer.";
  }

  const spacing = Number(form.seatSpacingMm);
  if (!Number.isInteger(spacing) || spacing <= 0 || spacing > 5000) {
    errors.seatSpacingMm = "Enter a whole number above 0 (max 5000 mm).";
  }
  const aisleWidth = Number(form.aisleWidthMm);
  if (!Number.isInteger(aisleWidth) || aisleWidth <= 0 || aisleWidth > 5000) {
    errors.aisleWidthMm = "Enter a whole number above 0 (max 5000 mm).";
  }
  const incline = Number(form.inclineDegrees);
  if (!Number.isFinite(incline) || incline < 0 || incline > 45) {
    errors.inclineDegrees = "Enter a rake between 0° and 45°.";
  } else if (Math.round(incline * 10) !== Number((incline * 10).toFixed(6))) {
    errors.inclineDegrees = "Use at most one decimal place.";
  }

  if (!isEditing) {
    const rows = Number(form.rowCount);
    const columns = Number(form.columnCount);
    if (!Number.isInteger(rows) || rows < ROWS_MIN || rows > ROWS_MAX) {
      errors.rowCount = `Rows must be ${ROWS_MIN}–${ROWS_MAX}.`;
    }
    if (!Number.isInteger(columns) || columns < COLUMNS_MIN || columns > COLUMNS_MAX) {
      errors.columnCount = `Columns must be ${COLUMNS_MIN}–${COLUMNS_MAX}.`;
    }
    const aisle = Number(form.aisleAfterColumn);
    if (
      !Number.isInteger(aisle) ||
      aisle < 1 ||
      aisle >= Math.max(2, Number(columns) || 0)
    ) {
      errors.aisleAfterColumn = "Aisle must fall between the first and last column.";
    }

    TIER_KEYS.forEach((key) => {
      const tier = form.tiers[key];
      if (!tier?.enabled && key !== "STANDARD") return;
      const label = String(tier?.label || "").trim();
      const price = Number(tier?.price);
      if (!label) {
        errors[`tier-${key}`] = "Label is required.";
      } else if (label.length > 50) {
        errors[`tier-${key}`] = "Use 50 characters or fewer.";
      } else if (!Number.isFinite(price) || price < 0) {
        errors[`tier-${key}`] = "Price must be 0 or more.";
      } else if (Math.round(price * 100) !== Number((price * 100).toFixed(6))) {
        errors[`tier-${key}`] = "Use at most 2 decimal places.";
      }
    });
  }

  return errors;
}

function buildPayload(form, isEditing, hall) {
  const features = form.featuresText
    .split(",")
    .map((feature) => feature.trim())
    .filter(Boolean);
  const base = {
    name: form.name.trim(),
    code: form.code.trim(),
    tag: form.tag.trim(),
    status: form.status,
    curvedScreenLabel: form.curvedScreenLabel.trim(),
    features,
    seatSpacingMm: Math.round(Number(form.seatSpacingMm)),
    aisleWidthMm: Math.round(Number(form.aisleWidthMm)),
    inclineDegrees: Number(Number(form.inclineDegrees).toFixed(1)),
  };

  if (isEditing) {
    // Layout sizing, aisle and tiers are persisted through the layout endpoint.
    return {
      ...base,
      rowCount: hall.matrix?.rows?.length || 8,
      columnCount: Number(hall.matrix?.columns) || 16,
      aisleAfterColumn:
        Number(hall.matrix?.aisleAfterColumn) || 8,
      pricingTiers: hall.pricingTiers || {},
    };
  }

  const pricingTiers = {};
  TIER_KEYS.forEach((key) => {
    const tier = form.tiers[key];
    if (!tier?.enabled && key !== "STANDARD") return;
    pricingTiers[key] = {
      label: String(tier.label || TIER_DEFAULTS[key].label).trim(),
      price: Number(Number(tier.price).toFixed(2)),
    };
  });

  return {
    ...base,
    rowCount: Number(form.rowCount),
    columnCount: Number(form.columnCount),
    aisleAfterColumn: Number(form.aisleAfterColumn),
    pricingTiers,
  };
}

function Field({ label, error, hint, children }) {
  return (
    <div>
      <label className="block text-[11px] font-mono uppercase tracking-wider text-[#94A3B8] mb-1.5">
        {label}
      </label>
      {children}
      {error ? (
        <p className="mt-1 text-[10px] text-rose-400">{error}</p>
      ) : hint ? (
        <p className="mt-1 text-[10px] text-[#64748B]">{hint}</p>
      ) : null}
    </div>
  );
}

const INPUT_CLASS =
  "w-full rounded-lg bg-[#161B26] border border-[#1E2638] px-3 py-2 text-xs text-[#F8FAFC] placeholder:text-slate-500 focus:outline-none focus:border-[#F59E0B]/60";

/**
 * Create / edit auditorium modal for the Auditoriums & Seating workspace.
 * Create sends AuditoriumRequest to POST /auditoriums (mock or live), then the
 * page persists the initial seating layout so the hall is immediately editable.
 */
export default function AuditoriumFormModal({ hall = null, onClose, onSaved }) {
  const isEditing = Boolean(hall);
  const [form, setForm] = useState(() => buildInitialState(hall));
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !submitting) onClose?.();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, submitting]);

  const setField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: "" }));
    if (submitError) setSubmitError("");
  };

  const setColumnCount = (value) => {
    setForm((prev) => {
      const columns = Number(value) || 0;
      return {
        ...prev,
        columnCount: value,
        aisleAfterColumn:
          columns > 1
            ? Math.min(Math.max(1, Number(prev.aisleAfterColumn) || 1), columns - 1)
            : 1,
      };
    });
    if (errors.columnCount) setErrors((prev) => ({ ...prev, columnCount: "" }));
  };

  const setTierField = (key, field, value) => {
    setForm((prev) => ({
      ...prev,
      tiers: {
        ...prev.tiers,
        [key]: { ...prev.tiers[key], [field]: value },
      },
    }));
    const errorKey = `tier-${key}`;
    if (errors[errorKey]) setErrors((prev) => ({ ...prev, [errorKey]: "" }));
  };

  const toggleTier = (key) => {
    if (key === "STANDARD") return;
    setTierField(key, "enabled", !form.tiers[key].enabled);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting) return;
    const nextErrors = validate(form, isEditing);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const payload = buildPayload(form, isEditing, hall);
    setSubmitting(true);
    setSubmitError("");
    try {
      const saved = isEditing
        ? await cinemaService.updateHall(hall.id, payload)
        : await cinemaService.createHall(payload);
      await onSaved?.(saved, { isEditing, payload });
      onClose?.();
    } catch (err) {
      setSubmitError(
        err?.message ||
          (isEditing
            ? "Unable to update auditorium."
            : "Unable to create auditorium."),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !submitting) onClose?.();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auditorium-form-title"
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[#1E2638] bg-[#111622] shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-[#1E2638] px-5 py-4">
          <div className="flex items-center gap-2 min-w-0">
            <Layers className="h-4 w-4 shrink-0 text-[#F59E0B]" />
            <div className="min-w-0">
              <h2
                id="auditorium-form-title"
                className="truncate text-sm font-semibold text-[#F8FAFC] sm:text-base"
              >
                {isEditing
                  ? `Edit ${hall.name}`
                  : "Add Auditorium"}
              </h2>
              <p className="text-[11px] text-[#94A3B8]">
                {isEditing
                  ? "Update identity, operational state and hardware specs."
                  : "Create the hall, then tune its seat grid and save the layout."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close dialog"
            className="rounded-lg border border-[#232A38] bg-[#0B0E14] p-1.5 text-[#94A3B8] transition hover:text-[#F8FAFC] disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
            {submitError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Auditorium Name *" error={errors.name}>
                <input
                  type="text"
                  value={form.name}
                  maxLength={50}
                  onChange={(event) => setField("name", event.target.value)}
                  placeholder="e.g. IMAX Grand Theater"
                  aria-invalid={Boolean(errors.name)}
                  className={INPUT_CLASS}
                />
              </Field>
              <Field
                label="Hall Code"
                error={errors.code}
                hint="Short unique code shown on hall cards."
              >
                <input
                  type="text"
                  value={form.code}
                  maxLength={20}
                  onChange={(event) => setField("code", event.target.value)}
                  placeholder="e.g. HALL 04"
                  aria-invalid={Boolean(errors.code)}
                  className={INPUT_CLASS}
                />
              </Field>
              <Field label="Format Tag" error={errors.tag}>
                <input
                  type="text"
                  value={form.tag}
                  maxLength={50}
                  onChange={(event) => setField("tag", event.target.value)}
                  placeholder="e.g. IMAX Laser"
                  aria-invalid={Boolean(errors.tag)}
                  className={INPUT_CLASS}
                />
              </Field>
              <Field label="Operational State">
                <select
                  value={form.status}
                  onChange={(event) => setField("status", event.target.value)}
                  className={INPUT_CLASS}
                >
                  {STATUS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </Field>
            </div>

            <Field
              label="Screen Label"
              error={errors.curvedScreenLabel}
              hint="Displayed above the seat grid in the editor."
            >
              <input
                type="text"
                value={form.curvedScreenLabel}
                maxLength={100}
                onChange={(event) =>
                  setField("curvedScreenLabel", event.target.value)
                }
                placeholder="e.g. CURVED IMAX DUAL LASER SCREEN"
                aria-invalid={Boolean(errors.curvedScreenLabel)}
                className={INPUT_CLASS}
              />
            </Field>

            <Field
              label="Features"
              error={errors.featuresText}
              hint="Comma-separated spec pills shown on the hall card."
            >
              <input
                type="text"
                value={form.featuresText}
                onChange={(event) => setField("featuresText", event.target.value)}
                placeholder="Dolby Atmos 12.1, 4K Laser IMAX, Dine-in Console"
                aria-invalid={Boolean(errors.featuresText)}
                className={INPUT_CLASS}
              />
            </Field>

            <div>
              <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.16em] text-[#94A3B8]">
                Physical Specs
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Field label="Seat Spacing (mm)" error={errors.seatSpacingMm}>
                  <input
                    type="number"
                    min="100"
                    max="5000"
                    step="10"
                    value={form.seatSpacingMm}
                    onChange={(event) =>
                      setField("seatSpacingMm", event.target.value)
                    }
                    aria-invalid={Boolean(errors.seatSpacingMm)}
                    className={INPUT_CLASS}
                  />
                </Field>
                <Field label="Aisle Width (mm)" error={errors.aisleWidthMm}>
                  <input
                    type="number"
                    min="100"
                    max="5000"
                    step="10"
                    value={form.aisleWidthMm}
                    onChange={(event) =>
                      setField("aisleWidthMm", event.target.value)
                    }
                    aria-invalid={Boolean(errors.aisleWidthMm)}
                    className={INPUT_CLASS}
                  />
                </Field>
                <Field label="Incline (degrees)" error={errors.inclineDegrees}>
                  <input
                    type="number"
                    min="0"
                    max="45"
                    step="0.5"
                    value={form.inclineDegrees}
                    onChange={(event) =>
                      setField("inclineDegrees", event.target.value)
                    }
                    aria-invalid={Boolean(errors.inclineDegrees)}
                    className={INPUT_CLASS}
                  />
                </Field>
              </div>
            </div>

            {isEditing ? (
              <div className="rounded-lg border border-[#1E2638] bg-[#0B0E14] px-3 py-2.5 text-[11px] text-[#94A3B8]">
                Layout: rows {hall.matrix?.rows?.[0] || "A"}–
                {hall.matrix?.rows?.[hall.matrix?.rows?.length - 1] || "H"} ·{" "}
                {hall.matrix?.columns || 16} columns · aisle after column{" "}
                {hall.matrix?.aisleAfterColumn || 8}. Resize the matrix and edit
                tier pricing in the seating grid workspace.
              </div>
            ) : (
              <>
                <div>
                  <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.16em] text-[#94A3B8]">
                    Initial Matrix
                  </p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <Field label="Rows (2–12)" error={errors.rowCount}>
                      <input
                        type="number"
                        min={ROWS_MIN}
                        max={ROWS_MAX}
                        step="1"
                        value={form.rowCount}
                        onChange={(event) => setField("rowCount", event.target.value)}
                        aria-invalid={Boolean(errors.rowCount)}
                        className={INPUT_CLASS}
                      />
                    </Field>
                    <Field label="Columns (4–24)" error={errors.columnCount}>
                      <input
                        type="number"
                        min={COLUMNS_MIN}
                        max={COLUMNS_MAX}
                        step="1"
                        value={form.columnCount}
                        onChange={(event) => setColumnCount(event.target.value)}
                        aria-invalid={Boolean(errors.columnCount)}
                        className={INPUT_CLASS}
                      />
                    </Field>
                    <Field
                      label="Center Aisle After"
                      error={errors.aisleAfterColumn}
                    >
                      <input
                        type="number"
                        min="1"
                        max={Math.max(1, Number(form.columnCount) - 1 || 1)}
                        step="1"
                        value={form.aisleAfterColumn}
                        onChange={(event) =>
                          setField("aisleAfterColumn", event.target.value)
                        }
                        aria-invalid={Boolean(errors.aisleAfterColumn)}
                        className={INPUT_CLASS}
                      />
                    </Field>
                  </div>
                </div>

                <div>
                  <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.16em] text-[#94A3B8]">
                    Pricing Tiers
                  </p>
                  <div className="space-y-2">
                    {TIER_KEYS.map((key) => {
                      const tier = form.tiers[key];
                      const locked = key === "STANDARD";
                      return (
                        <div
                          key={key}
                          className={`grid grid-cols-[auto_1fr_96px] items-center gap-2 rounded-lg border border-[#1E2638] bg-[#0B0E14] px-3 py-2 ${
                            tier.enabled ? "" : "opacity-60"
                          }`}
                        >
                          <label className="inline-flex items-center gap-2 text-[11px] text-[#94A3B8]">
                            <input
                              type="checkbox"
                              checked={tier.enabled}
                              disabled={locked}
                              onChange={() => toggleTier(key)}
                              aria-label={`Enable ${TIER_DEFAULTS[key].label} tier`}
                              className="h-3.5 w-3.5 accent-[#F59E0B]"
                            />
                            <span className="sr-only">{key}</span>
                          </label>
                          <div className="min-w-0">
                            <input
                              type="text"
                              value={tier.label}
                              disabled={!tier.enabled}
                              maxLength={50}
                              aria-label={`${key} label`}
                              onChange={(event) =>
                                setTierField(key, "label", event.target.value)
                              }
                              className="w-full rounded-md border border-[#232A38] bg-[#161B26] px-2 py-1 text-[11px] text-[#F8FAFC] disabled:opacity-50 focus:outline-none focus:border-[#F59E0B]/60"
                            />
                            {errors[`tier-${key}`] && (
                              <p className="mt-1 text-[10px] text-rose-400">
                                {errors[`tier-${key}`]}
                              </p>
                            )}
                          </div>
                          <div className="relative">
                            <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 font-mono text-[11px] text-[#94A3B8]">
                              $
                            </span>
                            <input
                              type="number"
                              min="0"
                              step="0.5"
                              value={tier.price}
                              disabled={!tier.enabled}
                              aria-label={`${key} price`}
                              onChange={(event) =>
                                setTierField(key, "price", event.target.value)
                              }
                              className="w-full rounded-md border border-[#232A38] bg-[#161B26] py-1 pl-5 pr-2 font-mono text-[11px] text-[#F8FAFC] disabled:opacity-50 focus:outline-none focus:border-[#F59E0B]/60"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[#1E2638] px-5 py-3.5">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-lg border border-[#1E2638] bg-[#111622] px-3.5 py-2 text-xs font-medium text-[#94A3B8] transition hover:text-[#F8FAFC] disabled:opacity-40"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#F59E0B] px-4 py-2 text-xs font-semibold text-[#0B0E14] shadow-[0_0_20px_-5px_rgba(245,158,11,0.35)] transition hover:bg-[#D97706] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting
                ? isEditing
                  ? "Saving…"
                  : "Creating…"
                : isEditing
                  ? "Save Auditorium"
                  : "Create Auditorium"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
