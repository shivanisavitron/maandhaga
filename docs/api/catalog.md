# Catalog API (task `catalog`)

Categories, products, variants, inventory, media, reviews and the home aggregate. Base path `/api/v1`.
Every response uses the envelope `{ "success": true, "data": ..., "error": null, "timestamp": "..." }`; errors are
`{ "success": false, "data": null, "error": { "code": "...", "message": "...", "fieldErrors": [...] } }`.
Paged data is `{ "items": [...], "page": 0, "size": 12, "totalItems": 40, "totalPages": 4 }` (`page` is 0-based).

Conventions that matter for the frontends

- Money is a JSON number with 2 decimals (`1499.00`). Timestamps are ISO-8601 UTC strings.
- Fields whose value is `null` are **omitted** from responses (global `non_null` setting): treat a missing key as null.
  Lists are never omitted (empty `[]`).
- Media URLs are server-relative (`/media/products/<file>.png`, `/placeholders/product-1.svg`) or absolute `https://`.
- **GET /products page size parameter is `limit`, not `size`**: `size` is the size-label filter there (PLAN lists both
  under the same name, they cannot coexist). All other list endpoints use `page` and `size` (max 100).
- Only ACTIVE products are visible publicly. DRAFT / ARCHIVED products give 404 on the public detail endpoints.
- Admin endpoints need role `ADMIN` or `SUPER_ADMIN` (customer 403, anonymous 401).

---

## Public

### GET /categories
Public. Category tree, active categories only, children nested, `productCount` = ACTIVE products in the category and its descendants.

```json
{ "success": true, "data": [
  { "id": 1, "name": "Kurtis", "slug": "kurtis", "imageUrl": "/placeholders/category-kurtis.svg",
    "description": "Everyday and occasion kurtis.", "sortOrder": 10, "active": true, "showOnHome": true,
    "productCount": 3, "children": [] } ] }
```
(`parentId` is present on child nodes.)

### GET /products
Public. Query parameters (all optional):

| Param | Meaning |
|---|---|
| `q` | search text; every word must occur in name or description (case-insensitive, partial words work); max 100 chars |
| `category` | category slug; includes all active sub-categories; unknown slug gives an empty page |
| `minPrice`, `maxPrice` | sale price range (inclusive); min > max gives 400 `INVALID_PRICE_RANGE` |
| `size` | size label(s), e.g. `size=M` or `size=M,L` or repeated; OR within the filter |
| `color` | colour name(s), e.g. `color=Red,Teal`; OR within the filter |
| `inStock` | `true` keeps products with at least one active variant with available stock. With `size`/`color` the SAME variant must match all given conditions |
| `sort` | `newest` \| `price_asc` \| `price_desc` \| `popular` (sold_count). Default: relevance when `q` is given (name match first, then FULLTEXT hits, then others, best sellers first), otherwise `newest`. Anything else gives 400 `INVALID_SORT` |
| `page` | 0-based, default 0 |
| `limit` | page size 1-100, default 12 |

Response `data` (`PageResponse<ProductCard>`):

```json
{ "items": [
  { "id": 12, "slug": "jaipur-block-print-cotton-kurti", "name": "Jaipur Block Print Cotton Kurti",
    "categoryName": "Kurtis", "categorySlug": "kurtis",
    "price": 999.00, "mrp": 1499.00, "discountPct": 33.36,
    "imageUrl": "/placeholders/product-1.svg", "hoverImageUrl": "/placeholders/product-2.svg",
    "colors": [ { "id": 10, "name": "Mustard", "hexCode": "#D4A017" }, { "id": 15, "name": "Teal", "hexCode": "#2A7F80" } ],
    "inStock": true, "featured": true, "newArrival": false, "festive": false,
    "avgRating": 4.50, "reviewCount": 2 } ],
  "page": 0, "size": 12, "totalItems": 24, "totalPages": 2 }
```
`imageUrl` is the primary image, `hoverImageUrl` the next one (both omitted when there are no images).
`price` is the product sale price; a variant can override it (see the detail endpoint). `colors` lists the colours of active variants.

### GET /products/filters
Public. Filter options of the ACTIVE catalog (sizes and colours used by active variants of active products, price range).

