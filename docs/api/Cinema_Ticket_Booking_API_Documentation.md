# Cinema Ticket Booking System API Documentation (Spring Boot)

> Markdown extraction of [`Cinema_Ticket_Booking_API_Documentation.txt`](./Cinema_Ticket_Booking_API_Documentation.txt) / [`Cinema_Ticket_Booking_API_Documentation.pdf`](./Cinema_Ticket_Booking_API_Documentation.pdf), generated 2026-12-16, updated 2026-12-17 with the Cinema Management API endpoints (auditoriums, catalog, classifications, seats, showtimes/schedule, CineLux admin, showtime seat map & holds) from `CINEMA_MANAGEMENT_API.md`. This is the backend-oriented reference; it is separate from the frontend/mock contract in [`docs/API_SPEC.md`](../API_SPEC.md). See [`API_SPEC_COMPARISON.md`](./API_SPEC_COMPARISON.md) for the gap analysis.

**Base URL:** `http://localhost:8080/api/v1`  
All paths below are relative to this base URL.

## Contents

- [Environment](#environment)
- [Role and Permission](#role-and-permission)
- [Authentication & Account APIs (Modules: auth, user)](#authentication--account-apis-modules-auth-user)
- [Genres API (Module: genres)](#genres-api-module-genres)
- [Seat Holds API (Module: seat-holds)](#seat-holds-api-module-seat-holds)
- [Booking & Booking Items APIs (Modules: bookings, booking-items)](#booking--booking-items-apis-modules-bookings-booking-items)
- [Payment API (Bakong KHQR) (Module: payments)](#payment-api-bakong-khqr-module-payments)
- [Ticket Management & QR Check-in APIs (Module: ticket)](#ticket-management--qr-check-in-apis-module-ticket)
- [Auditoriums API (Module: auditoriums)](#auditoriums-api-module-auditoriums)
- [Catalog API (Module: catalog)](#catalog-api-module-catalog)
- [Classifications API (Module: classifications)](#classifications-api-module-classifications)
- [Seats API (Module: seats)](#seats-api-module-seats)
- [Showtimes & Schedule API (Module: showtimes)](#showtimes--schedule-api-module-showtimes)
- [CineLux Admin API (Module: cinelux-admin)](#cinelux-admin-api-module-cinelux-admin)
- [Showtime Seat Map & Holds API (Module: cinelux-seats)](#showtime-seat-map--holds-api-module-cinelux-seats)
- [Data Reference & HTTP Status Codes](#data-reference--http-status-codes)
- [Endpoint Index](#endpoint-index)

## Environment

| Name | Value | Type |
| --- | --- | --- |
| `base_url` | `http://localhost:8080/api/v1` | URL |
| `staging_base_url` | `https://cinema-ticket-booking-api.onrender.com/api/v1` | URL |
| `swagger_ui` | `http://localhost:8080/swagger-ui/index.html` | URL |
| `openapi_docs` | `http://localhost:8080/v3/api-docs` | URL |
| `access_token` | `<signed-access-jwt>` | Bearer |
| `refresh_cookie` | `<HttpOnly-refresh-cookie>` | Cookie |
| `csrf_token` | `<masked-csrf-token>` | Header |

## Role and Permission

| No | Role | Permission |
| --- | --- | --- |
| 1 | `ADMIN` | All (full system access: manage auditoriums, catalog, classifications, genres, seats, showtimes, CineLux admin, check in tickets, manage users & bookings) |
| 2 | `STAFF` | `check_in_tickets`, `view_tickets`, `view_bookings`, `view_genres` |
| 3 | `CUSTOMER` | `register_account`, `manage_own_profile`, `hold_seats`, `create_bookings`, `view_own_bookings`, `create_payments`, `verify_payments`, `view_own_tickets`, `retrieve_ticket_qr`, `view_genres`, `view_catalog`, `view_auditoriums`, `view_classifications`, `view_showtimes`, `view_showtime_seat_map`, `hold_release_showtime_seats`, `view_seats` |

- **Role:** Defines a user's position and overarching access level within the Cinema Ticket Booking System (validated via HS256 JWT).
- **Permission:** Granted via roles and security rules to specify the exact API actions a user is allowed to perform.
- **CSRF & Session Policy:** Protected auth mutations require a CSRF bootstrap token (`GET /auth/csrf`) and credentialed cookies. Login and registration are CSRF-exempt.

---

## Authentication & Account APIs (Modules: auth, user)

### 1. Bootstrap CSRF Token

Retrieves a CSRF token and sets the browser cookie required before calling CSRF-protected authentication mutations.

`GET /auth/csrf`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Accept` | `application/json` | Yes | Expected response format |

**Response**

```json
{
  "headerName": "X-XSRF-TOKEN",
  "parameterName": "_csrf",
  "token": "<masked-csrf-token>"
}
```

### 2. Register User

Registers a new customer account in the system. Public users cannot assign themselves elevated roles. CSRF exempt.

`POST /auth/register`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Accept` | `application/json` | Yes | Expected response format |
| `Content-Type` | `application/json` | Yes | Format of the request payload |

**Request Body**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `name` | string | Yes | The user's full display name |
| `email` | string | Yes | A valid, unique email address for the user |
| `password` | string | Yes | The user's chosen password |

```json
{
  "name": "Cinema Customer",
  "email": "customer@example.test",
  "password": "<password>"
}
```

**Response:** not specified in the source document.

### 3. Login

Authenticates registered members using email and password, returning an in-memory Bearer access JWT and setting an HttpOnly refresh cookie. CSRF exempt.

`POST /auth/login`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Accept` | `application/json` | Yes | Expected response format |
| `Content-Type` | `application/json` | Yes | Format of the request payload |

**Request Body**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `email` | string | Yes | Registered email address |
| `password` | string | Yes | User password |

```json
{
  "email": "customer@example.test",
  "password": "<password>"
}
```

**Response**

```json
{
  "accessToken": "<signed-access-jwt>"
}
```

### 4. Refresh Session Token

Renews the in-memory Bearer access token using the browser-managed HttpOnly refresh cookie and CSRF header.

`POST /auth/refresh`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Cookie` | HttpOnly refresh cookie | Yes | Sent automatically with `credentials: "include"` |
| `X-XSRF-TOKEN` | string | Yes | Masked CSRF token from `/auth/csrf` |
| `Accept` | `application/json` | Yes | Expected response format |

**Response**

```json
{
  "accessToken": "<new-signed-access-jwt>"
}
```

### 5. Logout

Terminates the current browser session using the refresh cookie and CSRF header.

`POST /auth/logout`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Cookie` | HttpOnly refresh cookie | Yes | Active session cookie |
| `X-XSRF-TOKEN` | string | Yes | Masked CSRF token from `/auth/csrf` |
| `Accept` | `application/json` | Yes | Expected response format |

**Response:** not specified in the source document.

### 6. Logout All Sessions

Revokes all active sessions across all devices for the authenticated user.

`POST /auth/logout-all`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | `Bearer {{access_token}}` | Yes | Valid Bearer access JWT |
| `Cookie` | HttpOnly refresh cookie | Yes | Active session cookie |
| `X-XSRF-TOKEN` | string | Yes | Masked CSRF token from `/auth/csrf` |

**Response:** not specified in the source document.

### 7. Verify Email

Verifies a newly registered user account using the verification token sent via email.

`POST /auth/verify-email`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `X-XSRF-TOKEN` | string | Yes | Masked CSRF token from `/auth/csrf` |
| `Content-Type` | `application/json` | Yes | Format of the request payload |

**Request Body**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `token` | string | Yes | Verification token from the email link |

**Response:** not specified in the source document.

### 8. Resend Verification

Triggers a new email verification link to be sent to the registered account email.

`POST /auth/resend-verification`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `X-XSRF-TOKEN` | string | Yes | Masked CSRF token from `/auth/csrf` |
| `Content-Type` | `application/json` | Yes | Format of the request payload |

**Request Body**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `email` | string | Yes | Account email address |

**Response:** not specified in the source document.

### 9. Forgot Password

Initiates the password recovery process by sending a reset token to the user email. Returns uniform HTTP 200 to prevent account enumeration.

`POST /auth/forgot-password`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `X-XSRF-TOKEN` | string | Yes | Masked CSRF token from `/auth/csrf` |
| `Content-Type` | `application/json` | Yes | Format of the request payload |

**Request Body**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `email` | string | Yes | Registered account email address |

```json
{
  "email": "customer@example.test"
}
```

**Response:** HTTP 200; response body not specified in the source document.

### 10. Reset Password

Completes password recovery using the reset token and sets a new password.

`POST /auth/reset-password`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `X-XSRF-TOKEN` | string | Yes | Masked CSRF token from `/auth/csrf` |
| `Content-Type` | `application/json` | Yes | Format of the request payload |

**Request Body**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `token` | string | Yes | Password reset token |
| `newPassword` | string | Yes | New password meeting security rules |

```json
{
  "token": "<reset-token>",
  "newPassword": "<new-password>"
}
```

**Response:** not specified in the source document.

### 11. Get Current User Profile

Retrieves the authenticated user profile details.

`GET /users/me`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | `Bearer {{access_token}}` | Yes | Valid Bearer access JWT |
| `Accept` | `application/json` | Yes | Expected response format |

**Response**

```json
{
  "id": 13,
  "name": "Cinema Customer",
  "email": "customer@example.test",
  "role": "CUSTOMER",
  "enabled": true,
  "createdAt": "2026-12-13T05:32:23.292614Z"
}
```

### 12. Update User Profile

Partially updates the profile fields of the currently authenticated user.

`PATCH /users/me`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | `Bearer {{access_token}}` | Yes | Valid Bearer access JWT |
| `Content-Type` | `application/json` | Yes | Format of the request payload |

**Request Body**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `name` | string | No | Updated display name |

```json
{
  "name": "Updated Customer"
}
```

**Response:** not specified in the source document.

### 13. Change User Password

Allows an authenticated user to change their current password.

`PATCH /users/me/password`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | `Bearer {{access_token}}` | Yes | Valid Bearer access JWT |
| `Content-Type` | `application/json` | Yes | Format of the request payload |

**Request Body**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `currentPassword` | string | Yes | Current account password |
| `newPassword` | string | Yes | New desired password |

```json
{
  "currentPassword": "<old>",
  "newPassword": "<new>"
}
```

**Response:** not specified in the source document.

---

## Users & Access Control API (Admin)

Admin-only user management endpoints (verified against the local `/v3/api-docs` OpenAPI spec). All require a valid `ADMIN` Bearer token.

### 1. List Users

`GET /api/v1/users`

**Query Parameters**

| Param | Type | Required | Description |
| --- | --- | --- | --- |
| `page` | integer | No | Zero-based page index (default 0) |
| `size` | integer | No | Page size (default 10) |
| `search` | string | No | Case-insensitive match on name or email |

**Response `200 OK`** — `UserPageResponse`

```json
{
  "content": [
    {
      "id": 1,
      "name": "Vattra",
      "email": "vattra@example.com",
      "role": "ADMIN",
      "enabled": true,
      "emailVerified": true,
      "emailVerifiedAt": "2026-01-01T00:00:00Z",
      "avatarUrl": null
    }
  ],
  "page": 0,
  "size": 10,
  "totalElements": 1,
  "totalPages": 1,
  "first": true,
  "last": true
}
```

### 2. Get User by ID

`GET /api/v1/users/{id}`

**Response `200 OK`** — `AdminUserResponse` (same shape as list items above).

---

### 3. Update User Role

`PATCH /api/v1/users/{id}/role`

**Request Body** — `UpdateUserRoleRequest`

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `role` | string | Yes | One of `ADMIN`, `STAFF`, `CUSTOMER` |

```json
{ "role": "STAFF" }
```

**Response `200 OK`** — updated `AdminUserResponse`.

---

### 4. Update User Status (Enable / Disable)

`PATCH /api/v1/users/{id}/status`

**Request Body** — `UpdateUserStatusRequest`

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `enabled` | boolean | Yes | `true` to enable, `false` to disable |

```json
{ "enabled": false }
```

**Response `200 OK`** — updated `AdminUserResponse`.

---

### 5. Pending / Not Yet Available (Backend API Required)

The following Access Control / Settings capabilities have **no backend endpoint** as of the local `/v3/api-docs` snapshot. UI must not assume them; wire once the backend adds the contract.

| Capability | Expected endpoint | Status |
| --- | --- | --- |
| Admin create user | `POST /api/v1/users` | Missing (only public `POST /auth/register`, CUSTOMER only) |
| Admin edit user (name/email) | `PUT/PATCH /api/v1/users/{id}` | Missing (only `role` and `status` patches) |
| RBAC roles & permissions | `GET/POST/PUT /api/v1/roles`, `/permissions` | Missing (role is a plain enum `ADMIN\\|STAFF\\|CUSTOMER`) |
| System settings (tax, fees, currency, timezone, operating hours, payment config) | `GET/PUT /api/v1/settings` | Missing entirely |
| Admin bookings list (all orders) | `GET /api/v1/admin/bookings` | Missing (only `/bookings/me`) |
| POS manual booking create | `POST /api/v1/admin/bookings` | Missing (`createPosBooking` throws 501) |
| Booking refund | `POST /api/v1/bookings/{id}/refund` | Missing (`refundBooking` throws 501) |
| Admin booking hold release | `DELETE /api/v1/admin/bookings/{id}/hold` | Missing (`releaseBookingHold` throws 501) |

---

## Genres API (Module: genres)

> **Updated 2026-12-17:** per the Cinema Management API reference, `POST`, `PUT`, and `DELETE` below require an `ADMIN` bearer token (previously documented as `Optional*` temporary dev access).

### 1. Get All Genres

Retrieves a list of all movie genres in the system. Returns an empty array `[]` if no data exists.

`GET /genres`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Accept` | `application/json` | Yes | Request JSON response format |

**Response**

```json
[
  {
    "id": 1,
    "name": "Action",
    "description": "Fast-paced movies with fights, chases and stunts"
  }
]
```

### 2. Create Genre

Creates a new movie genre. Genre names are trimmed and must be unique ignoring case (returns `409 Conflict` on duplicate).

`POST /genres`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | `Bearer {{access_token}}` | Yes | Valid Bearer access JWT with `ADMIN` role |
| `Content-Type` | `application/json` | Yes | Payload data format |

**Request Body**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `name` | string | Yes | Not blank, unique (case-insensitive), max 50 characters |
| `description` | string | No | Optional description, max 255 characters (nullable) |

```json
{
  "name": "Comedy",
  "description": "Light-hearted movies meant to make you laugh"
}
```

**Response `201 Created`**

```json
{
  "id": 2,
  "name": "Comedy",
  "description": "Light-hearted movies meant to make you laugh"
}
```

### 3. Show a Genre

Retrieves detailed information of a specific movie genre using its numeric ID.

`GET /genres/{id}`

**Path Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | integer | Yes | Numeric unique identifier of the genre |

**Response `200 OK`**

```json
{
  "id": 1,
  "name": "Action",
  "description": "Fast-paced movies with fights, chases and stunts"
}
```

### 4. Update Genre

Replaces/updates an existing genre record using its ID. Send both `name` and `description` so `description` is not cleared.

`PUT /genres/{id}`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | `Bearer {{access_token}}` | Yes | Valid Bearer access JWT with `ADMIN` role |
| `Content-Type` | `application/json` | Yes | Payload data format |

**Path Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | integer | Yes | Numeric unique identifier of the genre |

**Request Body**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `name` | string | Yes | Not blank, unique (case-insensitive), max 50 characters |
| `description` | string | No | Optional description, max 255 characters |

```json
{
  "name": "Action & Adventure",
  "description": "Updated description"
}
```

**Response `200 OK`**

```json
{
  "id": 1,
  "name": "Action & Adventure",
  "description": "Updated description"
}
```

### 5. Delete Genre

Deletes a specific movie genre from the system. Returns `204 No Content` on success.

`DELETE /genres/{id}`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | `Bearer {{access_token}}` | Yes | Valid Bearer access JWT with `ADMIN` role |

**Path Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | integer | Yes | Numeric unique identifier of the genre |

**Response:** `204 No Content`.

---

## Seat Holds API (Module: seat-holds)

### 1. Hold Seats

Temporarily holds selected seats for a showtime for the current authenticated user prior to creating a booking.

`POST /seat-holds`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | `Bearer {{access_token}}` | Yes | Valid Bearer access JWT |
| `Content-Type` | `application/json` | Yes | JSON payload format |

**Request Body (`HoldSeatsRequest`)**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `showtimeId` | `Long` | Yes | ID of the target movie showtime |
| `seatIds` | `List<Long>` | Yes | Non-empty list of numeric seat IDs to hold (items not null) |

```json
{
  "showtimeId": 5,
  "seatIds": [101, 102]
}
```

**Response `201 Created` — `List<SeatHoldResponse>`**

```json
[
  {
    "id": 41,
    "holdGroupId": "550e8400-e29b-41d4-a716-446655440000",
    "userId": 13,
    "showtimeId": 5,
    "seatId": 101,
    "status": "ACTIVE",
    "expiresAt": "2026-12-16T09:50:00Z",
    "createdAt": "2026-12-16T09:40:00Z"
  }
]
```

### 2. Get My Seat Holds

Lists all active and historical seat holds belonging to the currently authenticated user.

`GET /seat-holds/me`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | `Bearer {{access_token}}` | Yes | Valid Bearer access JWT |

**Response:** not specified in the source document.

### 3. Get Seat Holds by Group

Retrieves all seat holds associated with a specific hold group UUID (user-scoped).

`GET /seat-holds/group/{holdGroupId}`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | `Bearer {{access_token}}` | Yes | Valid Bearer access JWT |

**Path Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `holdGroupId` | `UUID` | Yes | Unique identifier of the seat-hold group |

**Response:** not specified in the source document.

### 4. Release Seat Hold Group

Releases all held seats within the specified hold group back to availability. Returns `204 No Content`.

`DELETE /seat-holds/group/{holdGroupId}`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | `Bearer {{access_token}}` | Yes | Valid Bearer access JWT |

**Path Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `holdGroupId` | `UUID` | Yes | Unique identifier of the seat-hold group to release |

**Response:** `204 No Content`.

### 5. Get Unavailable Seats for Showtime

Returns a list of seat IDs (`List<Long>`) that are currently held or booked for a given showtime.

`GET /seat-holds/showtimes/{showtimeId}/unavailable-seats`

**Path Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `showtimeId` | `Long` | Yes | Unique identifier of the movie showtime |

**Response `200 OK`**

```json
[101, 102, 115]
```

---

## Booking & Booking Items APIs (Modules: bookings, booking-items)

### 1. Create Booking

Creates a booking for the current user from an active seat-hold group and sets a payment deadline.

`POST /bookings`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | `Bearer {{access_token}}` | Yes | Valid Bearer access JWT |
| `Content-Type` | `application/json` | Yes | JSON payload format |

**Request Body (`CreateBookingRequest`)**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `holdGroupId` | `UUID` | Yes | Active seat-hold group UUID created via `/seat-holds` |

```json
{
  "holdGroupId": "550e8400-e29b-41d4-a716-446655440000"
}
```

**Response `201 Created` — `BookingResponse`**

```json
{
  "id": 10,
  "bookingCode": "BK-20261216-0010",
  "userId": 13,
  "showtimeId": 5,
  "totalAmount": 16.00,
  "currency": "USD",
  "status": "PENDING_PAYMENT",
  "paymentDeadline": "2026-12-16T09:55:00Z",
  "createdAt": "2026-12-16T09:41:00Z",
  "updatedAt": "2026-12-16T09:41:00Z"
}
```

### 2. List User Bookings

Lists all bookings owned by the currently authenticated user.

`GET /bookings/me`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | `Bearer {{access_token}}` | Yes | Valid Bearer access JWT |

**Response:** not specified in the source document.

### 3. Show Specific User Booking

Retrieves detailed information about a single booking owned by the current user.

`GET /bookings/me/{bookingId}`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | `Bearer {{access_token}}` | Yes | Valid Bearer access JWT |

**Path Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `bookingId` | `Long` | Yes | Unique identifier of the booking |

**Response:** not specified in the source document.

### 4. List Booking Items

Lists individual seat items belonging to a specific booking (scoped to the current user).

`GET /booking-items/booking/{bookingId}`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | `Bearer {{access_token}}` | Yes | Valid Bearer access JWT |

**Path Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `bookingId` | `Long` | Yes | Unique identifier of the booking |

**Response `200 OK` — `List<BookingItemResponse>`**

```json
[
  {
    "id": 12,
    "bookingId": 10,
    "showtimeId": 5,
    "seatId": 101,
    "price": 8.00,
    "createdAt": "2026-12-16T09:41:00Z"
  }
]
```

---

## Payment API (Bakong KHQR) (Module: payments)

### 1. Create Payment & Generate KHQR

Creates a payment transaction for a pending booking and returns Bakong KHQR payload strings and Base64 QR image data.

`POST /payments`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | `Bearer {{access_token}}` | Yes | Valid Bearer access JWT |
| `Content-Type` | `application/json` | Yes | JSON payload format |

**Request Body (`CreatePaymentRequest`)**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `bookingId` | `Long` | Yes | Target booking ID to pay for |
| `paymentMethod` | `String` | Yes | Payment method identifier (max 30 chars, e.g. `BAKONG_KHQR`) |
| `idempotencyKey` | `String` | Yes | Unique client-generated key to prevent duplicate charges (max 100 chars) |

```json
{
  "bookingId": 10,
  "paymentMethod": "BAKONG_KHQR",
  "idempotencyKey": "pay-bk10-9f8e7d6c"
}
```

**Response `201 Created` — `PaymentQrResponse`**

```json
{
  "paymentId": 25,
  "bookingId": 10,
  "amount": 16.00,
  "currency": "USD",
  "status": "PENDING",
  "qrString": "00020101021229370016abaakhppxxx@abaa...",
  "qrImageBase64": "data:image/png;base64,iVBORw0KGgo...",
  "md5": "a1b2c3d4e5f67890abcdef1234567890",
  "expiresAt": "2026-12-16T09:55:00Z"
}
```

### 2. Get Specific Payment

Retrieves payment record details owned by the current user.

`GET /payments/me/{id}`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | `Bearer {{access_token}}` | Yes | Valid Bearer access JWT |

**Path Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | `Long` | Yes | Unique payment ID |

**Response:** not specified in the source document.

### 3. Verify Payment Status

Verifies the transaction status (`PENDING`, `SUCCESS`, `SUCCESS_LATE`, `FAILED`, `EXPIRED`, `REFUNDED`) and confirms the booking upon payment success.

`POST /payments/me/{id}/verify`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | `Bearer {{access_token}}` | Yes | Valid Bearer access JWT |

**Path Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | `Long` | Yes | Unique payment ID to verify |

**Response `200 OK` — `PaymentStatusResponse`**

```json
{
  "paymentId": 25,
  "bookingId": 10,
  "amount": 16.00,
  "currency": "USD",
  "paymentStatus": "SUCCESS",
  "bookingStatus": "CONFIRMED",
  "transactionHash": "0x98ab76cd54ef...",
  "message": "Payment verified and booking confirmed"
}
```

### 4. List Payments for Booking

Lists all payment attempts associated with a specific booking owned by the current user.

`GET /payments/me/booking/{bookingId}-seats`

> **Verify path:** this is exactly what the source document shows. The `-seats` suffix conflicts with the description ("payments for booking") and is likely a documentation typo; confirm against `/v3/api-docs` or the backend controller before implementing.

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | `Bearer {{access_token}}` | Yes | Valid Bearer access JWT |

**Path Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `bookingId` | `Long` | Yes | Unique identifier of the booking |

**Response:** not specified in the source document.

---

## Ticket Management & QR Check-in APIs (Module: ticket)

### 1. Get My Tickets

Returns all issued tickets for the currently authenticated user as an array.

`GET /tickets/me`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | `Bearer {{access_token}}` | Yes | Valid Bearer access JWT |

**Response `200 OK`**

```json
[
  {
    "id": 1,
    "bookingItemId": 12,
    "checkedIn": false,
    "checkedInAt": null
  }
]
```

### 2. Get Single Ticket

Retrieves details for a single ticket owned by the authenticated user. Returns `404` if missing or not owned.

`GET /tickets/{id}`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | `Bearer {{access_token}}` | Yes | Valid Bearer access JWT |

**Path Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | `Long` | Yes | Numeric ticket ID (not booking ID) |

**Response `200 OK`**

```json
{
  "id": 1,
  "bookingItemId": 12,
  "checkedIn": false,
  "checkedInAt": null
}
```

### 3. Get Tickets by Booking

Returns an array of issued tickets belonging to a specific booking owned by the current user.

`GET /bookings/{id}/tickets`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | `Bearer {{access_token}}` | Yes | Valid Bearer access JWT |

**Path Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | `Long` | Yes | Numeric booking ID |

**Response:** an array of tickets; body example not specified in the source document.

### 4. Retrieve Protected QR Code

Streams binary PNG QR image data (`Content-Type: image/png`, `Cache-Control: no-store`) for an eligible paid, unused ticket.

`GET /tickets/{id}/qr`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | `Bearer {{access_token}}` | Yes | Valid Bearer access JWT |

**Path Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | `Long` | Yes | Numeric ticket ID |

**Response:** binary PNG stream (`Content-Type: image/png`, `Cache-Control: no-store`).

### 5. Check-in Ticket

Validates and consumes a ticket once during the check-in window (30 minutes before showtime through 15 minutes after start). Restricted to `STAFF` or `ADMIN` roles.

`POST /tickets/check-in`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | `Bearer {{access_token}}` | Yes | Valid Bearer JWT for `STAFF` or `ADMIN` |
| `Content-Type` | `application/json` | Yes | JSON payload format |

**Request Body**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `ticketCode` | string | Yes | Scanned ticket credential starting with `TKT-` followed by 43 URL-safe Base64 characters |

```json
{
  "ticketCode": "<scanned-ticket-code>"
}
```

**Response `200 OK`**

```json
{
  "ticketId": 1,
  "bookingItemId": 12,
  "checkedIn": true,
  "checkedInAt": "2026-12-14T10:00:00Z",
  "checkedInBy": 14,
  "message": "Ticket checked in successfully"
}
```

---

## Auditoriums API (Module: auditoriums)

Manages cinema halls (auditoriums), their seat matrix and pricing tiers. GET endpoints are public and return the CineLux AuditoriumView shape, while POST and PUT return AuditoriumResponse. Creating an auditorium does not automatically create seats.

### 1. Get All Auditoriums

Retrieves all auditoriums in the CineLux AuditoriumView shape (including matrix, seats and pricing tiers).

`GET /auditoriums`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Accept` | application/json | Yes | Expected response format (public, no authentication) |

**Response `200 OK` — `AuditoriumView[]`**

```json
[
{
  "id": "1",
  "name": "Hall A",
  "code": "HALL-A",
  "tag": "IMAX",
  "status": "ACTIVE",
  "features": ["Dolby Atmos"],
  "curvedScreenLabel": "Curved 24m screen",
  "specs": { "spacing": "1200mm", "aisle": "900mm", "incline": "12.5°" },
  "pricingTiers": {
    "STANDARD": { "label": "Standard", "price": 5.00 }
  },
  "matrix": { "rows": ["A", "B"], "columns": 16, "aisleAfterColumn": 8 },
  "seats": [
    { "id": "A1", "row": "A", "col": 1, "tier": "STANDARD",
      "price": 5.00, "status": "AVAILABLE", "accessible": false }
  ],
  "totalSeats": 32,
  "bookableSeats": 32,
  "calculatedMaxGross": 160.00,
  "utilization": 0
}
]
```

### 2. Get Auditorium by ID

Retrieves a single auditorium in the CineLux AuditoriumView shape.

`GET /auditoriums/{id}`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Accept` | application/json | Yes | Expected response format (public, no authentication) |

**Path Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | integer | Yes | Numeric unique identifier |

**Response `200 OK` — `AuditoriumView`**

```json
{
  "id": "1",
  "name": "Hall A",
  "code": "HALL-A",
  "tag": "IMAX",
  "status": "ACTIVE",
  "features": ["Dolby Atmos"],
  "curvedScreenLabel": "Curved 24m screen",
  "specs": { "spacing": "1200mm", "aisle": "900mm", "incline": "12.5°" },
  "pricingTiers": {
    "STANDARD": { "label": "Standard", "price": 5.00 }
  },
  "matrix": { "rows": ["A", "B"], "columns": 16, "aisleAfterColumn": 8 },
  "seats": [
    { "id": "A1", "row": "A", "col": 1, "tier": "STANDARD",
      "price": 5.00, "status": "AVAILABLE", "accessible": false }
  ],
  "totalSeats": 32,
  "bookableSeats": 32,
  "calculatedMaxGross": 160.00,
  "utilization": 0
}
```

### 3. Create Auditorium

Creates a new auditorium. Name and non-blank code must be unique (409 Conflict on duplicate). ADMIN only.

`POST /auditoriums`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | Bearer {{access_token}} | Yes | Valid Bearer access JWT with ADMIN role |
| Content-Type | application/json | Yes | Format of the request payload |

**Request Body (`AuditoriumRequest`)**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `name` | string | Yes | Max 50 chars, at least one letter or number, unique (case-insensitive) |
| `code` | string | No | Max 20 chars, unique when non-blank |
| `tag` | string | No | Max 50 chars (e.g. IMAX) |
| `curvedScreenLabel` | string | No | Max 100 chars |
| `seatSpacingMm` | integer | No | > 0 |
| `aisleWidthMm` | integer | No | > 0 |
| `inclineDegrees` | number | No | 0.0-45.0, max 1 decimal place |
| `features` | string[] | No | Each item non-blank, max 100 chars |
| `status` | enum | No | ACTIVE, MAINTENANCE, CLOSED |
| `aisleAfterColumn` | integer | No | > 0 and less than columnCount when both are set |
| `rowCount` | integer | No | 1-12 |
| `columnCount` | integer | No | 1-24 |
| `pricingTiers` | map | No | Keys: STANDARD, SWEET_SPOT, VIP_RECLINER, ADA_ACCESSIBLE; value { label (max 50), price (>= 0, 2 dp) } |

```json
{
  "name": "Hall A",
  "code": "HALL-A",
  "tag": "IMAX",
  "curvedScreenLabel": "Curved 24m screen",
  "seatSpacingMm": 1200,
  "aisleWidthMm": 900,
  "inclineDegrees": 12.5,
  "features": ["Dolby Atmos"],
  "status": "ACTIVE",
  "aisleAfterColumn": 8,
  "rowCount": 8,
  "columnCount": 16,
  "pricingTiers": {
    "STANDARD": { "label": "Standard", "price": 5.00 }
  }
}
```

**Response `201 Created` — `AuditoriumResponse`**

```json
{
  "id": 1,
  "name": "Hall A",
  "code": "HALL-A",
  "tag": "IMAX",
  "curvedScreenLabel": "Curved 24m screen",
  "seatSpacingMm": 1200,
  "aisleWidthMm": 900,
  "inclineDegrees": 12.5,
  "status": "ACTIVE",
  "aisleAfterColumn": 8,
  "rowCount": 8,
  "columnCount": 16,
  "totalSeats": 128,
  "features": ["Dolby Atmos"],
  "pricingTiers": {
    "STANDARD": { "label": "Standard", "price": 5.00 }
  },
  "createdAt": "2026-12-16T10:00:00",
  "updatedAt": "2026-12-16T10:00:00"
}
```

### 4. Update Auditorium

Replaces an existing auditorium. Reducing rowCount/columnCount below existing seats is rejected with 400; delete seats first. ADMIN only.

`PUT /auditoriums/{id}`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | Bearer {{access_token}} | Yes | Valid Bearer access JWT with ADMIN role |
| Content-Type | application/json | Yes | Format of the request payload |

**Path Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | integer | Yes | Numeric unique identifier |

**Request Body (`AuditoriumRequest`)**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `name` | string | Yes | Max 50 chars, at least one letter or number, unique (case-insensitive) |
| `code` | string | No | Max 20 chars, unique when non-blank |
| `tag` | string | No | Max 50 chars (e.g. IMAX) |
| `curvedScreenLabel` | string | No | Max 100 chars |
| `seatSpacingMm` | integer | No | > 0 |
| `aisleWidthMm` | integer | No | > 0 |
| `inclineDegrees` | number | No | 0.0-45.0, max 1 decimal place |
| `features` | string[] | No | Each item non-blank, max 100 chars |
| `status` | enum | No | ACTIVE, MAINTENANCE, CLOSED |
| `aisleAfterColumn` | integer | No | > 0 and less than columnCount when both are set |
| `rowCount` | integer | No | 1-12 |
| `columnCount` | integer | No | 1-24 |
| `pricingTiers` | map | No | Keys: STANDARD, SWEET_SPOT, VIP_RECLINER, ADA_ACCESSIBLE; value { label (max 50), price (>= 0, 2 dp) } |

```json
{
  "name": "Hall A",
  "code": "HALL-A",
  "tag": "IMAX",
  "curvedScreenLabel": "Curved 24m screen",
  "seatSpacingMm": 1200,
  "aisleWidthMm": 900,
  "inclineDegrees": 12.5,
  "features": ["Dolby Atmos"],
  "status": "ACTIVE",
  "aisleAfterColumn": 8,
  "rowCount": 8,
  "columnCount": 16,
  "pricingTiers": {
    "STANDARD": { "label": "Standard", "price": 5.00 }
  }
}
```

**Response `200 OK` — `AuditoriumResponse`**

```json
{
  "id": 1,
  "name": "Hall A",
  "code": "HALL-A",
  "tag": "IMAX",
  "curvedScreenLabel": "Curved 24m screen",
  "seatSpacingMm": 1200,
  "aisleWidthMm": 900,
  "inclineDegrees": 12.5,
  "status": "ACTIVE",
  "aisleAfterColumn": 8,
  "rowCount": 8,
  "columnCount": 16,
  "totalSeats": 128,
  "features": ["Dolby Atmos"],
  "pricingTiers": {
    "STANDARD": { "label": "Standard", "price": 5.00 }
  },
  "createdAt": "2026-12-16T10:00:00",
  "updatedAt": "2026-12-16T10:00:00"
}
```

### 5. Delete Auditorium

Deletes an auditorium. Fails with 409 Conflict while seats, showtimes or other child records still reference it. ADMIN only.

`DELETE /auditoriums/{id}`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | Bearer {{access_token}} | Yes | Valid Bearer access JWT with ADMIN role |

**Path Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | integer | Yes | Numeric unique identifier |

**Response `200 OK`**

```json
{
  "timestamp": "2026-12-16T10:05:00",
  "status": 200,
  "message": "Auditorium deleted successfully",
  "id": 1
}
```

### 6. Get Auditorium Seat Layout

Returns the stored seat layout of an auditorium grouped by row. Public (covered by GET /auditoriums/**). Unknown auditorium returns 404.

`GET /auditoriums/{auditoriumId}/seat-layout`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Accept` | application/json | Yes | Expected response format (public, no authentication) |

**Path Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `auditoriumId` | integer | Yes | Numeric auditorium identifier |

**Response `200 OK` — `SeatLayoutResponse`**

```json
{
  "auditoriumId": 1,
  "auditoriumName": "Hall A",
  "totalSeats": 32,
  "rows": [
    {
      "row": "A",
      "seats": [
        { "id": 101, "number": 1, "label": "A1",
          "seatType": "STANDARD", "accessible": false }
      ]
    }
  ]
}
```

---

## Catalog API (Module: catalog)

Public movie catalog reads for the customer frontend. Auditorium catalog reads require an ADMIN bearer token because /catalog/auditoriums/** is not in the public permit list. Unknown ids return 404; a non-numeric id or invalid status returns 400.

### 1. Get Movie Catalog

Lists movies for the public catalog, optionally filtered by status and search keyword. status accepts COMING_SOON, NOW_SHOWING, ARCHIVED, or ALL/blank for no filter (case-insensitive; invalid value returns 400). search trims and filters by keyword when non-blank.

`GET /catalog/movies`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Accept` | application/json | Yes | Expected response format (public, no authentication) |

**Query Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `status` | string | No | COMING_SOON, NOW_SHOWING, ARCHIVED, ALL or blank |
| `search` | string | No | Keyword filter applied when non-blank |

**Response `200 OK` — `MovieCatalogResponse[]`**

```json
[
{
  "id": "1",
  "title": "Example Movie",
  "slug": "example-movie",
  "posterUrl": "/images/poster.jpg",
  "durationMinutes": 120,
  "director": "Jane Doe",
  "cast": ["Actor One"],
  "rating": "PG-13",
  "rottenTomatoesScore": 88,
  "genres": ["Action"],
  "formats": ["2D"],
  "status": "NOW_SHOWING",
  "releaseDate": "2026-12-01",
  "synopsis": "Short synopsis",
  "trailerUrl": "https://example.com/trailer",
  "distributor": "Example Distribution",
  "dcpStatus": "Ingested",
  "revenueSplitPercent": 50
}
]
```

### 2. Get Catalog Movie by ID

Retrieves a single movie from the public catalog.

`GET /catalog/movies/{id}`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Accept` | application/json | Yes | Expected response format (public, no authentication) |

**Path Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | integer | Yes | Numeric unique identifier |

**Response `200 OK` — `MovieCatalogResponse`**

```json
{
  "id": "1",
  "title": "Example Movie",
  "slug": "example-movie",
  "posterUrl": "/images/poster.jpg",
  "durationMinutes": 120,
  "director": "Jane Doe",
  "cast": ["Actor One"],
  "rating": "PG-13",
  "rottenTomatoesScore": 88,
  "genres": ["Action"],
  "formats": ["2D"],
  "status": "NOW_SHOWING",
  "releaseDate": "2026-12-01",
  "synopsis": "Short synopsis",
  "trailerUrl": "https://example.com/trailer",
  "distributor": "Example Distribution",
  "dcpStatus": "Ingested",
  "revenueSplitPercent": 50
}
```

### 3. Get Auditorium Catalog

Lists auditoriums in catalog shape (specs, matrix, pricing tiers). ADMIN only.

`GET /catalog/auditoriums`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | Bearer {{access_token}} | Yes | Valid Bearer access JWT with ADMIN role |

**Response `200 OK` — `AuditoriumCatalogResponse[]`**

```json
[
{
  "id": "1",
  "name": "Hall A",
  "code": "HALL-A",
  "status": "ACTIVE",
  "features": ["Dolby Atmos"],
  "curvedScreenLabel": "Curved 24m screen",
  "specs": { "spacing": "1200mm", "aisle": "900mm", "incline": "12.5°" },
  "pricingTiers": {
    "STANDARD": { "label": "Standard", "price": 5.00 }
  },
  "matrix": { "rows": ["A", "B"], "columns": 16, "aisleAfterColumn": 8 },
  "tag": "IMAX",
  "totalSeats": 32
}
]
```

### 4. Get Catalog Auditorium by ID

Retrieves a single auditorium in catalog shape. ADMIN only.

`GET /catalog/auditoriums/{id}`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | Bearer {{access_token}} | Yes | Valid Bearer access JWT with ADMIN role |

**Path Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | integer | Yes | Numeric unique identifier |

**Response `200 OK` — `AuditoriumCatalogResponse`**

```json
{
  "id": "1",
  "name": "Hall A",
  "code": "HALL-A",
  "status": "ACTIVE",
  "features": ["Dolby Atmos"],
  "curvedScreenLabel": "Curved 24m screen",
  "specs": { "spacing": "1200mm", "aisle": "900mm", "incline": "12.5°" },
  "pricingTiers": {
    "STANDARD": { "label": "Standard", "price": 5.00 }
  },
  "matrix": { "rows": ["A", "B"], "columns": 16, "aisleAfterColumn": 8 },
  "tag": "IMAX",
  "totalSeats": 32
}
```

---

## Classifications API (Module: classifications)

Movie age classifications (e.g. PG13). Reads are public; create, update and delete are ADMIN only.

### 1. Get All Classifications

Retrieves all movie classifications.

`GET /classifications`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Accept` | application/json | Yes | Expected response format (public, no authentication) |

**Response `200 OK` — `ClassificationResponse[]`**

```json
[
{
  "id": 1,
  "code": "PG13",
  "name": "Parental Guidance 13",
  "description": "Some material may be inappropriate for children under 13",
  "createdAt": "2026-12-16T10:00:00",
  "updatedAt": "2026-12-16T10:00:00"
}
]
```

Errors: 404 not found, 409 duplicate code or classification still used by movies, 400 validation or malformed body.

### 2. Get Classification by ID

Retrieves a single classification by its numeric ID.

`GET /classifications/{id}`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Accept` | application/json | Yes | Expected response format (public, no authentication) |

**Path Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | integer | Yes | Numeric unique identifier |

**Response `200 OK` — `ClassificationResponse`**

```json
{
  "id": 1,
  "code": "PG13",
  "name": "Parental Guidance 13",
  "description": "Some material may be inappropriate for children under 13",
  "createdAt": "2026-12-16T10:00:00",
  "updatedAt": "2026-12-16T10:00:00"
}
```

Errors: 404 not found, 409 duplicate code or classification still used by movies, 400 validation or malformed body.

### 3. Create Classification

Creates a new classification. ADMIN only.

`POST /classifications`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | Bearer {{access_token}} | Yes | Valid Bearer access JWT with ADMIN role |
| Content-Type | application/json | Yes | Format of the request payload |

**Request Body (`ClassificationRequest`)**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `code` | string | Yes | Max 10 chars, unique |
| `name` | string | Yes | Max 100 chars |
| `description` | string | No | Max 255 chars |

```json
{
  "code": "PG13",
  "name": "Parental Guidance 13",
  "description": "Some material may be inappropriate for children under 13"
}
```

**Response `201 Created` — `ClassificationResponse`**

```json
{
  "id": 1,
  "code": "PG13",
  "name": "Parental Guidance 13",
  "description": "Some material may be inappropriate for children under 13",
  "createdAt": "2026-12-16T10:00:00",
  "updatedAt": "2026-12-16T10:00:00"
}
```

Errors: 404 not found, 409 duplicate code or classification still used by movies, 400 validation or malformed body.

### 4. Update Classification

Replaces an existing classification. ADMIN only.

`PUT /classifications/{id}`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | Bearer {{access_token}} | Yes | Valid Bearer access JWT with ADMIN role |
| Content-Type | application/json | Yes | Format of the request payload |

**Path Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | integer | Yes | Numeric unique identifier |

**Request Body (`ClassificationRequest`)**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `code` | string | Yes | Max 10 chars, unique |
| `name` | string | Yes | Max 100 chars |
| `description` | string | No | Max 255 chars |

```json
{
  "code": "PG13",
  "name": "Parental Guidance 13",
  "description": "Some material may be inappropriate for children under 13"
}
```

**Response `200 OK` — `ClassificationResponse`**

```json
{
  "id": 1,
  "code": "PG13",
  "name": "Parental Guidance 13",
  "description": "Some material may be inappropriate for children under 13",
  "createdAt": "2026-12-16T10:00:00",
  "updatedAt": "2026-12-16T10:00:00"
}
```

Errors: 404 not found, 409 duplicate code or classification still used by movies, 400 validation or malformed body.

### 5. Delete Classification

Deletes a classification. Returns 204 No Content; 409 if still used by movies. ADMIN only.

`DELETE /classifications/{id}`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | Bearer {{access_token}} | Yes | Valid Bearer access JWT with ADMIN role |

**Path Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | integer | Yes | Numeric unique identifier |

Errors: 404 not found, 409 duplicate code or classification still used by movies, 400 validation or malformed body.

---

## Seats API (Module: seats)

Stored seats per auditorium. Listing seats requires any valid bearer token; reading a single seat and all seat mutations are ADMIN only. One seat exists per (auditoriumId, rowLabel, seatNumber); duplicates return 409. Seat status values: AVAILABLE, BLOCKED.

### 1. Get All Seats

Lists all seats across auditoriums. Requires a valid bearer token.

`GET /seats`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | Bearer {{access_token}} | Yes | Valid Bearer access JWT (any authenticated role) |

**Response `200 OK` — `SeatResponse[]`**

```json
[
{
  "id": 101,
  "auditoriumId": 1,
  "auditoriumName": "Hall A",
  "rowLabel": "A",
  "seatNumber": 1,
  "seatType": "STANDARD",
  "accessible": false,
  "status": "AVAILABLE"
}
]
```

### 2. Get Seats by Auditorium

Lists all seats belonging to one auditorium. Requires a valid bearer token.

`GET /seats/auditorium/{auditoriumId}`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | Bearer {{access_token}} | Yes | Valid Bearer access JWT (any authenticated role) |

**Path Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `auditoriumId` | integer | Yes | Numeric auditorium identifier |

**Response `200 OK` — `SeatResponse[]`**

```json
[
{
  "id": 101,
  "auditoriumId": 1,
  "auditoriumName": "Hall A",
  "rowLabel": "A",
  "seatNumber": 1,
  "seatType": "STANDARD",
  "accessible": false,
  "status": "AVAILABLE"
}
]
```

### 3. Get Seat by ID

Retrieves a single seat. ADMIN only (not in the customer read allow-list).

`GET /seats/{id}`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | Bearer {{access_token}} | Yes | Valid Bearer access JWT with ADMIN role |

**Path Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | integer | Yes | Numeric unique identifier |

**Response `200 OK` — `SeatResponse`**

```json
{
  "id": 101,
  "auditoriumId": 1,
  "auditoriumName": "Hall A",
  "rowLabel": "A",
  "seatNumber": 1,
  "seatType": "STANDARD",
  "accessible": false,
  "status": "AVAILABLE"
}
```

### 4. Create Seat

Creates a single seat in an auditorium. ADMIN only.

`POST /seats`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | Bearer {{access_token}} | Yes | Valid Bearer access JWT with ADMIN role |
| Content-Type | application/json | Yes | Format of the request payload |

**Request Body (`SeatRequest`)**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `auditoriumId` | integer | Yes | Must exist |
| `rowLabel` | string | Yes | 1-3 letters; normalized to uppercase |
| `seatNumber` | integer | Yes | >= 1 |
| `seatType` | enum | No | STANDARD, SWEET_SPOT, VIP_RECLINER |
| `accessible` | boolean | No | Default false |

```json
{
  "auditoriumId": 1,
  "rowLabel": "A",
  "seatNumber": 1,
  "seatType": "STANDARD",
  "accessible": false
}
```

**Response `201 Created` — `SeatResponse`**

```json
{
  "id": 101,
  "auditoriumId": 1,
  "auditoriumName": "Hall A",
  "rowLabel": "A",
  "seatNumber": 1,
  "seatType": "STANDARD",
  "accessible": false,
  "status": "AVAILABLE"
}
```

### 5. Bulk Create Seats

Generates seats for an auditorium from row groups. Fails with 409 if the auditorium already has any seats (delete seats first), and rejects duplicate row ranges across groups and reversed fromRow/toRow. accessibleSeats only marks listed seats as accessible. ADMIN only.

`POST /seats/bulk`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | Bearer {{access_token}} | Yes | Valid Bearer access JWT with ADMIN role |
| Content-Type | application/json | Yes | Format of the request payload |

**Request Body (`SeatBulkRequest`)**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `auditoriumId` | integer | Yes | Target auditorium |
| `seatsPerRow` | integer | Yes | 1-50 |
| `rowGroups` | array | Yes | Non-empty; each item has fromRow, toRow (single letter, fromRow <= toRow) and seatType (STANDARD, SWEET_SPOT, VIP_RECLINER) |
| `accessibleSeats` | string[] | No | Seat labels to mark accessible, e.g. C1 |

```json
{
  "auditoriumId": 1,
  "seatsPerRow": 16,
  "rowGroups": [
    { "fromRow": "A", "toRow": "B", "seatType": "STANDARD" },
    { "fromRow": "C", "toRow": "C", "seatType": "VIP_RECLINER" }
  ],
  "accessibleSeats": ["B1", "B16"]
}
```

**Response `201 Created` — `SeatResponse[]`**

```json
[
{
  "id": 101,
  "auditoriumId": 1,
  "auditoriumName": "Hall A",
  "rowLabel": "A",
  "seatNumber": 1,
  "seatType": "STANDARD",
  "accessible": false,
  "status": "AVAILABLE"
}
]
```

### 6. Update Seat

Replaces an existing seat. ADMIN only.

`PUT /seats/{id}`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | Bearer {{access_token}} | Yes | Valid Bearer access JWT with ADMIN role |
| Content-Type | application/json | Yes | Format of the request payload |

**Path Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | integer | Yes | Numeric unique identifier |

**Request Body (`SeatRequest`)**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `auditoriumId` | integer | Yes | Must exist |
| `rowLabel` | string | Yes | 1-3 letters; normalized to uppercase |
| `seatNumber` | integer | Yes | >= 1 |
| `seatType` | enum | No | STANDARD, SWEET_SPOT, VIP_RECLINER |
| `accessible` | boolean | No | Default false |

```json
{
  "auditoriumId": 1,
  "rowLabel": "A",
  "seatNumber": 1,
  "seatType": "STANDARD",
  "accessible": false
}
```

**Response `200 OK` — `SeatResponse`**

```json
{
  "id": 101,
  "auditoriumId": 1,
  "auditoriumName": "Hall A",
  "rowLabel": "A",
  "seatNumber": 1,
  "seatType": "STANDARD",
  "accessible": false,
  "status": "AVAILABLE"
}
```

### 7. Delete Seat

Deletes a single seat. ADMIN only.

`DELETE /seats/{id}`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | Bearer {{access_token}} | Yes | Valid Bearer access JWT with ADMIN role |

**Path Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | integer | Yes | Numeric unique identifier |

**Response `200 OK`**

```json
{ "message": "Seat deleted successfully" }
```

### 8. Delete All Seats of Auditorium

Deletes all seats of an auditorium (all-or-nothing for that auditorium). ADMIN only.

`DELETE /seats/auditorium/{auditoriumId}`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | Bearer {{access_token}} | Yes | Valid Bearer access JWT with ADMIN role |

**Path Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `auditoriumId` | integer | Yes | Numeric auditorium identifier |

**Response `200 OK`**

```json
{ "message": "All seats of the auditorium deleted successfully" }
```

---

## Showtimes & Schedule API (Module: showtimes)

Customer-facing showtime reads are public; creating, updating, changing status and deleting showtimes are ADMIN only. ShowtimeStatus values: SCHEDULED, ON_SALE, CANCELLED, COMPLETED (CANCELLED and COMPLETED are terminal).

### 1. Get All Showtimes

Lists all showtimes.

`GET /showtimes`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Accept` | application/json | Yes | Expected response format (public, no authentication) |

**Response `200 OK` — `ShowtimeResponse[]`**

```json
[
{
  "id": 10,
  "movieId": 1,
  "movieTitle": "Example Movie",
  "auditoriumId": 1,
  "auditoriumName": "Hall A",
  "startsAt": "2026-12-20T19:00:00+07:00",
  "endsAt": "2026-12-20T21:00:00+07:00",
  "basePrice": 5.00,
  "status": "SCHEDULED"
}
]
```

### 2. Get Showtime by ID

Retrieves a single showtime by its numeric ID.

`GET /showtimes/{id}`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Accept` | application/json | Yes | Expected response format (public, no authentication) |

**Path Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | integer | Yes | Numeric unique identifier |

**Response `200 OK` — `ShowtimeResponse`**

```json
{
  "id": 10,
  "movieId": 1,
  "movieTitle": "Example Movie",
  "auditoriumId": 1,
  "auditoriumName": "Hall A",
  "startsAt": "2026-12-20T19:00:00+07:00",
  "endsAt": "2026-12-20T21:00:00+07:00",
  "basePrice": 5.00,
  "status": "SCHEDULED"
}
```

### 3. Create Showtime

Schedules a movie in an auditorium. ADMIN only.

`POST /showtimes`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | Bearer {{access_token}} | Yes | Valid Bearer access JWT with ADMIN role |
| Content-Type | application/json | Yes | Format of the request payload |

**Request Body (`ShowtimeRequest`)**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `movieId` | integer | Yes | Movie must exist and not be ARCHIVED |
| `auditoriumId` | integer | Yes | Auditorium must exist |
| `startsAt` | OffsetDateTime (ISO-8601) | Yes | Must be in the future |
| `endsAt` | OffsetDateTime (ISO-8601) | No | Defaults to startsAt + movie.durationMinutes (movie must have a duration if omitted) |
| `basePrice` | number | Yes | >= 0, max 2 decimals |

```json
{
  "movieId": 1,
  "auditoriumId": 1,
  "startsAt": "2026-12-20T19:00:00+07:00",
  "endsAt": "2026-12-20T21:00:00+07:00",
  "basePrice": 5.00
}
```

**Response `201 Created` — `ShowtimeResponse`**

```json
{
  "id": 10,
  "movieId": 1,
  "movieTitle": "Example Movie",
  "auditoriumId": 1,
  "auditoriumName": "Hall A",
  "startsAt": "2026-12-20T19:00:00+07:00",
  "endsAt": "2026-12-20T21:00:00+07:00",
  "basePrice": 5.00,
  "status": "SCHEDULED"
}
```

Overlap rule: a 15-minute cleaning buffer is applied on both sides when checking overlap in the same auditorium (409 ShowtimeOverlapException); a database exclusion constraint is the final guard. Stored endsAt is the real end time, not including the buffer.

Errors: 400 validation / illegal state transition, 404 showtime, movie or auditorium not found, 409 overlap in the same auditorium.

### 4. Update Showtime

Replaces a showtime. Rejected if the showtime is CANCELLED or COMPLETED. ADMIN only.

`PUT /showtimes/{id}`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | Bearer {{access_token}} | Yes | Valid Bearer access JWT with ADMIN role |
| Content-Type | application/json | Yes | Format of the request payload |

**Path Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | integer | Yes | Numeric unique identifier |

**Request Body (`ShowtimeRequest`)**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `movieId` | integer | Yes | Movie must exist and not be ARCHIVED |
| `auditoriumId` | integer | Yes | Auditorium must exist |
| `startsAt` | OffsetDateTime (ISO-8601) | Yes | Must be in the future |
| `endsAt` | OffsetDateTime (ISO-8601) | No | Defaults to startsAt + movie.durationMinutes (movie must have a duration if omitted) |
| `basePrice` | number | Yes | >= 0, max 2 decimals |

```json
{
  "movieId": 1,
  "auditoriumId": 1,
  "startsAt": "2026-12-20T19:00:00+07:00",
  "endsAt": "2026-12-20T21:00:00+07:00",
  "basePrice": 5.00
}
```

**Response `200 OK` — `ShowtimeResponse`**

```json
{
  "id": 10,
  "movieId": 1,
  "movieTitle": "Example Movie",
  "auditoriumId": 1,
  "auditoriumName": "Hall A",
  "startsAt": "2026-12-20T19:00:00+07:00",
  "endsAt": "2026-12-20T21:00:00+07:00",
  "basePrice": 5.00,
  "status": "SCHEDULED"
}
```

Overlap rule: a 15-minute cleaning buffer is applied on both sides when checking overlap in the same auditorium (409 ShowtimeOverlapException); a database exclusion constraint is the final guard. Stored endsAt is the real end time, not including the buffer.

Errors: 400 validation / illegal state transition, 404 showtime, movie or auditorium not found, 409 overlap in the same auditorium.

### 5. Update Showtime Status

Transitions a showtime status. Allowed: SCHEDULED -> ON_SALE, SCHEDULED -> CANCELLED, ON_SALE -> CANCELLED, ON_SALE -> COMPLETED. Cancelling a showtime that has already started and completing one before its endsAt are rejected with 400. ADMIN only.

`PATCH /showtimes/{id}/status`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | Bearer {{access_token}} | Yes | Valid Bearer access JWT with ADMIN role |
| Content-Type | application/json | Yes | Format of the request payload |

**Path Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | integer | Yes | Numeric unique identifier |

**Request Body**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `status` | enum | Yes | SCHEDULED, ON_SALE, CANCELLED, COMPLETED |

```json
{ "status": "ON_SALE" }
```

**Response `200 OK` — `ShowtimeResponse`**

```json
{
  "id": 10,
  "movieId": 1,
  "movieTitle": "Example Movie",
  "auditoriumId": 1,
  "auditoriumName": "Hall A",
  "startsAt": "2026-12-20T19:00:00+07:00",
  "endsAt": "2026-12-20T21:00:00+07:00",
  "basePrice": 5.00,
  "status": "SCHEDULED"
}
```

### 6. Delete Showtime

Hard-deletes a showtime only when nothing references it; a showtime with seat-hold history (or other FK references) returns 409, so cancel via status instead in that case. ADMIN only.

`DELETE /showtimes/{id}`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | Bearer {{access_token}} | Yes | Valid Bearer access JWT with ADMIN role |

**Path Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | integer | Yes | Numeric unique identifier |

**Response `200 OK`**

```json
{ "message": "Showtime deleted successfully" }
```

### 7. Get Schedule

Returns the screening schedule grouped by day and hall. from is a required ISO date; to defaults to from + 6 days. Invalid or missing date returns 400. Example: GET /schedule?from=2026-12-16&to=2026-12-22

`GET /schedule`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Accept` | application/json | Yes | Expected response format (public, no authentication) |

**Query Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `from` | date (yyyy-MM-dd) | Yes | First day of the schedule range |
| `to` | date (yyyy-MM-dd) | No | Last day; defaults to from + 6 days |

**Response `200 OK` — `ScheduleResponse`**

```json
{
  "date": "2026-12-16",
  "timelineWindow": { "startHour": 10, "endHour": 24, "stepMinutes": 30 },
  "days": [
    {
      "date": "2026-12-16",
      "halls": [
        {
          "hallId": "1",
          "sessions": [
            { "id": "10", "movieId": "1", "startTime": "19:00",
              "endTime": "21:00", "basePrice": 5.00 }
          ]
        }
      ]
    }
  ]
}
```

---

## CineLux Admin API (Module: cinelux-admin)

Frontend contract endpoints for the admin dashboard, all under /admin/** and ADMIN only: auditorium layout editing, movie management/import and the admin showtime planner.

### 1. Update Auditorium Layout

Replaces the seat layout of an auditorium. matrix.rows must be non-empty and matrix.columns >= 1 (rows are trimmed and uppercased). pricingTiers must be non-empty; an unknown tier key returns 400. seats[] entries with an id such as "A1" override the default tier/accessibility/blocked status; an id outside the matrix returns 400. Updating the layout replaces all stored seats. ADMIN only.

`PUT /admin/auditoriums/{id}/layout`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | Bearer {{access_token}} | Yes | Valid Bearer access JWT with ADMIN role |
| Content-Type | application/json | Yes | Format of the request payload |

**Path Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | integer | Yes | Numeric unique identifier |

**Request Body (`LayoutRequest`)**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `matrix` | object | Yes | { rows: string[], columns: integer, aisleAfterColumn: integer } |
| `pricingTiers` | map | Yes | Keys: STANDARD, SWEET_SPOT, VIP_RECLINER, ADA_ACCESSIBLE; value { label, price } |
| `seats` | array | No | Per-seat overrides: { id, row, col, tier, status, accessible } |
| totalSeats / bookableSeats | integer | No | Layout totals sent by the frontend |
| `calculatedMaxGross` | number | No | Maximum gross sent by the frontend |

```json
{
  "matrix": { "rows": ["A", "B"], "columns": 16, "aisleAfterColumn": 8 },
  "pricingTiers": {
    "STANDARD": { "label": "Standard", "price": 5.00 },
    "VIP_RECLINER": { "label": "VIP Recliner", "price": 12.00 }
  },
  "seats": [
    { "id": "A1", "row": "A", "col": 1, "tier": "VIP_RECLINER",
      "status": "BLOCKED", "accessible": true }
  ],
  "totalSeats": 32,
  "bookableSeats": 31,
  "calculatedMaxGross": 200.00
}
```

**Response `200 OK` — `AuditoriumView`**

```json
{
  "id": "1",
  "name": "Hall A",
  "code": "HALL-A",
  "tag": "IMAX",
  "status": "ACTIVE",
  "features": ["Dolby Atmos"],
  "curvedScreenLabel": "Curved 24m screen",
  "specs": { "spacing": "1200mm", "aisle": "900mm", "incline": "12.5°" },
  "pricingTiers": {
    "STANDARD": { "label": "Standard", "price": 5.00 }
  },
  "matrix": { "rows": ["A", "B"], "columns": 16, "aisleAfterColumn": 8 },
  "seats": [
    { "id": "A1", "row": "A", "col": 1, "tier": "STANDARD",
      "price": 5.00, "status": "AVAILABLE", "accessible": false }
  ],
  "totalSeats": 32,
  "bookableSeats": 32,
  "calculatedMaxGross": 160.00,
  "utilization": 0
}
```

### 2. Create Movie (Admin)

Creates a movie. title and director are required. ADMIN only.

`POST /admin/movies`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | Bearer {{access_token}} | Yes | Valid Bearer access JWT with ADMIN role |
| Content-Type | application/json | Yes | Format of the request payload |

**Request Body (`MovieRequest`)**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `title` | string | Yes (create) | Required on create and on each import item |
| `director` | string | Yes (create) | Required on create |
| description / synopsis | string | No |  |
| `durationMinutes` | integer | No | 1-600 |
| `posterUrl` | string | No | http(s) URL or /... path |
| `status` | enum | No | COMING_SOON, NOW_SHOWING, ARCHIVED |
| `movieScore` | number | No | 0-10, 1 decimal place |
| `rottenTomatoesScore` | integer | No | 0-100 |
| `releaseDate` | date (yyyy-MM-dd) | No |  |
| trailerUrl / dcpStatus / distributor / rating | string | No |  |
| cast / formats / genres | string[] | No |  |
| `revenueSplitPercent` | number | No | 0-100 |
| `runWeeks` | integer | No | 0-520 |
| `classificationId` | integer | No |  |
| `genreIds` | integer[] | No |  |

```json
{
  "title": "Example Movie",
  "director": "Jane Doe",
  "durationMinutes": 120,
  "status": "NOW_SHOWING",
  "releaseDate": "2026-12-01",
  "genres": ["Action"],
  "formats": ["2D"]
}
```

**Response `201 Created` — `MovieView`**

```json
{
  "id": "1",
  "title": "Example Movie",
  "slug": "example-movie",
  "status": "NOW_SHOWING",
  "director": "Jane Doe",
  "durationMinutes": 120
}
```

MovieView adds: id (string), slug, runWeeks, hallCount, hallNames, screeningsPerWeek, avgOccupancyRate, grossVelocity and nextScreening (ScreeningView with id, date, startTime, endTime, hallId, hallName, basePrice, capacity, bookedSeats, occupancyPercent, status).

### 3. Update Movie (Admin)

Partially updates a movie: all fields are optional, omitted fields keep their current value and an empty string clears text fields. ADMIN only.

`PUT /admin/movies/{id}`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | Bearer {{access_token}} | Yes | Valid Bearer access JWT with ADMIN role |
| Content-Type | application/json | Yes | Format of the request payload |

**Path Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | integer | Yes | Numeric unique identifier |

**Request Body (`MovieUpdateRequest`)**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `title` | string | Yes (create) | Required on create and on each import item |
| `director` | string | Yes (create) | Required on create |
| description / synopsis | string | No |  |
| `durationMinutes` | integer | No | 1-600 |
| `posterUrl` | string | No | http(s) URL or /... path |
| `status` | enum | No | COMING_SOON, NOW_SHOWING, ARCHIVED |
| `movieScore` | number | No | 0-10, 1 decimal place |
| `rottenTomatoesScore` | integer | No | 0-100 |
| `releaseDate` | date (yyyy-MM-dd) | No |  |
| trailerUrl / dcpStatus / distributor / rating | string | No |  |
| cast / formats / genres | string[] | No |  |
| `revenueSplitPercent` | number | No | 0-100 |
| `runWeeks` | integer | No | 0-520 |
| `classificationId` | integer | No |  |
| `genreIds` | integer[] | No |  |

```json
{
  "title": "Example Movie",
  "director": "Jane Doe",
  "durationMinutes": 120,
  "status": "NOW_SHOWING",
  "releaseDate": "2026-12-01",
  "genres": ["Action"],
  "formats": ["2D"]
}
```

**Response `200 OK` — `MovieView`**

```json
{
  "id": "1",
  "title": "Example Movie",
  "slug": "example-movie",
  "status": "NOW_SHOWING",
  "director": "Jane Doe",
  "durationMinutes": 120
}
```

MovieView adds: id (string), slug, runWeeks, hallCount, hallNames, screeningsPerWeek, avgOccupancyRate, grossVelocity and nextScreening (ScreeningView with id, date, startTime, endTime, hallId, hallName, basePrice, capacity, bookedSeats, occupancyPercent, status).

### 4. Delete Movie (Admin)

Deletes a movie and returns the deleted movie snapshot. ADMIN only.

`DELETE /admin/movies/{id}`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | Bearer {{access_token}} | Yes | Valid Bearer access JWT with ADMIN role |

**Path Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | integer | Yes | Numeric unique identifier |

**Response `200 OK` — `MovieView, deleted snapshot`**

```json
{
  "id": "1",
  "title": "Example Movie",
  "slug": "example-movie"
}
```

### 5. Import Movies (Admin)

Bulk upserts movies: an item matches an existing movie by numeric id or slug, otherwise it is created. Each item must include title; the default status is COMING_SOON when status is absent. ADMIN only.

`POST /admin/movies/import`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | Bearer {{access_token}} | Yes | Valid Bearer access JWT with ADMIN role |
| Content-Type | application/json | Yes | Format of the request payload |

**Request Body**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `movies` | MovieImportItem[] | Yes | Items accept the MovieRequest fields plus optional id / slug for matching |

```json
{
  "movies": [
    {
      "title": "Example Movie",
      "slug": "example-movie",
      "director": "Jane Doe",
      "durationMinutes": 120,
      "status": "NOW_SHOWING"
    }
  ]
}
```

**Response `200 OK` — `MovieView[]`**

```json
[
  {
    "id": "1",
    "title": "Example Movie",
    "slug": "example-movie"
  }
]
```

MovieView adds: id (string), slug, runWeeks, hallCount, hallNames, screeningsPerWeek, avgOccupancyRate, grossVelocity and nextScreening (ScreeningView with id, date, startTime, endTime, hallId, hallName, basePrice, capacity, bookedSeats, occupancyPercent, status).

### 6. Get Admin Showtimes (Day)

Returns the admin planner view for one day: timeline window, KPIs and sessions grouped by hall. date defaults to today. ADMIN only.

`GET /admin/showtimes`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | Bearer {{access_token}} | Yes | Valid Bearer access JWT with ADMIN role |

**Query Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `date` | date (yyyy-MM-dd) | No | Defaults to today |

**Response `200 OK` — `AdminShowtimeDayView`**

```json
{
  "date": "2026-12-16",
  "timelineWindow": { "startHour": 10, "endHour": 24, "stepMinutes": 30 },
  "kpis": {
    "scheduledShows": 4,
    "collisionStatus": "No Collisions",
    "occupancyPercent": 25,
    "dayGross": 320.00,
    "sanitizationPercent": 100
  },
  "halls": [
    {
      "hallId": "1",
      "hallName": "Hall A",
      "tag": "IMAX",
      "capacity": 128,
      "sessions": [
        {
          "id": "10", "date": "2026-12-16", "movieId": "1",
          "movieTitle": "Example Movie",
          "moviePosterUrl": "/images/poster.jpg",
          "hallId": "1", "hallName": "Hall A", "tag": "IMAX",
          "capacity": 128, "startTime": "19:00", "endTime": "21:00",
          "basePrice": 5.00, "occupancyPercent": 9,
          "bookedSeats": 12, "availableSeats": 116,
          "status": "SCHEDULED", "grossRevenue": 60.00,
          "cleaningBufferMinutes": 20, "vipPodReserve": 0
        }
      ]
    }
  ]
}
```

Rules: creating for an ARCHIVED movie returns 400. Overlap with another session in the same hall, including cleaningBufferMinutes on both sides, returns 409 "Collision: ...". Create always stores status = SCHEDULED and clears any status override.

Derived display fields (timelineWindow, kpis, occupancyPercent, dayGross, sanitizationPercent, grossRevenue, collisionStatus) are computed values; treat them as display data.

### 7. Get Admin Showtimes (Week)

Returns 7 days of admin planner views starting at date. ADMIN only.

`GET /admin/showtimes/week`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | Bearer {{access_token}} | Yes | Valid Bearer access JWT with ADMIN role |

**Query Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `date` | date (yyyy-MM-dd) | No | First day of the 7-day range |

**Response `200 OK` — `AdminWeekView`**

```json
{
  "weekStart": "2026-12-16",
  "timelineWindow": { "startHour": 10, "endHour": 24, "stepMinutes": 30 },
  "days": []
}
```

Rules: creating for an ARCHIVED movie returns 400. Overlap with another session in the same hall, including cleaningBufferMinutes on both sides, returns 409 "Collision: ...". Create always stores status = SCHEDULED and clears any status override.

Derived display fields (timelineWindow, kpis, occupancyPercent, dayGross, sanitizationPercent, grossRevenue, collisionStatus) are computed values; treat them as display data.

### 8. Create Admin Showtime

Creates a showtime from the admin planner. ADMIN only.

`POST /admin/showtimes`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | Bearer {{access_token}} | Yes | Valid Bearer access JWT with ADMIN role |
| Content-Type | application/json | Yes | Format of the request payload |

**Request Body (`ShowtimeUpsertRequest`)**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `date` | date (yyyy-MM-dd) | No | Defaults to today on create |
| `hallId` | string/number | Yes (create) | Auditorium id |
| `movieId` | string/number | Yes (create) | Movie id |
| `movieTitle` | string | No | Ignored for persistence (movie comes from movieId) |
| `startTime` | time (HH:mm) | Yes (create) |  |
| `endTime` | time (HH:mm) | No | Defaults to startTime + movie duration on create |
| `basePrice` | number | Yes (create) |  |
| occupancyPercent / grossRevenue | number | No | Ignored / computed |
| status / statusOverride | string | No | On update, sets the status override label |
| `cleaningBufferMinutes` | integer | No | Defaults to 20 |
| `vipPodReserve` | integer | No | Defaults to 0 |

```json
{
  "date": "2026-12-16",
  "hallId": "1",
  "movieId": "1",
  "startTime": "19:00",
  "endTime": "21:00",
  "basePrice": 5.00,
  "cleaningBufferMinutes": 20
}
```

**Response `201 Created` — `AdminSessionView`**

```json
{
  "id": "10",
  "date": "2026-12-16",
  "movieId": "1",
  "movieTitle": "Example Movie",
  "hallId": "1",
  "hallName": "Hall A",
  "startTime": "19:00",
  "endTime": "21:00",
  "basePrice": 5.00,
  "status": "SCHEDULED",
  "cleaningBufferMinutes": 20,
  "vipPodReserve": 0
}
```

Rules: creating for an ARCHIVED movie returns 400. Overlap with another session in the same hall, including cleaningBufferMinutes on both sides, returns 409 "Collision: ...". Create always stores status = SCHEDULED and clears any status override.

Derived display fields (timelineWindow, kpis, occupancyPercent, dayGross, sanitizationPercent, grossRevenue, collisionStatus) are computed values; treat them as display data.

### 9. Update Admin Showtime

Partially updates a showtime: omitted fields keep their current values, and the update cannot create an overlap with another session (excluding itself). ADMIN only.

`PUT /admin/showtimes/{id}`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | Bearer {{access_token}} | Yes | Valid Bearer access JWT with ADMIN role |
| Content-Type | application/json | Yes | Format of the request payload |

**Path Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | integer | Yes | Numeric unique identifier |

**Request Body (`ShowtimeUpsertRequest`)**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `date` | date (yyyy-MM-dd) | No | Defaults to today on create |
| `hallId` | string/number | Yes (create) | Auditorium id |
| `movieId` | string/number | Yes (create) | Movie id |
| `movieTitle` | string | No | Ignored for persistence (movie comes from movieId) |
| `startTime` | time (HH:mm) | Yes (create) |  |
| `endTime` | time (HH:mm) | No | Defaults to startTime + movie duration on create |
| `basePrice` | number | Yes (create) |  |
| occupancyPercent / grossRevenue | number | No | Ignored / computed |
| status / statusOverride | string | No | On update, sets the status override label |
| `cleaningBufferMinutes` | integer | No | Defaults to 20 |
| `vipPodReserve` | integer | No | Defaults to 0 |

```json
{
  "date": "2026-12-16",
  "hallId": "1",
  "movieId": "1",
  "startTime": "19:00",
  "endTime": "21:00",
  "basePrice": 5.00,
  "cleaningBufferMinutes": 20
}
```

**Response `200 OK` — `AdminSessionView`**

```json
{
  "id": "10",
  "date": "2026-12-16",
  "movieId": "1",
  "movieTitle": "Example Movie",
  "hallId": "1",
  "hallName": "Hall A",
  "startTime": "19:00",
  "endTime": "21:00",
  "basePrice": 5.00,
  "status": "SCHEDULED",
  "cleaningBufferMinutes": 20,
  "vipPodReserve": 0
}
```

Rules: creating for an ARCHIVED movie returns 400. Overlap with another session in the same hall, including cleaningBufferMinutes on both sides, returns 409 "Collision: ...". Create always stores status = SCHEDULED and clears any status override.

Derived display fields (timelineWindow, kpis, occupancyPercent, dayGross, sanitizationPercent, grossRevenue, collisionStatus) are computed values; treat them as display data.

### 10. Delete Admin Showtime

Cancels the showtime (status CANCELLED); it does not delete the row. ADMIN only.

`DELETE /admin/showtimes/{id}`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | Bearer {{access_token}} | Yes | Valid Bearer access JWT with ADMIN role |

**Path Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | integer | Yes | Numeric unique identifier |

**Response `200 OK` — `AdminSessionView with status CANCELLED`**

```json
{
  "id": "10",
  "date": "2026-12-16",
  "movieId": "1",
  "hallId": "1",
  "startTime": "19:00",
  "endTime": "21:00",
  "status": "CANCELLED"
}
```

---

## Showtime Seat Map & Holds API (Module: cinelux-seats)

Customer-facing seat map and short-lived seat holds for one showtime. Seat identifiers are labels such as A1 (unlike the numeric seat IDs used by the Seat Holds API module). Holds last 300 seconds and are tied to the authenticated user id from the JWT.

### 1. Get Showtime Seat Map

Returns the seat map for a showtime with per-seat tier, price and status (AVAILABLE, BLOCKED, HELD, SOLD). Sold seats come from confirmed bookings; held seats from active, non-expired seat holds. Public.

`GET /showtimes/{showtimeId}/seats`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Accept` | application/json | Yes | Expected response format (public, no authentication) |

**Path Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `showtimeId` | integer | Yes | Numeric showtime identifier |

**Response `200 OK` — `SeatMapView`**

```json
{
  "showtimeId": "10",
  "movieId": "1",
  "movieTitle": "Example Movie",
  "hallId": "1",
  "hallName": "Hall A",
  "showtimeLabel": "Example Movie (IMAX) • Mon, Dec 16 • 19:00 • 12/128 seats (9% Booked)",
  "curvedScreenLabel": "Curved 24m screen",
  "holdDurationSeconds": 300,
  "matrix": { "rows": ["A", "B"], "columns": 16, "aisleAfterColumn": 8 },
  "pricingTiers": {
    "STANDARD": { "label": "Standard", "price": 5.00 }
  },
  "seats": [
    { "id": "A1", "row": "A", "col": 1, "tier": "STANDARD",
      "price": 5.00, "status": "AVAILABLE", "accessible": false }
  ]
}
```

### 2. Hold Showtime Seats

Holds the selected seats for the authenticated user for 300 seconds. Empty seat list or missing body returns 400; an unknown seat label in this auditorium returns 404; a blocked, already held or sold seat returns 409 ("Seats no longer available: ...").

`POST /showtimes/{showtimeId}/hold`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | Bearer {{access_token}} | Yes | Valid Bearer access JWT (any authenticated role) |
| Content-Type | application/json | Yes | Format of the request payload |

**Path Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `showtimeId` | integer | Yes | Numeric showtime identifier |

**Request Body**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `seatIds` | string[] | Yes | Seat labels such as A1, matching SeatView.id in the seat map (case-insensitive) |

```json
{ "seatIds": ["A1", "A2"] }
```

**Response `200 OK` — `HoldView`**

```json
{
  "holdCode": "#HLD-1A2B3C4D",
  "showtimeId": "10",
  "seatIds": ["A1", "A2"],
  "expiresInSeconds": 300
}
```

### 3. Release Showtime Seats

Releases the caller's active holds for the given seats. Only holds owned by the caller are released; released is always true when the call succeeds.

`POST /showtimes/{showtimeId}/release`

**Headers**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `Authorization` | Bearer {{access_token}} | Yes | Valid Bearer access JWT (any authenticated role) |
| Content-Type | application/json | Yes | Format of the request payload |

**Path Parameters**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `showtimeId` | integer | Yes | Numeric showtime identifier |

**Request Body**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `seatIds` | string[] | Yes | Seat labels such as A1, matching SeatView.id in the seat map (case-insensitive) |

```json
{ "seatIds": ["A1", "A2"] }
```

**Response `200 OK` — `ReleaseView`**

```json
{ "showtimeId": "10", "seatIds": ["A1", "A2"], "released": true }
```
---

## Data Reference & HTTP Status Codes

### 1. Enum & Status Reference Values

| Enum Key | Allowed Values | Description |
| --- | --- | --- |
| `Role` | `CUSTOMER`, `STAFF`, `ADMIN` | User role claims encoded in HS256 JWT |
| `SeatHoldStatus` | `ACTIVE`, `RELEASED`, `EXPIRED`, `BOOKED` | Lifecycle states for temporary seat holds |
| `PaymentStatus` | `PENDING`, `SUCCESS`, `SUCCESS_LATE`, `FAILED`, `EXPIRED`, `REFUNDED` | Bakong KHQR transaction verification statuses |
| `BookingStatus` | `PENDING_PAYMENT`, `CONFIRMED`, `CANCELLED`, `EXPIRED` | Booking lifecycle states |

| `AuditoriumStatus` | `ACTIVE`, `MAINTENANCE`, `CLOSED` | Auditorium availability state |
| `MovieStatus` | `COMING_SOON`, `NOW_SHOWING`, `ARCHIVED` | Catalog / CineLux movie lifecycle state |
| `SeatTier` | `STANDARD`, `SWEET_SPOT`, `VIP_RECLINER`, `ADA_ACCESSIBLE` | Pricing tier keys used in auditorium layouts and seat maps |
| `SeatType` | `STANDARD`, `SWEET_SPOT`, `VIP_RECLINER` | Seat module seat classification |
| `SeatStatus` | `AVAILABLE`, `BLOCKED` | Stored seat state in the Seat module |
| `ShowtimeSeatStatus` | `AVAILABLE`, `BLOCKED`, `HELD`, `SOLD` | Per-showtime seat state in the CineLux seat map |
| `ShowtimeStatus` | `SCHEDULED`, `ON_SALE`, `CANCELLED`, `COMPLETED` | Showtime lifecycle; `CANCELLED` and `COMPLETED` are terminal |

### 2. Standard HTTP Status Codes

| Status | Meaning | Frontend Action |
| --- | --- | --- |
| `200 / 201 / 204` | Success | Handle response body or empty `204` response according to endpoint contract. |
| `400 Bad Request` | Validation / format error | Highlight invalid form fields, malformed JSON, or invalid ID/token format. |
| `401 Unauthorized` | Invalid or expired auth | Trigger single controlled token refresh or redirect user to sign in. |
| `403 Forbidden` | Insufficient role or CSRF error | Display permission denied message; verify CSRF header on auth mutations. |
| `404 Not Found` | Resource missing or unowned | Display resource unavailable message and refresh list state if applicable. |
| `409 Conflict` | Duplicate or business rule conflict | Show conflict message (e.g. duplicate genre name, duplicate ticket scan, or outside check-in window). |
| `429 Too Many Requests` | Rate limit exceeded | Respect `Retry-After` header and avoid automatic rapid retries. |
| `5xx Server Error` | Unexpected backend failure | Display recoverable error without exposing internals or blindly retrying mutations. |


### 3. Error Response Shapes

Error envelopes vary by module. Clients should branch on the HTTP status and read message; errors is a field -> message object where present. Common statuses: 400 validation/state error, 401 missing/invalid token, 403 insufficient role, 404 resource not found, 409 duplicate or conflict (overlap, in-use), 500 unexpected error. In production all endpoints except GET /health are denied until approved.

| Module | Error Shape |
| --- | --- |
| Auditorium, Catalog, Seat, Seat Layout, Showtime | { "timestamp", "status", "message" }, plus "errors" on validation failure |
| Classification, Genres | { "timestamp", "status", "error", "message", "path", "errors" } |
| CineLux / common (ApiExceptionHandler) | { "timestamp", "status", "error", "message", "path" } |

### 4. Verified Issues (Live Test Run — 16 December 2026)

Tested against the local dev profile with PostgreSQL and Redis: 96 of 111 automated checks passed. The following are real API issues or documentation mismatches found during testing; all other endpoints worked as documented, including permission checks (401/403).

| Area | Observed | Expected / Cause |
| --- | --- | --- |
| GET /catalog/auditoriums, GET /catalog/auditoriums/{id} | 403 even with an ADMIN token | /api/v1/catalog/** is missing from the SecurityConfig admin matcher; it falls through to denyAll() |
| Duplicate auditorium name | 500 "Unexpected server error" | Should be 409; AuditoriumExceptionHandler is shadowed by ApiExceptionHandler's generic Exception handler |
| GET /classifications/{unknown}, duplicate classification, delete classification in use | 500 | Should be 404 / 409 / 409; ClassificationExceptionHandler is shadowed by ApiExceptionHandler |
| Duplicate genre | 500 | Should be 409; GenreExceptionHandler is shadowed by ApiExceptionHandler |
| DELETE /admin/movies/{id} with remaining showtime | 500 | Should be 409 (MovieInUseException); same generic-handler shadowing |
| DELETE /showtimes/{id} after a seat hold was created (even released) | 409 "The request conflicts with existing data" | FK from seat_holds prevents the hard delete; callers should cancel via status instead |
---

## Endpoint Index

| # | Method | Path | Auth documented |
| --- | --- | --- | --- |
| 1 | `GET` | `/auth/csrf` | None |
| 2 | `POST` | `/auth/register` | None (CSRF exempt) |
| 3 | `POST` | `/auth/login` | None (CSRF exempt) |
| 4 | `POST` | `/auth/refresh` | Refresh cookie + `X-XSRF-TOKEN` |
| 5 | `POST` | `/auth/logout` | Refresh cookie + `X-XSRF-TOKEN` |
| 6 | `POST` | `/auth/logout-all` | Bearer + refresh cookie + `X-XSRF-TOKEN` |
| 7 | `POST` | `/auth/verify-email` | `X-XSRF-TOKEN` |
| 8 | `POST` | `/auth/resend-verification` | `X-XSRF-TOKEN` |
| 9 | `POST` | `/auth/forgot-password` | `X-XSRF-TOKEN` |
| 10 | `POST` | `/auth/reset-password` | `X-XSRF-TOKEN` |
| 11 | `GET` | `/users/me` | Bearer |
| 12 | `PATCH` | `/users/me` | Bearer |
| 13 | `PATCH` | `/users/me/password` | Bearer |
| 14 | `GET` | `/genres` | None |
| 15 | `POST` | `/genres` | Bearer (`ADMIN`) |
| 16 | `GET` | `/genres/{id}` | None documented |
| 17 | `PUT` | `/genres/{id}` | Bearer (`ADMIN`) |
| 18 | `DELETE` | `/genres/{id}` | Bearer (`ADMIN`) |
| 19 | `POST` | `/seat-holds` | Bearer |
| 20 | `GET` | `/seat-holds/me` | Bearer |
| 21 | `GET` | `/seat-holds/group/{holdGroupId}` | Bearer |
| 22 | `DELETE` | `/seat-holds/group/{holdGroupId}` | Bearer |
| 23 | `GET` | `/seat-holds/showtimes/{showtimeId}/unavailable-seats` | None documented |
| 24 | `POST` | `/bookings` | Bearer |
| 25 | `GET` | `/bookings/me` | Bearer |
| 26 | `GET` | `/bookings/me/{bookingId}` | Bearer |
| 27 | `GET` | `/booking-items/booking/{bookingId}` | Bearer |
| 28 | `POST` | `/payments` | Bearer |
| 29 | `GET` | `/payments/me/{id}` | Bearer |
| 30 | `POST` | `/payments/me/{id}/verify` | Bearer |
| 31 | `GET` | `/payments/me/booking/{bookingId}-seats` | Bearer (path needs verification) |
| 32 | `GET` | `/tickets/me` | Bearer |
| 33 | `GET` | `/tickets/{id}` | Bearer |
| 34 | `GET` | `/bookings/{id}/tickets` | Bearer |
| 35 | `GET` | `/tickets/{id}/qr` | Bearer |
| 36 | `POST` | `/tickets/check-in` | Bearer (`STAFF` or `ADMIN`) |
| 37 | `GET` | `/auditoriums` | None |
| 38 | `GET` | `/auditoriums/{id}` | None |
| 39 | `POST` | `/auditoriums` | Bearer (`ADMIN`) |
| 40 | `PUT` | `/auditoriums/{id}` | Bearer (`ADMIN`) |
| 41 | `DELETE` | `/auditoriums/{id}` | Bearer (`ADMIN`) |
| 42 | `GET` | `/auditoriums/{auditoriumId}/seat-layout` | None |
| 43 | `GET` | `/catalog/movies` | None |
| 44 | `GET` | `/catalog/movies/{id}` | None |
| 45 | `GET` | `/catalog/auditoriums` | Bearer (`ADMIN`) |
| 46 | `GET` | `/catalog/auditoriums/{id}` | Bearer (`ADMIN`) |
| 47 | `GET` | `/classifications` | None |
| 48 | `GET` | `/classifications/{id}` | None |
| 49 | `POST` | `/classifications` | Bearer (`ADMIN`) |
| 50 | `PUT` | `/classifications/{id}` | Bearer (`ADMIN`) |
| 51 | `DELETE` | `/classifications/{id}` | Bearer (`ADMIN`) |
| 52 | `GET` | `/seats` | Bearer |
| 53 | `GET` | `/seats/auditorium/{auditoriumId}` | Bearer |
| 54 | `GET` | `/seats/{id}` | Bearer (`ADMIN`) |
| 55 | `POST` | `/seats` | Bearer (`ADMIN`) |
| 56 | `POST` | `/seats/bulk` | Bearer (`ADMIN`) |
| 57 | `PUT` | `/seats/{id}` | Bearer (`ADMIN`) |
| 58 | `DELETE` | `/seats/{id}` | Bearer (`ADMIN`) |
| 59 | `DELETE` | `/seats/auditorium/{auditoriumId}` | Bearer (`ADMIN`) |
| 60 | `GET` | `/showtimes` | None |
| 61 | `GET` | `/showtimes/{id}` | None |
| 62 | `POST` | `/showtimes` | Bearer (`ADMIN`) |
| 63 | `PUT` | `/showtimes/{id}` | Bearer (`ADMIN`) |
| 64 | `PATCH` | `/showtimes/{id}/status` | Bearer (`ADMIN`) |
| 65 | `DELETE` | `/showtimes/{id}` | Bearer (`ADMIN`) |
| 66 | `GET` | `/schedule` | None |
| 67 | `PUT` | `/admin/auditoriums/{id}/layout` | Bearer (`ADMIN`) |
| 68 | `POST` | `/admin/movies` | Bearer (`ADMIN`) |
| 69 | `PUT` | `/admin/movies/{id}` | Bearer (`ADMIN`) |
| 70 | `DELETE` | `/admin/movies/{id}` | Bearer (`ADMIN`) |
| 71 | `POST` | `/admin/movies/import` | Bearer (`ADMIN`) |
| 72 | `GET` | `/admin/showtimes` | Bearer (`ADMIN`) |
| 73 | `GET` | `/admin/showtimes/week` | Bearer (`ADMIN`) |
| 74 | `POST` | `/admin/showtimes` | Bearer (`ADMIN`) |
| 75 | `PUT` | `/admin/showtimes/{id}` | Bearer (`ADMIN`) |
| 76 | `DELETE` | `/admin/showtimes/{id}` | Bearer (`ADMIN`) |
| 77 | `GET` | `/showtimes/{showtimeId}/seats` | None |
| 78 | `POST` | `/showtimes/{showtimeId}/hold` | Bearer |
| 79 | `POST` | `/showtimes/{showtimeId}/release` | Bearer |

---

## Source Extraction Notes

- The `.txt` source had mixed line endings (CR-only breaks in tables and body sections). Tables, endpoints, and JSON examples were normalized into Markdown; PDF page numbers, repeated `Page | 1` footers, and the source table-of-contents page numbers were removed.
- Source mojibake around response headings (for example `201 Created <replacement-char> BookingResponse`) was normalized to em dashes / arrows.
- The source `refresh_cookie` row was corrupted by an unrelated long URL/token string embedded in its placeholder. It is intentionally not reproduced here; `<HttpOnly-refresh-cookie>` is used instead.
- Where the source lists an endpoint but no response body/status, this file says **"not specified in the source document"** rather than inventing a schema.
- Verify the remaining source anomaly before implementation: the `-seats` suffix on endpoint 31. The optional `Authorization` on genre mutations was resolved on 2026-12-17: genre mutations are `ADMIN`-only per the Cinema Management API reference.
- Endpoints 37-79 (auditoriums, catalog, classifications, seats, showtimes/schedule, CineLux admin, showtime seat map & holds), the staging base URL, error response shapes and verified issues were merged from `CINEMA_MANAGEMENT_API.md` on 2026-12-17, in this file's existing format. Confirm the deployed build against Swagger `/v3/api-docs` during handover; in production all endpoints except `GET /health` are denied until approved.
