import { rmSync } from 'node:fs'
import { resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vitest/config'

const backend = { target: 'http://localhost:8080', changeOrigin: true }

/**
 * `public/` is copied verbatim into `dist/`. The mock API mode needs `mockServiceWorker.js` and the placeholder SVGs
 * (served by the backend in real deployments), so every build except `--mode mock` removes them again: production output
 * never carries msw files or placeholder copies that would shadow the backend proxy.
 */
function stripMockAssets(outDir: string): Plugin {
  return {
    name: 'maandhaga:strip-mock-assets',
    apply: 'build',
    closeBundle() {
      for (const file of ['mockServiceWorker.js', 'placeholders']) rmSync(resolve(outDir, file), { recursive: true, force: true })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // `vite --mode mock` (npm run dev:mock): msw answers every /api call in the browser and the placeholders are static
  // files in public/, so there is NO proxy (it would only fail without a backend).
  const mock = mode === 'mock'
  return {
    plugins: [react(), tailwindcss(), ...(mock ? [] : [stripMockAssets('dist')])],
    // A VITE_API_BASE_URL from .env.local would point axios at another origin that msw does not intercept.
    define: mock ? { 'import.meta.env.VITE_API_BASE_URL': '""' } : {},
    server: {
      port: 5174,
      strictPort: true,
      proxy: mock
        ? undefined
        : {
            // Same-origin calls in dev; the browser never sees CORS issues.
            '/api': backend,
            // Uploaded images and bundled placeholders are served by the backend.
            '/media': backend,
            '/placeholders': backend,
          },
    },
    build: {
      chunkSizeWarningLimit: 700,
    },
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: './src/test/setup.ts',
      css: true,
      testTimeout: 40000,
      maxWorkers: 4,
    },
  }
})
