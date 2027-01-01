import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import type { Plugin } from 'vite'

/**
 * PUDi light entry (frontend/pudi/index.html, served under /pudi). Built separately by
 * vite.pudi.config.ts (production React, own chunks in assets/pudi/): see that file.
 * - Never lets vite-plugin-pwa inject the host manifest / registerSW.js into the PUDi page
 *   (PUDi registers its own /pudi/sw.js, scope /pudi/).
 * - Dev and preview servers: /pudi, /pudi?x and /pudi/<route> serve the PUDi page
 *   (same behaviour as functions/pudi/_middleware.ts in production).
 */
function pudiEntry(): Plugin {
  const isPudiRoute = (url: string) => {
    const path = url.split('?')[0]
    return path === '/pudi' || (path.startsWith('/pudi/') && !/\.[a-z0-9]+$/i.test(path))
  }
  const rewrite = (req: { url?: string }, _res: unknown, next: () => void) => {
    if (req.url && isPudiRoute(req.url)) req.url = '/pudi/index.html'
    next()
  }
  return {
    name: 'pudi-entry',
    enforce: 'post',
    configureServer(server) {
      server.middlewares.use(rewrite)
    },
    configurePreviewServer(server) {
      server.middlewares.use(rewrite)
    },
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (!/[\\/]pudi[\\/]index\.html$/.test(ctx.filename) && !ctx.path.startsWith('/pudi/')) return html
        return html
          .replace(/<link[^>]+rel="manifest"[^>]+href="\/manifest\.webmanifest"[^>]*>\s*/g, '')
          .replace(/<script[^>]+id="vite-plugin-pwa:register-sw"[^>]*><\/script>\s*/g, '')
      }
    }
  }
}

/**
 * Validation client light entry (frontend/validation/index.html, served under /validation),
 * built separately by vite.validation.config.ts (VALIDCLIENT-CC-02). Same rules as pudiEntry():
 * no host manifest / registerSW.js in its page; dev and preview servers serve the page for
 * /validation and /validation/<route> (same behaviour as functions/validation/_middleware.ts).
 */
function validationEntry(): Plugin {
  const isValidationRoute = (url: string) => {
    const path = url.split('?')[0]
    return path === '/validation' || (path.startsWith('/validation/') && !/\.[a-z0-9]+$/i.test(path))
  }
  const rewrite = (req: { url?: string }, _res: unknown, next: () => void) => {
    if (req.url && isValidationRoute(req.url)) req.url = '/validation/index.html'
    next()
  }
  return {
    name: 'validation-entry',
    enforce: 'post',
    configureServer(server) {
      server.middlewares.use(rewrite)
    },
    configurePreviewServer(server) {
      server.middlewares.use(rewrite)
    },
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (!/[\\/]validation[\\/]index\.html$/.test(ctx.filename) && !ctx.path.startsWith('/validation/')) return html
        return html
          .replace(/<link[^>]+rel="manifest"[^>]+href="\/manifest\.webmanifest"[^>]*>\s*/g, '')
          .replace(/<script[^>]+id="vite-plugin-pwa:register-sw"[^>]*><\/script>\s*/g, '')
      }
    }
  }
}

/**
 * "Mon business plan" light entry (frontend/plan/index.html, served under /plan), built separately
 * by vite.plan.config.ts (NEC-CC-01). Same rules as validationEntry(): no host manifest /
 * registerSW.js in its page; dev and preview servers serve the page for /plan and /plan/<route>
 * (same behaviour as functions/plan/_middleware.ts).
 */
function planEntry(): Plugin {
  const isPlanRoute = (url: string) => {
    const path = url.split('?')[0]
    return path === '/plan' || (path.startsWith('/plan/') && !/\.[a-z0-9]+$/i.test(path))
  }
  const rewrite = (req: { url?: string }, _res: unknown, next: () => void) => {
    if (req.url && isPlanRoute(req.url)) req.url = '/plan/index.html'
    next()
  }
  return {
    name: 'plan-entry',
    enforce: 'post',
    configureServer(server) {
      server.middlewares.use(rewrite)
    },
    configurePreviewServer(server) {
      server.middlewares.use(rewrite)
    },
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (!/[\\/]plan[\\/]index\.html$/.test(ctx.filename) && !ctx.path.startsWith('/plan/')) return html
        return html
          .replace(/<link[^>]+rel="manifest"[^>]+href="\/manifest\.webmanifest"[^>]*>\s*/g, '')
          .replace(/<script[^>]+id="vite-plugin-pwa:register-sw"[^>]*><\/script>\s*/g, '')
      }
    }
  }
}

