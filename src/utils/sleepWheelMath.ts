/**
 * Чистая математика бесконечного циклического барабана выбора времени (120 Гц):
 * — 5 копий списка (центральная копия = 2) дают >= 2 полных оборота запаса в каждую сторону;
 * — строго синхронизированная геометрия: 5 видимых строк × 44px = 220px, padding = 88px;
 * — гарантированный pixel-perfect центр (scrollTop = vIdx * 44px → 0px смещения от середины).
 */

export const WHEEL_ITEM_HEIGHT = 44;
export const WHEEL_VISIBLE_ROWS = 5;
export const WHEEL_VIEWPORT_HEIGHT = WHEEL_ITEM_HEIGHT * WHEEL_VISIBLE_ROWS; // 220px
export const WHEEL_VERTICAL_PADDING = (WHEEL_VIEWPORT_HEIGHT - WHEEL_ITEM_HEIGHT) / 2; // 88px
export const WHEEL_COPIES = 5;
export const WHEEL_MID_COPY = 2;

/** Нормализует любой целочисленный индекс (включая отрицательный) в диапазон [0, cycleLen - 1] */
export function wrapCyclicIndex(index: number, cycleLen: number): number {
  if (cycleLen <= 0) return 0;
  return ((index % cycleLen) + cycleLen) % cycleLen;
}

/** Переводит логический индекс [0..cycleLen-1] в эквивалентный виртуальный индекс центральной копии */
export function toMiddleCopyIndex(
  logicalIndex: number,
  cycleLen: number,
  midCopy = WHEEL_MID_COPY,
): number {
  if (cycleLen <= 0) return 0;
  return midCopy * cycleLen + wrapCyclicIndex(logicalIndex, cycleLen);
}

/** Вычисляет ближайший виртуальный индекс к центру вьюпорта по текущему scrollTop (без чтения DOM-метрик) */
export function getCenteredVirtualIndex(
  scrollTop: number,
  totalCount: number,
  itemHeight = WHEEL_ITEM_HEIGHT,
): number {
  if (totalCount <= 1 || itemHeight <= 0) return 0;
  return Math.max(0, Math.min(totalCount - 1, Math.round(scrollTop / itemHeight)));
}

/** Проверяет, вышел ли виртуальный индекс за пределы центральной копии (нужна тихая рецентровка после остановки) */
export function isOutsideMiddleCopy(
  virtualIndex: number,
  cycleLen: number,
  midCopy = WHEEL_MID_COPY,
): boolean {
  if (cycleLen <= 0) return false;
  return Math.floor(virtualIndex / cycleLen) !== midCopy;
}

/**
 * Проверяет, приблизился ли скролл во время живого флинга к крайним копиям (0 или copies - 1),
 * и возвращает эквивалентный scrollTop в центральной копии с сохранением дробного субпиксельного остатка.
 * Возвращает null, если рецентровка прямо сейчас не требуется.
 */
export function getFlightRecenterScrollTop(
  scrollTop: number,
  cycleLen: number,
  itemHeight = WHEEL_ITEM_HEIGHT,
  copies = WHEEL_COPIES,
  midCopy = WHEEL_MID_COPY,
): number | null {
  if (cycleLen <= 0 || itemHeight <= 0 || copies < 3) return null;
  const cycleHeight = cycleLen * itemHeight;
  const minSafe = cycleHeight * 0.6;
  const maxSafe = cycleHeight * (copies - 1.6);
  if (scrollTop >= minSafe && scrollTop <= maxSafe) return null;

  const offsetInCycle = ((scrollTop % cycleHeight) + cycleHeight) % cycleHeight;
  return midCopy * cycleHeight + offsetInCycle;
}

/**
 * Возвращает ближайший к currentVirtualIndex виртуальный индекс, соответствующий targetLogicalIndex.
 * Используется для кратчайшего плавного докручивания по кольцу (например, 23 → 00 за +1 шаг, а не −23).
 */
export function findNearestVirtualIndex(
  currentVirtualIndex: number,
  targetLogicalIndex: number,
  cycleLen: number,
  copies = WHEEL_COPIES,
): number {
  if (cycleLen <= 0) return 0;
  const normTarget = wrapCyclicIndex(targetLogicalIndex, cycleLen);
  const totalCount = cycleLen * copies;
  let best = toMiddleCopyIndex(normTarget, cycleLen);
  let bestDist = Math.abs(best - currentVirtualIndex);

  for (let copy = 0; copy < copies; copy += 1) {
    const candidate = copy * cycleLen + normTarget;
    if (candidate < 0 || candidate >= totalCount) continue;
    const dist = Math.abs(candidate - currentVirtualIndex);
    if (dist < bestDist) {
      best = candidate;
      bestDist = dist;
    }
  }
  return best;
}

/** Формирует массив повторяющихся значений для виртуального кольцевого барабана */
export function buildCyclicWheelItems(
  baseItems: readonly number[],
  copies = WHEEL_COPIES,
): number[] {
  const result: number[] = [];
  for (let copy = 0; copy < copies; copy += 1) {
    for (let i = 0; i < baseItems.length; i += 1) {
      result.push(baseItems[i]);
    }
  }
  return result;
}
