export function formatCurrency(value, currency = "USD", decimals = 2) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Number(value || 0));
}

export function getInitials(name) {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "GS";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function formatShortDate(dateStr) {
  if (!dateStr) return "Date TBC";
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

export function formatHoldCountdown(seconds) {
  const safe = Math.max(0, Number(seconds || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function normalizeBookingStatus(status) {
  return String(status || "")
    .trim()
    .toUpperCase();
}

/**
 * Seats admitted at the gate. Newer orders track per-seat admissions in
 * `gateValidation.checkedInSeats`; legacy orders only flipped the booking-level
 * `validated` flag, which is treated as every seat admitted.
 */
export function getCheckedInSeats(booking) {
  const seats = Array.isArray(booking?.seats) ? booking.seats : [];
  const gate = booking?.gateValidation || {};
  const recorded = Array.isArray(gate.checkedInSeats)
    ? gate.checkedInSeats
    : [];
  if (recorded.length > 0) {
    return recorded.filter((seat) => seats.includes(seat));
  }
  const status = normalizeBookingStatus(booking?.status);
  if (gate.validated || status === "CHECKED_IN") return [...seats];
  return [];
}

/**
 * Per-seat refunds. Older orders only flipped the booking level status to
 * REFUNDED, which is treated as every seat refunded.
 */
export function getRefundedSeats(booking) {
  const seats = Array.isArray(booking?.seats) ? booking.seats : [];
  const recorded = Array.isArray(booking?.refundedSeats)
    ? booking.refundedSeats
    : [];
  if (recorded.length > 0) {
    return recorded.filter((seat) => seats.includes(seat));
  }
  const status = normalizeBookingStatus(booking?.status);
  if (status === "REFUNDED" || status === "CANCELLED") return [...seats];
  return [];
}

export function getSeatRefund(booking, seatId) {
  return booking?.seatRefunds?.[seatId] || null;
}

export function getRefundSummary(booking) {
  const seats = getRefundedSeats(booking);
  const refunds = booking?.seatRefunds || {};
  let amount = 0;
  let timestamp = "";
  let reason = booking?.refundReason || "";
  for (const seat of seats) {
    const entry = refunds[seat];
    if (!entry) continue;
    amount += Number(entry.amount || 0);
    if (entry.timestamp) timestamp = entry.timestamp;
    if (entry.reason) reason = entry.reason;
  }
  if (!timestamp) timestamp = booking?.gateValidation?.timestamp || "";
  return { seats, count: seats.length, amount, timestamp, reason };
}

export function getAdmissionSummary(booking) {
  const seats = Array.isArray(booking?.seats) ? booking.seats : [];
  const refundedSeats = getRefundedSeats(booking);
  const activeSeats = seats.filter((seat) => !refundedSeats.includes(seat));
  const admittedSeats = getCheckedInSeats(booking).filter((seat) =>
    activeSeats.includes(seat),
  );
  const pendingSeats = activeSeats.filter(
    (seat) => !admittedSeats.includes(seat),
  );
  return {
    seats,
    activeSeats,
    refundedSeats,
    admittedSeats,
    pendingSeats,
    admittedCount: admittedSeats.length,
    totalSeats: activeSeats.length,
    purchasedCount: seats.length,
    refundedCount: refundedSeats.length,
    fullyRefunded: seats.length > 0 && activeSeats.length === 0,
    partiallyRefunded: refundedSeats.length > 0 && activeSeats.length > 0,
    allAdmitted: activeSeats.length > 0 && pendingSeats.length === 0,
    partiallyAdmitted: admittedSeats.length > 0 && pendingSeats.length > 0,
  };
}

export function getSeatValidation(booking, seatId) {
  return booking?.gateValidation?.seatValidations?.[seatId] || null;
}

export function getInspectorBadgeProps(booking) {
  const status = normalizeBookingStatus(booking?.status);
  const admission = getAdmissionSummary(booking);
  if (
    status === "REFUNDED" ||
    status === "CANCELLED" ||
    admission.fullyRefunded
  ) {
    return { status: "revoked", label: "REVOKED" };
  }
  if (status === "HELD") {
    return { status: "pending_auth", label: "HOLD LOCKED" };
  }
  if (status === "PENDING_PAYMENT") {
    return { status: "pending_auth", label: "PAYMENT PENDING" };
  }
  if (status === "EXPIRED") {
    return { status: "revoked", label: "EXPIRED" };
  }
  if (admission.partiallyRefunded) {
    return {
      status: "revoked",
      label: `${admission.refundedCount}/${admission.purchasedCount} REFUNDED`,
    };
  }
  if (admission.partiallyAdmitted) {
    return {
      status: "verified_pass",
      label: `${admission.admittedCount}/${admission.totalSeats} ADMITTED`,
    };
  }
  if (admission.allAdmitted) {
    return { status: "verified_pass", label: "VERIFIED PASS" };
  }
  return { status: "confirmed", label: "VALID PASS" };
}

export function buildQrPayload(booking) {
  if (!booking) return "";
  return JSON.stringify({
    orderId: booking.orderId,
    ticketCode: booking.ticketCode,
    showtimeId: booking.showtimeId || "",
    hall: booking.hall,
    showtime: booking.showtime,
    seats: booking.seats || [],
    status: booking.status,
  });
}

export function buildAuditTrail(booking) {
  if (!booking) return [];
  const status = normalizeBookingStatus(booking.status);
  const admission = getAdmissionSummary(booking);
  const refund = getRefundSummary(booking);
  const events = [];

  if (admission.fullyRefunded || status === "REFUNDED") {
    events.push({
      id: "refund",
      title: refund.reason
        ? `Refunded (${refund.reason})`
        : "Order refunded & seats released",
      time: refund.timestamp || "—",
      tone: "rose",
    });
  } else if (admission.partiallyRefunded) {
    events.push({
      id: "refund",
      title: `${refund.seats.join(", ")} refunded (${refund.count}/${admission.purchasedCount})`,
      time: refund.timestamp || "—",
      tone: "rose",
    });
  }

  if (!admission.fullyRefunded && admission.allAdmitted) {
    events.push({
      id: "gate",
      title: `${booking.gateValidation?.turnstile || "Turnstile A"} unlatched • all seats`,
      time: booking.gateValidation?.timestamp || "—",
      tone: "emerald",
    });
  } else if (!admission.fullyRefunded && admission.partiallyAdmitted) {
    events.push({
      id: "gate",
      title: `${admission.admittedSeats.join(", ")} admitted (${admission.admittedCount}/${admission.totalSeats})`,
      time: booking.gateValidation?.timestamp || "—",
      tone: "emerald",
    });
  }

  if (status !== "HELD") {
    events.push({
      id: "wallet",
      title: "Digital QR pass issued",
      time: booking.payment?.transactionId || "POS Ledger",
      tone: "amber",
    });
  }

  events.push({
    id: "hold",
    title: `Seats locked (${(booking.seats || []).join(", ")})`,
    time: booking.holdCode || "Hold pending",
    tone: "slate",
  });

  return events;
}

export function resolveSeatRowSummary(seats = []) {
  if (!Array.isArray(seats) || seats.length === 0) return "No seats";
  const rows = Array.from(
    new Set(seats.map((s) => String(s).replace(/\d+/g, "")).filter(Boolean)),
  );
  const rowLabel = rows.length === 1 ? `Row ${rows[0]}` : `Rows ${rows.join("/")}`;
  return `${rowLabel} • ${seats.join(", ")}`;
}

export function exportBookingsToCsv(bookings = []) {
  const headers = [
    "Order ID",
    "Ticket Code",
    "Status",
    "Date",
    "Showtime",
    "Customer Name",
    "Customer Email",
    "Movie Title",
    "Format",
    "Hall",
    "Seats",
    "Total USD",
    "Payment Method",
    "Source",
    "Gate Validated",
  ];

  const escapeCsv = (val) => {
    const str = String(val ?? "");
    if (str.includes(",") || str.includes('"') || str.includes("\n")) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = bookings.map((b) => [
    b.orderId,
    b.ticketCode,
    b.status,
    b.date || "",
    b.showtime,
    b.customer?.name || "",
    b.customer?.email || "",
    b.movieTitle,
    b.format,
    b.hall,
    (b.seats || []).join(" "),
    Number(b.pricingBreakdown?.total || 0).toFixed(2),
    b.payment?.method || "",
    b.source || "",
    b.gateValidation?.validated ? `Yes (${b.gateValidation.turnstile})` : "No",
  ]);

  const csvContent = [headers, ...rows]
    .map((row) => row.map(escapeCsv).join(","))
    .join("\n");

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", "cinelux-bookings-ledger.csv");
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function drawRoundedRectPath(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function loadImageSafe(src) {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function svgElementToImage(svgEl) {
  if (!svgEl) return null;
  const serialized = new XMLSerializer().serializeToString(svgEl);
  const blob = new Blob([serialized], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  try {
    return await loadImageSafe(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function wrapCanvasLines(ctx, text, maxWidth, maxLines = 2) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  const lines = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  return lines.length ? lines : [String(text || "CineLux Screening")];
}

/**
 * Renders the selected CineLux boarding pass onto a 2x Retina canvas and downloads a PNG card.
 */
export async function downloadTicketCardPng(booking, movieMeta, qrSvgElement) {
  if (!booking) return false;

  const width = 440;
  const height = 676;
  const dpr = 2;
  const canvas = document.createElement("canvas");
  canvas.width = width * dpr;
  canvas.height = height * dpr;

  const ctx = canvas.getContext("2d");
  if (!ctx) return false;
  ctx.scale(dpr, dpr);

  const [posterImg, qrImg] = await Promise.all([
    loadImageSafe(movieMeta?.posterUrl),
    svgElementToImage(qrSvgElement),
  ]);

  const status = normalizeBookingStatus(booking.status);
  const isRefunded = status === "REFUNDED";
  const isHeld = status === "HELD";
  const admission = getAdmissionSummary(booking);
  const isCheckedIn = admission.allAdmitted;
  const isPartiallyCheckedIn = admission.partiallyAdmitted;
  const isPartiallyRefunded = admission.partiallyRefunded;

  // Outer backdrop
  ctx.fillStyle = "#0B0E14";
  ctx.fillRect(0, 0, width, height);

  // Main ticket card
  const cardX = 20;
  const cardY = 20;
  const cardW = width - 40;
  const cardH = height - 40;

  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 18);
  ctx.fillStyle = "#141A26";
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "#252E42";
  ctx.stroke();

  // Top Header Strip
  ctx.save();
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 18);
  ctx.clip();

  ctx.fillStyle = "#0F141F";
  ctx.fillRect(cardX, cardY, cardW, 42);
  ctx.strokeStyle = "#1E2638";
  ctx.beginPath();
  ctx.moveTo(cardX, cardY + 42);
  ctx.lineTo(cardX + cardW, cardY + 42);
  ctx.stroke();

  // Lower QR Stub background
  const tearY = 352;
  ctx.fillStyle = "#0D111A";
  ctx.fillRect(cardX, tearY, cardW, cardY + cardH - tearY);
  ctx.restore();

  // Header Labels
  ctx.fillStyle = "#FFC174";
  ctx.font = "700 10px 'JetBrains Mono', monospace";
  ctx.fillText("CINELUX PREMIERE PASS", cardX + 18, cardY + 25);

  ctx.fillStyle = "#94A3B8";
  ctx.font = "600 11px 'JetBrains Mono', monospace";
  ctx.textAlign = "right";
  ctx.fillText(booking.orderId || "", cardX + cardW - 18, cardY + 25);
  ctx.textAlign = "left";

  // Poster + Movie Metadata
  const posterX = cardX + 18;
  const posterY = cardY + 58;
  const posterW = 54;
  const posterH = 78;

  ctx.save();
  drawRoundedRectPath(ctx, posterX, posterY, posterW, posterH, 10);
  ctx.clip();
  if (posterImg) {
    ctx.drawImage(posterImg, posterX, posterY, posterW, posterH);
  } else {
    ctx.fillStyle = "#181F30";
    ctx.fillRect(posterX, posterY, posterW, posterH);
    ctx.fillStyle = "#FFC174";
    ctx.font = "700 14px 'JetBrains Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillText(getInitials(booking.movieTitle), posterX + posterW / 2, posterY + 44);
    ctx.textAlign = "left";
  }
  ctx.restore();
  drawRoundedRectPath(ctx, posterX, posterY, posterW, posterH, 10);
  ctx.strokeStyle = "#252E42";
  ctx.lineWidth = 1;
  ctx.stroke();

  const textX = posterX + posterW + 14;
  const maxTitleW = cardX + cardW - 18 - textX;
  ctx.fillStyle = "#F8FAFC";
  ctx.font = "700 16px 'Inter', sans-serif";
  const titleLines = wrapCanvasLines(ctx, booking.movieTitle, maxTitleW, 2);
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, textX, posterY + 18 + idx * 20);
  });

  const metaY = posterY + 18 + titleLines.length * 20 + 2;
  ctx.fillStyle = "#94A3B8";
  ctx.font = "400 12px 'Inter', sans-serif";
  const metaText = movieMeta
    ? `${movieMeta.rating || "PG-13"} • ${movieMeta.durationMinutes || 150}m`
    : "Digital Feature • Atmos 7.1";
  ctx.fillText(metaText, textX, metaY);

  // Format Badge
  const formatLabel = booking.format || "IMAX";
  ctx.font = "600 10px 'JetBrains Mono', monospace";
  const badgeW = Math.min(maxTitleW, ctx.measureText(formatLabel).width + 18);
  drawRoundedRectPath(ctx, textX, metaY + 10, badgeW, 20, 999);
  ctx.fillStyle = "rgba(56, 189, 248, 0.14)";
  ctx.fill();
  ctx.strokeStyle = "rgba(56, 189, 248, 0.35)";
  ctx.stroke();
  ctx.fillStyle = "#7DD3FC";
  ctx.fillText(formatLabel, textX + 9, metaY + 23);

  // Date / Time / Hall Grid
  const gridX = cardX + 18;
  const gridY = cardY + 154;
  const gridW = cardW - 36;
  const gridH = 54;
  drawRoundedRectPath(ctx, gridX, gridY, gridW, gridH, 12);
  ctx.fillStyle = "#0B0E14";
  ctx.fill();
  ctx.strokeStyle = "#1E2638";
  ctx.stroke();

  const colW = gridW / 3;
  const cells = [
    { label: "DATE", val: formatShortDate(booking.date), color: "#F8FAFC" },
    { label: "TIME", val: booking.showtime || "", color: "#F8FAFC" },
    { label: "HALL", val: booking.hall || "", color: "#FFC174" },
  ];
  cells.forEach((cell, idx) => {
    const cx = gridX + idx * colW;
    if (idx > 0) {
      ctx.beginPath();
      ctx.moveTo(cx, gridY + 8);
      ctx.lineTo(cx, gridY + gridH - 8);
      ctx.strokeStyle = "#1E2638";
      ctx.stroke();
    }
    ctx.fillStyle = "#64748B";
    ctx.font = "600 9px 'JetBrains Mono', monospace";
    ctx.fillText(cell.label, cx + 12, gridY + 20);
    ctx.fillStyle = cell.color;
    ctx.font = "700 12px 'JetBrains Mono', monospace";
    ctx.fillText(cell.val, cx + 12, gridY + 39);
  });

  // Allocated Seats Box
  const seatsY = gridY + gridH + 12;
  const seatsH = 54;
  drawRoundedRectPath(ctx, gridX, seatsY, gridW, seatsH, 12);
  ctx.fillStyle = "#101520";
  ctx.fill();
  ctx.strokeStyle = "#1E2638";
  ctx.stroke();

  const seatList = booking.seats || [];
  ctx.fillStyle = "#64748B";
  ctx.font = "600 9px 'JetBrains Mono', monospace";
  ctx.fillText(`ALLOCATED SEATS (${seatList.length})`, gridX + 12, seatsY + 20);
  ctx.fillStyle = "#F8FAFC";
  ctx.font = "500 12px 'JetBrains Mono', monospace";
  ctx.fillText(resolveSeatRowSummary(seatList), gridX + 12, seatsY + 39);

  // Seamless Perforated Tear Line & Notches
  ctx.save();
  ctx.setLineDash([5, 5]);
  ctx.strokeStyle = "#252E42";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cardX + 16, tearY);
  ctx.lineTo(cardX + cardW - 16, tearY);
  ctx.stroke();
  ctx.restore();

  [cardX, cardX + cardW].forEach((nx) => {
    ctx.beginPath();
    ctx.arc(nx, tearY, 10, 0, Math.PI * 2);
    ctx.fillStyle = "#0B0E14";
    ctx.fill();
    ctx.strokeStyle = "#252E42";
    ctx.lineWidth = 1.2;
    ctx.stroke();
  });

  // QR Code Pad
  const qrSize = 136;
  const padSize = qrSize + 20;
  const padX = width / 2 - padSize / 2;
  const padY = tearY + 24;

  drawRoundedRectPath(ctx, padX - 8, padY - 8, padSize + 16, padSize + 16, 16);
  ctx.fillStyle = "#141A26";
  ctx.fill();
  ctx.strokeStyle = "#232A38";
  ctx.lineWidth = 1;
  ctx.stroke();

  drawRoundedRectPath(ctx, padX, padY, padSize, padSize, 12);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();

  if (qrImg) {
    ctx.save();
    if (isRefunded) ctx.globalAlpha = 0.35;
    ctx.drawImage(qrImg, padX + 10, padY + 10, qrSize, qrSize);
    ctx.restore();
  }

  if (isRefunded) {
    ctx.save();
    ctx.translate(width / 2, padY + padSize / 2);
    ctx.rotate(-0.2);
    drawRoundedRectPath(ctx, -44, -14, 88, 28, 6);
    ctx.fillStyle = "rgba(11, 14, 20, 0.92)";
    ctx.fill();
    ctx.strokeStyle = "#F43F5E";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#FB7185";
    ctx.font = "800 12px 'JetBrains Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillText("REVOKED", 0, 4);
    ctx.restore();
  }

  // Ticket Code & Status
  ctx.textAlign = "center";
  ctx.fillStyle = "#F8FAFC";
  ctx.font = "700 13px 'JetBrains Mono', monospace";
  ctx.fillText(booking.ticketCode || "", width / 2, padY + padSize + 30);

  let statusText = "Ready for turnstile scan";
  let statusColor = "#94A3B8";
  if (isRefunded || admission.fullyRefunded) {
    statusText = `Revoked at ${booking.gateValidation?.timestamp || "Box Office"}`;
    statusColor = "#FB7185";
  } else if (isHeld) {
    statusText = `Hold Locked • ${booking.holdCode || ""}`;
    statusColor = "#FFC174";
  } else if (isCheckedIn) {
    statusText = `Gate Validated • ${booking.gateValidation?.turnstile || "Turnstile A"}`;
    statusColor = "#34D399";
  } else if (isPartiallyCheckedIn) {
    statusText = `Partially Admitted • ${admission.admittedCount}/${admission.totalSeats} seats`;
    statusColor = "#34D399";
  } else if (isPartiallyRefunded) {
    statusText = `Partially Refunded • ${admission.refundedCount}/${admission.purchasedCount} seats`;
    statusColor = "#FB7185";
  }
  ctx.fillStyle = statusColor;
  ctx.font = "500 11px 'JetBrains Mono', monospace";
  ctx.fillText(statusText, width / 2, padY + padSize + 52);
  ctx.textAlign = "left";

  // Bottom Holder & Total Strip
  const footerH = 54;
  const footerY = cardY + cardH - footerH;
  ctx.fillStyle = "#0B0E14";
  ctx.fillRect(cardX + 1, footerY, cardW - 2, footerH - 1);
  ctx.strokeStyle = "#1E2638";
  ctx.beginPath();
  ctx.moveTo(cardX, footerY);
  ctx.lineTo(cardX + cardW, footerY);
  ctx.stroke();

  ctx.fillStyle = "#64748B";
  ctx.font = "600 9px 'JetBrains Mono', monospace";
  ctx.fillText("TICKET HOLDER", cardX + 18, footerY + 20);
  ctx.fillStyle = "#F8FAFC";
  ctx.font = "600 12px 'Inter', sans-serif";
  ctx.fillText(booking.customer?.name || "Guest Checkout", cardX + 18, footerY + 38);

  ctx.textAlign = "right";
  ctx.fillStyle = "#64748B";
  ctx.font = "600 9px 'JetBrains Mono', monospace";
  ctx.fillText("TOTAL PAID", cardX + cardW - 18, footerY + 20);
  ctx.fillStyle = "#FFC174";
  ctx.font = "700 13px 'JetBrains Mono', monospace";
  ctx.fillText(
    `${formatCurrency(booking.pricingBreakdown?.total)} USD`,
    cardX + cardW - 18,
    footerY + 38,
  );
  ctx.textAlign = "left";

  const blob = await new Promise((resolve) =>
    canvas.toBlob((b) => resolve(b), "image/png"),
  );
  if (!blob) return false;

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute(
    "download",
    `${booking.ticketCode || booking.orderId || "cinelux-ticket"}.png`,
  );
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return true;
}
