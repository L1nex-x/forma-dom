import assert from 'node:assert/strict';
import { getAllExercises } from '../src/data/exercises';
import {
  buildMotionArrowFromSpec,
  FLOOR_Y,
  getSchematicForExercise,
  interpolateKinematicPoses,
  RIG_BONES,
  SCENE_H,
  SCENE_W,
  type SolvedPose,
  solveKinematicPose,
} from '../src/data/exerciseSchematics';
import { dist2, type Vec2 } from '../src/data/kinematicRig';

const BONE_TOLERANCE_PCT = 0.02; // строго <= 2%
const MARGIN_MIN = 3; // чистые отступы внутри viewBox 320×220
const CONTACT_TOLERANCE_PX = 4.5; // допустимый допуск контакта опоры (радиус кисти/стопы)
const JOINT_HYPEREXT_TOL = 0.08; // допустимая микропогрешность (~4.5°) на прямых руках/ногах

function unitCross(a: Vec2, b: Vec2, c: Vec2): number {
  const ux = b.x - a.x;
  const uy = b.y - a.y;
  const lu = Math.hypot(ux, uy) || 1;
  const vx = c.x - b.x;
  const vy = c.y - b.y;
  const lv = Math.hypot(vx, vy) || 1;
  return (ux / lu) * (vy / lv) - (uy / lu) * (vx / lv);
}

interface ValidationIssue {
  exerciseId: string;
  exerciseName: string;
  phase: string;
  reason: string;
}

function checkBone(
  issues: ValidationIssue[],
  exId: string,
  exName: string,
  phase: string,
  boneName: string,
  a: Vec2,
  b: Vec2,
  expected: number,
) {
  const actual = dist2(a, b);
  const relErr = Math.abs(actual - expected) / expected;
  if (relErr > BONE_TOLERANCE_PCT) {
    issues.push({
      exerciseId: exId,
      exerciseName: exName,
      phase,
      reason: `bone "${boneName}" length ${actual.toFixed(2)} vs expected ${expected} (${(relErr * 100).toFixed(2)}% > 2%)`,
    });
  }
}

function checkInBounds(
  issues: ValidationIssue[],
  exId: string,
  exName: string,
  phase: string,
  label: string,
  pt: Vec2,
  padX = 0,
  padY = 0,
) {
  if (
    pt.x - padX < MARGIN_MIN ||
    pt.x + padX > SCENE_W - MARGIN_MIN ||
    pt.y - padY < MARGIN_MIN ||
    pt.y + padY > SCENE_H - MARGIN_MIN
  ) {
    issues.push({
      exerciseId: exId,
      exerciseName: exName,
      phase,
      reason: `point "${label}" (${pt.x.toFixed(1)}, ${pt.y.toFixed(1)}) pad(${padX},${padY}) outside viewBox ${SCENE_W}x${SCENE_H}`,
    });
  }
}

