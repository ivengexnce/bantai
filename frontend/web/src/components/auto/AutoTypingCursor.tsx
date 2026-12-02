'use client';

import { useEffect, useLayoutEffect, useRef } from 'react';

export interface MiniAutoState {
  roadOffset: number;
  wheelAngle: number;
  velocity: number;
  pitch: number;
  flagAngle: number;
  lastNow: number;
  sparkOffsets: [number, number, number];
}

const CURSOR_CSS_W = 56;
const CURSOR_CSS_H = 24;

function readThemeVar(name: string, fallback: string): string {
  if (typeof window === 'undefined') return fallback;
  const val = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return val || fallback;
}

/**
 * Renders one crisp 56x24px HiDPI animation frame of the inline Kaali-Peeli typing cursor.
 */
export function drawMiniAutoTrackFrame(
  ctx: CanvasRenderingContext2D,
  state: MiniAutoState,
  w: number,
  h: number,
  now: number,
  options: {
    active: boolean;
    settled: boolean;
    roadSpeed: number;
    reducedMotion: boolean;
  }
) {
  const autoBlack = readThemeVar('--bt-auto-black', '#181a24');
  const okColor = readThemeVar('--bt-ok', '#10b981');
  const roadY = h - 2.6;

  ctx.clearRect(0, 0, w, h);

  const dt = state.lastNow ? Math.min((now - state.lastNow) / 1000, 0.05) : 0.016;
  state.lastNow = now;

  const targetVelocity = options.reducedMotion
    ? 0
    : options.active && !options.settled
    ? options.roadSpeed
    : 0;

  const prevVelocity = state.velocity;
  if (options.reducedMotion) {
    state.velocity = 0;
    state.pitch = 0;
    state.flagAngle = options.settled ? 0 : 1.18;
  } else {
    state.velocity += (targetVelocity - state.velocity) * 0.16;
    if (Math.abs(state.velocity) < 0.01 && targetVelocity === 0) {
      state.velocity = 0;
    }

    state.roadOffset = (state.roadOffset + state.velocity * dt * 11.5) % 56;
    state.wheelAngle += state.velocity * dt * 2.9;

    const targetFlag = options.settled ? 0 : 1.18;
    state.flagAngle += (targetFlag - state.flagAngle) * 0.24;

    const speedRatio = Math.min(1, state.velocity / Math.max(options.roadSpeed, 1));
    let targetPitch = 0;
    if (options.active && !options.settled) {
      targetPitch = -0.035 * speedRatio;
    } else if (state.velocity > 0.15 && prevVelocity >= state.velocity) {
      // Brief forward braking pitch dip as the auto settles
      targetPitch = 0.028 * speedRatio;
    }
    state.pitch += (targetPitch - state.pitch) * 0.18;

    for (let i = 0; i < 3; i++) {
      state.sparkOffsets[i] = (state.sparkOffsets[i] + (1.2 + i * 0.4) * dt * (10 + state.velocity * 2)) % 10;
    }
  }

  // 1. Asphalt baseline track + 4 leftward-scrolling accent dashes
  ctx.save();
  ctx.strokeStyle = 'rgba(244, 241, 234, 0.18)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(1, roadY);
  ctx.lineTo(w - 1, roadY);
  ctx.stroke();

  ctx.fillStyle = 'rgba(240, 178, 50, 0.55)';
  for (let i = 0; i < 4; i++) {
    const rawX = i * 14 - state.roadOffset;
    const dx = ((rawX % 56) + 56) % 56;
    if (dx <= w - 4) {
      ctx.fillRect(dx, roadY - 0.5, 4.2, 1.1);
    }
  }
  ctx.restore();

  // Origin anchored near rear bumper at x=10.5 -> chassis spans ~10.5..39, beam 13..29.5 ahead of nose
  const chassisOriginX = 25;
  const speedRatio = Math.min(1, state.velocity / Math.max(options.roadSpeed, 1));
  const bounce =
    options.reducedMotion || state.velocity < 0.05
      ? 0
      : Math.sin(now * 0.048) * 0.55 * speedRatio;

  // 2. Three gold marigold exhaust token sparks drifting left behind rear bumper (10.5 - offset)
  if (state.velocity > 0.1 || (options.active && !options.settled && !options.reducedMotion)) {
    for (let i = 0; i < 3; i++) {
      const offset = state.sparkOffsets[i];
      const sx = 10.5 - offset;
      if (sx > 0.5) {
        const sy = roadY - 3.6 - Math.sin(offset * 0.8 + i) * 1.4;
        const alpha = Math.max(0.1, (1 - offset / 10) * 0.85);
        ctx.fillStyle = `rgba(240, 178, 50, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, i === 0 ? 1.15 : 0.85, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  ctx.save();
  ctx.translate(chassisOriginX, roadY - 3.0 + bounce);
  ctx.rotate(state.pitch);

  // 3. Forward headlamp beam cone projecting rightward (13px to 29.5px ahead of chassis origin)
  const coneIntensity = options.settled ? 0.14 : 0.32;
  const beamGrad = ctx.createLinearGradient(13, 0, 29.5, 0);
  beamGrad.addColorStop(0, `rgba(255, 224, 130, ${coneIntensity})`);
  beamGrad.addColorStop(1, 'rgba(255, 224, 130, 0)');
  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.moveTo(13, -3.4);
  ctx.lineTo(29.5, -7.2);
  ctx.lineTo(29.5, 2.2);
  ctx.lineTo(13, -1.3);
  ctx.closePath();
  ctx.fill();

  // 4. Charcoal canopy (--bt-auto-black) with crisp white rim highlight
  ctx.fillStyle = autoBlack;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(-12.5, -6.4);
  ctx.quadraticCurveTo(-12.5, -13.8, -4.5, -14.0);
  ctx.lineTo(5.6, -14.0);
  ctx.quadraticCurveTo(8.8, -13.9, 9.6, -10.8);
  ctx.lineTo(10.6, -6.4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Side passenger cabin cutout
  ctx.fillStyle = '#0d0e15';
  ctx.beginPath();
  ctx.roundRect(-8.5, -12.0, 7.6, 5.4, 1.2);
  ctx.fill();

  // Tinted windshield with diagonal reflection streak
  ctx.fillStyle = 'rgba(130, 185, 240, 0.34)';
  ctx.beginPath();
  ctx.moveTo(1.2, -12.2);
  ctx.lineTo(7.4, -12.2);
  ctx.lineTo(8.9, -6.8);
  ctx.lineTo(1.2, -6.8);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(3.4, -11.4);
  ctx.lineTo(6.2, -7.7);
  ctx.stroke();

  // 5. Marigold yellow lower tub (#f0b232) + beltline trim
  ctx.fillStyle = '#f0b232';
  ctx.beginPath();
  ctx.moveTo(-14.2, -2.5);
  ctx.quadraticCurveTo(-14.3, -6.6, -9.8, -6.6);
  ctx.lineTo(10.4, -6.6);
  ctx.quadraticCurveTo(13.2, -6.6, 13.4, -3.8);
  ctx.lineTo(13.4, -0.6);
  ctx.quadraticCurveTo(13.4, 0.4, 12.1, 0.4);
  ctx.lineTo(-12.4, 0.4);
  ctx.quadraticCurveTo(-14.2, 0.4, -14.2, -2.5);
  ctx.closePath();
  ctx.fill();

  // Beltline trim
  ctx.strokeStyle = '#b47409';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(-12.4, -4.3);
  ctx.lineTo(11.8, -4.3);
  ctx.stroke();

  // Warm headlamp bulb at front cowl
  ctx.fillStyle = '#fff5cc';
  ctx.beginPath();
  ctx.arc(12.9, -2.6, 1.25, 0, Math.PI * 2);
  ctx.fill();

  // 6. Mechanical meter flag (leans 1.18 rad crimson while running -> 0 rad emerald when settled)
  ctx.save();
  ctx.translate(8.4, -6.9);
  ctx.fillStyle = '#252936';
  ctx.fillRect(-1.2, -2.0, 2.4, 2.2);
  ctx.rotate(state.flagAngle);
  ctx.strokeStyle = 'rgba(244, 241, 234, 0.78)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(0, -1.6);
  ctx.lineTo(0, -6.8);
  ctx.stroke();
  ctx.fillStyle = options.settled ? okColor : '#ef4444';
  ctx.beginPath();
  ctx.roundRect(-0.3, -7.2, 3.4, 2.1, 0.5);
  ctx.fill();
  ctx.restore();

  // 7. Rotating 3-spoke wheels
  const drawMiniWheel = (wx: number, wy: number) => {
    ctx.save();
    ctx.translate(wx, wy);
    ctx.fillStyle = '#0c0d14';
    ctx.beginPath();
    ctx.arc(0, 0, 3.0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#f0b232';
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.arc(0, 0, 2.1, 0, Math.PI * 2);
    ctx.stroke();

    ctx.rotate(state.wheelAngle);
    ctx.strokeStyle = 'rgba(244, 241, 234, 0.78)';
    ctx.lineWidth = 0.7;
    for (let s = 0; s < 3; s++) {
      const ang = (s * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(ang) * 1.9, Math.sin(ang) * 1.9);
      ctx.stroke();
    }
    ctx.restore();
  };

  drawMiniWheel(-8.6, 0);
  drawMiniWheel(8.2, 0);

  ctx.restore();
}

interface UseInlineAutoCursorParams {
  active: boolean;
  settled: boolean;
  roadSpeed: number;
  reducedMotion: boolean;
  attachDeps: ReadonlyArray<unknown>;
}

/**
 * Reuses a single HiDPI 56x24px canvas node and moves it cleanly across Markdown slots
 * without unmounting or flickering the canvas surface during streaming.
 */
export function useInlineAutoCursor({
  active,
  settled,
  roadSpeed,
  reducedMotion,
  attachDeps
}: UseInlineAutoCursorParams) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<MiniAutoState>({
    roadOffset: 0,
    wheelAngle: 0,
    velocity: 0,
    pitch: 0,
    flagAngle: 1.18,
    lastNow: 0,
    sparkOffsets: [0, 3.3, 6.7]
  });

  const optsRef = useRef({ active, settled, roadSpeed, reducedMotion });
  optsRef.current = { active, settled, roadSpeed, reducedMotion };

  // Create/retain single persistent canvas node across stream lifecycle
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (!active && !settled) {
      if (canvasRef.current?.parentElement) {
        canvasRef.current.remove();
      }
      return;
    }

    if (!canvasRef.current) {
      const canvas = document.createElement('canvas');
      canvas.id = 'stream-auto-cursor';
      canvas.className = 'inline-auto-cursor';
      canvas.setAttribute('aria-hidden', 'true');
      canvasRef.current = canvas;
    }

    const canvas = canvasRef.current;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(CURSOR_CSS_W * dpr);
    const targetH = Math.round(CURSOR_CSS_H * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    // Reset start momentum smoothly when a brand-new stream starts
    if (active && !settled) {
      stateRef.current.lastNow = 0;
    }

    let rafId = 0;
    const tick = (now: number) => {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawMiniAutoTrackFrame(ctx, stateRef.current, CURSOR_CSS_W, CURSOR_CSS_H, now, optsRef.current);
      }
      if (!optsRef.current.reducedMotion && (optsRef.current.active || optsRef.current.settled)) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [active, settled, reducedMotion, roadSpeed]);

  // Synchronously snap the persistent canvas node into whichever slot Markdown rendered
  useLayoutEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas || (!active && !settled)) return;

    const slot = container.querySelector('#stream-cursor-slot');
    if (slot && canvas.parentElement !== slot) {
      slot.appendChild(canvas);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, settled, ...attachDeps]);

  return containerRef;
}
