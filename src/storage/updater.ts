import { Capacitor } from '@capacitor/core';
import { CapacitorUpdater } from '@capgo/capacitor-updater';

export const APP_VERSION = '4.1.0';

/** Прямой канал OTA на GitHub Pages — HTTP 200 без 302-редиректов и без rate-limit GitHub API */
export const OTA_MANIFEST_URL = 'https://l1nex-x.github.io/forma-dom/ota/manifest.json';
const GITHUB_RELEASES_API = 'https://api.github.com/repos/L1nex-x/forma-dom/releases/latest';
const CACHE_KEY = 'forma_update_check_v2';
const CHECK_TTL_MS = 3 * 60 * 60 * 1000; // Не чаще раза в 3 часа автоматически

export type OtaInstallStage = 'downloading' | 'extracting' | 'applying';

export interface AppUpdateInfo {
  version: string;
  tagName: string;
  title: string;
  notes: string;
  releaseUrl: string;
  apkUrl: string | null;
  otaZipUrl: string | null;
  /** 64-символьный hex SHA-256 архива — обязателен для Capgo Updater v9! */
  otaSha256: string | null;
  source: 'pages' | 'github-release';
  publishedAt: string | null;
}

interface CachedCheck {
  checkedAtMs: number;
  latest: AppUpdateInfo | null;
}

interface PagesOtaManifest {
  version?: string;
  url?: string;
  sha256?: string;
  notes?: string;
  apkUrl?: string;
  releaseUrl?: string;
  publishedAt?: string;
}

interface GitHubAsset {
  name?: string;
  browser_download_url?: string;
  digest?: string;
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

function normalizeSha256(raw?: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw
    .trim()
    .replace(/^sha256:/i, '')
    .toLowerCase();
  return /^[a-f0-9]{64}$/.test(cleaned) ? cleaned : null;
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
      const bundleVer = cleanVersion(res.bundle.version);
      // Если нативный APK новее старого кэша — показываем нативную версию
      return isNewerVersion(bundleVer, APP_VERSION) ? bundleVer : APP_VERSION;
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

async function fetchJsonWithTimeout<T>(
  url: string,
  headers?: Record<string, string>,
  timeoutMs = 7000,
): Promise<{ ok: boolean; status: number; data?: T }> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      cache: 'no-store',
      headers,
      signal: controller.signal,
    });
    if (!resp.ok) {
      return { ok: false, status: resp.status };
    }
    const data = (await resp.json()) as T;
    return { ok: true, status: resp.status, data };
  } finally {
    window.clearTimeout(timer);
  }
}

async function fetchFromPagesManifest(): Promise<AppUpdateInfo | null> {
  const res = await fetchJsonWithTimeout<PagesOtaManifest>(
    `${OTA_MANIFEST_URL}?t=${Date.now()}`,
    { Accept: 'application/json' },
    6500,
  );
  if (!res.ok || !res.data?.version) return null;

  const version = cleanVersion(res.data.version);
  if (!version) return null;

  const sha256 = normalizeSha256(res.data.sha256);
  const url =
    typeof res.data.url === 'string' && res.data.url.startsWith('https://') ? res.data.url : null;

  return {
    version,
    tagName: `v${version}`,
    title: `Форма v${version}`,
    notes: (res.data.notes || 'Обновление интерфейса, стабильности и производительности.').trim(),
    releaseUrl:
      res.data.releaseUrl || `https://github.com/L1nex-x/forma-dom/releases/tag/v${version}`,
    apkUrl:
      res.data.apkUrl ||
      `https://github.com/L1nex-x/forma-dom/releases/download/v${version}/Forma-v${version}.apk`,
    otaZipUrl: url,
    otaSha256: sha256,
    source: 'pages',
    publishedAt: res.data.publishedAt ?? null,
  };
}

async function fetchFromGitHubReleases(): Promise<{ info: AppUpdateInfo | null; status?: number }> {
  const res = await fetchJsonWithTimeout<GitHubReleaseResponse>(
    GITHUB_RELEASES_API,
    { Accept: 'application/vnd.github+json' },
    7000,
  );
  if (!res.ok || !res.data) return { info: null, status: res.status };

  const json = res.data;
  const tag = json.tag_name ?? '';
  const version = cleanVersion(tag);
  if (!version) return { info: null };

  const assets = Array.isArray(json.assets) ? json.assets : [];
  const apkAsset = assets.find((a) => a.name?.toLowerCase().endsWith('.apk'));
  const zipAsset = assets.find(
    (a) => a.name?.toLowerCase().endsWith('.zip') && a.name?.toLowerCase().includes('forma-web'),
  );

  return {
    info: {
      version,
      tagName: tag,
      title: json.name || `Форма v${version}`,
      notes: (json.body || 'Улучшения интерфейса, стабильности и производительности.').trim(),
      releaseUrl: json.html_url || 'https://github.com/L1nex-x/forma-dom/releases/latest',
      apkUrl: apkAsset?.browser_download_url ?? null,
      otaZipUrl: zipAsset?.browser_download_url ?? null,
      otaSha256: normalizeSha256(zipAsset?.digest),
      source: 'github-release',
      publishedAt: json.published_at ?? null,
    },
  };
}

