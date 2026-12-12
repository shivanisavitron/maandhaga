# Running the frontends without a backend

Both React apps can run in a "mock API mode" with no backend, database or Docker. One section per app.

## Storefront

### Running the UI without a backend

The storefront can run with NO backend, NO database and NO Docker. In "mock API mode" an in-browser mock server
(msw, a service worker) answers every `/api/v1` call with the same envelope, field names and error codes as the
real API (`docs/api/*.md`). It is stateful: cart, wishlist, sign-in session, addresses, orders, returns and reviews
change when you use the UI, and are kept in the browser's localStorage (key `maandhaga.mock.db.v1`) so they survive
a reload.

```powershell
cd storefront
npm install          # once
npm run dev:mock     # -> http://localhost:5175
```

`dev:mock` is `vite --mode mock`; `predev:mock` first runs `scripts/sync-placeholders.mjs`, which copies the
placeholder SVGs from `backend/src/main/resources/static/placeholders/` into `public/placeholders/` (the backend
normally serves them; there is no proxy in mock mode) and refreshes `public/mockServiceWorker.js` from the installed
msw package. Both are generated files (the placeholders folder is git-ignored).

What you get:

| Thing | Detail |
|---|---|
| Demo customer | `demo@maandhaga.test` / `Demo@12345`, shown on the login page (with a "fill in" link) only in mock mode. Any new account you register works too. |
| Seeded history | 2 saved addresses, a 3-item wishlist and 5 orders: delivered (can be returned and reviewed), shipped (tracking), freshly placed (cancellable), cancelled, and a refunded return. |
| Catalogue | 8 categories, 24 products with sizes, colours and stock, banners, collections, testimonials, menus, site config and CMS pages (`/pages/about`, `shipping-policy`, `return-policy`, `privacy-policy`, `terms`, `contact`). |
| Checkout | Cash on delivery only (as in the real app): server-side style totals, free shipping from Rs 1,999 else Rs 99, COD fee Rs 49, COD limit Rs 10,000, stock is reduced when you order and restored when you cancel, `Idempotency-Key` replays return the first order. |
| Coupons | `SAVE10` (10% up to Rs 500, min Rs 999), `WELCOME15`, `FLAT200`, `FESTIVE20`, plus `EXPIRED10` to see the expired-coupon error. |
| Errors | Wrong password gives `INVALID_CREDENTIALS`, weak passwords and bad addresses give `VALIDATION_FAILED` with field errors, over-quantity gives `INSUFFICIENT_STOCK`, other customers' orders give 404, and so on. |
| Password reset | There is no e-mail: the "forgot password" request shows the reset link in a small notice at the bottom of the page. |
| Demo bar | A thin "Demo mode: mock data" bar at the bottom with the login, the coupon codes and **Reset demo data** (wipes all changes and starts again from the seed). |

Mock mode exists only for `--mode mock`. `main.tsx` and the login page load the mock code through a dynamic import
behind `import.meta.env.MODE === 'mock'`, so a normal `npm run build` contains no msw code (check:
`grep -r setupWorker dist` finds nothing) and `vite.config.ts` removes `mockServiceWorker.js` and `placeholders/`
from the normal build output. A `VITE_API_BASE_URL` from `.env.local` is ignored in mock mode.

Where the code is: `storefront/src/mocks/` (`browser.ts` starts the worker, `handlers.ts` lists every endpoint,
`db.ts` is the stateful store, `catalogData.ts` / `seed.ts` the content, `pricing.ts` the single pricing function,
`orderService.ts` / `cartService.ts` the order and cart rules). Tests: `mockApi.test.ts` (API level) and
`mockUi.test.tsx` (the real app against the mock: sign in, add to bag, COD checkout, every screen renders). When the
backend API changes, update the handlers and the fixtures there; the tests will tell you what drifted.

Not simulated: image uploads, online payments (disabled in the real app too), real e-mail, and anything under
`/api/v1/admin`, which the storefront never calls.

## Admin

### Running the UI without a backend

The admin console can run with NO backend, NO database and NO Docker. In "mock API mode" an in-browser mock server
(msw, a service worker) answers every `/api/v1` call the console makes with the same envelope, field names and error
codes as the real API (`docs/api/*.md`). It is stateful: products, stock, orders, returns, refunds, coupons, reviews,
settings, theme, banners and so on change when you use the UI, and are kept in the browser's localStorage (key
`maandhaga.admin.mock.db.v1`) so they survive a reload. Dates are relative to the day you open the demo (orders from
"today" stay recent), so the dashboard charts are never empty.

```powershell
cd admin
npm install          # once
npm run dev:mock     # -> http://localhost:5174
```

`dev:mock` is `vite --mode mock`; `predev:mock` first runs `scripts/sync-placeholders.mjs`, which copies the placeholder
SVGs from `backend/src/main/resources/static/placeholders/` into `public/placeholders/` (the backend normally serves them;
there is no proxy in mock mode) and refreshes `public/mockServiceWorker.js` from the installed msw package. Both are
generated files (the placeholders folder is git-ignored).

