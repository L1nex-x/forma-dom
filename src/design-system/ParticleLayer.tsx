import { memo, useEffect, useRef } from 'react';
import type { MotionIntensity } from '../types/app';

export type ParticlePreset =
  | 'creatine'
  | 'water'
  | 'waterGoal'
  | 'setDone'
  | 'exerciseDone'
  | 'pr'
  | 'workoutFinish'
  | 'meal';

type ParticleShape = 'circle' | 'drop' | 'star' | 'capsule' | 'confetti' | 'ring';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  drag: number;
  size: number;
  rotation: number;
  vRot: number;
  flip: number;
  vFlip: number;
  life: number;
  maxLife: number;
  color: string;
  secondaryColor?: string;
  shape: ParticleShape;
  ringMaxRadius?: number;
}

export interface EmitParticlesOptions {
  x: number;
  y: number;
  preset: ParticlePreset;
}

type EmitListener = (opts: EmitParticlesOptions) => void;

let currentMotionIntensity: MotionIntensity = 'max';
let activeListener: EmitListener | null = null;
const pendingTimeouts = new Set<number>();

interface ThemePalette {
  accent: string;
  accentBright: string;
  sage: string;
  creatine: string;
  creatineBright: string;
  water: string;
  waterBright: string;
  food: string;
  foodBright: string;
  sleep: string;
  ink: string;
}

let cachedPalette: ThemePalette | null = null;

/** Сбрасывает кэш палитры при смене темы/акцента, чтобы клики не форсировали getComputedStyle */
export function invalidateParticlePalette(): void {
  cachedPalette = null;
}

/** Синхронизирует режим интенсивности анимаций из AppContext без ререндеров холста */
export function setParticleMotionIntensity(mode: MotionIntensity): void {
  currentMotionIntensity = mode;
}

function shouldEmitParticles(): boolean {
  if (typeof window === 'undefined') return false;
  if (currentMotionIntensity !== 'max') return false;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
  return true;
}

/** Спавнит частицы строго из заданных координат viewport */
export function emitParticles(opts: EmitParticlesOptions): void {
  if (!shouldEmitParticles() || !activeListener) return;
  activeListener(opts);
}

/** Спавнит частицы из координат клика / тапа (с fallback на центр элемента при клавиатуре) */
export function emitParticlesFromEvent(
  event: { clientX?: number; clientY?: number; currentTarget?: EventTarget | null },
  preset: ParticlePreset,
): void {
  if (!shouldEmitParticles() || !activeListener) return;
  let x = event.clientX ?? 0;
  let y = event.clientY ?? 0;

  if ((x === 0 && y === 0) || !Number.isFinite(x) || !Number.isFinite(y)) {
    const el = event.currentTarget instanceof Element ? event.currentTarget : null;
    if (el) {
      const rect = el.getBoundingClientRect();
      x = rect.left + rect.width / 2;
      y = rect.top + rect.height / 2;
    } else {
      x = window.innerWidth / 2;
      y = window.innerHeight * 0.45;
    }
  }

  activeListener({ x, y, preset });
}

/** Спавнит частицы из центра DOM-элемента */
export function emitParticlesFromElement(el: Element | null, preset: ParticlePreset): void {
  if (!shouldEmitParticles() || !activeListener) return;
  if (!el) {
    activeListener({ x: window.innerWidth / 2, y: window.innerHeight * 0.4, preset });
    return;
  }
  const rect = el.getBoundingClientRect();
  activeListener({
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
    preset,
  });
}

