# Returns, exchanges and refunds API (task `returns`)

Base path `/api/v1`. Every response uses the envelope `{ "success": true, "data": ..., "error": null, "timestamp": "..." }`;
errors are `{ "success": false, "data": null, "error": { "code": "...", "message": "...", "fieldErrors": [...] } }`.
Paged data is `{ "items": [...], "page": 0, "size": 20, "totalItems": 3, "totalPages": 1 }` (`page` is 0-based).

Conventions (same as `docs/api/orders.md`)

- Money is a JSON number with 2 decimals, INR. Fields whose value is `null` are **omitted** (a missing key means null); lists are never omitted.
  Instants are ISO-8601 UTC strings. Enums are upper-case strings.
- Customer endpoints need a signed-in user; anonymous gets 401. A customer only ever reaches their own orders and requests:
  another user's order number is **404 `ORDER_NOT_FOUND`**, another user's return is **404 `RETURN_NOT_FOUND`** (never 403).
- Admin endpoints (`/admin/returns/**`, `/admin/refunds/**`) need role `ADMIN` or `SUPER_ADMIN` (customer 403, anonymous 401).
- Business error codes are HTTP 422 unless noted (full table at the end).

## How it fits together

```
customer: POST orders/{n}/returns          order DELIVERED -> RETURN_REQUESTED          return REQUESTED
admin:    PATCH admin/returns/{id}         APPROVE -> MARK_PICKED_UP -> MARK_RECEIVED (optional restock) -> CLOSE
                                           (REJECT from REQUESTED/APPROVED, note required)
          order: RETURN_REQUESTED -> RETURNED (a RETURN request came back) | DELIVERED (all rejected / only exchanges)
admin:    POST admin/refunds               refund REQUESTED   payment REFUND_PENDING
          PATCH admin/refunds/{id}         APPROVED -> PROCESSING -> REFUNDED | FAILED
          order: RETURNED -> REFUNDED      payment: REFUNDED | PARTIALLY_REFUNDED
```

Rules worth knowing before building screens

- **Return window**: `returns.windowDays` (default 7) counted in **Asia/Kolkata calendar days from the delivery day**. A request is accepted
  until the end of day `deliveredDate + windowDays` ("day 7" is fine, "day 8" is 422 `RETURN_WINDOW_EXPIRED`). `GET orders/{n}/return-options`
  returns the exact instant (`returnableUntil`).
