import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  // shown in Settings: tells which version a device runs
  define: { __BUILD_TIME__: JSON.stringify(new Date().toISOString()) },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: null,   // registered in main.tsx, only in the browser (the Android app ships its files inside the APK)
      filename: 'sw.js',
      includeAssets: ['pwa/*.png'],
      manifest: {
        name: 'Ultimate Body Tracker',
        short_name: 'UBT',
        description: 'Personal tracking of body, training, food and supplements',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#F2F4F1',
        theme_color: '#20272D',
        icons: [
          { src: '/pwa/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/pwa/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/pwa/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        navigateFallback: '/index.html',
        globPatterns: ['**/*.{js,css,html,png,svg,woff2,tsv}'],
      },
    }),
  ],
})
