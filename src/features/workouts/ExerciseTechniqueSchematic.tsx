import { Pause, Play } from 'lucide-react';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  type AnatomicalMuscleId,
  type AnatomicalPose,
  type ApparatusSpec,
  getSchematicForExercise,
  type Vec2,
} from '../../data/exerciseSchematics';
import type { Exercise } from '../../types/app';

interface ExerciseTechniqueSchematicProps {
  exercise: Exercise;
}

type PlaybackMode = 'animate' | 'start' | 'peak';

const BODY_NEAR_FILL = 'var(--text-ink)';
const BODY_NEAR_STROKE = 'var(--bg-canvas)';
const BODY_FAR_FILL = 'var(--text-subtle)';
const ACCENT = 'var(--accent)';
const ACCENT_BRIGHT = 'var(--accent-bright)';
const SAGE = 'var(--sage)';
const PROP_FILL = 'var(--bg-surface-raised)';
const LINE_STROKE = 'var(--border-strong)';

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpVec(a: Vec2, b: Vec2, t: number): Vec2 {
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) };
}

function lerpOptVec(a: Vec2 | undefined, b: Vec2 | undefined, t: number): Vec2 | undefined {
  if (!a || !b) return a ?? b;
  return lerpVec(a, b, t);
}

/** Плавная кривая повторения: Старт → плавно к Пику → короткая фиксация → плавный возврат */
function cyclePhaseAndBreath(elapsedSec: number): {
  t: number;
  direction: 'toPeak' | 'toStart' | 'hold';
} {
  const period = 3.1;
  const u = (elapsedSec % period) / period; // 0..1
  if (u < 0.42) {
    const k = u / 0.42;
    return { t: 0.5 - 0.5 * Math.cos(Math.PI * k), direction: 'toPeak' };
  }
  if (u < 0.54) {
    return { t: 1, direction: 'hold' };
  }
  if (u < 0.92) {
    const k = (u - 0.54) / 0.38;
    return { t: 0.5 + 0.5 * Math.cos(Math.PI * k), direction: 'toStart' };
  }
  return { t: 0, direction: 'hold' };
}

function interpolatePose(p1: AnatomicalPose, p2: AnatomicalPose, t: number): AnatomicalPose {
  const app1 = p1.apparatus ?? [];
  const app2 = p2.apparatus ?? [];
  const apparatus: ApparatusSpec[] = app1.map((item, idx) => {
    const other = app2[idx];
    if (!other || other.kind !== item.kind) return item;
    if (
      item.x !== undefined &&
      item.y !== undefined &&
      other.x !== undefined &&
      other.y !== undefined
    ) {
      return { ...item, x: lerp(item.x, other.x, t), y: lerp(item.y, other.y, t) };
    }
    return item;
  });

  return {
    floorY: lerp(p1.floorY, p2.floorY, t),
    viewMode: p1.viewMode,
    facing: p1.facing,
    activeArm: p1.activeArm,
    head: lerpVec(p1.head, p2.head, t),
    neck: lerpVec(p1.neck, p2.neck, t),
    shoulder: lerpVec(p1.shoulder, p2.shoulder, t),
    hip: lerpVec(p1.hip, p2.hip, t),
    elbow: lerpVec(p1.elbow, p2.elbow, t),
    hand: lerpVec(p1.hand, p2.hand, t),
    knee: lerpVec(p1.knee, p2.knee, t),
    ankle: lerpVec(p1.ankle, p2.ankle, t),
    toe: lerpVec(p1.toe, p2.toe, t),
    farShoulder: lerpOptVec(p1.farShoulder, p2.farShoulder, t),
    farHip: lerpOptVec(p1.farHip, p2.farHip, t),
    farElbow: lerpOptVec(p1.farElbow, p2.farElbow, t),
    farHand: lerpOptVec(p1.farHand, p2.farHand, t),
    farKnee: lerpOptVec(p1.farKnee, p2.farKnee, t),
    farAnkle: lerpOptVec(p1.farAnkle, p2.farAnkle, t),
    farToe: lerpOptVec(p1.farToe, p2.farToe, t),
    apparatus,
    guide: t > 0.5 ? (p2.guide ?? p1.guide) : (p1.guide ?? p2.guide),
    arrow: t > 0.5 ? (p2.arrow ?? p1.arrow) : (p1.arrow ?? p2.arrow),
  };
}

/**
 * Строит объёмный анатомический контур сегмента тела между двумя суставами A → B
 * с реалистичным мышечным утолщением (а не палочкой одинаковой толщины!).
 */
