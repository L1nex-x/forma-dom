/**
 * Жёсткая пропорциональная кинематическая модель атлета (v6.3):
 * — единый масштаб и строго постоянные длины всех костей во всех 85 упражнениях и во всех фазах;
 * — 2-bone аналитический IK-решатель и угловая FK-интерполяция (0% «резинового» растяжения на любом кадре t ∈ [0..1]);
 * — единая студийная сцена viewBox 320×220 с фиксированным полом FLOOR_Y = 192.
 */

export interface Vec2 {
  x: number;
  y: number;
}

export const SCENE_W = 320;
export const SCENE_H = 220;
export const FLOOR_Y = 192;

/**
 * Пропорции взрослого атлета (~7.5 голов в росте, полный рост стоя ~148px):
 * — гарантируют единый естественный силуэт и стоя, и лёжа, и в висе.
 */
export const RIG_BONES = {
  torso: 44,
  neck: 16, // расстояние от центра плеч до центра головы
  upperArm: 27,
  forearm: 25,
  thigh: 37,
  shin: 35,
  foot: 14,
  ankleDrop: 6, // высота голеностопа от подошвы на полу
  headRx: 8.0,
  headRy: 9.6,
  halfShoulder: 15.5,
  halfHip: 10.0,
} as const;

export type LimbInput =
  | {
      mode: 'fk';
      /** Угол верхнего сегмента (плечо / бедро) в градусах (0° = вправо, 90° = вниз, -90° = вверх) */
      upperDeg: number;
      /** Абсолютный угол нижнего сегмента (предплечье / голень) в градусах */
      lowerDeg: number;
      /** Опциональный угол стопы (для ног, по умолчанию 0° для facing=1 или 180° для facing=-1) */
      footDeg?: number;
    }
  | {
      mode: 'ik';
      /** Целевая точка кисти или голеностопа в координатах сцены */
      target: Vec2;
      /** Направление изгиба сустава (локтя / колена): +1 или -1 */
      bend: 1 | -1;
      footDeg?: number;
    };

export type GroundAnchorMode =
  | 'none'
  | 'feet' // самая низкая опорная стопа касается FLOOR_Y
  | 'nearFoot' // ближняя стопа касается FLOOR_Y
  | 'hands' // ближняя/дальняя ладонь касается FLOOR_Y
  | 'supine' // спина/плечи лежат на полу (FLOOR_Y - 10)
  | 'prone'; // таз/живот на полу (FLOOR_Y - 9)

export interface ContactExpectations {
  /** Какие стопы должны касаться пола FLOOR_Y */
  floorFeet?: 'both' | 'near' | 'far' | 'none';
  /** Какие кисти должны касаться пола FLOOR_Y */
  floorHands?: 'both' | 'near' | 'far' | 'none';
  /** Предплечье (локоть + кисть) на полу (планка) */
  floorForearm?: boolean;
  /** Спина/таз лежат на полу */
  floorSupine?: boolean;
  /** Снаряд на опоре (верх скамьи/тумбы, Y) */
  benchSupportY?: number;
  /** Какие точки касаются скамьи (y = benchSupportY) */
  benchContact?: 'nearHand' | 'farHand' | 'farAnkle' | 'hip' | 'nearToe' | 'bothToes';
  /** Опора ладонью о стену (X поверхности) */
  wallContactX?: { limb: 'nearHand' | 'farHand'; x: number };
  /** Перекладина турника (обе кисти на y = barY) */
  barY?: number;
}

export interface ApparatusAttachment {
  kind:
    | 'barbell'
    | 'dumbbell'
    | 'kettlebell'
    | 'bench'
    | 'wall'
    | 'box'
    | 'pullup_bar'
    | 'dip_bars'
    | 'backpack'
    | 'band';
  /** Жёсткая привязка снаряда к вычисленным суставам (никогда не отрывается от рук!) */
  attachTo?: 'nearHand' | 'farHand' | 'bothHands' | 'back' | 'hips' | 'feetToHands';
  /** Небольшой сдвиг относительно точки привязки */
  offset?: Vec2;
  /** Статичная прямоугольная опора (скамья, стена, ступенька) */
  rect?: { x: number; y: number; w: number; h: number };
  /** Для турника / брусьев */
  bar?: { x1: number; x2: number; y: number; posts?: boolean };
}

