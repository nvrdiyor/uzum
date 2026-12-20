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
  angle: number;
  spin: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/** Telefonda parchalar kichikroq (egasi, 2026-12-20): katta ekran uchun o'lcham telefonda yirik ko'rinardi */
function sizeScale(width: number): number {
  if (width < 640) return 0.6;
  if (width < 1024) return 0.8;
  return 1;
}

function createFlake(width: number, height: number, scatterY: boolean): Flake {
  const depth = Math.random();
  /*
   * Har bir zarra — olti nurli qor parchasi (2026-12-20, egasi: "bir 2 ta qor
   * parcha qolgani oddiy dumaloq"). Ilgari faqat eng yaqin 14% i parcha edi,
   * qolgani dumaloq nuqta bo'lib ko'rinardi. Uzoqdagilari kichikroq va xiraroq,
   * lekin nurlari ko'rinadigan darajada (≥ 2.6px).
   */
  const radius = (2.6 + depth * 3.4 + Math.random() * 0.8) * sizeScale(width);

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

  // Markazda kichik yorug'lik nuqtasi — katta bo'lsa parcha dumaloq bo'lib ko'rinadi
  ctx.fillStyle = glowStyle;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
  ctx.fill();

  // Olti nur; kattaroq parchada har nurda "V" shoxchalar
  const branches = r >= 3.2;
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = Math.max(0.6, r * 0.17);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < 6; i += 1) {
    ctx.rotate(Math.PI / 3);
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -r);
    if (branches) {
      ctx.moveTo(0, -r * 0.55);
      ctx.lineTo(-r * 0.26, -r * 0.8);
      ctx.moveTo(0, -r * 0.55);
      ctx.lineTo(r * 0.26, -r * 0.8);
    }
  }
  ctx.stroke();
  ctx.restore();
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

        const stroke = dark
          ? `rgba(238, 248, 255, ${(f.alpha * 0.94).toFixed(3)})`
          : `rgba(74, 134, 212, ${(f.alpha * 0.88).toFixed(3)})`;
        const glow = dark
          ? `rgba(255, 255, 255, ${(f.alpha * 0.78).toFixed(3)})`
          : `rgba(255, 255, 255, ${(f.alpha * 0.95).toFixed(3)})`;
        drawCrystal(ctx, f, stroke, glow);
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
