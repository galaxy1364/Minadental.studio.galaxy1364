import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(() => {
  const rawBase = process.env.VITE_BASE_PATH || '/';
  const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  const withBase = (assetPath: string) => `${base}${assetPath.replace(/^\//, '')}`;

  return {
    base,
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        devOptions: {
          enabled: true,
          type: 'module',
        },
        includeAssets: [
          'apple-touch-icon.png',
          'icon.svg',
          'icon-192.png',
          'icon-512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: base,
          name: 'مینادنتال — سامانه مدیریت کلینیک دندانپزشکی',
          short_name: 'مینادنتال',
          description: 'سامانه هوشمند مدیریت کلینیک دندانپزشکی، چارت پالمر، مالی و نوبت‌دهی',
          theme_color: '#0d9488',
          background_color: '#f8fafc',
          display: 'standalone',
          display_override: ['standalone', 'minimal-ui'],
          orientation: 'portrait',
          start_url: withBase('/?source=pwa'),
          scope: base,
          dir: 'rtl',
          lang: 'fa',
          categories: ['medical', 'business', 'productivity'],
          icons: [
            {
              src: withBase('/icon-192.png'),
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: withBase('/icon-512.png'),
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: withBase('/pwa-maskable-512x512.png'),
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
          shortcuts: [
            {
              name: 'ثبت نوبت جدید',
              short_name: 'نوبت جدید',
              description: 'ثبت فوری نوبت در تقویم ایرانی کلینیک',
              url: withBase('/appointments'),
              icons: [{ src: withBase('/icon-192.png'), sizes: '192x192', type: 'image/png' }],
            },
            {
              name: 'تشکیل پرونده بیمار',
              short_name: 'بیمار جدید',
              description: 'ثبت سریع پرونده بیمار جدید',
              url: withBase('/patients?new=1'),
              icons: [{ src: withBase('/icon-192.png'), sizes: '192x192', type: 'image/png' }],
            },
            {
              name: 'چارت پالمر و درمان',
              short_name: 'ثبت درمان',
              description: 'ورود مستقیم به چارت دندان و ثبت درمان',
              url: withBase('/treatments'),
              icons: [{ src: withBase('/icon-192.png'), sizes: '192x192', type: 'image/png' }],
            },
            {
              name: 'صندوق و بستن روزانه',
              short_name: 'صندوق مالی',
              description: 'مشاهده صندوق و گزارش Z-Report روزانه',
              url: withBase('/finance?tab=Z_REPORT'),
              icons: [{ src: withBase('/icon-192.png'), sizes: '192x192', type: 'image/png' }],
            },
          ],
        },
        workbox: {
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          navigateFallbackDenylist: [/^\/api\//],
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      chunkSizeWarningLimit: 1200,
      rollupOptions: {
        output: {
          manualChunks: {
            vendor: ['react', 'react-dom', 'react-router-dom'],
            charts: ['recharts'],
            firebase: ['firebase/app', 'firebase/auth', 'firebase/firestore'],
          },
        },
      },
    },
    server: {
      allowedHosts: true as true,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
