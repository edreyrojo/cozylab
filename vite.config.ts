import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  server: { host: true },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 1600
  },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/*.png', 'fonts/*.ttf', 'fonts/OFL.txt'],
      manifest: {
        id: '/',
        name: 'Cozy Lab: Unpacking',
        short_name: 'Cozy Lab',
        description: 'Un juego relajante de ordenar un laboratorio, hecho con cariño.',
        lang: 'es',
        dir: 'ltr',
        display: 'standalone',
        display_override: ['standalone', 'minimal-ui'],
        orientation: 'portrait',
        start_url: '/',
        scope: '/',
        background_color: '#f6efdc',
        theme_color: '#a8dcc6',
        categories: ['games', 'puzzle'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,json,webmanifest,ttf,woff,woff2,svg,webp}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        cleanupOutdatedCaches: true,
        // Sin esto, la app instalada abre offline en "/" y el precache solo
        // conoce "/index.html": el navegador termina mostrando un error.
        navigateFallback: 'index.html'
      }
    })
  ]
});
