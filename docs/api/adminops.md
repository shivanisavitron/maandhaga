# Admin operations API (task `adminops`): dashboard, customers, reviews, newsletter

Base path `/api/v1/admin`. Every endpoint needs role `ADMIN` or `SUPER_ADMIN` (customer 403, anonymous 401). Every JSON response uses the
envelope `{ "success": true, "data": ..., "error": null, "timestamp": "..." }`; errors are
`{ "success": false, "data": null, "error": { "code": "...", "message": "...", "fieldErrors": [...] } }`.
Paged data is `{ "items": [...], "page": 0, "size": 20, "totalItems": 3, "totalPages": 1 }` (`page` is 0-based, `size` is clamped to 1..100,
default 20). The single exception to the envelope is the CSV export (below).

Conventions

- Money is a JSON number with 2 decimals (`1299.00`), INR. Fields whose value is `null` are **omitted** (a missing key means null). Lists are never omitted.
- Instants are ISO-8601 UTC strings. Dashboard day and month boundaries and the sales buckets use the **Indian calendar** (`Asia/Kolkata`),
  not UTC: an order placed at 00:30 IST counts for that Indian day although its UTC date is the day before. The JVM runs in UTC, so this is done
  explicitly.
- A bad enum or number parameter (for example `?status=FOO`) is 400 `INVALID_PARAMETER`.
- Source: `controller/admin/{AdminDashboard,AdminCustomer,AdminReview,AdminNewsletter}Controller`, services in `service/adminops`, DTOs in
  `dto/response/adminops`. Aggregates are database queries (`AdminOpsStatsRepository`); nothing loads all orders into memory.

## Revenue definition (used everywhere)

**Revenue = the sum of `total_amount` of orders whose status is `PLACED`, `CONFIRMED`, `PROCESSING`, `SHIPPED`, `OUT_FOR_DELIVERY` or
`DELIVERED`.** The date of an order is its `placed_at`.

Not revenue: `PENDING_PAYMENT`, `PAYMENT_FAILED`, `EXPIRED` (never paid for), `CANCELLED`, `RETURNED`, `REFUNDED` (money returned) and
`RETURN_REQUESTED` (the order was delivered, but a return is open, so it is held out until the return is resolved; a rejected return moves the
order back to `DELIVERED` and the amount re-enters). The same status set drives the summary revenue, the sales series, the top products and the
customers' `lifetimeValue`, so the figures reconcile. `totalOrders` is different on purpose: it counts **every** order row in any status
(`ordersByStatus` shows the split).

---

## Dashboard

### GET /dashboard/summary

Response `data`:

```json
{
  "totalRevenue": 1250000.00, "todayRevenue": 4599.00, "monthRevenue": 183450.50,
  "totalOrders": 412, "todayOrders": 3, "monthOrders": 57,
  "pendingOrders": 9, "completedOrders": 301,
  "totalCustomers": 188, "newCustomersThisMonth": 12,
  "lowStockProducts": 4, "lowStockVariants": 7, "lowStockThreshold": 5,
  "pendingReviews": 6, "newsletterSubscribers": 240,
  "ordersByStatus": { "PENDING_PAYMENT": 0, "PLACED": 4, "CONFIRMED": 3, "PROCESSING": 2, "SHIPPED": 5, "OUT_FOR_DELIVERY": 1,
                      "DELIVERED": 301, "CANCELLED": 20, "RETURN_REQUESTED": 1, "RETURNED": 2, "REFUNDED": 1, "PAYMENT_FAILED": 0, "EXPIRED": 0 },
  "timeZone": "Asia/Kolkata", "asOf": "2026-11-20T17:32:38.805Z"
}
```

