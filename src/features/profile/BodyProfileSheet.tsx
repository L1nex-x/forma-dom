import {
  Award,
  Camera,
  Check,
  ChevronDown,
  Dumbbell,
  Minus,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  User,
} from 'lucide-react';
import { memo, useEffect, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ModalDialog } from '../../design-system/ModalDialog';
import { SegmentedControl, type SegmentOption } from '../../design-system/SegmentedControl';
import type {
  BodyFactorId,
  ExperienceLevel,
  FitnessGoal,
  SportExperienceEntry,
  SportKind,
  SportStatus,
} from '../../types/app';
import {
  analyzeAthleticBackground,
  BODY_FACTOR_LABELS,
  BODY_FACTOR_ORDER,
  createEmptyAthleticBackground,
  formatSportDuration,
  getSportDisplayName,
  SPORT_KIND_LABELS,
  SPORT_KIND_ORDER,
  SPORT_STATUS_LABELS,
  SPORT_STATUS_ORDER,
  SPORT_STATUS_SHORT,
} from '../../utils/athleticBackgroundEngine';
import {
  computeAutoNorms,
  EXPERIENCE_LEVEL_LABELS,
  FITNESS_GOAL_META,
  FITNESS_GOAL_ORDER,
  getLatestWeightKg,
} from '../../utils/autoNorms';
import { EQUIPMENT_CATEGORY_LABELS } from '../../utils/programBuilder';

export type BodyProfileTab = 'body' | 'experience' | 'gear';

interface BodyProfileSheetProps {
  open: boolean;
  initialTab?: BodyProfileTab;
  onClose: () => void;
  onOpenInventory: () => void;
  onOpenProgramGenerator: () => void;
}

const PROFILE_TABS: SegmentOption<BodyProfileTab>[] = [
  { id: 'body', label: 'Тело и цель', icon: User },
  { id: 'experience', label: 'Опыт и тело', icon: Award },
  { id: 'gear', label: 'Инвентарь', icon: Dumbbell },
];

const QUICK_DURATIONS_MONTHS: { months: number; label: string }[] = [
  { months: 6, label: '6 мес' },
  { months: 12, label: '1 год' },
  { months: 24, label: '2 года' },
  { months: 36, label: '3 года' },
  { months: 60, label: '5 лет' },
  { months: 96, label: '8 лет' },
];

const EXPERIENCE_LEVELS: ExperienceLevel[] = ['beginner', 'intermediate', 'advanced'];

/**
 * Быстрая шторка «Профиль тела» v5.1 (1 тап с «Сегодня» и «Прогресса»):
 * 3 чистых сегмента без длинных форм:
 * 1) Тело и цель (быстрые степперы веса/роста/возраста + живой пересчёт авто-норм);
 * 2) Опыт и тело (прошлый/текущий спорт, перерывы, особенности суставов и заметка);
 * 3) Инвентарь (быстрый обзор + камера снаряда + пересборка программы).
 */