/**
 * Проверяет наличие свежего обновления:
 * 1) сначала прямой манифест GitHub Pages (`ota/manifest.json` с SHA-256 и без rate-limit);
 * 2) резервно — GitHub Releases API (с извлечением SHA-256 из `asset.digest`).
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
    let latest: AppUpdateInfo | null = null;
    try {
      latest = await fetchFromPagesManifest();
    } catch {
      latest = null;
    }

    if (!latest) {
      const gh = await fetchFromGitHubReleases();
      if (gh.info) {
        latest = gh.info;
      } else if (force && gh.status) {
        return {
          update: null,
          currentVersion,
          fromCache: false,
          error: `Сервер обновлений ответил кодом ${gh.status}.`,
        };
      }
    }

    if (!latest) {
      return {
        update: null,
        currentVersion,
        fromCache: false,
        error: force ? 'Не удалось получить манифест обновлений.' : undefined,
      };
    }

    writeCache({ checkedAtMs: Date.now(), latest });

    const update = isNewerVersion(latest.version, currentVersion) ? latest : null;
    return { update, currentVersion, fromCache: false };
  } catch (err) {
    const details = err instanceof Error ? err.message : String(err);
    return {
      update: null,
      currentVersion,
      fromCache: false,
      error: force ? `Не удалось проверить обновления (${details}).` : undefined,
    };
  }
}

function extractErrorDetails(err: unknown): string {
  if (!err) return 'Неизвестная ошибка';
  if (typeof err === 'string') return err;
  if (err instanceof Error) {
    const extra = err as Error & { code?: string; data?: unknown };
    const codePart = extra.code ? `[${extra.code}] ` : '';
    return `${codePart}${err.message}`;
  }
  if (typeof err === 'object') {
    const obj = err as Record<string, unknown>;
    const code = typeof obj.code === 'string' ? `[${obj.code}] ` : '';
    const msg =
      typeof obj.message === 'string'
        ? obj.message
        : typeof obj.errorMessage === 'string'
          ? obj.errorMessage
          : JSON.stringify(obj);
    return `${code}${msg}`;
  }
  return String(err);
}

/**
 * Скачивает веб-бандл через @capgo/capacitor-updater@9 с обязательной проверкой SHA-256
 * и применяет обновление без скачивания APK и без окна Google Play Защиты.
 */
export async function installOtaUpdate(
  update: AppUpdateInfo,
  onProgress?: (percent: number, stage: OtaInstallStage) => void,
): Promise<{ ok: boolean; error?: string; technicalDetails?: string }> {
  if (!Capacitor.isNativePlatform()) {
    return { ok: false, error: 'Мгновенное OTA-обновление доступно только в Android-приложении.' };
  }
  if (!update.otaZipUrl) {
    return {
      ok: false,
      error: 'В этом релизе нет OTA-архива — установи APK напрямую ниже.',
      technicalDetails: 'otaZipUrl is null',
    };
  }
  if (!update.otaSha256) {
    return {
      ok: false,
      error: 'В манифесте отсутствует контрольная сумма SHA-256 — установи APK ниже.',
      technicalDetails: `Missing SHA-256 for ${update.otaZipUrl}`,
    };
  }

  let listener: { remove: () => Promise<void> } | null = null;
  let lastNativeFailure: string | null = null;

  try {
    listener = await CapacitorUpdater.addListener('updaterEvent', (event) => {
      if (event.type === 'download') {
        const pct = Math.max(0, Math.min(100, Math.round(event.data.percent)));
        const stage: OtaInstallStage =
          pct < 71 ? 'downloading' : pct < 96 ? 'extracting' : 'applying';
        onProgress?.(pct, stage);
      } else if (event.type === 'downloadFailed') {
        lastNativeFailure = `downloadFailed (v${event.data?.version ?? update.version})`;
      }
    });

    onProgress?.(5, 'downloading');

    const bundle = await CapacitorUpdater.download({
      url: update.otaZipUrl,
      version: update.version,
      checksum: update.otaSha256,
    });

    onProgress?.(98, 'applying');

    if (listener) {
      await listener.remove();
      listener = null;
    }

    // Применяем бандл — WebView мгновенно перезагрузится на новую версию
    await CapacitorUpdater.set({ id: bundle.id });
    return { ok: true };
  } catch (err) {
    if (listener) {
      try {
        await listener.remove();
      } catch {
        // ignore
      }
    }
    const details = extractErrorDetails(err);
    const fullDetails = [
      details,
      lastNativeFailure ? `Event: ${lastNativeFailure}` : null,
      `Source: ${update.source} (${update.otaZipUrl})`,
      `Version: ${update.version}`,
    ]
      .filter(Boolean)
      .join('\n');

    return {
      ok: false,
      error: 'Не удалось применить OTA-обновление. Можно скачать APK напрямую ниже.',
      technicalDetails: fullDetails,
    };
  }
}