```json
{ "data": { "sizes": [ { "id": 2, "label": "S", "sortOrder": 20 } ],
            "colors": [ { "id": 7, "name": "Red", "hexCode": "#C0392B" } ],
            "minPrice": 549.00, "maxPrice": 9499.00 } }
```

### GET /products/suggest?q=
Public. Autosuggest; needs `q` of at least 2 characters (otherwise `[]`), max 8 results, best sellers first.

```json
{ "data": [ { "name": "Chikankari Straight Kurti", "slug": "chikankari-straight-kurti",
              "imageUrl": "/placeholders/product-3.svg", "price": 1699.00, "categoryName": "Kurtis" } ] }
```

### GET /products/{slug}
Public. Full product detail. 404 `PRODUCT_NOT_FOUND` for unknown, DRAFT or ARCHIVED products.

```json
{ "data": {
  "id": 12, "slug": "jaipur-block-print-cotton-kurti", "name": "Jaipur Block Print Cotton Kurti",
  "sku": "MD-KUR-7K3QX9", "description": "...", "fabric": "Pure cotton", "careInstructions": "Machine wash cold ...",
  "category": { "id": 1, "name": "Kurtis", "slug": "kurtis" },
  "price": 999.00, "mrp": 1499.00, "discountPct": 33.36, "inStock": true,
  "featured": true, "newArrival": false, "festive": false, "avgRating": 4.50, "reviewCount": 2,
  "images": [ { "id": 31, "url": "/placeholders/product-1.svg", "altText": "Jaipur ... - view 1", "colorId": null, "primary": true, "sortOrder": 0 } ],
  "sizes":  [ { "id": 3, "label": "M", "inStock": true }, { "id": 4, "label": "L", "inStock": false } ],
  "colors": [ { "id": 10, "name": "Mustard", "hexCode": "#D4A017", "inStock": true } ],
  "variants": [ { "id": 55, "sku": "MD-KUR-7K3QX9-M-MUSTARD", "sizeId": 3, "sizeLabel": "M", "colorId": 10,
                  "colorName": "Mustard", "colorHex": "#D4A017", "price": 999.00, "mrp": 1499.00, "discountPct": 33.36,
                  "inStock": true, "availableQty": 10, "lowStock": false } ] } }
```
- `images`: ordered primary first, then `sortOrder`. `colorId` set means "shows this colour" (switch the gallery when the colour is selected; images without `colorId` apply to all).
- `variants`: only active variants, ordered by size order then colour name. `price` is `priceOverride ?? salePrice`; use the variant price when a variant is selected.
- `availableQty` is `min(available, checkout.maxQtyPerItem)` (default 10): a display cap, not the exact stock. `lowStock` is true when 0 < available <= low-stock threshold ("only a few left").
- `sizes` / `colors` are the distinct options of the active variants with an `inStock` flag (any variant in stock).
- The server re-validates stock and prices on cart/checkout; never trust these values for totals.

### GET /products/{slug}/related?limit=8
Public. `ProductCard[]` (max 24): same category first (best sellers first), topped up with other popular products; never the product itself. 404 for non-ACTIVE products.

### GET /products/{slug}/reviews?page=0&size=10
Public. APPROVED reviews only, newest first (`size` max 50).

```json
{ "data": { "items": [ { "id": 3, "rating": 5, "title": "Lovely", "body": "Great fabric and fit",
                         "reviewerName": "Priya S.", "verifiedPurchase": true, "status": "APPROVED",
                         "createdAt": "2026-11-19T10:15:30.123Z" } ],
            "page": 0, "size": 10, "totalItems": 1, "totalPages": 1 } }
```
`reviewerName` is first name plus last initial; e-mails are never exposed.

### POST /products/{id}/reviews
Authenticated customer (`{id}` is the numeric product id). Request:
`{ "rating": 5, "title": "Lovely", "body": "Great fabric and fit" }` (`rating` 1-5 required, `title` max 150, `body` max 2000).
Returns 201 with the review (`status` `PENDING`; it appears publicly only after an admin approves it).
Errors: 401 unauthenticated; 400 `VALIDATION_FAILED`; 404 `PRODUCT_NOT_FOUND`; 422 `NOT_VERIFIED_PURCHASER`
(the user has no order with status DELIVERED containing the product); 409 `REVIEW_ALREADY_EXISTS` (one review per user and product).