function validatePose(
  issues: ValidationIssue[],
  exId: string,
  exName: string,
  phase: string,
  pose: SolvedPose,
  checkContacts: boolean,
) {
  // 1. Проверка постоянства длин всех сегментов тела
  const torsoBase =
    pose.viewMode === 'front'
      ? { x: (pose.hip.x + pose.farHip.x) / 2, y: (pose.hip.y + pose.farHip.y) / 2 }
      : pose.hip;
  const torsoTop =
    pose.viewMode === 'front'
      ? { x: (pose.shoulder.x + pose.farShoulder.x) / 2, y: (pose.shoulder.y + pose.farShoulder.y) / 2 }
      : pose.shoulder;

  checkBone(issues, exId, exName, phase, 'torso', torsoBase, torsoTop, RIG_BONES.torso);
  checkBone(issues, exId, exName, phase, 'neck', pose.neckBase, pose.head, RIG_BONES.neck);
  checkBone(issues, exId, exName, phase, 'nearUpperArm', pose.shoulder, pose.elbow, RIG_BONES.upperArm);
  checkBone(issues, exId, exName, phase, 'nearForearm', pose.elbow, pose.hand, RIG_BONES.forearm);
  checkBone(issues, exId, exName, phase, 'farUpperArm', pose.farShoulder, pose.farElbow, RIG_BONES.upperArm);
  checkBone(issues, exId, exName, phase, 'farForearm', pose.farElbow, pose.farHand, RIG_BONES.forearm);
  checkBone(issues, exId, exName, phase, 'nearThigh', pose.hip, pose.knee, RIG_BONES.thigh);
  checkBone(issues, exId, exName, phase, 'nearShin', pose.knee, pose.ankle, RIG_BONES.shin);
  checkBone(issues, exId, exName, phase, 'farThigh', pose.farHip, pose.farKnee, RIG_BONES.thigh);
  checkBone(issues, exId, exName, phase, 'farShin', pose.farKnee, pose.farAnkle, RIG_BONES.shin);
  checkBone(issues, exId, exName, phase, 'nearFoot', pose.ankle, pose.toe, RIG_BONES.foot);
  checkBone(issues, exId, exName, phase, 'farFoot', pose.farAnkle, pose.farToe, RIG_BONES.foot);

  // 1B. Проверка анатомического направления сгиба локтей и колен (запрещает вывернутые суставы)
  const eNear = unitCross(pose.shoulder, pose.elbow, pose.hand);
  const eFar = unitCross(pose.farShoulder, pose.farElbow, pose.farHand);
  const kNear = unitCross(pose.hip, pose.knee, pose.ankle);
  const kFar = unitCross(pose.farHip, pose.farKnee, pose.farAnkle);

  if (pose.viewMode === 'side') {
    const sign = pose.facing * pose.chestSign;
    // Локоть в профиле сгибается только вперёд (sign * cross <= 0), никогда не выворачивается назад
    if (sign * eNear > JOINT_HYPEREXT_TOL) {
      issues.push({
        exerciseId: exId,
        exerciseName: exName,
        phase,
        reason: `inverted near elbow bend (sign*cross=${(sign * eNear).toFixed(3)} > ${JOINT_HYPEREXT_TOL})`,
      });
    }
    if (sign * eFar > JOINT_HYPEREXT_TOL) {
      issues.push({
        exerciseId: exId,
        exerciseName: exName,
        phase,
        reason: `inverted far elbow bend (sign*cross=${(sign * eFar).toFixed(3)} > ${JOINT_HYPEREXT_TOL})`,
      });
    }
    // Колено в профиле сгибается только назад (sign * cross >= 0), никогда не выгибается вперёд
    if (sign * kNear < -JOINT_HYPEREXT_TOL) {
      issues.push({
        exerciseId: exId,
        exerciseName: exName,
        phase,
        reason: `inverted near knee bend (sign*cross=${(sign * kNear).toFixed(3)} < -${JOINT_HYPEREXT_TOL})`,
      });
    }
    if (sign * kFar < -JOINT_HYPEREXT_TOL) {
      issues.push({
        exerciseId: exId,
        exerciseName: exName,
        phase,
        reason: `inverted far knee bend (sign*cross=${(sign * kFar).toFixed(3)} < -${JOINT_HYPEREXT_TOL})`,
      });
    }
  } else {
    // В двустороннем анфасе руки и ноги обязаны быть зеркально симметричны по знаку сгиба
    if (!pose.activeArm && Math.abs(eNear + eFar) > 0.15) {
      issues.push({
        exerciseId: exId,
        exerciseName: exName,
        phase,
        reason: `asymmetric front elbow bends (near=${eNear.toFixed(2)}, far=${eFar.toFixed(2)})`,
      });
    }
    if (!pose.activeLeg && !pose.activeArm && Math.abs(kNear + kFar) > 0.15) {
      issues.push({
        exerciseId: exId,
        exerciseName: exName,
        phase,
        reason: `asymmetric front knee bends (near=${kNear.toFixed(2)}, far=${kFar.toFixed(2)})`,
      });
    }
    // В анфасе согнутый локоть при опоре/тяге не должен проваливаться внутрь грудной клетки
    if (
      Math.abs(eNear) > 0.25 &&
      pose.hand.y > pose.shoulder.y - 6 &&
      pose.elbow.x > pose.shoulder.x + 4 &&
      pose.elbow.x > pose.hand.x + 4
    ) {
      issues.push({
        exerciseId: exId,
        exerciseName: exName,
        phase,
        reason: `front near elbow collapses inward (elbow.x=${pose.elbow.x.toFixed(1)}, shoulder.x=${pose.shoulder.x.toFixed(1)})`,
      });
    }
    if (
      Math.abs(eFar) > 0.25 &&
      pose.farHand.y > pose.farShoulder.y - 6 &&
      pose.farElbow.x < pose.farShoulder.x - 4 &&
      pose.farElbow.x < pose.farHand.x - 4
    ) {
      issues.push({
        exerciseId: exId,
        exerciseName: exName,
        phase,
        reason: `front far elbow collapses inward (elbow.x=${pose.farElbow.x.toFixed(1)}, shoulder.x=${pose.farShoulder.x.toFixed(1)})`,
      });
    }
  }

  // 2. Проверка границ viewBox для всех суставов, головы и снарядов
  checkInBounds(issues, exId, exName, phase, 'head', pose.head, RIG_BONES.headRx, RIG_BONES.headRy);
  for (const [k, pt] of [
    ['shoulder', pose.shoulder],
    ['hip', pose.hip],
    ['elbow', pose.elbow],
    ['hand', pose.hand],
    ['knee', pose.knee],
    ['ankle', pose.ankle],
    ['toe', pose.toe],
    ['farElbow', pose.farElbow],
    ['farHand', pose.farHand],
    ['farKnee', pose.farKnee],
    ['farAnkle', pose.farAnkle],
    ['farToe', pose.farToe],
  ] as const) {
    checkInBounds(issues, exId, exName, phase, k, pt, 3, 3);
    // Ни одна часть тела не проваливается сквозь пол
    if (pt.y > FLOOR_Y + 4) {
      issues.push({
        exerciseId: exId,
        exerciseName: exName,
        phase,
        reason: `joint "${k}" y=${pt.y.toFixed(1)} sinks below floorY=${FLOOR_Y}`,
      });
    }
  }

  for (const app of pose.apparatus) {
    if (app.x !== undefined && app.y !== undefined) {
      const padX = app.kind === 'barbell' ? 23 : app.kind === 'dumbbell' ? 14 : 11;
      const padY = app.kind === 'barbell' ? 9 : app.kind === 'dumbbell' ? 7 : 8;
      checkInBounds(issues, exId, exName, phase, `apparatus:${app.kind}`, { x: app.x, y: app.y }, padX, padY);
    }
    if (app.rect) {
      checkInBounds(issues, exId, exName, phase, `rect:${app.kind}:tl`, { x: app.rect.x, y: app.rect.y });
      checkInBounds(issues, exId, exName, phase, `rect:${app.kind}:br`, {
        x: app.rect.x + app.rect.w,
        y: app.rect.y + app.rect.h,
      });
    }
  }

  // 3. Проверка реальных точек опоры (пол, скамья, стена, перекладина)
  if (checkContacts && pose.contacts) {
    const c = pose.contacts;
    if (c.floorFeet === 'both' || c.floorFeet === 'near') {
      const soleY = Math.max(pose.ankle.y + RIG_BONES.ankleDrop, pose.toe.y);
      if (Math.abs(soleY - FLOOR_Y) > CONTACT_TOLERANCE_PX) {
        issues.push({
          exerciseId: exId,
          exerciseName: exName,
          phase,
          reason: `near foot soleY=${soleY.toFixed(1)} not grounded on floorY=${FLOOR_Y}`,
        });
      }
    }
    if (c.floorFeet === 'both' || c.floorFeet === 'far') {
      const soleY = Math.max(pose.farAnkle.y + RIG_BONES.ankleDrop, pose.farToe.y);
      if (Math.abs(soleY - FLOOR_Y) > CONTACT_TOLERANCE_PX + 3) {
        issues.push({
          exerciseId: exId,
          exerciseName: exName,
          phase,
          reason: `far foot soleY=${soleY.toFixed(1)} not grounded on floorY=${FLOOR_Y}`,
        });
      }
    }
    if (c.floorHands === 'both' || c.floorHands === 'near') {
      if (Math.abs(pose.hand.y + 3 - FLOOR_Y) > CONTACT_TOLERANCE_PX) {
        issues.push({
          exerciseId: exId,
          exerciseName: exName,
          phase,
          reason: `near hand y=${pose.hand.y.toFixed(1)} not grounded on floorY=${FLOOR_Y}`,
        });
      }
    }
    if (c.floorForearm) {
      if (
        Math.abs(pose.elbow.y + 4.5 - FLOOR_Y) > CONTACT_TOLERANCE_PX + 2 ||
        Math.abs(pose.hand.y + 3.5 - FLOOR_Y) > CONTACT_TOLERANCE_PX + 2
      ) {
        issues.push({
          exerciseId: exId,
          exerciseName: exName,
          phase,
          reason: `forearm not resting on floorY=${FLOOR_Y} (elbow.y=${pose.elbow.y.toFixed(1)}, hand.y=${pose.hand.y.toFixed(1)})`,
        });
      }
    }
    if (c.floorSupine) {
      const backY = Math.max(pose.shoulder.y, pose.hip.y) + 10;
      if (Math.abs(backY - FLOOR_Y) > CONTACT_TOLERANCE_PX) {
        issues.push({
          exerciseId: exId,
          exerciseName: exName,
          phase,
          reason: `supine backY=${backY.toFixed(1)} not resting on floorY=${FLOOR_Y}`,
        });
      }
    }
    if (c.benchSupportY !== undefined && c.benchContact) {
      const by = c.benchSupportY;
      let ptY = 0;
      if (c.benchContact === 'nearHand') ptY = pose.hand.y + 2;
      else if (c.benchContact === 'farHand') ptY = pose.farHand.y + 2;
      else if (c.benchContact === 'farAnkle') ptY = pose.farAnkle.y + 4;
      else if (c.benchContact === 'hip') ptY = pose.hip.y + 6;
      else if (c.benchContact === 'nearToe') ptY = pose.toe.y;
      else if (c.benchContact === 'bothToes') ptY = pose.ankle.y + 6;
      if (Math.abs(ptY - by) > CONTACT_TOLERANCE_PX + 3) {
        issues.push({
          exerciseId: exId,
          exerciseName: exName,
          phase,
          reason: `bench contact "${c.benchContact}" y=${ptY.toFixed(1)} misses benchSupportY=${by}`,
        });
      }
    }
    if (c.wallContactX) {
      const hand = c.wallContactX.limb === 'nearHand' ? pose.hand : pose.farHand;
      if (Math.abs(hand.x - c.wallContactX.x) > CONTACT_TOLERANCE_PX + 2) {
        issues.push({
          exerciseId: exId,
          exerciseName: exName,
          phase,
          reason: `wall contact "${c.wallContactX.limb}" x=${hand.x.toFixed(1)} misses wallX=${c.wallContactX.x}`,
        });
      }
    }
    if (c.barY !== undefined) {
      if (
        Math.abs(pose.hand.y - c.barY) > CONTACT_TOLERANCE_PX ||
        Math.abs(pose.farHand.y - c.barY) > CONTACT_TOLERANCE_PX
      ) {
        issues.push({
          exerciseId: exId,
          exerciseName: exName,
          phase,
          reason: `pullup hands (${pose.hand.y.toFixed(1)}, ${pose.farHand.y.toFixed(1)}) miss barY=${c.barY}`,
        });
      }
    }
  }
}