What you get:

| Thing | Detail |
|---|---|
| Two demo logins | `superadmin@maandhaga.demo` (SUPER_ADMIN) and `admin@maandhaga.demo` (ADMIN), both with password `Demo@12345`. They are shown on the login page, with "fill in" links, only in mock mode. A third staff account (`ops@maandhaga.demo`) and a blocked one (`karan@maandhaga.demo`) fill the Admin users screen. |
| The role difference | SUPER_ADMIN sees every screen. ADMIN gets no Banners, Sections, Collections, Testimonials, Pages, Menus, Theme, Settings or Admin users: they are hidden from the sidebar, their URLs show the 403 page, and the mock API answers `403 FORBIDDEN` on `/admin/cms`, `/admin/settings` and `/admin/users`, `401 UNAUTHORIZED` without a token (the security matrix of `docs/PLAN.md` section 3). |
| Storefront login | The customer `demo@maandhaga.test` of the storefront demo also exists here; signing in with it shows the "customer account" refusal. `simran.kaur@example.com` is a blocked customer (`ACCOUNT_BLOCKED`). All customers use `Demo@12345`. |
| Catalogue | The same 8 categories (plus two sub-categories) and 24 products as the storefront demo (same ids, slugs and SKUs), 233 variants with realistic stock: some low-stock lines, sold-out variants, one sold-out product and one draft product. |
| Orders | About 58 cash-on-delivery orders over a year (several in the last week) in every status. Totals follow the real pricing rule: free shipping from Rs 1,999 else Rs 99, COD fee Rs 49, coupons applied server-side style. The status machine, shipment, COD collection on delivery, cancellation (stock and coupon use come back) and the history rows follow `docs/PLAN.md` section 7. |
| Returns and refunds | Return requests in every stage (requested, approved, picked up, received, closed, rejected, one exchange) and refunds requested / processing / refunded. The workflow buttons come from `allowedActions` / `allowedStatuses` exactly as in the real API. Refunding a received return moves the order to Refunded. |
| Dashboard | Computed from the orders on the Indian calendar with the revenue definition of `docs/api/adminops.md`: summary, 7-day / 30-day / 12-month series, top products, recent orders, low-stock list. Cancel or deliver an order and the numbers move. |
| Content | Banners (live, inactive and scheduled), the 7 homepage sections, 3 collections with products, testimonials, 6 policy pages plus a draft, all 5 menus, the full settings catalogue (including the read-only online-payments switch) and the theme with live contrast ratios. Settings and theme changes show up in `GET /site/config`. |
| Customers, coupons, reviews, newsletter | 14 customers with addresses and lifetime value, 8 coupons (`SAVE10`, `WELCOME15`, `FLAT200`, `FESTIVE20` active, plus expired, scheduled, exhausted and disabled ones), reviews waiting for moderation (approving one changes the product rating), and 30 newsletter subscribers with a working CSV export. |
| Uploads | Images you upload (media library, product images) are accepted under the real rules (JPEG, PNG, WebP, GIF, up to 5 MB) and served from memory by the mock: they show until you reload the page, after which the library row stays but a placeholder picture is shown. |
| Errors | Validation errors come back as `VALIDATION_FAILED` with field errors; duplicates, in-use deletes and illegal transitions use the documented codes (`SLUG_TAKEN`, `CATEGORY_IN_USE`, `MEDIA_IN_USE`, `INVALID_STATUS_TRANSITION`, `REFUND_EXCEEDS_PAYMENT`, `LAST_SUPER_ADMIN`, ...). |
| Demo bar | A thin "Demo mode: mock data" bar at the top of the page with both logins and **Reset demo data** (wipes all changes and signs you out, then starts again from the seed). |

Mock mode exists only for `--mode mock`. `main.tsx` and the login page load the mock code through a dynamic import behind
`import.meta.env.MODE === 'mock'`, so a normal `npm run build` contains no msw code (check: `grep -r setupWorker dist`
finds nothing) and `vite.config.ts` removes `mockServiceWorker.js` and `placeholders/` from the normal build output. A
`VITE_API_BASE_URL` from `.env.local` is ignored in mock mode.

Where the code is: `admin/src/mocks/` (`browser.ts` starts the worker, `handlers/` has one file per area, `db.ts` is the
stateful store, `seed.ts` / `catalogData.ts` the content, `domain.ts` the order / return / refund / stock rules shared by
the handlers and the seed, `views.ts` the DTO shapes and derived fields). Tests: `mock.test.ts` (API level, through the
app's own `*Api` modules) and `screens.test.tsx` (the real app against the mock: every screen renders, the role split).
When the backend API changes, update the handlers there; the tests will tell you what drifted.

Not simulated: online payments (disabled in the real app too), real e-mail, and persistence of uploaded image bytes
across a reload.