For the admin-ops task: `ReviewService.recomputeProductRating(Long productId)` (public bean method) recomputes
`products.avg_rating` (2 decimals, HALF_UP) and `review_count` from the APPROVED reviews. Call it after every moderation
change (approve, reject, delete). Note it uses a bulk update that clears the persistence context.

### GET /home
Public. Everything the home page needs in one call, built from banners, `homepage_sections`, categories, collections,
testimonials and the product tables. Render `sections` **in the order given** (already sorted by `sort_order`, invisible
sections are omitted). Banners are live ones only (active, inside their optional start/end window).

```json
{ "data": {
  "heroBanners":    [ { "id": 1, "placement": "HERO", "title": "Elegance Woven in Tradition.", "subtitle": "Discover timeless ...",
                        "cta1Label": "Shop Now", "cta1Url": "/shop", "cta2Label": "Explore Collection", "cta2Url": "/shop?sort=newest",
                        "imageUrl": "/placeholders/hero-1.svg", "mobileImageUrl": "/placeholders/hero-mobile.svg", "textPosition": "LEFT" } ],
  "festiveBanners": [ { "...same shape, placement FESTIVE": "" } ],
  "promoBanners":   [ { "...same shape, placement PROMO": "" } ],
  "sections": [
    { "key": "categories",   "title": "Shop by Category", "subtitle": "Find your perfect style", "sortOrder": 10, "config": { "limit": 8 },
      "data": [ { "id": 1, "name": "Kurtis", "slug": "kurtis", "imageUrl": "/placeholders/category-kurtis.svg", "description": "...",
                  "sortOrder": 10, "active": true, "showOnHome": true, "productCount": 6, "children": [] } ] },
    { "key": "new_arrivals", "title": "New Arrivals",  "sortOrder": 20, "config": { "limit": 8 }, "data": [ "ProductCard", "..." ] },
    { "key": "best_sellers", "title": "Best Sellers",  "sortOrder": 30, "config": { "limit": 8 }, "data": [ "ProductCard", "..." ] },
    { "key": "collections",  "title": "Curated Collections", "sortOrder": 40, "config": { "limit": 4 },
      "data": [ { "id": 2, "name": "Wedding Edit", "slug": "wedding-edit", "description": "...", "imageUrl": "/placeholders/collection-1.svg",
                  "products": [ "ProductCard (max 8, ACTIVE only, collection order)" ] } ] },
    { "key": "festive",      "title": "Festive Edit",  "sortOrder": 50, "config": { "limit": 8 },
      "data": { "banners": [ "same as festiveBanners" ], "products": [ "ProductCard (festive flag)" ] } },
    { "key": "testimonials", "title": "Words from Our Customers", "sortOrder": 60, "config": { "limit": 6 },
      "data": [ { "id": 1, "customerName": "Priya", "location": "Chennai", "quote": "...", "rating": 5, "avatarUrl": "/placeholders/avatar-1.svg" } ] },
    { "key": "newsletter",   "title": "Stay in Touch", "subtitle": "Subscribe for new arrivals and offers", "sortOrder": 70, "config": {}, "data": {} }
  ] } }
```
Section data by `key`:

| key | `data` | rule |
|---|---|---|
| `categories` | `Category[]` (flat, `children` empty) | active categories with `show_on_home`, ordered by sort order, `config.limit` |
| `new_arrivals` | `ProductCard[]` | products flagged new arrival (newest first), topped up with the newest products up to `limit` |
| `best_sellers` | `ProductCard[]` | highest `sold_count` first, only products that sold at least once |
| `collections` | `Collection[]` with `products` | active collections in order; each with up to 8 ACTIVE products in collection order |
| `festive` | `{ banners, products }` | live FESTIVE banners and products flagged festive (best sellers first) |
| `testimonials` | `Testimonial[]` | active testimonials in order, `limit` |
| `newsletter` and any unknown key | `{}` | the storefront renders its own block from site config |

