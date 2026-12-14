import type { ProgressPhotoMeta, ProgressPhotoPose } from '../types/app';

const DB_NAME = 'forma_private_photos_v1';
const DB_VERSION = 1;
const STORE_NAME = 'photos';

export interface StoredProgressPhoto extends ProgressPhotoMeta {
  blob: Blob;
}

function isIndexedDbAvailable(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openPhotoDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isIndexedDbAvailable()) {
      reject(new Error('IndexedDB недоступен в этом браузере'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('by_pose', 'pose', { unique: false });
        store.createIndex('by_date', 'dateKey', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(req.error ?? new Error('Не удалось открыть локальное хранилище фото'));
  });
}

/** Возвращает все сохранённые приватные фото прогресса (отсортированы от старых к новым) */
export async function listProgressPhotos(): Promise<StoredProgressPhoto[]> {
  if (!isIndexedDbAvailable()) return [];
  const db = await openPhotoDb();
  try {
    return await new Promise<StoredProgressPhoto[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const raw = (req.result ?? []) as StoredProgressPhoto[];
        const valid = raw.filter(
          (item) =>
            item &&
            typeof item.id === 'string' &&
            typeof item.dateKey === 'string' &&
            item.blob instanceof Blob,
        );
        valid.sort((a, b) => {
          const cmp = a.dateKey.localeCompare(b.dateKey);
          return cmp !== 0 ? cmp : a.createdAt.localeCompare(b.createdAt);
        });
        resolve(valid);
      };
      req.onerror = () => reject(req.error ?? new Error('Ошибка чтения фото'));
    });
  } finally {
    db.close();
  }
}

/** Быстрый подсчёт количества сохранённых фото прогресса без загрузки Blob в память */
export async function getProgressPhotoCount(): Promise<number> {
  if (!isIndexedDbAvailable()) return 0;
  try {
    const db = await openPhotoDb();
    try {
      return await new Promise<number>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).count();
        req.onsuccess = () => resolve(typeof req.result === 'number' ? req.result : 0);
        req.onerror = () => resolve(0);
      });
    } finally {
      db.close();
    }
  } catch {
    return 0;
  }
}

/** Сохраняет сжатый JPEG в IndexedDB (100% локально на устройстве, вне localStorage) */
export async function saveProgressPhoto(input: {
  blob: Blob;
  dateKey: string;
  pose: ProgressPhotoPose;
  weightKg?: number;
  width?: number;
  height?: number;
}): Promise<StoredProgressPhoto> {
  const db = await openPhotoDb();
  const record: StoredProgressPhoto = {
    id: `photo-${input.pose}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    dateKey: input.dateKey,
    pose: input.pose,
    weightKg: input.weightKg,
    createdAt: new Date().toISOString(),
    width: input.width,
    height: input.height,
    sizeBytes: input.blob.size,
    blob: input.blob,
  };

  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Не удалось сохранить фото'));
    });
    return record;
  } finally {
    db.close();
  }
}

/** Удаляет конкретное фото прогресса из IndexedDB */
export async function deleteProgressPhoto(id: string): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  const db = await openPhotoDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Не удалось удалить фото'));
    });
  } finally {
    db.close();
  }
}

/**
 * Сжимает кадр с камеры (<video>) или выбранный файл (File) в аккуратный JPEG ≤ 1280px (~120–240 КБ).
 * Освобождает промежуточный Canvas и Object URL сразу после экспорта.
 */
export async function compressToProgressJpeg(
  source: HTMLVideoElement | File,
  options: { maxDim?: number; quality?: number; mirrorX?: boolean } = {},
): Promise<{ blob: Blob; width: number; height: number }> {
  const maxDim = options.maxDim ?? 1280;
  const quality = options.quality ?? 0.82;

  let drawSource: CanvasImageSource;
  let srcW = 0;
  let srcH = 0;
  let tempUrl: string | null = null;

  if (source instanceof File) {
    tempUrl = URL.createObjectURL(source);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Не удалось прочитать изображение'));
      el.src = tempUrl as string;
    });
    drawSource = img;
    srcW = img.naturalWidth || img.width;
    srcH = img.naturalHeight || img.height;
  } else {
    drawSource = source;
    srcW = source.videoWidth || 720;
    srcH = source.videoHeight || 960;
  }

  try {
    const scale = Math.min(1, maxDim / Math.max(1, srcW, srcH));
    const targetW = Math.max(1, Math.round(srcW * scale));
    const targetH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D недоступен');
    }

    if (options.mirrorX) {
      ctx.translate(targetW, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(drawSource, 0, 0, targetW, targetH);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => {
          if (b) resolve(b);
          else reject(new Error('Не удалось сжать изображение'));
        },
        'image/jpeg',
        quality,
      );
    });

    // Освобождаем GPU/RAM буфер временного canvas немедленно
    canvas.width = 0;
    canvas.height = 0;

    return { blob, width: targetW, height: targetH };
  } finally {
    if (tempUrl) {
      URL.revokeObjectURL(tempUrl);
    }
  }
}
