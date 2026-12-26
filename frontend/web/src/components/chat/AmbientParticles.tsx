'use client';

import React, { useEffect, useRef } from 'react';

interface Particle {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  alpha: number;
}

/**
 * Subtle Claude-inspired ambient drifting particles behind the workspace canvas.
 * Respects `prefers-reduced-motion: reduce` and pauses automatically when hidden.
 */
export function AmbientParticles({ theme }: { theme: 'dark' | 'light' }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = 0;
    let height = 0;
    const count = 38;
    const particles: Particle[] = [];

    const seed = () => {
      particles.length = 0;
      for (let i = 0; i < count; i++) {
        particles.push({
          x: Math.random() * (width || 900),
          y: Math.random() * (height || 700),
          r: 0.75 + Math.random() * 1.15,
          vx: (Math.random() - 0.5) * 0.16,
          vy: 0.12 + Math.random() * 0.24,
          alpha: 0.14 + Math.random() * 0.28
        });
      }
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (particles.length === 0) seed();
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const isLight = theme === 'light';
    const baseRgb = isLight ? '15, 23, 18' : '242, 244, 242';
    const alphaScale = isLight ? 0.38 : 1;

    const tick = () => {
      if (document.visibilityState === 'visible' && width > 0 && height > 0) {
        ctx.clearRect(0, 0, width, height);
        for (const p of particles) {
          p.x += p.vx;
          p.y += p.vy;
          if (p.y > height + 4) {
            p.y = -4;
            p.x = Math.random() * width;
          }
          if (p.x < -4) p.x = width + 4;
          if (p.x > width + 4) p.x = -4;

          ctx.fillStyle = `rgba(${baseRgb}, ${(p.alpha * alphaScale).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [theme]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 w-full h-full z-0"
    />
  );
}
