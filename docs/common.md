# Shared backend infrastructure (`common`)

Reference for other tasks. Everything here lives under `backend/src/main/java/com/maandhaga/`.

## Security helpers

- `security.UserPrincipal` - record `(Long id, String email, Set<String> roles)`; roles are plain names (`CUSTOMER`, `ADMIN`, `SUPER_ADMIN`, no `ROLE_` prefix). The JWT filter must put one of these as the `Authentication` principal.
- `security.CurrentUser` (static): `id()` (null when anonymous), `requireId()` (throws `UnauthorizedException` 401), `isAuthenticated()`, `isAdmin()` (ADMIN or SUPER_ADMIN), `isSuperAdmin()`, `hasRole(..)`, `roles()`, `email()`, `principal()`. For non-`UserPrincipal` principals (e.g. `@WithMockUser`) it falls back to a numeric `getName()` and the granted authorities.

## Response envelope

- `dto.response.ApiResponse<T>`: `ApiResponse.ok(data)`, `ApiResponse.ok()`, `ApiResponse.error(code, message[, fieldErrors])`. JSON always contains `success`, `data`, `error`, `timestamp` (null values are written). Nested records `ApiResponse.ApiError(code, message, fieldErrors)` and `ApiResponse.FieldError(field, message)`.
- `dto.response.PageResponse<T>`: `PageResponse.of(Page<T>)`, `PageResponse.of(Page<S>, mapper)`, `PageResponse.of(items, page, size, totalItems)`, `PageResponse.empty(page, size)`.

## Exceptions (`exception`)

Throw these from services; `GlobalExceptionHandler` turns them into the envelope.

| Class | HTTP | Default code |
|---|---|---|
| `NotFoundException(msg)` / `(code, msg)` | 404 | `NOT_FOUND` |
| `BadRequestException` | 400 | `BAD_REQUEST` |
| `ConflictException` | 409 | `CONFLICT` |
| `ForbiddenException` | 403 | `FORBIDDEN` |
| `UnauthorizedException` | 401 | `UNAUTHORIZED` |
| `BusinessRuleException(code, msg)` | 422 | (code required, e.g. `OUT_OF_STOCK`) |

Handler also maps: bean validation (`@Valid` body, method validation, `ConstraintViolationException`) to 400 `VALIDATION_FAILED` with `fieldErrors` sorted by field; unreadable body 400 `MALFORMED_REQUEST`; type mismatch 400 `INVALID_PARAMETER`; missing parameter 400 `BAD_REQUEST`; unknown path 404 `NOT_FOUND`; wrong method 405 `METHOD_NOT_ALLOWED` (+ `Allow` header); 415; upload too large 413 `PAYLOAD_TOO_LARGE`; `AccessDeniedException` 403 `FORBIDDEN` (401 `UNAUTHORIZED` when nobody is signed in); `AuthenticationException` 401; `ConcurrencyFailureException` (optimistic lock, deadlock) 409 `CONCURRENT_UPDATE`; `DataIntegrityViolationException` 409 `DATA_INTEGRITY` (no SQL in the message); anything else 500 `INTERNAL_ERROR` with a generic message (real exception logged). Note: security filter-chain failures (anonymous -> 401 / forbidden -> 403 raised inside the filter chain) are produced by `SecurityConfig`, not by this advice.

## Utilities (`util`)

- `MoneyUtil`: scale 2 `HALF_UP`. `of(..)`, `add(..)`, `subtract`, `multiply(amount, int|BigDecimal)`, `percentOf(amount, percent)`, `taxIncluded(inclusiveAmount, ratePercent)`, `discountPercent(mrp, sale)`, `min`, `max`, `nonNegative`, `gte`, `gt`, `isPositive`, constant `ZERO`. Nulls count as zero.
- `SlugUtil`: `slugify(text)` ("Accessories & Jewellery" -> `accessories-jewellery`, blank -> `item`), `uniqueSlug(text, existsPredicate)` (appends `-2`, `-3`...; the DB unique constraint stays the final guard).
- `SkuGenerator`: `productBase(categoryOrName)` -> `MD-KUR-7K3QX9`; `variantSku(skuBase, sizeLabel, colorName)` -> `MD-KUR-7K3QX9-M-MAROON` (deterministic).

## Validation (`validation`)

`@IndianPhone` (10 digits starting 6-9, optional +91/91/0 prefix; `IndianPhoneValidator.normalize(..)` returns the bare 10 digits), `@IndianPincode` (6 digits, first 1-9), `@StrongPassword` (>= 8 chars, upper, lower, digit, at most 72 UTF-8 bytes = BCrypt limit). All treat null (and blank for phone/pincode) as valid: add `@NotBlank` when the field is required.