/** Многоволновой салют (для завершения тренировки, 2.5 л воды или PR) */
export function emitCelebrationBurst(preset: 'workoutFinish' | 'waterGoal' | 'pr'): void {
  if (!shouldEmitParticles() || !activeListener) return;
  const w = window.innerWidth;
  const h = window.innerHeight;

  if (preset === 'workoutFinish') {
    activeListener({ x: w * 0.14, y: h * 0.86, preset: 'workoutFinish' });
    activeListener({ x: w * 0.86, y: h * 0.86, preset: 'workoutFinish' });
    const t = window.setTimeout(() => {
      pendingTimeouts.delete(t);
      if (!shouldEmitParticles() || !activeListener) return;
      activeListener({ x: w * 0.5, y: h * 0.42, preset: 'pr' });
    }, 260);
    pendingTimeouts.add(t);
    return;
  }

  if (preset === 'waterGoal') {
    activeListener({ x: w * 0.35, y: h * 0.52, preset: 'waterGoal' });
    const t = window.setTimeout(() => {
      pendingTimeouts.delete(t);
      if (!shouldEmitParticles() || !activeListener) return;
      activeListener({ x: w * 0.55, y: h * 0.46, preset: 'water' });
    }, 180);
    pendingTimeouts.add(t);
    return;
  }

  activeListener({ x: w * 0.5, y: h * 0.36, preset: 'pr' });
}

