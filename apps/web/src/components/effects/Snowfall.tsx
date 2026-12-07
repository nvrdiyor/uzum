import { useEffect, useRef, useState } from 'react';
import { useUi } from '@/store/ui';

interface Flake {
  x: number;
  y: number;
  radius: number;
  speedY: number;
  driftX: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  alpha: number;
  depth: number;
  crystal: boolean;
  angle: number;
  spin: number;
}

const CRYSTAL_THRESHOLD = 0.86;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function createFlake(width: number, height: number, scatterY: boolean): Flake {
  const depth = Math.random();
  const crystal = depth >= CRYSTAL_THRESHOLD;
  const radius = crystal
    ? 3.8 + Math.random() * 2.6
    : 1.2 + depth * 2.8 + Math.random() * 0.6;

  return {
    x: Math.random() * width,
    y: scatterY ? Math.random() * height : -14 - Math.random() * 32,
    radius,
    speedY: 20 + depth * 38 + Math.random() * 12,
    driftX: -5 + Math.random() * 14,
    swayAmp: 8 + depth * 18,
    swayFreq: 0.45 + Math.random() * 0.65,
    phase: Math.random() * Math.PI * 2,
    alpha: 0.34 + depth * 0.56,
    depth,
    crystal,
    angle: Math.random() * Math.PI * 2,
    spin: (Math.random() - 0.5) * 0.7,
  };
}

function drawCrystal(
  ctx: CanvasRenderingContext2D,
  flake: Flake,
  strokeStyle: string,
  glowStyle: string,
) {
  const r = flake.radius;
  ctx.save();
  ctx.translate(flake.x, flake.y);
  ctx.rotate(flake.angle);

  // Markazda yumshoq yorug'lik nuqtasi
  ctx.fillStyle = glowStyle;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = Math.max(0.85, r * 0.2);
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i += 1) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -r);
    ctx.moveTo(0, -r * 0.58);
    ctx.lineTo(-r * 0.22, -r * 0.78);
    ctx.moveTo(0, -r * 0.58);
    ctx.lineTo(r * 0.22, -r * 0.78);
    ctx.stroke();
  }
  ctx.restore();
}

function drawOrb(
  ctx: CanvasRenderingContext2D,
  flake: Flake,
  dark: boolean,
) {
  const { x, y, radius, alpha } = flake;
  if (flake.depth > 0.48) {
    const grad = ctx.createRadialGradient(x, y, 0, x, y, radius * 1.45);
    if (dark) {
      grad.addColorStop(0, `rgba(255, 255, 255, ${alpha.toFixed(3)})`);
      grad.addColorStop(0.55, `rgba(214, 236, 255, ${(alpha * 0.6).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(214, 236, 255, 0)');
    } else {
      grad.addColorStop(0, `rgba(255, 255, 255, ${Math.min(0.98, alpha + 0.14).toFixed(3)})`);
      grad.addColorStop(0.52, `rgba(82, 142, 218, ${(alpha * 0.78).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(82, 142, 218, 0)');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, radius * 1.45, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  ctx.fillStyle = dark
    ? `rgba(235, 245, 255, ${alpha.toFixed(3)})`
    : `rgba(86, 144, 216, ${(alpha * 0.82).toFixed(3)})`;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(mq.matches);
    setReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

/**
 * Butun sayt bo'ylab yengil qor yog'ish effekti (Canvas).
 * Bosishlarni to'smaydi (`pointer-events-none`), `useUi.snow` tugmasi orqali
 * yoqib-o'chiriladi, `prefers-reduced-motion` da esa yanada sokinlashadi.
 */
export function Snowfall() {
  const snow = useUi((s) => s.snow);
  const theme = useUi((s) => s.theme);
  const reducedMotion = useReducedMotion();

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const themeRef = useRef(theme);
  themeRef.current = theme;
  const reducedRef = useRef(reducedMotion);
  reducedRef.current = reducedMotion;

  useEffect(() => {
    if (!snow) return undefined;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let flakes: Flake[] = [];

    const targetCount = (w: number, h: number) =>
      clamp(Math.round((w * h) / 14500), 36, 105);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const needed = targetCount(width, height);
      if (flakes.length === 0) {
        flakes = Array.from({ length: needed }, () => createFlake(width, height, true));
      } else if (flakes.length < needed) {
        while (flakes.length < needed) {
          flakes.push(createFlake(width, height, true));
        }
      } else if (flakes.length > needed) {
        flakes.length = needed;
      }
    };

    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let paused = document.hidden;

    const frame = (now: number) => {
      if (paused) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      ctx.clearRect(0, 0, width, height);
      const dark = themeRef.current === 'dark';
      const calm = reducedRef.current;
      const speedMul = calm ? 0.65 : 1;
      const swayMul = calm ? 0.35 : 1;

      for (let i = 0; i < flakes.length; i += 1) {
        const f = flakes[i];
        f.y += f.speedY * speedMul * dt;
        const sway = Math.sin(elapsed * f.swayFreq + f.phase) * f.swayAmp * swayMul;
        f.x += (f.driftX * speedMul + sway) * dt;
        if (!calm) f.angle += f.spin * dt;

        if (f.y > height + 16) {
          flakes[i] = createFlake(width, height, false);
          continue;
        }
        if (f.x < -20) f.x = width + 18;
        else if (f.x > width + 20) f.x = -18;

        if (f.crystal) {
          const stroke = dark
            ? `rgba(238, 248, 255, ${(f.alpha * 0.94).toFixed(3)})`
            : `rgba(74, 134, 212, ${(f.alpha * 0.88).toFixed(3)})`;
          const glow = dark
            ? `rgba(255, 255, 255, ${(f.alpha * 0.78).toFixed(3)})`
            : `rgba(255, 255, 255, ${(f.alpha * 0.95).toFixed(3)})`;
          drawCrystal(ctx, f, stroke, glow);
        } else {
          drawOrb(ctx, f, dark);
        }
      }

      rafId = window.requestAnimationFrame(frame);
    };

    const start = () => {
      if (paused) return;
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(frame);
    };

    const onVisibility = () => {
      paused = document.hidden;
      if (paused) {
        window.cancelAnimationFrame(rafId);
      } else {
        start();
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    start();

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [snow]);

  if (!snow) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-snowfall="active"
      className="pointer-events-none fixed inset-0 z-40 h-full w-full select-none"
    />
  );
}