export interface GuideLineSpec {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  label?: string;
  labelX?: number;
  labelY?: number;
}

export interface MotionArcSpec {
  /** Откуда берётся дуга траектории: автоматически из движения сустава или явная кривая */
  track?: 'nearHand' | 'farHand' | 'hip' | 'nearAnkle' | 'shoulder';
  /** Сдвиг и изгиб автоматической стрелки траектории */
  offset?: Vec2;
  curve?: number;
  /** Либо явная векторная дуга */
  explicit?: { path: string; tipX: number; tipY: number; angleDeg: number };
}

/**
 * Кинематическое описание одной позы — хранит только положение таза, углы торса/головы
 * и FK/IK-параметры конечностей. Координаты всех суставов вычисляются детерминированно
 * строго по константам RIG_BONES.
 */
export interface KinematicPoseSpec {
  viewMode: 'side' | 'front';
  /** В профиль: 1 = лицо/грудь вправо, -1 = лицо/грудь влево */
  facing: 1 | -1;
  /** Для односторонних упражнений: какая рука/нога ведущая */
  activeArm?: 'near' | 'far' | 'both';
  activeLeg?: 'near' | 'far' | 'both';
  /** Базовая позиция таза (в профиле — центр таза; в анфасе — центр между двумя тазобедренными) */
  hip: Vec2;
  /** Угол торса от таза к плечам в градусах (-90° = строго вертикально вверх, 0° = горизонтально вправо) */
  torsoDeg: number;
  /** Смещение угла шеи/головы относительно угла торса в градусах (0° = шея на одной линии со спиной) */
  headRelDeg?: number;
  /** Разворот груди в профиль (для отжиманий/планки/супермена = -1, т.е. грудь смотрит вниз; по умолчанию 1) */
  chestSign?: 1 | -1;
  nearArm: LimbInput;
  /** Если не задана — повторяет nearArm (с глубинным сдвигом в профиле или зеркалом в анфасе) */
  farArm?: LimbInput;
  nearLeg: LimbInput;
  farLeg?: LimbInput;
  /** Автовыравнивание позы к полу (гарантирует касание опоры 0px) */
  groundAnchor?: GroundAnchorMode;
  /** Явный сдвиг дальней стороны в профиль (по умолчанию dx=-5, dy=-3) */
  depthOffset?: Vec2;
  apparatus?: ApparatusAttachment[];
  guide?: GuideLineSpec;
  contacts?: ContactExpectations;
}

export interface SolvedApparatus {
  kind: ApparatusAttachment['kind'];
  x?: number;
  y?: number;
  x2?: number;
  y2?: number;
  angleDeg?: number;
  rect?: { x: number; y: number; w: number; h: number };
  bar?: { x1: number; x2: number; y: number; posts?: boolean };
}

/** Полностью решённая геометрия позы (готовая к 120 Гц SVG-рендеру и проверке валидатором) */
export interface SolvedPose {
  floorY: number;
  viewMode: 'side' | 'front';
  facing: 1 | -1;
  chestSign: 1 | -1;
  activeArm?: 'near' | 'far' | 'both';
  activeLeg?: 'near' | 'far' | 'both';
  head: Vec2;
  neckBase: Vec2;
  neckTop: Vec2;
  shoulder: Vec2;
  hip: Vec2;
  elbow: Vec2;
  hand: Vec2;
  knee: Vec2;
  ankle: Vec2;
  toe: Vec2;
  farShoulder: Vec2;
  farHip: Vec2;
  farElbow: Vec2;
  farHand: Vec2;
  farKnee: Vec2;
  farAnkle: Vec2;
  farToe: Vec2;
  torsoDeg: number;
  headDeg: number;
  apparatus: SolvedApparatus[];
  guide?: GuideLineSpec;
  contacts?: ContactExpectations;
}

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

