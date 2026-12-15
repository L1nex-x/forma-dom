import { Pause, Play } from 'lucide-react';
import { memo, useState } from 'react';
import {
  type ApparatusSpec,
  getSchematicForExercise,
  type PoseSpec,
} from '../../data/exerciseSchematics';
import type { Exercise } from '../../types/app';

interface ExerciseTechniqueSchematicProps {
  exercise: Exercise;
}

const BODY_MAIN = 'var(--text-ink)';
const BODY_BACK = 'var(--text-subtle)';
const JOINT_DOT = 'var(--bg-surface)';
const ACCENT = 'var(--accent)';
const ACCENT_BRIGHT = 'var(--accent-bright)';
const SAGE = 'var(--sage)';
const PROP_FILL = 'var(--bg-surface-raised)';
const LINE_STROKE = 'var(--line-strong)';

function renderApparatus(items?: ApparatusSpec[]) {
  if (!items || items.length === 0) return null;
  return items.map((item, idx) => {
    const key = `${item.kind}-${idx}`;
    if (item.kind === 'bench' && item.rect) {
      const { x, y, w, h } = item.rect;
      return (
        <g key={key}>
          <rect
            x={x}
            y={y}
            width={w}
            height={h}
            rx={6}
            fill={PROP_FILL}
            stroke={LINE_STROKE}
            strokeWidth={1.25}
          />
          <line
            x1={x + 4}
            y1={y + 3}
            x2={x + w - 4}
            y2={y + 3}
            stroke={BODY_BACK}
            strokeWidth={2}
            strokeLinecap="round"
            opacity={0.45}
          />
        </g>
      );
    }
    if (item.kind === 'box' && item.rect) {
      const { x, y, w, h } = item.rect;
      return (
        <rect
          key={key}
          x={x}
          y={y}
          width={w}
          height={h}
          rx={3}
          fill={PROP_FILL}
          stroke={LINE_STROKE}
          strokeWidth={1.25}
        />
      );
    }
    if (item.kind === 'wall' && item.rect) {
      const { x, y, w, h } = item.rect;
      return (
        <rect
          key={key}
          x={x}
          y={y}
          width={w}
          height={h}
          rx={2}
          fill={PROP_FILL}
          stroke={LINE_STROKE}
          strokeWidth={1.25}
        />
      );
    }
    if (item.kind === 'barbell' && item.x !== undefined && item.y !== undefined) {
      return (
        <g key={key}>
          <line
            x1={item.x - 14}
            y1={item.y}
            x2={item.x + 14}
            y2={item.y}
            stroke={BODY_BACK}
            strokeWidth={2.5}
            strokeLinecap="round"
          />
          <rect x={item.x - 14} y={item.y - 6} width={5} height={12} rx={2} fill={ACCENT_BRIGHT} />
          <rect x={item.x + 9} y={item.y - 6} width={5} height={12} rx={2} fill={ACCENT_BRIGHT} />
        </g>
      );
    }
    if (item.kind === 'dumbbell' && item.x !== undefined && item.y !== undefined) {
      return (
        <g key={key}>
          <line
            x1={item.x - 7}
            y1={item.y}
            x2={item.x + 7}
            y2={item.y}
            stroke={BODY_BACK}
            strokeWidth={2.2}
            strokeLinecap="round"
          />
          <rect
            x={item.x - 9}
            y={item.y - 4.5}
            width={4}
            height={9}
            rx={1.5}
            fill={ACCENT_BRIGHT}
          />
          <rect
            x={item.x + 5}
            y={item.y - 4.5}
            width={4}
            height={9}
            rx={1.5}
            fill={ACCENT_BRIGHT}
          />
        </g>
      );
    }
    return null;
  });
}

