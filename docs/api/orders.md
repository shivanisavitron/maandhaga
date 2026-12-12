# Checkout, orders, shipments and admin order management API (task `orders`)

Base path `/api/v1`. Every response uses the envelope `{ "success": true, "data": ..., "error": null, "timestamp": "..." }`;
errors are `{ "success": false, "data": null, "error": { "code": "...", "message": "...", "fieldErrors": [...] } }`.
Paged data is `{ "items": [...], "page": 0, "size": 20, "totalItems": 3, "totalPages": 1 }` (`page` is 0-based).

Conventions that matter for the frontends

- Money is a JSON number with 2 decimals (`1148.00`), INR. Fields whose value is `null` are **omitted** (a missing key means null).
  Lists are never omitted. Instants are ISO-8601 UTC strings. Enums are upper-case strings.
- Customer endpoints (`/checkout/**`, `/orders/**`) need a signed-in user (`Authorization: Bearer <access token>`); anonymous gets 401.
  A customer only ever reaches their own orders: another user's order number is **404 `ORDER_NOT_FOUND`** (never 403).
- Admin endpoints (`/admin/orders/**`) need role `ADMIN` or `SUPER_ADMIN` (customer 403, anonymous 401).
- **The client never sends prices, totals, discounts, items or a coupon to checkout.** Items and the coupon are the server-side cart
  (`/cart`, `/cart/coupon`); prices come from the database; the body only carries the address, the payment method and a note.
  Unknown body properties (a forged `total`, `unitPrice`, ...) are ignored.
- Payment: only cash on delivery (`COD`) is live. `ONLINE` is rejected with `ONLINE_PAYMENTS_DISABLED` while the setting
  `payments.online.enabled` is false (the default), and the quote does not list it.
- Business error codes are HTTP 422 unless noted (full table at the end).

Status flow (`OrderStatus`) and who moves it

```
PLACED -> CONFIRMED -> PROCESSING -> SHIPPED -> OUT_FOR_DELIVERY -> DELIVERED
   \          \            \
    +----------+------------+--> CANCELLED      (customer within the window, admin before SHIPPED)
DELIVERED -> RETURN_REQUESTED -> RETURNED -> REFUNDED   (returns task; RETURN_REQUESTED -> DELIVERED when a return is rejected)
PENDING_PAYMENT -> PLACED | PAYMENT_FAILED | EXPIRED | CANCELLED   (online payments only, none exist yet)
```
`PaymentStatus` for COD: `COD_PENDING` at checkout, `COD_COLLECTED` when the order is delivered. A cancelled COD order keeps `COD_PENDING`
(nothing was ever collected): show the order status, not the payment status, for cancelled orders.

---

## Checkout

### POST /checkout/quote
Customer. Server-computed totals of the **current cart** for the chosen payment method. Read-only (reserves nothing, takes no coupon use).
Never fails because of the cart content or a bad coupon: everything that would make `POST /checkout` fail is listed in `blockers`.

Request (the whole body and both fields are optional; COD is assumed):
```json
{ "addressId": 12, "paymentMethod": "COD" }
```
`addressId`, when sent, must be one of the user's addresses (otherwise 404 `ADDRESS_NOT_FOUND`).

Response `data`:
```json
{
  "items": [
    { "variantId": 213, "productId": 12, "productName": "Jaipur Block Print Cotton Kurti", "productSlug": "jaipur-block-print-cotton-kurti",
      "sku": "KUR-A1B2C3-M-RED", "size": "M", "color": "Red", "imageUrl": "/placeholders/product-1.svg",
      "unitPrice": 1000.00, "mrp": 1500.00, "quantity": 1, "lineTotal": 1000.00, "purchasable": true, "warnings": [] }
  ],
  "itemCount": 1,
  "subtotal": 1000.00,
  "discount": 0.00,
  "shipping": 99.00,
  "codFee": 49.00,
  "taxIncluded": 47.62,
  "total": 1148.00,
  "coupon": { "couponId": 5, "code": "WELCOME10", "description": "10% off", "type": "PERCENT", "value": 10.00, "discountAmount": 100.00, "valid": true },
  "paymentMethod": "COD",
  "freeShippingThreshold": 1999.00,
  "amountToFreeShipping": 999.00,
  "hasIssues": false,
  "canPlaceOrder": true,
  "blockers": [],
  "paymentOptions": [
    { "method": "COD", "label": "Cash on Delivery", "available": true, "fee": 49.00, "maxOrderAmount": 10000.00 }
  ]
}
```
- `coupon` is omitted without a coupon; an applied coupon that became unusable is `{ "code": "...", "discountAmount": 0.00, "valid": false, "reasonCode": "COUPON_EXPIRED", "reasonMessage": "..." }`
  and is also a blocker.
