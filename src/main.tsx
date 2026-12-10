import { Capacitor } from '@capacitor/core';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

// Регистрируем Service Worker только для веб-PWA (внутри Android APK ассеты уже 100% локальные)
if (!Capacitor.isNativePlatform() && import.meta.env.MODE !== 'capacitor') {
  void import('virtual:pwa-register').then(({ registerSW }) => {
    registerSW({
      immediate: true,
      onRegisteredSW(_swUrl, registration) {
        if (!registration) return;
        window.setInterval(
          () => {
            void registration.update();
          },
          60 * 60 * 1000,
        );
      },
    });
  });
}

const rootElement = document.getElementById('root');
if (rootElement) {
  createRoot(rootElement).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
