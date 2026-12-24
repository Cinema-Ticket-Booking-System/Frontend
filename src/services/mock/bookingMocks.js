import { documentedMockBackend } from "../documentedMockBackend";
import {
  fetchAllDocumentedMockBookingsView,
  fetchMockMyBookingsView,
} from "./documentedBookings";
import {
  applyBookingToInventory,
  currentViewer,
  ensureInventory,
  findHall,
  findSession,
  getMockActor,
  hydrateBooking,
  mockShowtimeNumberToId,
  persistUserOrders,
  rememberOrderUpdate,
  resolveAdmittedSeats,
  resolveRefundedSeats,
  runtimeBookings,
  sessionOrders,
} from "./runtime";
import { delay } from "./utils";

async function getMockMyBookings() {
  const viewer = currentViewer();
  const documented = await fetchMockMyBookingsView();
  const legacy = runtimeBookings
    .map(hydrateBooking)
    .filter((booking) => {
      const viewerId = String(viewer?.id || "");
      const viewerEmail = String(viewer?.email || "").toLowerCase();
      if (viewerId && String(booking.accountId || "") === viewerId) return true;
      const ownerEmail = String(
        booking.accountEmail || booking.customer?.email || "",
      ).toLowerCase();
      return Boolean(viewerEmail) && ownerEmail === viewerEmail;
    });
  return delay([...documented, ...legacy]);
}

function getMockBookings(params = {}) {
  let list = [
    ...fetchAllDocumentedMockBookingsView(),
    ...runtimeBookings.map(hydrateBooking),
  ];
  const accountId = params.accountId
    ? String(params.accountId).trim()
    : "";
  const accountEmail = params.accountEmail
    ? String(params.accountEmail).trim().toLowerCase()
    : "";
  if (accountId || accountEmail) {
    list = list.filter((booking) => {
      if (accountId && String(booking.accountId || "") === accountId) {
        return true;
      }
      const ownerEmail = String(
        booking.accountEmail || booking.customer?.email || "",
      )
        .trim()
        .toLowerCase();
      return Boolean(accountEmail) && ownerEmail === accountEmail;
    });
  }
  if (params.status && params.status !== "ALL") {
    const targetStatus = String(params.status).toUpperCase();
    list = list.filter(
      (booking) => String(booking.status || "").toUpperCase() === targetStatus,
    );
  }
  if (params.date && params.date !== "ALL") {
    list = list.filter((booking) => booking.date === params.date);
  }
  if (params.search) {
    const query = String(params.search).trim().toLowerCase();
    list = list.filter((booking) => {
      const seatMatch = (booking.seats || []).some((seat) =>
        String(seat).toLowerCase().includes(query),
      );
      return (
        String(booking.orderId || "").toLowerCase().includes(query) ||
        String(booking.ticketCode || "").toLowerCase().includes(query) ||
        String(booking.customer?.name || "")
          .toLowerCase()
          .includes(query) ||
        String(booking.customer?.email || "")
          .toLowerCase()
          .includes(query) ||
        String(booking.movieTitle || "").toLowerCase().includes(query) ||
        seatMatch
      );
    });
  }
  return delay(list);
}

async function createMockBookingForHold(holdGroupId) {
  const actor = getMockActor();
  const holds = await documentedMockBackend.getHoldGroup(actor, holdGroupId);
  const booking = await documentedMockBackend.createBooking(actor, {
    holdGroupId,
  });
  for (const hold of holds) {
    if (hold.showtimeId === undefined) continue;
    const session = findSession(mockShowtimeNumberToId(hold.showtimeId));
    if (session) ensureInventory(session);
  }
  return delay(booking);
}

