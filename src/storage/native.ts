import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { StatusBar, Style } from '@capacitor/status-bar';
import { KeepAwake } from '@capacitor-community/keep-awake';
import { getThemeMeta } from '../design-system/themes';
import type { ThemeId } from '../types/app';

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

/** Синхронизирует системный статус-бар Android и <meta name="theme-color"> с выбранной темой */
export async function syncSystemThemeBar(themeId: ThemeId): Promise<void> {
  const meta = getThemeMeta(themeId);

  if (typeof document !== 'undefined') {
    const themeColorMeta = document.querySelector('meta[name="theme-color"]');
    if (themeColorMeta) {
      themeColorMeta.setAttribute('content', meta.statusBarHex);
    }
  }

  if (!Capacitor.isNativePlatform()) return;

  try {
    await StatusBar.setOverlaysWebView({ overlay: false });
    await StatusBar.setBackgroundColor({ color: meta.statusBarHex });
    // В Capacitor Style.Dark = светлый текст на тёмном фоне, Style.Light = тёмный текст на светлом фоне
    await StatusBar.setStyle({ style: meta.isDark ? Style.Dark : Style.Light });
  } catch {
    // Безопасный fallback, если устройство/WebView не поддерживает плагин
  }
}

/** Нативная тактильная отдача (Haptics на Android, navigator.vibrate на Web) */
export function triggerHaptic(kind: 'light' | 'medium' | 'success', enabled: boolean): void {
  if (!enabled) return;

  if (Capacitor.isNativePlatform()) {
    try {
      if (kind === 'light') {
        void Haptics.impact({ style: ImpactStyle.Light });
      } else if (kind === 'medium') {
        void Haptics.impact({ style: ImpactStyle.Medium });
      } else {
        void Haptics.notification({ type: NotificationType.Success });
      }
      return;
    } catch {
      // fallback ниже
    }
  }

  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      const pattern =
        kind === 'light' ? 18 : kind === 'medium' ? [30, 45, 55] : [140, 70, 140, 70, 220];
      navigator.vibrate(pattern);
    } catch {
      // Игнорируем ограничения браузера
    }
  }
}

/** Нативное удержание экрана Android через @capacitor-community/keep-awake */
export async function setNativeKeepAwake(keepAwake: boolean): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  try {
    if (keepAwake) {
      await KeepAwake.keepAwake();
    } else {
      await KeepAwake.allowSleep();
    }
    return keepAwake;
  } catch {
    return false;
  }
}

/**
 * Подписка на системную кнопку «Назад» Android:
 * переданный обработчик возвращает true, если перехватил действие (закрыл модалку или вернул на «Сегодня»),
 * иначе приложение сворачивается стандартно.
 */
export function registerAndroidBackHandler(onBack: () => boolean): () => void {
  if (!Capacitor.isNativePlatform()) {
    return () => {};
  }

  let removed = false;
  let handleRef: { remove: () => Promise<void> } | null = null;

  void CapApp.addListener('backButton', () => {
    const handled = onBack();
    if (!handled) {
      void CapApp.minimizeApp();
    }
  }).then((handle) => {
    if (removed) {
      void handle.remove();
    } else {
      handleRef = handle;
    }
  });

  return () => {
    removed = true;
    if (handleRef) {
      void handleRef.remove();
    }
  };
}

/** Подписка на возврат Android-приложения из фона (для мгновенной синхронизации календарной даты) */
export function registerNativeAppResumeHandler(onResume: () => void): () => void {
  if (!Capacitor.isNativePlatform()) {
    return () => {};
  }

  let removed = false;
  let handleRef: { remove: () => Promise<void> } | null = null;

  void CapApp.addListener('appStateChange', ({ isActive }) => {
    if (isActive) {
      onResume();
    }
  }).then((handle) => {
    if (removed) {
      void handle.remove();
    } else {
      handleRef = handle;
    }
  });

  return () => {
    removed = true;
    if (handleRef) {
      void handleRef.remove();
    }
  };
}