- `blockers[]` = `{ "code", "message" }`. Codes: `CART_EMPTY`, line problems (`PRODUCT_UNAVAILABLE`, `OUT_OF_STOCK`, `INSUFFICIENT_STOCK`, `MAX_QUANTITY_EXCEEDED`,
  `VARIANT_NOT_FOUND`), `COUPON_*`, `COD_DISABLED`, `COD_LIMIT_EXCEEDED`, `ONLINE_PAYMENTS_DISABLED`, `PAYMENT_METHOD_UNAVAILABLE`.
  `canPlaceOrder` is `blockers.length == 0`.
- `paymentOptions`: `COD` is always listed (`available=false` with `reasonCode`/`reasonMessage` when disabled or when the total with the COD fee exceeds
  `maxOrderAmount`); `ONLINE` is listed only while online payments are enabled. Do not offer a method with `available=false`.
- `codFee` is `0.00` when `paymentMethod` is not `COD`.

### POST /checkout
Customer. Places the order for the current cart in **one transaction**: locks the user, revalidates everything (cart not empty, variants active, product ACTIVE,
quantity <= `checkout.maxQtyPerItem`, stock under a row lock, address belongs to the user, COD enabled and `total <= cod.maxOrderAmount`), prices the cart strictly,
snapshots items and the shipping address, takes the coupon use atomically, creates the payment row, writes the first history row, empties the cart (and detaches its
coupon) and e-mails the confirmation after commit (e-mail failures never fail the order). Any failure rolls everything back and leaves the cart untouched.

Request:
```json
{ "addressId": 12, "paymentMethod": "COD", "customerNote": "Please call before delivery" }
```
`addressId` required; `paymentMethod` defaults to `COD`; `customerNote` max 500 chars.

Optional header **`Idempotency-Key: <key>`** (1-100 chars of letters, digits, `.` `_` `:` `-`; send a fresh UUID per checkout *attempt* and reuse it on retries).
A repeat with the same key by the same user returns the **first order** instead of creating a second one: HTTP **201** for the order created by the call, **200** for
a replay (same `data`). Keys are scoped per user. A malformed key is 400 `INVALID_IDEMPOTENCY_KEY`. Without a key a second submit finds the cart empty (422 `CART_EMPTY`).
(CORS note: `Idempotency-Key` is not in the allowed request headers of the cross-origin config; the apps call the API same-origin through their proxies, so this is fine.)

Response `data`: the **Order** JSON below, with `status` `PLACED` and `paymentStatus` `COD_PENDING`.

Errors: 400 `VALIDATION_FAILED` / `INVALID_IDEMPOTENCY_KEY`; 404 `ADDRESS_NOT_FOUND`; 422 codes: `CART_EMPTY`, `PRODUCT_UNAVAILABLE`, `OUT_OF_STOCK`, `INSUFFICIENT_STOCK`,
`MAX_QUANTITY_EXCEEDED`, `VARIANT_NOT_FOUND`, `COUPON_*` (any code of the cart API: the applied coupon is unusable now), `COD_DISABLED`, `COD_LIMIT_EXCEEDED`,
`ONLINE_PAYMENTS_DISABLED`, `PAYMENT_METHOD_UNAVAILABLE`. When several cart lines have problems the code is the first line's first problem; call
`POST /checkout/quote` for the full list. Concurrent buyers of the last unit: exactly one order is created, the others get 422 `OUT_OF_STOCK`.

