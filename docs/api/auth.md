# Auth API (`auth` task)

Authentication, profile, addresses and staff user management. Base path `/api/v1`. Every response uses the
`ApiResponse` envelope (`success`, `data`, `error`, `timestamp`); see `docs/common.md`. Field names below are the
real DTO names (`dto/request/*`, `dto/response/*`).

## Concepts

- **Null fields are omitted** from DTO JSON (`spring.jackson.default-property-inclusion: non_null`): `phone`, `line2`, `landmark`, `lastLoginAt` are absent when empty, so type them as optional. Only the envelope's own `data` / `error` are always present.
- **Access token**: HS256 JWT (claims `sub` = user id, `email`, `roles`, `iss` = `maandhaga`), lifetime
  `JWT_ACCESS_TTL_MINUTES` (default 15). Send `Authorization: Bearer <accessToken>`. Keep it in memory only.
  The server re-reads the user from the database on every request: **roles in the token are ignored** (role changes
  apply immediately) and a blocked or deleted user is treated as anonymous (401) even with a valid token.
- **Refresh token**: random 256-bit value, delivered ONLY as an HttpOnly cookie
  `md_refresh; Path=/api/v1/auth; SameSite=Lax; Max-Age=<JWT_REFRESH_TTL_DAYS days>` (`Secure` under the `prod`
  profile, when `server.ssl.enabled=true` or `COOKIE_SECURE=true`). It is never in a response body. Stored
  SHA-256-hashed. Rotated on every `/auth/refresh`. Re-using an already rotated token revokes the whole session
  family (401 `REFRESH_TOKEN_REUSED`), so the frontend must run **one refresh at a time** (single-flight) and must
  not retry a refresh with an old cookie. Browsers must send credentials: axios `withCredentials: true`.
- **Authentication result** (`AuthResponse`, returned by register, login, refresh and change-password):
  ```json
  { "accessToken": "eyJ...", "tokenType": "Bearer", "expiresIn": 900,
    "user": { "id": 12, "name": "Asha Verma", "email": "asha@example.com", "phone": "9876543210",
              "roles": ["CUSTOMER"], "emailVerified": false, "createdAt": "2026-11-19T10:15:30.123Z" } }
  ```
- **Roles**: `CUSTOMER`, `ADMIN`, `SUPER_ADMIN` with hierarchy `SUPER_ADMIN > ADMIN > CUSTOMER`. A user has exactly one
  role in the database; the hierarchy grants the lower ones. `UserDto.roles` therefore shows only that one role.
- **Security matrix** (enforced in `SecurityConfig`, 401 for anonymous, 403 for authenticated but not allowed; both
  as the envelope with code `UNAUTHORIZED` / `FORBIDDEN`):
  public = `/actuator/health|info`, `/v3/api-docs/**`, `/swagger-ui/**`, `/media/**`, `/placeholders/**`,
  `POST /api/v1/auth/{register,login,refresh,logout,forgot-password,reset-password}`,
  `GET /api/v1/{categories,products,home,site,pages}/**`, `POST /api/v1/newsletter/subscribe`,
  `POST /api/v1/payments/webhook/**`; `SUPER_ADMIN` = `/api/v1/admin/{cms,settings,users}/**`;
  `ADMIN` = every other `/api/v1/admin/**`; every other `/api/v1/**` = any signed-in user.
- **Passwords**: 8-72 chars with upper-case, lower-case and a digit (`@StrongPassword`). Phones: Indian mobile
  (`@IndianPhone`, stored as the bare 10 digits). E-mails are trimmed and lower-cased.
- **Throttling** (in-memory, per server instance): failed logins are counted per IP+e-mail (5 / 15 min), per e-mail
  (20) and per IP (60); when a limit is hit login answers 429 `TOO_MANY_ATTEMPTS` (even for the right password)
  until the window slides. A successful login clears the IP+e-mail counter. `forgot-password` is silently capped
  (3 per e-mail and 10 per IP per hour: still 200, no mail). The client IP is `request.getRemoteAddr()`; behind
  nginx set `server.forward-headers-strategy=native` so it is the real client.

## Auth endpoints (public)

| Method | Path | Notes |
|---|---|---|
| POST | `/auth/register` | 201, sets cookie, returns `AuthResponse` |
| POST | `/auth/login` | 200, sets cookie, returns `AuthResponse` |
| POST | `/auth/refresh` | no body; reads the cookie; 200 + rotated cookie + `AuthResponse` |
| POST | `/auth/logout` | no body; revokes the cookie's session, clears the cookie; always 200, `data: null` |
| POST | `/auth/forgot-password` | always 200, `data: null` |
| POST | `/auth/reset-password` | 200, `data: null` |