export function vecFromAngle(origin: Vec2, len: number, deg: number): Vec2 {
  const rad = deg * DEG2RAD;
  return {
    x: origin.x + Math.cos(rad) * len,
    y: origin.y + Math.sin(rad) * len,
  };
}

export function dist2(a: Vec2, b: Vec2): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function lerpVec(a: Vec2, b: Vec2, t: number): Vec2 {
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) };
}

/** Интерполяция углов по кратчайшей дуге (без перекручивания через ±180°) */
export function lerpAngleDeg(a: number, b: number, t: number): number {
  let diff = ((b - a + 540) % 360) - 180;
  if (diff < -180) diff += 360;
  return a + diff * t;
}

/**
 * Аналитический решатель обратной кинематики для 2 жёстких костей (L1, L2):
 * — гарантирует точные длины |mid - origin| === L1 и |end - mid| === L2;
 * — если target чуть дальше суммы костей, мягко клампит на максимальную длину вытянутой конечности.
 */
export function solveTwoBoneIK(
  origin: Vec2,
  target: Vec2,
  len1: number,
  len2: number,
  bend: 1 | -1,
): { mid: Vec2; end: Vec2 } {
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const rawDist = Math.hypot(dx, dy);
  const minDist = Math.abs(len1 - len2) + 0.5;
  const maxDist = len1 + len2 - 0.08;
  const d = Math.max(minDist, Math.min(maxDist, rawDist || minDist));

  const baseAngle = Math.atan2(dy, dx);
  const cosAlpha = Math.max(-1, Math.min(1, (len1 * len1 + d * d - len2 * len2) / (2 * len1 * d)));
  const alpha = Math.acos(cosAlpha);
  const upperRad = baseAngle + bend * alpha;

  const mid: Vec2 = {
    x: origin.x + Math.cos(upperRad) * len1,
    y: origin.y + Math.sin(upperRad) * len1,
  };
  const end: Vec2 =
    rawDist >= minDist && rawDist <= maxDist
      ? { x: target.x, y: target.y }
      : {
          x: origin.x + Math.cos(baseAngle) * d,
          y: origin.y + Math.sin(baseAngle) * d,
        };

  // Пересчитываем точную точку end строго по длине len2 от mid (устраняет малейшую погрешность при клампе)
  const edx = end.x - mid.x;
  const edy = end.y - mid.y;
  const eLen = Math.hypot(edx, edy) || 1;
  return {
    mid,
    end: {
      x: mid.x + (edx / eLen) * len2,
      y: mid.y + (edy / eLen) * len2,
    },
  };
}

function solveLimb(
  origin: Vec2,
  input: LimbInput,
  len1: number,
  len2: number,
): { mid: Vec2; end: Vec2 } {
  if (input.mode === 'fk') {
    const mid = vecFromAngle(origin, len1, input.upperDeg);
    const end = vecFromAngle(mid, len2, input.lowerDeg);
    return { mid, end };
  }
  return solveTwoBoneIK(origin, input.target, len1, len2, input.bend);
}

/** Конвертирует любую решённую конечность в точные FK-углы (для 0%-растяжения при интерполяции фаз!) */
function limbToFkAngles(
  origin: Vec2,
  mid: Vec2,
  end: Vec2,
  footDeg?: number,
): { upperDeg: number; lowerDeg: number; footDeg?: number } {
  return {
    upperDeg: Math.atan2(mid.y - origin.y, mid.x - origin.x) * RAD2DEG,
    lowerDeg: Math.atan2(end.y - mid.y, end.x - mid.x) * RAD2DEG,
    footDeg,
  };
}

