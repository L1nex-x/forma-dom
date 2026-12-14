import { Activity, Clock } from 'lucide-react';
import { memo, useMemo, useState } from 'react';
import { formatShortDate } from '../../utils/dates';
import {
  ANATOMY_ZONE_ORDER,
  type AnatomyZoneId,
  type AnatomyZoneStat,
} from '../../utils/muscleMapStats';

type MapMode = 'volume' | 'recovery';

interface MuscleMapCardProps {
  stats: Record<AnatomyZoneId, AnatomyZoneStat>;
}

/**
 * Вычисляет заливку мышцы строго через CSS-переменные текущей темы и RGB-акцента
 * (4 ступени интенсивности в режиме «Объём», семантика готовности в режиме «Восстановление»).
 */
function getZoneFill(stat: AnatomyZoneStat, mode: MapMode): string {
  if (mode === 'volume') {
    switch (stat.volumeLevel) {
      case 0:
        return 'var(--bg-surface-raised)';
      case 1:
        return 'color-mix(in srgb, var(--accent) 28%, var(--bg-surface-raised))';
      case 2:
        return 'color-mix(in srgb, var(--accent) 52%, var(--bg-surface-raised))';
      case 3:
        return 'color-mix(in srgb, var(--accent) 76%, var(--bg-surface-raised))';
      case 4:
        return 'var(--accent)';
    }
  }
  switch (stat.recoveryStatus) {
    case 'loaded':
      return 'color-mix(in srgb, var(--accent) 88%, var(--bg-surface-raised))';
    case 'recovering':
      return 'color-mix(in srgb, var(--accent) 42%, var(--bg-surface-raised))';
    case 'fresh':
      return 'color-mix(in srgb, var(--sage) 34%, var(--bg-surface-raised))';
  }
}

function formatLastTrained(stat: AnatomyZoneStat): string {
  if (stat.daysSinceTrained === null || !stat.lastTrainedDateKey) return 'ещё не тренировалась';
  if (stat.daysSinceTrained === 0) return 'сегодня';
  if (stat.daysSinceTrained === 1) return 'вчера';
  if (stat.daysSinceTrained <= 6) return `${stat.daysSinceTrained} дн. назад`;
  return formatShortDate(stat.lastTrainedDateKey);
}

/**
 * Интерактивная анатомическая SVG-карта мышц (спереди + сзади рядом) в стиле Hevy / Fitbod:
 * — 10 кликабельных мышечных зон;
 * — 2 режима: «Объём · 7 дн» и «Восстановление»;
 * — 100% на CSS-переменных темы и RGB-акцента, 0 сторонних библиотек, 120 Гц.
 */