---

## Customer orders

### Order JSON (`data` of checkout, order detail and customer cancel)
```json
{
  "id": 301,
  "orderNumber": "MD-20261120-48213",
  "status": "PLACED",
  "paymentMethod": "COD",
  "paymentStatus": "COD_PENDING",
  "subtotal": 1000.00,
  "discount": 0.00,
  "shipping": 99.00,
  "codFee": 49.00,
  "taxIncluded": 47.62,
  "total": 1148.00,
  "couponCode": "WELCOME10",
  "itemCount": 1,
  "items": [
    { "id": 611, "variantId": 213, "productId": 12, "productName": "Jaipur Block Print Cotton Kurti", "productSlug": "jaipur-block-print-cotton-kurti",
      "sku": "KUR-A1B2C3-M-RED", "size": "M", "color": "Red", "imageUrl": "/placeholders/product-1.svg",
      "unitPrice": 1000.00, "mrp": 1500.00, "quantity": 1, "lineTotal": 1000.00 }
  ],
  "shippingAddress": { "fullName": "Asha Rao", "phone": "9876543210", "line1": "12 MG Road", "line2": "Flat 4", "landmark": "Near the park",
                       "city": "Chennai", "state": "Tamil Nadu", "pincode": "600001" },
  "customerEmail": "asha@example.com",
  "customerPhone": "9876543210",
  "customerNote": "Please call before delivery",
  "placedAt": "2026-11-20T17:31:09.749Z",
  "confirmedAt": "2026-11-20T18:00:00.000Z",
  "shippedAt": "2026-11-21T08:00:00.000Z",
  "deliveredAt": "2026-11-23T10:00:00.000Z",
  "cancelledAt": "2026-11-20T18:10:00.000Z",
  "cancelReason": "Ordered by mistake",
  "canCancel": true,
  "shipment": { "id": 9, "courier": "Delhivery", "trackingNumber": "DL998877", "trackingUrl": "https://track.example/DL998877",
                "status": "SHIPPED", "shippedAt": "2026-11-21T08:00:00.000Z", "deliveredAt": "2026-11-23T10:00:00.000Z" }
}
```
- Items, prices and the address are **snapshots**: later catalog price changes or address edits never change an order.
- `confirmedAt`, `shippedAt`, `deliveredAt`, `cancelledAt`, `cancelReason`, `couponCode`, `customerNote`, `shipment` appear only when set.
- `canCancel` is true while the customer may still cancel (status within `cancellation.customerAllowedUntil`); use it to show/hide the button.
- `deliveredAt` starts the return window (`returns.windowDays`).

### GET /orders
Customer. The user's orders, newest first. Query: `page` (0-based, default 0), `size` (default 10, 1..100). `data`: `PageResponse<OrderSummary>`:
```json
{ "id": 301, "orderNumber": "MD-20261120-48213", "status": "PLACED", "paymentMethod": "COD", "paymentStatus": "COD_PENDING",
  "total": 1148.00, "itemCount": 2,
  "preview": [ { "productName": "Jaipur Block Print Cotton Kurti", "size": "M", "color": "Red", "imageUrl": "/placeholders/product-1.svg", "quantity": 2 } ],
  "placedAt": "2026-11-20T17:31:09.749Z", "canCancel": true }
```
`preview` has up to 3 lines (for thumbnails); `itemCount` is the sum of quantities.

### GET /orders/{orderNumber}
Customer. `data`: the Order JSON. 404 `ORDER_NOT_FOUND` for an unknown number **or another user's order**.

