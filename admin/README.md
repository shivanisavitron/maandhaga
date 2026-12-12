# MAANDHAGA admin console

React 19 + TypeScript + Vite + Tailwind v4 (tokens in `src/index.css`), Redux Toolkit, Axios, react-hook-form + zod,
Vitest + Testing Library + msw. Dev server: port 5174; `/api`, `/media` and `/placeholders` are proxied to the backend
on `http://localhost:8080` (see `vite.config.ts`).

Run through the serialized runner from the repository root:

```
.\scripts\fe.ps1 admin run build
.\scripts\fe.ps1 admin run lint
.\scripts\fe.ps1 admin test
```

## Running the UI without a backend

```
cd admin
npm run dev:mock     # http://localhost:5174, no backend, no database, no Docker
```

`vite --mode mock` starts an in-browser mock API (msw) with realistic, stateful demo data: every screen works. Sign in as
`superadmin@maandhaga.demo` (SUPER_ADMIN) or `admin@maandhaga.demo` (ADMIN) with password `Demo@12345` to see the role
difference (the logins are shown on the login page, in mock mode only). Production builds contain none of it. Details,
seeded data and limits: `docs/FRONTEND-DEMO.md`, section Admin. Code: `src/mocks/`.

## Structure

- `src/api/client.ts`: axios client, bearer token from memory, single-flight silent refresh through the HttpOnly cookie.
- `src/app/`: store (feature slices are auto-mounted from `features/*/slice.ts`), router (`createRoutes`, composed from
  `features/*/routes.tsx`), role guards, nav (collected from `features/*/nav.ts`).
- `src/components/common/`: `AdminDataTable`, form fields, `ConfirmDialog`, `Overlay`, toasts, `StatusBadge`,
  `ImagePicker` / `ImageField` (media library dialog).
- `src/features/<name>/`: one folder per area. Every planned area has `routes.tsx` + `nav.ts`; areas that are not built
  yet render an honest "being built" page that the owning task replaces. `routes.tsx` exports `routes: RouteObject[]`
  (relative paths, `handle: { crumb, minRole }`), `nav.ts` exports `navItems: NavItem[]`.
- Built: auth (login, session), products (list, form, variants, images), categories, sizes-colors, inventory, media.

SUPER_ADMIN-only areas declare `minRole: 'SUPER_ADMIN'` on both the nav item and the route handle; the sidebar hides them
from ADMIN and `RequireRole` shows a 403 page if the URL is opened directly.