`config` is the section's JSON config (`{}` when empty); `limit` is read from it (default 8, max 24). A section whose data
is empty can be skipped by the storefront.

---

## Admin (ADMIN)

All under `/api/v1/admin`. Unknown ids give 404 with a specific code. `Valid` failures give 400 `VALIDATION_FAILED` with `fieldErrors`.

### Products

| Method and path | Purpose |
|---|---|
| `GET /admin/products?q=&status=&categoryId=&page=&size=` | list; `q` matches name, slug, SKU base and any variant SKU |
| `GET /admin/products/{id}` | full product incl. inactive variants, stock and all images |
| `POST /admin/products` | create (201) with nested variants and initial stock |
| `PUT /admin/products/{id}` | update product fields |
| `DELETE /admin/products/{id}` | hard delete; **archives instead** (status ARCHIVED) when the product was ever ordered |
| `PATCH /admin/products/{id}/status` | `{ "status": "DRAFT" \| "ACTIVE" \| "ARCHIVED" }` |
| `POST /admin/products/{id}/variants` | add a variant (201) |
| `PUT /admin/products/{id}/variants/{variantId}` | edit sku, price override, active, low-stock threshold |
| `DELETE /admin/products/{id}/variants/{variantId}` | deactivate (soft delete; orders keep referencing it) |

`POST /admin/products` request:
```json
{ "name": "Aurora Kurti", "slug": null, "skuBase": null, "description": "...", "fabric": "Cotton", "careInstructions": "Hand wash",
  "categoryId": 1, "mrp": 2000, "salePrice": 1500, "status": "DRAFT", "featured": false, "festive": false, "newArrival": true,
  "variants": [ { "sizeId": 3, "colorId": 7, "sku": null, "priceOverride": null, "active": true, "initialStock": 12, "lowStockThreshold": null } ] }
```
- `slug` (blank = generated from the name, made unique with `-2`, `-3`; `suggest` and `filters` are reserved) and `skuBase` (blank = `MD-<CAT>-<6 chars>`; custom values: 3-40 chars of `A-Z0-9-`, upper-cased) are unique.
- Variant `sku` blank = `<skuBase>-<SIZE>-<COLOUR>`. `initialStock` writes an `ADJUST` ledger row "Initial stock".
- Rules: `salePrice <= mrp` (400 `INVALID_PRICE`), `priceOverride <= mrp`; `discountPct` is computed; ACTIVE needs at least one active variant (422 `PRODUCT_NEEDS_VARIANT`).
- `PUT` body = same fields without `skuBase`/`variants`, plus optional `version` (stale value gives 409 `STALE_PRODUCT`); a blank `slug` keeps the current one; omitted booleans become false.
- Errors: 404 `CATEGORY_NOT_FOUND` `SIZE_NOT_FOUND` `COLOR_NOT_FOUND` `PRODUCT_NOT_FOUND` `VARIANT_NOT_FOUND`; 409 `SLUG_TAKEN` `SKU_TAKEN` `VARIANT_EXISTS`; 400 `DUPLICATE_VARIANT` `INVALID_SKU` `INVALID_PRICE`.

Response `data` (`AdminProduct`) of create/get/update/status/variant/image calls:
```json
{ "id": 6, "name": "Aurora Kurti", "slug": "aurora-kurti", "skuBase": "MD-KUR-89VP6M", "description": "...", "fabric": "Cotton",
  "careInstructions": "Hand wash", "categoryId": 1, "categoryName": "Kurtis", "mrp": 2000.00, "salePrice": 1500.00, "discountPct": 25.00,
  "status": "DRAFT", "featured": false, "festive": false, "newArrival": true, "soldCount": 0, "avgRating": 0, "reviewCount": 0,
  "version": 0, "createdAt": "...", "updatedAt": "...",
  "images": [ { "id": 31, "url": "/media/products/ab12....png", "altText": "front", "colorId": null, "mediaAssetId": 9, "sortOrder": 0, "primary": true } ],
  "variants": [ { "id": 5, "sku": "MD-KUR-89VP6M-M-RED", "sizeId": 3, "sizeLabel": "M", "colorId": 7, "colorName": "Red", "colorHex": "#C0392B",
                  "priceOverride": null, "active": true, "onHand": 12, "reserved": 0, "available": 12, "lowStockThreshold": null } ] }
```
List row (`AdminProductListItem`): `id, name, slug, skuBase, categoryId, categoryName, mrp, salePrice, discountPct, status, imageUrl, variantCount, totalAvailable, soldCount, featured, festive, newArrival, updatedAt`.
Delete result: `{ "id": 6, "deleted": true, "archived": false }` (`deleted:false, archived:true` when it had orders).
Variant update body: `{ "sku": null, "priceOverride": 750, "active": true, "lowStockThreshold": 9 }` (null `priceOverride` clears the override, null `lowStockThreshold` = global setting, null `sku`/`active` keep the current value; stock is never changed here).