| Field | Definition |
|---|---|
| `totalRevenue`, `todayRevenue`, `monthRevenue` | revenue (see above): all time, since 00:00 IST today, since 00:00 IST on the 1st of this month |
| `totalOrders` | all orders, any status |
| `todayOrders`, `monthOrders` | number of orders **in revenue statuses** placed today / this month (the count that belongs to the revenue figure) |
| `pendingOrders` | orders in `PLACED`, `CONFIRMED`, `PROCESSING` (waiting to be shipped) |
| `completedOrders` | orders in `DELIVERED` |
| `totalCustomers` | accounts with role `CUSTOMER` (and no staff role); blocked customers are included |
| `newCustomersThisMonth` | customers created since the first of this month (IST) |
| `lowStockVariants` | active variants whose available stock (`onHand - reserved`) is `<=` their own `inventory.lowStockThreshold`, else the `inventory.lowStockThreshold` site setting (`lowStockThreshold` in the response, default 5). Same rule as `GET /admin/inventory/low-stock`; out-of-stock variants count |
| `lowStockProducts` | distinct products owning at least one low-stock variant |
| `pendingReviews` | reviews waiting for moderation |
| `newsletterSubscribers` | subscribers with status `SUBSCRIBED` |

### GET /dashboard/sales?range=7d|30d|12m

`range` defaults to `7d`; anything else is 400 `INVALID_RANGE`. Buckets are **zero-filled**, oldest first, on the Indian calendar and always end
with the current day / month:

- `7d`: 7 daily buckets (today and the 6 days before), `period` = `yyyy-MM-dd`, `granularity` `DAY`
- `30d`: 30 daily buckets
- `12m`: 12 monthly buckets (this month and the 11 before), `period` = `yyyy-MM`, `granularity` `MONTH`

Each bucket's `revenue` and `orders` use the revenue statuses (so the series adds up to the revenue figures). `topProducts` holds up to 5
products of the same window ordered by units sold, then revenue (orders in revenue statuses only; grouped by product id, so a rename does not
split a product). `from`/`to` are the first and last bucket keys.

```json
{
  "range": "7d", "granularity": "DAY", "from": "2026-11-14", "to": "2026-11-20", "timeZone": "Asia/Kolkata",
  "points": [ { "period": "2026-11-14", "revenue": 0.00, "orders": 0 }, { "period": "2026-11-15", "revenue": 2599.00, "orders": 2 } ],
  "totalRevenue": 18240.00, "totalOrders": 14,
  "topProducts": [ { "productId": 12, "name": "Chikankari Kurti", "slug": "chikankari-kurti", "imageUrl": "/media/abc.jpg", "unitsSold": 9, "revenue": 8991.00 } ]
}
```

### GET /dashboard/recent-orders?limit=10

`limit` 1..50 (default 10). Newest orders first (any status).

```json
[ { "id": 31, "orderNumber": "MD-20261120-48213", "customerName": "Asha Rao", "customerEmail": "asha@example.com",
    "status": "PLACED", "paymentMethod": "COD", "paymentStatus": "COD_PENDING", "totalAmount": 2148.00, "placedAt": "2026-11-20T09:14:00Z" } ]
```

---

## Customers

Only **customer accounts** are managed here: role `CUSTOMER` and neither `ADMIN` nor `SUPER_ADMIN`. Staff ids are 404 on the read endpoints.

### GET /customers

Query: `q` (case-insensitive contains on name, e-mail and phone; `%` and `_` are literal), `status` (`ACTIVE|BLOCKED`),
`sort` (`createdAt|name|email|lastLoginAt`, optionally `,asc` or `,desc`; default `createdAt,desc`; anything else is 400 `INVALID_SORT`;
NULL `lastLoginAt` sorts last ascending and first descending), `page`, `size`.

```json
{ "items": [ { "id": 8, "name": "Asha Rao", "email": "asha@example.com", "phone": "9876543210", "status": "ACTIVE", "emailVerified": false,
               "lastLoginAt": "2026-11-19T10:00:00Z", "createdAt": "2026-10-01T08:00:00Z",
               "orderCount": 3, "lifetimeValue": 1250.00, "lastOrderAt": "2026-11-18T12:00:00Z" } ],
  "page": 0, "size": 20, "totalItems": 1, "totalPages": 1 }
```