function buildSculptedLimbPath(
  a: Vec2,
  b: Vec2,
  rA: number,
  rMidFront: number,
  rMidBack: number,
  rB: number,
  midPos = 0.42,
): string {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  // Единичная нормаль влево от вектора A → B
  const nx = -uy;
  const ny = ux;

  const mx = a.x + dx * midPos;
  const my = a.y + dy * midPos;

  const aL = { x: a.x + nx * rA, y: a.y + ny * rA };
  const aR = { x: a.x - nx * rA, y: a.y - ny * rA };
  const mL = { x: mx + nx * rMidFront, y: my + ny * rMidFront };
  const mR = { x: mx - nx * rMidBack, y: my - ny * rMidBack };
  const bL = { x: b.x + nx * rB, y: b.y + ny * rB };
  const bR = { x: b.x - nx * rB, y: b.y - ny * rB };

  // Скруглённые торцы на суставах
  const capA = { x: a.x - ux * (rA * 0.72), y: a.y - uy * (rA * 0.72) };
  const capB = { x: b.x + ux * (rB * 0.72), y: b.y + uy * (rB * 0.72) };

  const f = (n: number) => n.toFixed(1);
  return [
    `M ${f(aL.x)} ${f(aL.y)}`,
    `Q ${f(mL.x)} ${f(mL.y)} ${f(bL.x)} ${f(bL.y)}`,
    `Q ${f(capB.x)} ${f(capB.y)} ${f(bR.x)} ${f(bR.y)}`,
    `Q ${f(mR.x)} ${f(mR.y)} ${f(aR.x)} ${f(aR.y)}`,
    `Q ${f(capA.x)} ${f(capA.y)} ${f(aL.x)} ${f(aL.y)} Z`,
  ].join(' ');
}

/**
 * Строит объёмный анатомический торс (грудная клетка, талия, таз/ягодицы)
 * либо в профиль (с выпуклостью груди и ягодиц), либо в анфас (атлетичный V-силуэт).
 */
function buildAnatomicalTorsoPath(pose: AnatomicalPose): string {
  const f = (n: number) => n.toFixed(1);
  if (pose.viewMode === 'front' && pose.farShoulder && pose.farHip) {
    const sL = pose.shoulder;
    const sR = pose.farShoulder;
    const hL = pose.hip;
    const hR = pose.farHip;
    const wL = { x: lerp(sL.x, hL.x, 0.62) + 3.5, y: lerp(sL.y, hL.y, 0.62) };
    const wR = { x: lerp(sR.x, hR.x, 0.62) - 3.5, y: lerp(sR.y, hR.y, 0.62) };
    return [
      `M ${f(sL.x - 5)} ${f(sL.y - 3)}`,
      `Q ${f((sL.x + sR.x) / 2)} ${f(sL.y - 8)} ${f(sR.x + 5)} ${f(sR.y - 3)}`,
      `Q ${f(wR.x + 2)} ${f(wR.y)} ${f(hR.x + 4)} ${f(hR.y + 4)}`,
      `Q ${f((hL.x + hR.x) / 2)} ${f(hL.y + 11)} ${f(hL.x - 4)} ${f(hL.y + 4)}`,
      `Q ${f(wL.x - 2)} ${f(wL.y)} ${f(sL.x - 5)} ${f(sL.y - 3)} Z`,
    ].join(' ');
  }

  // Профиль: вектор от таза к плечу
  const sh = pose.shoulder;
  const hp = pose.hip;
  const dx = sh.x - hp.x;
  const dy = sh.y - hp.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  // Нормаль, указывающая на ПЕРЕД (грудь/живот) в зависимости от facing
  // Для стоящего вправо (ux=0, uy=-1): (-uy, ux) = (1, 0) → вправо!
  // Для отжимающегося лицом вниз вправо (facing=-1, ux=0.9, uy=-0.35): грудь смотрит вниз → инвертируем нормаль.
  const nx = -uy * pose.facing;
  const ny = ux * pose.facing;

  const chestPt = {
    x: lerp(hp.x, sh.x, 0.72) + nx * 13.5,
    y: lerp(hp.y, sh.y, 0.72) + ny * 13.5,
  };
  const bellyPt = {
    x: lerp(hp.x, sh.x, 0.34) + nx * 9.5,
    y: lerp(hp.y, sh.y, 0.34) + ny * 9.5,
  };
  const frontHip = {
    x: hp.x + nx * 9.5 - ux * 4,
    y: hp.y + ny * 9.5 - uy * 4,
  };
  const glutePt = {
    x: hp.x - nx * 12.5 - ux * 6,
    y: hp.y - ny * 12.5 - uy * 6,
  };
  const lowerBackPt = {
    x: lerp(hp.x, sh.x, 0.35) - nx * 8.5,
    y: lerp(hp.y, sh.y, 0.35) - ny * 8.5,
  };
  const upperBackPt = {
    x: lerp(hp.x, sh.x, 0.78) - nx * 11.5,
    y: lerp(hp.y, sh.y, 0.78) - ny * 11.5,
  };
  const topSh = {
    x: sh.x + ux * 6,
    y: sh.y + uy * 6,
  };

  return [
    `M ${f(topSh.x + nx * 7)} ${f(topSh.y + ny * 7)}`,
    `Q ${f(chestPt.x)} ${f(chestPt.y)} ${f(bellyPt.x)} ${f(bellyPt.y)}`,
    `Q ${f(frontHip.x)} ${f(frontHip.y)} ${f(hp.x - ux * 8)} ${f(hp.y - uy * 8)}`,
    `Q ${f(glutePt.x)} ${f(glutePt.y)} ${f(lowerBackPt.x)} ${f(lowerBackPt.y)}`,
    `Q ${f(upperBackPt.x)} ${f(upperBackPt.y)} ${f(topSh.x - nx * 7)} ${f(topSh.y - ny * 7)}`,
    `Q ${f(topSh.x)} ${f(topSh.y)} ${f(topSh.x + nx * 7)} ${f(topSh.y + ny * 7)} Z`,
  ].join(' ');
}

