import { Capacitor } from '@capacitor/core';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { notifyNativeAppReady } from './storage/updater';
import './index.css';

// Подтверждаем Capgo Updater, что текущий бандл успешно загрузился (защита от ложного отката)
void notifyNativeAppReady();

// Регистрируем Service Worker только для веб-PWA (внутри Android APK файлы уже локальные)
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
