import QRCode from "qrcode";

/**
 * In-browser mock of the endpoints documented in
 * docs/api/Cinema_Ticket_Booking_API_Documentation.md.
 *
 * Request/response shapes intentionally follow the Spring Boot DTOs
 * (numeric IDs, holdGroupId UUID, PENDING_PAYMENT -> KHQR -> verify, tickets),
 * while undocumented catalog/admin modules stay on the legacy mock fixtures.
 */

const STORAGE_KEY = "cinelux_documented_backend_v1";
const HOLD_TTL_SECONDS = 300;
const PAYMENT_TTL_SECONDS = 15 * 60;
const DEFAULT_CURRENCY = "USD";

const EMPTY_STATE = {
  seq: {
    hold: 40,
    booking: 10,
    bookingItem: 11,
    payment: 24,
    ticket: 0,
  },
  holds: [],
  holdAmounts: {},
  bookings: [],
  bookingItems: [],
  payments: [],
  tickets: [],
  idempotency: {},
};

function nowIso(offsetSeconds = 0) {
  return new Date(Date.now() + offsetSeconds * 1000).toISOString();
}

function round(value, decimals = 2) {
  const factor = 10 ** decimals;
  return Math.round(Number(value || 0) * factor) / factor;
}

function hashHex(value, length = 32) {
  let hash = 2166136261;
  const text = String(value || "");
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  let output = "";
  let seed = hash >>> 0;
  while (output.length < length) {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    output += seed.toString(16).padStart(8, "0");
  }
  return output.slice(0, length);
}

function makeUuid() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0"));
  return `${hex.slice(0, 4).join("")}-${hex.slice(4, 6).join("")}-${hex
    .slice(6, 8)
    .join("")}-${hex.slice(8, 10).join("")}-${hex.slice(10).join("")}`;
}

function makeTicketCode() {
  const bytes = new Uint8Array(32);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  const base64 = btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  return `TKT-${base64.slice(0, 43)}`;
}

function createError(status, message, errorLabel = "Request failed") {
  const error = new Error(message);
  error.name = "ApiError";
  error.status = status;
  error.isApiError = true;
  error.data = { status, error: errorLabel, message };
  return error;
}

function readState() {
  try {
    if (typeof localStorage !== "undefined") {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.bookings)) {
          return {
            ...structuredClone(EMPTY_STATE),
            ...parsed,
            seq: { ...EMPTY_STATE.seq, ...(parsed.seq || {}) },
          };
        }
      }
    }
  } catch {
    // Ignore storage access/corruption and start from a clean mock state.
  }
  return structuredClone(EMPTY_STATE);
}

let state = readState();

function persist() {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    }
  } catch {
    // Mock state still lives for the current tab if storage is unavailable.
  }
}

function nextSeq(name) {
  const current = Number(state.seq[name] || 0) + 1;
  state.seq[name] = current;
  return current;
}

function cleanHolds(holds) {
  return holds.map((hold) => ({
    id: hold.id,
    holdGroupId: hold.holdGroupId,
    userId: hold.userId,
    showtimeId: hold.showtimeId,
    seatId: hold.seatId,
    status: hold.status,
    expiresAt: hold.expiresAt,
    createdAt: hold.createdAt,
  }));
}

function cleanBooking(booking) {
  return {
    id: booking.id,
    bookingCode: booking.bookingCode,
    userId: booking.userId,
    showtimeId: booking.showtimeId,
    totalAmount: booking.totalAmount,
    currency: booking.currency,
    status: booking.status,
    paymentDeadline: booking.paymentDeadline,
    createdAt: booking.createdAt,
    updatedAt: booking.updatedAt,
  };
}

function cleanBookingItem(item) {
  return {
    id: item.id,
    bookingId: item.bookingId,
    showtimeId: item.showtimeId,
    seatId: item.seatId,
    price: item.price,
    createdAt: item.createdAt,
  };
}

function cleanTicket(ticket) {
  return {
    id: ticket.id,
    bookingItemId: ticket.bookingItemId,
    checkedIn: ticket.checkedIn,
    checkedInAt: ticket.checkedInAt,
  };
}

function expireStaleHolds() {
  const now = Date.now();
  let changed = false;
  for (const hold of state.holds) {
    if (hold.status === "ACTIVE" && new Date(hold.expiresAt).getTime() <= now) {
      hold.status = "EXPIRED";
      changed = true;
    }
  }
  if (changed) persist();
}

function assertActor(actor) {
  if (!actor || actor.userId === undefined || actor.userId === null) {
    throw createError(401, "Authentication is required.", "Unauthorized");
  }
}