/** Зеркалит FK/IK конечность относительно вертикальной оси (для симметричного анфаса) */
function mirrorLimbForFront(input: LimbInput, centerX: number): LimbInput {
  if (input.mode === 'fk') {
    return {
      mode: 'fk',
      upperDeg: 180 - input.upperDeg,
      lowerDeg: 180 - input.lowerDeg,
      footDeg: input.footDeg !== undefined ? 180 - input.footDeg : undefined,
    };
  }
  return {
    mode: 'ik',
    target: { x: 2 * centerX - input.target.x, y: input.target.y },
    bend: input.bend === 1 ? -1 : 1,
    footDeg: input.footDeg !== undefined ? 180 - input.footDeg : undefined,
  };
}

function computeFootToe(
  ankle: Vec2,
  footDeg: number | undefined,
  viewMode: 'side' | 'front',
  facing: 1 | -1,
  isFar: boolean,
): Vec2 {
  const defaultDeg =
    footDeg !== undefined
      ? footDeg
      : viewMode === 'front'
        ? isFar
          ? 24
          : 156
        : facing === 1
          ? 18
          : 162;
  return vecFromAngle(ankle, RIG_BONES.foot, defaultDeg);
}

function shiftVec(v: Vec2, dx: number, dy: number): Vec2 {
  return { x: v.x + dx, y: v.y + dy };
}

function resolveApparatusList(
  specs: ApparatusAttachment[] | undefined,
  joints: {
    shoulder: Vec2;
    farShoulder: Vec2;
    hip: Vec2;
    farHip: Vec2;
    hand: Vec2;
    farHand: Vec2;
    elbow: Vec2;
    farElbow: Vec2;
    ankle: Vec2;
    farAnkle: Vec2;
    viewMode: 'side' | 'front';
  },
): SolvedApparatus[] {
  if (!specs || specs.length === 0) return [];
  const out: SolvedApparatus[] = [];

  for (const item of specs) {
    if (item.rect) {
      out.push({ kind: item.kind, rect: item.rect });
      continue;
    }
    if (item.bar) {
      out.push({ kind: item.kind, bar: item.bar });
      continue;
    }
    const ox = item.offset?.x ?? 0;
    const oy = item.offset?.y ?? 0;

    if (item.kind === 'band' && item.attachTo === 'feetToHands') {
      out.push({
        kind: 'band',
        x: joints.ankle.x + ox,
        y: joints.ankle.y + oy,
        x2: joints.hand.x + ox,
        y2: joints.hand.y + oy,
      });
      continue;
    }

    if (item.attachTo === 'nearHand') {
      out.push({
        kind: item.kind,
        x: joints.hand.x + ox,
        y: joints.hand.y + oy,
        angleDeg: 0,
      });
    } else if (item.attachTo === 'farHand') {
      out.push({
        kind: item.kind,
        x: joints.farHand.x + ox,
        y: joints.farHand.y + oy,
        angleDeg: 0,
      });
    } else if (item.attachTo === 'bothHands') {
      if (item.kind === 'barbell' && joints.viewMode === 'front') {
        const cx = (joints.hand.x + joints.farHand.x) / 2;
        const cy = (joints.hand.y + joints.farHand.y) / 2;
        out.push({
          kind: 'barbell',
          x: cx + ox,
          y: cy + oy,
          angleDeg:
            Math.atan2(joints.farHand.y - joints.hand.y, joints.farHand.x - joints.hand.x) *
            RAD2DEG,
        });
      } else if (item.kind === 'dumbbell' && joints.viewMode === 'front') {
        out.push({ kind: 'dumbbell', x: joints.hand.x + ox, y: joints.hand.y + oy, angleDeg: 0 });
        out.push({
          kind: 'dumbbell',
          x: joints.farHand.x - ox,
          y: joints.farHand.y + oy,
          angleDeg: 0,
        });
      } else {
        out.push({
          kind: item.kind,
          x: joints.hand.x + ox,
          y: joints.hand.y + oy,
          angleDeg: 0,
        });
      }
    } else if (item.attachTo === 'back') {
      const mx = (joints.shoulder.x + joints.hip.x) / 2;
      const my = (joints.shoulder.y + joints.hip.y) / 2;
      out.push({
        kind: item.kind,
        x: mx + ox,
        y: my + oy,
        angleDeg:
          Math.atan2(joints.shoulder.y - joints.hip.y, joints.shoulder.x - joints.hip.x) * RAD2DEG,
      });
    } else if (item.attachTo === 'hips') {
      out.push({
        kind: item.kind,
        x: joints.hip.x + ox,
        y: joints.hip.y + oy,
        angleDeg: 0,
      });
    }
  }
  return out;
}

