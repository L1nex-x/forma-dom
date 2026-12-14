import { Plus, Ruler, Trash2 } from 'lucide-react';
import { memo, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import type { BodyMeasurementEntry } from '../../types/app';
import { formatShortDate } from '../../utils/dates';

type MetricKey = keyof Pick<
  BodyMeasurementEntry,
  'chestCm' | 'shouldersCm' | 'bicepsCm' | 'waistCm' | 'thighCm' | 'calfCm'
>;

interface MetricDef {
  key: MetricKey;
  label: string;
  shortLabel: string;
  placeholder: string;
}

const METRICS: MetricDef[] = [
  { key: 'chestCm', label: 'Грудь', shortLabel: 'Грд', placeholder: '92' },
  { key: 'shouldersCm', label: 'Плечи', shortLabel: 'Плч', placeholder: '112' },
  { key: 'bicepsCm', label: 'Бицепс', shortLabel: 'Биц', placeholder: '32.5' },
  { key: 'waistCm', label: 'Талия', shortLabel: 'Тал', placeholder: '74' },
  { key: 'thighCm', label: 'Бедро', shortLabel: 'Бед', placeholder: '53' },
  { key: 'calfCm', label: 'Икра', shortLabel: 'Икр', placeholder: '36' },
];

/**
 * Замеры тела v4.5:
 * — 6 зон: Грудь, Плечи, Бицепс, Талия, Бедро, Икра (можно заполнять выборочно);
 * — дельта к прошлому замеру по каждой зоне;
 * — переключаемый векторный мини-график динамики по выбранной зоне (120 Гц, 0 библиотек).
 */
export const BodyMeasurementsCard = memo(function BodyMeasurementsCard() {
  const { state, todayKey, addBodyMeasurement, removeBodyMeasurement } = useApp();
  const [formOpen, setFormOpen] = useState(false);
  const [selectedMetric, setSelectedMetric] = useState<MetricKey>('bicepsCm');

  const [values, setValues] = useState<Record<MetricKey, string>>({
    chestCm: '',
    shouldersCm: '',
    bicepsCm: '',
    waistCm: '',
    thighCm: '',
    calfCm: '',
  });

  const list = state.bodyMeasurements;

  // Для каждой зоны находим последний и предпоследний замер (независимо от того, были ли пропуски полей)
  const metricStats = useMemo(() => {
    const map = {} as Record<
      MetricKey,
      {
        latest?: number;
        latestDate?: string;
        prev?: number;
        delta: number | null;
        series: { dateKey: string; val: number }[];
      }
    >;

    for (const m of METRICS) {
      const series: { dateKey: string; val: number }[] = [];
      for (const entry of list) {
        const v = entry[m.key];
        if (typeof v === 'number' && Number.isFinite(v)) {
          series.push({ dateKey: entry.dateKey, val: v });
        }
      }
      const last = series[series.length - 1];
      const prev = series.length >= 2 ? series[series.length - 2] : undefined;
      map[m.key] = {
        latest: last?.val,
        latestDate: last?.dateKey,
        prev: prev?.val,
        delta: last && prev ? Math.round((last.val - prev.val) * 10) / 10 : null,
        series,
      };
    }
    return map;
  }, [list]);

  // Автовыбор первой зоны с данными, если текущая пуста
  const activeMetric: MetricKey = useMemo(() => {
    if (metricStats[selectedMetric].series.length > 0) return selectedMetric;
    const withData = METRICS.find((m) => metricStats[m.key].series.length > 0);
    return withData ? withData.key : selectedMetric;
  }, [selectedMetric, metricStats]);

  const activeSeries = metricStats[activeMetric].series;
  const activeDef = METRICS.find((m) => m.key === activeMetric) ?? METRICS[0];

  const miniChart = useMemo(() => {
    if (activeSeries.length < 2) return null;
    const pts = activeSeries.slice(-10);
    const W = 280;
    const H = 82;
    const padX = 14;
    const padY = 14;
    const vals = pts.map((p) => p.val);
    const minV = Math.min(...vals);
    const maxV = Math.max(...vals);
    const span = Math.max(0.5, maxV - minV);

    const coords = pts.map((p, idx) => ({
      x: padX + (idx / (pts.length - 1)) * (W - padX * 2),
      y: H - padY - ((p.val - minV) / span) * (H - padY * 2),
      val: p.val,
      dateKey: p.dateKey,
    }));

    const line = coords
      .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(' ');
    const area = `${line} L ${coords[coords.length - 1].x.toFixed(1)} ${(H - 4).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(H - 4).toFixed(1)} Z`;

    return { W, H, coords, line, area, minV, maxV, first: pts[0], last: pts[pts.length - 1] };
  }, [activeSeries]);

  const parseOpt = (raw: string): number | undefined => {
    const val = Number.parseFloat(raw.replace(',', '.'));
    if (!Number.isFinite(val) || val < 15 || val > 200) return undefined;
    return Math.round(val * 10) / 10;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const entry: Omit<BodyMeasurementEntry, 'id'> = {
      dateKey: todayKey,
      chestCm: parseOpt(values.chestCm),
      shouldersCm: parseOpt(values.shouldersCm),
      bicepsCm: parseOpt(values.bicepsCm),
      waistCm: parseOpt(values.waistCm),
      thighCm: parseOpt(values.thighCm),
      calfCm: parseOpt(values.calfCm),
    };
    if (
      !entry.chestCm &&
      !entry.shouldersCm &&
      !entry.bicepsCm &&
      !entry.waistCm &&
      !entry.thighCm &&
      !entry.calfCm
    ) {
      return;
    }
    addBodyMeasurement(entry);
    setValues({
      chestCm: '',
      shouldersCm: '',
      bicepsCm: '',
      waistCm: '',
      thighCm: '',
      calfCm: '',
    });
    setFormOpen(false);
  };

  const hasAnyMeasurement = METRICS.some((m) => metricStats[m.key].latest !== undefined);

  return (
    <section className="card-contain card-pad space-y-3.5 rounded-[24px] bg-surface">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Ruler className="h-4 w-4 shrink-0 text-accent-bright" />
          <h2 className="text-sm font-extrabold text-ink">Замеры тела (см)</h2>
        </div>
        <button
          type="button"
          onClick={() => setFormOpen((v) => !v)}
          className={`btn-subtle flex min-h-9 shrink-0 items-center gap-1 rounded-full px-3 text-xs font-bold ${
            formOpen ? 'bg-accent text-accent-on' : 'bg-surface-raised text-ink'
          }`}
        >
          <Plus className="h-3.5 w-3.5" />
          Замер
        </button>
      </div>

      {/* Текущие обхваты с дельтой к прошлому замеру + тап для мини-графика */}
      {hasAnyMeasurement ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {METRICS.map((m) => {
            const st = metricStats[m.key];
            if (st.latest === undefined) return null;
            const isSelected = activeMetric === m.key;
            return (
              <button
                key={m.key}
                type="button"
                onClick={() => setSelectedMetric(m.key)}
                className={`rounded-2xl p-3 text-left transition-transform duration-100 active:scale-[0.97] ${
                  isSelected
                    ? 'bg-accent-soft ring-1 ring-accent'
                    : 'bg-surface-raised/65 hover:bg-surface-raised'
                }`}
              >
                <span className="block text-[11px] font-semibold text-ink-subtle">{m.label}</span>
                <div className="mt-1 flex items-baseline gap-1 font-mono tabular-nums">
                  <span className="text-base font-extrabold text-ink">
                    {st.latest.toFixed(1).replace('.', ',')}
                  </span>
                  <span className="text-[10px] text-ink-muted">см</span>
                </div>
                {st.delta !== null && (
                  <span
                    className={`mt-1 inline-block font-mono text-[10.5px] font-bold tabular-nums ${
                      st.delta > 0
                        ? m.key === 'waistCm'
                          ? 'text-accent-bright'
                          : 'text-sage'
                        : st.delta < 0
                          ? 'text-water-bright'
                          : 'text-ink-subtle'
                    }`}
                  >
                    {st.delta > 0
                      ? `+${st.delta.toFixed(1).replace('.', ',')}`
                      : st.delta.toFixed(1).replace('.', ',')}{' '}
                    см
                  </span>
                )}
              </button>
            );
          })}
        </div>
      ) : (
        !formOpen && (
          <p className="text-xs text-ink-muted">
            Пока пусто — фиксируй грудь, плечи, бицепс, талию, бедро или икру раз в 2–4 недели.
          </p>
        )
      )}

      {/* Мини-график динамики выбранной зоны (появляется при ≥ 2 замерах этой зоны) */}
      {miniChart && (
        <div className="rounded-2xl bg-surface-raised/55 p-3">
          <div className="flex items-baseline justify-between gap-2 text-[11px]">
            <span className="font-extrabold text-ink">{activeDef.label} · динамика</span>
            <span className="font-mono font-bold text-accent-bright tabular-nums">
              {miniChart.first.val.toFixed(1).replace('.', ',')} →{' '}
              {miniChart.last.val.toFixed(1).replace('.', ',')} см
            </span>
          </div>
          <svg
            viewBox={`0 0 ${miniChart.W} ${miniChart.H}`}
            className="mt-1 h-20 w-full overflow-visible"
            role="img"
            aria-label={`Динамика обхвата: ${activeDef.label}`}
          >
            <defs>
              <linearGradient id="bm-area-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.25" />
                <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d={miniChart.area} fill="url(#bm-area-grad)" />
            <path
              d={miniChart.line}
              fill="none"
              stroke="var(--accent)"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {miniChart.coords.map((pt) => (
              <circle
                key={`${activeMetric}-${pt.dateKey}`}
                cx={pt.x}
                cy={pt.y}
                r="3.2"
                fill="var(--bg-surface)"
                stroke="var(--accent)"
                strokeWidth="2"
              />
            ))}
          </svg>
          <div className="mt-0.5 flex justify-between font-mono text-[10px] text-ink-subtle tabular-nums">
            <span>{formatShortDate(miniChart.first.dateKey)}</span>
            <span>{formatShortDate(miniChart.last.dateKey)}</span>
          </div>
        </div>
      )}

      {/* Форма добавления замеров (6 зон, можно заполнить только нужные) */}
      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="animate-reveal space-y-2.5 rounded-2xl bg-surface-raised/70 p-3.5"
        >
          <div className="grid grid-cols-2 gap-2">
            {METRICS.map((m) => (
              <label key={m.key} className="text-[11px] font-semibold text-ink-muted">
                {m.label} (см)
                <input
                  type="text"
                  inputMode="decimal"
                  value={values[m.key]}
                  onChange={(e) => setValues((prev) => ({ ...prev, [m.key]: e.target.value }))}
                  placeholder={m.placeholder}
                  className="mt-1 min-h-9 w-full rounded-xl bg-surface px-3 font-mono text-xs text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-1 focus:ring-accent"
                />
              </label>
            ))}
          </div>
          <button
            type="submit"
            className="btn-primary flex min-h-10 w-full items-center justify-center rounded-xl bg-accent px-3 text-xs font-extrabold text-accent-on"
          >
            Сохранить
          </button>
        </form>
      )}

      {/* История замеров */}
      {list.length > 0 && (
        <ul className="space-y-1.5 border-t border-line pt-2.5">
          {[...list]
            .reverse()
            .slice(0, 4)
            .map((entry) => {
              const summaryParts = METRICS.filter((m) => entry[m.key] !== undefined).map(
                (m) => `${m.shortLabel} ${entry[m.key]?.toFixed(1).replace('.', ',')}`,
              );
              return (
                <li
                  key={entry.id}
                  className="flex items-center justify-between gap-2 rounded-2xl bg-surface-raised/50 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-mono font-bold text-ink-subtle tabular-nums">
                      {formatShortDate(entry.dateKey)}
                    </span>
                    <span className="ml-2 font-mono text-[11px] text-ink">
                      {summaryParts.join(' · ')}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeBodyMeasurement(entry.id)}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-ink-subtle hover:text-terracotta"
                    aria-label="Удалить замер"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              );
            })}
        </ul>
      )}
    </section>
  );
});
