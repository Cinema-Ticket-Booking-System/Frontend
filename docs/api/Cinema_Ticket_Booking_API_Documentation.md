# Cinema Ticket Booking System API Documentation (Spring Boot)

> Markdown extraction of [`Cinema_Ticket_Booking_API_Documentation.txt`](./Cinema_Ticket_Booking_API_Documentation.txt) / [`Cinema_Ticket_Booking_API_Documentation.pdf`](./Cinema_Ticket_Booking_API_Documentation.pdf), generated 2026-12-16. This is the backend-oriented reference; it is separate from the frontend/mock contract in [`docs/API_SPEC.md`](../API_SPEC.md). See [`API_SPEC_COMPARISON.md`](./API_SPEC_COMPARISON.md) for the gap analysis.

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
- [Data Reference & HTTP Status Codes](#data-reference--http-status-codes)
- [Endpoint Index](#endpoint-index)

## Environment

| Name | Value | Type |
| --- | --- | --- |
| `base_url` | `http://localhost:8080/api/v1` | URL |
| `swagger_ui` | `http://localhost:8080/swagger-ui/index.html` | URL |
| `openapi_docs` | `http://localhost:8080/v3/api-docs` | URL |
| `access_token` | `<signed-access-jwt>` | Bearer |
| `refresh_cookie` | `<HttpOnly-refresh-cookie>` | Cookie |
| `csrf_token` | `<masked-csrf-token>` | Header |

## Role and Permission

| No | Role | Permission |
| --- | --- | --- |
| 1 | `ADMIN` | All (full system access: manage genres, check in tickets, manage users & bookings) |
| 2 | `STAFF` | `check_in_tickets`, `view_tickets`, `view_bookings`, `view_genres` |
| 3 | `CUSTOMER` | `register_account`, `manage_own_profile`, `hold_seats`, `create_bookings`, `view_own_bookings`, `create_payments`, `verify_payments`, `view_own_tickets`, `retrieve_ticket_qr`, `view_genres` |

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

## Genres API (Module: genres)

> **Source warning:** `POST`, `PUT`, and `DELETE` below document `Authorization` as **`Optional*` — "Temporary dev access; intended ADMIN-only."** Do not treat optional authorization as the intended production rule; verify or fix backend authorization.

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
| `Authorization` | `Bearer {{access_token}}` | Optional* | Temporary dev access; intended ADMIN-only |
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
| `Authorization` | `Bearer {{access_token}}` | Optional* | Temporary dev access; intended ADMIN-only |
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
| `Authorization` | `Bearer {{access_token}}` | Optional* | Temporary dev access; intended ADMIN-only |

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

## Data Reference & HTTP Status Codes

### 1. Enum & Status Reference Values

| Enum Key | Allowed Values | Description |
| --- | --- | --- |
| `Role` | `CUSTOMER`, `STAFF`, `ADMIN` | User role claims encoded in HS256 JWT |
| `SeatHoldStatus` | `ACTIVE`, `RELEASED`, `EXPIRED`, `BOOKED` | Lifecycle states for temporary seat holds |
| `PaymentStatus` | `PENDING`, `SUCCESS`, `SUCCESS_LATE`, `FAILED`, `EXPIRED`, `REFUNDED` | Bakong KHQR transaction verification statuses |
| `BookingStatus` | `PENDING_PAYMENT`, `CONFIRMED`, `CANCELLED`, `EXPIRED` | Booking lifecycle states |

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
| 15 | `POST` | `/genres` | Bearer (`Optional*` in source) |
| 16 | `GET` | `/genres/{id}` | None documented |
| 17 | `PUT` | `/genres/{id}` | Bearer (`Optional*` in source) |
| 18 | `DELETE` | `/genres/{id}` | Bearer (`Optional*` in source) |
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

---

## Source Extraction Notes

- The `.txt` source had mixed line endings (CR-only breaks in tables and body sections). Tables, endpoints, and JSON examples were normalized into Markdown; PDF page numbers, repeated `Page | 1` footers, and the source table-of-contents page numbers were removed.
- Source mojibake around response headings (for example `201 Created <replacement-char> BookingResponse`) was normalized to em dashes / arrows.
- The source `refresh_cookie` row was corrupted by an unrelated long URL/token string embedded in its placeholder. It is intentionally not reproduced here; `<HttpOnly-refresh-cookie>` is used instead.
- Where the source lists an endpoint but no response body/status, this file says **"not specified in the source document"** rather than inventing a schema.
- Verify the two source anomalies before implementation: the `-seats` suffix on endpoint 31, and optional `Authorization` on genre mutations.