### Product images

| Method and path | Purpose |
|---|---|
| `POST /admin/products/{id}/images` | multipart upload (201): field `files` (repeatable, max 10 per request, max 20 per product) or `file`; optional `colorId`, `altText`, `primary` (bool) |
| `POST /admin/products/{id}/images/attach` | `{ "mediaAssetId": 9, "colorId": null, "altText": "...", "primary": false }` attach a media-library asset (201) |
| `PATCH /admin/products/{id}/images/{imageId}` | `{ "altText", "colorId", "clearColor": true, "primary": true, "sortOrder" }` (all optional) |
| `PUT /admin/products/{id}/images/order` | `{ "imageIds": [ids in the new order] }`, must list every image once (400 `INVALID_ORDER`) |
| `DELETE /admin/products/{id}/images/{imageId}` | removes the image; its media asset and file are deleted too when nothing else references them |

All return the refreshed `AdminProduct`. The first image becomes primary; exactly one image is primary at any time; the gallery order is primary first,
then `sortOrder`. Files go through `ImageStorage` (JPEG/PNG/WebP/GIF, max 5 MB; errors `IMAGE_EMPTY`, `IMAGE_INVALID_TYPE`, `IMAGE_TOO_LARGE`, ...)
and are registered in `media_assets` (folder `products`). Other errors: 404 `IMAGE_NOT_FOUND` `MEDIA_NOT_FOUND` `COLOR_NOT_FOUND`, 400 `TOO_MANY_FILES`, 422 `TOO_MANY_IMAGES`.

### Categories, sizes, colours

| Method and path | Request `data` / notes |
|---|---|
| `GET /admin/categories` | flat list incl. inactive, `productCount` = products directly in it |
| `GET /admin/categories/{id}` | one |
| `POST /admin/categories` (201), `PUT /admin/categories/{id}` | `{ "name": "Dupattas", "slug": null, "parentId": null, "imageUrl": null, "description": "...", "sortOrder": 7, "active": true, "showOnHome": true }`; blank slug on create is generated, on update the current one is kept; 409 `SLUG_TAKEN`; 400 `INVALID_PARENT` (cycle); 404 `CATEGORY_NOT_FOUND` |
| `DELETE /admin/categories/{id}` | 409 `CATEGORY_IN_USE` while it has products or sub-categories |
| `GET /admin/sizes`, `POST` (201), `PUT /admin/sizes/{id}`, `DELETE` | `{ "label": "XL", "sortOrder": 50 }` (label upper-cased, unique: 409 `SIZE_EXISTS`; omitted sortOrder appends); response `{ id, label, sortOrder }`; delete 409 `SIZE_IN_USE` |
| `GET /admin/colors`, `POST` (201), `PUT /admin/colors/{id}`, `DELETE` | `{ "name": "Rose", "hexCode": "#E8A0B4" }` (hex `#RRGGBB`, stored upper-case; 409 `COLOR_EXISTS`); response `{ id, name, hexCode }`; delete 409 `COLOR_IN_USE` |

Category response: `{ id, name, slug, parentId, imageUrl, description, sortOrder, active, showOnHome, productCount, children: [] }`.

### Inventory

