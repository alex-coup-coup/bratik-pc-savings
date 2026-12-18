import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig(({ command, isPreview }) => ({
  base: command === 'build' || isPreview ? '/bratik-pc-savings/' : '/',
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (/\/node_modules\/(react|react-dom|scheduler|framer-motion|motion-dom|motion-utils)\//.test(id)) return 'react-motion'
        },
      },
    },
  },
  plugins: [
    react(), tailwind(),
    VitePWA({
      registerType: 'prompt',
      workbox: {
        globPatterns: ['**/*.{html,js,css,png,webp,woff2,webmanifest}'],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
      },
      manifest: {
        id: './', start_url: './', scope: './', lang: 'ru', display: 'standalone',
        name: 'Братик — копилка на ПК', short_name: 'Братик',
        theme_color: '#0b1120', background_color: '#0b1120',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
}))