function readThemePalette(): ThemePalette {
  if (cachedPalette) return cachedPalette;
  const styles = getComputedStyle(document.documentElement);
  const pick = (name: string, fallback: string) => styles.getPropertyValue(name).trim() || fallback;
  cachedPalette = {
    accent: pick('--accent', '#de9e3c'),
    accentBright: pick('--accent-bright', '#efb963'),
    sage: pick('--sage', '#58ba86'),
    creatine: pick('--creatine', '#f06292'),
    creatineBright: pick('--creatine-bright', '#ff85ad'),
    water: pick('--water', '#38bdf8'),
    waterBright: pick('--water-bright', '#70d2fc'),
    food: pick('--food', '#f0a442'),
    foodBright: pick('--food-bright', '#f8bc6c'),
    sleep: pick('--sleep', '#9d87f7'),
    ink: pick('--text-ink', '#f4f1eb'),
  };
  return cachedPalette;
}

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function buildPresetParticles(x: number, y: number, preset: ParticlePreset): Particle[] {
  const pal = readThemePalette();
  const out: Particle[] = [];

  if (preset === 'creatine') {
    // Розовое кольцо-вспышка
    out.push({
      x,
      y,
      vx: 0,
      vy: 0,
      gravity: 0,
      drag: 1,
      size: 6,
      rotation: 0,
      vRot: 0,
      flip: 0,
      vFlip: 0,
      life: 0.42,
      maxLife: 0.42,
      color: pal.creatine,
      shape: 'ring',
      ringMaxRadius: 56,
    });
    // Мини-капсулы креатина
    for (let i = 0; i < 6; i += 1) {
      const angle = rand(-Math.PI * 0.92, -Math.PI * 0.08);
      const speed = rand(140, 290);
      out.push({
        x: x + rand(-8, 8),
        y: y + rand(-6, 6),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40,
        gravity: 680,
        drag: 0.97,
        size: rand(5.5, 7.5),
        rotation: rand(0, Math.PI * 2),
        vRot: rand(-9, 9),
        flip: 0,
        vFlip: 0,
        life: rand(0.68, 0.95),
        maxLife: 0.95,
        color: pal.creatine,
        secondaryColor: '#fff5f8',
        shape: 'capsule',
      });
    }
    // Розово-золотые звёзды-искры
    const colors = [pal.creatine, pal.creatineBright, '#ffd166', '#ffb4cf'];
    for (let i = 0; i < 20; i += 1) {
      const angle = rand(0, Math.PI * 2);
      const speed = rand(70, 260);
      const maxLife = rand(0.5, 0.85);
      out.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 75,
        gravity: 480,
        drag: 0.96,
        size: rand(3.5, 7),
        rotation: rand(0, Math.PI),
        vRot: rand(-8, 8),
        flip: 0,
        vFlip: 0,
        life: maxLife,
        maxLife,
        color: colors[i % colors.length],
        shape: i % 3 === 0 ? 'circle' : 'star',
      });
    }
    return out;
  }

  if (preset === 'water' || preset === 'waterGoal') {
    const isGoal = preset === 'waterGoal';
    out.push({
      x,
      y,
      vx: 0,
      vy: 0,
      gravity: 0,
      drag: 1,
      size: 6,
      rotation: 0,
      vRot: 0,
      flip: 0,
      vFlip: 0,
      life: 0.42,
      maxLife: 0.42,
      color: pal.water,
      shape: 'ring',
      ringMaxRadius: isGoal ? 78 : 52,
    });
    const colors = [pal.water, pal.waterBright, '#bae6fd', '#38bdf8'];
    const count = isGoal ? 34 : 18;
    for (let i = 0; i < count; i += 1) {
      const spread = isGoal ? Math.PI * 1.1 : Math.PI * 0.82;
      const angle = -Math.PI / 2 + rand(-spread / 2, spread / 2);
      const speed = rand(isGoal ? 160 : 120, isGoal ? 390 : 285);
      const maxLife = rand(0.52, isGoal ? 0.98 : 0.78);
      out.push({
        x: x + rand(-14, 14),
        y: y + rand(-4, 4),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40,
        gravity: 780,
        drag: 0.985,
        size: rand(3.6, isGoal ? 6.8 : 5.6),
        rotation: 0,
        vRot: 0,
        flip: 0,
        vFlip: 0,
        life: maxLife,
        maxLife,
        color: colors[i % colors.length],
        shape: i % 5 === 0 && isGoal ? 'star' : 'drop',
      });
    }
    return out;
  }

  if (preset === 'setDone') {
    out.push({
      x,
      y,
      vx: 0,
      vy: 0,
      gravity: 0,
      drag: 1,
      size: 6,
      rotation: 0,
      vRot: 0,
      flip: 0,
      vFlip: 0,
      life: 0.36,
      maxLife: 0.36,
      color: pal.sage,
      shape: 'ring',
      ringMaxRadius: 44,
    });
    const colors = [pal.sage, pal.accentBright, pal.accent, '#a7f3d0'];
    for (let i = 0; i < 15; i += 1) {
      const angle = rand(0, Math.PI * 2);
      const speed = rand(65, 220);
      const maxLife = rand(0.38, 0.65);
      out.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 45,
        gravity: 460,
        drag: 0.94,
        size: rand(2.8, 5.4),
        rotation: rand(0, Math.PI),
        vRot: rand(-8, 8),
        flip: 0,
        vFlip: 0,
        life: maxLife,
        maxLife,
        color: colors[i % colors.length],
        shape: i % 2 === 0 ? 'star' : 'circle',
      });
    }
    return out;
  }

  if (preset === 'exerciseDone') {
    out.push({
      x,
      y,
      vx: 0,
      vy: 0,
      gravity: 0,
      drag: 1,
      size: 8,
      rotation: 0,
      vRot: 0,
      flip: 0,
      vFlip: 0,
      life: 0.48,
      maxLife: 0.48,
      color: pal.sage,
      shape: 'ring',
      ringMaxRadius: 72,
    });
    const colors = [pal.sage, pal.accent, pal.accentBright, pal.water, pal.creatine];
    for (let i = 0; i < 32; i += 1) {
      const angle = rand(-Math.PI * 0.95, -Math.PI * 0.05);
      const speed = rand(140, 360);
      const maxLife = rand(0.68, 1.05);
      out.push({
        x: x + rand(-18, 18),
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 60,
        gravity: 640,
        drag: 0.975,
        size: rand(4.5, 7.5),
        rotation: rand(0, Math.PI * 2),
        vRot: rand(-10, 10),
        flip: rand(0, Math.PI),
        vFlip: rand(6, 12),
        life: maxLife,
        maxLife,
        color: colors[i % colors.length],
        shape: i % 3 === 0 ? 'star' : 'confetti',
      });
    }
    return out;
  }

  if (preset === 'pr') {
    const colors = ['#ffd166', pal.accentBright, pal.accent, '#fff1b8', pal.food];
    for (let i = 0; i < 36; i += 1) {
      const angle = -Math.PI / 2 + rand(-0.95, 0.95);
      const speed = rand(180, 420);
      const maxLife = rand(0.75, 1.18);
      out.push({
        x: x + rand(-24, 24),
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40,
        gravity: 590,
        drag: 0.97,
        size: rand(4.5, 8.2),
        rotation: rand(0, Math.PI * 2),
        vRot: rand(-9, 9),
        flip: rand(0, Math.PI),
        vFlip: rand(5, 11),
        life: maxLife,
        maxLife,
        color: colors[i % colors.length],
        shape: i % 2 === 0 ? 'star' : 'confetti',
      });
    }
    return out;
  }

  if (preset === 'workoutFinish') {
    const fromLeft = x < (typeof window !== 'undefined' ? window.innerWidth / 2 : 200);
    const colors = [pal.accent, pal.sage, pal.creatine, pal.water, '#ffd166', pal.sleep];
    for (let i = 0; i < 34; i += 1) {
      const baseAngle = fromLeft ? -Math.PI * 0.34 : -Math.PI * 0.66;
      const angle = baseAngle + rand(-0.38, 0.38);
      const speed = rand(340, 680);
      const maxLife = rand(1.05, 1.55);
      out.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        gravity: 690,
        drag: 0.985,
        size: rand(5.2, 8.5),
        rotation: rand(0, Math.PI * 2),
        vRot: rand(-11, 11),
        flip: rand(0, Math.PI * 2),
        vFlip: rand(7, 14),
        life: maxLife,
        maxLife,
        color: colors[i % colors.length],
        shape: i % 4 === 0 ? 'star' : 'confetti',
      });
    }
    return out;
  }

  // 'meal'
  const mealColors = [pal.food, pal.foodBright, pal.sage, pal.accentBright];
  for (let i = 0; i < 12; i += 1) {
    const angle = rand(0, Math.PI * 2);
    const speed = rand(55, 185);
    const maxLife = rand(0.4, 0.68);
    out.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 40,
      gravity: 400,
      drag: 0.94,
      size: rand(3, 5.2),
      rotation: rand(0, Math.PI),
      vRot: rand(-7, 7),
      flip: 0,
      vFlip: 0,
      life: maxLife,
      maxLife,
      color: mealColors[i % mealColors.length],
      shape: i % 2 === 0 ? 'star' : 'circle',
    });
  }
  return out;
}

