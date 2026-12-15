import {
  AlertCircle,
  Award,
  Compass,
  RefreshCw,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ModalDialog } from '../../design-system/ModalDialog';
import {
  computeWeeklyReview,
  generateAiWeeklyCoachComment,
  getWeekOffsetLabel,
  type WeeklyMetricRing,
} from '../../utils/weeklyReviewEngine';

interface WeeklyReviewSheetProps {
  open: boolean;
  initialWeekOffset?: number;
  onClose: () => void;
}

const ARCHIVE_OFFSETS = [0, 1, 2, 3];

function MiniMetricRing({ ring }: { ring: WeeklyMetricRing }) {
  const radius = 21;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(1, ring.progress));
  const dashOffset = circumference * (1 - clamped);

  return (
    <div className="flex flex-col items-center rounded-2xl bg-surface-raised/65 px-2 py-2.5 text-center">
      <div className="relative flex h-13 w-13 items-center justify-center">
        <svg viewBox="0 0 52 52" className="h-full w-full -rotate-90" aria-hidden="true">
          <circle
            cx="26"
            cy="26"
            r={radius}
            fill="none"
            stroke="var(--bg-surface)"
            strokeWidth="5"
          />
          <circle
            cx="26"
            cy="26"
            r={radius}
            fill="none"
            stroke={ring.colorVar}
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="ring-stroke-smooth"
          />
        </svg>
        <span className="absolute font-mono text-[11px] font-extrabold text-ink tabular-nums">
          {Math.round(clamped * 100)}%
        </span>
      </div>
      <p className="mt-1.5 text-[11px] font-extrabold text-ink">{ring.label}</p>
      <p className="font-mono text-[10.5px] font-bold text-accent-bright tabular-nums">
        {ring.valueText}
      </p>
      <p className="truncate text-[9.5px] text-ink-subtle">{ring.subText}</p>
    </div>
  );
}

/**
 * Подробная шторка «Итог недели» (v5.0):
 * — переключатель «Эта неделя / Прошлая / Архив»;
 * — 4 кольца метрик (Тренировки · Питание · Вода · Сон) и честный вердикт;
 * — 4 конкретных блока: Где ты молодец · Где прибавил · Где сбавил · Фокус следующей недели;
 * — опциональная кнопка «Личный разбор от ИИ-тренера» по цифрам выбранной недели.
 */