function PoseSvg({ pose, ariaLabel }: { pose: PoseSpec; ariaLabel: string }) {
  const floorY = pose.floorY ?? 98;
  const { muscle, guide, arrow } = pose;

  return (
    <svg
      viewBox="0 0 160 112"
      className="h-auto w-full select-none"
      role="img"
      aria-label={ariaLabel}
    >
      {/* Линия пола */}
      <line
        x1="10"
        y1={floorY}
        x2="150"
        y2={floorY}
        stroke={LINE_STROKE}
        strokeWidth="1.5"
        strokeLinecap="round"
      />

      {/* Скамьи, опоры, стены (на заднем плане) */}
      {renderApparatus(
        pose.apparatus?.filter((a) => a.kind === 'bench' || a.kind === 'wall' || a.kind === 'box'),
      )}

      {/* Направляющая линия техники (прямая спина, параллель, 90°) */}
      {guide && (
        <g>
          <line
            x1={guide.x1}
            y1={guide.y1}
            x2={guide.x2}
            y2={guide.y2}
            stroke={SAGE}
            strokeWidth="1.5"
            strokeDasharray="3.5 3"
            opacity="0.9"
          />
          {guide.label && (
            <text
              x={Math.min(148, Math.max(12, (guide.x1 + guide.x2) / 2))}
              y={Math.max(12, Math.min(guide.y1, guide.y2) - 5)}
              textAnchor="middle"
              fill={SAGE}
              fontSize="7.5"
              fontWeight="700"
              fontFamily="system-ui, sans-serif"
            >
              {guide.label}
            </text>
          )}
        </g>
      )}

      {/* Задняя нога (если видна в позе) */}
      {pose.backKnee && pose.backAnkle && (
        <g opacity="0.5">
          <line
            x1={pose.hip.x}
            y1={pose.hip.y}
            x2={pose.backKnee.x}
            y2={pose.backKnee.y}
            stroke={BODY_BACK}
            strokeWidth="7"
            strokeLinecap="round"
          />
          <line
            x1={pose.backKnee.x}
            y1={pose.backKnee.y}
            x2={pose.backAnkle.x}
            y2={pose.backAnkle.y}
            stroke={BODY_BACK}
            strokeWidth="5.8"
            strokeLinecap="round"
          />
        </g>
      )}

      {/* Задняя рука (если видна в позе) */}
      {pose.backElbow && pose.backHand && (
        <g opacity="0.52">
          <line
            x1={pose.shoulder.x}
            y1={pose.shoulder.y}
            x2={pose.backElbow.x}
            y2={pose.backElbow.y}
            stroke={BODY_BACK}
            strokeWidth="6"
            strokeLinecap="round"
          />
          <line
            x1={pose.backElbow.x}
            y1={pose.backElbow.y}
            x2={pose.backHand.x}
            y2={pose.backHand.y}
            stroke={BODY_BACK}
            strokeWidth="5"
            strokeLinecap="round"
          />
        </g>
      )}

      {/* Основная нога: бедро + голень */}
      <line
        x1={pose.hip.x}
        y1={pose.hip.y}
        x2={pose.knee.x}
        y2={pose.knee.y}
        stroke={BODY_MAIN}
        strokeWidth="8"
        strokeLinecap="round"
      />
      <line
        x1={pose.knee.x}
        y1={pose.knee.y}
        x2={pose.ankle.x}
        y2={pose.ankle.y}
        stroke={BODY_MAIN}
        strokeWidth="6.4"
        strokeLinecap="round"
      />

      {/* Корпус (атлетичная капсула от таза до плеча) */}
      <line
        x1={pose.hip.x}
        y1={pose.hip.y}
        x2={pose.shoulder.x}
        y2={pose.shoulder.y}
        stroke={BODY_MAIN}
        strokeWidth="11.5"
        strokeLinecap="round"
      />

      {/* Голова */}
      <circle cx={pose.head.x} cy={pose.head.y} r="7.2" fill={BODY_MAIN} />

      {/* Подсветка целевой мышцы (в цвете темы --accent) */}
      <ellipse
        cx={muscle.cx}
        cy={muscle.cy}
        rx={muscle.rx}
        ry={muscle.ry}
        transform={muscle.rotate ? `rotate(${muscle.rotate} ${muscle.cx} ${muscle.cy})` : undefined}
        fill={ACCENT}
        fillOpacity="0.45"
        stroke={ACCENT_BRIGHT}
        strokeWidth="1.6"
      />

      {/* Передняя рука: плечо-локоть-кисть */}
      <line
        x1={pose.shoulder.x}
        y1={pose.shoulder.y}
        x2={pose.elbow.x}
        y2={pose.elbow.y}
        stroke={BODY_MAIN}
        strokeWidth="6.4"
        strokeLinecap="round"
      />
      <line
        x1={pose.elbow.x}
        y1={pose.elbow.y}
        x2={pose.hand.x}
        y2={pose.hand.y}
        stroke={BODY_MAIN}
        strokeWidth="5.4"
        strokeLinecap="round"
      />

      {/* Аккуратные точки ключевых суставов для считывания углов */}
      <circle cx={pose.shoulder.x} cy={pose.shoulder.y} r="2.2" fill={JOINT_DOT} />
      <circle cx={pose.elbow.x} cy={pose.elbow.y} r="1.9" fill={JOINT_DOT} />
      <circle cx={pose.hip.x} cy={pose.hip.y} r="2.2" fill={JOINT_DOT} />
      <circle cx={pose.knee.x} cy={pose.knee.y} r="1.9" fill={JOINT_DOT} />

      {/* Снаряды в руках (штанга / гантели — поверх кистей) */}
      {renderApparatus(
        pose.apparatus?.filter((a) => a.kind === 'barbell' || a.kind === 'dumbbell'),
      )}

      {/* Яркая стрелка траектории движения */}
      {arrow && (
        <g>
          <path
            d={arrow.path}
            fill="none"
            stroke={ACCENT_BRIGHT}
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeDasharray="3.5 2.5"
          />
          <polygon
            points="0,-3.6 6.5,0 0,3.6"
            fill={ACCENT_BRIGHT}
            transform={`translate(${arrow.tipX} ${arrow.tipY}) rotate(${arrow.angleDeg})`}
          />
        </g>
      )}
    </svg>
  );
}

