'use client';

import React, { useEffect, useRef } from 'react';

export type AutoPhaseId = 'boot' | 'rag' | 'stream' | 'offline' | 'done' | 'error';

export interface AutoPhaseConfig {
  id: AutoPhaseId;
  pill: 'WAIT' | 'HIRED' | 'RUNNING' | 'LOCAL' | 'SORTED' | 'STALL';
  label: string;
  description: string;
  speedMultiplier: number;
  meterText: string;
  accentColor: string;
}

export const AUTO_PHASES: Record<AutoPhaseId, AutoPhaseConfig> = {
  boot: {
    id: 'boot',
    pill: 'WAIT',
    label: 'Warming up',
    description: 'Preparing your local chat desk & private memory',
    speedMultiplier: 0.45,
    meterText: 'WAIT',
    accentColor: '#f0b232'
  },
  rag: {
    id: 'rag',
    pill: 'HIRED',
    label: 'Reading docs',
    description: 'Scanning your uploaded PDFs & saved notes locally',
    speedMultiplier: 0.92,
    meterText: 'HIRED',
    accentColor: '#f0b232'
  },
  stream: {
    id: 'stream',
    pill: 'RUNNING',
    label: 'Cruising live',
    description: 'Writing your answer token-by-token on your hardware',
    speedMultiplier: 1.35,
    meterText: 'RUNNING',
    accentColor: '#10b981'
  },
  offline: {
    id: 'offline',
    pill: 'LOCAL',
    label: 'Offline helper',
    description: 'Running built-in helper while heavy engine is paused',
    speedMultiplier: 0.78,
    meterText: 'LOCAL',
    accentColor: '#fbbf24'
  },
  done: {
    id: 'done',
    pill: 'SORTED',
    label: 'All sorted',
    description: 'Parked at Marine Drive — ready for your next prompt',
    speedMultiplier: 0,
    meterText: 'SORTED',
    accentColor: '#10b981'
  },
  error: {
    id: 'error',
    pill: 'STALL',
    label: 'Engine paused',
    description: 'Hazard blinkers on — check connection or hit retry',
    speedMultiplier: 0,
    meterText: 'STALL',
    accentColor: '#ef4444'
  }
};

export const ROUTE_MILESTONES = [
  'CSMT',
  'Marine Drive',
  'Worli Sea Link',
  'Dadar Hub',
  'Bandra RAG',
  'Local Store'
];

interface ExhaustParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
}

interface PanoramaState {
  roadOffset: number;
  skylineOffset: number;
  wheelAngle: number;
  velocity: number;
  flagAngle: number;
  lastNow: number;
  exhaust: ExhaustParticle[];
  exhaustTimer: number;
}

function drawWheel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  angle: number
) {
  ctx.save();
  ctx.translate(x, y);

  // Outer rubber tire
  ctx.fillStyle = '#0b0c12';
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();

  // Tire sidewall rim
  ctx.strokeStyle = 'rgba(244, 241, 234, 0.2)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, 0, radius - 2.2, 0, Math.PI * 2);
  ctx.stroke();

  // Alloy dish
  ctx.fillStyle = '#252938';
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.56, 0, Math.PI * 2);
  ctx.fill();

  // 4-spoke alloy spokes
  ctx.rotate(angle);
  ctx.strokeStyle = '#f0b232';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 4; i++) {
    const theta = (i * Math.PI) / 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(theta) * (radius * 0.5), Math.sin(theta) * (radius * 0.5));
    ctx.stroke();
  }

  ctx.fillStyle = '#f4f1ea';
  ctx.beginPath();
  ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function spawnExhaust(state: PanoramaState, tailX: number, tailY: number, speed: number) {
  state.exhaust.push({
    x: tailX,
    y: tailY + (Math.random() - 0.5) * 2.5,
    vx: -(28 + speed * 18 + Math.random() * 14),
    vy: -(7 + Math.random() * 8),
    r: 2.5 + Math.random() * 1.8,
    alpha: 0.42
  });
  if (state.exhaust.length > 18) {
    state.exhaust.shift();
  }
}