// ==================== ПРОГОН ВСЕХ 85 УПРАЖНЕНИЙ + СИНТЕТИЧЕСКОГО ПОДТЯГИВАНИЯ ====================
const allExercises = getAllExercises();
assert.equal(allExercises.length, 85, `Expected 85 exercises in library, got ${allExercises.length}`);

const testSet = [
  ...allExercises,
  {
    ...allExercises[0],
    id: 'synthetic-pullup',
    name: 'Подтягивания на турнике',
    equipment: 'Турник',
  },
];

const issues: ValidationIssue[] = [];
let totalPosesChecked = 0;
let unilateralCount = 0;

for (const ex of testSet) {
  const spec = getSchematicForExercise(ex);
  const p1 = solveKinematicPose(spec.phase1);
  const p2 = solveKinematicPose(spec.phase2);

  // Проверка односторонних упражнений (все «одной рукой» обязаны иметь activeArm)
  const isOneArmExercise = /(одной рук|1 рук|на руку|one-arm)/i.test(`${ex.name} ${ex.repsLabel}`);
  if (isOneArmExercise) {
    unilateralCount += 1;
    if (spec.phase1.activeArm !== 'near' && spec.phase1.activeArm !== 'far') {
      issues.push({
        exerciseId: ex.id,
        exerciseName: ex.name,
        phase: 'unilateral',
        reason: `Expected unilateral activeArm ('near' | 'far'), got ${String(spec.phase1.activeArm)}`,
      });
    }
  }

  for (const t of [0, 0.25, 0.5, 0.75, 1]) {
    const pose = interpolateKinematicPoses(spec.phase1, spec.phase2, t);
    validatePose(issues, ex.id, ex.name, `t=${t}`, pose, t === 0 || t === 1);
    totalPosesChecked += 1;
  }

  // Проверка границ стрелки траектории
  const arrow = buildMotionArrowFromSpec(p1, p2, spec.motion, false);
  if (arrow) {
    checkInBounds(issues, ex.id, ex.name, 'arrow', 'arrowTip', { x: arrow.tipX, y: arrow.tipY }, 6, 6);
  }
}

if (issues.length > 0) {
  console.error(`SCHEMATICS VALIDATION FAILED (${issues.length} issues):`);
  for (const issue of issues.slice(0, 40)) {
    console.error(`  [${issue.exerciseId} | ${issue.phase}] ${issue.reason}`);
  }
  process.exit(1);
}

console.log(
  `ALL_85_EXERCISE_SCHEMATICS_VALIDATED (exercises=${allExercises.length}+1 pullup, frames=${totalPosesChecked}, oneArm=${unilateralCount}, maxBoneErr<=2%, contacts=OK, viewBox=OK)`,
);