function drawFourPointStar(ctx: CanvasRenderingContext2D, r: number) {
  const inner = r * 0.36;
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const rad = i % 2 === 0 ? r : inner;
    const a = (i * Math.PI) / 4;
    const px = Math.cos(a) * rad;
    const py = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

function drawDroplet(ctx: CanvasRenderingContext2D, r: number) {
  ctx.beginPath();
  ctx.moveTo(r * 1.45, 0);
  ctx.quadraticCurveTo(0, -r * 0.9, -r * 0.85, 0);
  ctx.quadraticCurveTo(0, r * 0.9, r * 1.45, 0);
  ctx.closePath();
  ctx.fill();
}

function drawCapsule(
  ctx: CanvasRenderingContext2D,
  r: number,
  color: string,
  secondary = '#ffffff',
) {
  const w = r * 2.1;
  const h = r * 1.05;
  const radius = h / 2;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, radius);
  ctx.clip();

  ctx.fillStyle = color;
  ctx.fillRect(-w / 2, -h / 2, w / 2 + 0.5, h);
  ctx.fillStyle = secondary;
  ctx.fillRect(0, -h / 2, w / 2 + 0.5, h);
  ctx.restore();
}

/**
 * Единый 120 Гц Canvas 2D слой частиц поверх приложения (включая Top Layer поверх <dialog>!).
 * Полностью останавливает requestAnimationFrame (0% CPU), когда частиц нет.
 */