### GET /orders/{orderNumber}/tracking
Customer. The status timeline (oldest first, one entry per transition, the first has no `fromStatus`) plus the shipment, when there is one:
```json
{
  "orderNumber": "MD-20261120-48213",
  "status": "SHIPPED",
  "paymentStatus": "COD_PENDING",
  "placedAt": "2026-11-20T17:31:09.749Z",
  "history": [
    { "toStatus": "PLACED", "note": "Order placed (Cash on Delivery)", "at": "2026-11-20T17:31:09.749Z" },
    { "fromStatus": "PLACED", "toStatus": "CONFIRMED", "note": "Cash on delivery order confirmed", "at": "2026-11-20T18:00:00.000Z" },
    { "fromStatus": "PROCESSING", "toStatus": "SHIPPED", "note": "Shipped via Delhivery (tracking DL998877)", "at": "2026-11-21T08:00:00.000Z" }
  ],
  "shipment": { "id": 9, "courier": "Delhivery", "trackingNumber": "DL998877", "trackingUrl": "https://track.example/DL998877", "status": "SHIPPED", "shippedAt": "2026-11-21T08:00:00.000Z" }
}
```
`deliveredAt` appears once delivered. Notes are the store's messages and are meant for the customer. 404 `ORDER_NOT_FOUND`.

