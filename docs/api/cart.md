# Cart, wishlist, coupons and pricing API (task `cart`)

Base path `/api/v1`. Every response uses the envelope `{ "success": true, "data": ..., "error": null, "timestamp": "..." }`;
errors are `{ "success": false, "data": null, "error": { "code": "...", "message": "...", "fieldErrors": [...] } }`.
Paged data is `{ "items": [...], "page": 0, "size": 20, "totalItems": 3, "totalPages": 1 }` (`page` is 0-based).

Conventions that matter for the frontends

- Money is a JSON number with 2 decimals (`1299.00`), INR. Fields whose value is `null` are **omitted** (a missing key means null).
  Lists are never omitted.
- Cart and wishlist endpoints need a signed-in user (`Authorization: Bearer <access token>`); anonymous gets 401. Guests keep their
  cart in localStorage and send it to `POST /cart/merge` after login.
- The client never sends prices, totals or discounts. Every cart response carries the server-computed `summary`.
- Admin coupon endpoints need role `ADMIN` or `SUPER_ADMIN` (customer 403, anonymous 401).
- Business error codes (HTTP 422 unless noted):

| Code | When |
|---|---|
| `VARIANT_NOT_FOUND` (404) | variantId does not exist |
| `CART_ITEM_NOT_FOUND` (404) | itemId does not exist **or belongs to another user** |
| `PRODUCT_NOT_FOUND` (404) | wishlist add of a missing / non-ACTIVE product |
| `PRODUCT_UNAVAILABLE` | variant inactive or product not ACTIVE |
| `OUT_OF_STOCK` | no available stock (`onHand - reserved <= 0`) |
| `INSUFFICIENT_STOCK` | resulting quantity is more than the available stock (message says how many are left) |
| `MAX_QUANTITY_EXCEEDED` | resulting quantity is above `checkout.maxQtyPerItem` (and never above 99) |
| `COUPON_NOT_FOUND` | unknown / blank code |
| `COUPON_INACTIVE` | coupon disabled by an admin |
| `COUPON_NOT_STARTED` / `COUPON_EXPIRED` | outside `startsAt` .. `expiresAt` |
| `COUPON_MIN_ORDER` | merchandise subtotal below `minOrderAmount` |
| `COUPON_LIMIT_REACHED` | global `usageLimit` used up |
| `COUPON_USER_LIMIT_REACHED` | this user already used it `perUserLimit` times |

Validation problems are 400 `VALIDATION_FAILED` with `fieldErrors`.

---

## Cart

One cart per user, persisted in the database. It is created lazily by the first write; `GET /cart` of a user without a cart returns an empty
cart (`id` omitted). All cart endpoints return the full cart afterwards (except merge, which wraps it).

### Cart JSON (`data` of every cart endpoint)

```json
{
  "id": 41,
  "items": [
    {
      "id": 77,
      "variantId": 213,
      "productId": 12,
      "productName": "Jaipur Block Print Cotton Kurti",
      "slug": "jaipur-block-print-cotton-kurti",
      "imageUrl": "/placeholders/product-1.svg",
      "sku": "KUR-A1B2C3-M-RED",
      "size": "M",
      "color": "Red",
      "colorHex": "#C0392B",
      "quantity": 2,
      "unitPrice": 999.00,
      "mrp": 1499.00,
      "lineTotal": 1998.00,
      "stockStatus": "IN_STOCK",
      "maxQuantity": 10,
      "purchasable": true,
      "warnings": []
    }
  ],
  "itemCount": 2,
  "summary": {
    "subtotal": 1998.00,
    "discount": 199.80,
    "shipping": 99.00,
    "codFee": 0.00,
    "taxIncluded": 85.63,
    "total": 1897.20,
    "freeShippingThreshold": 1999.00,
    "amountToFreeShipping": 200.80,
    "coupon": {
      "couponId": 5,
      "code": "WELCOME10",
      "description": "10% off your first order",
      "type": "PERCENT",
      "value": 10.00,
      "discountAmount": 199.80,
      "valid": true
    },
    "hasIssues": false
  }
}
```

Field notes

- `items[]` are ordered oldest first. `itemCount` is the sum of quantities (use it for the header badge). `id` is the **cart item id** used by PATCH/DELETE.
- `imageUrl`: the image of the variant's colour when the product has one, else the product's primary image (may be absent).
- `stockStatus`: `IN_STOCK`, `LOW_STOCK` (available <= low-stock threshold), `OUT_OF_STOCK`, `UNAVAILABLE` (variant inactive / product no longer ACTIVE).
- `maxQuantity` = `min(available stock, checkout.maxQtyPerItem)`; 0 when out of stock / unavailable. Use it as the upper bound of the quantity picker.
- `warnings[]` = `{ "code", "message" }` with codes `PRODUCT_UNAVAILABLE`, `OUT_OF_STOCK`, `INSUFFICIENT_STOCK` (cart quantity above current stock),
  `MAX_QUANTITY_EXCEEDED`. Show them on the line and block checkout while `summary.hasIssues` is true.
