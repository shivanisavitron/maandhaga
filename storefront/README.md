# MAANDHAGA storefront

Customer-facing React 19 + TypeScript + Vite + Tailwind v4 app (port 5175). Same-origin API calls: the Vite dev proxy
forwards `/api`, `/media` and `/placeholders` to the backend (`http://localhost:8080`). Set `VITE_API_BASE_URL` only when
the API lives on another origin.

Commands (from the repository root, serialized): `.\scripts\fe.ps1 storefront run build | run lint | test`.

## Layout of `src/`

| Path | Purpose |
|---|---|
| `api/client.ts` | axios instance: envelope unwrapping, in-memory bearer token, ONE silent refresh retry on 401 (`POST /auth/refresh`, cookie, single-flight), typed `ApiError { status, code, message, fieldErrors }`. Anonymous visitors never trigger a refresh. |
| `api/*.ts` | one module per backend area (`auth`, `catalog`, `site`, `cart`, `wishlist`), typed against `docs/api/*.md` |
| `app/store.ts` | one reducer per feature (`features/<name>/slice.ts`, default export). `cms-pages` is mounted as `cmsPages`. |
| `app/router.tsx`, `app/featureRoutes.ts` | the router composes `routes: RouteObject[]` exported by every `features/*/routes.tsx` (glob) inside `RootLayout`, plus the 404 |
| `app/SiteConfig.tsx`, `app/siteConfigContext.ts` | loads `GET /site/config` once, applies `theme.colors` to `:root` CSS variables, default title/meta/favicon via react-helmet-async; `useSiteConfig()` always returns a populated config (fallbacks while loading or after a failure) |
| `components/layout` | `RootLayout`, `AnnouncementBar`, `Navbar`, `MobileMenu`, `SearchBar`, `Footer`, `NotFoundPage`, `RouteError`, cart drawer context |
| `components/common` | `ProductCard`, `ProductGrid`, `CategoryCard`, `PriceDisplay`, `SizeSelector`, `QuantitySelector`, `WishlistButton`, `Pagination`, `Drawer`, `NewsletterForm`, `TextField`, `Seo`, feedback (`Skeleton`, `ErrorBanner`, `EmptyState`) |
| `features/<name>/` | `routes.tsx` + `slice.ts` for each of: home, shop, product, cms-pages, auth, account, cart, wishlist, checkout, orders, returns, reviews |
| `hooks/useAsync.ts` | tiny data-loading hook (abort on change, retry via `reload`) used by the pages |

**Adding a feature page never touches `app/router.tsx` or `app/store.ts`**: put the page in your feature folder, list it
in your `features/<name>/routes.tsx` (absolute paths, lazy components) and keep your state in `features/<name>/slice.ts`.

## Routes owned by `storefront-core`

`/` home, `/shop`, `/product/:slug`, `/pages/:slug`, `/login`, `/register`, `/forgot-password`, `/reset-password?token=`,
and `*` (404). The Navbar and mobile menu also link to `/account`, `/account/orders`, `/wishlist`, `/cart` and `/checkout`:
those pages belong to the commerce and account tasks and answer 404 until they add their routes.

URL contract of `/shop` (shareable, all optional): `q`, `category` (slug), `minPrice`, `maxPrice`, `size` (comma list of
labels), `color` (comma list of names), `inStock=true`, `sort=newest|price_asc|price_desc|popular`, `page` (**1-based** in
the URL; the API page is 0-based). The API page size is `limit` (12); `size` is the size-label filter. `sort` is only sent
when the visitor picked one, so searches keep the server's relevance ranking.

## Contracts for the commerce and account tasks

### Session and auth (`features/auth`)

- `useAppSelector((s) => s.auth)` -> `{ status: 'unknown' | 'authenticated' | 'anonymous', accessToken, user, sessionExpired }`.
  The access token lives in Redux only. `main.tsx` restores the session once per page load with `bootstrapSession()`
  (silent `POST /auth/refresh`, deliberately outside React so StrictMode cannot refresh twice). While `status === 'unknown'`
  guards render a loader, never a redirect.
- Helpers: `selectIsAuthenticated`, `selectUser`, `selectRoles`, thunks `login`, `register`, `logout`.
- **`RequireAuth`** (`features/auth/RequireAuth.tsx`) is a layout route guard:
  `{ element: <RequireAuth />, children: [{ path: '/account', lazy: ... }] }`. Guests go to `/login?next=<url>` and
  return there after signing in (`next` must be a same-site path; anything else is ignored).