export function WeeklyReviewSheet({
  open,
  initialWeekOffset = 0,
  onClose,
}: WeeklyReviewSheetProps) {
  const { state, markWeeklyReviewViewed } = useApp();
  const [weekOffset, setWeekOffset] = useState(initialWeekOffset);
  const [aiComment, setAiComment] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setWeekOffset(initialWeekOffset);
      setAiComment(null);
      setAiError(null);
    }
  }, [open, initialWeekOffset]);

  const review = useMemo(() => computeWeeklyReview(state, weekOffset), [state, weekOffset]);

  useEffect(() => {
    if (open && (weekOffset === 0 || weekOffset === 1)) {
      markWeeklyReviewViewed(review.weekKey);
    }
  }, [open, weekOffset, review.weekKey, markWeeklyReviewViewed]);

  const handleRequestAiReview = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const text = await generateAiWeeklyCoachComment(review, state);
      setAiComment(text);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Не удалось получить разбор.');
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <ModalDialog open={open} onClose={onClose} title="Итог недели" subtitle={review.rangeLabel}>
      {() => (
        <div className="space-y-4 pb-1">
          {/* Переключатель архива недель */}
          <div className="grid grid-cols-4 gap-1.5 rounded-2xl bg-surface-raised p-1">
            {ARCHIVE_OFFSETS.map((offset) => {
              const active = weekOffset === offset;
              return (
                <button
                  key={offset}
                  type="button"
                  onClick={() => {
                    setWeekOffset(offset);
                    setAiComment(null);
                    setAiError(null);
                  }}
                  className={`rounded-xl py-1.5 text-[11px] font-extrabold transition-transform duration-100 active:scale-[0.95] ${
                    active ? 'bg-accent text-accent-on' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {getWeekOffsetLabel(offset)}
                </button>
              );
            })}
          </div>

          {/* Вердикт недели */}
          <div
            className={`rounded-[22px] p-4 ${
              review.tone === 'great'
                ? 'bg-sage-soft/75'
                : review.tone === 'good'
                  ? 'bg-accent-soft/80'
                  : review.tone === 'mixed'
                    ? 'bg-terracotta-soft/65'
                    : 'bg-surface-raised/75'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-display text-base leading-snug font-extrabold text-ink">
                  {review.verdictTitle}
                </p>
                <p className="mt-1 text-xs leading-snug text-ink-muted">{review.verdictSummary}</p>
              </div>
              {review.hasAnyData && (
                <span className="shrink-0 rounded-2xl bg-surface px-3 py-1.5 font-mono text-base font-extrabold text-ink tabular-nums">
                  {review.overallScore}
                </span>
              )}
            </div>
          </div>

          {/* 4 кольца ключевых метрик */}
          <div className="grid grid-cols-4 gap-1.5">
            {review.rings.map((ring) => (
              <MiniMetricRing key={ring.id} ring={ring} />
            ))}
          </div>

          {/* 4 честных блока разбора */}
          <div className="space-y-2.5">
            {review.wins.length > 0 && (
              <section className="rounded-[20px] bg-surface-raised/65 p-3.5">
                <p className="inline-flex items-center gap-1.5 text-xs font-extrabold text-sage">
                  <Award className="h-3.5 w-3.5" />
                  Где ты молодец
                </p>
                <ul className="mt-2 space-y-1.5 text-xs leading-snug text-ink">
                  {review.wins.map((item) => (
                    <li key={item} className="flex gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-sage" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {review.growth.length > 0 && (
              <section className="rounded-[20px] bg-surface-raised/65 p-3.5">
                <p className="inline-flex items-center gap-1.5 text-xs font-extrabold text-accent-bright">
                  <TrendingUp className="h-3.5 w-3.5" />
                  Где прибавил
                </p>
                <ul className="mt-2 space-y-1.5 text-xs leading-snug text-ink">
                  {review.growth.map((item) => (
                    <li key={item} className="flex gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {review.gaps.length > 0 && (
              <section className="rounded-[20px] bg-surface-raised/65 p-3.5">
                <p className="inline-flex items-center gap-1.5 text-xs font-extrabold text-terracotta">
                  <TrendingDown className="h-3.5 w-3.5" />
                  Где сбавил / недобрал
                </p>
                <ul className="mt-2 space-y-1.5 text-xs leading-snug text-ink-muted">
                  {review.gaps.map((item) => (
                    <li key={item} className="flex gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-terracotta" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section className="rounded-[20px] bg-accent-soft/65 p-3.5">
              <p className="inline-flex items-center gap-1.5 text-xs font-extrabold text-accent-bright">
                <Compass className="h-3.5 w-3.5" />
                Фокус на следующую неделю
              </p>
              <ul className="mt-2 space-y-1.5 text-xs leading-snug text-ink">
                {review.nextWeekFocus.map((item) => (
                  <li key={item} className="flex gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent-bright" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          {/* Опциональный личный разбор от ИИ-тренера */}
          <div className="space-y-2">
            {aiComment ? (
              <div className="animate-reveal rounded-[20px] bg-surface-raised p-3.5">
                <p className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-accent-bright">
                  <Sparkles className="h-3.5 w-3.5" />
                  Личный разбор от ИИ-тренера
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-ink">{aiComment}</p>
              </div>
            ) : (
              <button
                type="button"
                disabled={aiLoading}
                onClick={() => void handleRequestAiReview()}
                className="btn-subtle flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl bg-surface-raised px-4 text-xs font-extrabold text-ink disabled:opacity-55"
              >
                {aiLoading ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin text-accent-bright" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5 text-accent-bright" />
                )}
                {aiLoading ? 'Анализирую твою неделю…' : 'Личный разбор от ИИ-тренера'}
              </button>
            )}

            {aiError && (
              <p className="flex items-center gap-1.5 rounded-xl bg-terracotta-soft px-3 py-2 text-[11px] font-bold text-terracotta">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                {aiError}
              </p>
            )}
          </div>
        </div>
      )}
    </ModalDialog>
  );
}