- Lines with `purchasable=false` are shown but **not counted**: `lineTotal` is 0.00 and they are not part of `subtotal`. Lines that are only
  short of stock are still priced and counted (checkout refuses them).
- `summary` is computed by the single `PricingService` (see below). In the cart no payment method is chosen yet, so `codFee` is always 0.00;
  `POST /checkout/quote` (orders task) adds the COD fee. `taxIncluded` is informational (GST already inside the prices).
- `summary.coupon` is omitted when no coupon is applied. If the applied coupon became unusable (expired, limit reached, subtotal fell below its minimum
  order, disabled) the cart still loads with HTTP 200, `discount` is 0.00 and the coupon is reported as
  `{ "code": "OLD10", "discountAmount": 0.00, "valid": false, "reasonCode": "COUPON_EXPIRED", "reasonMessage": "This coupon has expired" }`.
  Show the message and offer to remove it.
- `amountToFreeShipping` is 0.00 once free shipping applies (discounted subtotal >= `freeShippingThreshold`).

### GET /cart
Customer. The cart JSON above. Empty cart: `{ "items": [], "itemCount": 0, "summary": { "subtotal": 0.00, "discount": 0.00, "shipping": 0.00, "codFee": 0.00, "taxIncluded": 0.00, "total": 0.00, "freeShippingThreshold": 1999.00, "amountToFreeShipping": 0.00, "hasIssues": false } }`.

### POST /cart/items
Customer. Adds a variant; adding a variant that is already in the cart **adds to its quantity**. The resulting quantity must respect stock and the per-item maximum.

```json
{ "variantId": 213, "quantity": 2 }
```
`quantity` 1..9999 (the business limits below are what actually bind). Response: cart JSON (HTTP 200).
Errors: 400 validation, 404 `VARIANT_NOT_FOUND`, 422 `PRODUCT_UNAVAILABLE`, `OUT_OF_STOCK`, `INSUFFICIENT_STOCK`, `MAX_QUANTITY_EXCEEDED`.
The request is rejected (not silently clamped); the message tells the user how many are left / the maximum.