/** Решает полную геометрию одной позы строго по жёстким длинам RIG_BONES */
export function solveKinematicPose(spec: KinematicPoseSpec): SolvedPose {
  const isFront = spec.viewMode === 'front';
  const chestSign: 1 | -1 = spec.chestSign ?? 1;
  const depthDx = spec.depthOffset?.x ?? (spec.facing === 1 ? -5 : 5);
  const depthDy = spec.depthOffset?.y ?? -3;

  const torsoMidTop = vecFromAngle(spec.hip, RIG_BONES.torso, spec.torsoDeg);
  const headDeg = spec.torsoDeg + (spec.headRelDeg ?? 0);

  let hip: Vec2;
  let farHip: Vec2;
  let shoulder: Vec2;
  let farShoulder: Vec2;
  let neckBase: Vec2;

  if (isFront) {
    // Перпендикуляр к оси торса для симметричного анфаса (работает и в наклоне, например leaning-lateral-raise!)
    const perpRad = (spec.torsoDeg + 90) * DEG2RAD;
    const px = Math.cos(perpRad);
    const py = Math.sin(perpRad);
    // Левая сторона экрана = near, правая сторона экрана = far
    hip = { x: spec.hip.x - px * RIG_BONES.halfHip, y: spec.hip.y - py * RIG_BONES.halfHip };
    farHip = { x: spec.hip.x + px * RIG_BONES.halfHip, y: spec.hip.y + py * RIG_BONES.halfHip };
    shoulder = {
      x: torsoMidTop.x - px * RIG_BONES.halfShoulder,
      y: torsoMidTop.y - py * RIG_BONES.halfShoulder,
    };
    farShoulder = {
      x: torsoMidTop.x + px * RIG_BONES.halfShoulder,
      y: torsoMidTop.y + py * RIG_BONES.halfShoulder,
    };
    neckBase = torsoMidTop;
  } else {
    hip = { ...spec.hip };
    shoulder = torsoMidTop;
    farHip = { x: hip.x + depthDx, y: hip.y + depthDy };
    farShoulder = { x: shoulder.x + depthDx, y: shoulder.y + depthDy };
    neckBase = shoulder;
  }

  const head = vecFromAngle(neckBase, RIG_BONES.neck, headDeg);
  const neckTop = vecFromAngle(neckBase, RIG_BONES.neck * 0.62, headDeg);

  const nearArmSolved = solveLimb(shoulder, spec.nearArm, RIG_BONES.upperArm, RIG_BONES.forearm);
  const farArmInput: LimbInput = spec.farArm
    ? spec.farArm
    : isFront
      ? mirrorLimbForFront(spec.nearArm, torsoMidTop.x)
      : spec.nearArm.mode === 'ik'
        ? {
            mode: 'ik',
            target: shiftVec(spec.nearArm.target, depthDx, depthDy),
            bend: spec.nearArm.bend,
          }
        : spec.nearArm;
  const farArmSolved = solveLimb(farShoulder, farArmInput, RIG_BONES.upperArm, RIG_BONES.forearm);

  const nearLegSolved = solveLimb(hip, spec.nearLeg, RIG_BONES.thigh, RIG_BONES.shin);
  const farLegInput: LimbInput = spec.farLeg
    ? spec.farLeg
    : isFront
      ? mirrorLimbForFront(spec.nearLeg, spec.hip.x)
      : spec.nearLeg.mode === 'ik'
        ? {
            mode: 'ik',
            target: shiftVec(spec.nearLeg.target, depthDx, depthDy),
            bend: spec.nearLeg.bend,
            footDeg: spec.nearLeg.footDeg,
          }
        : spec.nearLeg;
  const farLegSolved = solveLimb(farHip, farLegInput, RIG_BONES.thigh, RIG_BONES.shin);

  let toe = computeFootToe(
    nearLegSolved.end,
    spec.nearLeg.footDeg,
    spec.viewMode,
    spec.facing,
    false,
  );
  let farToe = computeFootToe(
    farLegSolved.end,
    farLegInput.footDeg,
    spec.viewMode,
    spec.facing,
    true,
  );

  // Автовыравнивание фигуры к линии пола FLOOR_Y
  let dyShift = 0;
  if (spec.groundAnchor === 'feet') {
    const lowest = Math.max(
      nearLegSolved.end.y + RIG_BONES.ankleDrop,
      toe.y,
      farLegSolved.end.y + RIG_BONES.ankleDrop,
      farToe.y,
    );
    dyShift = FLOOR_Y - lowest;
  } else if (spec.groundAnchor === 'nearFoot') {
    const lowest = Math.max(nearLegSolved.end.y + RIG_BONES.ankleDrop, toe.y);
    dyShift = FLOOR_Y - lowest;
  } else if (spec.groundAnchor === 'hands') {
    const lowestHand = Math.max(nearArmSolved.end.y + 3.5, farArmSolved.end.y + 3.5);
    dyShift = FLOOR_Y - lowestHand;
  } else if (spec.groundAnchor === 'supine') {
    dyShift = FLOOR_Y - 10 - Math.max(shoulder.y, hip.y);
  } else if (spec.groundAnchor === 'prone') {
    dyShift = FLOOR_Y - 9 - Math.max(shoulder.y, hip.y);
  }

  const s = (v: Vec2): Vec2 => (dyShift === 0 ? v : { x: v.x, y: v.y + dyShift });
  const finalShoulder = s(shoulder);
  const finalFarShoulder = s(farShoulder);
  const finalHip = s(hip);
  const finalFarHip = s(farHip);
  const finalElbow = s(nearArmSolved.mid);
  const finalHand = s(nearArmSolved.end);
  const finalFarElbow = s(farArmSolved.mid);
  const finalFarHand = s(farArmSolved.end);
  const finalKnee = s(nearLegSolved.mid);
  const finalAnkle = s(nearLegSolved.end);
  const finalFarKnee = s(farLegSolved.mid);
  const finalFarAnkle = s(farLegSolved.end);
  toe = s(toe);
  farToe = s(farToe);

  const apparatus = resolveApparatusList(spec.apparatus, {
    shoulder: finalShoulder,
    farShoulder: finalFarShoulder,
    hip: finalHip,
    farHip: finalFarHip,
    hand: finalHand,
    farHand: finalFarHand,
    elbow: finalElbow,
    farElbow: finalFarElbow,
    ankle: finalAnkle,
    farAnkle: finalFarAnkle,
    viewMode: spec.viewMode,
  });

  return {
    floorY: FLOOR_Y,
    viewMode: spec.viewMode,
    facing: spec.facing,
    chestSign,
    activeArm: spec.activeArm,
    activeLeg: spec.activeLeg,
    head: s(head),
    neckBase: s(neckBase),
    neckTop: s(neckTop),
    shoulder: finalShoulder,
    hip: finalHip,
    elbow: finalElbow,
    hand: finalHand,
    knee: finalKnee,
    ankle: finalAnkle,
    toe,
    farShoulder: finalFarShoulder,
    farHip: finalFarHip,
    farElbow: finalFarElbow,
    farHand: finalFarHand,
    farKnee: finalFarKnee,
    farAnkle: finalFarAnkle,
    farToe,
    torsoDeg: spec.torsoDeg,
    headDeg,
    apparatus,
    guide: spec.guide,
    contacts: spec.contacts,
  };
}

