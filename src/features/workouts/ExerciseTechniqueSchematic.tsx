import { Pause, Play } from 'lucide-react';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  type AnatomicalMuscleId,
  buildMotionArrowFromSpec,
  getSchematicForExercise,
  interpolateKinematicPoses,
  RIG_BONES,
  SCENE_H,
  SCENE_W,
  type SolvedApparatus,
  type SolvedPose,
  solveSchematicPhases,
  type Vec2,
} from '../../data/exerciseSchematics';
import type { Exercise } from '../../types/app';

interface ExerciseTechniqueSchematicProps {
  exercise: Exercise;
}

type PlaybackMode = 'animate' | 'start' | 'peak';

const BODY_NEAR = 'var(--text-ink)';
const BODY_FAR = 'var(--text-subtle)';
const CANVAS_BG = 'var(--bg-canvas)';
const ACCENT = 'var(--accent)';
const ACCENT_BRIGHT = 'var(--accent-bright)';
const SAGE = 'var(--sage)';
const PROP_FILL = 'var(--bg-surface-raised)';
const LINE_STROKE = 'var(--border-strong)';
const HAIRLINE = 'var(--border-hairline)';

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpVec(a: Vec2, b: Vec2, t: number): Vec2 {
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) };
}

/** Плавная кривая повторения: Старт → Пик → короткая фиксация → возврат */
function cyclePhaseAndBreath(elapsedSec: number): {
  t: number;
  direction: 'toPeak' | 'toStart' | 'hold';
} {
  const period = 3.2;
  const u = (elapsedSec % period) / period;
  if (u < 0.42) {
    const k = u / 0.42;
    return { t: 0.5 - 0.5 * Math.cos(Math.PI * k), direction: 'toPeak' };
  }
  if (u < 0.56) {
    return { t: 1, direction: 'hold' };
  }
  if (u < 0.92) {
    const k = (u - 0.56) / 0.36;
    return { t: 0.5 + 0.5 * Math.cos(Math.PI * k), direction: 'toStart' };
  }
  return { t: 0, direction: 'hold' };
}

/**
 * Скульптурная сужающаяся капсула конечности (A → B) с мягким анатомическим объёмом.
 * Рисуется с идеально скруглёнными суставами без резких стыков.
 */
function buildTaperedSegment(
  a: Vec2,
  b: Vec2,
  rA: number,
  rB: number,
  bulgeFront = 0,
  bulgeBack = 0,
  bulgeAt = 0.4,
): string {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;

  const mx = a.x + dx * bulgeAt;
  const my = a.y + dy * bulgeAt;
  const rMidBase = lerp(rA, rB, bulgeAt);

  const aL = { x: a.x + nx * rA, y: a.y + ny * rA };
  const aR = { x: a.x - nx * rA, y: a.y - ny * rA };
  const mL = { x: mx + nx * (rMidBase + bulgeFront), y: my + ny * (rMidBase + bulgeFront) };
  const mR = { x: mx - nx * (rMidBase + bulgeBack), y: my - ny * (rMidBase + bulgeBack) };
  const bL = { x: b.x + nx * rB, y: b.y + ny * rB };
  const bR = { x: b.x - nx * rB, y: b.y - ny * rB };

  const f = (n: number) => n.toFixed(1);
  return [
    `M ${f(aL.x)} ${f(aL.y)}`,
    `Q ${f(mL.x)} ${f(mL.y)} ${f(bL.x)} ${f(bL.y)}`,
    `A ${f(rB)} ${f(rB)} 0 0 0 ${f(bR.x)} ${f(bR.y)}`,
    `Q ${f(mR.x)} ${f(mR.y)} ${f(aR.x)} ${f(aR.y)}`,
    `A ${f(rA)} ${f(rA)} 0 0 0 ${f(aL.x)} ${f(aL.y)} Z`,
  ].join(' ');
}

/** Атлетичный силуэт торса (V-форма в анфасе, анатомическая грудь/талия/таз в профиле) */
function buildTorsoPath(pose: SolvedPose): string {
  const f = (n: number) => n.toFixed(1);
  if (pose.viewMode === 'front') {
    const sL = pose.shoulder;
    const sR = pose.farShoulder;
    const hL = pose.hip;
    const hR = pose.farHip;
    const topMid = lerpVec(sL, sR, 0.5);
    const botMid = lerpVec(hL, hR, 0.5);
    const axisX = topMid.x - botMid.x;
    const axisY = topMid.y - botMid.y;
    const axisLen = Math.hypot(axisX, axisY) || 1;
    const ux = axisX / axisLen;
    const uy = axisY / axisLen;
    const px = -uy;
    const py = ux;

    const shL = { x: sL.x - px * 4.5, y: sL.y - py * 4.5 };
    const shR = { x: sR.x + px * 4.5, y: sR.y + py * 4.5 };
    const trapMid = { x: topMid.x + ux * 5.5, y: topMid.y + uy * 5.5 };
    const waistL = {
      x: lerp(hL.x, sL.x, 0.44) + px * 2.2,
      y: lerp(hL.y, sL.y, 0.44) + py * 2.2,
    };
    const waistR = {
      x: lerp(hR.x, sR.x, 0.44) - px * 2.2,
      y: lerp(hR.y, sR.y, 0.44) - py * 2.2,
    };
    const hipL = { x: hL.x - px * 4.0, y: hL.y - py * 4.0 };
    const hipR = { x: hR.x + px * 4.0, y: hR.y + py * 4.0 };
    const pelvisBot = { x: botMid.x - ux * 8.0, y: botMid.y - uy * 8.0 };

    return [
      `M ${f(shL.x)} ${f(shL.y)}`,
      `Q ${f(trapMid.x)} ${f(trapMid.y)} ${f(shR.x)} ${f(shR.y)}`,
      `Q ${f(waistR.x)} ${f(waistR.y)} ${f(hipR.x)} ${f(hipR.y)}`,
      `Q ${f(pelvisBot.x)} ${f(pelvisBot.y)} ${f(hipL.x)} ${f(hipL.y)}`,
      `Q ${f(waistL.x)} ${f(waistL.y)} ${f(shL.x)} ${f(shL.y)} Z`,
    ].join(' ');
  }

  const sh = pose.shoulder;
  const hp = pose.hip;
  const dx = sh.x - hp.x;
  const dy = sh.y - hp.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  // Нормаль вперёд (к груди/животу)
  const nx = -uy * pose.facing * pose.chestSign;
  const ny = ux * pose.facing * pose.chestSign;

  const topF = { x: sh.x + ux * 5 + nx * 6.5, y: sh.y + uy * 5 + ny * 6.5 };
  const topB = { x: sh.x + ux * 5 - nx * 6.2, y: sh.y + uy * 5 - ny * 6.2 };
  const chest = {
    x: lerp(hp.x, sh.x, 0.72) + nx * 11.2,
    y: lerp(hp.y, sh.y, 0.72) + ny * 11.2,
  };
  const belly = {
    x: lerp(hp.x, sh.x, 0.34) + nx * 7.8,
    y: lerp(hp.y, sh.y, 0.34) + ny * 7.8,
  };
  const hipF = { x: hp.x - ux * 3 + nx * 7.6, y: hp.y - uy * 3 + ny * 7.6 };
  const pelvisB = { x: hp.x - ux * 7.5, y: hp.y - uy * 7.5 };
  const glute = { x: hp.x - ux * 3.5 - nx * 10.6, y: hp.y - uy * 3.5 - ny * 10.6 };
  const lumbar = {
    x: lerp(hp.x, sh.x, 0.36) - nx * 6.8,
    y: lerp(hp.y, sh.y, 0.36) - ny * 6.8,
  };
  const upperBack = {
    x: lerp(hp.x, sh.x, 0.78) - nx * 9.8,
    y: lerp(hp.y, sh.y, 0.78) - ny * 9.8,
  };

  return [
    `M ${f(topF.x)} ${f(topF.y)}`,
    `Q ${f(chest.x)} ${f(chest.y)} ${f(belly.x)} ${f(belly.y)}`,
    `Q ${f(hipF.x)} ${f(hipF.y)} ${f(pelvisB.x)} ${f(pelvisB.y)}`,
    `Q ${f(glute.x)} ${f(glute.y)} ${f(lumbar.x)} ${f(lumbar.y)}`,
    `Q ${f(upperBack.x)} ${f(upperBack.y)} ${f(topB.x)} ${f(topB.y)}`,
    `Q ${f(sh.x + ux * 6.8)} ${f(sh.y + uy * 6.8)} ${f(topF.x)} ${f(topF.y)} Z`,
  ].join(' ');
}