/**
 * "Relevé terrain" light entry (frontend/releve/index.html, served under /releve), built separately
 * by vite.releve.config.ts (RELEVE-CC-03). Same rules as planEntry(): no host manifest /
 * registerSW.js in its page; dev and preview servers serve the page for /releve and /releve/<route>
 * (same behaviour as functions/releve/_middleware.ts).
 */
function releveEntry(): Plugin {
  const isReleveRoute = (url: string) => {
    const path = url.split('?')[0]
    return path === '/releve' || (path.startsWith('/releve/') && !/\.[a-z0-9]+$/i.test(path))
  }
  const rewrite = (req: { url?: string }, _res: unknown, next: () => void) => {
    if (req.url && isReleveRoute(req.url)) req.url = '/releve/index.html'
    next()
  }
  return {
    name: 'releve-entry',
    enforce: 'post',
    configureServer(server) {
      server.middlewares.use(rewrite)
    },
    configurePreviewServer(server) {
      server.middlewares.use(rewrite)
    },
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (!/[\\/]releve[\\/]index\.html$/.test(ctx.filename) && !ctx.path.startsWith('/releve/')) return html
        return html
          .replace(/<link[^>]+rel="manifest"[^>]+href="\/manifest\.webmanifest"[^>]*>\s*/g, '')
          .replace(/<script[^>]+id="vite-plugin-pwa:register-sw"[^>]*><\/script>\s*/g, '')
      }
    }
  }
}

/**
 * "NAVY ay, la course" (public/jeu/, served under /jeu, NAVY-CC-05): static files, no build.
 * Dev and preview servers serve its page for /jeu and /jeu/<route>, like functions/jeu/_middleware.ts.
 */
function jeuEntry(): Plugin {
  const rewrite = (req: { url?: string }, _res: unknown, next: () => void) => {
    const path = (req.url ?? '').split('?')[0]
    if (path === '/jeu' || (path.startsWith('/jeu/') && !/\.[a-z0-9]+$/i.test(path))) req.url = '/jeu/index.html'
    next()
  }
  return {
    name: 'jeu-entry',
    configureServer(server) {
      server.middlewares.use(rewrite)
    },
    configurePreviewServer(server) {
      server.middlewares.use(rewrite)
    }
  }
}