### POST /auth/register
```json
{ "name": "Asha Verma", "email": "asha@example.com", "phone": "9876543210", "password": "Sup3rSecret" }
```
`phone` optional. Creates a `CUSTOMER`, sends the welcome mail (async), signs in. Errors: 400 `VALIDATION_FAILED`
(`fieldErrors` for `name`, `email`, `phone`, `password`), 409 `EMAIL_ALREADY_REGISTERED`.

### POST /auth/login
```json
{ "email": "asha@example.com", "password": "Sup3rSecret" }
```
Errors: 400 `VALIDATION_FAILED`, 401 `INVALID_CREDENTIALS` (same message for unknown e-mail and wrong password),
403 `ACCOUNT_BLOCKED` (only after the correct password), 429 `TOO_MANY_ATTEMPTS`.

### POST /auth/refresh
Errors: 401 `INVALID_REFRESH_TOKEN` (missing, unknown, expired, revoked or logged-out token), 401
`REFRESH_TOKEN_REUSED` (a rotated token came back: the family is revoked, sign in again), 403 `ACCOUNT_BLOCKED`.
Every 401/403 from this endpoint also clears the cookie. On a 401 or 403 from this endpoint the user is signed out: go to the login page.

### POST /auth/forgot-password
```json
{ "email": "asha@example.com" }
```
Always 200 for a syntactically valid e-mail. For an ACTIVE account a single-use token (30 minutes, SHA-256-hashed in
the DB, earlier tokens invalidated) is created and mailed as `${APP_BASE_URL}/reset-password?token=<token>`
(storefront route `/reset-password`). 400 `VALIDATION_FAILED` only for a malformed e-mail.

### POST /auth/reset-password
```json
{ "token": "<token from the link>", "newPassword": "Brand0New" }
```
Single use. Revokes every refresh token of the user. Errors: 400 `INVALID_RESET_TOKEN` (unknown, used or expired),
400 `VALIDATION_FAILED` (weak password; the token is not consumed).

## Profile (any signed-in user)

| Method | Path | Request | Response `data` |
|---|---|---|---|
| GET | `/me` | none | `UserDto` |
| PUT | `/me` | `{ "name": "Asha V", "phone": "+91 8123456789" }` (`phone` optional/blank clears it) | `UserDto` |
| PUT | `/me/password` | `{ "currentPassword": "...", "newPassword": "..." }` | `AuthResponse` (+ new cookie) |

`PUT /me/password` signs every other session out (all refresh tokens revoked) and starts a fresh one for the caller;
access tokens already issued stay valid until they expire (max 15 minutes). Errors: 400 `INVALID_CURRENT_PASSWORD`,
400 `VALIDATION_FAILED`. The e-mail address cannot be changed.

## Addresses (any signed-in user; scoped to the caller)

`AddressDto` (response) and `AddressRequest` (request) share these fields:
```json
{ "id": 7, "fullName": "Asha Verma", "phone": "9876543210", "line1": "12 MG Road", "line2": "Near Park",
  "landmark": "Opposite school", "city": "Jaipur", "state": "Rajasthan", "pincode": "302001",
  "type": "HOME", "isDefault": true }
```
Requests omit `id`; `line2`, `landmark`, `type` (`HOME|WORK|OTHER`, default `HOME` on create, unchanged on update)
and `isDefault` are optional. Required: `fullName`, `phone`, `line1`, `city`, `state`, `pincode` (Indian PIN).

| Method | Path | Response `data` | Notes |
|---|---|---|---|
| GET | `/me/addresses` | `AddressDto[]` | default first, then newest; at most 20 per user |
| POST | `/me/addresses` | `AddressDto` (201) | the first address is always the default; `isDefault: true` takes the default over |
| PUT | `/me/addresses/{id}` | `AddressDto` | `isDefault: true` moves the default here; `false` on the current default is ignored |
| DELETE | `/me/addresses/{id}` | `null` | deleting the default promotes the newest remaining address |
| PATCH | `/me/addresses/{id}/default` | `AddressDto` | no body |

Errors: 404 `NOT_FOUND` for an unknown id AND for another user's address, 400 `VALIDATION_FAILED`
(`fieldErrors` per field), 422 `ADDRESS_LIMIT_REACHED`.