| Method and path | Purpose |
|---|---|
| `GET /admin/inventory?q=&lowStock=false&page=&size=` | one row per variant; `q` matches product name, product SKU base, variant SKU; `lowStock=true` keeps rows at/below their threshold |
| `GET /admin/inventory/low-stock?page=&size=` | active variants at/below their threshold, lowest available first |
| `PATCH /admin/inventory/{variantId}` | `{ "delta": -3, "reason": "Damaged in storage" }` (delta non-zero, reason mandatory) |
| `GET /admin/inventory/{variantId}/movements?page=&size=` | ledger, newest first |

Inventory row: `{ "variantId": 5, "productId": 6, "productName": "Aurora Kurti", "sku": "MD-KUR-89VP6M-M-RED", "sizeLabel": "M", "colorName": "Red",
"onHand": 12, "reserved": 0, "available": 12, "lowStockThreshold": null, "effectiveThreshold": 5, "lowStock": false, "variantActive": true, "updatedAt": "..." }`
(`lowStockThreshold` is the per-variant override, `effectiveThreshold` what is applied; the default is the `inventory.lowStockThreshold` setting).
Movement: `{ "id": 1, "variantId": 5, "type": "ADJUST", "quantity": -3, "reference": null, "note": "Damaged in storage", "actorUserId": 2, "createdAt": "..." }`
(`type` RESERVE, RELEASE, COMMIT, RESTOCK, ADJUST; `quantity` is the number of units, signed for ADJUST).
Adjust errors: 400 `VALIDATION_FAILED` (missing reason) `INVALID_DELTA` (zero); 422 `INSUFFICIENT_STOCK` (result would go below the reserved quantity, never negative); 404 `VARIANT_NOT_FOUND`.

### Media library

| Method and path | Purpose |
|---|---|
| `POST /admin/media` | multipart `file` (+ optional `altText`), 201; stored under `/media/library/` |
| `GET /admin/media?page=&size=` | newest first (default size 24) |
| `DELETE /admin/media/{id}` | deletes row and file; 409 `MEDIA_IN_USE` while a product image, category, banner, collection, testimonial or site setting still uses its URL |

Asset: `{ "id": 9, "url": "/media/library/ab12....png", "storage": "LOCAL", "originalFilename": "lib.png", "contentType": "image/png", "sizeBytes": 1234, "width": 800, "height": 1000, "altText": "...", "createdAt": "..." }`.
Other tasks (CMS) that store a media URL on their rows (banners, collections, ...) make `MEDIA_IN_USE` work automatically, because the check compares URLs.

---

## For other tasks: `InventoryService` (bean, `com.maandhaga.service`)

Per PLAN section 6. Methods taking `Map<Long variantId, Integer qty>` need an active transaction (`MANDATORY`), lock rows in ascending
variant order, are all-or-nothing, never let stock go negative and append `inventory_movements` rows (actor = current user if any).
`reserve`, `release`, `commit`, `commitDirect` (COD), `restock`; each also has an overload with a `reference` (order number).
Errors: 422 `OUT_OF_STOCK` (not enough available), 422 `INVALID_RESERVATION` (release/commit more than reserved), 404 `VARIANT_NOT_FOUND`,
400 `INVALID_QUANTITY` (non-positive). `adjust(variantId, delta, reason)` is the admin correction; `initialize(variant, stock, threshold)` creates the row of a new variant.
The `COMMIT` ledger type is used for both `commit` and `commitDirect`. The locked inventory rows are re-read (`EntityManager.refresh`) after locking,
so having loaded `Inventory` entities earlier in the same transaction does not cause stale values; still prefer not to read stock yourself:
call the service and handle `OUT_OF_STOCK`. After a failed call the in-memory rows are restored, but the caller should roll back anyway.

## Dev data

`com.maandhaga.seed.ProductDevDataSeeder` (profile `dev`, `@Order(20)` so other dev seeders, e.g. collections, can run after it):
24 sample products over the 8 categories (idempotent per slug), 2-3 `/placeholders/product-N.svg` images each, sizes/colours/stock,
MRP vs sale price, fabric and care text, featured/new/festive flags, varied `sold_count`, some low-stock variants and one out-of-stock variant;
also sets `/placeholders/category-<slug>.svg` on categories without an image.