/** Строит аккуратную анатомическую стопу (пятка → свод → носок) */
function buildFootPath(ankle: Vec2, toe: Vec2): string {
  const dx = toe.x - ankle.x;
  const dy = toe.y - ankle.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const heel = { x: ankle.x - ux * 6, y: ankle.y - uy * 4 + 3.5 };
  const topArch = { x: lerp(ankle.x, toe.x, 0.45) + nx * 3.5, y: lerp(ankle.y, toe.y, 0.45) - 2 };
  const f = (n: number) => n.toFixed(1);
  return `M ${f(heel.x)} ${f(heel.y)} Q ${f(ankle.x)} ${f(ankle.y - 3)} ${f(topArch.x)} ${f(topArch.y)} L ${f(toe.x)} ${f(toe.y)} Q ${f(lerp(heel.x, toe.x, 0.5))} ${f(Math.max(heel.y, toe.y) + 2)} ${f(heel.x)} ${f(heel.y)} Z`;
}

/**
 * Генерирует точный анатомический SVG-контур конкретной мышечной группы,
 * жёстко привязанный к текущему положению сегментов тела.
 */
function buildMuscleOverlayPath(pose: AnatomicalPose, muscle: AnatomicalMuscleId): string | null {
  const sh = pose.shoulder;
  const hp = pose.hip;
  const dx = sh.x - hp.x;
  const dy = sh.y - hp.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy * pose.facing;
  const ny = ux * pose.facing;

  switch (muscle) {
    case 'chest': {
      if (pose.viewMode === 'front' && pose.farShoulder) {
        const cx = (sh.x + pose.farShoulder.x) / 2;
        const cy = sh.y + 11;
        return buildSculptedLimbPath(
          { x: cx - 15, y: cy },
          { x: cx + 15, y: cy },
          4,
          7.5,
          6,
          4,
          0.5,
        );
      }
      const a = { x: lerp(hp.x, sh.x, 0.86) + nx * 6, y: lerp(hp.y, sh.y, 0.86) + ny * 6 };
      const b = { x: lerp(hp.x, sh.x, 0.58) + nx * 7, y: lerp(hp.y, sh.y, 0.58) + ny * 7 };
      return buildSculptedLimbPath(a, b, 4.5, 7.5, 4.5, 4, 0.5);
    }

    case 'back_lats': {
      const a = { x: lerp(hp.x, sh.x, 0.8) - nx * 5.5, y: lerp(hp.y, sh.y, 0.8) - ny * 5.5 };
      const b = { x: lerp(hp.x, sh.x, 0.36) - nx * 5, y: lerp(hp.y, sh.y, 0.36) - ny * 5 };
      return buildSculptedLimbPath(a, b, 5.5, 4.5, 7.5, 3.8, 0.45);
    }

    case 'upper_back': {
      const a = { x: lerp(hp.x, sh.x, 0.96) - nx * 4, y: lerp(hp.y, sh.y, 0.96) - ny * 4 };
      const b = { x: lerp(hp.x, sh.x, 0.68) - nx * 7, y: lerp(hp.y, sh.y, 0.68) - ny * 7 };
      return buildSculptedLimbPath(a, b, 4.5, 4, 7, 4.5, 0.5);
    }

    case 'lower_back': {
      const a = { x: lerp(hp.x, sh.x, 0.42) - nx * 5, y: lerp(hp.y, sh.y, 0.42) - ny * 5 };
      const b = { x: lerp(hp.x, sh.x, 0.1) - nx * 5.5, y: lerp(hp.y, sh.y, 0.1) - ny * 5.5 };
      return buildSculptedLimbPath(a, b, 4, 3.5, 6.2, 4.2, 0.5);
    }

    case 'core_abs': {
      const a = { x: lerp(hp.x, sh.x, 0.55) + nx * 6.5, y: lerp(hp.y, sh.y, 0.55) + ny * 6.5 };
      const b = { x: lerp(hp.x, sh.x, 0.12) + nx * 6, y: lerp(hp.y, sh.y, 0.12) + ny * 6 };
      return buildSculptedLimbPath(a, b, 4.2, 6.5, 4, 3.8, 0.5);
    }

    case 'obliques': {
      const a = { x: lerp(hp.x, sh.x, 0.52) + nx * 2, y: lerp(hp.y, sh.y, 0.52) + ny * 2 };
      const b = { x: lerp(hp.x, sh.x, 0.12) + nx * 1.5, y: lerp(hp.y, sh.y, 0.12) + ny * 1.5 };
      return buildSculptedLimbPath(a, b, 4.5, 5.5, 5.5, 4.2, 0.5);
    }

    case 'delts': {
      const activeSh = pose.activeArm === 'far' && pose.farShoulder ? pose.farShoulder : sh;
      const activeEl = pose.activeArm === 'far' && pose.farElbow ? pose.farElbow : pose.elbow;
      const a = activeSh;
      const b = lerpVec(activeSh, activeEl, 0.38);
      return buildSculptedLimbPath(a, b, 7.2, 8.2, 8.2, 5.4, 0.42);
    }

    case 'biceps': {
      const activeSh = pose.activeArm === 'far' && pose.farShoulder ? pose.farShoulder : sh;
      const activeEl = pose.activeArm === 'far' && pose.farElbow ? pose.farElbow : pose.elbow;
      const a = lerpVec(activeSh, activeEl, 0.22);
      const b = lerpVec(activeSh, activeEl, 0.86);
      return buildSculptedLimbPath(a, b, 3.8, 6.6, 3.2, 3.2, 0.48);
    }

    case 'triceps': {
      const activeSh = pose.activeArm === 'far' && pose.farShoulder ? pose.farShoulder : sh;
      const activeEl = pose.activeArm === 'far' && pose.farElbow ? pose.farElbow : pose.elbow;
      const a = lerpVec(activeSh, activeEl, 0.18);
      const b = lerpVec(activeSh, activeEl, 0.84);
      return buildSculptedLimbPath(a, b, 3.8, 3.0, 6.8, 3.2, 0.46);
    }

    case 'glutes': {
      const a = { x: hp.x - nx * 5 + ux * 4, y: hp.y - ny * 5 + uy * 4 };
      const b = { x: hp.x - nx * 7 - ux * 9, y: hp.y - ny * 7 - uy * 9 };
      return buildSculptedLimbPath(a, b, 6.8, 6, 9.2, 6.2, 0.5);
    }

    case 'quads': {
      const a = lerpVec(hp, pose.knee, 0.14);
      const b = lerpVec(hp, pose.knee, 0.86);
      return buildSculptedLimbPath(a, b, 5.2, 8.5, 3.8, 4.2, 0.44);
    }

    case 'hamstrings': {
      const a = lerpVec(hp, pose.knee, 0.16);
      const b = lerpVec(hp, pose.knee, 0.84);
      return buildSculptedLimbPath(a, b, 5.0, 3.4, 8.2, 3.8, 0.46);
    }

    case 'calves': {
      const a = lerpVec(pose.knee, pose.ankle, 0.14);
      const b = lerpVec(pose.knee, pose.ankle, 0.74);
      return buildSculptedLimbPath(a, b, 3.8, 3.0, 7.4, 2.8, 0.36);
    }
  }
}