/**
 * Кинематическая интерполяция между двумя позами (0% растяжения костей на любом t ∈ [0..1]!):
 * — если у конечности в обеих фазах задан IK, интерполирует цель IK (чтобы стопа/ладонь на полу оставалась приклеенной!);
 * — во всех остальных случаях конвертирует обе фазы в чистые углы суставов FK и интерполирует углы по кратчайшей дуге.
 */
export function interpolateKinematicPoses(
  specA: KinematicPoseSpec,
  specB: KinematicPoseSpec,
  t: number,
): SolvedPose {
  if (t <= 0.001) return solveKinematicPose(specA);
  if (t >= 0.999) return solveKinematicPose(specB);

  const solvedA = solveKinematicPose(specA);
  const solvedB = solveKinematicPose(specB);

  const hipCenterA =
    solvedA.viewMode === 'front'
      ? { x: (solvedA.hip.x + solvedA.farHip.x) / 2, y: (solvedA.hip.y + solvedA.farHip.y) / 2 }
      : solvedA.hip;
  const hipCenterB =
    solvedB.viewMode === 'front'
      ? { x: (solvedB.hip.x + solvedB.farHip.x) / 2, y: (solvedB.hip.y + solvedB.farHip.y) / 2 }
      : solvedB.hip;

  const interpLimb = (
    inA: LimbInput | undefined,
    inB: LimbInput | undefined,
    origA: Vec2,
    midA: Vec2,
    endA: Vec2,
    origB: Vec2,
    midB: Vec2,
    endB: Vec2,
    toeA: Vec2,
    toeB: Vec2,
    isLeg: boolean,
  ): LimbInput => {
    const footDegA = isLeg ? Math.atan2(toeA.y - endA.y, toeA.x - endA.x) * RAD2DEG : undefined;
    const footDegB = isLeg ? Math.atan2(toeB.y - endB.y, toeB.x - endB.x) * RAD2DEG : undefined;
    const footDeg =
      footDegA !== undefined && footDegB !== undefined
        ? lerpAngleDeg(footDegA, footDegB, t)
        : undefined;

    // Если обе фазы используют IK (например, стопа приклеена к полу или ладонь к полу/скамье/турнику),
    // интерполируем сам IK-таргет — точка опоры остаётся неподвижной при 100% жёстких костях!
    if (inA?.mode === 'ik' && inB?.mode === 'ik' && inA.bend === inB.bend) {
      return {
        mode: 'ik',
        target: lerpVec(endA, endB, t),
        bend: inA.bend,
        footDeg,
      };
    }

    const fkA = limbToFkAngles(origA, midA, endA, footDegA);
    const fkB = limbToFkAngles(origB, midB, endB, footDegB);
    return {
      mode: 'fk',
      upperDeg: lerpAngleDeg(fkA.upperDeg, fkB.upperDeg, t),
      lowerDeg: lerpAngleDeg(fkA.lowerDeg, fkB.lowerDeg, t),
      footDeg,
    };
  };

  const interpTorsoDeg = lerpAngleDeg(solvedA.torsoDeg, solvedB.torsoDeg, t);
  const interpHeadDeg = lerpAngleDeg(solvedA.headDeg, solvedB.headDeg, t);

  const blendedSpec: KinematicPoseSpec = {
    viewMode: specA.viewMode,
    facing: specA.facing,
    chestSign: specA.chestSign ?? 1,
    activeArm: specA.activeArm,
    activeLeg: specA.activeLeg,
    hip: lerpVec(hipCenterA, hipCenterB, t),
    torsoDeg: interpTorsoDeg,
    headRelDeg: interpHeadDeg - interpTorsoDeg,
    depthOffset: specA.depthOffset,
    nearArm: interpLimb(
      specA.nearArm,
      specB.nearArm,
      solvedA.shoulder,
      solvedA.elbow,
      solvedA.hand,
      solvedB.shoulder,
      solvedB.elbow,
      solvedB.hand,
      solvedA.hand,
      solvedB.hand,
      false,
    ),
    farArm: interpLimb(
      specA.farArm,
      specB.farArm,
      solvedA.farShoulder,
      solvedA.farElbow,
      solvedA.farHand,
      solvedB.farShoulder,
      solvedB.farElbow,
      solvedB.farHand,
      solvedA.farHand,
      solvedB.farHand,
      false,
    ),
    nearLeg: interpLimb(
      specA.nearLeg,
      specB.nearLeg,
      solvedA.hip,
      solvedA.knee,
      solvedA.ankle,
      solvedB.hip,
      solvedB.knee,
      solvedB.ankle,
      solvedA.toe,
      solvedB.toe,
      true,
    ),
    farLeg: interpLimb(
      specA.farLeg,
      specB.farLeg,
      solvedA.farHip,
      solvedA.farKnee,
      solvedA.farAnkle,
      solvedB.farHip,
      solvedB.farKnee,
      solvedB.farAnkle,
      solvedA.farToe,
      solvedB.farToe,
      true,
    ),
    groundAnchor: 'none',
    apparatus: specA.apparatus ?? specB.apparatus,
    guide: t > 0.5 ? (specB.guide ?? specA.guide) : (specA.guide ?? specB.guide),
    contacts: t > 0.5 ? (specB.contacts ?? specA.contacts) : (specA.contacts ?? specB.contacts),
  };

  return solveKinematicPose(blendedSpec);
}