function ownsBooking(booking, actor) {
  return Number(booking.userId) === Number(actor.userId);
}

function findOwnedBooking(actor, bookingId) {
  const booking = state.bookings.find(
    (item) => Number(item.id) === Number(bookingId),
  );
  if (!booking || !ownsBooking(booking, actor)) {
    throw createError(404, "Booking not found.", "Not Found");
  }
  return booking;
}

function paymentResponse(payment) {
  return {
    paymentId: payment.paymentId,
    bookingId: payment.bookingId,
    amount: payment.amount,
    currency: payment.currency,
    status: payment.status,
    qrString: payment.qrString,
    qrImageBase64: payment.qrImageBase64,
    md5: payment.md5,
    expiresAt: payment.expiresAt,
  };
}

async function makeQrDataUrl(text, size = 320) {
  try {
    return await QRCode.toDataURL(String(text), {
      errorCorrectionLevel: "M",
      margin: 1,
      width: size,
    });
  } catch {
    // qrcode needs a canvas in browser; this fallback only backs up non-browser
    // test environments where canvas is unavailable.
    return `data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZlGQAAAAASUVORK5CYII=`;
  }
}

function createTicketsForBooking(booking) {
  const existing = state.tickets.filter(
    (ticket) => ticket._bookingId === booking.id,
  );
  if (existing.length > 0) return existing;
  const items = state.bookingItems.filter(
    (item) => item.bookingId === booking.id,
  );
  const created = items.map((item) => ({
    id: nextSeq("ticket"),
    bookingItemId: item.id,
    checkedIn: false,
    checkedInAt: null,
    _bookingId: booking.id,
    _userId: booking.userId,
    _ticketCode: makeTicketCode(),
  }));
  state.tickets.push(...created);
  return created;
}

