import type { VitePWAOptions } from 'vite-plugin-pwa'

/** Offline app shell + favicon cache. No virtual imports, so tests and vite.config can both load it. */
export const PWA_OPTIONS: Partial<VitePWAOptions> & { workbox: NonNullable<VitePWAOptions['workbox']> } = {
  registerType: 'prompt',
  // Registered from src/pwa.ts: no injected inline script (strict CSP).
  injectRegister: false,
  workbox: {
    // Help screenshots and walkthrough GIFs (public/help) are precached too, so help works offline: they stay
    // within a 6 MB budget (npm run help:media and src/help/media.test.ts enforce it).
    globPatterns: ['**/*.{js,css,html,woff,woff2,png,svg,gif}'],
    // Bundled icon sets are large (~9 MB each); precache them so the app works fully offline.
    maximumFileSizeToCacheInBytes: 12 * 1024 * 1024,
    runtimeCaching: [
      // Storage APIs must always hit the network (and never be stored).
      { urlPattern: ({ url }) => url.hostname === 'api.github.com' || url.pathname.includes('/api/v4/'), handler: 'NetworkOnly' },
      {
        // Status 200 only: opaque (0) responses are padded ~7 MB each against the quota shared with IndexedDB drafts.
        // A site's own /favicon.ico (default 'direct' icons) plus the opt-in icon services.
        urlPattern: ({ url }) =>
          url.pathname === '/favicon.ico' ||
          /^icons\.duckduckgo\.com$/.test(url.hostname) ||
          (url.hostname === 'www.google.com' && url.pathname.startsWith('/s2/favicons')),
        handler: 'CacheFirst',
        options: {
          cacheName: 'linkr-favicons',
          expiration: { maxEntries: 500, maxAgeSeconds: 90 * 24 * 60 * 60, purgeOnQuotaError: true },
          cacheableResponse: { statuses: [200] },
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
