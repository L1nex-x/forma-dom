import {
  Award,
  Check,
  ChevronDown,
  Clock,
  Info,
  Pill,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  getSupplementColorMeta,
  getSupplementTimingDetail,
  SUPPLEMENT_COLOR_OPTIONS,
  SUPPLEMENT_TIMING_ORDER,
  SUPPLEMENT_TIMING_SHORT_LABELS,
  sortSupplementsChronologically,
} from '../../data/supplements';
import { ModalDialog } from '../../design-system/ModalDialog';
import { ToggleSwitch } from '../../design-system/ToggleSwitch';
import type { SupplementColor, SupplementTiming } from '../../types/app';
import { getLatestWeightKg } from '../../utils/autoNorms';
import { computeSupplementAdvice, getSupplementProtocol } from '../../utils/supplementAdvisor';

interface SupplementsCatalogModalProps {
  open: boolean;
  onClose: () => void;
}

/**
 * Шторка настройки ежедневных добавок v5.0:
 * — персональные рекомендации под цель, возраст и дефициты (со строгой защитой < 18 лет);
 * — встроенный протокол «Как правильно пить» у КАЖДОЙ добавки (автодоза, время, усвоение, ошибки);
 * — форма добавления своей добавки.
 */
export function SupplementsCatalogModal({ open, onClose }: SupplementsCatalogModalProps) {
  const { state, todayKey, toggleSupplementEnabled, addCustomSupplement, removeCustomSupplement } =
    useApp();

  const [name, setName] = useState('');
  const [dose, setDose] = useState('');
  const [timing, setTiming] = useState<SupplementTiming>('morning');
  const [color, setColor] = useState<SupplementColor>('sage');
  const [expandedProtocolId, setExpandedProtocolId] = useState<string | null>(null);
  const selectedColorMeta = getSupplementColorMeta(color);

  const enabledCount = state.supplements.filter((s) => s.enabled).length;
  const weightKg = getLatestWeightKg(state.weightEntries, state.profile.startWeightKg);
  const age = state.profile.age;

  const advice = useMemo(() => computeSupplementAdvice(state, todayKey), [state, todayKey]);
  const recommendedIds = useMemo(
    () => new Set(advice.recommendations.map((r) => r.supplementId)),
    [advice.recommendations],
  );
  const orderedSupplements = useMemo(
    () => sortSupplementsChronologically(state.supplements),
    [state.supplements],
  );

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    addCustomSupplement({
      name: name.trim(),
      dose: dose.trim() || '1 порц.',
      timing,
      color,
    });
    setName('');
    setDose('');
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Ежедневные добавки"
      subtitle={`Активно: ${enabledCount} · дозы под ${weightKg.toFixed(0)} кг`}
    >
      {() => (
        <div className="space-y-4 pb-1">
          {/* Спокойное напоминание о безопасности для возраста < 18 */}
          {advice.ageSafetyNote && (
            <div className="flex items-start gap-2 rounded-2xl bg-sage-soft/65 px-3 py-2.5 text-[11px] leading-snug text-ink">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sage" />
              <span>{advice.ageSafetyNote}</span>
            </div>
          )}

          {/* Каталог встроенных и пользовательских добавок (отсортирован по времени дня) */}
          <section className="divide-y divide-line rounded-[22px] bg-surface-raised/65 px-3.5">
            {orderedSupplements.map((item) => {
              const colorMeta = getSupplementColorMeta(item.color);
              const protocol = getSupplementProtocol(item, weightKg, age);
              const isOpen = expandedProtocolId === item.id;
              const isRecommended = recommendedIds.has(item.id);
              const displayDose =
                item.id === 'creatine' ? `${state.profile.creatineGrams} г (авто)` : item.dose;
              const timingDetail = getSupplementTimingDetail(item);

              return (
                <div key={item.id} className="py-2.5">
                  <div className="flex items-center justify-between gap-2.5">
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${colorMeta.softClass}`}
                      >
                        <Pill className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-xs font-semibold text-ink">{item.name}</p>
                          {isRecommended && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-accent-soft px-1.5 py-0.5 text-[9.5px] font-semibold text-accent-bright">
                              <Award className="h-2.5 w-2.5" />
                              Рекомендуем
                            </span>
                          )}
                        </div>
                        <p className="truncate text-[11px] text-ink-muted">
                          <span className="metric-inline font-semibold">{displayDose}</span>
                        </p>
                        <p className="mt-0.5 inline-flex max-w-full items-center gap-1 truncate text-[10.5px] font-semibold text-ink-subtle">
                          <Clock className="h-2.5 w-2.5 shrink-0 text-accent-bright" />
                          <span className="truncate">{timingDetail}</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setExpandedProtocolId(isOpen ? null : item.id)}
                        aria-expanded={isOpen}
                        aria-label={`Как пить ${item.name}`}
                        className={`inline-flex h-8 items-center gap-1 rounded-full px-2 text-[10.5px] font-bold ${
                          isOpen
                            ? 'bg-accent-soft text-accent-bright'
                            : 'bg-surface text-ink-muted hover:text-ink'
                        }`}
                      >
                        <Info className="h-3 w-3" />
                        <span className="hidden min-[360px]:inline">Как пить</span>
                        <ChevronDown
                          className={`h-3 w-3 transition-transform duration-150 ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      {item.isCustom && (
                        <button
                          type="button"
                          onClick={() => removeCustomSupplement(item.id)}
                          className="flex h-8 w-8 items-center justify-center rounded-full text-ink-subtle hover:text-terracotta"
                          aria-label={`Удалить ${item.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <ToggleSwitch
                        checked={item.enabled}
                        onChange={() => toggleSupplementEnabled(item.id)}
                        label={`Включить ${item.name}`}
                      />
                    </div>
                  </div>

                  {isOpen && (
                    <div className="animate-reveal mt-2.5 space-y-1.5 rounded-2xl bg-surface p-3 text-[11.5px] leading-snug">
                      <p className="text-ink">
                        <strong className="text-accent-bright">Дозировка: </strong>
                        {protocol.exactDose}
                      </p>
                      <p className="text-ink-muted">
                        <strong className="text-ink">Когда принимать: </strong>
                        {protocol.whenToTake}
                      </p>
                      <p className="text-ink-muted">
                        <strong className="text-ink">С чем и как усваивается: </strong>
                        {protocol.howToTake}
                      </p>
                      <p className="text-ink-muted">
                        <strong className="text-terracotta">Чего избегать: </strong>
                        {protocol.avoidMistakes}
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </section>

          {/* Форма добавления своей добавки */}
          <form
            onSubmit={handleAddCustom}
            className="space-y-3 rounded-[22px] bg-surface-raised/65 p-3.5"
          >
            <p className="text-xs font-semibold text-ink">Добавить свою добавку</p>

            <div className="grid grid-cols-5 gap-2">
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Название (напр. Коллаген)"
                aria-label="Название добавки"
                className="col-span-3 min-h-10 rounded-xl bg-surface px-3 text-xs font-semibold text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-1 focus:ring-accent"
              />
              <input
                type="text"
                value={dose}
                onChange={(e) => setDose(e.target.value)}
                placeholder="Доза (10 г)"
                aria-label="Дозировка добавки"
                className="col-span-2 min-h-10 rounded-xl bg-surface px-3 metric-inline text-xs font-semibold text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-1 focus:ring-accent"
              />
            </div>

            {/* Время приёма (5 слотов дня в 1 тап) */}
            <div className="space-y-1">
              <p className="text-[11px] font-semibold text-ink-muted">Время приёма</p>
              <div className="flex flex-wrap gap-1.5">
                {SUPPLEMENT_TIMING_ORDER.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTiming(t)}
                    className={`rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition-transform duration-100 active:scale-[0.96] ${
                      timing === t
                        ? 'bg-accent text-accent-on'
                        : 'bg-surface text-ink-muted hover:text-ink'
                    }`}
                  >
                    {SUPPLEMENT_TIMING_SHORT_LABELS[t]}
                  </button>
                ))}
              </div>
            </div>

            {/* Выбор из 16 гармоничных оттенков, адаптированных к текущей теме */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-ink-muted">Цвет маркера</span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${selectedColorMeta.softClass}`}
                >
                  <span className={`h-2 w-2 rounded-full ${selectedColorMeta.swatchClass}`} />
                  {selectedColorMeta.label}
                </span>
              </div>
              <div className="grid grid-cols-8 gap-2 pt-0.5">
                {SUPPLEMENT_COLOR_OPTIONS.map((opt) => {
                  const selected = color === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setColor(opt.id)}
                      title={opt.label}
                      aria-label={`Цвет ${opt.label}`}
                      aria-pressed={selected}
                      className={`pressable mx-auto flex h-7 w-7 items-center justify-center rounded-full ${opt.activeClass} ${
                        selected ? 'ring-2 ring-ink ring-offset-2 ring-offset-surface' : ''
                      }`}
                    >
                      {selected && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={!name.trim()}
              className="btn-primary flex min-h-12 w-full items-center justify-center gap-1.5 rounded-full px-5 font-display text-[15px] font-bold tracking-[0.02em] uppercase disabled:opacity-45"
            >
              <Plus className="h-3.5 w-3.5 stroke-[2.75]" />
              Добавить в ежедневный список
            </button>
          </form>
        </div>
      )}
    </ModalDialog>
  );
}