/**
 * Понятная двухфазная векторная схема техники упражнения (v5.0):
 * — Две чёткие фазы «1. Старт → 2. Пик» рядом с подсветкой рабочей мышцы и траекторией;
 * — Переключатель «Показать движение» (чистая GPU-анимация opacity без JS-таймеров);
 * — 3 ультра-короткие подсказки под схемой: Исходная · Движение и дыхание · Частая ошибка.
 */
export const ExerciseTechniqueSchematic = memo(function ExerciseTechniqueSchematic({
  exercise,
}: ExerciseTechniqueSchematicProps) {
  const [motionMode, setMotionMode] = useState(false);
  const spec = getSchematicForExercise(exercise);

  return (
    <div className="space-y-2.5">
      {/* Шапка схемы: целевая мышца + кнопка показа движения */}
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-accent-bright">
          <span className="h-2 w-2 rounded-full bg-accent" />
          {spec.targetMuscle}
        </span>

        <button
          type="button"
          onClick={() => setMotionMode((v) => !v)}
          className={`btn-subtle inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-extrabold ${
            motionMode
              ? 'bg-accent text-accent-on'
              : 'bg-surface-raised text-ink-muted hover:text-ink'
          }`}
          aria-pressed={motionMode}
        >
          {motionMode ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3 fill-current" />}
          {motionMode ? '2 фазы' : 'Показать движение'}
        </button>
      </div>

      {/* Векторный блок: 2 фазы рядом ИЛИ плавное движение */}
      {motionMode ? (
        <div className="relative overflow-hidden rounded-2xl border border-line bg-surface-raised/60 px-4 py-2.5">
          <div className="relative mx-auto max-w-[230px]">
            <div className="schematic-phase-a">
              <PoseSvg pose={spec.phase1} ariaLabel={`${exercise.name} — ${spec.phase1Label}`} />
            </div>
            <div className="schematic-phase-b pointer-events-none absolute inset-0">
              <PoseSvg pose={spec.phase2} ariaLabel={`${exercise.name} — ${spec.phase2Label}`} />
            </div>
          </div>
          <div className="mt-1 flex items-center justify-center gap-3 text-[10.5px] font-bold text-ink-muted">
            <span>{spec.phase1Label}</span>
            <span className="text-accent-bright">⇄</span>
            <span>{spec.phase2Label}</span>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-2xl border border-line bg-surface-raised/60 p-2">
            <span className="block px-1 text-[10px] font-extrabold text-ink-muted">
              {spec.phase1Label}
            </span>
            <PoseSvg pose={spec.phase1} ariaLabel={`${exercise.name} — ${spec.phase1Label}`} />
          </div>
          <div className="rounded-2xl border border-line bg-surface-raised/60 p-2">
            <span className="block px-1 text-[10px] font-extrabold text-accent-bright">
              {spec.phase2Label}
            </span>
            <PoseSvg pose={spec.phase2} ariaLabel={`${exercise.name} — ${spec.phase2Label}`} />
          </div>
        </div>
      )}

      {/* 3 короткие, мгновенно считываемые технические опоры */}
      <div className="grid gap-1.5 text-[11.5px] leading-snug">
        <div className="rounded-xl bg-surface-raised/65 px-2.5 py-2">
          <span className="font-extrabold text-ink">Исходная: </span>
          <span className="text-ink-muted">{spec.cues.start}</span>
        </div>
        <div className="rounded-xl bg-surface-raised/65 px-2.5 py-2">
          <span className="font-extrabold text-sage">Движение и дыхание: </span>
          <span className="text-ink-muted">{spec.cues.motionBreath}</span>
        </div>
        <div className="rounded-xl bg-terracotta-soft/55 px-2.5 py-2">
          <span className="font-extrabold text-terracotta">Частая ошибка: </span>
          <span className="text-ink-muted">{spec.cues.commonMistake}</span>
        </div>
      </div>
    </div>
  );
});