export const documentedMockBackend = {
  // -------------------------------------------------------------------------
  // Seat holds
  // -------------------------------------------------------------------------

  async createHoldGroup(actor, body = {}, meta = {}) {
    assertActor(actor);
    expireStaleHolds();
    const showtimeId = Number(body.showtimeId);
    const seatIds = Array.isArray(body.seatIds)
      ? body.seatIds.map((seatId) => Number(seatId)).filter(Number.isFinite)
      : [];
    if (!Number.isFinite(showtimeId) || seatIds.length === 0) {
      throw createError(
        400,
        "showtimeId and a non-empty seatIds list are required.",
        "Bad Request",
      );
    }

    const unavailable = new Set(this.getUnavailableSeatsSync(showtimeId));
    const conflicts = seatIds.filter((seatId) => unavailable.has(seatId));
    if (conflicts.length > 0) {
      throw createError(
        409,
        `Seats no longer available: ${conflicts.join(", ")}`,
        "Conflict",
      );
    }

    const holdGroupId = makeUuid();
    const createdAt = nowIso();
    const expiresAt = nowIso(meta.ttlSeconds || HOLD_TTL_SECONDS);
    const holds = seatIds.map((seatId, index) => ({
      id: nextSeq("hold"),
      holdGroupId,
      userId: Number(actor.userId),
      showtimeId,
      seatId,
      status: "ACTIVE",
      expiresAt,
      createdAt,
      _seatLabel: meta.seatLabels?.[index] || String(seatId),
    }));
    state.holds.push(...holds);
    state.holdAmounts[holdGroupId] = {
      totalAmount: round(meta.totalAmount),
      currency: meta.currency || DEFAULT_CURRENCY,
      seatPrices: seatIds.map((seatId, index) =>
        round(meta.seatPrices?.[seatId] ?? meta.seatPrices?.[index]),
      ),
    };
    persist();
    return cleanHolds(holds);
  },

  async getMyHolds(actor) {
    assertActor(actor);
    expireStaleHolds();
    const list = state.holds
      .filter((hold) => Number(hold.userId) === Number(actor.userId))
      .sort((left, right) => right.id - left.id);
    return cleanHolds(list);
  },

  async getHoldGroup(actor, holdGroupId) {
    assertActor(actor);
    expireStaleHolds();
    const list = state.holds.filter(
      (hold) =>
        hold.holdGroupId === holdGroupId &&
        Number(hold.userId) === Number(actor.userId),
    );
    if (list.length === 0) {
      throw createError(404, "Seat hold group not found.", "Not Found");
    }
    return cleanHolds(list);
  },

  async releaseHoldGroup(actor, holdGroupId) {
    assertActor(actor);
    expireStaleHolds();
    const list = state.holds.filter((hold) => hold.holdGroupId === holdGroupId);
    if (list.length === 0) {
      throw createError(404, "Seat hold group not found.", "Not Found");
    }
    if (list.some((hold) => Number(hold.userId) !== Number(actor.userId))) {
      throw createError(403, "You cannot release this seat-hold group.", "Forbidden");
    }
    for (const hold of list) {
      if (hold.status === "ACTIVE") hold.status = "RELEASED";
    }
    persist();
    return null;
  },

  getActiveHoldSeatIdsSync(showtimeId) {
    expireStaleHolds();
    const id = Number(showtimeId);
    return state.holds
      .filter((hold) => hold.showtimeId === id && hold.status === "ACTIVE")
      .map((hold) => hold.seatId);
  },

  getBookedSeatIdsSync(showtimeId) {
    const id = Number(showtimeId);
    return state.bookingItems
      .filter((item) => {
        if (item.showtimeId !== id) return false;
        const booking = state.bookings.find((entry) => entry.id === item.bookingId);
        if (!booking) return false;
        return ["PENDING_PAYMENT", "CONFIRMED"].includes(booking.status);
      })
      .map((item) => item.seatId);
  },

  getUnavailableSeatsSync(showtimeId) {
    return Array.from(
      new Set([
        ...this.getActiveHoldSeatIdsSync(showtimeId),
        ...this.getBookedSeatIdsSync(showtimeId),
      ]),
    );
  },

  async getUnavailableSeats(showtimeId) {
    return this.getUnavailableSeatsSync(showtimeId);
  },

  // -------------------------------------------------------------------------
  // Bookings & booking items
  // -------------------------------------------------------------------------

  async createBooking(actor, body = {}) {
    assertActor(actor);
    expireStaleHolds();
    const holdGroupId = String(body.holdGroupId || "").trim();
    if (!holdGroupId) {
      throw createError(400, "holdGroupId is required.", "Bad Request");
    }
    const holds = state.holds.filter((hold) => hold.holdGroupId === holdGroupId);
    if (holds.length === 0) {
      throw createError(404, "Seat hold group not found.", "Not Found");
    }
    if (holds.some((hold) => Number(hold.userId) !== Number(actor.userId))) {
      throw createError(403, "This seat-hold group belongs to another user.", "Forbidden");
    }
    if (holds.some((hold) => hold.status === "EXPIRED")) {
      throw createError(409, "Seat hold group has expired.", "Conflict");
    }
    if (holds.some((hold) => hold.status !== "ACTIVE")) {
      throw createError(409, "Seat hold group is no longer active.", "Conflict");
    }

    const id = nextSeq("booking");
    const createdAt = nowIso();
    const deadline = nowIso(PAYMENT_TTL_SECONDS);
    const amountMeta = state.holdAmounts[holdGroupId] || {};
    const totalAmount = round(amountMeta.totalAmount);
    const dateStamp = new Date()
      .toISOString()
      .slice(0, 10)
      .replace(/-/g, "");
    const booking = {
      id,
      bookingCode: `BK-${dateStamp}-${String(id).padStart(4, "0")}`,
      userId: Number(actor.userId),
      showtimeId: holds[0].showtimeId,
      totalAmount,
      currency: amountMeta.currency || DEFAULT_CURRENCY,
      status: "PENDING_PAYMENT",
      paymentDeadline: deadline,
      createdAt,
      updatedAt: createdAt,
    };
    state.bookings.push(booking);

    const items = holds.map((hold, index) => ({
      id: nextSeq("bookingItem"),
      bookingId: id,
      showtimeId: hold.showtimeId,
      seatId: hold.seatId,
      price: round(amountMeta.seatPrices?.[index] ?? totalAmount / holds.length),
      createdAt,
      _seatLabel: hold._seatLabel,
    }));
    state.bookingItems.push(...items);
    for (const hold of holds) hold.status = "BOOKED";

    persist();
    return cleanBooking(booking);
  },

  async listMyBookings(actor) {
    assertActor(actor);
    const list = state.bookings
      .filter((booking) => ownsBooking(booking, actor))
      .sort((left, right) => right.id - left.id);
    return list.map(cleanBooking);
  },

  async getMyBooking(actor, bookingId) {
    assertActor(actor);
    return cleanBooking(findOwnedBooking(actor, bookingId));
  },

  async listBookingItems(actor, bookingId) {
    assertActor(actor);
    const booking = findOwnedBooking(actor, bookingId);
    const items = state.bookingItems
      .filter((item) => item.bookingId === booking.id)
      .map(cleanBookingItem);
    return items;
  },

  /** Internal view helpers for admin mock ledger aggregation. */
  getBookingItemsInternal(bookingId) {
    return state.bookingItems.filter((item) => item.bookingId === bookingId);
  },

  listAllBookingsInternal() {
    return state.bookings
      .slice()
      .sort((left, right) => right.id - left.id)
      .map(cleanBooking);
  },

  getTicketsByBookingInternal(bookingId) {
    return state.tickets
      .filter((ticket) => ticket._bookingId === bookingId)
      .sort((left, right) => left.id - right.id)
      .map(cleanTicket);
  },

  // -------------------------------------------------------------------------
  // Payments (Bakong KHQR)
  // -------------------------------------------------------------------------

  async createPayment(actor, body = {}) {
    assertActor(actor);
    const bookingId = Number(body.bookingId);
    const booking = findOwnedBooking(actor, bookingId);
    const paymentMethod = String(body.paymentMethod || "").trim();
    const idempotencyKey = String(body.idempotencyKey || "").trim();

    if (!paymentMethod || paymentMethod.length > 30) {
      throw createError(400, "paymentMethod is required (max 30 chars).", "Bad Request");
    }
    if (!idempotencyKey || idempotencyKey.length > 100) {
      throw createError(400, "idempotencyKey is required (max 100 chars).", "Bad Request");
    }

    const scopeKey = `${actor.userId}:${idempotencyKey}`;
    const existingPaymentId = state.idempotency[scopeKey];
    if (existingPaymentId) {
      const existing = state.payments.find(
        (payment) => payment.paymentId === existingPaymentId,
      );
      if (existing) return paymentResponse(existing);
    }

    if (booking.status !== "PENDING_PAYMENT") {
      throw createError(
        409,
        "Booking is not awaiting payment.",
        "Conflict",
      );
    }
    if (new Date(booking.paymentDeadline).getTime() <= Date.now()) {
      booking.status = "EXPIRED";
      booking.updatedAt = nowIso();
      persist();
      throw createError(409, "Booking payment deadline has expired.", "Conflict");
    }

    const paymentId = nextSeq("payment");
    const createdAt = nowIso();
    const qrString = `00020101021229370016abaakhppxxx@abaa0000000000${String(
      paymentId,
    ).padStart(6, "0")}530384054${Number(booking.totalAmount || 0).toFixed(
      2,
    )}5802KH6304${hashHex(`${bookingId}:${paymentId}`, 4).toUpperCase()}`;
    const qrImageBase64 = await makeQrDataUrl(qrString, 340);
    const payment = {
      paymentId,
      bookingId,
      userId: Number(actor.userId),
      amount: round(booking.totalAmount),
      currency: booking.currency || DEFAULT_CURRENCY,
      status: "PENDING",
      qrString,
      qrImageBase64,
      md5: hashHex(qrString, 32),
      expiresAt: booking.paymentDeadline,
      paymentMethod,
      idempotencyKey,
      createdAt,
    };
    state.payments.push(payment);
    state.idempotency[scopeKey] = paymentId;
    persist();
    return paymentResponse(payment);
  },

  async getPayment(actor, paymentId) {
    assertActor(actor);
    const payment = state.payments.find(
      (entry) =>
        Number(entry.paymentId) === Number(paymentId) &&
        Number(entry.userId) === Number(actor.userId),
    );
    if (!payment) throw createError(404, "Payment not found.", "Not Found");
    return paymentResponse(payment);
  },

  async verifyPayment(actor, paymentId) {
    assertActor(actor);
    const payment = state.payments.find(
      (entry) =>
        Number(entry.paymentId) === Number(paymentId) &&
        Number(entry.userId) === Number(actor.userId),
    );
    if (!payment) throw createError(404, "Payment not found.", "Not Found");
    const booking = state.bookings.find((entry) => entry.id === payment.bookingId);
    if (!booking) throw createError(404, "Booking not found.", "Not Found");

    if (payment.status === "PENDING") {
      if (new Date(payment.expiresAt).getTime() <= Date.now()) {
        payment.status = "EXPIRED";
        if (booking.status === "PENDING_PAYMENT") {
          booking.status = "EXPIRED";
          booking.updatedAt = nowIso();
        }
      } else {
        // Mock Bakong confirmation: an explicit verify call settles the payment.
        payment.status = "SUCCESS";
        payment.transactionHash = `0x${hashHex(
          `${payment.paymentId}:${payment.bookingId}:${payment.idempotencyKey}`,
          64,
        )}`;
        payment.paymentMessage = "Payment verified and booking confirmed";
        booking.status = "CONFIRMED";
        booking.updatedAt = nowIso();
        createTicketsForBooking(booking);
      }
    }
    persist();

    const paid = payment.status === "SUCCESS" || payment.status === "SUCCESS_LATE";
    return {
      paymentId: payment.paymentId,
      bookingId: payment.bookingId,
      amount: payment.amount,
      currency: payment.currency,
      paymentStatus: payment.status,
      bookingStatus: booking.status,
      transactionHash: paid ? payment.transactionHash || null : null,
      message: paid
        ? payment.paymentMessage || "Payment verified and booking confirmed"
        : `Payment is ${payment.status.toLowerCase()}.`,
    };
  },

  async listPaymentsForBooking(actor, bookingId) {
    assertActor(actor);
    const booking = findOwnedBooking(actor, bookingId);
    return state.payments
      .filter((payment) => payment.bookingId === booking.id)
      .sort((left, right) => right.paymentId - left.paymentId)
      .map(paymentResponse);
  },

  // -------------------------------------------------------------------------
  // Tickets & check-in
  // -------------------------------------------------------------------------

  async listMyTickets(actor) {
    assertActor(actor);
    return state.tickets
      .filter((ticket) => Number(ticket._userId) === Number(actor.userId))
      .sort((left, right) => left.id - right.id)
      .map(cleanTicket);
  },

  async getTicket(actor, ticketId) {
    assertActor(actor);
    const ticket = state.tickets.find(
      (entry) =>
        Number(entry.id) === Number(ticketId) &&
        Number(entry._userId) === Number(actor.userId),
    );
    if (!ticket) throw createError(404, "Ticket not found.", "Not Found");
    return cleanTicket(ticket);
  },

  async listTicketsByBooking(actor, bookingId) {
    assertActor(actor);
    const booking = findOwnedBooking(actor, bookingId);
    const list = state.tickets
      .filter((ticket) => ticket._bookingId === booking.id)
      .sort((left, right) => left.id - right.id)
      .map(cleanTicket);
    return list;
  },

  /** Internal ONLY: exposes the mock QR credential for view rendering. */
  getTicketCodeInternal(ticketId) {
    const ticket = state.tickets.find(
      (entry) => Number(entry.id) === Number(ticketId),
    );
    return ticket?._ticketCode || null;
  },

  async getTicketQrDataUrl(actor, ticketId) {
    assertActor(actor);
    const ticket = state.tickets.find(
      (entry) =>
        Number(entry.id) === Number(ticketId) &&
        Number(entry._userId) === Number(actor.userId),
    );
    if (!ticket) throw createError(404, "Ticket not found.", "Not Found");
    if (ticket.checkedIn) {
      throw createError(409, "Ticket has already been used.", "Conflict");
    }
    return makeQrDataUrl(ticket._ticketCode, 360);
  },

  async checkInTicket(actor, body = {}) {
    assertActor(actor);
    const role = String(actor.role || "").toUpperCase();
    if (!["STAFF", "ADMIN"].includes(role)) {
      throw createError(403, "Only STAFF or ADMIN can check in tickets.", "Forbidden");
    }
    const ticketCode = String(body.ticketCode || "").trim();
    if (!ticketCode) {
      throw createError(400, "ticketCode is required.", "Bad Request");
    }
    const ticket = state.tickets.find(
      (entry) => entry._ticketCode === ticketCode,
    );
    if (!ticket) throw createError(404, "Ticket code not found.", "Not Found");
    const booking = state.bookings.find((entry) => entry.id === ticket._bookingId);
    if (!booking) throw createError(404, "Booking not found.", "Not Found");
    if (booking.status === "CANCELLED" || booking.status === "EXPIRED") {
      throw createError(409, "Booking is cancelled or expired.", "Conflict");
    }
    if (booking.status === "PENDING_PAYMENT") {
      throw createError(409, "Booking is not paid yet.", "Conflict");
    }
    if (ticket.checkedIn) {
      throw createError(409, "Ticket has already been checked in.", "Conflict");
    }
    ticket.checkedIn = true;
    ticket.checkedInAt = nowIso();
    persist();
    return {
      ticketId: ticket.id,
      bookingItemId: ticket.bookingItemId,
      checkedIn: true,
      checkedInAt: ticket.checkedInAt,
      checkedInBy: Number(actor.userId),
      message: "Ticket checked in successfully",
    };
  },

  /** Test/debug helper: clears persisted documented mock state. */
  reset() {
    state = structuredClone(EMPTY_STATE);
    persist();
  },
};
