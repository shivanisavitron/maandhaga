// Prepares the "mock API mode" (`npm run dev:mock`, see README "Running the UI without a backend").
//   1. copies the placeholder SVGs the backend normally serves at /placeholders/** into public/placeholders/
//      (in mock mode there is no proxy to the backend, so Vite serves them as static files);
//   2. refreshes public/mockServiceWorker.js from the installed msw package (same effect as `msw init public`).
// Both targets are generated, never edited by hand. Production builds delete them from dist (vite.config.ts).
import { copyFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const appRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const source = resolve(appRoot, '..', 'backend', 'src', 'main', 'resources', 'static', 'placeholders')
const target = join(appRoot, 'public', 'placeholders')

if (existsSync(source)) {
  mkdirSync(target, { recursive: true })
  const files = readdirSync(source).filter((f) => /\.(svg|jpe?g|png|webp)$/i.test(f))
  for (const f of files) copyFileSync(join(source, f), join(target, f))
  console.log(`[sync-placeholders] copied ${files.length} placeholder SVGs to public/placeholders`)
} else {
  console.warn(`[sync-placeholders] ${source} not found: images will be missing unless public/placeholders already exists`)
}

const worker = join(appRoot, 'node_modules', 'msw', 'lib', 'mockServiceWorker.js')
if (existsSync(worker)) {
  copyFileSync(worker, join(appRoot, 'public', 'mockServiceWorker.js'))
  console.log('[sync-placeholders] refreshed public/mockServiceWorker.js from msw')
} else {
  console.warn('[sync-placeholders] msw is not installed: run "npm install" first')
}
