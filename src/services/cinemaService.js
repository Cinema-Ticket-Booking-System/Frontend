import { clearSession } from "./authStorage";
import { PASSWORD_RESET_TTL_SECONDS } from "./authConstants";
import { mapAuthUser, sanitizeUser } from "./authMappers";
import { documentedMockBackend } from "./documentedMockBackend";
import * as authApi from "./api/authApi";
import * as bookingsApi from "./api/bookingsApi";
import * as classificationsApi from "./api/classificationsApi";
import * as dashboardApi from "./api/dashboardApi";
import * as genresApi from "./api/genresApi";
import * as hallsApi from "./api/hallsApi";
import * as moviesApi from "./api/moviesApi";
import * as paymentsApi from "./api/paymentsApi";
import * as seatsApi from "./api/seatsApi";
import * as showtimesApi from "./api/showtimesApi";
import * as ticketsApi from "./api/ticketsApi";
import * as usersApi from "./api/usersApi";
import usersData from "../data/users.json";
import { buildDashboardMetrics } from "./mock/dashboard";
import {
  createMockClassification,
  createMockGenre,
  createMockHall,
  createMockMovie,
  deleteMockClassification,
  deleteMockGenre,
  deleteMockMovie,
  getMockClassification,
  getMockClassifications,
  getMockGenre,
  getMockGenres,
  getMockHalls,
  getMockMovieById,
  getMockMovies,
  importMockMovies,
  updateMockClassification,
  updateMockGenre,
  updateMockHall,
  updateMockHallLayout,
  updateMockMovie,
} from "./mock/catalogMocks";
import {
  checkInMockBooking,
  createMockBookingForHold,
  createMockPosBooking,
  getMockBookings,
  getMockMyBookings,
  refundMockBooking,
  releaseMockBookingHold,
} from "./mock/bookingMocks";
import {
  createMockResetToken,
  persistPasswordResets,
  readPasswordResets,
} from "./mock/passwordResets";
import {
  createMockShowtime,
  deleteMockShowtime,
  getMockMovieShowtimes,
  getMockShowtimeWeek,
  getMockUnavailableSeats,
  holdMockSeats,
  releaseMockHoldGroup,
  updateMockShowtime,
} from "./mock/showtimeMocks";
import {
  buildDayResponse,
  buildSeatMapForShowtime,
  getMockActor,
  mockNumericUserId,
  persistRegisteredUsers,
  publishedDate,
  registeredMockUsers,
} from "./mock/runtime";
import { delay } from "./mock/utils";

const USE_MOCK_API = import.meta.env.VITE_USE_MOCK_API !== "false";

/** Exposed so the auth bootstrap can skip `/users/me` while mocks are active. */
export const isMockApi = USE_MOCK_API;

// ---------------------------------------------------------------------------
// Public service
// ---------------------------------------------------------------------------