/** Вычисляет чистую векторную дугу траектории между двумя решёнными позами */
export function buildMotionArrowFromSpec(
  p1: SolvedPose,
  p2: SolvedPose,
  motion: MotionArcSpec | undefined,
  reverse = false,
): { path: string; tipX: number; tipY: number; angleDeg: number } | null {
  if (!motion) return null;
  if (motion.explicit) return motion.explicit;
  if (!motion.track) return null;

  const pick = (p: SolvedPose): Vec2 => {
    switch (motion.track) {
      case 'nearHand':
        return p.hand;
      case 'farHand':
        return p.farHand;
      case 'hip':
        return p.hip;
      case 'nearAnkle':
        return p.ankle;
      case 'shoulder':
        return p.shoulder;
      default:
        return p.hand;
    }
  };

  const ox = motion.offset?.x ?? 0;
  const oy = motion.offset?.y ?? 0;
  const rawA = pick(reverse ? p2 : p1);
  const rawB = pick(reverse ? p1 : p2);
  const a: Vec2 = { x: rawA.x + ox, y: rawA.y + oy };
  const b: Vec2 = { x: rawB.x + ox, y: rawB.y + oy };

  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 6) return null;

  // Укорачиваем начало и конец дуги на 5px, чтобы не наезжать на саму кисть/снаряд
  const trim = Math.min(6, len * 0.16);
  const ux = dx / len;
  const uy = dy / len;
  const s: Vec2 = { x: a.x + ux * trim, y: a.y + uy * trim };
  const e: Vec2 = { x: b.x - ux * trim, y: b.y - uy * trim };

  const curve = motion.curve ?? 0;
  // Нормаль для плавной дуги
  const nx = -uy;
  const ny = ux;
  const cx = (s.x + e.x) / 2 + nx * curve;
  const cy = (s.y + e.y) / 2 + ny * curve;

  // Касательная на конце квадратичной кривой Безье (направлена от C к E)
  const tipAngle = Math.atan2(e.y - cy, e.x - cx) * RAD2DEG;
  const f = (n: number) => n.toFixed(1);

  return {
    path: `M ${f(s.x)} ${f(s.y)} Q ${f(cx)} ${f(cy)} ${f(e.x)} ${f(e.y)}`,
    tipX: Number(e.x.toFixed(1)),
    tipY: Number(e.y.toFixed(1)),
    angleDeg: Number(tipAngle.toFixed(1)),
  };
}