/** Скульптурная спортивная стопа (плоская подошва на опоре, аккуратный контур в воздухе без шипов) */
function buildAthleticFoot(ankle: Vec2, toe: Vec2, floorY: number): string {
  const dx = toe.x - ankle.x;
  const dy = toe.y - ankle.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const f = (n: number) => n.toFixed(1);

  const isGrounded = Math.abs(Math.max(ankle.y + RIG_BONES.ankleDrop, toe.y) - floorY) < 7;
  if (isGrounded && Math.abs(dx) > 5) {
    const dir = dx >= 0 ? 1 : -1;
    const heel = { x: ankle.x - dir * 4.6, y: floorY };
    const toeFront = { x: toe.x + dir * 1.4, y: floorY };
    const instep = { x: lerp(ankle.x, toe.x, 0.48), y: lerp(ankle.y, floorY, 0.42) - 1.6 };
    const ankleBack = { x: ankle.x - dir * 2.8, y: ankle.y - 0.5 };
    return `M ${f(heel.x)} ${f(heel.y)} Q ${f(ankleBack.x)} ${f(ankleBack.y)} ${f(instep.x)} ${f(instep.y)} L ${f(toe.x)} ${f(floorY - 2.6)} Q ${f(toeFront.x)} ${f(floorY - 1.2)} ${f(toeFront.x)} ${f(floorY)} L ${f(heel.x)} ${f(heel.y)} Z`;
  }

  // В воздухе (выпады, ласточка, подтягивания, подъём ног): мягкая анатомическая капсула стопы
  return buildTaperedSegment(
    { x: ankle.x - ux * 2.6, y: ankle.y - uy * 2.6 },
    toe,
    3.6,
    2.4,
    0.8,
    0.4,
    0.45,
  );
}

/** Скульптурная голова с деликатным силуэтом подбородка (сразу видно направление взгляда) */
function renderSculptedHead(pose: SolvedPose, fill: string, opacity = 1) {
  const angle = pose.headDeg + 90;
  const { x, y } = pose.head;
  const rx = RIG_BONES.headRx;
  const ry = RIG_BONES.headRy;

  if (pose.viewMode === 'front') {
    return (
      <ellipse
        cx={x}
        cy={y}
        rx={rx}
        ry={ry}
        transform={`rotate(${angle.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})`}
        fill={fill}
        opacity={opacity}
      />
    );
  }

  // В профиле добавляем лёгкий контур лица/подбородка в сторону взгляда (facing * chestSign)
  const dir = pose.facing * pose.chestSign;
  const f = (n: number) => n.toFixed(1);
  return (
    <g
      transform={`translate(${f(x)} ${f(y)}) rotate(${angle.toFixed(1)})`}
      fill={fill}
      opacity={opacity}
    >
      <ellipse cx={0} cy={0} rx={rx} ry={ry} />
      <path
        d={`M ${f(dir * (rx * 0.45))} ${f(-ry * 0.45)} Q ${f(dir * (rx + 1.8))} ${f(0)} ${f(dir * (rx * 0.65))} ${f(ry * 0.72)} L ${f(0)} ${f(ry * 0.75)} Z`}
      />
    </g>
  );
}