- A 401 for a signed-in user triggers one refresh + retry; if the refresh is rejected `authActions.sessionExpired()` runs
  (status `anonymous`, `sessionExpired: true`) and `RequireAuth` redirects to the login page.

### Cart drawer (`components/layout/cartDrawer.ts`, `features/cart/CartDrawer.tsx`)

- Core owns the open/close state and the Navbar bag button: `const { isOpen, open, close, toggle } = useCartDrawer()`.
- The drawer content is `features/cart/CartDrawer.tsx`: **default export, no props**, rendered by `RootLayout`. Core ships a
  read-only version (lines + subtotal + links to `/cart` and `/checkout`); the commerce task replaces the file body
  (quantity steppers, coupon, totals) and keeps `<Drawer open={isOpen} onClose={close} title="Your bag">`.
- Badge counts: `selectCartItemCount` (`features/cart/slice.ts`, server cart for signed-in users, guest lines otherwise) and
  `selectWishlistCount` (`features/wishlist/slice.ts`) are what the Navbar reads. Keep these exports stable.

### Cart (`features/cart`)

- State: `cart` (the last server cart, `docs/api/cart.md`), `guest` (guest lines), `status`, `error`; actions
  `cartReceived(cart)` (call it with the answer of EVERY cart endpoint), `cartLoading`, `cartFailed`, `cartCleared`,
  `guestReplaced(lines)`.
- **`useAddToCart()`** -> `{ addToCart({ variantId, quantity, maxQuantity?, snapshot? }), isAdding, error, reset }`;
  `addToCart` resolves `{ ok: true } | { ok: false, message, code? }` and opens the drawer on success. Signed in:
  `POST /cart/items`; guest: localStorage.
- **Guest cart storage**: key `maandhaga.guestCart.v1` (`GUEST_CART_KEY`), JSON array of
  `{ variantId, quantity, productName?, slug?, imageUrl?, size?, color?, unitPrice?, mrp? }`. Every line is a superset of the
  `POST /cart/merge` item `{ variantId, quantity }` (`toMergeItems(lines)`); the extra fields are display-only (the server
  re-prices). Helpers in `features/cart/guestCart.ts`.
- **Merge hook point**: `useCartBootstrap()` (called by `RootLayout`). When a session starts (login, register or the refresh
  on page load) it sends the guest lines to `POST /cart/merge` (idempotent), stores the returned cart, then clears the guest
  cart; with no guest lines it loads `GET /cart`. On sign-out it drops the server cart. The commerce task may extend it
  (e.g. show the `skipped` / `merged[].reason` notices) without touching the auth pages.

### Wishlist (`features/wishlist`)

- **`useWishlistToggle(productId)`** -> `{ active, pending, error, toggle }`; signed in: `POST /wishlist/items` /
  `DELETE /wishlist/items/{productId}` (both answer the whole list, stored with `wishlistReceived`); guests are sent to
  `/login?next=<current url>` (the PLAN has no guest wishlist). `useWishlistBootstrap()` loads the list on sign-in.
- `<WishlistButton productId productName variant="icon" | "full" />` wraps the hook.

## Look and feel

Tokens live in `src/index.css` (`@theme`): white, beige, nude, charcoal, muted, plus `danger` / `success` for feedback only.
The super admin's `theme.colors` override them at runtime (`--color-brand-white`, `--color-beige`, ...). Shared classes:
`btn btn-primary|btn-outline|btn-light`, `field-input`, `field-label`, `field-error`, `container-page`, `skeleton`, `cms-body`.
No gradients; subtle transitions that respect `prefers-reduced-motion`.

## SEO

Every page sets title/description/canonical through `<Seo />`; the product page adds schema.org `Product` JSON-LD;
auth and search-result pages are `noindex`. `public/robots.txt` disallows the account, cart, checkout and auth routes.

## Running the UI without a backend

`npm run dev:mock` starts the app in mock API mode: msw answers every `/api/v1` call in the browser, no backend, database or Docker needed.
Sign in as `demo@maandhaga.test` / `Demo@12345` (shown on the login page) and place a COD order. Details, coupon codes and the list of
what is simulated: `docs/FRONTEND-DEMO.md`, section "Storefront". The mock code lives in `src/mocks/` and is never part of a normal build.