- **One line per request.** A request covers one order line (`orderItemId`) and a quantity <= what is still returnable
  (ordered quantity minus the quantity of that line's requests that were not rejected). A second request for the same line while one is
  open (REQUESTED, APPROVED, PICKED_UP) is 409 `RETURN_ALREADY_OPEN`. A rejected request frees its units again.
- **Several lines of one order**: while the order is RETURN_REQUESTED more lines (and the remaining units of a line) can still be requested.
  The order leaves RETURN_REQUESTED only when no request of it is open any more. Once the order is RETURNED, REFUNDED or anything but
  DELIVERED / RETURN_REQUESTED, new requests are 422 `RETURN_NOT_ALLOWED`, so a customer wanting back several units of one line should request
  them together.
- **Exchange** (`type: EXCHANGE`): the same request workflow, but no refund (422 `REFUND_NOT_APPLICABLE`) and it never makes the order RETURNED.
  The replacement is shipped by staff as a new order outside this API.
- **Refund cap**: `amount <= payment amount - every refund of the payment except FAILED` (open refunds count). The order row is locked for every
  create/update, a return can hold only one refund that is not FAILED (also enforced by a partial unique index), so concurrent requests can never
  over-refund or double-refund. A FAILED refund frees both its amount and its return for a new refund.
- **COD**: the refund is an offline payout (`offline: true`, no `providerRefundId`; sending one is 400 `PROVIDER_REFUND_ID_NOT_ALLOWED`). Only a COD payment that was
  collected (`COD_COLLECTED`) can be refunded, so a cancelled COD order (never collected) has nothing to refund.
- **Prepaid (online)**: no payment gateway adapter exists yet, so money is moved outside the system. The admin records the gateway's refund id in
  `providerRefundId` when marking REFUNDED (optional, unique: 409 `PROVIDER_REFUND_ID_TAKEN`). When an adapter is installed for the payment provider it is asked to
  refund at that step. Cancelling a captured online order already opens a full-amount `REQUESTED` refund (orders task): work that row (approve, process, refunded)
  instead of creating another (a second one is over the cap: 422 `REFUND_EXCEEDS_PAYMENT`).
- **Payment status** is derived from the refund rows after every change and copied to `orders.paymentStatus`: fully refunded -> `REFUNDED`; otherwise any open
  refund -> `REFUND_PENDING`; otherwise something refunded -> `PARTIALLY_REFUNDED`; otherwise back to `COD_COLLECTED` / `CAPTURED`.
- **Order -> REFUNDED** happens when a refund becomes REFUNDED, the order is RETURNED and every received RETURN request of the order has a refunded refund
  (a refund for a cancelled order leaves the order CANCELLED). Order history rows are written for RETURN_REQUESTED, RETURNED, DELIVERED (rejection) and REFUNDED
  with the acting user.
- **E-mails** (after commit, failures only logged): return request received / approved / rejected / picked up / received / closed use the return e-mail;
  a completed refund uses the order-status e-mail ("Refund processed"). The store's `note` is included.
- **Restock**: `MARK_RECEIVED` with `restock: true` puts `quantity` units back through `InventoryService.restock` (ledger reference `RETURN-<returnId>`).
  The state check makes it happen at most once per request. Not restocking (damaged goods) is the default.

---

## Customer

### Return JSON (`data` of create / get, items of the list)
```json
{
  "id": 14, "orderId": 301, "orderNumber": "MD-20261120-48213", "orderItemId": 611,
  "productName": "Jaipur Block Print Cotton Kurti", "sku": "KUR-A1B2C3-M-RED", "size": "M", "color": "Red",
  "imageUrl": "/placeholders/product-1.svg", "unitPrice": 1000.00, "quantity": 1,
  "type": "RETURN", "reason": "WRONG_SIZE", "reasonLabel": "Size or fit is not right", "comments": "Runs small",
  "status": "REQUESTED",
  "adminNote": "Please keep the tags on",
  "refunds": [ { "id": 5, "amount": 1000.00, "status": "REFUNDED", "processedAt": "2026-11-28T10:00:00.000Z" } ],
  "createdAt": "2026-11-26T09:00:00.000Z", "updatedAt": "2026-11-26T09:00:00.000Z"
}
```
`status`: `REQUESTED, APPROVED, REJECTED, PICKED_UP, RECEIVED, CLOSED`. `adminNote` (the store's latest note, e.g. why it was rejected) and
`comments` appear only when set. `refunds` is empty until the store opens one.

### GET /returns/reasons
Any signed-in user. `data`: the fixed reason list, `[ { "code": "WRONG_SIZE", "label": "Size or fit is not right" }, ... ]`.
Codes: `WRONG_SIZE, DAMAGED_OR_DEFECTIVE, WRONG_ITEM_RECEIVED, NOT_AS_DESCRIBED, COLOUR_DIFFERENT, QUALITY_ISSUE, CHANGED_MIND, OTHER`.

### GET /orders/{orderNumber}/return-options
Customer. What the "Return" screen needs. 404 `ORDER_NOT_FOUND` for an unknown or foreign order.
```json
{
  "orderNumber": "MD-20261120-48213", "orderStatus": "DELIVERED",
  "eligible": true, "windowDays": 7, "returnableUntil": "2026-11-30T18:30:00.000Z",
  "items": [
    { "orderItemId": 611, "productName": "Jaipur Block Print Cotton Kurti", "size": "M", "color": "Red", "imageUrl": "/placeholders/product-1.svg",
      "unitPrice": 1000.00, "orderedQuantity": 3, "returnableQuantity": 3, "hasOpenRequest": false }
  ],
  "reasons": [ { "code": "WRONG_SIZE", "label": "Size or fit is not right" } ]
}
```
When `eligible` is false, `reasonCode` / `reasonMessage` say why (`RETURN_NOT_ALLOWED`, `RETURN_WINDOW_EXPIRED`, `RETURN_QUANTITY_EXCEEDED` = nothing left).
`returnableQuantity` is 0 for a line that has an open request or nothing left. `returnableUntil` is omitted for an order that was never delivered.

### POST /orders/{orderNumber}/returns
Customer. Files one request for one line. 201 with the Return JSON; the order moves DELIVERED -> RETURN_REQUESTED (when it was DELIVERED).
```json
{ "orderItemId": 611, "quantity": 1, "type": "RETURN", "reason": "WRONG_SIZE", "comments": "Runs small" }
```
`orderItemId`, `quantity` (>= 1) and `reason` (one of the codes above) are required; `type` is `RETURN` (default) or `EXCHANGE`; `comments` max 1000 and
required for `OTHER`.
Errors: 400 `VALIDATION_FAILED` (missing field, unknown reason/type, quantity < 1), 400 `COMMENTS_REQUIRED`; 404 `ORDER_NOT_FOUND`, 404 `ORDER_ITEM_NOT_FOUND`
(the line is not part of this order); 409 `RETURN_ALREADY_OPEN`; 422 `RETURN_NOT_ALLOWED` (order not delivered / already returned / refunded),
`RETURN_WINDOW_EXPIRED`, `RETURN_QUANTITY_EXCEEDED`.

### GET /returns
Customer. Own requests, newest first. Query `page` (0-based, default 0), `size` (default 10, 1..100). `data`: `PageResponse<Return>`.

### GET /returns/{id}
Customer. `data`: the Return JSON. 404 `RETURN_NOT_FOUND` for an unknown id **or another user's request**.

---

## Admin returns (ADMIN / SUPER_ADMIN)

### Admin return JSON (`data` of detail and of every action, items of the list)
```json
{
  "id": 14, "orderId": 301, "orderNumber": "MD-20261120-48213", "orderStatus": "RETURN_REQUESTED",
  "paymentMethod": "COD", "paymentStatus": "COD_COLLECTED", "orderTotal": 1148.00, "deliveredAt": "2026-11-23T10:00:00.000Z",
  "customerId": 7, "customerName": "Asha Rao", "customerEmail": "asha@example.com", "customerPhone": "9876543210",
  "orderItemId": 611, "productName": "Jaipur Block Print Cotton Kurti", "sku": "KUR-A1B2C3-M-RED", "size": "M", "color": "Red",
  "imageUrl": "/placeholders/product-1.svg", "unitPrice": 1000.00, "orderedQuantity": 3, "quantity": 1,
  "type": "RETURN", "reason": "WRONG_SIZE", "reasonLabel": "Size or fit is not right", "comments": "Runs small",
  "status": "REQUESTED", "adminNote": "...",
  "allowedActions": ["APPROVE", "REJECT"],
  "restockedQuantity": 0,
  "refunds": [ { "id": 5, "amount": 1000.00, "status": "REQUESTED" } ],
  "createdAt": "2026-11-26T09:00:00.000Z", "updatedAt": "2026-11-26T09:00:00.000Z"
}
```
`allowedActions` is what the status allows now: REQUESTED `APPROVE, REJECT`; APPROVED `REJECT, MARK_PICKED_UP, MARK_RECEIVED`; PICKED_UP `MARK_RECEIVED`;
RECEIVED `CLOSE`; REJECTED / CLOSED none. Build the buttons from it. `restockedQuantity` appears once the goods are received (units put back on the shelf).
`customerName` is the account name (the shipping name is on the order).

### GET /admin/returns
Query (all optional): `status` (a return status, otherwise 400), `q` (case-insensitive contains over order number, customer e-mail, customer name, phone,
product name), `page` (default 0), `size` (default 20, max 100). Newest first. `data`: `PageResponse<AdminReturn>`.

### GET /admin/returns/{id}
`data`: Admin return JSON. 404 `RETURN_NOT_FOUND`.

### PATCH /admin/returns/{id}
```json
{ "action": "MARK_RECEIVED", "note": "Looks fine", "restock": true }
```
`action` required: `APPROVE`, `REJECT`, `MARK_PICKED_UP`, `MARK_RECEIVED`, `CLOSE`. `note` (max 1000) is stored as the request's `adminNote`, shown to the customer and e-mailed;
**required for `REJECT`**. `restock` (default false) only counts for `MARK_RECEIVED`. `MARK_RECEIVED` also works straight from APPROVED (the customer shipped it themselves).
`data`: Admin return JSON. The order follows as described above (RETURNED / DELIVERED when nothing is open any more).
Errors: 400 `VALIDATION_FAILED` (missing / unknown action), 400 `REASON_REQUIRED` (reject without a note), 404 `RETURN_NOT_FOUND`, 422 `INVALID_RETURN_TRANSITION`,
409 `CONCURRENT_UPDATE` (two writers raced on the same order: reload and retry).

---

## Admin refunds (ADMIN / SUPER_ADMIN)

### Refund JSON (`data` of detail / create / update, items of the list)
```json
{
  "id": 5, "orderId": 301, "orderNumber": "MD-20261120-48213", "customerName": "Asha Rao", "customerEmail": "asha@example.com",
  "paymentId": 31, "paymentProvider": "COD", "paymentStatus": "REFUND_PENDING", "paymentAmount": 1148.00, "refundableRemaining": 148.00,
  "returnId": 14, "amount": 1000.00, "status": "REQUESTED", "offline": true,
  "providerRefundId": "rfnd_abc", "reason": "Return #14", "processedAt": "2026-11-28T10:00:00.000Z",
  "actorUserId": 2, "actorName": "Store Admin",
  "allowedStatuses": ["APPROVED", "FAILED"],
  "createdAt": "2026-11-27T09:00:00.000Z", "updatedAt": "2026-11-27T09:00:00.000Z"
}
```
`returnId` is omitted for a cancelled-order refund; `providerRefundId` for COD refunds and until an online refund is completed; `processedAt` until REFUNDED / FAILED.
`offline` is true when the payment is cash on delivery (manual payout). `refundableRemaining` is what can still be refunded on the payment (FAILED refunds do not count).
`actorUserId` / `actorName` are the admin who created or last changed the refund. `allowedStatuses` = the statuses the refund may move to now (build the buttons from it):
REQUESTED `APPROVED, FAILED`; APPROVED `PROCESSING, FAILED`; PROCESSING `REFUNDED, FAILED`; REFUNDED / FAILED none.

### GET /admin/refunds
Query (all optional): `status` (a refund status, otherwise 400), `returnId`, `q` (order number / customer e-mail / name, case-insensitive contains), `page` (default 0),
`size` (default 20, max 100). Newest first. `data`: `PageResponse<Refund>`.

### GET /admin/refunds/{id}
`data`: Refund JSON. 404 `REFUND_NOT_FOUND`.

### POST /admin/refunds
Opens a refund (status `REQUESTED`, payment becomes `REFUND_PENDING`). 201 with the Refund JSON. Send **either** `returnId` **or** `orderId`:
```json
{ "returnId": 14, "amount": 1000.00, "reason": "Return received in good condition" }
```
- With `returnId`: the return must be of type RETURN and RECEIVED (or CLOSED); the default `amount` (when omitted) is the line value (`unitPrice x quantity`) minus the line's
  share of the order discount, capped at what is still refundable (shipping and COD fee are refunded only if the admin types a larger amount).
- With `orderId` (no return): the order must be CANCELLED and paid online (a prepaid payment); default `amount` = everything still refundable.
- `amount` (optional, > 0, 2 decimals) may never exceed `refundableRemaining`; `reason` max 500 (defaults to "Return #id" / "Order cancelled").
Errors: 400 `VALIDATION_FAILED` (amount <= 0 / too many decimals), 400 `REFUND_TARGET_REQUIRED`, 400 `ORDER_MISMATCH` (return and order do not match); 404 `RETURN_NOT_FOUND`,
`ORDER_NOT_FOUND`; 409 `REFUND_ALREADY_EXISTS` (the return already has a refund that is not FAILED); 422 `REFUND_NOT_APPLICABLE` (exchange, order not cancelled, cancelled COD order),
`RETURN_NOT_RECEIVED`, `PAYMENT_NOT_REFUNDABLE` (payment not collected/captured yet, or already fully refunded), `REFUND_EXCEEDS_PAYMENT`; 409 `CONCURRENT_UPDATE` (retry).

### PATCH /admin/refunds/{id}
```json
{ "status": "REFUNDED", "note": "Paid by bank transfer", "providerRefundId": "rfnd_abc" }
```
`status` required: the next workflow status. `note` (max 500) is appended to the refund's `reason`; **required for `FAILED`**. `providerRefundId` (max 100) is only for an
online payment's `REFUNDED` step.
Effects: the payment and `orders.paymentStatus` are recomputed (see the rules above); `REFUNDED` sets `processedAt`, may move a RETURNED order to REFUNDED and e-mails the customer;
`FAILED` sets `processedAt` and frees the amount and the return for a new refund; the acting admin becomes `actorUserId`.
`data`: Refund JSON. Errors: 400 `VALIDATION_FAILED` (missing / unknown status), 400 `REASON_REQUIRED` (FAILED without note), 400 `PROVIDER_REFUND_ID_NOT_ALLOWED` (COD),
404 `REFUND_NOT_FOUND`, 409 `PROVIDER_REFUND_ID_TAKEN`, 409 `CONCURRENT_UPDATE`, 422 `INVALID_REFUND_TRANSITION`.

---

## Error codes of this task

| Code | HTTP | When |
|---|---|---|
| `ORDER_NOT_FOUND` | 404 | unknown order, or (customer endpoints) somebody else's order |
| `ORDER_ITEM_NOT_FOUND` | 404 | the `orderItemId` is not a line of that order |
| `RETURN_NOT_FOUND` | 404 | unknown return, or (customer endpoints) somebody else's |
| `REFUND_NOT_FOUND` | 404 | unknown refund |
| `RETURN_NOT_ALLOWED` | 422 | order not delivered, or already returned / refunded / cancelled |
| `RETURN_WINDOW_EXPIRED` | 422 | later than `returns.windowDays` Kolkata days after delivery |
| `RETURN_QUANTITY_EXCEEDED` | 422 | more units than are still returnable on the line |
| `RETURN_ALREADY_OPEN` | 409 | an open request exists for the line |
| `COMMENTS_REQUIRED` | 400 | reason `OTHER` without comments |
| `INVALID_RETURN_TRANSITION` | 422 | the action is not allowed from the request's status |
| `REASON_REQUIRED` | 400 | reject a return / fail a refund without a note |
| `REFUND_TARGET_REQUIRED`, `ORDER_MISMATCH` | 400 | create refund without `returnId`/`orderId`, or the two disagree |
| `REFUND_NOT_APPLICABLE` | 422 | exchange; order not cancelled; cancelled cash-on-delivery order |
| `RETURN_NOT_RECEIVED` | 422 | refund for a return whose goods have not been received |
| `PAYMENT_NOT_REFUNDABLE` | 422 | payment not collected/captured, or already fully refunded |
| `REFUND_EXCEEDS_PAYMENT` | 422 | amount above what is still refundable (or no amount left) |
| `REFUND_ALREADY_EXISTS` | 409 | the return already has a refund that is not FAILED |
| `INVALID_REFUND_TRANSITION` | 422 | the refund status change is not allowed |
| `PROVIDER_REFUND_ID_NOT_ALLOWED` | 400 | a provider refund id on a cash-on-delivery refund |
| `PROVIDER_REFUND_ID_TAKEN` | 409 | the provider refund id is already recorded |
| `VALIDATION_FAILED` | 400 | bean validation, unknown enum value, with `fieldErrors` where known |
| `CONCURRENT_UPDATE` | 409 | two writers raced on the same order (retry) |

---

## For other tasks

- Migration `V700__refunds_one_active_per_return.sql`: partial unique index `uq_refunds_one_active_per_return` on `refunds(return_id)` where `return_id is not null and status <> 'FAILED'`
  (no new table, so no extra RLS statement). Repositories got small appended methods: `RefundRepository` (now also a `JpaSpecificationExecutor`:
  `searchAdmin`, `findByReturnRequestIdOrderByIdAsc`, `existsByProviderRefundId`), `ReturnRequestRepository.searchAdmin`.
- `ReturnFlow` (package `service.impl`) holds the return transition table and the return-window rule; `ReturnReason` / `ReturnAction` live in `com.maandhaga.service`.
- The admin dashboard's pending-returns count can use `ReturnRequestRepository.countByStatus(REQUESTED)`.
- The tests (`com.maandhaga.returns.*`) deliver orders through the real admin order API; remember that `AbstractOrderTest.cleanUp()` does not delete `returns`, extend
  `AbstractReturnTest` for tests that create returns.