`orderCount` counts all of the customer's orders; `lifetimeValue` is the revenue of their orders (definition above); `lastOrderAt` is the newest `placed_at`.
A customer without orders has `orderCount` 0, `lifetimeValue` 0.00 and no `lastOrderAt`.

### GET /customers/{id}

```json
{ "id": 8, "name": "Asha Rao", "email": "asha@example.com", "phone": "9876543210", "status": "ACTIVE", "emailVerified": false,
  "lastLoginAt": "2026-11-19T10:00:00Z", "createdAt": "2026-10-01T08:00:00Z",
  "addresses": [ { "id": 4, "fullName": "Asha Rao", "phone": "9876543210", "line1": "1 Rose Lane", "line2": null, "landmark": null,
                   "city": "Chennai", "state": "Tamil Nadu", "pincode": "600001", "type": "HOME", "isDefault": true } ],
  "orderCount": 3, "lifetimeValue": 1250.00, "lastOrderAt": "2026-11-18T12:00:00Z",
  "lastOrder": { "id": 31, "orderNumber": "MD-20261118-48213", "status": "PLACED", "paymentMethod": "COD", "paymentStatus": "COD_PENDING",
                 "totalAmount": 250.00, "itemCount": 2, "placedAt": "2026-11-18T12:00:00Z" } }
```

Errors: 404 `CUSTOMER_NOT_FOUND` (unknown id or a staff account).

### GET /customers/{id}/orders

Query: `status` (optional `OrderStatus`), `page`, `size`. Newest first. `itemCount` is the total quantity of the lines.

```json
{ "items": [ { "id": 31, "orderNumber": "MD-20261118-48213", "status": "DELIVERED", "paymentMethod": "COD", "paymentStatus": "COD_COLLECTED",
               "totalAmount": 250.00, "itemCount": 2, "placedAt": "2026-11-18T12:00:00Z", "deliveredAt": "2026-11-21T10:00:00Z" } ],
  "page": 0, "size": 20, "totalItems": 1, "totalPages": 1 }
```

For the full order use the orders API (`GET /admin/orders/{id}`).

### PATCH /customers/{id}/status

Request `{ "status": "BLOCKED" }` (or `"ACTIVE"`). Response: the updated customer detail (same JSON as `GET /customers/{id}`).

- **Blocking** sets `status=BLOCKED` and revokes **every** active refresh token of the user. The user's existing access token stops working
  immediately (the JWT filter rejects blocked users: 401) and `POST /auth/login` answers 403 `ACCOUNT_BLOCKED`.
- **Unblocking** sets `status=ACTIVE`. It does **not** bring revoked refresh tokens back: the customer has to sign in again.
- Repeating the same status is a no-op success (blocking again still revokes tokens).
- Other customers' tokens are untouched.

| Error | Code |
|---|---|
| 422 | `CANNOT_MODIFY_OWN_ACCOUNT`: the target is the caller (checked first) |
| 422 | `CANNOT_MODIFY_SUPER_ADMIN`: the target is a `SUPER_ADMIN` |
| 422 | `NOT_A_CUSTOMER`: the target exists but is staff (`ADMIN`); manage staff under `/admin/users` (SUPER_ADMIN) |
| 404 | `CUSTOMER_NOT_FOUND`: unknown id |
| 400 | `VALIDATION_FAILED` (missing `status`) or `MALFORMED_REQUEST` (unknown status value) |

---

## Reviews moderation

`ReviewStatus`: `PENDING | APPROVED | REJECTED`. Customers submit reviews through `POST /products/{id}/reviews` (stored `PENDING`); only
`APPROVED` reviews are public and count in a product's `avgRating` / `reviewCount`.

### GET /reviews

Query: `status` (optional), `page`, `size`. Newest first.