function renderApparatusLayer(items: ApparatusSpec[] | undefined, layer: 'back' | 'front') {
  if (!items || items.length === 0) return null;
  return items.map((item, idx) => {
    const key = `${item.kind}-${idx}`;
    if (layer === 'back') {
      if (item.kind === 'bench' && item.rect) {
        const { x, y, w, h } = item.rect;
        return (
          <g key={key}>
            <rect
              x={x + 4}
              y={y + 10}
              width={w - 8}
              height={h - 10}
              rx={4}
              fill={PROP_FILL}
              stroke={LINE_STROKE}
              strokeWidth={1.2}
            />
            <rect
              x={x}
              y={y}
              width={w}
              height={13}
              rx={5}
              fill={PROP_FILL}
              stroke={LINE_STROKE}
              strokeWidth={1.5}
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
            rx={3.5}
            fill={PROP_FILL}
            stroke={LINE_STROKE}
            strokeWidth={1.4}
          />
        );
      }
      if (item.kind === 'wall' && item.rect) {
        const { x, y, w, h } = item.rect;
        return (
          <g key={key}>
            <rect
              x={x}
              y={y}
              width={w}
              height={h}
              rx={2}
              fill={PROP_FILL}
              stroke={LINE_STROKE}
              strokeWidth={1.4}
            />
            <line
              x1={x + w}
              y1={y}
              x2={x + w}
              y2={y + h}
              stroke={BODY_FAR_FILL}
              strokeWidth={2}
              opacity={0.45}
            />
          </g>
        );
      }
      return null;
    }

    // Передний слой: гантель, штанга, рюкзак
    if (item.kind === 'barbell' && item.x !== undefined && item.y !== undefined) {
      return (
        <g key={key}>
          <line
            x1={item.x - 22}
            y1={item.y}
            x2={item.x + 22}
            y2={item.y}
            stroke={BODY_FAR_FILL}
            strokeWidth={3.2}
            strokeLinecap="round"
          />
          <rect
            x={item.x - 23}
            y={item.y - 10}
            width={6.5}
            height={20}
            rx={2.5}
            fill={ACCENT}
            stroke={BODY_NEAR_STROKE}
            strokeWidth={1}
          />
          <rect
            x={item.x - 16}
            y={item.y - 7.5}
            width={4.5}
            height={15}
            rx={1.8}
            fill={ACCENT_BRIGHT}
          />
          <rect
            x={item.x + 11.5}
            y={item.y - 7.5}
            width={4.5}
            height={15}
            rx={1.8}
            fill={ACCENT_BRIGHT}
          />
          <rect
            x={item.x + 16.5}
            y={item.y - 10}
            width={6.5}
            height={20}
            rx={2.5}
            fill={ACCENT}
            stroke={BODY_NEAR_STROKE}
            strokeWidth={1}
          />
        </g>
      );
    }
    if (item.kind === 'dumbbell' && item.x !== undefined && item.y !== undefined) {
      return (
        <g key={key}>
          <line
            x1={item.x - 11}
            y1={item.y}
            x2={item.x + 11}
            y2={item.y}
            stroke={BODY_FAR_FILL}
            strokeWidth={3}
            strokeLinecap="round"
          />
          <rect
            x={item.x - 14}
            y={item.y - 7}
            width={6}
            height={14}
            rx={2.2}
            fill={ACCENT}
            stroke={BODY_NEAR_STROKE}
            strokeWidth={1}
          />
          <rect
            x={item.x + 8}
            y={item.y - 7}
            width={6}
            height={14}
            rx={2.2}
            fill={ACCENT}
            stroke={BODY_NEAR_STROKE}
            strokeWidth={1}
          />
        </g>
      );
    }
    if (item.kind === 'backpack' && item.x !== undefined && item.y !== undefined) {
      return (
        <rect
          key={key}
          x={item.x - 11}
          y={item.y - 16}
          width={22}
          height={15}
          rx={5}
          fill={PROP_FILL}
          stroke={ACCENT_BRIGHT}
          strokeWidth={1.6}
        />
      );
    }
    return null;
  });
}