## Admin users (`SUPER_ADMIN` only, `/admin/users`)

`AdminUserDto`:
```json
{ "id": 3, "name": "Ops Admin", "email": "ops@maandhaga.in", "roles": ["ADMIN"],
  "status": "ACTIVE", "emailVerified": false, "lastLoginAt": "2026-11-19T09:00:00Z", "createdAt": "2026-11-01T08:00:00Z" }
```

| Method | Path | Request | Response `data` |
|---|---|---|---|
| GET | `/admin/users?q=&role=&status=&page=0&size=20` | `q` matches name/e-mail/phone; `role` = `CUSTOMER\|ADMIN\|SUPER_ADMIN`; `status` = `ACTIVE\|BLOCKED`; size <= 100 | `PageResponse<AdminUserDto>` (`items,page,size,totalItems,totalPages`), newest first |
| GET | `/admin/users/{id}` | | `AdminUserDto` (404 `NOT_FOUND`) |
| POST | `/admin/users` | `{ "name", "email", "phone"?, "password" }` | `AdminUserDto` (201) with role `ADMIN`; 409 `EMAIL_ALREADY_REGISTERED` |
| PATCH | `/admin/users/{id}/role` | `{ "role": "ADMIN" }` | `AdminUserDto` |
| PATCH | `/admin/users/{id}/status` | `{ "status": "BLOCKED" }` | `AdminUserDto`; blocking revokes all refresh tokens |
| POST | `/admin/users/{id}/reset-password` | `{ "newPassword": "Fresh1Passw0rd" }` | `null`; revokes all that user's sessions |

Rules: you cannot change your own role or status (422 `CANNOT_MODIFY_OWN_ACCOUNT`); the last `SUPER_ADMIN` cannot be
demoted or blocked (422 `LAST_SUPER_ADMIN`); invalid enum value or missing field gives 400. Customer support
actions (block a customer, view orders) live in the `adminops` customer endpoints; this controller is the staff and role console.

## First super admin

At startup `SuperAdminBootstrap` creates one `SUPER_ADMIN` from `SUPERADMIN_EMAIL`, `SUPERADMIN_PASSWORD`
(8-72 bytes) and `SUPERADMIN_NAME` **only if no SUPER_ADMIN exists**. It is idempotent, never fails startup, never
logs the password and never takes over an existing account with that e-mail (it logs a warning instead).

## Configuration (`application.yml`)

`maandhaga.jwt.{secret,issuer,access-ttl-minutes,refresh-ttl-days}` (env `JWT_SECRET`, `JWT_ACCESS_TTL_MINUTES`,
`JWT_REFRESH_TTL_DAYS`; the secret must be >= 32 bytes, standard Base64 is decoded, other text is used as is; the app
refuses to start without it), `maandhaga.auth.*` (cookie name/secure flag `COOKIE_SECURE`, reset token minutes,
throttling limits), `maandhaga.superadmin.*`, `maandhaga.app.base-url` (`APP_BASE_URL`, used in the reset link) and
`maandhaga.cors.allowed-origins` (`CORS_ALLOWED_ORIGINS`; credentials allowed, headers `Authorization`,
`Content-Type`, `Accept`).

## For other backend tasks: `TestAuth` (src/test)

`com.maandhaga.support.TestAuth` is a Spring `@Component` available in every `AbstractIntegrationTest` subclass. It
creates uniquely named, ACTIVE users through the repositories (no HTTP, no throttling, BCrypt hash computed once) and
signs real access tokens with `JwtService`:

```java
@Autowired TestAuth auth;
@Autowired MockMvc mvc;

String customer = auth.customerToken();            // also adminToken(), superAdminToken(); no "Bearer " prefix
mvc.perform(get("/api/v1/cart").header("Authorization", TestAuth.bearer(customer)))...

TestAuth.TestUser alice = auth.newCustomer();      // record: id(), email(), password(), role(), token(), bearer()
TestAuth.TestUser bob   = auth.newCustomer();      // two users for "cannot read someone else's order" tests
auth.create(RoleName.ADMIN);                       // generic factory; auth.tokenFor(user) re-signs for an existing user
```
Users are never deleted (their e-mails are random), so it is safe in non-transactional tests; in `@Transactional`
tests they roll back. All users share the password `TestAuth.PASSWORD` (`Test@12345`), so `/auth/login` works for them
too. In controllers use `CurrentUser.requireId()` (the `Authentication.getName()` is the user id string, which JPA
auditing relies on).