```json
{ "items": [ { "id": 5, "rating": 4, "title": "Lovely", "body": "Great fabric", "status": "PENDING", "verifiedPurchase": true,
               "createdAt": "2026-11-19T10:00:00Z", "updatedAt": "2026-11-19T10:00:00Z",
               "product": { "id": 12, "name": "Chikankari Kurti", "slug": "chikankari-kurti" },
               "reviewer": { "id": 8, "name": "Asha Rao", "email": "asha@example.com" } } ],
  "page": 0, "size": 20, "totalItems": 1, "totalPages": 1 }
```

### PATCH /reviews/{id}

Request `{ "status": "APPROVED" }` or `{ "status": "REJECTED" }`. Response: the updated review (same shape as a list item). An approved review may be
rejected later and vice versa; repeating the current status succeeds. After every change the product's `avgRating` (2 decimals, HALF_UP) and
`reviewCount` are recomputed from the `APPROVED` reviews through catalog's `ReviewService.recomputeProductRating`.

Errors: 400 `INVALID_REVIEW_STATUS` (target `PENDING`), 400 `VALIDATION_FAILED` (missing status), 404 `REVIEW_NOT_FOUND`.

### DELETE /reviews/{id}

Added beyond the PLAN catalog (the catalog hand-over lists "delete" as a moderation change). Deletes the review and recomputes the product rating.
Response `data` is `null`. Errors: 404 `REVIEW_NOT_FOUND`.

---

## Newsletter

### GET /newsletter

Query: `q` (case-insensitive contains on e-mail), `status` (`SUBSCRIBED|UNSUBSCRIBED`), `page`, `size`. Newest subscription first.

```json
{ "items": [ { "id": 3, "email": "asha@example.com", "status": "SUBSCRIBED", "subscribedAt": "2026-11-01T08:00:00Z" },
             { "id": 2, "email": "ravi@example.com", "status": "UNSUBSCRIBED", "subscribedAt": "2026-10-01T08:00:00Z", "unsubscribedAt": "2026-10-20T08:00:00Z" } ],
  "page": 0, "size": 20, "totalItems": 2, "totalPages": 1 }
```

### GET /newsletter/export

Query: optional `status` and `q` (same meaning as the list). **Not wrapped in the JSON envelope**: the response is a file download with
`Content-Type: text/csv;charset=UTF-8`, `Content-Disposition: attachment; filename="newsletter-subscribers-<yyyy-MM-dd>.csv"` and `Cache-Control: no-store`.
Without `status` the export contains **all** subscribers; pass `status=SUBSCRIBED` for a mailing list. Errors (for example a bad `status`) are
still the normal JSON envelope.

Format (RFC 4180): header `email,status,subscribed_at,unsubscribed_at`, one row per subscriber (oldest first, read in chunks of 1000), records end with CRLF,
timestamps are ISO-8601 UTC, an absent `unsubscribed_at` is an empty field.

```
email,status,subscribed_at,unsubscribed_at
asha@example.com,SUBSCRIBED,2026-11-01T08:00:00Z,
"""odd,name""@example.com",UNSUBSCRIBED,2026-10-01T08:00:00Z,2026-10-20T08:00:00Z
```

Escaping: a field containing a comma, double quote, CR or LF is wrapped in double quotes and inner quotes are doubled. Against spreadsheet formula
injection a field that **starts with** `=`, `+`, `-`, `@`, tab or CR gets a leading apostrophe (`'+tag@example.com`); strip it when importing such an address.

---

## Access summary

| Endpoint | Customer | Anonymous | ADMIN / SUPER_ADMIN |
|---|---|---|---|
| everything above | 403 | 401 | allowed |

## Notes for other tasks

- Admin UI: the dashboard needs only `GET /dashboard/summary`, `/sales?range=` and `/recent-orders`. Money is already scale 2.
- No migration was needed (existing indexes on `orders(status, placed_at)`, `orders(user_id, placed_at)` cover the queries).
- `DashboardService.REVENUE_STATUSES` is the single code definition of revenue; reuse it rather than redefining it.