/** Точечная анатомическая подсветка целевых мышц (симметрична в двустороннем анфасе, точечна в односторонних) */
function buildMuscleHighlights(pose: SolvedPose, muscle: AnatomicalMuscleId): string[] {
  const isFront = pose.viewMode === 'front';
  const isBilateralFrontArm = isFront && !pose.activeArm;
  const isBilateralFrontLeg = isFront && !pose.activeLeg;

  const midSh = isFront ? lerpVec(pose.shoulder, pose.farShoulder, 0.5) : pose.shoulder;
  const midHp = isFront ? lerpVec(pose.hip, pose.farHip, 0.5) : pose.hip;
  const dx = midSh.x - midHp.x;
  const dy = midSh.y - midHp.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy * pose.facing * pose.chestSign;
  const ny = ux * pose.facing * pose.chestSign;

  const activeSh = pose.activeArm === 'far' ? pose.farShoulder : pose.shoulder;
  const activeEl = pose.activeArm === 'far' ? pose.farElbow : pose.elbow;
  const activeHp = pose.activeLeg === 'far' ? pose.farHip : pose.hip;
  const activeKn = pose.activeLeg === 'far' ? pose.farKnee : pose.knee;
  const activeAn = pose.activeLeg === 'far' ? pose.farAnkle : pose.ankle;

  const armPairs: Array<[Vec2, Vec2]> = isBilateralFrontArm
    ? [
        [pose.shoulder, pose.elbow],
        [pose.farShoulder, pose.farElbow],
      ]
    : [[activeSh, activeEl]];

  const legPairs: Array<[Vec2, Vec2, Vec2]> = isBilateralFrontLeg
    ? [
        [pose.hip, pose.knee, pose.ankle],
        [pose.farHip, pose.farKnee, pose.farAnkle],
      ]
    : [[activeHp, activeKn, activeAn]];

  switch (muscle) {
    case 'chest': {
      if (isFront) {
        const cx = midSh.x - ux * 10;
        const cy = midSh.y - uy * 10;
        const px = -uy;
        const py = ux;
        return [
          buildTaperedSegment(
            { x: cx - px * 11, y: cy - py * 11 },
            { x: cx + px * 11, y: cy + py * 11 },
            3.6,
            3.6,
            2.8,
            2.0,
            0.5,
          ),
        ];
      }
      const a = {
        x: lerp(midHp.x, midSh.x, 0.84) + nx * 4.2,
        y: lerp(midHp.y, midSh.y, 0.84) + ny * 4.2,
      };
      const b = {
        x: lerp(midHp.x, midSh.x, 0.58) + nx * 4.8,
        y: lerp(midHp.y, midSh.y, 0.58) + ny * 4.8,
      };
      return [buildTaperedSegment(a, b, 3.4, 3.0, 3.2, 1.2, 0.5)];
    }
    case 'back_lats': {
      if (isFront) {
        const sides: Array<[Vec2, Vec2]> = isBilateralFrontArm
          ? [
              [pose.shoulder, pose.hip],
              [pose.farShoulder, pose.farHip],
            ]
          : pose.activeArm === 'far'
            ? [[pose.farShoulder, pose.farHip]]
            : [[pose.shoulder, pose.hip]];
        return sides.map(([s, h]) =>
          buildTaperedSegment(lerpVec(s, h, 0.2), lerpVec(s, h, 0.66), 3.4, 2.4, 1.8, 1.8, 0.45),
        );
      }
      const a = {
        x: lerp(midHp.x, midSh.x, 0.8) - nx * 4.4,
        y: lerp(midHp.y, midSh.y, 0.8) - ny * 4.4,
      };
      const b = {
        x: lerp(midHp.x, midSh.x, 0.36) - nx * 4.0,
        y: lerp(midHp.y, midSh.y, 0.36) - ny * 4.0,
      };
      return [buildTaperedSegment(a, b, 4.0, 2.8, 1.2, 3.2, 0.45)];
    }
    case 'upper_back': {
      if (isFront) {
        const sides: Array<[Vec2, Vec2]> = isBilateralFrontArm
          ? [
              [pose.shoulder, pose.hip],
              [pose.farShoulder, pose.farHip],
            ]
          : pose.activeArm === 'far'
            ? [[pose.farShoulder, pose.farHip]]
            : [[pose.shoulder, pose.hip]];
        return sides.map(([s, h]) =>
          buildTaperedSegment(
            lerpVec(s, midSh, 0.12),
            lerpVec(s, h, 0.28),
            3.4,
            2.8,
            1.4,
            1.4,
            0.5,
          ),
        );
      }
      const a = {
        x: lerp(midHp.x, midSh.x, 0.92) - nx * 3.2,
        y: lerp(midHp.y, midSh.y, 0.92) - ny * 3.2,
      };
      const b = {
        x: lerp(midHp.x, midSh.x, 0.66) - nx * 5.0,
        y: lerp(midHp.y, midSh.y, 0.66) - ny * 5.0,
      };
      return [buildTaperedSegment(a, b, 3.4, 3.2, 1.0, 2.6, 0.5)];
    }
    case 'lower_back': {
      const a = {
        x: lerp(midHp.x, midSh.x, 0.42) - nx * 4.0,
        y: lerp(midHp.y, midSh.y, 0.42) - ny * 4.0,
      };
      const b = {
        x: lerp(midHp.x, midSh.x, 0.1) - nx * 4.2,
        y: lerp(midHp.y, midSh.y, 0.1) - ny * 4.2,
      };
      return [buildTaperedSegment(a, b, 3.2, 3.2, 1.0, 2.2, 0.5)];
    }
    case 'core_abs': {
      if (isFront) {
        return [
          buildTaperedSegment(
            lerpVec(midHp, midSh, 0.58),
            lerpVec(midHp, midSh, 0.14),
            4.2,
            3.6,
            1.2,
            1.2,
            0.5,
          ),
        ];
      }
      const a = {
        x: lerp(midHp.x, midSh.x, 0.56) + nx * 4.6,
        y: lerp(midHp.y, midSh.y, 0.56) + ny * 4.6,
      };
      const b = {
        x: lerp(midHp.x, midSh.x, 0.12) + nx * 4.2,
        y: lerp(midHp.y, midSh.y, 0.12) + ny * 4.2,
      };
      return [buildTaperedSegment(a, b, 3.4, 3.0, 2.4, 1.0, 0.5)];
    }
    case 'obliques': {
      if (isFront) {
        const sides: Array<[Vec2, Vec2]> = isBilateralFrontArm
          ? [
              [pose.shoulder, pose.hip],
              [pose.farShoulder, pose.farHip],
            ]
          : pose.activeArm === 'far'
            ? [[pose.farShoulder, pose.farHip]]
            : [[pose.shoulder, pose.hip]];
        return sides.map(([s, h]) =>
          buildTaperedSegment(lerpVec(h, s, 0.52), lerpVec(h, s, 0.14), 2.8, 2.8, 1.2, 1.2, 0.5),
        );
      }
      const a = {
        x: lerp(midHp.x, midSh.x, 0.54) + nx * 1.4,
        y: lerp(midHp.y, midSh.y, 0.54) + ny * 1.4,
      };
      const b = {
        x: lerp(midHp.x, midSh.x, 0.14) + nx * 1.2,
        y: lerp(midHp.y, midSh.y, 0.14) + ny * 1.2,
      };
      return [buildTaperedSegment(a, b, 3.6, 3.4, 1.5, 1.5, 0.5)];
    }
    case 'delts': {
      return armPairs.map(([s, e]) =>
        buildTaperedSegment(s, lerpVec(s, e, 0.34), 5.4, 4.0, 1.2, 1.2, 0.4),
      );
    }
    case 'biceps': {
      return armPairs.map(([s, e]) =>
        buildTaperedSegment(lerpVec(s, e, 0.22), lerpVec(s, e, 0.82), 3.2, 2.8, 2.2, 0.8, 0.48),
      );
    }
    case 'triceps': {
      return armPairs.map(([s, e]) =>
        buildTaperedSegment(lerpVec(s, e, 0.2), lerpVec(s, e, 0.8), 3.2, 2.6, 0.8, 2.4, 0.46),
      );
    }
    case 'glutes': {
      const a = { x: midHp.x - nx * 4.0 + ux * 2.8, y: midHp.y - ny * 4.0 + uy * 2.8 };
      const b = { x: midHp.x - nx * 5.6 - ux * 7.2, y: midHp.y - ny * 5.6 - uy * 7.2 };
      return [buildTaperedSegment(a, b, 5.2, 4.6, 1.2, 3.2, 0.5)];
    }
    case 'quads': {
      return legPairs.map(([h, k]) =>
        buildTaperedSegment(lerpVec(h, k, 0.16), lerpVec(h, k, 0.84), 4.4, 3.4, 2.8, 0.8, 0.44),
      );
    }
    case 'hamstrings': {
      return legPairs.map(([h, k]) =>
        buildTaperedSegment(lerpVec(h, k, 0.16), lerpVec(h, k, 0.84), 4.2, 3.2, 0.8, 2.8, 0.46),
      );
    }
    case 'calves': {
      return legPairs.map(([, k, an]) =>
        buildTaperedSegment(lerpVec(k, an, 0.14), lerpVec(k, an, 0.72), 3.2, 2.3, 0.6, 2.8, 0.36),
      );
    }
  }
}

