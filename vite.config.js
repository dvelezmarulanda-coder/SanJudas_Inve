import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  server: {
    port: 3000,
    open: true
  },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['logo-sanjudas.png'],
      manifest: {
        name: 'Sistema San Judas',
        short_name: 'San Judas',
        description: 'Sistema POS y Gestión de Inventario para Tienda Naturista San Judas',
        theme_color: '#ffffff',
        background_color: '#ffffff',
        display: 'standalone',
        icons: [
          {
            src: 'logo-sanjudas.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: 'logo-sanjudas.png',
            sizes: '512x512',
            type: 'image/png'
          }
        ]
      }
    })
  ]
});