function createMockPosBooking(payload = {}) {
  const session = findSession(payload.showtimeId);
  if (!session) {
    return Promise.reject(new Error("Showtime not found."));
  }
  const inventory = ensureInventory(session);
  const requestedSeats = Array.isArray(payload.seats) ? payload.seats : [];
  if (requestedSeats.length === 0) {
    return Promise.reject(new Error("Select at least one seat."));
  }

  const soldConflicts = requestedSeats.filter((id) =>
    inventory.soldSeats.includes(id),
  );
  const blockedConflicts = requestedSeats.filter((id) =>
    inventory.blockedSeats.includes(id),
  );
  const checkHeld = payload.rejectHeldSeats || !payload.holdCode;
  const heldConflicts = checkHeld
    ? requestedSeats.filter((id) => inventory.heldSeats.includes(id))
    : [];

  if (
    soldConflicts.length > 0 ||
    blockedConflicts.length > 0 ||
    heldConflicts.length > 0
  ) {
    const parts = [];
    if (soldConflicts.length > 0) {
      parts.push(`Sold: ${soldConflicts.join(", ")}`);
    }
    if (heldConflicts.length > 0) {
      parts.push(`Held: ${heldConflicts.join(", ")}`);
    }
    if (blockedConflicts.length > 0) {
      parts.push(`Blocked: ${blockedConflicts.join(", ")}`);
    }
    return Promise.reject(
      new Error(`Order unavailable — ${parts.join(" • ")}`),
    );
  }

  const randNum = Math.floor(88500 + Math.random() * 900);
  const hall = findHall(session.hallId);
  const hallTag = String(hall?.tag || "").toUpperCase();
  const suffix = hallTag.includes("IMAX")
    ? "IMX"
    : hallTag.includes("VIP")
      ? "VIP"
      : "STD";
  const newOrder = {
    orderId: `BK-${randNum}`,
    holdCode: payload.holdCode || `#HLD-${randNum}`,
    ticketCode: `TCK-${randNum}-${suffix}`,
    showtimeId: session.id,
    seats: requestedSeats,
    source: payload.source || "POS-WEB-01",
    status: "CONFIRMED",
    accountId: payload.accountId || null,
    accountEmail: payload.accountEmail || null,
    customer: payload.customer || {
      name: "Guest Checkout",
      email: "guest@cinelux.com",
      phone: "",
    },
    payment: payload.payment || {
      method: "Simulated Card",
      transactionId: `TXN-${randNum}`,
      gateway: "Stripe",
    },
    gateValidation: {
      validated: false,
      timestamp: "",
      turnstile: "Pending",
      checkedInSeats: [],
      seatValidations: {},
    },
    refundedSeats: [],
    seatRefunds: {},
  };

  applyBookingToInventory(newOrder);
  runtimeBookings.unshift(newOrder);
  if (newOrder.accountId) sessionOrders.push(newOrder);
  persistUserOrders();

  return delay(hydrateBooking(newOrder));
}

function checkInMockBooking(
  orderId,
  turnstile = "Turnstile A",
  seatId = null,
) {
  const index = runtimeBookings.findIndex(
    (booking) => booking.orderId === orderId,
  );
  if (index === -1) {
    return Promise.reject(new Error(`Booking ${orderId} not found.`));
  }

  const current = runtimeBookings[index];
  const status = String(current.status || "").toUpperCase();
  if (status === "REFUNDED" || status === "CANCELLED") {
    return Promise.reject(
      new Error(`Booking ${orderId} is revoked and cannot be admitted.`),
    );
  }
  if (status === "HELD") {
    return Promise.reject(
      new Error(`Booking ${orderId} is still on hold — payment not captured.`),
    );
  }

  const seats = Array.isArray(current.seats) ? current.seats : [];
  const gate = current.gateValidation || {};
  const admittedSeats = resolveAdmittedSeats(current);
  const refundedSeats = resolveRefundedSeats(current);
  const activeSeats = seats.filter((seat) => !refundedSeats.includes(seat));
  const priorSeatValidations =
    gate.seatValidations && typeof gate.seatValidations === "object"
      ? { ...gate.seatValidations }
      : {};
  const targetSeat = seatId ? String(seatId).trim().toUpperCase() : "";

  if (targetSeat && !seats.includes(targetSeat)) {
    return Promise.reject(
      new Error(`Seat ${targetSeat} is not part of booking ${orderId}.`),
    );
  }
  if (targetSeat && refundedSeats.includes(targetSeat)) {
    return Promise.reject(
      new Error(`Seat ${targetSeat} was refunded — pass revoked.`),
    );
  }
  if (targetSeat && admittedSeats.includes(targetSeat)) {
    const seatStamp = priorSeatValidations[targetSeat];
    return Promise.reject(
      new Error(
        `Seat ${targetSeat} already checked in at ${
          seatStamp?.timestamp || gate.timestamp || "earlier"
        } • ${seatStamp?.turnstile || gate.turnstile || turnstile}.`,
      ),
    );
  }
  if (activeSeats.length === 0) {
    return Promise.reject(
      new Error(`Booking ${orderId} has no valid seats left to admit.`),
    );
  }
  if (
    !targetSeat &&
    activeSeats.every((seat) => admittedSeats.includes(seat))
  ) {
    return Promise.reject(
      new Error(`Booking ${orderId} is already fully checked in.`),
    );
  }

  const seatsToAdmit = targetSeat
    ? [targetSeat]
    : activeSeats.filter((seat) => !admittedSeats.includes(seat));
  if (seatsToAdmit.length === 0) {
    return Promise.reject(
      new Error(`No pending seats remain for booking ${orderId}.`),
    );
  }

  const timestamp = new Date().toTimeString().slice(0, 8);
  const nextAdmitted = [...new Set([...admittedSeats, ...seatsToAdmit])];
  const seatValidations = { ...priorSeatValidations };
  for (const seat of seatsToAdmit) {
    seatValidations[seat] = { timestamp, turnstile };
  }
  const allAdmitted =
    activeSeats.length > 0 &&
    activeSeats.every((seat) => nextAdmitted.includes(seat));

  const updated = {
    ...current,
    status: allAdmitted ? "CHECKED_IN" : "CONFIRMED",
    gateValidation: {
      ...gate,
      validated: allAdmitted,
      timestamp,
      turnstile,
      checkedInSeats: nextAdmitted,
      seatValidations,
    },
  };
  runtimeBookings[index] = updated;
  applyBookingToInventory(updated);
  rememberOrderUpdate(updated);
  return delay(hydrateBooking(updated));
}