/** Равномерное кадрирование камеры (строго 1:1 по X и Y, 0% растяжения) для чистого баланса лёжа и стоя */
function computeStageCamera(
  p1: SolvedPose,
  p2: SolvedPose,
): {
  scale: number;
  tx: number;
  ty: number;
} {
  let minX = SCENE_W;
  let maxX = 0;
  let minY = SCENE_H;
  let maxY = 0;

  const include = (x: number, y: number, px = 4, py = 4) => {
    if (x - px < minX) minX = x - px;
    if (x + px > maxX) maxX = x + px;
    if (y - py < minY) minY = y - py;
    if (y + py > maxY) maxY = y + py;
  };

  for (const p of [p1, p2]) {
    include(p.head.x, p.head.y, RIG_BONES.headRx + 2, RIG_BONES.headRy + 2);
    for (const pt of [
      p.shoulder,
      p.farShoulder,
      p.hip,
      p.farHip,
      p.elbow,
      p.farElbow,
      p.hand,
      p.farHand,
      p.knee,
      p.farKnee,
      p.ankle,
      p.farAnkle,
      p.toe,
      p.farToe,
    ]) {
      include(pt.x, pt.y, 7, 7);
    }
    for (const app of p.apparatus) {
      if (app.rect) {
        include(app.rect.x, app.rect.y, 2, 2);
        include(app.rect.x + app.rect.w, app.rect.y + app.rect.h, 2, 2);
      }
      if (app.bar) {
        include(app.bar.x1 - 6, app.bar.y, 4, 4);
        include(app.bar.x2 + 6, app.bar.y, 4, 4);
      }
      if (app.x !== undefined && app.y !== undefined) {
        const px = app.kind === 'barbell' ? 25 : 16;
        const py = app.kind === 'barbell' ? 11 : 10;
        include(app.x, app.y, px, py);
      }
    }
    if (p.guide?.label) {
      const lx = Math.min(
        SCENE_W - 50,
        Math.max(50, p.guide.labelX ?? (p.guide.x1 + p.guide.x2) / 2),
      );
      const ly = Math.max(
        18,
        Math.min(SCENE_H - 14, p.guide.labelY ?? Math.min(p.guide.y1, p.guide.y2) - 8),
      );
      include(lx, ly - 4, 52, 10);
    }
    if (p.floorY + 6 > maxY) maxY = p.floorY + 6;
  }

  const padX = 24;
  const padTop = 18;
  const padBot = 14;
  const contentW = Math.max(100, maxX - minX + padX * 2);
  const contentH = Math.max(76, maxY - minY + padTop + padBot);

  // Строго равномерный зум (одинаковый по X и Y), чтобы лёжа фигура не терялась внизу сцены
  const scale = Math.min(1.28, Math.max(1.0, Math.min(SCENE_W / contentW, SCENE_H / contentH)));
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const tx = SCENE_W / 2 - cx * scale;
  // Лёгкий акцент к нижней трети сохраняет ощущение опоры пола
  let ty = SCENE_H * 0.54 - cy * scale;
  const maxFloorScreenY = SCENE_H - 12;
  if (p1.floorY * scale + ty > maxFloorScreenY) {
    ty = maxFloorScreenY - p1.floorY * scale;
  }
  if (minY * scale + ty < 12) {
    ty = 12 - minY * scale;
  }
  return { scale, tx, ty };
}

