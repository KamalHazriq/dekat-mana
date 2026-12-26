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
        description: 'The places on my wishlist, nearest first.',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0b4a9e',
        theme_color: '#0b4a9e',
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
        globPatterns: ['**/*.{js,css,html,woff2,png,svg,webmanifest}'],
        navigateFallback: 'index.html',
      },
    }),
  ],
  test: { include: ['test/**/*.test.ts'] },
}))
