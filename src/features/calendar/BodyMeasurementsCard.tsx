import { Plus, Ruler, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import type { BodyMeasurementEntry } from '../../types/app';
import { formatShortDate } from '../../utils/dates';

interface MetricDef {
  key: keyof Pick<
    BodyMeasurementEntry,
    'chestCm' | 'shouldersCm' | 'bicepsCm' | 'waistCm' | 'thighCm'
  >;
  label: string;
}

const METRICS: MetricDef[] = [
  { key: 'chestCm', label: 'Грудь' },
  { key: 'shouldersCm', label: 'Плечи' },
  { key: 'bicepsCm', label: 'Бицепс' },
  { key: 'waistCm', label: 'Талия' },
  { key: 'thighCm', label: 'Бедро' },
];

export function BodyMeasurementsCard() {
  const { state, todayKey, addBodyMeasurement, removeBodyMeasurement } = useApp();
  const [formOpen, setFormOpen] = useState(false);

  const [chest, setChest] = useState('');
  const [shoulders, setShoulders] = useState('');
  const [biceps, setBiceps] = useState('');
  const [waist, setWaist] = useState('');
  const [thigh, setThigh] = useState('');

  const list = state.bodyMeasurements;
  const first = list[0] ?? null;
  const latest = list[list.length - 1] ?? null;

  const parseOpt = (raw: string): number | undefined => {
    const val = Number.parseFloat(raw.replace(',', '.'));
    if (!Number.isFinite(val) || val < 15 || val > 200) return undefined;
    return Math.round(val * 10) / 10;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const entry: Omit<BodyMeasurementEntry, 'id'> = {
      dateKey: todayKey,
      chestCm: parseOpt(chest),
      shouldersCm: parseOpt(shoulders),
      bicepsCm: parseOpt(biceps),
      waistCm: parseOpt(waist),
      thighCm: parseOpt(thigh),
    };
    if (
      !entry.chestCm &&
      !entry.shouldersCm &&
      !entry.bicepsCm &&
      !entry.waistCm &&
      !entry.thighCm
    ) {
      return;
    }
    addBodyMeasurement(entry);
    setChest('');
    setShoulders('');
    setBiceps('');
    setWaist('');
    setThigh('');
    setFormOpen(false);
  };

  return (
    <section className="card-contain card-pad space-y-3 rounded-[24px] bg-surface">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Ruler className="h-4 w-4 shrink-0 text-accent-bright" />
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold text-ink">Замеры тела (см)</h2>
            <p className="text-[11px] text-ink-muted">
              Опционально — удобно раз в 3–4 недели для «было → стало»
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setFormOpen((v) => !v)}
          className={`flex min-h-9 shrink-0 items-center gap-1 rounded-full px-3 text-xs font-bold active:scale-[0.95] ${
            formOpen ? 'bg-accent text-accent-on' : 'bg-surface-raised text-ink'
          }`}
        >
          <Plus className="h-3.5 w-3.5" />
          Замер
        </button>
      </div>

      {/* Сравнение «было → стало» */}
      {latest ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {METRICS.map((m) => {
            const currentVal = latest[m.key];
            if (currentVal === undefined) return null;
            const firstVal = first?.[m.key];
            const delta =
              first && first.id !== latest.id && firstVal !== undefined
                ? Math.round((currentVal - firstVal) * 10) / 10
                : null;
            return (
              <div key={m.key} className="rounded-2xl bg-surface-raised/65 p-3">
                <span className="block text-[11px] font-semibold text-ink-subtle">{m.label}</span>
                <div className="mt-1 flex items-baseline gap-1.5 font-mono tabular-nums">
                  <span className="text-base font-extrabold text-ink">
                    {currentVal.toFixed(1).replace('.', ',')}
                  </span>
                  <span className="text-[10px] text-ink-muted">см</span>
                </div>
                {delta !== null && (
                  <span
                    className={`mt-1 inline-block font-mono text-[10.5px] font-bold tabular-nums ${
                      delta > 0 ? 'text-sage' : delta < 0 ? 'text-steel' : 'text-ink-subtle'
                    }`}
                  >
                    {firstVal?.toFixed(1).replace('.', ',')} →{' '}
                    {delta >= 0
                      ? `+${delta.toFixed(1).replace('.', ',')}`
                      : delta.toFixed(1).replace('.', ',')}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        !formOpen && (
          <p className="rounded-2xl bg-surface-raised/50 px-3.5 py-3 text-xs text-ink-muted">
            Пока замеров нет — добавь стартовые обхваты груди, плеч, бицепса, талии и бедра, чтобы
            видеть рост формы в сантиметрах.
          </p>
        )
      )}

      {/* Форма добавления замеров */}
      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="space-y-2.5 rounded-2xl bg-surface-raised/70 p-3.5"
        >
          <div className="grid grid-cols-2 gap-2">
            {[
              { label: 'Грудь (см)', val: chest, set: setChest, ph: '90' },
              { label: 'Плечи (см)', val: shoulders, set: setShoulders, ph: '112' },
              { label: 'Бицепс (см)', val: biceps, set: setBiceps, ph: '31' },
              { label: 'Талия (см)', val: waist, set: setWaist, ph: '72' },
              { label: 'Бедро (см)', val: thigh, set: setThigh, ph: '52' },
            ].map((field) => (
              <label key={field.label} className="text-[11px] font-semibold text-ink-muted">
                {field.label}
                <input
                  type="text"
                  inputMode="decimal"
                  value={field.val}
                  onChange={(e) => field.set(e.target.value)}
                  placeholder={field.ph}
                  className="mt-1 min-h-9 w-full rounded-xl bg-surface px-3 font-mono text-xs text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-1 focus:ring-accent"
                />
              </label>
            ))}
          </div>
          <button
            type="submit"
            className="flex min-h-10 w-full items-center justify-center rounded-xl bg-accent px-3 text-xs font-extrabold text-accent-on active:scale-[0.98]"
          >
            Сохранить замер за сегодня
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
                (m) => `${m.label.slice(0, 3)} ${entry[m.key]?.toFixed(1).replace('.', ',')}`,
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
}
