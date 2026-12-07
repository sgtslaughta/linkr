import type { VitePWAOptions } from 'vite-plugin-pwa'

/** Offline app shell + favicon cache. No virtual imports, so tests and vite.config can both load it. */
export const PWA_OPTIONS: Partial<VitePWAOptions> & { workbox: NonNullable<VitePWAOptions['workbox']> } = {
  registerType: 'prompt',
  // Registered from src/pwa.ts: no injected inline script (strict CSP).
  injectRegister: false,
  includeAssets: ['favicon.svg', 'favicon-light.png', 'favicon-dark.png', 'apple-touch-icon.png'],
  workbox: {
    globPatterns: ['**/*.{js,css,html,woff,woff2,png,svg}'],
    // Bundled icon sets are large (~9 MB each); precache them so the app works fully offline.
    maximumFileSizeToCacheInBytes: 12 * 1024 * 1024,
    runtimeCaching: [
      // Storage APIs must always hit the network (and never be stored).
      { urlPattern: /^https:\/\/api\.github\.com\/|\/api\/v4\//, handler: 'NetworkOnly' },
      {
        // A site's own /favicon.ico (default 'direct' icons) plus the opt-in icon services.
        urlPattern: /\/favicon\.ico(?:\?.*)?$|^https:\/\/icons\.duckduckgo\.com\/|^https:\/\/www\.google\.com\/s2\/favicons/,
        handler: 'CacheFirst',
        options: {
          cacheName: 'linkr-favicons',
          expiration: { maxEntries: 2000, maxAgeSeconds: 90 * 24 * 60 * 60 },
          cacheableResponse: { statuses: [0, 200] },
        },
      },
    ],
  },
  manifest: {
    name: 'Linkr',
    short_name: 'Linkr',
    start_url: './',
    scope: './',
    display: 'standalone',
    theme_color: '#0E0E0E',
    background_color: '#0E0E0E',
    icons: [
      { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: 'maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    share_target: { action: './#/add', method: 'GET', params: { title: 'title', text: 'text', url: 'url' } },
  },
}