export const MuscleMapCard = memo(function MuscleMapCard({ stats }: MuscleMapCardProps) {
  const [mode, setMode] = useState<MapMode>('volume');

  const defaultSelected = useMemo<AnatomyZoneId>(() => {
    const mostLoaded = [...ANATOMY_ZONE_ORDER].sort((a, b) => stats[b].sets7d - stats[a].sets7d)[0];
    return stats[mostLoaded]?.sets7d > 0 ? mostLoaded : 'chest';
  }, [stats]);

  const [selectedZone, setSelectedZone] = useState<AnatomyZoneId>(defaultSelected);
  const current = stats[selectedZone] ?? stats.chest;

  const zoneProps = (zoneId: AnatomyZoneId) => {
    const stat = stats[zoneId];
    const isSel = selectedZone === zoneId;
    return {
      fill: getZoneFill(stat, mode),
      stroke: isSel ? 'var(--accent-bright)' : 'var(--bg-surface)',
      strokeWidth: isSel ? 1.8 : 0.9,
      className: 'cursor-pointer transition-opacity duration-150 hover:opacity-90',
      role: 'button' as const,
      tabIndex: 0,
      'aria-label': `${stat.label}: ${stat.sets7d} подходов, ${stat.recoveryLabel}`,
      'aria-pressed': isSel,
      onClick: () => setSelectedZone(zoneId),
      onKeyDown: (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          setSelectedZone(zoneId);
        }
      },
    };
  };

  return (
    <section className="card-contain space-y-3.5 border-t border-line pt-5">
      {/* Шапка + переключатель 2 режимов */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-accent-bright" />
          <h2 className="font-display text-lg font-extrabold text-ink">Карта мышц</h2>
        </div>

        <div
          className="inline-flex rounded-full bg-surface p-0.5"
          role="tablist"
          aria-label="Режим карты мышц"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'volume'}
            onClick={() => setMode('volume')}
            className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold transition-transform duration-100 active:scale-[0.96] ${
              mode === 'volume' ? 'bg-accent text-accent-on' : 'text-ink-muted hover:text-ink'
            }`}
          >
            Объём · 7 дн
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'recovery'}
            onClick={() => setMode('recovery')}
            className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold transition-transform duration-100 active:scale-[0.96] ${
              mode === 'recovery' ? 'bg-accent text-accent-on' : 'text-ink-muted hover:text-ink'
            }`}
          >
            Восстановление
          </button>
        </div>
      </div>

      {/* Векторные силуэты: Спереди и Сзади рядом */}
      <div className="rounded-[24px] bg-surface px-3 pt-4 pb-3.5">
        <div className="grid grid-cols-2 gap-2">
          {/* ==================== ВИД СПЕРЕДИ ==================== */}
          <div className="flex flex-col items-center">
            <svg
              viewBox="0 0 140 245"
              className="h-56 w-full max-w-[148px] select-none"
              role="img"
              aria-label="Анатомическая карта мышц спереди"
            >
              {/* Базовый силуэт головы, шеи, кистей и стоп */}
              <g fill="var(--bg-surface-raised)" opacity="0.65">
                <ellipse cx="70" cy="20" rx="11.5" ry="13.5" />
                <rect x="64" y="32" width="12" height="10" rx="4" />
                {/* Предплечья и кисти */}
                <path d="M26 98 L35 98 L31 128 L23 128 Z" />
                <path d="M105 98 L114 98 L117 128 L109 128 Z" />
                <ellipse cx="26" cy="134" rx="4.5" ry="6" />
                <ellipse cx="114" cy="134" rx="4.5" ry="6" />
                {/* Колени и голени (перед) */}
                <path d="M49 177 L64 177 L61 224 L51 224 Z" />
                <path d="M76 177 L91 177 L89 224 L79 224 Z" />
                <ellipse cx="55" cy="231" rx="7" ry="4.5" />
                <ellipse cx="85" cy="231" rx="7" ry="4.5" />
                {/* Бёдра-связка */}
                <path d="M51 117 L89 117 L86 130 L54 130 Z" />
              </g>

              {/* Трапеции (передняя кромка шеи) */}
              <g {...zoneProps('upperBack')}>
                <path d="M62 38 L50 45 L62 47 Z" />
                <path d="M78 38 L90 45 L78 47 Z" />
              </g>

              {/* Плечи (дельты) */}
              <g {...zoneProps('shoulders')}>
                <path d="M46 46 C37 47 32 54 32 65 C36 67 42 66 46 61 Z" />
                <path d="M94 46 C103 47 108 54 108 65 C104 67 98 66 94 61 Z" />
              </g>

              {/* Грудь */}
              <g {...zoneProps('chest')}>
                <path d="M47 48 C56 46 64 48 69 52 L69 72 C61 74 51 72 46 66 Z" />
                <path d="M93 48 C84 46 76 48 71 52 L71 72 C79 74 89 72 94 66 Z" />
              </g>

              {/* Бицепсы */}
              <g {...zoneProps('biceps')}>
                <path d="M33 67 C30 78 29 88 28 97 L38 97 C40 87 42 77 44 68 Z" />
                <path d="M107 67 C110 78 111 88 112 97 L102 97 C100 87 98 77 96 68 Z" />
              </g>

              {/* Пресс и кор */}
              <g {...zoneProps('core')}>
                <path d="M51 74 C60 76 80 76 89 74 L86 116 C78 120 62 120 54 116 Z" />
              </g>

              {/* Квадрицепсы */}
              <g {...zoneProps('quads')}>
                <path d="M51 124 C45 142 46 161 50 176 L65 176 C67 159 68 142 67 126 Z" />
                <path d="M89 124 C95 142 94 161 90 176 L75 176 C73 159 72 142 73 126 Z" />
              </g>

              {/* Внутренняя кромка икр видна и спереди */}
              <g {...zoneProps('calves')}>
                <path d="M49 184 C47 196 48 208 51 218 L55 218 C54 206 54 194 54 184 Z" />
                <path d="M91 184 C93 196 92 208 89 218 L85 218 C86 206 86 194 86 184 Z" />
              </g>
            </svg>
            <span className="mt-1 text-[11px] font-bold text-ink-subtle">Спереди</span>
          </div>

          {/* ==================== ВИД СЗАДИ ==================== */}
          <div className="flex flex-col items-center">
            <svg
              viewBox="0 0 140 245"
              className="h-56 w-full max-w-[148px] select-none"
              role="img"
              aria-label="Анатомическая карта мышц сзади"
            >
              {/* Базовый силуэт головы, предплечий, кистей и пяток */}
              <g fill="var(--bg-surface-raised)" opacity="0.65">
                <ellipse cx="70" cy="20" rx="11.5" ry="13.5" />
                <rect x="64" y="32" width="12" height="10" rx="4" />
                <path d="M26 98 L35 98 L31 128 L23 128 Z" />
                <path d="M105 98 L114 98 L117 128 L109 128 Z" />
                <ellipse cx="26" cy="134" rx="4.5" ry="6" />
                <ellipse cx="114" cy="134" rx="4.5" ry="6" />
                {/* Поясница-связка */}
                <path d="M55 96 L85 96 L87 112 L53 112 Z" />
                {/* Ахилл и стопы */}
                <path d="M53 216 L60 216 L59 229 L52 229 Z" />
                <path d="M80 216 L87 216 L88 229 L81 229 Z" />
                <ellipse cx="55.5" cy="232" rx="6.5" ry="4" />
                <ellipse cx="84.5" cy="232" rx="6.5" ry="4" />
              </g>

              {/* Верх спины и трапеции */}
              <g {...zoneProps('upperBack')}>
                <path d="M62 39 L78 39 L91 49 L83 74 L70 81 L57 74 L49 49 Z" />
              </g>

              {/* Задние плечи */}
              <g {...zoneProps('shoulders')}>
                <path d="M47 47 C38 48 32 55 32 66 C36 68 43 66 47 61 Z" />
                <path d="M93 47 C102 48 108 55 108 66 C104 68 97 66 93 61 Z" />
              </g>

              {/* Широчайшие (крылья спины) */}
              <g {...zoneProps('lats')}>
                <path d="M47 63 C46 77 50 91 56 101 L69 97 L69 82 L56 75 Z" />
                <path d="M93 63 C94 77 90 91 84 101 L71 97 L71 82 L84 75 Z" />
              </g>

              {/* Трицепсы */}
              <g {...zoneProps('triceps')}>
                <path d="M33 67 C30 78 29 88 28 97 L39 97 C41 87 43 77 44 68 Z" />
                <path d="M107 67 C110 78 111 88 112 97 L101 97 C99 87 97 77 96 68 Z" />
              </g>

              {/* Ягодицы и бицепс бедра */}
              <g {...zoneProps('glutesHams')}>
                <path d="M51 112 C46 122 46 134 52 141 C58 144 65 143 69 138 L69 113 Z" />
                <path d="M89 112 C94 122 94 134 88 141 C82 144 75 143 71 138 L71 113 Z" />
                <path d="M50 142 C47 154 48 166 51 177 L65 177 C67 165 68 152 67 142 Z" />
                <path d="M90 142 C93 154 92 166 89 177 L75 177 C73 165 72 152 73 142 Z" />
              </g>

              {/* Икры (полные сзади) */}
              <g {...zoneProps('calves')}>
                <path d="M50 180 C46 193 48 207 52 218 L61 218 C64 205 64 192 63 180 Z" />
                <path d="M90 180 C94 193 92 207 88 218 L79 218 C76 205 76 192 77 180 Z" />
              </g>
            </svg>
            <span className="mt-1 text-[11px] font-bold text-ink-subtle">Сзади</span>
          </div>
        </div>

        {/* Компактная легенда интенсивности */}
        <div className="mt-3 flex items-center justify-center gap-3 text-[10.5px] font-semibold text-ink-muted">
          {mode === 'volume' ? (
            <>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-surface-raised" />0
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{
                    backgroundColor:
                      'color-mix(in srgb, var(--accent) 40%, var(--bg-surface-raised))',
                  }}
                />
                Средне
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-accent" />
                Макс. объём
              </span>
            </>
          ) : (
            <>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{
                    backgroundColor:
                      'color-mix(in srgb, var(--sage) 45%, var(--bg-surface-raised))',
                  }}
                />
                Свежая
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{
                    backgroundColor:
                      'color-mix(in srgb, var(--accent) 46%, var(--bg-surface-raised))',
                  }}
                />
                Восстан.
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-accent" />
                Нагрузка
              </span>
            </>
          )}
        </div>

        {/* Быстрая лента чипов 10 мышечных зон */}
        <div className="no-scrollbar mt-3 flex snap-x snap-proximity gap-1.5 overflow-x-auto pb-0.5">
          {ANATOMY_ZONE_ORDER.map((id) => {
            const st = stats[id];
            const active = selectedZone === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSelectedZone(id)}
                className={`shrink-0 snap-start rounded-full px-2.5 py-1 text-[11px] font-bold transition-transform duration-100 active:scale-[0.95] ${
                  active
                    ? 'bg-accent text-accent-on'
                    : 'bg-surface-raised text-ink-muted hover:text-ink'
                }`}
              >
                {st.shortLabel}
                {st.sets7d > 0 && (
                  <span className="ml-1 font-mono text-[10px] opacity-85 tabular-nums">
                    {st.sets7d}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Живая сводка по выбранной мышечной группе */}
        <div className="mt-3 rounded-2xl bg-surface-raised/65 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-extrabold text-ink">{current.label}</p>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold ${
                current.recoveryStatus === 'fresh'
                  ? 'bg-sage-soft text-sage'
                  : current.recoveryStatus === 'recovering'
                    ? 'bg-accent-soft text-accent-bright'
                    : 'bg-accent text-accent-on'
              }`}
            >
              {current.recoveryLabel}
            </span>
          </div>

          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11.5px] text-ink-muted tabular-nums">
            <span>
              За 7 дн: <strong className="font-extrabold text-ink">{current.sets7d} подх.</strong>
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3 text-ink-subtle" />
              {formatLastTrained(current)}
            </span>
          </div>

          {current.recentExercises.length > 0 ? (
            <ul className="mt-2 space-y-1 border-t border-line pt-2 text-[11.5px]">
              {current.recentExercises.map((ex) => (
                <li
                  key={`${ex.exerciseId}-${ex.dateKey}`}
                  className="flex items-center justify-between gap-2"
                >
                  <span className="min-w-0 truncate font-semibold text-ink">{ex.name}</span>
                  <span className="shrink-0 font-mono text-[11px] font-bold text-ink-muted tabular-nums">
                    {ex.setsSummary} · {formatShortDate(ex.dateKey)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 border-t border-line pt-2 text-[11px] text-ink-subtle">
              Пока нет записанных подходов на эту зону.
            </p>
          )}
        </div>
      </div>
    </section>
  );
});