export const cinemaService = {
  // --- Users & Auth ---
  async getUsers(params = {}) {
    if (USE_MOCK_API) {
      const all = [...usersData, ...registeredMockUsers];
      const page = Math.max(0, Number(params.page) || 0);
      const size = Math.max(1, Number(params.size) || 10);
      const search = String(params.search || '').trim().toLowerCase();
      const filtered = search ? all.filter((u) => String(u.name || '').toLowerCase().includes(search) || String(u.email || '').toLowerCase().includes(search)) : all;
      const start = page * size;
      const content = filtered.slice(start, start + size);
      const totalPages = Math.max(1, Math.ceil(filtered.length / size));
      return delay({ content, page, size, totalElements: filtered.length, totalPages, first: page === 0, last: page >= totalPages - 1 });
    }
    return usersApi.getUsers(params);
  },

  async getUserById(id) {
    if (USE_MOCK_API) {
      const all = [...usersData, ...registeredMockUsers];
      const found = all.find((u) => String(u.id) === String(id));
      if (!found) throw new Error('User not found.');
      return delay(found);
    }
    return usersApi.getUserById(id);
  },

  async updateUserRole(id, role) {
    if (USE_MOCK_API) {
      const all = [...usersData, ...registeredMockUsers];
      const found = all.find((u) => String(u.id) === String(id));
      if (!found) throw new Error('User not found.');
      found.role = String(role || '').toLowerCase();
      return delay(found);
    }
    return usersApi.updateUserRole(id, role);
  },

  async updateUserStatus(id, enabled) {
    if (USE_MOCK_API) {
      const all = [...usersData, ...registeredMockUsers];
      const found = all.find((u) => String(u.id) === String(id));
      if (!found) throw new Error('User not found.');
      found.enabled = Boolean(enabled);
      return delay(found);
    }
    return usersApi.updateUserStatus(id, enabled);
  },

  async login(credentials = {}) {
    if (USE_MOCK_API) {
      const { email, password } = credentials;
      const allUsers = [...usersData, ...registeredMockUsers];
      const matched = allUsers.find(
        (user) =>
          user.email.toLowerCase() ===
            String(email || "")
              .trim()
              .toLowerCase() &&
          (!password || user.password === password),
      );
      if (!matched) {
        return Promise.reject(new Error("Invalid email or password"));
      }
      return delay({
        user: sanitizeUser(matched),
        token: matched.token,
        refreshToken: `mock-refresh-${matched.id}`,
      });
    }
    return authApi.login(credentials);
  },

  async logout() {
    if (!USE_MOCK_API) {
      await authApi.logout();
    }
    clearSession();
  },

  async logoutAll() {
    if (USE_MOCK_API) {
      clearSession();
      return null;
    }
    try {
      return await authApi.logoutAll();
    } finally {
      clearSession();
    }
  },

  async verifyEmail(token) {
    if (USE_MOCK_API) {
      return { message: "Email verified." };
    }
    return authApi.verifyEmail(token);
  },

  async resendVerification(email) {
    const normalizedEmail = String(email || "")
      .trim()
      .toLowerCase();
    if (USE_MOCK_API) {
      return {
        message:
          "If an unverified account exists for that email, a verification link has been sent.",
      };
    }
    return authApi.resendVerification(normalizedEmail);
  },

  async updateProfile(payload = {}) {
    if (USE_MOCK_API) {
      const actor = getMockActor();
      const allUsers = [...usersData, ...registeredMockUsers];
      const matched = allUsers.find(
        (user) => Number(mockNumericUserId(user.id)) === Number(actor.userId),
      );
      if (!matched) throw new Error("Account not found.");
      if (payload.name !== undefined) {
        matched.name = String(payload.name).trim();
      }
      if (registeredMockUsers.includes(matched)) persistRegisteredUsers();
      return mapAuthUser(sanitizeUser(matched));
    }
    return usersApi.updateProfile(payload);
  },

  async changePassword({ currentPassword, newPassword } = {}) {
    if (USE_MOCK_API) {
      const actor = getMockActor();
      const allUsers = [...usersData, ...registeredMockUsers];
      const matched = allUsers.find(
        (user) => Number(mockNumericUserId(user.id)) === Number(actor.userId),
      );
      if (!matched) throw new Error("Account not found.");
      if (matched.password !== currentPassword) {
        throw new Error("Current password is incorrect.");
      }
      matched.password = newPassword;
      if (registeredMockUsers.includes(matched)) persistRegisteredUsers();
      return { message: "Password changed successfully." };
    }
    return usersApi.changePassword({ currentPassword, newPassword });
  },

  async fetchMe() {
    if (USE_MOCK_API) return null;
    return usersApi.fetchMe();
  },

  async register(payload = {}) {
    if (USE_MOCK_API) {
      const name = String(payload.name || "").trim();
      const email = String(payload.email || "")
        .trim()
        .toLowerCase();
      const password = String(payload.password || "");

      if (!name || !email || !password) {
        return Promise.reject(
          new Error("Full name, email, and password are required."),
        );
      }

      const allUsers = [...usersData, ...registeredMockUsers];
      if (allUsers.some((user) => user.email.toLowerCase() === email)) {
        return Promise.reject(
          new Error("An account with this email already exists."),
        );
      }

      const newUser = {
        id: `usr_customer_${Date.now()}`,
        name,
        email,
        password,
        role: "customer",
        phone: payload.phone || "",
        cinePassBalance: 25.0,
        token: `mock-jwt-customer-${Date.now()}`,
      };
      registeredMockUsers.push(newUser);
      persistRegisteredUsers();
      return delay({
        user: sanitizeUser(newUser),
        token: newUser.token,
        refreshToken: `mock-refresh-${newUser.id}`,
      });
    }
    return authApi.register(payload);
  },

  async forgotPassword({ email } = {}) {
    const normalizedEmail = String(email || "")
      .trim()
      .toLowerCase();

    if (!normalizedEmail) {
      throw new Error("Please enter your email address.");
    }

    if (USE_MOCK_API) {
      const account = [...usersData, ...registeredMockUsers].find(
        (user) => user.email.toLowerCase() === normalizedEmail,
      );

      let demoResetToken = null;
      if (account) {
        demoResetToken = createMockResetToken();
        const resets = readPasswordResets().filter(
          (entry) => entry.email !== normalizedEmail,
        );
        resets.push({
          token: demoResetToken,
          email: normalizedEmail,
          expiresAt: Date.now() + PASSWORD_RESET_TTL_SECONDS * 1000,
        });
        persistPasswordResets(resets);
      }

      return delay({
        message:
          "If an account exists for that email, a password reset link has been sent.",
        expiresInSeconds: PASSWORD_RESET_TTL_SECONDS,
        demoResetToken,
      });
    }

    return authApi.forgotPassword(normalizedEmail);
  },

  async resetPassword({ token, newPassword, confirmPassword } = {}) {
    const resetToken = String(token || "").trim();

    if (!resetToken) {
      throw new Error("This reset link is missing its token.");
    }
    if (newPassword !== confirmPassword) {
      throw new Error("Passwords do not match.");
    }

    if (USE_MOCK_API) {
      const resets = readPasswordResets();
      const entry = resets.find((item) => item.token === resetToken);

      if (!entry) {
        throw new Error(
          "This reset link is invalid or has already been used. Request a new one.",
        );
      }
      if (entry.expiresAt < Date.now()) {
        persistPasswordResets(
          resets.filter((item) => item.token !== resetToken),
        );
        throw new Error(
          "This reset link has expired. Request a new one to continue.",
        );
      }

      const account = [...usersData, ...registeredMockUsers].find(
        (user) => user.email.toLowerCase() === entry.email,
      );
      if (!account) {
        throw new Error("No CineLux account matches this reset link.");
      }

      // Mock-only: the seeded passkey changes for this session so the reset is
      // observable, then reverts on reload to keep the demo roles usable.
      account.password = newPassword;
      if (registeredMockUsers.includes(account)) {
        persistRegisteredUsers();
      }
      persistPasswordResets(resets.filter((item) => item.token !== resetToken));

      return delay({
        message:
          "Your password has been updated. Sign in with your new password.",
      });
    }

    return authApi.resetPassword({ token: resetToken, newPassword, confirmPassword });
  },

  // --- Movies ---
  async getMovies(params = {}) {
    if (USE_MOCK_API) {
      return getMockMovies(params);
    }
    return moviesApi.getMovies(params);
  },

  async getMovieById(id) {
    if (USE_MOCK_API) {
      return getMockMovieById(id);
    }
    return moviesApi.getMovieById(id);
  },

  async createMovie(payload = {}) {
    if (USE_MOCK_API) {
      return createMockMovie(payload);
    }
    return moviesApi.createMovie(payload);
  },

  async updateMovie(id, payload = {}) {
    if (USE_MOCK_API) {
      return updateMockMovie(id, payload);
    }
    return moviesApi.updateMovie(id, payload);
  },

  async updateMovieStatus(id, status) {
    if (USE_MOCK_API) {
      return updateMockMovie(id, { status });
    }
    return moviesApi.updateMovieStatus(id, status);
  },

  async deleteMovie(id) {
    if (USE_MOCK_API) {
      return deleteMockMovie(id);
    }
    return moviesApi.deleteMovie(id);
  },

  async importMovies(list = []) {
    if (USE_MOCK_API) {
      return importMockMovies(list);
    }
    return moviesApi.importMovies(list);
  },

  // --- Movie lookups (genres & classifications) ---
  async getGenres() {
    if (USE_MOCK_API) {
      return getMockGenres();
    }
    return genresApi.getGenres();
  },

  async getGenre(genreId) {
    if (USE_MOCK_API) {
      return getMockGenre(genreId);
    }
    return genresApi.getGenre(genreId);
  },

  async createGenre(payload = {}) {
    if (USE_MOCK_API) {
      return createMockGenre(payload);
    }
    return genresApi.createGenre(payload);
  },

  async updateGenre(genreId, payload = {}) {
    if (USE_MOCK_API) {
      return updateMockGenre(genreId, payload);
    }
    return genresApi.updateGenre(genreId, payload);
  },

  async deleteGenre(genreId) {
    if (USE_MOCK_API) {
      return deleteMockGenre(genreId);
    }
    return genresApi.deleteGenre(genreId);
  },

  async getClassifications() {
    if (USE_MOCK_API) {
      return getMockClassifications();
    }
    return classificationsApi.getClassifications();
  },

  async getClassification(classificationId) {
    if (USE_MOCK_API) {
      return getMockClassification(classificationId);
    }
    return classificationsApi.getClassification(classificationId);
  },

  async createClassification(payload = {}) {
    if (USE_MOCK_API) {
      return createMockClassification(payload);
    }
    return classificationsApi.createClassification(payload);
  },

  async updateClassification(classificationId, payload = {}) {
    if (USE_MOCK_API) {
      return updateMockClassification(classificationId, payload);
    }
    return classificationsApi.updateClassification(classificationId, payload);
  },

  async deleteClassification(classificationId) {
    if (USE_MOCK_API) {
      return deleteMockClassification(classificationId);
    }
    return classificationsApi.deleteClassification(classificationId);
  },

  // --- Admin Dashboard ---
  async getDashboardMetrics(params = {}) {
    if (USE_MOCK_API) {
      return delay(buildDashboardMetrics(params.date || publishedDate));
    }
    return dashboardApi.getDashboardMetrics(params);
  },

  // --- Auditoriums & Halls ---
  async getHalls() {
    if (USE_MOCK_API) {
      return getMockHalls();
    }
    return hallsApi.getHalls();
  },

  /** ADMIN POST /auditoriums (AuditoriumRequest -> UI hall). */
  async createHall(payload = {}) {
    if (USE_MOCK_API) {
      return createMockHall(payload);
    }
    return hallsApi.createHall(payload);
  },

  /** ADMIN PUT /auditoriums/{id} (AuditoriumRequest -> UI hall). */
  async updateHall(hallId, payload = {}) {
    if (USE_MOCK_API) {
      return updateMockHall(hallId, payload);
    }
    return hallsApi.updateHall(hallId, payload);
  },

  async updateHallLayout(hallId, layoutPayload) {
    if (USE_MOCK_API) {
      return updateMockHallLayout(hallId, layoutPayload);
    }
    return hallsApi.updateHallLayout(hallId, layoutPayload);
  },

  /** Public customer day view (GET /schedule + /showtimes + /auditoriums). */
  async getShowtimes(params = {}) {
    if (USE_MOCK_API) {
      return delay(buildDayResponse(params.date || publishedDate));
    }
    return showtimesApi.getShowtimes(params);
  },

  /** ADMIN planner day view: GET /admin/showtimes?date=. */
  async getAdminShowtimes(params = {}) {
    if (USE_MOCK_API) {
      return delay(buildDayResponse(params.date || publishedDate));
    }
    return showtimesApi.getAdminShowtimes(params);
  },

  /** ADMIN planner week view: GET /admin/showtimes/week?date=. */
  async getShowtimeWeek(params = {}) {
    if (USE_MOCK_API) {
      return getMockShowtimeWeek(params);
    }
    return showtimesApi.getAdminShowtimeWeek(params);
  },

  async createShowtime(payload = {}) {
    if (USE_MOCK_API) {
      return createMockShowtime(payload);
    }
    return showtimesApi.createShowtime(payload);
  },

  async updateShowtime(showtimeId, patch = {}) {
    if (USE_MOCK_API) {
      return updateMockShowtime(showtimeId, patch);
    }
    return showtimesApi.updateShowtime(showtimeId, patch);
  },

  async deleteShowtime(showtimeId) {
    if (USE_MOCK_API) {
      return deleteMockShowtime(showtimeId);
    }
    return showtimesApi.deleteShowtime(showtimeId);
  },

  // --- Customer Movie Details & Showtimes ---
  async getMovieShowtimes(movieId, params = {}) {
    if (USE_MOCK_API) {
      return getMockMovieShowtimes(movieId, params);
    }
    return showtimesApi.getMovieShowtimes(movieId, params);
  },

  // --- Seats & Holds ---
  /** Backend: GET /showtimes/{showtimeId}/seats -> SeatMapView (public). */
  async getSeatMap(showtimeId) {
    if (USE_MOCK_API) {
      return delay(buildSeatMapForShowtime(showtimeId));
    }
    return seatsApi.getSeatMap(showtimeId);
  },

  /**
   * Backend: POST /showtimes/{showtimeId}/hold { seatIds: ["A1"] } -> HoldView.
   * Short-lived (300s) showtime hold for seat labels.
   */
  async holdShowtimeSeats(showtimeId, seatIds = []) {
    if (USE_MOCK_API) {
      return delay({
        holdCode: `#HLD-${Date.now().toString(36).toUpperCase().slice(-8)}`,
        showtimeId: String(showtimeId),
        seatIds: seatIds.map(String),
        expiresInSeconds: 300,
      });
    }
    return seatsApi.holdShowtimeSeats(showtimeId, seatIds);
  },

  /** Backend: POST /showtimes/{showtimeId}/release { seatIds } -> ReleaseView. */
  async releaseShowtimeSeats(showtimeId, seatIds = []) {
    if (USE_MOCK_API) {
      return delay({
        showtimeId: String(showtimeId),
        seatIds: seatIds.map(String),
        released: true,
      });
    }
    return seatsApi.releaseShowtimeSeats(showtimeId, seatIds);
  },

  /**
   * Backend: POST /seat-holds -> SeatHoldResponse[] with holdGroupId.
   * In live mode label seats are resolved to numeric seat IDs through the
   * documented seat map + auditorium seat layout so the booking/payment flow
   * can continue with POST /bookings { holdGroupId }.
   */
  async holdSeats(showtimeId, seatIds = []) {
    if (USE_MOCK_API) {
      return holdMockSeats(showtimeId, seatIds);
    }
    return seatsApi.holdSeats(showtimeId, seatIds);
  },

  /** Backend: DELETE /seat-holds/group/{holdGroupId} -> 204 No Content. */
  async releaseHoldGroup(holdGroupId) {
    if (!holdGroupId) return null;
    if (USE_MOCK_API) {
      return releaseMockHoldGroup(holdGroupId);
    }
    return seatsApi.releaseHoldGroup(holdGroupId);
  },

  /** Backend: GET /seat-holds/me. */
  async getMySeatHolds() {
    if (USE_MOCK_API) {
      return documentedMockBackend.getMyHolds(getMockActor());
    }
    return seatsApi.getMySeatHolds();
  },

  /** Backend: GET /seat-holds/group/{holdGroupId}. */
  async getSeatHoldGroup(holdGroupId) {
    if (USE_MOCK_API) {
      return documentedMockBackend.getHoldGroup(getMockActor(), holdGroupId);
    }
    return seatsApi.getSeatHoldGroup(holdGroupId);
  },

  /** Backend: GET /seat-holds/showtimes/{showtimeId}/unavailable-seats. */
  async getUnavailableSeats(showtimeId) {
    if (USE_MOCK_API) {
      return getMockUnavailableSeats(showtimeId);
    }
    return seatsApi.getUnavailableSeats(showtimeId);
  },

  // --- Bookings & Checkout ---
  /** Backend: GET /bookings/me (+ booking items + tickets for view hydration). */
  async getMyBookings() {
    if (USE_MOCK_API) {
      return getMockMyBookings();
    }
    return bookingsApi.getMyBookings();
  },

  /** Backend: GET /bookings/me/{bookingId} — own booking detail. */
  async getMyBooking(bookingId) {
    if (USE_MOCK_API) {
      return documentedMockBackend.getMyBooking(getMockActor(), bookingId);
    }
    return bookingsApi.getMyBooking(bookingId);
  },

  // Legacy mock/admin ledger shape. No admin ledger route is documented, so
  // live mode rejects with an explicit unsupported-endpoint error.
  async getBookings(params = {}) {
    if (USE_MOCK_API) {
      return getMockBookings(params);
    }
    return bookingsApi.getBookings(params);
  },

  /** Backend: POST /bookings { holdGroupId } -> 201 BookingResponse. */
  async createBooking({ holdGroupId } = {}) {
    if (!holdGroupId) {
      const error = new Error("holdGroupId is required.");
      error.status = 400;
      error.isApiError = true;
      throw error;
    }
    if (USE_MOCK_API) {
      return createMockBookingForHold(holdGroupId);
    }
    return bookingsApi.createBooking({ holdGroupId });
  },

  // Legacy POS/manual sale shape — kept on mock for the undocumented admin
  // booking module until the backend exposes an admin booking contract.
  async createPosBooking(payload = {}) {
    if (USE_MOCK_API) {
      return createMockPosBooking(payload);
    }
    return bookingsApi.createPosBooking(payload);
  },

  // --- Documented Bakong KHQR payments ---
  /** Backend: POST /payments -> 201 PaymentQrResponse. */
  async createPayment({
    bookingId,
    paymentMethod = "BAKONG_KHQR",
    idempotencyKey,
  } = {}) {
    const key =
      idempotencyKey ||
      `pay-bk${bookingId}-${Date.now().toString(36)}-${Math.random()
        .toString(36)
        .slice(2, 8)}`;
    if (USE_MOCK_API) {
      return documentedMockBackend.createPayment(getMockActor(), {
        bookingId: Number(bookingId),
        paymentMethod,
        idempotencyKey: key,
      });
    }
    return paymentsApi.createPayment({
      bookingId,
      paymentMethod,
      idempotencyKey: key,
    });
  },

  /** Backend: GET /payments/me/{id}. */
  async getPayment(paymentId) {
    if (USE_MOCK_API) {
      return documentedMockBackend.getPayment(getMockActor(), paymentId);
    }
    return paymentsApi.getPayment(paymentId);
  },

  /** Backend: POST /payments/me/{id}/verify -> PaymentStatusResponse. */
  async verifyPayment(paymentId) {
    if (USE_MOCK_API) {
      return documentedMockBackend.verifyPayment(getMockActor(), paymentId);
    }
    return paymentsApi.verifyPayment(paymentId);
  },

  /** Backend: GET /payments/me/booking/{bookingId}-seats (verify suffix with backend OpenAPI). */
  async getPaymentsForBooking(bookingId) {
    if (USE_MOCK_API) {
      return documentedMockBackend.listPaymentsForBooking(
        getMockActor(),
        bookingId,
      );
    }
    return paymentsApi.getPaymentsForBooking(bookingId);
  },

  // --- Documented tickets & QR ---
  /** Backend: GET /tickets/me. */
  async getMyTickets() {
    if (USE_MOCK_API) {
      return documentedMockBackend.listMyTickets(getMockActor());
    }
    return ticketsApi.getMyTickets();
  },

  /** Backend: GET /tickets/{id}. */
  async getTicket(ticketId) {
    if (USE_MOCK_API) {
      return documentedMockBackend.getTicket(getMockActor(), ticketId);
    }
    return ticketsApi.getTicket(ticketId);
  },

  /** Backend: GET /bookings/{id}/tickets. */
  async getBookingTickets(bookingId) {
    if (USE_MOCK_API) {
      return documentedMockBackend.listTicketsByBooking(
        getMockActor(),
        bookingId,
      );
    }
    return ticketsApi.getBookingTickets(bookingId);
  },

  /** Backend: GET /booking-items/booking/{bookingId}. */
  async getBookingItems(bookingId) {
    if (USE_MOCK_API) {
      return documentedMockBackend.listBookingItems(getMockActor(), bookingId);
    }
    return ticketsApi.getBookingItems(bookingId);
  },

  /** Backend: GET /tickets/{id}/qr -> binary PNG (returned as a data URL for <img>). */
  async getTicketQrImage(ticketId) {
    if (USE_MOCK_API) {
      return documentedMockBackend.getTicketQrDataUrl(getMockActor(), ticketId);
    }
    return ticketsApi.getTicketQrImage(ticketId);
  },

  /** Backend: POST /tickets/check-in { ticketCode } -> check-in result. */
  async checkInTicket(ticketCode) {
    const code = String(ticketCode || "").trim();
    if (USE_MOCK_API) {
      return documentedMockBackend.checkInTicket(getMockActor(), {
        ticketCode: code,
      });
    }
    return ticketsApi.checkInTicket(code);
  },

  async checkInBooking(orderId, turnstile = "Turnstile A", seatId = null) {
    if (USE_MOCK_API) {
      return checkInMockBooking(orderId, turnstile, seatId);
    }
    return bookingsApi.checkInBooking(orderId, turnstile, seatId);
  },

  async refundBooking(orderId, reason = "Box office refund", seatIds = null) {
    if (USE_MOCK_API) {
      return refundMockBooking(orderId, reason, seatIds);
    }
    return bookingsApi.refundBooking(orderId, reason, seatIds);
  },

  async releaseBookingHold(orderId) {
    if (USE_MOCK_API) {
      return releaseMockBookingHold(orderId);
    }
    return bookingsApi.releaseBookingHold(orderId);
  },
};