function AnatomicalFigureSvg({
  pose,
  primaryMuscles,
  secondaryMuscles,
  contractionRatio,
  ariaLabel,
}: {
  pose: AnatomicalPose;
  primaryMuscles: AnatomicalMuscleId[];
  secondaryMuscles: AnatomicalMuscleId[];
  contractionRatio: number;
  ariaLabel: string;
}) {
  const floorY = pose.floorY;
  const torsoPath = buildAnatomicalTorsoPath(pose);
  const neckPath = buildSculptedLimbPath(pose.neck, pose.shoulder, 4.6, 5.2, 5.2, 5.6, 0.5);

  const headAngle =
    (Math.atan2(pose.head.y - pose.neck.y, pose.head.x - pose.neck.x) * 180) / Math.PI;

  const primaryOpacity = 0.52 + contractionRatio * 0.36;
  const secondaryOpacity = 0.26 + contractionRatio * 0.18;

  const isFront = pose.viewMode === 'front';
  const farHipPt = pose.farHip ?? pose.hip;
  const farShPt = pose.farShoulder ?? pose.shoulder;

  // В односторонних упражнениях нерабочая рука всегда приглушена (опора/баланс), а рабочая — в полном контрасте!
  const isOneArmFar = pose.activeArm === 'far';
  const isOneArmNear = pose.activeArm === 'near';

  const farLegFill = isFront ? BODY_NEAR_FILL : BODY_FAR_FILL;
  const farLegOpacity = isFront ? 0.9 : 0.36;

  const farArmFill = isOneArmFar || (isFront && !isOneArmNear) ? BODY_NEAR_FILL : BODY_FAR_FILL;
  const farArmOpacity = isOneArmFar ? 0.98 : isFront && !isOneArmNear ? 0.92 : 0.34;
  const farArmStroke = isOneArmFar ? ACCENT_BRIGHT : BODY_NEAR_STROKE;
  const farArmStrokeWidth = isOneArmFar ? 1.4 : 1;

  const nearArmFill = isOneArmFar ? BODY_FAR_FILL : BODY_NEAR_FILL;
  const nearArmOpacity = isOneArmFar ? 0.34 : 0.98;
  const nearArmStroke = isOneArmNear ? ACCENT_BRIGHT : BODY_NEAR_STROKE;
  const nearArmStrokeWidth = isOneArmNear ? 1.4 : 1;

  return (
    <svg
      viewBox="0 0 280 172"
      className="h-auto w-full select-none"
      role="img"
      aria-label={ariaLabel}
    >
      {/* Чистая минималистичная линия пола без лишней сетки (/research-visuals) */}
      <line
        x1="18"
        y1={floorY}
        x2="262"
        y2={floorY}
        stroke={LINE_STROKE}
        strokeWidth="1.5"
        strokeLinecap="round"
      />

      {/* Опоры: скамья / диван / стена / подставка */}
      {renderApparatusLayer(pose.apparatus, 'back')}

      {/* Направляющая линия техники (прямая спина / параллель / 90°) — тихая пунктирная ось */}
      {pose.guide && (
        <line
          x1={pose.guide.x1}
          y1={pose.guide.y1}
          x2={pose.guide.x2}
          y2={pose.guide.y2}
          stroke={SAGE}
          strokeWidth="1.4"
          strokeDasharray="3.5 3.5"
          opacity="0.82"
        />
      )}

      {/* 1. ЗАДНИЙ СЛОЙ: дальняя нога и дальняя рука (либо активная правая рука в анфасе) */}
      {pose.farKnee && pose.farAnkle && (
        <g opacity={farLegOpacity}>
          <path
            d={buildSculptedLimbPath(farHipPt, pose.farKnee, 8.6, 9.2, 8.0, 6.2, 0.42)}
            fill={farLegFill}
          />
          <path
            d={buildSculptedLimbPath(pose.farKnee, pose.farAnkle, 5.6, 5.2, 7.0, 3.8, 0.34)}
            fill={farLegFill}
          />
          {pose.farToe && <path d={buildFootPath(pose.farAnkle, pose.farToe)} fill={farLegFill} />}
        </g>
      )}
      {!isOneArmFar && pose.farElbow && pose.farHand && (
        <g opacity={farArmOpacity}>
          <path
            d={buildSculptedLimbPath(farShPt, pose.farElbow, 6.2, 6.4, 6.0, 4.6, 0.45)}
            fill={farArmFill}
          />
          <path
            d={buildSculptedLimbPath(pose.farElbow, pose.farHand, 4.5, 4.8, 4.4, 3.2, 0.35)}
            fill={farArmFill}
          />
          <circle cx={pose.farHand.x} cy={pose.farHand.y} r="3.6" fill={farArmFill} />
        </g>
      )}

      {/* 2. ОСНОВНОЙ СЛОЙ: ближняя нога */}
      <g>
        <path
          d={buildSculptedLimbPath(pose.hip, pose.knee, 9.2, 10.4, 8.6, 6.4, 0.42)}
          fill={BODY_NEAR_FILL}
          stroke={BODY_NEAR_STROKE}
          strokeWidth="1"
          opacity="0.9"
        />
        <path
          d={buildSculptedLimbPath(pose.knee, pose.ankle, 5.8, 5.2, 7.6, 3.8, 0.34)}
          fill={BODY_NEAR_FILL}
          stroke={BODY_NEAR_STROKE}
          strokeWidth="1"
          opacity="0.9"
        />
        <path
          d={buildFootPath(pose.ankle, pose.toe)}
          fill={BODY_NEAR_FILL}
          stroke={BODY_NEAR_STROKE}
          strokeWidth="0.9"
          opacity="0.92"
        />
      </g>

      {/* 3. ТОРС, ШЕЯ И ГОЛОВА */}
      <g>
        <path
          d={neckPath}
          fill={BODY_NEAR_FILL}
          stroke={BODY_NEAR_STROKE}
          strokeWidth="0.9"
          opacity="0.92"
        />
        <path
          d={torsoPath}
          fill={BODY_NEAR_FILL}
          stroke={BODY_NEAR_STROKE}
          strokeWidth="1.1"
          opacity="0.94"
        />
        <ellipse
          cx={pose.head.x}
          cy={pose.head.y}
          rx="9.8"
          ry="11"
          transform={`rotate(${(headAngle + 90).toFixed(1)} ${pose.head.x.toFixed(1)} ${pose.head.y.toFixed(1)})`}
          fill={BODY_NEAR_FILL}
          stroke={BODY_NEAR_STROKE}
          strokeWidth="1"
        />
      </g>

      {/* 4. АНАТОМИЧЕСКИЕ МЫШЦЫ НА КОРПУСЕ И НОГАХ */}
      {secondaryMuscles
        .filter((m) => m !== 'biceps' && m !== 'triceps' && m !== 'delts')
        .map((m) => {
          const d = buildMuscleOverlayPath(pose, m);
          if (!d) return null;
          return (
            <path
              key={`sec-${m}`}
              d={d}
              fill={SAGE}
              fillOpacity={secondaryOpacity}
              stroke={SAGE}
              strokeWidth="0.9"
              strokeOpacity="0.6"
            />
          );
        })}
      {primaryMuscles
        .filter((m) => m !== 'biceps' && m !== 'triceps' && m !== 'delts')
        .map((m) => {
          const d = buildMuscleOverlayPath(pose, m);
          if (!d) return null;
          return (
            <path
              key={`pri-${m}`}
              d={d}
              fill={ACCENT}
              fillOpacity={primaryOpacity}
              stroke={ACCENT_BRIGHT}
              strokeWidth="1.2"
            />
          );
        })}

      {/* 5. БЛИЖНЯЯ РУКА (приглушена, если в анфасе работает только правая/дальняя рука) */}
      <g opacity={nearArmOpacity}>
        <path
          d={buildSculptedLimbPath(pose.shoulder, pose.elbow, 6.6, 7.0, 6.6, 4.8, 0.44)}
          fill={nearArmFill}
          stroke={nearArmStroke}
          strokeWidth={nearArmStrokeWidth}
        />
        <path
          d={buildSculptedLimbPath(pose.elbow, pose.hand, 4.8, 5.0, 4.5, 3.4, 0.34)}
          fill={nearArmFill}
          stroke={nearArmStroke}
          strokeWidth={nearArmStrokeWidth}
        />
        <circle
          cx={pose.hand.x}
          cy={pose.hand.y}
          r="4"
          fill={nearArmFill}
          stroke={nearArmStroke}
          strokeWidth="0.9"
        />
      </g>

      {/* 5B. АКТИВНАЯ РАБОЧАЯ РУКА В АНФАСЕ (рисуется поверх торса с чётким контуром акцента) */}
      {isOneArmFar && pose.farElbow && pose.farHand && (
        <g opacity={farArmOpacity}>
          <path
            d={buildSculptedLimbPath(farShPt, pose.farElbow, 6.6, 7.0, 6.6, 4.8, 0.44)}
            fill={farArmFill}
            stroke={farArmStroke}
            strokeWidth={farArmStrokeWidth}
          />
          <path
            d={buildSculptedLimbPath(pose.farElbow, pose.farHand, 4.8, 5.0, 4.5, 3.4, 0.34)}
            fill={farArmFill}
            stroke={farArmStroke}
            strokeWidth={farArmStrokeWidth}
          />
          <circle
            cx={pose.farHand.x}
            cy={pose.farHand.y}
            r="4"
            fill={farArmFill}
            stroke={farArmStroke}
            strokeWidth="0.9"
          />
        </g>
      )}

      {/* 6. АНАТОМИЧЕСКИЕ МЫШЦЫ НА РУКАХ И ПЛЕЧАХ */}
      {secondaryMuscles
        .filter((m) => m === 'biceps' || m === 'triceps' || m === 'delts')
        .map((m) => {
          const d = buildMuscleOverlayPath(pose, m);
          if (!d) return null;
          return (
            <path
              key={`sec-arm-${m}`}
              d={d}
              fill={SAGE}
              fillOpacity={secondaryOpacity}
              stroke={SAGE}
              strokeWidth="0.9"
              strokeOpacity="0.6"
            />
          );
        })}
      {primaryMuscles
        .filter((m) => m === 'biceps' || m === 'triceps' || m === 'delts')
        .map((m) => {
          const d = buildMuscleOverlayPath(pose, m);
          if (!d) return null;
          return (
            <path
              key={`pri-arm-${m}`}
              d={d}
              fill={ACCENT}
              fillOpacity={primaryOpacity}
              stroke={ACCENT_BRIGHT}
              strokeWidth="1.2"
            />
          );
        })}

      {/* 7. СНАРЯДЫ НА ПЕРЕДНЕМ ПЛАНЕ (штанга / гантель / рюкзак) */}
      {renderApparatusLayer(pose.apparatus, 'front')}

      {/* 8. ЧИСТАЯ ВЕКТОРНАЯ СТРЕЛКА ТРАЕКТОРИИ */}
      {pose.arrow && (
        <g>
          <path
            d={pose.arrow.path}
            fill="none"
            stroke={ACCENT_BRIGHT}
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <polygon
            points="0,-4 8,0 0,4"
            fill={ACCENT_BRIGHT}
            transform={`translate(${pose.arrow.tipX} ${pose.arrow.tipY}) rotate(${pose.arrow.angleDeg})`}
          />
        </g>
      )}

      {/* 9. ПОДПИСЬ НАПРАВЛЯЮЩЕЙ ПОВЕРХ ТЕЛА (с подложкой — никогда не перекрывается руками) */}
      {pose.guide?.label &&
        (() => {
          const lx = Math.min(
            236,
            Math.max(44, pose.guide.labelX ?? (pose.guide.x1 + pose.guide.x2) / 2),
          );
          const ly = Math.max(
            16,
            Math.min(160, pose.guide.labelY ?? Math.min(pose.guide.y1, pose.guide.y2) - 8),
          );
          const pillW = Math.min(126, Math.max(46, pose.guide.label.length * 5.6 + 12));
          return (
            <g>
              <rect
                x={lx - pillW / 2}
                y={ly - 10}
                width={pillW}
                height={14}
                rx={5}
                fill="var(--bg-surface)"
                fillOpacity="0.88"
              />
              <text
                x={lx}
                y={ly}
                textAnchor="middle"
                fill={SAGE}
                fontSize="9"
                fontWeight="800"
                fontFamily="var(--font-sans)"
              >
                {pose.guide.label}
              </text>
            </g>
          );
        })()}
    </svg>
  );
}