/** Отрисовка спортивных опор и снарядов в едином стиле Концепта B */
function renderApparatus(items: SolvedApparatus[], layer: 'back' | 'front') {
  if (items.length === 0) return null;
  return items.map((item, idx) => {
    const key = `${item.kind}-${layer}-${idx}`;

    if (layer === 'back') {
      if (item.kind === 'bench' && item.rect) {
        const { x, y, w, h } = item.rect;
        return (
          <g key={key}>
            <rect
              x={x + 5}
              y={y + 10}
              width={Math.max(4, w - 10)}
              height={Math.max(4, h - 10)}
              rx={3}
              fill={PROP_FILL}
              stroke={HAIRLINE}
              strokeWidth={1.2}
            />
            <rect
              x={x}
              y={y}
              width={w}
              height={11}
              rx={4.5}
              fill={PROP_FILL}
              stroke={LINE_STROKE}
              strokeWidth={1.3}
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
            strokeWidth={1.3}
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
              stroke={HAIRLINE}
              strokeWidth={1.2}
            />
            <line x1={x + w} y1={y} x2={x + w} y2={y + h} stroke={LINE_STROKE} strokeWidth={1.6} />
          </g>
        );
      }
      if (item.kind === 'pullup_bar' && item.bar) {
        const { x1, x2, y, posts } = item.bar;
        return (
          <g key={key}>
            {posts && (
              <>
                <line x1={x1} y1={y} x2={x1} y2={192} stroke={HAIRLINE} strokeWidth={2.5} />
                <line x1={x2} y1={y} x2={x2} y2={192} stroke={HAIRLINE} strokeWidth={2.5} />
              </>
            )}
            <line
              x1={x1 - 6}
              y1={y}
              x2={x2 + 6}
              y2={y}
              stroke={LINE_STROKE}
              strokeWidth={4}
              strokeLinecap="round"
            />
          </g>
        );
      }
      if (
        item.kind === 'band' &&
        item.x !== undefined &&
        item.y !== undefined &&
        item.x2 !== undefined &&
        item.y2 !== undefined
      ) {
        return (
          <line
            key={key}
            x1={item.x}
            y1={item.y}
            x2={item.x2}
            y2={item.y2}
            stroke={ACCENT_BRIGHT}
            strokeWidth={2.4}
            strokeDasharray="4 2"
            strokeLinecap="round"
          />
        );
      }
      return null;
    }

    // Передний слой: гантель, штанга, гиря, рюкзак
    if (item.kind === 'barbell' && item.x !== undefined && item.y !== undefined) {
      return (
        <g
          key={key}
          transform={`translate(${item.x.toFixed(1)} ${item.y.toFixed(1)}) rotate(${(item.angleDeg ?? 0).toFixed(1)})`}
        >
          <line
            x1={-22}
            y1={0}
            x2={22}
            y2={0}
            stroke={BODY_FAR}
            strokeWidth={3}
            strokeLinecap="round"
          />
          <rect
            x={-23}
            y={-9}
            width={6}
            height={18}
            rx={2}
            fill={ACCENT}
            stroke={CANVAS_BG}
            strokeWidth={0.9}
          />
          <rect x={-16.5} y={-6.5} width={4} height={13} rx={1.5} fill={ACCENT_BRIGHT} />
          <rect x={12.5} y={-6.5} width={4} height={13} rx={1.5} fill={ACCENT_BRIGHT} />
          <rect
            x={17}
            y={-9}
            width={6}
            height={18}
            rx={2}
            fill={ACCENT}
            stroke={CANVAS_BG}
            strokeWidth={0.9}
          />
        </g>
      );
    }
    if (item.kind === 'dumbbell' && item.x !== undefined && item.y !== undefined) {
      return (
        <g key={key} transform={`translate(${item.x.toFixed(1)} ${item.y.toFixed(1)})`}>
          <line
            x1={-10}
            y1={0}
            x2={10}
            y2={0}
            stroke={BODY_FAR}
            strokeWidth={2.8}
            strokeLinecap="round"
          />
          <rect
            x={-13.5}
            y={-6.5}
            width={5.5}
            height={13}
            rx={2}
            fill={ACCENT}
            stroke={CANVAS_BG}
            strokeWidth={0.9}
          />
          <rect
            x={8}
            y={-6.5}
            width={5.5}
            height={13}
            rx={2}
            fill={ACCENT}
            stroke={CANVAS_BG}
            strokeWidth={0.9}
          />
        </g>
      );
    }
    if (item.kind === 'kettlebell' && item.x !== undefined && item.y !== undefined) {
      return (
        <g key={key} transform={`translate(${item.x.toFixed(1)} ${item.y.toFixed(1)})`}>
          <path
            d="M -4 0 C -4 -6, 4 -6, 4 0"
            fill="none"
            stroke={BODY_FAR}
            strokeWidth={2.4}
            strokeLinecap="round"
          />
          <circle cx={0} cy={6.5} r={6.5} fill={ACCENT} stroke={CANVAS_BG} strokeWidth={0.9} />
        </g>
      );
    }
    if (item.kind === 'backpack' && item.x !== undefined && item.y !== undefined) {
      return (
        <g
          key={key}
          transform={`translate(${item.x.toFixed(1)} ${item.y.toFixed(1)}) rotate(${(item.angleDeg ?? 0).toFixed(1)})`}
        >
          <rect
            x={-11}
            y={-7.5}
            width={22}
            height={15}
            rx={4.5}
            fill={PROP_FILL}
            stroke={ACCENT_BRIGHT}
            strokeWidth={1.6}
          />
          <line
            x1={-6}
            y1={-1}
            x2={6}
            y2={-1}
            stroke={ACCENT}
            strokeWidth={1.4}
            strokeLinecap="round"
          />
        </g>
      );
    }
    return null;
  });
}

/** Приглушённый силуэт стартовой фазы (ghost overlay) для мгновенного чтения амплитуды */
function GhostStartSilhouette({ pose }: { pose: SolvedPose }) {
  const f = 'var(--text-muted)';
  return (
    <g opacity={0.13}>
      <path d={buildTaperedSegment(pose.farHip, pose.farKnee, 8.2, 5.8, 1.2, 0.8)} fill={f} />
      <path d={buildTaperedSegment(pose.farKnee, pose.farAnkle, 5.4, 3.5, 0.5, 1.2)} fill={f} />
      <path d={buildTaperedSegment(pose.hip, pose.knee, 8.4, 5.8, 1.2, 0.8)} fill={f} />
      <path d={buildTaperedSegment(pose.knee, pose.ankle, 5.5, 3.5, 0.5, 1.2)} fill={f} />
      <path d={buildTorsoPath(pose)} fill={f} />
      {renderSculptedHead(pose, f, 1)}
      <path d={buildTaperedSegment(pose.shoulder, pose.elbow, 5.8, 4.4)} fill={f} />
      <path d={buildTaperedSegment(pose.elbow, pose.hand, 4.2, 3.0)} fill={f} />
      <path d={buildTaperedSegment(pose.farShoulder, pose.farElbow, 5.8, 4.4)} fill={f} />
      <path d={buildTaperedSegment(pose.farElbow, pose.farHand, 4.2, 3.0)} fill={f} />
    </g>
  );
}