### PATCH /cart/items/{itemId}
Customer. Sets the **absolute** quantity of one of your lines (use DELETE to remove it).
```json
{ "quantity": 3 }
```
Response: cart JSON. Lowering the quantity is always allowed (even for an out-of-stock line); raising it is checked like an add.
Errors: 404 `CART_ITEM_NOT_FOUND` (also for another user's item, which is left untouched), 422 as for add.

### DELETE /cart/items/{itemId}
Customer. Removes a line. Response: cart JSON. 404 `CART_ITEM_NOT_FOUND` for unknown / foreign items.

### POST /cart/coupon
Customer. Applies a coupon code (case-insensitive, trimmed) to the cart; replaces a previously applied coupon.
```json
{ "code": "welcome10" }
```
Response: cart JSON with `summary.coupon` and `summary.discount`. Errors: 422 `COUPON_*` (see table). The coupon is checked against the current subtotal and
the user's usage; the actual use is only taken at checkout.

### DELETE /cart/coupon
Customer. Removes the applied coupon (no error when none). Response: cart JSON.

### POST /cart/merge
Customer. Merges the guest cart (from localStorage) into the user's cart after login or registration.
```json
{ "items": [ { "variantId": 213, "quantity": 2 }, { "variantId": 305, "quantity": 1 } ] }
```
`items` required (may be empty, max 100). Rules:

- **Idempotent**: per variant the resulting quantity is `max(quantity already in the cart, guest quantity)`, never a sum and never lower than the existing
  line. Sending the same payload twice changes nothing. Repeated variant ids inside one payload use the largest quantity.
- The result is clamped to `min(available stock, checkout.maxQtyPerItem, 99)`; clamped items are listed in `merged` with a `reason`.
- Items that cannot be used are skipped and reported; the request still succeeds.

Response `data`:
```json
{
  "cart": { "id": 41, "items": [ ... ], "itemCount": 3, "summary": { ... } },
  "merged": [
    { "variantId": 213, "requestedQuantity": 2, "quantity": 2 },
    { "variantId": 305, "requestedQuantity": 7, "quantity": 3, "reason": "INSUFFICIENT_STOCK" }
  ],
  "skipped": [
    { "variantId": 999, "requestedQuantity": 1, "quantity": 0, "reason": "VARIANT_NOT_FOUND" },
    { "variantId": 410, "requestedQuantity": 1, "quantity": 0, "reason": "OUT_OF_STOCK" }
  ]
}
```
`skipped[].reason`: `VARIANT_NOT_FOUND`, `PRODUCT_UNAVAILABLE`, `OUT_OF_STOCK`. `merged[].reason` (only when reduced): `INSUFFICIENT_STOCK`, `MAX_QUANTITY_EXCEEDED`.
After a successful merge the frontend clears the guest cart.

---

## Wishlist

One wishlist per user, created lazily by the first add. Every endpoint returns the whole list as product cards (same `ProductCard` shape as the catalog),
newest added first. Products that are no longer ACTIVE stay stored but are hidden.

```json
{
  "items": [
    { "id": 12, "slug": "jaipur-block-print-cotton-kurti", "name": "Jaipur Block Print Cotton Kurti",
      "categoryName": "Kurtis", "categorySlug": "kurtis", "price": 999.00, "mrp": 1499.00, "discountPct": 33.36,
      "imageUrl": "/placeholders/product-1.svg", "hoverImageUrl": "/placeholders/product-2.svg",
      "colors": [ { "id": 10, "name": "Mustard", "hexCode": "#D4A017" } ],
      "inStock": true, "featured": true, "newArrival": false, "festive": false, "avgRating": 4.50, "reviewCount": 2 } ],
  "count": 1
}
```

### GET /wishlist
Customer. `data` as above (`{ "items": [], "count": 0 }` when empty).

### POST /wishlist/items
Customer. Idempotent: adding a product that is already on the list is a no-op (HTTP 200).
```json
{ "productId": 12 }
```
Response: the wishlist. Errors: 400 validation, 404 `PRODUCT_NOT_FOUND` (missing, DRAFT or ARCHIVED).

### DELETE /wishlist/items/{productId}
Customer. Idempotent (removing a product that is not on the list is fine). Response: the wishlist.

---

## Admin coupons (ADMIN / SUPER_ADMIN)

`AdminCoupon` JSON:
```json
{
  "id": 5,
  "code": "WELCOME10",
  "description": "10% off your first order",
  "type": "PERCENT",
  "value": 10.00,
  "maxDiscount": 300.00,
  "minOrderAmount": 999.00,
  "startsAt": "2026-11-01T00:00:00Z",
  "expiresAt": "2026-12-31T18:29:59Z",
  "usageLimit": 100,
  "perUserLimit": 1,
  "usedCount": 12,
  "enabled": true,
  "status": "ACTIVE",
  "createdAt": "2026-11-18T09:12:44.512Z",
  "updatedAt": "2026-11-18T09:12:44.512Z"
}
```
`status` is derived: `DISABLED`, `EXPIRED`, `SCHEDULED` (not started), `EXHAUSTED` (usage limit used up) or `ACTIVE`. `usedCount` is the number of orders that used it
(incremented atomically at checkout, decremented when such an order is cancelled).

Request body for create and replace (`CouponRequest`):
```json
{
  "code": "welcome10",
  "description": "10% off your first order",
  "type": "PERCENT",
  "value": 10,
  "maxDiscount": 300,
  "minOrderAmount": 999,
  "startsAt": "2026-11-01T00:00:00Z",
  "expiresAt": "2026-12-31T18:29:59Z",
  "usageLimit": 100,
  "perUserLimit": 1,
  "enabled": true
}
```
Rules: `code` required, 3-40 letters / digits / `-` / `_` (stored upper-case, unique ignoring case); `type` `PERCENT` or `FIXED`; `value` required, > 0, at most 2 decimals;
PERCENT value must be 1..100; `maxDiscount` (> 0) only applies to PERCENT (ignored and stored as null for FIXED); `minOrderAmount` >= 0 (default 0);
`startsAt`/`expiresAt` optional, expiry must be after start; `usageLimit` / `perUserLimit` optional, >= 1 (null = unlimited); `enabled` defaults to true on create and is left unchanged on replace when omitted.

### GET /admin/coupons
Query: `q` (matches code or description, case-insensitive), `enabled` (true/false), `page` (0-based, default 0), `size` (default 20, max 100). Newest first.
`data`: `PageResponse<AdminCoupon>`.

### GET /admin/coupons/{id}
`data`: `AdminCoupon`. 404 `COUPON_NOT_FOUND`.

### POST /admin/coupons
Body `CouponRequest`. HTTP 201, `data`: `AdminCoupon`.
Errors: 400 `VALIDATION_FAILED` (with fieldErrors), 400 `INVALID_COUPON_VALUE` (PERCENT outside 1..100), 400 `INVALID_COUPON_DATES` (expiry not after start),
409 `COUPON_CODE_EXISTS`.

### PUT /admin/coupons/{id}
Body `CouponRequest` (full replacement of the settings; `usedCount` is kept). Same errors as create plus 404 `COUPON_NOT_FOUND`.

### PATCH /admin/coupons/{id}/enabled
```json
{ "enabled": false }
```
`data`: `AdminCoupon`. 400 when `enabled` is missing, 404 `COUPON_NOT_FOUND`.

### DELETE /admin/coupons/{id}
`data` is null. 409 `COUPON_IN_USE` when the coupon has any usage (disable it instead), 404 `COUPON_NOT_FOUND`. Carts that had the coupon applied simply lose it.

---

## Pricing (`PricingService`, for the orders task)

`com.maandhaga.service.PricingService` is the **single** implementation of the PLAN section 5 algorithm; the cart, the checkout quote and checkout must all
call it and never re-derive totals.

```java
PricingResult price(List<PricingLine> lines, String couponCode, Long userId, PaymentMethod method);        // strict
PricingResult priceLenient(List<PricingLine> lines, String couponCode, Long userId, PaymentMethod method); // cart view
```

- `PricingLine(variantId, quantity)`; duplicate variants are merged; quantity < 1 gives 400 `INVALID_QUANTITY`.
- **Strict** (use in quote/checkout): an unusable coupon throws `BusinessRuleException` with the `COUPON_*` code. **Lenient**: reported in `appliedCoupon` (`valid=false`).
- Algorithm: `unitPrice = variant.priceOverride ?? product.salePrice`; `subtotal = sum(lineTotal)`; PERCENT discount = `subtotal * value / 100` capped by `maxDiscount`;
  FIXED = `min(value, subtotal)`; `shipping = (subtotal - discount) >= shipping.freeThreshold ? 0 : shipping.flatRate` (0 for an empty cart);
  `codFee = method == COD ? cod.fee : 0`; `total = discounted + shipping + codFee`; `taxIncluded = discounted * gst / (100 + gst)` when `tax.pricesInclusive` (informational, else 0).
  Free shipping applies at exactly the threshold. All math via `MoneyUtil` (HALF_UP, scale 2). The coupon minimum order is checked against the pre-discount subtotal.
- `PricingResult`: `lines[]` (`variantId, productId, productName, productSlug, sku, sizeLabel, colorName, unitPrice, mrp, quantity, lineTotal, purchasable, availableQty, lowStock, warnings[]`),
  `subtotal, discount, shipping, codFee, taxIncluded, total, appliedCoupon {couponId, code, description, type, value, discountAmount, valid, reasonCode, reasonMessage}`,
  `freeShippingThreshold, amountToFreeShipping, hasIssues`. Checkout must refuse an order when `hasIssues` is true (unavailable, out of stock, insufficient stock or
  above the per-item maximum) and re-check stock under lock via `InventoryService`.
- Lines with `purchasable=false` are excluded from the totals (`lineTotal` 0.00).
- **Transactions**: a `COUPON_*` exception thrown by strict `price()` (or by `redeem`) inside a surrounding `@Transactional` method marks that transaction
  rollback-only. Do not catch it and carry on: a quote that must tolerate a bad coupon (show "coupon invalid" but still price the cart) has to use `priceLenient`;
  `redeem` failures must abort checkout.

## Coupon redemption (`CouponService`, for the orders task)

```java
Coupon validate(String code, Long userId, BigDecimal subtotal);                    // read-only
void redeem(Coupon coupon, long userId, long orderId, BigDecimal discount);       // inside the checkout transaction
void release(long orderId);                                                        // on cancellation
CartService.clear(long userId);                                                    // after the order is placed (empties the cart and detaches its coupon)
```

- `redeem` must be called in the checkout transaction **after the order row exists** (it writes `coupon_usage(order_id)`, unique). The global limit is enforced by one
  conditional `UPDATE coupons SET used_count = used_count + 1 WHERE id = ? AND (usage_limit IS NULL OR used_count < usage_limit)`, so the limit can never be exceeded under
  concurrency; the per-user limit is checked right after. On failure it throws `COUPON_LIMIT_REACHED` / `COUPON_USER_LIMIT_REACHED` (and the checkout transaction should roll back).
  It does not clear the persistence context, and the `usedCount` of an already loaded `Coupon` instance is not refreshed.
- `release(orderId)` deletes the order's `coupon_usage` row and gives the use back (no-op when the order used no coupon). Call it when an order is cancelled.
- `PricingResult.appliedCoupon.couponId` identifies the coupon; load it with `CouponRepository.findById` for `redeem`.
