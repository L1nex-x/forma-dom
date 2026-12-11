import { Capacitor } from '@capacitor/core';
import { CapacitorUpdater } from '@capgo/capacitor-updater';

export const APP_VERSION = '3.0.0';
const GITHUB_RELEASES_API = 'https://api.github.com/repos/L1nex-x/forma-dom/releases/latest';
const CACHE_KEY = 'forma_update_check_v1';
const CHECK_TTL_MS = 3 * 60 * 60 * 1000; // Не чаще раза в 3 часа автоматически

export interface AppUpdateInfo {
  version: string;
  tagName: string;
  title: string;
  notes: string;
  releaseUrl: string;
  apkUrl: string | null;
  otaZipUrl: string | null;
  publishedAt: string | null;
}

interface CachedCheck {
  checkedAtMs: number;
  latest: AppUpdateInfo | null;
}

interface GitHubAsset {
  name?: string;
  browser_download_url?: string;
}

interface GitHubReleaseResponse {
  tag_name?: string;
  name?: string;
  body?: string;
  html_url?: string;
  published_at?: string;
  assets?: GitHubAsset[];
}

function cleanVersion(tag: string): string {
  return tag.trim().replace(/^v/i, '').split('-')[0];
}

export function isNewerVersion(remote: string, current: string): boolean {
  const rParts = cleanVersion(remote)
    .split('.')
    .map((n) => Number.parseInt(n, 10) || 0);
  const cParts = cleanVersion(current)
    .split('.')
    .map((n) => Number.parseInt(n, 10) || 0);
  const len = Math.max(rParts.length, cParts.length, 3);
  for (let i = 0; i < len; i += 1) {
    const r = rParts[i] ?? 0;
    const c = cParts[i] ?? 0;
    if (r > c) return true;
    if (r < c) return false;
  }
  return false;
}

/** Обязательно вызывается при старте, чтобы Capgo подтвердил исправность текущего OTA-бандла */
export async function notifyNativeAppReady(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await CapacitorUpdater.notifyAppReady();
  } catch {
    // Безопасно игнорируем вне поддерживаемой среды
  }
}

/** Возвращает текущую активную версию (учитывая применённый OTA-бандл) */
export async function getRunningAppVersion(): Promise<string> {
  if (!Capacitor.isNativePlatform()) return APP_VERSION;
  try {
    const res = await CapacitorUpdater.current();
    if (res.bundle?.version && res.bundle.version !== 'builtin') {
      return cleanVersion(res.bundle.version);
    }
  } catch {
    // fallback
  }
  return APP_VERSION;
}

function readCache(): CachedCheck | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedCheck;
    if (typeof parsed?.checkedAtMs !== 'number') return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCache(data: CachedCheck): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(data));
  } catch {
    // ignore
  }
}

/**
 * Проверяет наличие свежего релиза в GitHub Releases.
 * При force=false уважает 3-часовой кэш и тихо выходит без ошибок в офлайне.
 */
export async function checkForAppUpdate(force = false): Promise<{
  update: AppUpdateInfo | null;
  currentVersion: string;
  fromCache: boolean;
  error?: string;
}> {
  const currentVersion = await getRunningAppVersion();

  if (!force) {
    const cached = readCache();
    if (cached && Date.now() - cached.checkedAtMs < CHECK_TTL_MS) {
      const stillNewer =
        cached.latest && isNewerVersion(cached.latest.version, currentVersion)
          ? cached.latest
          : null;
      return { update: stillNewer, currentVersion, fromCache: true };
    }
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      update: null,
      currentVersion,
      fromCache: false,
      error: force ? 'Нет подключения к интернету.' : undefined,
    };
  }

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 7000);
    const resp = await fetch(GITHUB_RELEASES_API, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller.signal,
    });
    window.clearTimeout(timer);

    if (!resp.ok) {
      return {
        update: null,
        currentVersion,
        fromCache: false,
        error: force ? `GitHub ответил кодом ${resp.status}.` : undefined,
      };
    }

    const json = (await resp.json()) as GitHubReleaseResponse;
    const tag = json.tag_name ?? '';
    const version = cleanVersion(tag);
    if (!version) {
      return { update: null, currentVersion, fromCache: false };
    }

    const assets = Array.isArray(json.assets) ? json.assets : [];
    const apkAsset = assets.find((a) => a.name?.toLowerCase().endsWith('.apk'));
    const zipAsset = assets.find(
      (a) => a.name?.toLowerCase().endsWith('.zip') && a.name?.toLowerCase().includes('forma-web'),
    );

    const latest: AppUpdateInfo = {
      version,
      tagName: tag,
      title: json.name || `Форма v${version}`,
      notes: (json.body || 'Улучшения интерфейса, стабильности и производительности.').trim(),
      releaseUrl: json.html_url || 'https://github.com/L1nex-x/forma-dom/releases/latest',
      apkUrl: apkAsset?.browser_download_url ?? null,
      otaZipUrl: zipAsset?.browser_download_url ?? null,
      publishedAt: json.published_at ?? null,
    };

    writeCache({ checkedAtMs: Date.now(), latest });

    const update = isNewerVersion(latest.version, currentVersion) ? latest : null;
    return { update, currentVersion, fromCache: false };
  } catch {
    return {
      update: null,
      currentVersion,
      fromCache: false,
      error: force ? 'Не удалось связаться с GitHub. Попробуй позже.' : undefined,
    };
  }
}

/**
 * Скачивает веб-бандл через @capgo/capacitor-updater и сразу применяет обновление
 * без скачивания APK и без окна Google Play Защиты.
 */
export async function installOtaUpdate(
  update: AppUpdateInfo,
  onProgress?: (percent: number) => void,
): Promise<{ ok: boolean; error?: string }> {
  if (!Capacitor.isNativePlatform() || !update.otaZipUrl) {
    return { ok: false, error: 'Мгновенное OTA-обновление доступно только в Android-приложении.' };
  }

  let listener: { remove: () => Promise<void> } | null = null;
  try {
    if (onProgress) {
      listener = await CapacitorUpdater.addListener('updaterEvent', (event) => {
        if (event.type === 'download') {
          onProgress(Math.max(0, Math.min(100, Math.round(event.data.percent))));
        }
      });
    }

    const bundle = await CapacitorUpdater.download({
      url: update.otaZipUrl,
      version: update.version,
    });

    onProgress?.(100);
    if (listener) {
      await listener.remove();
      listener = null;
    }

    // Применяем бандл — WebView мгновенно перезагрузится на новую версию
    await CapacitorUpdater.set({ id: bundle.id });
    return { ok: true };
  } catch {
    if (listener) {
      try {
        await listener.remove();
      } catch {
        // ignore
      }
    }
    return {
      ok: false,
      error: 'Не удалось применить OTA-обновление. Можно скачать APK напрямую ниже.',
    };
  }
}