function refundMockBooking(
  orderId,
  reason = "Box office refund",
  seatIds = null,
) {
  const index = runtimeBookings.findIndex(
    (booking) => booking.orderId === orderId,
  );
  if (index === -1) {
    return Promise.reject(new Error(`Booking ${orderId} not found.`));
  }

  const current = runtimeBookings[index];
  const status = String(current.status || "").toUpperCase();
  const seats = Array.isArray(current.seats) ? current.seats : [];
  if (seats.length === 0) {
    return Promise.reject(new Error(`Booking ${orderId} has no seats.`));
  }

  const refundedSeats = resolveRefundedSeats(current);
  const admittedSeats = resolveAdmittedSeats(current);
  const pendingSeats = seats.filter((seat) => !refundedSeats.includes(seat));
  if (pendingSeats.length === 0) {
    return Promise.reject(
      new Error(`Booking ${orderId} is already fully refunded.`),
    );
  }

  const requested = (
    Array.isArray(seatIds) && seatIds.length > 0 ? seatIds : pendingSeats
  ).map((seat) => String(seat).trim().toUpperCase());

  const unknown = requested.filter((seat) => !seats.includes(seat));
  if (unknown.length > 0) {
    return Promise.reject(
      new Error(`Seat ${unknown.join(", ")} is not part of ${orderId}.`),
    );
  }
  const already = requested.filter((seat) => refundedSeats.includes(seat));
  if (already.length > 0) {
    return Promise.reject(
      new Error(`Seat ${already.join(", ")} is already refunded.`),
    );
  }
  const admitted = requested.filter((seat) => admittedSeats.includes(seat));
  if (admitted.length > 0) {
    return Promise.reject(
      new Error(
        `Seat ${admitted.join(", ")} already entered the auditorium and cannot be refunded.`,
      ),
    );
  }
  if (status === "HELD" && requested.length !== pendingSeats.length) {
    return Promise.reject(
      new Error("Held seats can only be released as a whole order."),
    );
  }

  const seatPrices = new Map(
    hydrateBooking(current).seatDetails.map((seat) => [seat.id, seat.price]),
  );
  const timestamp = new Date().toTimeString().slice(0, 8);
  const nextRefunded = [...new Set([...refundedSeats, ...requested])];
  const allRefunded = seats.every((seat) => nextRefunded.includes(seat));
  const priorSeatRefunds =
    current.seatRefunds && typeof current.seatRefunds === "object"
      ? { ...current.seatRefunds }
      : {};
  const seatRefunds = { ...priorSeatRefunds };
  for (const seat of requested) {
    seatRefunds[seat] = {
      timestamp,
      reason,
      amount: seatPrices.get(seat) ?? 0,
    };
  }

  const updated = {
    ...current,
    status: allRefunded ? "REFUNDED" : current.status,
    refundReason: reason,
    refundedSeats: nextRefunded,
    seatRefunds,
    gateValidation: allRefunded
      ? {
          ...(current.gateValidation || {}),
          validated: false,
          timestamp,
          turnstile: "Revoked",
          checkedInSeats: [],
          seatValidations: {},
        }
      : current.gateValidation,
  };

  runtimeBookings[index] = updated;
  applyBookingToInventory(updated);
  rememberOrderUpdate(updated);
  return delay(hydrateBooking(updated));
}

function releaseMockBookingHold(orderId) {
  const index = runtimeBookings.findIndex(
    (booking) => booking.orderId === orderId,
  );
  if (index === -1) {
    return Promise.reject(new Error(`Booking ${orderId} not found.`));
  }
  const timestamp = new Date().toTimeString().slice(0, 8);
  const updated = {
    ...runtimeBookings[index],
    status: "REFUNDED",
    source: "RELEASED",
    refundReason: "Held seats released manually",
    gateValidation: {
      validated: false,
      timestamp,
      turnstile: "Released",
      checkedInSeats: [],
      seatValidations: {},
    },
  };
  runtimeBookings[index] = updated;
  applyBookingToInventory(updated);
  rememberOrderUpdate(updated);
  return delay(hydrateBooking(updated));
}

export {
  checkInMockBooking,
  createMockBookingForHold,
  createMockPosBooking,
  getMockBookings,
  getMockMyBookings,
  refundMockBooking,
  releaseMockBookingHold,
};