/** Единая студийная векторная сцена с жёсткой пропорциональной фигурой атлета (320×220) */
function AthleticFigureStage({
  pose,
  ghostStartPose,
  camera,
  arrow,
  primaryMuscles,
  secondaryMuscles,
  contractionRatio,
  showGhost,
  ariaLabel,
}: {
  pose: SolvedPose;
  ghostStartPose: SolvedPose;
  camera: { scale: number; tx: number; ty: number };
  arrow: { path: string; tipX: number; tipY: number; angleDeg: number } | null;
  primaryMuscles: AnatomicalMuscleId[];
  secondaryMuscles: AnatomicalMuscleId[];
  contractionRatio: number;
  showGhost: boolean;
  ariaLabel: string;
}) {
  const isFront = pose.viewMode === 'front';
  const isOneArmFar = pose.activeArm === 'far';
  const isOneArmNear = pose.activeArm === 'near';

  const primaryOpacity = 0.52 + contractionRatio * 0.34;
  const secondaryOpacity = 0.24 + contractionRatio * 0.16;

  // В анфасе обе ноги на одном плане — объединяем в единый бесшовный силуэт без стыков на бёдрах
  const nearArmIsSecondary = isOneArmFar;
  const nearArmFill = nearArmIsSecondary ? BODY_FAR : BODY_NEAR;
  const nearArmOpacity = nearArmIsSecondary ? 0.42 : 1;

  const farArmIsInMainBody = isFront && !isOneArmNear && !isOneArmFar;
  const farArmIsRecessed = !isOneArmFar && !farArmIsInMainBody;

  const nearArmUpper = buildTaperedSegment(pose.shoulder, pose.elbow, 6.0, 4.5, 0.8, 0.8, 0.44);
  const nearArmLower = buildTaperedSegment(pose.elbow, pose.hand, 4.4, 3.1, 0.6, 0.4, 0.34);
  const farArmUpper = buildTaperedSegment(
    pose.farShoulder,
    pose.farElbow,
    5.8,
    4.4,
    0.8,
    0.8,
    0.44,
  );
  const farArmLower = buildTaperedSegment(pose.farElbow, pose.farHand, 4.3, 3.0, 0.6, 0.4, 0.34);

  const armMuscles = new Set<AnatomicalMuscleId>(['biceps', 'triceps', 'delts']);
  const camTransform = `translate(${camera.tx.toFixed(1)} ${camera.ty.toFixed(1)}) scale(${camera.scale.toFixed(3)})`;

  return (
    <svg
      viewBox={`0 0 ${SCENE_W} ${SCENE_H}`}
      preserveAspectRatio="xMidYMid meet"
      className="block h-full w-full select-none"
      role="img"
      aria-label={ariaLabel}
    >
      <g transform={camTransform}>
        {/* Чистая студийная линия пола + деликатные технические метки масштаба */}
        <line
          x1={-120}
          y1={pose.floorY}
          x2={SCENE_W + 120}
          y2={pose.floorY}
          stroke={LINE_STROKE}
          strokeWidth={1.3 / camera.scale}
          strokeLinecap="round"
        />
        {[40, 80, 120, 160, 200, 240, 280].map((tx) => (
          <line
            key={tx}
            x1={tx}
            y1={pose.floorY}
            x2={tx}
            y2={pose.floorY + 3.2}
            stroke={HAIRLINE}
            strokeWidth={1 / camera.scale}
          />
        ))}

        {/* Опоры: скамья / диван / стена / подставка / турник / резинка */}
        {renderApparatus(pose.apparatus, 'back')}

        {/* Тихий ghost-силуэт исходной позиции для мгновенного понимания амплитуды */}
        {showGhost && <GhostStartSilhouette pose={ghostStartPose} />}

        {/* Пунктирная направляющая техники */}
        {pose.guide && (
          <line
            x1={pose.guide.x1}
            y1={pose.guide.y1}
            x2={pose.guide.x2}
            y2={pose.guide.y2}
            stroke={SAGE}
            strokeWidth={1.3}
            strokeDasharray="3.5 3.5"
            opacity={0.78}
          />
        )}

        {/* 1. ЗАДНИЙ СЛОЙ ГЛУБИНЫ: дальняя нога (в профиле) и неактивная дальняя рука */}
        {!isFront && (
          <g fill={BODY_FAR} opacity={0.38}>
            <path d={buildTaperedSegment(pose.farHip, pose.farKnee, 8.4, 5.8, 1.3, 0.8, 0.42)} />
            <path d={buildTaperedSegment(pose.farKnee, pose.farAnkle, 5.4, 3.5, 0.4, 1.3, 0.34)} />
            <path d={buildAthleticFoot(pose.farAnkle, pose.farToe, pose.floorY)} />
          </g>
        )}

        {farArmIsRecessed && (
          <g fill={BODY_FAR} opacity={0.38}>
            <path d={farArmUpper} />
            <path d={farArmLower} />
            <circle cx={pose.farHand.x} cy={pose.farHand.y} r={3.6} />
          </g>
        )}

        {/* 2. ЕДИНЫЙ БЕСШОВНЫЙ СИЛУЭТ ТЕЛА (100% opaque внутри группы — ноль овальных стыков на суставах!) */}
        <g fill={BODY_NEAR} opacity={0.95}>
          {isFront && (
            <>
              <path d={buildTaperedSegment(pose.farHip, pose.farKnee, 8.4, 5.8, 1.3, 0.8, 0.42)} />
              <path
                d={buildTaperedSegment(pose.farKnee, pose.farAnkle, 5.5, 3.6, 0.4, 1.3, 0.34)}
              />
              <path d={buildAthleticFoot(pose.farAnkle, pose.farToe, pose.floorY)} />
            </>
          )}
          <path d={buildTaperedSegment(pose.hip, pose.knee, 8.6, 5.9, 1.4, 0.9, 0.42)} />
          <path d={buildTaperedSegment(pose.knee, pose.ankle, 5.6, 3.6, 0.5, 1.4, 0.34)} />
          <path d={buildAthleticFoot(pose.ankle, pose.toe, pose.floorY)} />
          <path d={buildTaperedSegment(pose.neckBase, pose.neckTop, 5.0, 4.3)} />
          <path d={buildTorsoPath(pose)} />
          {renderSculptedHead(pose, BODY_NEAR, 1)}
          {farArmIsInMainBody && (
            <>
              <path d={farArmUpper} />
              <path d={farArmLower} />
              <circle cx={pose.farHand.x} cy={pose.farHand.y} r={3.7} />
            </>
          )}
          {isFront && !nearArmIsSecondary && (
            <>
              <path d={nearArmUpper} />
              <path d={nearArmLower} />
              <circle cx={pose.hand.x} cy={pose.hand.y} r={3.7} />
            </>
          )}
        </g>

        {/* 3. ПОДСВЕТКА РАБОЧИХ МЫШЦ КОРПУСА И НОГ */}
        {secondaryMuscles
          .filter((m) => !armMuscles.has(m))
          .flatMap((m) =>
            buildMuscleHighlights(pose, m).map((d, i) => (
              <path key={`sec-${m}-${i}`} d={d} fill={SAGE} fillOpacity={secondaryOpacity} />
            )),
          )}
        {primaryMuscles
          .filter((m) => !armMuscles.has(m))
          .flatMap((m) =>
            buildMuscleHighlights(pose, m).map((d, i) => (
              <path
                key={`pri-${m}-${i}`}
                d={d}
                fill={ACCENT}
                fillOpacity={primaryOpacity}
                stroke={ACCENT_BRIGHT}
                strokeWidth={1}
                strokeOpacity={0.75}
              />
            )),
          )}

        {/* 4. БЛИЖНЯЯ РУКА (в профиле — с тонким отделением от торса; в одностороннем анфасе — опорная) */}
        {(!isFront || nearArmIsSecondary) && (
          <g opacity={nearArmOpacity}>
            {!isFront && !nearArmIsSecondary && (
              <g stroke={CANVAS_BG} strokeWidth={2.0} strokeLinejoin="round" fill="none">
                <path d={nearArmUpper} />
                <path d={nearArmLower} />
              </g>
            )}
            <g fill={nearArmFill}>
              <path d={nearArmUpper} />
              <path d={nearArmLower} />
              <circle cx={pose.hand.x} cy={pose.hand.y} r={3.7} />
            </g>
            {isOneArmNear && (
              <circle
                cx={pose.hand.x}
                cy={pose.hand.y}
                r={5.4}
                fill="none"
                stroke={ACCENT_BRIGHT}
                strokeWidth={1.1}
                opacity={0.72}
              />
            )}
          </g>
        )}

        {/* 4B. РАБОЧАЯ ПРАВАЯ РУКА В ОДНОСТОРОННЕМ АНФАСЕ (в полном контрасте) */}
        {isOneArmFar && (
          <g opacity={0.96}>
            <g fill={BODY_NEAR}>
              <path d={farArmUpper} />
              <path d={farArmLower} />
              <circle cx={pose.farHand.x} cy={pose.farHand.y} r={3.8} />
            </g>
            <circle
              cx={pose.farHand.x}
              cy={pose.farHand.y}
              r={5.4}
              fill="none"
              stroke={ACCENT_BRIGHT}
              strokeWidth={1.1}
              opacity={0.72}
            />
          </g>
        )}

        {/* 5. ПОДСВЕТКА РАБОЧИХ МЫШЦ РУК И ПЛЕЧ */}
        {secondaryMuscles
          .filter((m) => armMuscles.has(m))
          .flatMap((m) =>
            buildMuscleHighlights(pose, m).map((d, i) => (
              <path key={`sec-arm-${m}-${i}`} d={d} fill={SAGE} fillOpacity={secondaryOpacity} />
            )),
          )}
        {primaryMuscles
          .filter((m) => armMuscles.has(m))
          .flatMap((m) =>
            buildMuscleHighlights(pose, m).map((d, i) => (
              <path
                key={`pri-arm-${m}-${i}`}
                d={d}
                fill={ACCENT}
                fillOpacity={primaryOpacity}
                stroke={ACCENT_BRIGHT}
                strokeWidth={1}
                strokeOpacity={0.75}
              />
            )),
          )}

        {/* 6. СНАРЯДЫ НА ПЕРЕДНЕМ ПЛАНЕ (жёстко привязаны к кистям/спине) */}
        {renderApparatus(pose.apparatus, 'front')}

        {/* 7. ЧИСТАЯ ДУГА ТРАЕКТОРИИ ДВИЖЕНИЯ */}
        {arrow && (
          <g>
            <path
              d={arrow.path}
              fill="none"
              stroke={ACCENT_BRIGHT}
              strokeWidth={1.9}
              strokeLinecap="round"
            />
            <polygon
              points="-1,-3.6 7.2,0 -1,3.6"
              fill={ACCENT_BRIGHT}
              transform={`translate(${arrow.tipX} ${arrow.tipY}) rotate(${arrow.angleDeg})`}
            />
          </g>
        )}

        {/* 8. ПОДПИСЬ НАПРАВЛЯЮЩЕЙ С ЧИСТОЙ ПОДЛОЖКОЙ */}
        {pose.guide?.label &&
          (() => {
            const lx = Math.min(
              SCENE_W - 50,
              Math.max(50, pose.guide.labelX ?? (pose.guide.x1 + pose.guide.x2) / 2),
            );
            const ly = Math.max(
              18,
              Math.min(
                SCENE_H - 14,
                pose.guide.labelY ?? Math.min(pose.guide.y1, pose.guide.y2) - 8,
              ),
            );
            const pillW = Math.min(132, Math.max(44, pose.guide.label.length * 5.6 + 14));
            return (
              <g>
                <rect
                  x={lx - pillW / 2}
                  y={ly - 10}
                  width={pillW}
                  height={14}
                  rx={4}
                  fill={CANVAS_BG}
                  fillOpacity={0.94}
                  stroke={HAIRLINE}
                  strokeWidth={0.8}
                />
                <text
                  x={lx}
                  y={ly}
                  textAnchor="middle"
                  fill={SAGE}
                  fontSize="8.6"
                  fontWeight="700"
                  fontFamily="var(--font-sans)"
                >
                  {pose.guide.label}
                </text>
              </g>
            );
          })()}
      </g>
    </svg>
  );
}