## Mail (`service.MailService`)

`sendWelcome(email, name)`, `sendPasswordReset(email, name, resetUrl)`, `sendOrderConfirmation(OrderMailData)`, `sendOrderStatusUpdate(email, name, orderNumber, statusLabel, note, trackingUrl)`, `sendReturnUpdate(email, name, orderNumber, statusLabel, note)`, `sendNewsletterWelcome(email)`.

- `@Async` on the bounded `mailExecutor` pool (`config.AsyncConfig`, also `@EnableAsync` for the app; a default `applicationTaskExecutor` bean is defined there too). Never throws into the caller: all failures are caught and logged (recipient masked).
- `OrderMailData` (package `service`) is a plain record (order number, customer name/email, items, subtotal, discount, shipping, codFee, total, payment method label, address) so callers map their entities to it.
- Config: `maandhaga.mail.enabled` (env `MAIL_ENABLED`, default true; false in the test profile), `maandhaga.mail.from` (`MAIL_FROM`), `maandhaga.app.base-url` (`APP_BASE_URL`). With enabled=false nothing is sent and nothing touches `JavaMailSender`.
- Templates: `src/main/resources/templates/mail/*.html` with `{{value}}` (HTML-escaped) and `{{{raw}}}` (trusted fragments built in code). Substitution is single pass, so values are never re-scanned. Links assume the storefront routes `/shop` and `/account/orders/<orderNumber>`; adjust the templates/`MailServiceImpl` if the storefront uses other paths. The password reset URL is built by the caller (auth task).

## Image storage (`storage`)

- `ImageStorage`: `StoredImage store(byte[] bytes, String declaredContentType, String originalFilename, String folder)`, `StoredImage store(MultipartFile, String folder)`, `boolean delete(String publicId)`.
- `StoredImage(publicId, url, width, height, contentType, size)`. Store `url` as the media URL; keep `publicId` to delete later. Local: `url = /media/<folder>/<32 hex>.<ext>`, `publicId = <folder>/<32 hex>.<ext>`. Cloudinary: absolute https URL, Cloudinary public id.
- Rules (both implementations, `ImageValidator`): only JPEG/PNG/WebP/GIF; the type is detected from the bytes and a declared content type or file extension that disagrees is rejected; SVG and anything else rejected; max 5 MB; image must be readable (dimensions are read; max 12000 px per side). Errors are `BadRequestException` with codes `IMAGE_EMPTY`, `IMAGE_TOO_LARGE`, `IMAGE_INVALID_TYPE`, `IMAGE_TYPE_MISMATCH`, `IMAGE_CORRUPT`, `IMAGE_DIMENSIONS_TOO_LARGE`, `INVALID_FOLDER`. Folder: lower-case letters/digits/`-`/`_`, up to 3 levels. Client file names are never used for paths.
- Selection: `maandhaga.storage.type` (env `IMAGE_STORAGE`, `local` default | `cloudinary`); `UPLOAD_DIR` (default `./uploads`); `CLOUDINARY_CLOUD_NAME/API_KEY/API_SECRET` (startup fails fast if cloudinary is selected without them).
- `config.WebConfig` serves `/media/**` from the upload directory (30 day immutable cache). `/placeholders/**` is served from `static/placeholders/` by Boot. Multipart limits: 5 MB per file, 30 MB per request (`spring.servlet.multipart`). `/media/**` and `/placeholders/**` must be public in `SecurityConfig` (auth task, per PLAN section 3).
- Add `uploads/` to the git ignore list of the repository when git is initialised.

## Placeholder images (`static/placeholders`)

`logo.svg`, `favicon.svg`, `hero-1.svg`, `hero-2.svg`, `hero-mobile.svg`, `festive.svg`, `promo.svg`, `category-<slug>.svg` for kurtis, ethnic-suits, dresses, co-ord-sets, sarees, festive-collection, everyday-ethnic-wear, accessories-jewellery, `product-1.svg`..`product-12.svg` (kurti, anarkali kurti, straight kurti, ethnic suit, palazzo suit, dress, maxi dress, co-ord set, saree, festive kurta set, festive anarkali, jewellery), `collection-1..3.svg`, `avatar-1..6.svg`. Reference them as `/placeholders/<file>`.

## Tests

`GlobalExceptionHandlerTest` (MockMvc standalone with a test-only controller kept out of component scanning by a never-active profile), `MoneyUtilTest`, `SlugAndSkuTest`, `ValidatorsTest`, `CurrentUserTest`, `LocalImageStorageTest` (temp dir, traversal and fake-extension rejection), `CloudinaryImageStorageTest` (mocks only, no live Cloudinary call), `MailServiceImplTest` (mocked `JavaMailSender`, failure swallowing).
