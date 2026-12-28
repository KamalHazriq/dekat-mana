import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vitest/config'
import { VitePWA } from 'vite-plugin-pwa'

/**
 * Every path is relative, so the same build works at any address: renaming the
 * repo does not break the installed app, and there is no router to configure.
 *
 * `--mode artifact` builds the private Claude preview. That page runs in a
 * frame with no service worker, so the PWA plugin is left out of it.
 */
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      disable: mode === 'artifact',
      registerType: 'prompt',
      includeAssets: ['icons/apple-touch-icon-180.png'],
      manifest: {
        name: 'Dekat',
        short_name: 'Dekat',
        description: 'The places on my wishlist, nearest first, on a map and with pictures.',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        // Android: "Dekat" in the share menu of TikTok and Google Maps.
        share_target: { action: './', method: 'GET', params: { title: 'title', text: 'text', url: 'url' } },
        background_color: '#b0121a',
        theme_color: '#b0121a',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icons/icon-512-maskable.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,mjs,css,html,woff2,png,svg,webmanifest}'],
        navigateFallback: 'index.html',
        runtimeCaching: [
          {
            // Map tiles you have already seen, so the map still draws with no signal.
            urlPattern: ({ url }) => url.hostname === 'tiles.openfreemap.org',
            handler: 'CacheFirst',
            options: { cacheName: 'map', expiration: { maxEntries: 900, maxAgeSeconds: 60 * 86_400 }, cacheableResponse: { statuses: [200] } },
          },
          {
            // The directory for searching by name, and the opening hours.
            urlPattern: ({ url }) => /\/places\/(?:klang-valley|hours)\.txt$/.test(url.pathname),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'directory', cacheableResponse: { statuses: [200] } },
          },
        ],
      },
    }),
  ],
  test: { include: ['test/**/*.test.ts'] },
}))
