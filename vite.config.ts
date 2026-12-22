import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import { VitePWA } from 'vite-plugin-pwa'

// Font packages list a .woff fallback next to every .woff2 slice. Every browser
// that can run this app reads woff2, so drop the fallbacks and halve the build.
const woff2Only: Plugin = {
  name: 'longcard:woff2-only',
  enforce: 'pre',
  transform(code, id) {
    if (!/\.css($|\?)/.test(id) || !/(@fontsource|lxgw-wenkai-webfont)/.test(id)) return
    return code.replace(/,\s*url\([^)]*\.woff\)\s*format\(['"]woff['"]\)/g, '')
  },
}

export default defineConfig({
  base: process.env.BASE_PATH || '/',
  plugins: [
    woff2Only,
    react(),
    VitePWA({
      // a new version takes over by itself; src/ui/App.tsx decides when to reload
      registerType: 'autoUpdate',
      includeAssets: ['favicon-64.png', 'apple-touch-icon.png'],
      manifest: {
        name: 'Longcard',
        short_name: 'Longcard',
        description: '把文字排成长图和卡片 · Turn writing into long images and cards',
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
        // the app shell is precached; font slices are cached the first time they are used
        globPatterns: ['**/*.{js,css,html,png,svg,webmanifest}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.endsWith('.woff2'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'longcard-fonts',
              expiration: { maxEntries: 3000, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
        ],
      },
    }),
  ],
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
  test: { environment: 'happy-dom' },
})