/**
 * Спортивная кинематическая схема техники v6.3 (Концепт B):
 * — жёсткая пропорциональная модель (0% растяжения костей на любом кадре и любом экране);
 * — фиксированное соотношение сторон 320×220 (preserveAspectRatio="xMidYMid meet");
 * — разделение ближней/дальней стороны, ghost-силуэт старта, точечная подсветка мышц и векторные снаряды;
 * — 120 Гц, 0 blur, автопауза вне экрана (IntersectionObserver).
 */
export const ExerciseTechniqueSchematic = memo(function ExerciseTechniqueSchematic({
  exercise,
}: ExerciseTechniqueSchematicProps) {
  const spec = useMemo(() => getSchematicForExercise(exercise), [exercise]);
  const { phase1: solvedStart, phase2: solvedPeak } = useMemo(
    () => solveSchematicPhases(spec),
    [spec],
  );
  const camera = useMemo(
    () => computeStageCamera(solvedStart, solvedPeak),
    [solvedStart, solvedPeak],
  );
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
  }>({ t: 0.72, direction: 'toPeak' });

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
      // 25 fps достаточно для плавной 3.2с техники при 0 Long Tasks на 4× CPU
      if (now - lastDrawMs < 40) return;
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
    () => interpolateKinematicPoses(spec.phase1, spec.phase2, effectiveT),
    [spec.phase1, spec.phase2, effectiveT],
  );

  const arrow = useMemo(
    () =>
      buildMotionArrowFromSpec(
        solvedStart,
        solvedPeak,
        spec.motion,
        mode === 'animate' && animState.direction === 'toStart',
      ),
    [solvedStart, solvedPeak, spec.motion, mode, animState.direction],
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
      label: isExhale ? 'Выдох · усилие' : 'Вдох · контроль',
      isExhale,
    };
  }, [spec.exhalePhase, mode, animState.direction, effectiveT]);

  const currentPhaseCaption =
    effectiveT < 0.35 ? spec.phase1Label : effectiveT > 0.65 ? spec.phase2Label : 'Старт → Пик';

  const isOneArm = spec.phase1.activeArm === 'near' || spec.phase1.activeArm === 'far';
  const isOneLeg = spec.phase1.activeLeg === 'near' || spec.phase1.activeLeg === 'far';
  const unilateralBadge =
    isOneArm && isOneLeg ? '1 рука · 1 нога' : isOneArm ? '1 рука' : isOneLeg ? '1 нога' : null;

  return (
    <div ref={containerRef} className="space-y-3">
      {/* Редакционная панель управления фазами (Концепт B) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            onClick={() => setMode((m) => (m === 'animate' ? 'peak' : 'animate'))}
            className={`pressable inline-flex h-8 items-center gap-1 rounded-full px-3 font-display text-[12px] font-bold tracking-[0.03em] uppercase ${
              mode === 'animate'
                ? 'btn-primary bg-accent text-accent-on'
                : 'btn-outline text-ink-muted'
            }`}
            aria-pressed={mode === 'animate'}
          >
            {mode === 'animate' ? (
              <Pause className="h-3 w-3" />
            ) : (
              <Play className="h-3 w-3 fill-current" />
            )}
            Ход
          </button>
          <button
            type="button"
            onClick={() => setMode('start')}
            className={`pressable h-8 rounded-full px-3 font-display text-[12px] font-bold tracking-[0.03em] uppercase ${
              mode === 'start'
                ? 'border border-ink bg-ink text-canvas'
                : 'btn-outline text-ink-muted'
            }`}
            aria-pressed={mode === 'start'}
          >
            Старт
          </button>
          <button
            type="button"
            onClick={() => setMode('peak')}
            className={`pressable h-8 rounded-full px-3 font-display text-[12px] font-bold tracking-[0.03em] uppercase ${
              mode === 'peak'
                ? 'border border-ink bg-ink text-canvas'
                : 'btn-outline text-ink-muted'
            }`}
            aria-pressed={mode === 'peak'}
          >
            Пик
          </button>
        </div>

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

      {/* Студийная сцена со строго фиксированным соотношением сторон 320:220 (0% растяжения) */}
      <div className="overflow-hidden rounded-[18px] border border-line bg-canvas">
        <div className="flex items-center justify-between gap-2 border-b border-line/70 px-3 py-2 text-[11px] font-semibold">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="truncate text-ink">{currentPhaseCaption}</span>
            {unilateralBadge && (
              <span className="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 font-display text-[10px] font-bold tracking-[0.03em] text-accent-bright uppercase">
                {unilateralBadge}
              </span>
            )}
          </div>
          <span className="metric-inline shrink-0 text-[10.5px] text-ink-subtle">
            {Math.round(effectiveT * 100)}%
          </span>
        </div>

        <div className="aspect-[320/220] w-full">
          <AthleticFigureStage
            pose={pose}
            ghostStartPose={solvedStart}
            camera={camera}
            arrow={arrow}
            primaryMuscles={spec.primaryMuscles}
            secondaryMuscles={spec.secondaryMuscles}
            contractionRatio={effectiveT}
            showGhost={mode === 'peak' || effectiveT > 0.25}
            ariaLabel={`${exercise.name} — схема техники`}
          />
        </div>

        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 border-t border-line/70 px-3 py-2 text-[11px] font-medium">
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

      {/* Открытые редакционные памятки техники (разделены 1px линиями, без тяжёлых коробок) */}
      <dl className="divide-y divide-line border-y border-line text-[11.5px] leading-snug">
        <div className="py-2">
          <dt className="inline font-semibold text-ink">Исходная: </dt>
          <dd className="inline text-ink-muted">{spec.cues.start}</dd>
        </div>
        <div className="py-2">
          <dt className="inline font-semibold text-sage">Движение и дыхание: </dt>
          <dd className="inline text-ink-muted">{spec.cues.motionBreath}</dd>
        </div>
        <div className="py-2">
          <dt className="inline font-semibold text-terracotta-bright">Частая ошибка: </dt>
          <dd className="inline text-ink-muted">{spec.cues.commonMistake}</dd>
        </div>
      </dl>
    </div>
  );
});
