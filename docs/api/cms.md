# CMS and site settings API (task `cms`)

Base path `/api/v1`. Every response uses the envelope `{ "success", "data", "error", "timestamp" }`
(`ApiResponse`); only `data` is shown below. Dates are ISO-8601 UTC. Money is a JSON number with 2 decimals (INR).

Access: the public endpoints need no token. `/api/v1/admin/settings/**` and `/api/v1/admin/cms/**` need a
`SUPER_ADMIN` access token (`Authorization: Bearer ...`); an `ADMIN` gets 403 `FORBIDDEN`, anonymous gets 401.

## Common errors

| Status | code | When |
|---|---|---|
| 400 | `VALIDATION_FAILED` | bean validation or per-key/business validation; `error.fieldErrors` is `[{ "field", "message" }]` |
| 401 | `UNAUTHORIZED` | missing/expired token on admin endpoints |
| 403 | `FORBIDDEN` | authenticated but not SUPER_ADMIN |
| 404 | `NOT_FOUND` | unknown id/slug (or unpublished page on the public endpoint) |
| 409 | `SLUG_TAKEN` | duplicate slug for pages/collections |
| 429 | `TOO_MANY_ATTEMPTS` | newsletter sign-up rate limit |

URL rules for every image/link field: image fields (`imageUrl`, `mobileImageUrl`, `avatarUrl`, `brand.logoUrl`...)
accept only `/media/...`, `/placeholders/...` or `https://...` values (use the URL returned by the media library).
Link fields (`ctaUrl`, menu `url`, `announcement.link`) accept a relative path starting with `/`, `https://...`,
`mailto:` or `tel:` (never `javascript:`). Blank optional values are stored as empty.

---

## Public

### GET `/site/config`
Public, cached about 60 seconds server-side, evicted on any CMS/settings write (the SUPER_ADMIN sees changes
immediately). Contains only public values; inventory, checkout limits and cancellation rules are never included.
Menus are keyed by menu type (`HEADER`, `FOOTER_SHOP`, `FOOTER_HELP`, `FOOTER_COMPANY`, `SOCIAL`), active items only,
ordered; every key is always present (possibly an empty list).

```json
{
  "brand": { "name": "MAANDHAGA", "tagline": "Elegance Woven in Tradition.", "logoUrl": "/placeholders/logo.svg", "faviconUrl": "/placeholders/favicon.svg" },
  "theme": { "colors": { "white": "#FFFFFF", "beige": "#F5F0E8", "nude": "#D8C3B0", "charcoal": "#252525", "muted": "#777777" } },
  "announcement": { "enabled": true, "text": "Free shipping on orders above ₹1,999", "link": "/shop" },
  "menus": {
    "HEADER": [ { "label": "Shop", "url": "/shop", "openInNewTab": false } ],
    "FOOTER_SHOP": [], "FOOTER_HELP": [], "FOOTER_COMPANY": [], "SOCIAL": []
  },
  "contact": { "email": "hello@example.com", "phone": "", "address": "" },
  "social": { "instagram": "", "facebook": "", "pinterest": "", "youtube": "", "whatsapp": "" },
  "seo": { "defaultTitle": "MAANDHAGA", "defaultDescription": "..." },
  "newsletter": { "title": "Join the MAANDHAGA circle", "subtitle": "Be the first to know ..." },
  "business": {
    "cod": { "enabled": true, "fee": 49.00, "maxOrderAmount": 10000.00 },
    "shipping": { "freeThreshold": 1999.00, "flatRate": 99.00 },
    "payments": { "onlineEnabled": false },
    "tax": { "pricesInclusive": true, "gstRatePercent": 5.00 },
    "returns": { "windowDays": 7 }
  }
}
```

### GET `/pages/{slug}`
Published pages only. 404 `NOT_FOUND` when the slug does not exist or the page is a draft. `bodyHtml` was sanitised
on write and is safe to render with `dangerouslySetInnerHTML`.

```json
{ "slug": "shipping-policy", "title": "Shipping Policy", "bodyHtml": "<p>...</p>", "seoTitle": "Shipping Policy", "seoDescription": "...", "updatedAt": "2026-11-19T10:00:00Z" }
```