/**
 * Объёмная анатомическая графика техники выполнения упражнения (v5.1):
 * — полноценный скульптурный человек с разделением ближней/дальней стороны и анатомическими мышцами;
 * — главные мышцы подсвечиваются текущим --accent RGB и усиливаются в пике, стабилизаторы — в --sage;
 * — плавная 120 Гц анимация Старт → Пик → Возврат с автопаузой вне экрана (IntersectionObserver)
 *   и кнопками управления «Движение | Старт | Пик» + живой индикатор дыхания (Вдох / Выдох).
 */
export const ExerciseTechniqueSchematic = memo(function ExerciseTechniqueSchematic({
  exercise,
}: ExerciseTechniqueSchematicProps) {
  const spec = useMemo(() => getSchematicForExercise(exercise), [exercise]);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [inView, setInView] = useState(true);
  const [mode, setMode] = useState<PlaybackMode>(() => {
    if (typeof window !== 'undefined') {
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const calm = document.documentElement.dataset.motion === 'calm';
      if (reduced || calm) return 'peak';
    }
    return 'animate';
  });
  const [animState, setAnimState] = useState<{
    t: number;
    direction: 'toPeak' | 'toStart' | 'hold';
  }>({ t: 0.15, direction: 'toPeak' });

  // Останавливаем rAF, когда блок техники вне экрана (0% фоновой нагрузки)
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      (entries) => {
        setInView(Boolean(entries[0]?.isIntersecting));
      },
      { threshold: 0.05 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Плавная биомеханическая интерполяция ~30–60 fps (обновляется только пока открыт и виден)
  useEffect(() => {
    if (mode !== 'animate' || !inView) return;
    let rafId = 0;
    let startMs = performance.now();
    let lastDrawMs = 0;
    let paused = document.visibilityState === 'hidden';

    const onVis = () => {
      paused = document.visibilityState === 'hidden';
      if (!paused) startMs = performance.now();
    };
    document.addEventListener('visibilitychange', onVis);

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);
      if (paused) return;
      // 24 fps достаточно для плавной 3-секундной биомеханической техники при 0 Long Tasks на 4× CPU
      if (now - lastDrawMs < 42) return;
      lastDrawMs = now;
      const elapsedSec = (now - startMs) / 1000;
      setAnimState(cyclePhaseAndBreath(elapsedSec));
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [mode, inView]);

  const effectiveT = mode === 'start' ? 0 : mode === 'peak' ? 1 : animState.t;
  const pose = useMemo(
    () => interpolatePose(spec.phase1, spec.phase2, effectiveT),
    [spec.phase1, spec.phase2, effectiveT],
  );

  const breathInfo = useMemo(() => {
    if (spec.exhalePhase === 'steady') {
      return { label: 'Ровное дыхание', isExhale: false };
    }
    if (mode === 'start') {
      return {
        label: spec.exhalePhase === 'toPeak' ? 'Вдох · старт' : 'Выдох · верх',
        isExhale: spec.exhalePhase !== 'toPeak',
      };
    }
    if (mode === 'peak') {
      return {
        label: spec.exhalePhase === 'toPeak' ? 'Выдох · пик' : 'Вдох · нижняя точка',
        isExhale: spec.exhalePhase === 'toPeak',
      };
    }
    const isExhale =
      (spec.exhalePhase === 'toPeak' && (animState.direction === 'toPeak' || effectiveT > 0.72)) ||
      (spec.exhalePhase === 'toStart' && (animState.direction === 'toStart' || effectiveT < 0.25));
    return {
      label: isExhale ? 'Выдох · усилие' : 'Вдох · опускание',
      isExhale,
    };
  }, [spec.exhalePhase, mode, animState.direction, effectiveT]);

  const currentPhaseCaption =
    effectiveT < 0.38 ? spec.phase1Label : effectiveT > 0.62 ? spec.phase2Label : 'Движение';

  return (
    <div ref={containerRef} className="space-y-2.5">
      {/* Компактная панель управления фазами: Движение | Старт | Пик */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1 rounded-full bg-surface-raised p-0.5">
          <button
            type="button"
            onClick={() => setMode((m) => (m === 'animate' ? 'peak' : 'animate'))}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-semibold ${
              mode === 'animate' ? 'bg-accent text-accent-on' : 'text-ink-muted hover:text-ink'
            }`}
            aria-pressed={mode === 'animate'}
          >
            {mode === 'animate' ? (
              <Pause className="h-3 w-3" />
            ) : (
              <Play className="h-3 w-3 fill-current" />
            )}
            Движение
          </button>
          <button
            type="button"
            onClick={() => setMode('start')}
            className={`rounded-full px-2.5 py-1 text-[10.5px] font-semibold ${
              mode === 'start' ? 'bg-surface text-ink' : 'text-ink-muted hover:text-ink'
            }`}
            aria-pressed={mode === 'start'}
          >
            Старт
          </button>
          <button
            type="button"
            onClick={() => setMode('peak')}
            className={`rounded-full px-2.5 py-1 text-[10.5px] font-semibold ${
              mode === 'peak' ? 'bg-surface text-ink' : 'text-ink-muted hover:text-ink'
            }`}
            aria-pressed={mode === 'peak'}
          >
            Пик
          </button>
        </div>

        {/* Живой индикатор дыхания */}
        <span
          className={`rounded-full px-2.5 py-1 text-[10.5px] font-semibold ${
            breathInfo.isExhale
              ? 'bg-accent-soft text-accent-bright'
              : 'bg-water-soft text-water-bright'
          }`}
        >
          {breathInfo.label}
        </span>
      </div>

      {/* Крупная студийная анатомическая сцена */}
      <div className="relative overflow-hidden rounded-[22px] bg-surface-raised/65 px-3 pt-2.5 pb-2.5">
        <div className="flex items-center justify-between gap-2 px-0.5 pb-1 text-[11px] font-semibold">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="truncate text-ink-muted">{currentPhaseCaption}</span>
            {(spec.phase1.activeArm === 'near' || spec.phase1.activeArm === 'far') && (
              <span className="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-semibold text-accent-bright">
                1 рука
              </span>
            )}
          </div>
          <span className="metric-inline shrink-0 text-[10.5px] text-ink-subtle">
            {Math.round(effectiveT * 100)}%
          </span>
        </div>

        <AnatomicalFigureSvg
          pose={pose}
          primaryMuscles={spec.primaryMuscles}
          secondaryMuscles={spec.secondaryMuscles}
          contractionRatio={effectiveT}
          ariaLabel={`${exercise.name} — анатомическая техника`}
        />

        {/* Микро-легенда мышц прямо под фигурой */}
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line/70 px-1 pt-2 text-[10.5px] font-semibold">
          <span className="inline-flex items-center gap-1.5 text-ink">
            <span className="h-2 w-2 shrink-0 rounded-full bg-accent" />
            <span>{spec.primaryLabel}</span>
          </span>
          {spec.secondaryLabel && (
            <span className="inline-flex items-center gap-1.5 text-ink-muted">
              <span className="h-2 w-2 shrink-0 rounded-full bg-sage" />
              <span>{spec.secondaryLabel}</span>
            </span>
          )}
        </div>
      </div>

      {/* 3 ультра-короткие памятки под сценой */}
      <div className="grid gap-1.5 text-[11.5px] leading-snug">
        <div className="rounded-xl bg-surface-raised/65 px-2.5 py-2">
          <span className="font-semibold text-ink">Исходная: </span>
          <span className="text-ink-muted">{spec.cues.start}</span>
        </div>
        <div className="rounded-xl bg-surface-raised/65 px-2.5 py-2">
          <span className="font-semibold text-sage">Движение и дыхание: </span>
          <span className="text-ink-muted">{spec.cues.motionBreath}</span>
        </div>
        <div className="rounded-xl bg-terracotta-soft/55 px-2.5 py-2">
          <span className="font-semibold text-terracotta">Частая ошибка: </span>
          <span className="text-ink-muted">{spec.cues.commonMistake}</span>
        </div>
      </div>
    </div>
  );
});
