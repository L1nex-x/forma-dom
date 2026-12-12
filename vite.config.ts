import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const WEB_BASE_PATH = '/forma-dom/';

/** Заглушка virtual:pwa-register при сборке Android APK, где все файлы уже локальные */
function capacitorPwaStubPlugin(): Plugin {
  const virtualId = 'virtual:pwa-register';
  const resolvedId = `\0${virtualId}`;
  return {
    name: 'capacitor-pwa-stub',
    resolveId(id) {
      if (id === virtualId) return resolvedId;
      return null;
    },
    load(id) {
      if (id === resolvedId) return 'export function registerSW() { return () => {}; }';
      return null;
    },
  };
}

export default defineConfig(({ mode }) => {
  const isCapacitor = mode === 'capacitor';
  const base = isCapacitor ? '/' : WEB_BASE_PATH;

  return {
    base,
    plugins: [
      react(),
      tailwindcss(),
      isCapacitor
        ? capacitorPwaStubPlugin()
        : VitePWA({
            registerType: 'autoUpdate',
            includeAssets: ['icon.svg', 'favicon.ico', 'apple-touch-icon.png', 'robots.txt'],
            manifest: {
              id: WEB_BASE_PATH,
              name: 'Форма — Домашние тренировки и питание',
              short_name: 'Форма',
              description:
                'Персональное офлайн-приложение для домашних тренировок, контроля питания, ИИ-сканера блюд по фото, рецептов и календаря прогресса.',
              lang: 'ru',
              start_url: WEB_BASE_PATH,
              scope: WEB_BASE_PATH,
              display: 'standalone',
              orientation: 'portrait',
              background_color: '#0f1115',
              theme_color: '#0f1115',
              categories: ['fitness', 'health', 'lifestyle'],
              icons: [
                {
                  src: 'pwa-192x192.png',
                  sizes: '192x192',
                  type: 'image/png',
                  purpose: 'any',
                },
                {
                  src: 'pwa-512x512.png',
                  sizes: '512x512',
                  type: 'image/png',
                  purpose: 'any',
                },
                {
                  src: 'pwa-maskable-512x512.png',
                  sizes: '512x512',
                  type: 'image/png',
                  purpose: 'maskable',
                },
              ],
            },
            workbox: {
              globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2,webmanifest}'],
              cleanupOutdatedCaches: true,
              clientsClaim: true,
              skipWaiting: true,
              navigateFallback: `${WEB_BASE_PATH}index.html`,
              navigateFallbackDenylist: [/^\/forma-dom\/ota\//],
            },
          }),
    ],
  };
});
