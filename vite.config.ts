import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { VitePWA } from 'vite-plugin-pwa'
import { fonts } from './scripts/fonts.ts'

export default defineConfig({
  base: process.env.BASE_PATH || '/',
  // The generated offline HTML includes all fonts. It is not a dev entry.
  optimizeDeps: { entries: ['index.html'] },
  plugins: [
    fonts(),
    react(),
    VitePWA({
      // a new version takes over by itself; src/ui/App.tsx decides when to reload
      registerType: 'autoUpdate',
      includeAssets: ['favicon-64.png', 'apple-touch-icon.png'],
      manifest: {
        name: 'Longcard',
        short_name: 'Longcard',
        description: '把文字排成长图、卡片和小书 · Turn writing into long images, cards and folded booklets',
        lang: 'zh-CN',
        theme_color: '#1B1A17',
        background_color: '#F3F3F1',
        display: 'standalone',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // the app shell is precached; font files are cached the first time they are used
        globPatterns: ['**/*.{js,css,html,png,svg,webmanifest}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.endsWith('.woff2'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'longcard-fonts',
              expiration: { maxEntries: 5000, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
        ],
      },
    }),
  ],
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
  // whole pages are laid out in some of them, on machines that have other things to do as well
  test: { environment: 'happy-dom', testTimeout: 60_000 },
})