### POST `/newsletter/subscribe`
Request `{ "email": "asha@example.com" }` (trimmed; 400 `VALIDATION_FAILED` when malformed). Idempotent: a repeated
address and a re-subscription after an unsubscribe give the identical answer, so existing addresses are not
revealed; the welcome mail is sent only when the address becomes subscribed. Limited to 10 sign-ups per client IP
per 10 minutes (429 `TOO_MANY_ATTEMPTS`).

Response `data`: `{ "subscribed": true, "message": "Thank you for subscribing." }`

---

## SUPER_ADMIN: settings

### GET `/admin/settings`
All settings grouped (groups: shipping, cod, payments, returns, cancellation, tax, checkout, inventory, brand, theme,
announcement, contact, social, seo, newsletter). `type` is one of `NUMBER, INTEGER, BOOLEAN, TEXT, EMAIL,
MEDIA_URL, LINK_URL, SOCIAL_URL, ENUM, JSON`; `value` is typed; `publicValue` tells whether `GET site/config` exposes it.

```json
{ "groups": [ { "group": "cod", "label": "Cash on delivery", "settings": [
  { "key": "cod.fee", "label": "Cash on delivery fee (INR)", "type": "NUMBER", "value": 49, "defaultValue": 49,
    "min": 0, "max": 100000, "maxLength": null, "options": null, "publicValue": true } ] } ] }
```

### PUT `/admin/settings`
Batch update, all-or-nothing. Request: `{ "values": { "cod.enabled": false, "cod.fee": 59, "brand.tagline": "..." } }`
(numbers, booleans, strings; `theme.colors` takes an object of the five hex tokens). Unknown keys, wrong types, values
out of range, bad hex/URL/e-mail, non-allowed enum values and over-long text give 400 `VALIDATION_FAILED` with one
field error per bad key (`field` = the setting key), and nothing is saved. Response `data` is the same shape as GET.
Evicts the site-config cache.

### GET `/admin/cms/theme`  /  PUT `/admin/cms/theme`
PUT request (each token `#RRGGBB`, 400 otherwise):
```json
{ "white": "#FFFFFF", "beige": "#F5F0E8", "nude": "#D8C3B0", "charcoal": "#252525", "muted": "#777777" }
```
Response `data` (both verbs): the colours plus WCAG 2.x contrast ratios so the editor can warn.
`passesAA` is true when charcoal text on white AND beige reaches `minimumRecommended` (4.5).
```json
{ "colors": { "white": "#FFFFFF", "beige": "#F5F0E8", "nude": "#D8C3B0", "charcoal": "#252525", "muted": "#777777" },
  "contrast": { "charcoalOnWhite": 15.45, "charcoalOnBeige": 13.7, "mutedOnWhite": 4.48, "mutedOnBeige": 3.98,
                "minimumRecommended": 4.5, "passesAA": true } }
```

---

## SUPER_ADMIN: content editors (`/admin/cms/...`)

All list endpoints return plain arrays (these collections are small), include inactive/draft rows, and are ordered
by `sortOrder`. `reorder` endpoints are `PUT .../reorder`; they take the complete ordered list of ids and return the
reordered list; a missing, extra or duplicate id gives 400 `VALIDATION_FAILED` (`field` = `ids`). Deleting an
unknown id gives 404. Create returns 201.

### Banners `/admin/cms/banners`
`GET ?placement=HERO|FESTIVE|PROMO`, `GET /{id}`, `POST`, `PUT /{id}`, `DELETE /{id}`, `PUT /reorder`.
Request (create and update; `placement` and `imageUrl` required; null `active`, `textPosition`, `sortOrder` keep the
current value, defaults on create: active, `LEFT`, end of placement; `textPosition` is `LEFT|CENTER|RIGHT`;
`endsAt` must be after `startsAt`):
```json
{ "placement": "HERO", "title": "Elegance Woven in Tradition.", "subtitle": "Discover timeless Indian ethnic wear, thoughtfully curated for every occasion.",
  "cta1Label": "Shop Now", "cta1Url": "/shop", "cta2Label": "Explore Collection", "cta2Url": "/shop?category=festive-collection",
  "imageUrl": "/placeholders/hero-1.svg", "mobileImageUrl": "/placeholders/hero-mobile.svg", "textPosition": "LEFT",
  "sortOrder": 0, "active": true, "startsAt": "2026-11-01T00:00:00Z", "endsAt": null }
```
Response `data` adds `id`, `live` (active and inside its schedule right now), `createdAt`, `updatedAt`.
Reorder request: `{ "placement": "HERO", "ids": [3, 1, 2] }`.