export const BodyProfileSheet = memo(function BodyProfileSheet({
  open,
  initialTab = 'body',
  onClose,
  onOpenInventory,
  onOpenProgramGenerator,
}: BodyProfileSheetProps) {
  const { state, todayKey, addWeightEntry, updateProfile, resetProfile } = useApp();
  const profile = state.profile;
  const bg = profile.athleticBackground ?? createEmptyAthleticBackground();

  const [tab, setTab] = useState<BodyProfileTab>(initialTab);
  const [changedHint, setChangedHint] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);

  // Локальный драфт веса для плавного ввода с клавиатуры
  const currentWeightKg = getLatestWeightKg(state.weightEntries, profile.startWeightKg);
  const [weightDraft, setWeightDraft] = useState(() => String(currentWeightKg));

  // Конструктор добавления нового вида спорта
  const [addingSport, setAddingSport] = useState(false);
  const [sportKind, setSportKind] = useState<SportKind>('football');
  const [customSportName, setCustomSportName] = useState('');
  const [durationMonths, setDurationMonths] = useState<number>(60);
  const [sportStatus, setSportStatus] = useState<SportStatus>('medium_break');

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setChangedHint(false);
      setWeightDraft(String(getLatestWeightKg(state.weightEntries, profile.startWeightKg)));
    }
  }, [open, initialTab, state.weightEntries, profile.startWeightKg]);

  useEffect(() => {
    setWeightDraft(String(currentWeightKg));
  }, [currentWeightKg]);

  const adaptation = useMemo(() => analyzeAthleticBackground(profile), [profile]);

  const autoNorms = useMemo(
    () =>
      computeAutoNorms({
        weightKg: currentWeightKg,
        heightCm: profile.heightCm,
        age: profile.age,
        goal: profile.goal ?? 'tone',
        workoutsPerWeek: profile.workoutsPerWeek ?? 4,
        athleticBackground: bg,
      }),
    [currentWeightKg, profile.heightCm, profile.age, profile.goal, profile.workoutsPerWeek, bg],
  );

  const commitWeight = (nextKg: number) => {
    const clamped = Math.round(Math.max(30, Math.min(180, nextKg)) * 10) / 10;
    setWeightDraft(String(clamped));
    if (Math.abs(clamped - currentWeightKg) >= 0.1) {
      addWeightEntry(clamped, todayKey, 'Из профиля');
      setChangedHint(true);
    }
  };

  const patchBackground = (patch: Partial<typeof bg>) => {
    updateProfile({
      athleticBackground: {
        ...bg,
        ...patch,
      },
    });
    setChangedHint(true);
  };

  const handleToggleFactor = (factorId: BodyFactorId) => {
    const exists = bg.bodyFactors.includes(factorId);
    const next = exists
      ? bg.bodyFactors.filter((id) => id !== factorId)
      : [...bg.bodyFactors, factorId];
    patchBackground({ bodyFactors: next });
  };

  const handleAddSport = () => {
    if (sportKind === 'custom' && !customSportName.trim()) return;
    const entry: SportExperienceEntry = {
      id: `sp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      sport: sportKind,
      customName: sportKind === 'custom' ? customSportName.trim() : undefined,
      durationMonths: Math.max(1, Math.min(480, Math.round(durationMonths))),
      status: sportStatus,
    };
    patchBackground({ sportHistory: [...bg.sportHistory, entry] });
    setAddingSport(false);
    setCustomSportName('');
  };

  const handleRemoveSport = (id: string) => {
    patchBackground({
      sportHistory: bg.sportHistory.filter((entry) => entry.id !== id),
    });
  };

  const numPatch = (raw: string, fallback: number): number => {
    const parsed = Number.parseFloat(raw.replace(',', '.'));
    return Number.isFinite(parsed) ? parsed : fallback;
  };

  const subtitleText = `${FITNESS_GOAL_META[profile.goal ?? 'tone'].shortLabel} · ${currentWeightKg.toFixed(1).replace('.', ',')} кг · ${profile.heightCm} см`;

  return (
    <ModalDialog open={open} onClose={onClose} title="Профиль тела" subtitle={subtitleText}>
      {() => (
        <div className="space-y-4">
          {/* Липкий сегментный переключатель 3 разделов */}
          <div className="sticky top-0 z-20 -mx-5 border-b border-line/70 bg-surface px-5 pt-0.5 pb-2.5">
            <SegmentedControl
              options={PROFILE_TABS}
              value={tab}
              onChange={setTab}
              ariaLabel="Разделы профиля тела"
              stacked
            />
          </div>

          {/* ==================== 1. ТЕЛО И ЦЕЛЬ ==================== */}
          {tab === 'body' && (
            <div key="body" className="animate-reveal space-y-4">
              {/* Живой предпросмотр авто-норм (мгновенно реагирует на степперы) */}
              <section className="rounded-[22px] bg-surface-raised/75 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold text-ink">Суточные авто-нормы</span>
                  <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-extrabold text-accent-bright">
                    {adaptation.hasActiveSport
                      ? `Авто + спорт (+${adaptation.activeSportBonusKcal} ккал)`
                      : 'Авторасчёт'}
                  </span>
                </div>

                <div className="mt-2.5 grid grid-cols-4 gap-1.5 text-center font-mono tabular-nums">
                  <div className="rounded-2xl bg-surface px-1.5 py-2">
                    <span className="block font-sans text-[10px] text-ink-subtle">Ккал</span>
                    <strong className="mt-0.5 block text-[11.5px] font-extrabold text-ink">
                      {autoNorms.kcalMin}–{autoNorms.kcalMax}
                    </strong>
                  </div>
                  <div className="rounded-2xl bg-surface px-1.5 py-2">
                    <span className="block font-sans text-[10px] text-ink-subtle">Белок</span>
                    <strong className="mt-0.5 block text-[11.5px] font-extrabold text-accent-bright">
                      {autoNorms.proteinMin}–{autoNorms.proteinMax} г
                    </strong>
                  </div>
                  <div className="rounded-2xl bg-surface px-1.5 py-2">
                    <span className="block font-sans text-[10px] text-ink-subtle">Вода</span>
                    <strong className="mt-0.5 block text-[11.5px] font-extrabold text-water-bright">
                      {autoNorms.waterBaseLiters.toFixed(1).replace('.', ',')}–
                      {autoNorms.waterWorkoutLiters.toFixed(1).replace('.', ',')} л
                    </strong>
                  </div>
                  <div className="rounded-2xl bg-surface px-1.5 py-2">
                    <span className="block font-sans text-[10px] text-ink-subtle">Креатин</span>
                    <strong className="mt-0.5 block text-[11.5px] font-extrabold text-creatine-bright">
                      {autoNorms.creatineGrams} г
                    </strong>
                  </div>
                </div>
              </section>

              {/* Быстрые степперы Вес / Рост / Возраст */}
              <section className="space-y-2.5 rounded-[22px] bg-surface-raised/65 p-3.5">
                {/* Вес */}
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-ink">Текущий вес</p>
                    <p className="text-[10.5px] text-ink-subtle">Шаг ±0,5 кг · пишется в график</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => commitWeight(currentWeightKg - 0.5)}
                      className="btn-subtle flex h-9 w-9 items-center justify-center rounded-xl bg-surface text-ink"
                      aria-label="Уменьшить вес на 0,5 кг"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <input
                      type="text"
                      inputMode="decimal"
                      aria-label="Текущий вес в кг"
                      value={weightDraft}
                      onChange={(e) => setWeightDraft(e.target.value)}
                      onBlur={() => {
                        const parsed = Number.parseFloat(weightDraft.replace(',', '.'));
                        if (Number.isFinite(parsed) && parsed >= 30 && parsed <= 180) {
                          commitWeight(parsed);
                        } else {
                          setWeightDraft(String(currentWeightKg));
                        }
                      }}
                      className="h-9 w-16 rounded-xl bg-surface text-center font-mono text-xs font-extrabold text-ink tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => commitWeight(currentWeightKg + 0.5)}
                      className="btn-subtle flex h-9 w-9 items-center justify-center rounded-xl bg-surface text-ink"
                      aria-label="Увеличить вес на 0,5 кг"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Рост */}
                <div className="flex items-center justify-between gap-2 border-t border-line pt-2.5">
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-ink">Рост (см)</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        updateProfile({
                          heightCm: Math.max(120, Math.round(profile.heightCm - 1)),
                        });
                        setChangedHint(true);
                      }}
                      className="btn-subtle flex h-9 w-9 items-center justify-center rounded-xl bg-surface text-ink"
                      aria-label="Уменьшить рост на 1 см"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <input
                      type="number"
                      inputMode="numeric"
                      aria-label="Рост в сантиметрах"
                      min={120}
                      max={230}
                      step="0.5"
                      value={profile.heightCm}
                      onChange={(e) => {
                        const val = numPatch(e.target.value, profile.heightCm);
                        if (val >= 120 && val <= 230) {
                          updateProfile({ heightCm: val });
                          setChangedHint(true);
                        }
                      }}
                      className="h-9 w-16 rounded-xl bg-surface text-center font-mono text-xs font-extrabold text-ink tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        updateProfile({
                          heightCm: Math.min(230, Math.round(profile.heightCm + 1)),
                        });
                        setChangedHint(true);
                      }}
                      className="btn-subtle flex h-9 w-9 items-center justify-center rounded-xl bg-surface text-ink"
                      aria-label="Увеличить рост на 1 см"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Возраст */}
                <div className="flex items-center justify-between gap-2 border-t border-line pt-2.5">
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-ink">Возраст (лет)</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        updateProfile({ age: Math.max(12, profile.age - 1) });
                        setChangedHint(true);
                      }}
                      className="btn-subtle flex h-9 w-9 items-center justify-center rounded-xl bg-surface text-ink"
                      aria-label="Уменьшить возраст на 1 год"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <input
                      type="number"
                      inputMode="numeric"
                      aria-label="Возраст"
                      min={12}
                      max={90}
                      value={profile.age}
                      onChange={(e) => {
                        const val = Math.round(numPatch(e.target.value, profile.age));
                        if (val >= 12 && val <= 90) {
                          updateProfile({ age: val });
                          setChangedHint(true);
                        }
                      }}
                      className="h-9 w-16 rounded-xl bg-surface text-center font-mono text-xs font-extrabold text-ink tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        updateProfile({ age: Math.min(90, profile.age + 1) });
                        setChangedHint(true);
                      }}
                      className="btn-subtle flex h-9 w-9 items-center justify-center rounded-xl bg-surface text-ink"
                      aria-label="Увеличить возраст на 1 год"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </section>

              {/* Цель + Уровень + Частота тренировок */}
              <section className="space-y-3 rounded-[22px] bg-surface-raised/65 p-3.5">
                <div>
                  <p className="text-[11px] font-bold text-ink-muted">Главная цель</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {FITNESS_GOAL_ORDER.map((goalId: FitnessGoal) => {
                      const active = (profile.goal ?? 'tone') === goalId;
                      return (
                        <button
                          key={goalId}
                          type="button"
                          onClick={() => {
                            updateProfile({
                              goal: goalId,
                              goalTitle: FITNESS_GOAL_META[goalId].label,
                            });
                            setChangedHint(true);
                          }}
                          className={`rounded-full px-3 py-1.5 text-[11px] font-extrabold transition-transform duration-100 active:scale-[0.95] ${
                            active
                              ? 'btn-primary bg-accent text-accent-on'
                              : 'bg-surface text-ink-muted hover:text-ink'
                          }`}
                        >
                          {FITNESS_GOAL_META[goalId].label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <p className="text-[11px] font-bold text-ink-muted">Уровень</p>
                  <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                    {EXPERIENCE_LEVELS.map((lvl) => {
                      const active = (profile.experienceLevel ?? 'beginner') === lvl;
                      return (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => {
                            updateProfile({ experienceLevel: lvl });
                            setChangedHint(true);
                          }}
                          className={`min-h-9 rounded-xl px-2 py-1.5 text-[11px] font-extrabold ${
                            active
                              ? 'btn-primary bg-accent text-accent-on'
                              : 'bg-surface text-ink-muted hover:text-ink'
                          }`}
                        >
                          {EXPERIENCE_LEVEL_LABELS[lvl]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <p className="text-[11px] font-bold text-ink-muted">Тренировок в неделю</p>
                  <div className="mt-1.5 grid grid-cols-5 gap-1.5">
                    {[2, 3, 4, 5, 6].map((cnt) => {
                      const active = (profile.workoutsPerWeek ?? 4) === cnt;
                      return (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() => {
                            updateProfile({ workoutsPerWeek: cnt });
                            setChangedHint(true);
                          }}
                          className={`min-h-9 rounded-xl font-mono text-xs font-extrabold tabular-nums ${
                            active
                              ? 'btn-primary bg-accent text-accent-on'
                              : 'bg-surface text-ink-muted hover:text-ink'
                          }`}
                        >
                          {cnt}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>

              {/* Тонкая настройка диапазона целевого веса и сброс (свернуто по умолчанию) */}
              <details
                className="disclosure rounded-[20px] bg-surface-raised/50 px-3.5 py-2.5"
                open={advancedOpen}
                onToggle={(e) => setAdvancedOpen((e.currentTarget as HTMLDetailsElement).open)}
              >
                <summary className="flex items-center justify-between gap-2 text-xs font-bold text-ink-muted">
                  <span>Целевой коридор веса и сброс</span>
                  <ChevronDown className="disclosure-chevron h-4 w-4 text-ink-subtle" />
                </summary>
                {advancedOpen && (
                  <div className="mt-3 space-y-3 border-t border-line pt-3">
                    <div className="grid grid-cols-2 gap-2">
                      <label className="text-[11px] font-semibold text-ink-muted">
                        Цель вес от (кг)
                        <input
                          type="number"
                          step="0.5"
                          value={profile.targetWeightMin}
                          onChange={(e) =>
                            updateProfile({
                              targetWeightMin: numPatch(e.target.value, profile.targetWeightMin),
                            })
                          }
                          className="mt-1 min-h-9 w-full rounded-xl bg-surface px-2.5 font-mono text-xs text-ink"
                        />
                      </label>
                      <label className="text-[11px] font-semibold text-ink-muted">
                        Цель вес до (кг)
                        <input
                          type="number"
                          step="0.5"
                          value={profile.targetWeightMax}
                          onChange={(e) =>
                            updateProfile({
                              targetWeightMax: numPatch(e.target.value, profile.targetWeightMax),
                            })
                          }
                          className="mt-1 min-h-9 w-full rounded-xl bg-surface px-2.5 font-mono text-xs text-ink"
                        />
                      </label>
                    </div>
                    <button
                      type="button"
                      onClick={resetProfile}
                      className="btn-subtle inline-flex items-center gap-1.5 rounded-full bg-surface px-3 py-1.5 text-[11px] font-semibold text-ink-muted hover:text-ink"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Вернуть стартовые показатели
                    </button>
                  </div>
                )}
              </details>
            </div>
          )}

          {/* ==================== 2. ОПЫТ И ТЕЛО ==================== */}
          {tab === 'experience' && (
            <div key="experience" className="animate-reveal space-y-4">
              {/* Прошлый и текущий спорт */}
              <section className="space-y-3 rounded-[22px] bg-surface-raised/65 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Award className="h-4 w-4 text-accent-bright" />
                    <h3 className="text-xs font-extrabold text-ink">Спортивный опыт</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAddingSport((v) => !v)}
                    className="btn-subtle inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-1 text-[11px] font-extrabold text-accent-bright"
                  >
                    <Plus className="h-3 w-3" />
                    {addingSport ? 'Скрыть' : 'Добавить'}
                  </button>
                </div>

                {/* Список добавленного спорта */}
                {bg.sportHistory.length > 0 ? (
                  <div className="space-y-1.5">
                    {bg.sportHistory.map((entry) => (
                      <div
                        key={entry.id}
                        className="flex items-center justify-between gap-2 rounded-2xl bg-surface px-3 py-2"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-extrabold text-ink">
                            {getSportDisplayName(entry)} ·{' '}
                            <span className="font-mono text-accent-bright tabular-nums">
                              {formatSportDuration(entry.durationMonths)}
                            </span>
                          </p>
                          <p className="text-[10.5px] text-ink-muted">
                            {SPORT_STATUS_LABELS[entry.status]}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveSport(entry.id)}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-ink-subtle hover:bg-terracotta-soft hover:text-terracotta"
                          aria-label={`Удалить ${getSportDisplayName(entry)}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  !addingSport && (
                    <p className="rounded-2xl bg-surface px-3 py-2.5 text-[11.5px] text-ink-muted">
                      Укажи, каким спортом занимался раньше или сейчас — план, разминка и нормы
                      подстроятся под твою базу.
                    </p>
                  )
                )}

                {/* Форма добавления вида спорта */}
                {addingSport && (
                  <div className="animate-reveal space-y-3 rounded-2xl bg-surface p-3">
                    <div>
                      <p className="text-[10.5px] font-bold text-ink-muted">Вид спорта</p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {SPORT_KIND_ORDER.map((kind) => {
                          const active = sportKind === kind;
                          return (
                            <button
                              key={kind}
                              type="button"
                              onClick={() => setSportKind(kind)}
                              className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                                active
                                  ? 'bg-accent text-accent-on'
                                  : 'bg-surface-raised text-ink-muted hover:text-ink'
                              }`}
                            >
                              {SPORT_KIND_LABELS[kind]}
                            </button>
                          );
                        })}
                      </div>
                      {sportKind === 'custom' && (
                        <input
                          type="text"
                          value={customSportName}
                          onChange={(e) => setCustomSportName(e.target.value)}
                          placeholder="Например: Хоккей, Лыжи, Скалолазание..."
                          className="mt-2 min-h-9 w-full rounded-xl bg-surface-raised px-3 text-xs text-ink placeholder:text-ink-subtle"
                        />
                      )}
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[10.5px] font-bold text-ink-muted">Стаж</p>
                        <span className="font-mono text-[11px] font-extrabold text-accent-bright tabular-nums">
                          {formatSportDuration(durationMonths)}
                        </span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {QUICK_DURATIONS_MONTHS.map((opt) => {
                          const active = durationMonths === opt.months;
                          return (
                            <button
                              key={opt.months}
                              type="button"
                              onClick={() => setDurationMonths(opt.months)}
                              className={`rounded-full px-2.5 py-1 font-mono text-[11px] font-bold tabular-nums ${
                                active
                                  ? 'bg-accent text-accent-on'
                                  : 'bg-surface-raised text-ink-muted hover:text-ink'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <p className="text-[10.5px] font-bold text-ink-muted">Статус</p>
                      <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                        {SPORT_STATUS_ORDER.map((st) => {
                          const active = sportStatus === st;
                          return (
                            <button
                              key={st}
                              type="button"
                              onClick={() => setSportStatus(st)}
                              className={`rounded-xl px-2.5 py-1.5 text-left text-[11px] font-bold ${
                                active
                                  ? 'bg-accent text-accent-on'
                                  : 'bg-surface-raised text-ink-muted hover:text-ink'
                              }`}
                            >
                              {SPORT_STATUS_SHORT[st]}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleAddSport}
                      disabled={sportKind === 'custom' && !customSportName.trim()}
                      className="btn-primary flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-accent text-xs font-extrabold text-accent-on disabled:opacity-50"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Сохранить в опыт
                    </button>
                  </div>
                )}
              </section>

              {/* Особенности тела и суставов */}
              <section className="space-y-2.5 rounded-[22px] bg-surface-raised/65 p-3.5">
                <h3 className="text-xs font-extrabold text-ink">Особенности тела и суставов</h3>
                <div className="flex flex-wrap gap-1.5">
                  {BODY_FACTOR_ORDER.map((factorId) => {
                    const active = bg.bodyFactors.includes(factorId);
                    return (
                      <button
                        key={factorId}
                        type="button"
                        onClick={() => handleToggleFactor(factorId)}
                        className={`rounded-full px-3 py-1.5 text-[11px] font-bold transition-transform duration-100 active:scale-[0.95] ${
                          active
                            ? 'bg-accent text-accent-on'
                            : 'bg-surface text-ink-muted hover:text-ink'
                        }`}
                      >
                        {BODY_FACTOR_LABELS[factorId]}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Свободная заметка своими словами */}
              <section className="space-y-2 rounded-[22px] bg-surface-raised/65 p-3.5">
                <label className="block">
                  <span className="text-xs font-extrabold text-ink">Опыт своими словами</span>
                  <textarea
                    rows={2}
                    value={bg.experienceNote}
                    onChange={(e) => patchBackground({ experienceNote: e.target.value })}
                    placeholder="Например: 5 лет занимался футболом, затем был перерыв — хочу вернуть форму и укрепить верх тела"
                    className="mt-1.5 w-full resize-none rounded-2xl bg-surface px-3 py-2.5 text-xs leading-relaxed text-ink placeholder:text-ink-subtle"
                  />
                </label>
              </section>

              {/* Живая обратная связь: как именно система это учтёт */}
              {adaptation.programInsights.length > 0 && (
                <section className="space-y-2 rounded-[22px] bg-accent-soft/60 p-3.5">
                  <div className="flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-accent-bright" />
                    <h3 className="text-[11px] font-extrabold text-accent-bright">
                      Как это учтёт «Форма»
                    </h3>
                  </div>
                  <ul className="space-y-1.5 text-[11.5px] leading-snug text-ink">
                    {adaptation.programInsights.map((line) => (
                      <li key={line} className="flex items-start gap-2">
                        <span
                          className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent"
                          aria-hidden="true"
                        />
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}

          {/* ==================== 3. ИНВЕНТАРЬ ==================== */}
          {tab === 'gear' && (
            <div key="gear" className="animate-reveal space-y-4">
              <section className="space-y-2.5 rounded-[22px] bg-surface-raised/65 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Dumbbell className="h-4 w-4 text-accent-bright" />
                    <h3 className="text-xs font-extrabold text-ink">
                      Мой инвентарь ({state.equipmentInventory.length})
                    </h3>
                  </div>
                </div>

                {state.equipmentInventory.length > 0 ? (
                  <div className="space-y-1.5">
                    {state.equipmentInventory.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 rounded-2xl bg-surface px-3 py-2"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-extrabold text-ink">{item.name}</p>
                          <p className="text-[10.5px] text-ink-muted">
                            {EQUIPMENT_CATEGORY_LABELS[item.category]} ·{' '}
                            {item.quantity === 2 ? 'пара' : '1 шт'}
                          </p>
                        </div>
                        {item.isAdjustable && item.minWeightKg && item.maxWeightKg ? (
                          <span className="shrink-0 rounded-full bg-accent-soft px-2.5 py-0.5 font-mono text-[11px] font-extrabold text-accent-bright tabular-nums">
                            {item.minWeightKg}–{item.maxWeightKg} кг
                          </span>
                        ) : item.weightKg ? (
                          <span className="shrink-0 rounded-full bg-accent-soft px-2.5 py-0.5 font-mono text-[11px] font-extrabold text-accent-bright tabular-nums">
                            {item.weightKg} кг
                          </span>
                        ) : null}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-2xl bg-surface px-3 py-2.5 text-xs text-ink-muted">
                    Снаряды не добавлены — программа строится со своим весом.
                  </p>
                )}

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenInventory();
                  }}
                  className="btn-subtle flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl bg-surface px-3 text-xs font-extrabold text-ink"
                >
                  <Camera className="h-4 w-4 text-accent-bright" />
                  Управлять снарядами / Камера ИИ
                </button>
              </section>
            </div>
          )}

          {/* Единая кнопка пересборки программы, если обновили профиль/опыт */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenProgramGenerator();
              }}
              className={`flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl px-4 text-xs font-extrabold ${
                changedHint
                  ? 'btn-primary bg-accent text-accent-on'
                  : 'btn-subtle bg-surface-raised text-ink'
              }`}
            >
              <Sparkles className="h-4 w-4" />
              {changedHint
                ? 'Пересобрать программу под профиль'
                : 'План тренировок под мой профиль'}
            </button>
          </div>
        </div>
      )}
    </ModalDialog>
  );
});
