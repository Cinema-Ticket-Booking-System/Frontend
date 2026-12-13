const ROW_LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export const ADA_ROW_INDEX = 0;

export function makeRows(count) {
  const total = Math.max(0, Math.min(ROW_LETTERS.length, Number(count) || 0));
  return ROW_LETTERS.slice(0, total).split("");
}

export function getBaseTier(tiers = {}) {
  if (tiers.STANDARD) return "STANDARD";
  const keys = Object.keys(tiers).filter((tier) => tier !== "ADA_ACCESSIBLE");
  return keys[0] || "STANDARD";
}

export function getPremiumTier(tiers = {}) {
  if (tiers.VIP_RECLINER) return "VIP_RECLINER";
  return null;
}

/**
 * Tier bands shared by the seat map, auditorium editor and max-gross maths:
 * front rows standard, middle rows sweet spot, trailing rows premium.
 */
export function resolveRowTier(rowIndex, rowCount, tiers = {}) {
  const keys = Object.keys(tiers);
  if (keys.length === 0) return "STANDARD";

  const baseTier = getBaseTier(tiers);
  const premiumTier = getPremiumTier(tiers);
  const hasSweetSpot = Boolean(tiers.SWEET_SPOT);

  if (!premiumTier) {
    return hasSweetSpot
      ? rowIndex >= Math.max(1, Math.round(rowCount * 0.6))
        ? "SWEET_SPOT"
        : baseTier
      : baseTier;
  }

  const premiumRows = Math.max(1, Math.round(rowCount * 0.25));
  if (rowIndex >= rowCount - premiumRows) return premiumTier;
  if (hasSweetSpot && rowIndex >= Math.max(1, Math.round(rowCount * 0.25))) {
    return "SWEET_SPOT";
  }
  return baseTier;
}

function noSeatOverrides(overrides = {}) {
  return overrides || {};
}

export function buildSeats({ matrix, tiers = {}, overrides = {} } = {}) {
  const rows = Array.isArray(matrix?.rows) ? matrix.rows : makeRows(8);
  const columns = Number(matrix?.columns) || 0;
  const seatOverrides = noSeatOverrides(overrides);
  const tierKeys = Object.keys(tiers);
  const fallbackTier = tierKeys[0] || "STANDARD";
  const seats = [];

  rows.forEach((row, rowIndex) => {
    for (let col = 1; col <= columns; col += 1) {
      const id = `${row}${col}`;
      const override = seatOverrides[id];
      const accessibleDefault =
        rowIndex === ADA_ROW_INDEX &&
        (col === 1 || col === columns) &&
        Boolean(tiers.ADA_ACCESSIBLE);
      const requestedTier =
        override?.tier ||
        (accessibleDefault
          ? "ADA_ACCESSIBLE"
          : resolveRowTier(rowIndex, rows.length, tiers));
      const tier = tiers[requestedTier] ? requestedTier : fallbackTier;

      seats.push({
        id,
        row,
        col,
        tier,
        price: Number(tiers[tier]?.price) || 0,
        status: override?.status || "AVAILABLE",
        accessible: tier === "ADA_ACCESSIBLE",
      });
    }
  });

  return seats;
}

export function hallCapacity(hall) {
  const rows = hall?.matrix?.rows?.length || 0;
  const columns = Number(hall?.matrix?.columns || 0);
  if (rows && columns) return rows * columns;
  return Number(hall?.totalSeats || 0);
}

export function computeHallTotals(hall) {
  const seats = buildSeats({
    matrix: hall?.matrix,
    tiers: hall?.pricingTiers || {},
    overrides: Object.fromEntries(
      (hall?.seats || []).filter((seat) => seat?.id).map((seat) => [
        seat.id,
        { tier: seat.tier, status: seat.status || "AVAILABLE" },
      ]),
    ),
  });

  let bookable = 0;
  let maxGross = 0;
  seats.forEach((seat) => {
    if (seat.status === "BLOCKED") return;
    bookable += 1;
    maxGross += Number(seat.price) || 0;
  });

  return {
    seats,
    total: seats.length,
    bookable,
    maxGross: Number(maxGross.toFixed(2)),
  };
}