### Homepage sections `/admin/cms/sections`
`GET`, `GET /{id}`, `PUT /{id}`, `PUT /reorder` (body `{ "ids": [...] }`, every section exactly once). Sections are
fixed (`categories, new_arrivals, best_sellers, collections, festive, testimonials, newsletter`): there is no create or
delete endpoint, and `sectionKey` cannot be changed. Update request (null `visible`, `sortOrder`, `config` keep the
current value; `config` must be a JSON object, `config.limit` a whole number 1..24):
```json
{ "title": "New Arrivals", "subtitle": "Fresh from our latest collection", "visible": true, "sortOrder": 20, "config": { "limit": 8 } }
```
Response: `{ "id", "sectionKey", "title", "subtitle", "sortOrder", "visible", "config": { "limit": 8 }, "updatedAt" }`.

### Collections `/admin/cms/collections`
`GET`, `GET /{id}`, `POST`, `PUT /{id}`, `DELETE /{id}` (also removes memberships), `PUT /reorder`,
`GET /{id}/products`, `PUT /{id}/products`.
Request: `{ "name": "Festive Edit", "slug": "festive-edit", "description": "...", "imageUrl": "/placeholders/collection-1.svg", "sortOrder": 0, "active": true }`
(blank slug is generated from the name on create and kept on update; 409 `SLUG_TAKEN` on a duplicate).
Response: `{ "id", "name", "slug", "description", "imageUrl", "sortOrder", "active", "productCount", "createdAt", "updatedAt" }`.
Membership: `PUT /{id}/products` body `{ "productIds": [12, 7, 9] }` replaces the membership with exactly these
products in this order (empty list clears; duplicates rejected; 404 for an unknown product). Response is an array of
`{ "productId", "name", "slug", "status", "sortOrder" }`.

### Testimonials `/admin/cms/testimonials`
`GET`, `GET /{id}`, `POST`, `PUT /{id}`, `DELETE /{id}`, `PUT /reorder`.
Request: `{ "customerName": "Meera K.", "location": "Pune", "quote": "...", "rating": 5, "avatarUrl": "/placeholders/avatar-1.svg", "sortOrder": 0, "active": true }`
(`customerName`, `quote`, `rating` 1..5 required).
Response: same fields plus `id`, `createdAt`, `updatedAt`.

### Pages `/admin/cms/pages`
`GET`, `GET /{id}`, `POST`, `PUT /{id}`, `DELETE /{id}`.
Request: `{ "slug": "about", "title": "About us", "bodyHtml": "<h2>Our story</h2><p>...</p>", "seoTitle": "About", "seoDescription": "...", "published": true }`
(`slug` lower-case letters, digits and single hyphens; null `published` keeps the current value, true on create;
409 `SLUG_TAKEN`). `bodyHtml` is sanitised with an allow-list on every write: script/style/iframe/object/form tags,
event-handler attributes and `javascript:` URLs are removed; basic formatting, headings, lists, tables, links
(`rel="nofollow"` added) and images are kept. The response returns the sanitised HTML:
`{ "id", "slug", "title", "bodyHtml", "seoTitle", "seoDescription", "published", "createdAt", "updatedAt" }`.

### Menus `/admin/cms/menus`
`GET ?menu=HEADER|FOOTER_SHOP|FOOTER_HELP|FOOTER_COMPANY|SOCIAL`, `GET /{id}`, `POST`, `PUT /{id}`, `DELETE /{id}`,
`PUT /reorder` (body `{ "menu": "HEADER", "ids": [4, 2, 3] }`, exactly the items of that menu).
Request: `{ "menu": "HEADER", "label": "Shop", "url": "/shop", "sortOrder": 0, "active": true, "openInNewTab": false }`
(`menu`, `label`, `url` required; appended to the end of the menu when `sortOrder` is null).
Response: `{ "id", "menu", "label", "url", "sortOrder", "active", "openInNewTab", "updatedAt" }`.

---

## Dev sample data
`CmsDevDataSeeder` (profile `dev`, idempotent) adds 2 hero banners and a festive banner (placeholder images, PLAN
headline/subheading, CTAs "Shop Now" and "Explore Collection"), 6 testimonials and 3 collections; collections receive
products when products exist and are topped up on a later run when they were missing. Re-running never duplicates rows.