export const ParticleLayer = memo(function ParticleLayer() {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const particles: Particle[] = [];
    let rafId = 0;
    let lastTime = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const promoteToTopLayer = () => {
      if (!host) return;
      try {
        if (host.matches(':popover-open')) {
          host.hidePopover();
        }
        host.showPopover();
      } catch {
        // Fallback: фиксированный z-[60]
      }
    };

    const demoteFromTopLayer = () => {
      if (!host) return;
      try {
        if (host.matches(':popover-open')) {
          host.hidePopover();
        }
      } catch {
        // ignore
      }
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    };

    resize();
    // Прогреваем кэш палитры сразу при монтировании, чтобы первый клик имел 0 style recalcs
    readThemePalette();
    window.addEventListener('resize', resize, { passive: true });

    const tick = (now: number) => {
      const dt = lastTime === 0 ? 1 / 60 : Math.min(0.032, (now - lastTime) / 1000);
      lastTime = now;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          particles.splice(i, 1);
          continue;
        }

        const progress = 1 - p.life / p.maxLife;
        const alpha =
          p.shape === 'ring' ? (1 - progress) * 0.72 : Math.min(1, p.life / (p.maxLife * 0.38));

        if (p.shape === 'ring') {
          const maxR = p.ringMaxRadius ?? 48;
          const eased = 1 - (1 - progress) * (1 - progress) * (1 - progress);
          const radius = 8 + eased * maxR;
          ctx.save();
          ctx.globalAlpha = Math.max(0, alpha);
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(1, 3.2 * (1 - progress));
          ctx.beginPath();
          ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
          continue;
        }

        const dragStep = p.drag ** (dt * 60);
        p.vx *= dragStep;
        p.vy = p.vy * dragStep + p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rotation += p.vRot * dt;
        p.flip += p.vFlip * dt;

        ctx.save();
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.translate(p.x, p.y);

        if (p.shape === 'drop') {
          const angle = Math.atan2(p.vy, p.vx);
          ctx.rotate(angle);
          ctx.fillStyle = p.color;
          drawDroplet(ctx, p.size * (0.65 + 0.35 * (1 - progress)));
        } else if (p.shape === 'star') {
          ctx.rotate(p.rotation);
          ctx.fillStyle = p.color;
          drawFourPointStar(ctx, p.size * (0.45 + 0.55 * (1 - progress * 0.45)));
        } else if (p.shape === 'capsule') {
          ctx.rotate(p.rotation);
          drawCapsule(ctx, p.size, p.color, p.secondaryColor);
        } else if (p.shape === 'confetti') {
          ctx.rotate(p.rotation);
          ctx.scale(Math.cos(p.flip), 1);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size * 0.65, -p.size * 0.32, p.size * 1.3, p.size * 0.64);
        } else {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(0, 0, p.size * (0.5 + 0.5 * (1 - progress * 0.4)), 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
      }

      if (particles.length > 0) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, width, height);
        rafId = 0;
        lastTime = 0;
        demoteFromTopLayer();
      }
    };

    activeListener = ({ x, y, preset }) => {
      const next = buildPresetParticles(x, y, preset);
      const maxParticles = 140;
      if (particles.length + next.length > maxParticles) {
        particles.splice(0, particles.length + next.length - maxParticles);
      }
      particles.push(...next);

      // Если это салют финиша или открыт <dialog> — поднимаем холст в Top Layer ПОСЛЕ showModal()
      if (preset === 'workoutFinish' || preset === 'pr' || document.querySelector('dialog[open]')) {
        window.requestAnimationFrame(() => {
          if (document.querySelector('dialog[open]')) {
            promoteToTopLayer();
          }
        });
      }

      if (rafId === 0) {
        lastTime = 0;
        rafId = window.requestAnimationFrame(tick);
      }
    };

    return () => {
      activeListener = null;
      window.removeEventListener('resize', resize);
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      for (const t of pendingTimeouts) {
        window.clearTimeout(t);
      }
      pendingTimeouts.clear();
      demoteFromTopLayer();
    };
  }, []);

  return (
    <div
      ref={hostRef}
      popover="manual"
      className="particle-top-layer pointer-events-none fixed inset-0 z-[60] h-full w-full"
    >
      <canvas ref={canvasRef} className="pointer-events-none block h-full w-full" />
    </div>
  );
});