### POST /orders/{orderNumber}/cancel
Customer. Cancels the user's own order while its status is within the customer window (`cancellation.customerAllowedUntil`, default `PROCESSING`, i.e. PLACED, CONFIRMED
or PROCESSING; never from SHIPPED on). Stock goes back on the shelf (`RESTOCK` ledger rows), the coupon use is given back (the coupon can be used again), a history
row is written and the customer is e-mailed. The body and the reason are optional (default "Cancelled by the customer").
```json
{ "reason": "Ordered by mistake" }
```
`data`: the updated Order JSON (`status` `CANCELLED`, `cancelReason`, `cancelledAt`, `canCancel` false).
Errors: 404 `ORDER_NOT_FOUND` (also for another user's order, which is left untouched); 422 `CANCELLATION_NOT_ALLOWED` (outside the window, shipped, or already cancelled);
400 `VALIDATION_FAILED` (reason longer than 500).

---

## Admin orders (ADMIN / SUPER_ADMIN)

### Admin order JSON (`data` of detail and of every admin action)
```json
{
  "order": { "...": "the Order JSON above (canCancel is the customer's view)" },
  "customer": { "id": 7, "name": "Asha Rao", "email": "asha@example.com", "phone": "9876543210" },
  "payment": { "id": 31, "provider": "COD", "method": "cod", "amount": 1148.00, "currency": "INR", "status": "COD_PENDING" },
  "history": [
    { "id": 1, "toStatus": "PLACED", "note": "Order placed (Cash on Delivery)", "actorUserId": 7, "actorName": "Asha Rao", "at": "2026-11-20T17:31:09.749Z" },
    { "id": 2, "fromStatus": "PLACED", "toStatus": "CONFIRMED", "note": "Cash on delivery order confirmed", "actorUserId": 2, "actorName": "Store Admin", "at": "2026-11-20T18:00:00.000Z" }
  ],
  "shipments": [ { "id": 9, "courier": "Delhivery", "trackingNumber": "DL998877", "trackingUrl": "https://track.example/DL998877", "status": "SHIPPED", "shippedAt": "2026-11-21T08:00:00.000Z" } ],
  "allowedNextStatuses": ["OUT_FOR_DELIVERY", "DELIVERED"]
}
```
- `customer` is the account (the name on the shipping address may differ: `order.shippingAddress.fullName`).
- `payment.capturedAt` appears when the COD cash was collected. `actorUserId`/`actorName` are omitted for system actions.
- `shipments` newest first. `allowedNextStatuses` = what the status machine allows from the current status, restricted to the statuses an admin can choose here
  (`CONFIRMED`, `PROCESSING`, `SHIPPED`, `OUT_FOR_DELIVERY`, `DELIVERED`, `CANCELLED`); `SHIPPED` must be done with `POST .../shipment`. Build the action buttons from it.

### GET /admin/orders
Query (all optional): `q` (case-insensitive contains over order number, customer e-mail, shipping name and phone), `status` (an `OrderStatus`), `from` / `to`
(`yyyy-MM-dd`, inclusive Asia/Kolkata calendar days on the placed date), `page` (default 0), `size` (default 20, max 100). Newest first.
`data`: `PageResponse<AdminOrderRow>`:
```json
{ "id": 301, "orderNumber": "MD-20261120-48213", "status": "PLACED", "paymentMethod": "COD", "paymentStatus": "COD_PENDING",
  "total": 1148.00, "itemCount": 1, "customerName": "Asha Rao", "customerEmail": "asha@example.com", "customerPhone": "9876543210",
  "placedAt": "2026-11-20T17:31:09.749Z" }
```
Errors: 400 `INVALID_DATE_RANGE` (`to` before `from`), 400 for an unknown `status` / unparsable date.

### GET /admin/orders/{id}
`id` is the numeric order id. `data`: Admin order JSON. 404 `ORDER_NOT_FOUND`.

### PATCH /admin/orders/{id}/status
```json
{ "status": "PROCESSING", "note": "Packing now" }
```
Sets the status **through the status machine** (every transition writes a history row with the acting admin; `note` is shown to the customer and e-mailed).
Settable: `CONFIRMED`, `PROCESSING`, `OUT_FOR_DELIVERY`, `DELIVERED`, `CANCELLED`.
- `DELIVERED` sets `deliveredAt`, marks a COD payment `COD_COLLECTED` (order and payment row) and the shipment `DELIVERED`.
- `OUT_FOR_DELIVERY` / `DELIVERED` update the latest shipment.
- `CANCELLED` is a full cancellation (restock, coupon release); a `note` is required and used as the reason.
- `SHIPPED` is refused with `SHIPMENT_REQUIRED` (use the shipment endpoint); `PLACED`, `PENDING_PAYMENT`, `PAYMENT_FAILED`, `EXPIRED`, `RETURN_REQUESTED`, `RETURNED`,
  `REFUNDED` are `STATUS_NOT_SETTABLE` (they belong to checkout / the returns flow).
`data`: Admin order JSON. Errors: 400 `VALIDATION_FAILED` (status missing / unknown value), 400 `REASON_REQUIRED` (cancel without note), 404 `ORDER_NOT_FOUND`,
422 `INVALID_STATUS_TRANSITION`, `SHIPMENT_REQUIRED`, `STATUS_NOT_SETTABLE`.

### POST /admin/orders/{id}/confirm-cod
Confirms a cash-on-delivery order: `PLACED` to `CONFIRMED` (sets `confirmedAt`, e-mails the customer). Optional body `{ "note": "..." }`.
`data`: Admin order JSON. Errors: 404, 422 `NOT_A_COD_ORDER`, 422 `INVALID_STATUS_TRANSITION` (e.g. already confirmed).

### POST /admin/orders/{id}/shipment
```json
{ "courier": "Delhivery", "trackingNumber": "DL998877", "trackingUrl": "https://track.example/DL998877" }
```
`courier` required (max 100); `trackingNumber` (max 100) and `trackingUrl` (http/https link, max 500) optional. Creates the `shipments` row (status `SHIPPED`) and moves the
order `PROCESSING` to `SHIPPED` (sets `shippedAt`, history note "Shipped via ..." and the e-mail with the tracking link). Only from `PROCESSING`.
`data`: Admin order JSON. Errors: 400 `VALIDATION_FAILED`, 404, 422 `INVALID_STATUS_TRANSITION`.

### POST /admin/orders/{id}/cancel
```json
{ "reason": "Out of fabric" }
```
`reason` required (max 500). Cancels before `SHIPPED` (any admin, regardless of the customer window): restocks inventory, gives the coupon use back, writes the history row,
e-mails the customer. `data`: Admin order JSON. Errors: 400 `VALIDATION_FAILED`, 404, 422 `INVALID_STATUS_TRANSITION` (shipped or already cancelled).

---

## Error codes of this task

| Code | HTTP | When |
|---|---|---|
| `ORDER_NOT_FOUND` | 404 | unknown order, or (customer endpoints) somebody else's order |
| `ADDRESS_NOT_FOUND` | 404 | address id missing or not the user's |
| `CART_EMPTY` | 422 | checkout with an empty cart |
| `PRODUCT_UNAVAILABLE`, `OUT_OF_STOCK`, `INSUFFICIENT_STOCK`, `MAX_QUANTITY_EXCEEDED`, `VARIANT_NOT_FOUND` | 422 | a cart line cannot be ordered (see `docs/api/cart.md`) |
| `COUPON_NOT_FOUND`, `COUPON_INACTIVE`, `COUPON_NOT_STARTED`, `COUPON_EXPIRED`, `COUPON_MIN_ORDER`, `COUPON_LIMIT_REACHED`, `COUPON_USER_LIMIT_REACHED` | 422 | the cart's coupon cannot be used (checkout) |
| `COD_DISABLED` | 422 | `cod.enabled` is false |
| `COD_LIMIT_EXCEEDED` | 422 | total (including fees) above `cod.maxOrderAmount` |
| `ONLINE_PAYMENTS_DISABLED` | 422 | `ONLINE` requested while `payments.online.enabled` is false |
| `PAYMENT_METHOD_UNAVAILABLE` | 422 | method enabled in settings but no gateway adapter installed |
| `INVALID_IDEMPOTENCY_KEY` | 400 | malformed `Idempotency-Key` header |
| `CANCELLATION_NOT_ALLOWED` | 422 | customer cancel outside the window / already cancelled |
| `INVALID_STATUS_TRANSITION` | 422 | the status machine forbids the move |
| `SHIPMENT_REQUIRED` | 422 | PATCH status to `SHIPPED` (use the shipment endpoint) |
| `STATUS_NOT_SETTABLE` | 422 | PATCH status to a status admins cannot set by hand |
| `NOT_A_COD_ORDER` | 422 | confirm-cod on a non-COD order |
| `REASON_REQUIRED` | 400 | admin cancel via PATCH without a note |
| `INVALID_DATE_RANGE` | 400 | admin list with `to` before `from` |
| `VALIDATION_FAILED` | 400 | bean validation, with `fieldErrors` |
| `CONCURRENT_UPDATE` | 409 | two writers raced on the same order (retry) |

---

## For other tasks

- `OrderService` (`com.maandhaga.service`): `cancel(Order, Long actorUserId, String reason, boolean isAdmin)` (restock / release, coupon release, history, mail; joins the caller's
  transaction), `transition(Order, OrderStatus to, Long actorUserId, String note[, String trackingUrl])` (machine check, timestamps, COD collected on DELIVERED, history, mail),
  `recordHistory(...)`, `lock(orderId)`. Both lock and re-read the order row first. The **returns task** moves orders with `transition(order, RETURN_REQUESTED | RETURNED | REFUNDED | DELIVERED, ...)`
  (DELIVERED after a rejected return keeps the original `deliveredAt`; order e-mails are not sent for return statuses, send return mails yourself).
- `OrderStatusMachine`: `canTransition`, `assertTransition` (422 `INVALID_STATUS_TRANSITION`), `allowedFrom`, `isTerminal`.
- `payment` package: `PaymentGateway` (`method()`, `provider()`, `isAvailable()`, `createPayment(order)` returning `PaymentSetup(payment, initialOrderStatus, initialPaymentStatus, clientData)`,
  `verify(payment, callbackData)`, `refund(payment, amount, reason)` returning `RefundOutcome`), `CodPaymentGateway` (live), `PaymentService.gatewayFor(method)`.
  A Razorpay adapter is one more `@Component implements PaymentGateway` (method `ONLINE`, provider `RAZORPAY`): checkout then creates `PENDING_PAYMENT` orders with **reserved** stock
  (`InventoryService.reserve`) and `OrderExpiryScheduler` expires them after `maandhaga.orders.pending-payment-timeout-minutes` (default 15) and releases the reservation.
  No Razorpay SDK or keys are in the code. `POST /payments/webhook/**` is not implemented yet.
- Cancelling an order whose payment is `CAPTURED` (online only) sets the payment `REFUND_PENDING` and inserts a `refunds` row (`REQUESTED`, full amount); the returns task owns the refund workflow.
- Migration `V500__orders_idempotency_key.sql` adds `orders.idempotency_key` (unmapped column, partial unique index per user) and `application.yml` now sets `spring.flyway.out-of-order: true`
  so that V500 can be applied to a database that already ran V800.