function renderAutoFrame(
  ctx: CanvasRenderingContext2D,
  state: PanoramaState,
  w: number,
  h: number,
  now: number,
  phase: AutoPhaseConfig,
  reducedMotion: boolean
) {
  const dt = state.lastNow ? Math.min((now - state.lastNow) / 1000, 0.05) : 0.016;
  state.lastNow = now;

  const targetSpeed = reducedMotion ? 0 : phase.speedMultiplier * 92;
  if (reducedMotion) {
    state.velocity = 0;
    state.flagAngle = phase.id === 'done' || phase.id === 'error' ? 0 : 1.45;
  } else {
    state.velocity += (targetSpeed - state.velocity) * 0.08;
    state.skylineOffset = (state.skylineOffset + state.velocity * 0.7 * dt) % 360;
    state.roadOffset = (state.roadOffset + state.velocity * dt) % 1080;
    state.wheelAngle += (state.velocity * dt) / 14;

    const targetFlag = phase.id === 'done' || phase.id === 'error' ? 0 : 1.45;
    state.flagAngle += (targetFlag - state.flagAngle) * 0.14;

    state.exhaustTimer += dt;
    const spawnInterval = phase.speedMultiplier > 0 ? 0.11 / Math.max(phase.speedMultiplier, 0.45) : 0.48;
    if (state.exhaustTimer >= spawnInterval && phase.id !== 'done') {
      state.exhaustTimer = 0;
      const autoCenter = w * 0.46;
      spawnExhaust(state, autoCenter - 66, h - 42, phase.speedMultiplier);
    }

    for (const p of state.exhaust) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.r += dt * 7;
      p.alpha -= dt * 0.55;
    }
    state.exhaust = state.exhaust.filter(p => p.alpha > 0.03);
  }

  ctx.clearRect(0, 0, w, h);

  // 1. Dusk Marine Drive Sky Gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, h * 0.74);
  skyGrad.addColorStop(0, '#0a0b12');
  skyGrad.addColorStop(0.62, '#131625');
  skyGrad.addColorStop(1, '#1d1924');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h);

  // Warm coastal horizon glow
  const moonGlow = ctx.createRadialGradient(w * 0.72, h * 0.32, 8, w * 0.72, h * 0.32, Math.max(w * 0.36, 180));
  moonGlow.addColorStop(0, 'rgba(240, 178, 50, 0.16)');
  moonGlow.addColorStop(0.55, 'rgba(251, 191, 36, 0.05)');
  moonGlow.addColorStop(1, 'rgba(10, 10, 15, 0)');
  ctx.fillStyle = moonGlow;
  ctx.fillRect(0, 0, w, h * 0.76);

  // 2. Distant Mumbai Skyline Silhouette (0.7x parallax)
  const parapetY = h - 54;
  ctx.fillStyle = '#0e101a';
  const tileW = 360;
  for (let base = -state.skylineOffset; base < w + tileW; base += tileW) {
    // Sea Link pylons + cables silhouette
    ctx.fillRect(base + 30, parapetY - 46, 5, 46);
    ctx.fillRect(base + 62, parapetY - 58, 6, 58);
    ctx.strokeStyle = 'rgba(240, 178, 50, 0.14)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(base + 65, parapetY - 56);
    ctx.lineTo(base + 14, parapetY - 10);
    ctx.moveTo(base + 65, parapetY - 56);
    ctx.lineTo(base + 108, parapetY - 10);
    ctx.stroke();

    // Art-deco towers & stepped Mumbai apartments
    ctx.fillStyle = '#0f121d';
    ctx.fillRect(base + 120, parapetY - 36, 26, 36);
    ctx.fillRect(base + 150, parapetY - 64, 24, 64);
    ctx.fillRect(base + 178, parapetY - 44, 30, 44);
    ctx.fillRect(base + 216, parapetY - 76, 20, 76);
    ctx.fillRect(base + 242, parapetY - 52, 34, 52);
    // Gateway-inspired arch silhouette
    ctx.fillRect(base + 292, parapetY - 40, 42, 40);
    ctx.fillStyle = '#151828';
    ctx.fillRect(base + 305, parapetY - 22, 16, 22);

    // Subtle warm apartment windows
    ctx.fillStyle = 'rgba(240, 178, 50, 0.25)';
    ctx.fillRect(base + 156, parapetY - 54, 3, 3);
    ctx.fillRect(base + 163, parapetY - 42, 3, 3);
    ctx.fillRect(base + 221, parapetY - 65, 3, 3);
    ctx.fillRect(base + 251, parapetY - 38, 4, 3);
    ctx.fillStyle = '#0e101a';
  }

  // 3. Marine Drive Promenade Railing & Queen's Necklace Sodium Lamps
  ctx.fillStyle = '#161822';
  ctx.fillRect(0, parapetY, w, 16);
  ctx.strokeStyle = 'rgba(244, 241, 234, 0.14)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, parapetY + 3);
  ctx.lineTo(w, parapetY + 3);
  ctx.stroke();

  const lampSpacing = 120;
  const lampShift = state.roadOffset % lampSpacing;
  for (let lx = -lampShift; lx < w + lampSpacing; lx += lampSpacing) {
    // Concrete post
    ctx.fillStyle = '#222634';
    ctx.fillRect(lx, parapetY - 24, 3, 24);
    ctx.fillRect(lx - 3, parapetY - 25, 9, 2.5);
    // Sodium halo
    ctx.fillStyle = 'rgba(251, 191, 36, 0.22)';
    ctx.beginPath();
    ctx.arc(lx + 1.5, parapetY - 24, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(lx + 1.5, parapetY - 24, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. Asphalt Carriageway & Dashed Lane Markers
  const roadTop = parapetY + 14;
  ctx.fillStyle = '#0b0c12';
  ctx.fillRect(0, roadTop, w, h - roadTop);

  ctx.strokeStyle = 'rgba(244, 241, 234, 0.1)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, roadTop);
  ctx.lineTo(w, roadTop);
  ctx.stroke();

  const dashStep = 56;
  const dashShift = state.roadOffset % dashStep;
  ctx.fillStyle = 'rgba(240, 178, 50, 0.36)';
  for (let dx = -dashShift; dx < w + dashStep; dx += dashStep) {
    ctx.fillRect(dx, h - 18, 28, 2.5);
  }

  // 5. Scrolling Mumbai Route Milestones beneath the wheels
  const milestoneSpan = ROUTE_MILESTONES.length * 180;
  ctx.font = '500 10px "JetBrains Mono", monospace';
  for (let i = 0; i < ROUTE_MILESTONES.length; i++) {
    const rawX = i * 180 - (state.roadOffset % milestoneSpan);
    const mx = ((rawX % milestoneSpan) + milestoneSpan) % milestoneSpan - 60;
    if (mx > -90 && mx < w + 40) {
      ctx.fillStyle = 'rgba(240, 178, 50, 0.65)';
      ctx.beginPath();
      ctx.arc(mx, h - 8, 2.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(244, 241, 234, 0.58)';
      ctx.fillText(ROUTE_MILESTONES[i], mx + 6, h - 5);
    }
  }

  // 6. Exhaust Smoke Puffs
  for (const p of state.exhaust) {
    ctx.fillStyle = `rgba(210, 214, 224, ${p.alpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 7. Full-Detail Kaali-Peeli Auto
  const autoX = Math.max(92, w * 0.44);
  const wheelY = h - 30;
  const speedRatio = Math.min(1, state.velocity / 120);
  const bounce = reducedMotion || state.velocity < 2 ? 0 : Math.sin(now * 0.025) * 1.35 * speedRatio;
  const pitch = reducedMotion ? 0 : -0.026 * speedRatio;

  const isStall = phase.id === 'error';
  const hazardOn = isStall ? Math.sin(now * 0.012) > 0 : false;
  const beamAlpha = isStall ? (hazardOn ? 0.34 : 0.08) : phase.id === 'done' ? 0.14 : 0.3;

  ctx.save();
  ctx.translate(autoX, wheelY + bounce);
  ctx.rotate(pitch);

  // Soft ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath();
  ctx.ellipse(-2, 13, 62, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Pulsing forward headlamp beam
  const coneGrad = ctx.createLinearGradient(58, -18, 175, -18);
  coneGrad.addColorStop(0, `rgba(255, 228, 138, ${beamAlpha})`);
  coneGrad.addColorStop(1, 'rgba(255, 228, 138, 0)');
  ctx.fillStyle = coneGrad;
  ctx.beginPath();
  ctx.moveTo(58, -22);
  ctx.lineTo(175, -44);
  ctx.lineTo(175, 8);
  ctx.lineTo(58, -11);
  ctx.closePath();
  ctx.fill();

  // Charcoal black canopy with crisp rim highlight
  ctx.fillStyle = '#181a24';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-54, -27);
  ctx.quadraticCurveTo(-53, -64, -18, -66);
  ctx.lineTo(26, -66);
  ctx.quadraticCurveTo(42, -65, 46, -50);
  ctx.lineTo(50, -27);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Open passenger cabin interior + interior seat bench
  ctx.fillStyle = '#0d0f17';
  ctx.beginPath();
  ctx.roundRect(-36, -57, 36, 28, 4);
  ctx.fill();

  // Interior bench cushion
  ctx.fillStyle = '#5c3b28';
  ctx.beginPath();
  ctx.roundRect(-34, -37, 25, 8, 2);
  ctx.fill();
  ctx.fillStyle = '#734b34';
  ctx.beginPath();
  ctx.roundRect(-35, -49, 6, 15, 2);
  ctx.fill();

  // Driver partition glass
  ctx.fillStyle = '#131622';
  ctx.fillRect(6, -57, 16, 28);

  // Tinted front windshield + diagonal reflection streak
  ctx.fillStyle = 'rgba(130, 186, 240, 0.3)';
  ctx.beginPath();
  ctx.moveTo(27, -58);
  ctx.lineTo(42, -58);
  ctx.lineTo(49, -29);
  ctx.lineTo(27, -29);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(32, -53);
  ctx.lineTo(41, -35);
  ctx.stroke();

  // Lower marigold tub (#f0b232)
  ctx.fillStyle = '#f0b232';
  ctx.beginPath();
  ctx.moveTo(-60, -10);
  ctx.quadraticCurveTo(-60, -28, -42, -28);
  ctx.lineTo(48, -28);
  ctx.quadraticCurveTo(60, -28, 60, -15);
  ctx.lineTo(60, -3);
  ctx.quadraticCurveTo(60, 2, 54, 2);
  ctx.lineTo(-54, 2);
  ctx.quadraticCurveTo(-60, 2, -60, -10);
  ctx.closePath();
  ctx.fill();

  // Beltline accent stripe
  ctx.fillStyle = '#d48d11';
  ctx.fillRect(-53, -24, 108, 3);

  // Crisp BANTAI door lettering
  ctx.fillStyle = '#12131c';
  ctx.font = '700 8.5px "Space Grotesk", sans-serif';
  ctx.fillText('BANTAI', -25, -10);

  // 3 angled rear engine louver vents
  ctx.strokeStyle = '#7c4f08';
  ctx.lineWidth = 1.7;
  for (let v = 0; v < 3; v++) {
    const vx = -53 + v * 5.2;
    ctx.beginPath();
    ctx.moveTo(vx, -19);
    ctx.lineTo(vx - 2.5, -10);
    ctx.stroke();
  }

  // Front mudguard accent
  ctx.fillStyle = '#181a24';
  ctx.beginPath();
  ctx.arc(38, -2, 16.5, Math.PI * 1.05, Math.PI * 1.95);
  ctx.strokeStyle = '#f0b232';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  // Front headlamp + rear hazard taillight
  ctx.fillStyle = '#fff5cc';
  ctx.beginPath();
  ctx.arc(58, -16, 3.6, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = isStall ? (hazardOn ? '#ef4444' : '#4a1414') : '#b91c1c';
  ctx.beginPath();
  ctx.roundRect(-60.5, -18, 3.2, 6, 1.2);
  ctx.fill();

  // Articulated mechanical fare meter box + status LED + hinged flag
  ctx.save();
  ctx.translate(32, -29);
  ctx.fillStyle = '#1e2230';
  ctx.strokeStyle = 'rgba(244, 241, 234, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(-6, -11, 11, 10, 2);
  ctx.fill();
  ctx.stroke();

  // Meter status LED
  ctx.fillStyle = phase.accentColor;
  ctx.beginPath();
  ctx.arc(-1, -6, 1.9, 0, Math.PI * 2);
  ctx.fill();

  // Hinged mechanical flag (1.45 down when hired -> 0 upright when parked/sorted)
  ctx.translate(2.5, -9);
  ctx.rotate(state.flagAngle);
  ctx.strokeStyle = '#f4f1ea';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -13);
  ctx.stroke();

  ctx.fillStyle = phase.id === 'done' ? '#10b981' : '#ef4444';
  ctx.beginPath();
  ctx.roundRect(-0.5, -14, 9.5, 5.2, 1);
  ctx.fill();
  ctx.restore();

  // Spoked 4-spoke alloy wheels
  drawWheel(ctx, -37, 2, 13.2, state.wheelAngle);
  drawWheel(ctx, 38, 2, 13.2, state.wheelAngle);

  ctx.restore();
}

interface AutoPanoramaStageProps {
  phase: AutoPhaseId;
  onPhaseChange?: (phase: AutoPhaseId) => void;
  interactive?: boolean;
  compact?: boolean;
  headline?: string;
  subtitle?: string;
}

/**
 * Full-Stage Marine Drive Kaali-Peeli Panorama Canvas Stage supporting all 6 live system states.
 */
export function AutoPanoramaStage({
  phase,
  onPhaseChange,
  interactive = false,
  compact = false,
  headline,
  subtitle
}: AutoPanoramaStageProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sizeRef = useRef({ w: 640, h: compact ? 156 : 196 });
  const phaseConfig = AUTO_PHASES[phase] || AUTO_PHASES.boot;
  const phaseRef = useRef(phaseConfig);
  phaseRef.current = phaseConfig;

  const stateRef = useRef<PanoramaState>({
    roadOffset: 0,
    skylineOffset: 0,
    wheelAngle: 0,
    velocity: 0,
    flagAngle: phase === 'done' || phase === 'error' ? 0 : 1.45,
    lastNow: 0,
    exhaust: [],
    exhaustTimer: 0
  });

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;

    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = mq.matches;
    const onMq = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
    };
    mq.addEventListener?.('change', onMq);

    const cssH = compact ? 156 : 196;
    const updateSize = () => {
      const rect = host.getBoundingClientRect();
      const cssW = Math.max(280, Math.round(rect.width));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      sizeRef.current = { w: cssW, h: cssH };
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;
    };

    updateSize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateSize) : null;
    ro?.observe(host);

    let rafId = 0;
    const loop = (now: number) => {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const { w, h } = sizeRef.current;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        renderAutoFrame(ctx, stateRef.current, w, h, now, phaseRef.current, reducedMotion);
      }
      if (!reducedMotion) {
        rafId = requestAnimationFrame(loop);
      }
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      ro?.disconnect();
      mq.removeEventListener?.('change', onMq);
    };
  }, [compact]);

  return (
    <div className="w-full rounded-2xl border border-[#f4f1ea]/10 bg-[#0d0e16] overflow-hidden shadow-[0_20px_50px_-14px_rgba(0,0,0,0.85)]">
      {/* Top Status Strip */}
      <div className="px-3.5 py-2.5 bg-[#12131d] border-b border-[#f4f1ea]/8 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold uppercase tracking-wider border"
            style={{
              color: phaseConfig.accentColor,
              borderColor: `${phaseConfig.accentColor}55`,
              backgroundColor: `${phaseConfig.accentColor}1a`
            }}
          >
            <span
              className="w-1.5 h-1.5 rounded-full"
              style={{ backgroundColor: phaseConfig.accentColor }}
            />
            {phaseConfig.meterText}
          </span>
          <span className="text-xs font-medium text-[#f4f1ea] truncate">
            {headline || phaseConfig.label}
          </span>
        </div>

        <span className="text-[11px] text-[#9ca3b8] truncate">
          {subtitle || phaseConfig.description}
        </span>
      </div>

      {/* HiDPI Marine Drive Panorama Canvas */}
      <div ref={hostRef} className="w-full relative select-none">
        <canvas ref={canvasRef} className="block w-full" aria-hidden="true" />
      </div>

      {/* Optional Interactive 6-Phase Meter Switcher */}
      {interactive && onPhaseChange && (
        <div className="px-3 py-2 bg-[#11121a] border-t border-[#f4f1ea]/8 flex items-center justify-between gap-2 flex-wrap">
          <span className="text-[10px] font-mono uppercase tracking-wider text-[#8e95aa]">
            Marine Drive Stage
          </span>
          <div className="flex items-center gap-1 flex-wrap" role="group" aria-label="Auto status preview phases">
            {(Object.keys(AUTO_PHASES) as AutoPhaseId[]).map(pid => {
              const cfg = AUTO_PHASES[pid];
              const isActive = pid === phase;
              return (
                <button
                  key={pid}
                  type="button"
                  onClick={() => onPhaseChange(pid)}
                  className={`px-2 py-1 rounded-md text-[10px] font-mono font-semibold transition-colors min-h-[28px] ${
                    isActive
                      ? 'bg-[#f0b232] text-[#0a0a0f]'
                      : 'bg-[#f4f1ea]/5 text-[#a3a8b8] hover:text-[#f4f1ea] hover:bg-[#f4f1ea]/10'
                  }`}
                >
                  {cfg.pill}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