// https://vite.dev/config/
export default defineConfig(({ command }) => {
  // `vite build` always ships the production React, whatever NODE_ENV says. The Cloudflare
  // build runs with NODE_ENV=development (kept there so npm installs the devDependencies),
  // which made the host bundle the development React (jsxDEV, DEV branches on). Same idea as
  // vite.pudi.config.ts. Vite reads NODE_ENV after loading this file, so setting it here is in
  // time for isProduction, the define of process.env.NODE_ENV and @vitejs/plugin-react.
  // Dev server, preview and vitest (own config file) are not affected.
  if (command === 'build') process.env.NODE_ENV = 'production'

  return {
  mode: command === 'build' ? 'production' : undefined,
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw-custom.ts',
      injectManifest: {
        // wasm + gz inclus pour précacher les assets OCR Tesseract (/tesseract/*) →
        // « Scan de ticket » 100 % hors-ligne dès la première utilisation.
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2,wasm,gz}'],
        // PUDi (/pudi) has its own service worker: its folder stays out of the host precache.
        // Validation client (/validation, VALIDCLIENT-CC-02): same, own service worker.
        // Mon business plan (/plan, NEC-CC-01): same, own service worker.
        // Relevé terrain (/releve, RELEVE-CC-03): same, own service worker.
        // NAVY ay, la course (/jeu, NAVY-CC-05): same, own service worker.
        globIgnores: ['**/node_modules/**/*', 'pudi/**', 'validation/**', 'plan/**', 'releve/**', 'jeu/**'],
        rollupFormat: 'iife',
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024, // 6 MB (cœur Tesseract simd-lstm ~3.9 MB)
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024, // 3 MB - Permet cache bundle 2.11 MB + marge sécurité
        // Offline SPA navigation fallback - serve index.html for all navigation requests
        navigateFallback: '/index.html',
        // Exclude API routes and static assets from navigation fallback
        navigateFallbackDenylist: [
          // API routes
          /^\/api\/.*/i,
          /^\/supabase\/.*/i,
          // Static assets with file extensions
          /\.(?:js|css|png|svg|ico|woff2?|ttf|eot|jpg|jpeg|gif|webp|json|xml|txt|pdf|zip)$/i,
          // Service worker files
          /^\/sw\.js$/i,
          /^\/workbox-.*\.js$/i,
          // Manifest and other PWA files
          /^\/manifest\.json$/i,
          /^\/manifest\.webmanifest$/i
        ],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/api\.bazarkely\.agirpourlequite\.org/,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'api-cache',
              expiration: { maxEntries: 100, maxAgeSeconds: 60 * 60 * 24 }
            }
          }
        ]
      },
      manifest: {
        name: 'BazarKELY',
        short_name: 'BazarKELY',
        description: 'Application de gestion budget familial pour Madagascar',
        theme_color: '#3b0764',
        background_color: '#3b0764',
        display: 'standalone',
        start_url: '/',
        lang: 'fr',
        scope: '/',
        orientation: 'portrait-primary',
        categories: ['finance', 'productivity', 'utilities'],
        // Icônes PWA requises pour beforeinstallprompt
        icons: [
          {
            src: '/icon-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any'
          },
          {
            src: '/icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable'
          }
        ],
        shortcuts: [
          {
            // Dictée vocale : appui long sur l'icône de l'appli
            name: 'Dicter une dépense',
            short_name: 'Dicter',
            description: 'Dire une dépense à voix haute',
            url: '/dicter?auto=1',
            icons: [{ src: '/icons/dicter-192.png', sizes: '192x192', type: 'image/png' }]
          },
          {
            name: 'Nouvelle transaction',
            short_name: 'Transaction',
            description: 'Ajouter une nouvelle transaction',
            url: '/transactions?action=new'
          },
          {
            name: 'Tableau de bord',
            short_name: 'Dashboard',
            description: 'Voir le tableau de bord',
            url: '/dashboard'
          }
        ]
      }
    }),
    pudiEntry(),
    validationEntry(),
    planEntry(),
    releveEntry(),
    jeuEntry()
  ],
  base: '/',
        server: {
          port: 3000,
          strictPort: true,
          host: true,
          hmr: {
            port: 3000,
            host: 'localhost'
          }
        },
  build: {
    // BUILD OUTPUT: frontend/dist - DO NOT CHANGE
    outDir: 'dist',
    sourcemap: true,
    chunkSizeWarningLimit: 500, // Reduced from default 1000 to catch large chunks earlier
    rollupOptions: {
      output: {
        manualChunks: {
          // Core React framework
          vendor: ['react', 'react-dom'],
          // Supabase client (~250KB) - largest dependency
          // Includes all Supabase packages for optimal chunking
          'vendor-supabase': [
            '@supabase/supabase-js',
            '@supabase/functions-js',
            '@supabase/realtime-js'
          ],
          // React Router (~50KB)
          'vendor-router': ['react-router-dom'],
          // UI components and icons
          ui: ['lucide-react'],
          // Charts library
          'vendor-charts': ['recharts'],
          // State management
          state: ['zustand', '@tanstack/react-query'],
          // Form handling
          forms: ['react-hook-form', '@hookform/resolvers', 'zod'],
          // Database (IndexedDB wrapper)
          db: ['dexie'],
          // PDF generation (lazy-loaded)
          'vendor-pdf': ['jspdf', 'html2canvas'],
          // Drag and drop
          'vendor-dnd': ['@dnd-kit/core', '@dnd-kit/sortable', '@dnd-kit/utilities']
        }
      }
    }
  },
  optimizeDeps: {
    include: ['react', 'react-dom', 'lucide-react', 'zustand', 'dexie']
  }
  }
})
