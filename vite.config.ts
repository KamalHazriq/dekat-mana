import { createHash } from 'node:crypto'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vitest/config'
import { VitePWA } from 'vite-plugin-pwa'
import type { Plugin } from 'vite'

/**
 * Which code may run on the page: the app's own files, and Google Maps for those who added a key. The few lines in
 * index.html that set the colours before anything is drawn are allowed by their exact content.
 *
 * Pictures come from many sites and the sheet answers from another address than it is asked at, so for those any https
 * address will do. A rule that is too tight there would cut somebody off from their own list.
 * Not on the dev server, which puts scripts of its own in the page.
 */
function policy(): Plugin {
  return {
    name: 'dekat-policy',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`)
        const rules = {
          'default-src': ["'self'"],
          'script-src': ["'self'", ...inline, 'https://maps.googleapis.com', 'https://maps.gstatic.com'],
          'worker-src': ["'self'", 'blob:'],
          // React and the map set sizes and places on the elements themselves.
          'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          // The small font for the figures is part of the stylesheet.
          'font-src': ["'self'", 'data:', 'https://fonts.gstatic.com'],
          'img-src': ["'self'", 'https:', 'data:', 'blob:'],
          'connect-src': ["'self'", 'https:', 'data:', 'blob:'],
          'frame-src': ['https://www.tiktok.com', 'https://www.google.com'],
          'object-src': ["'none'"],
          'base-uri': ["'none'"],
          'form-action': ["'self'"],
        }
        const content = Object.entries(rules).map(([k, v]) => `${k} ${v.join(' ')}`).join('; ')
        // It counts from where it stands, so it comes before every script.
        return html.replace(/<meta charset="UTF-8" \/>/, (m) => `${m}\n    <meta http-equiv="Content-Security-Policy" content="${content}" />`)
      },
    },
  }
}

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
    mode !== 'artifact' && policy(),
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
        globPatterns: ['**/*.{js,mjs,css,html,woff2,png,svg,webp,webmanifest}'],
        navigateFallback: 'index.html',
        // The very first visit is kept as well, and does not wait for a second one. It changes nothing for a phone that has the app: an update still waits for the tap.
        clientsClaim: true,
        runtimeCaching: [
          {
            // Map tiles you have already seen, so the map still draws with no signal.
            urlPattern: ({ url }) => url.hostname === 'tiles.openfreemap.org',
            handler: 'CacheFirst',
            options: { cacheName: 'map', expiration: { maxEntries: 900, maxAgeSeconds: 60 * 86_400 }, cacheableResponse: { statuses: [200] } },
          },
          {
            // The directory for searching by name, and the opening hours, and what the shop bot found.
            urlPattern: ({ url }) => /\/places\/(?:klang-valley|hours|shops)\.txt$/.test(url.pathname),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'directory', cacheableResponse: { statuses: [200] } },
          },
          {
            // The rest of Malaysia, one square at a time. What nobody looked in for 90 days goes, and all of it goes before the phone runs full.
            urlPattern: ({ url }) => /\/places\/(?:my|hours)\/\d+-\d+\.txt$/.test(url.pathname),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'squares', expiration: { maxAgeSeconds: 90 * 86_400, purgeOnQuotaError: true }, cacheableResponse: { statuses: [200] } },
          },
        ],
      },
    }),
  ],
  test: { include: ['test/**/*.test.ts'] },
}))
