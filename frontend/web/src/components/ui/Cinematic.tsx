'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, ArrowUp } from 'lucide-react';

/** Slide + fade reveal when scrolled into viewport (triggers once upward, respects reduced motion). */
export function Reveal({
  children,
  index = 0,
  className = '',
  as: Tag = 'div'
}: {
  children: React.ReactNode;
  index?: number;
  className?: string;
  as?: React.ElementType;
}) {
  const ref = useRef<HTMLElement>(null);
  const [on, setOn] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setOn(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setOn(true);
          io.disconnect();
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.06 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <Tag
      ref={ref}
      style={{ ['--i' as string]: Math.min(index, 6) }}
      className={`cx-reveal ${on ? 'is-in' : ''} ${className}`.trim()}
    >
      {children}
    </Tag>
  );
}

/** Pattern 4: Mask line-by-line display reveal (supports both first-paint and scroll-triggered headings). */
export function LineMaskReveal({
  lines,
  className = '',
  lineClassName = ''
}: {
  lines: string[];
  className?: string;
  lineClassName?: string;
}) {
  return (
    <span className={`block ${className}`.trim()}>
      {lines.map((line, i) => (
        <span key={line} className="cx-line-wrap block overflow-hidden">
          <span
            style={{ ['--line-i' as string]: i }}
            className={`cx-line-inner block ${lineClassName}`.trim()}
          >
            {line}
          </span>
        </span>
      ))}
    </span>
  );
}

/** Mouse spotlight card (Phase 7C Recipe 06). */
export function SpotlightCard({
  children,
  className = '',
  zoom3d = false
}: {
  children: React.ReactNode;
  className?: string;
  zoom3d?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);
  const [inView, setInView] = useState(!zoom3d);

  useEffect(() => {
    if (!zoom3d) return;
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
          io.disconnect();
        }
      },
      { rootMargin: '0px 0px -10% 0px', threshold: 0.1 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [zoom3d]);

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el || rafRef.current !== null) return;
    const clientX = e.clientX;
    const clientY = e.clientY;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      const rect = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${Math.round(clientX - rect.left)}px`);
      el.style.setProperty('--my', `${Math.round(clientY - rect.top)}px`);
    });
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return (
    <div
      ref={ref}
      onMouseMove={handleMouseMove}
      className={`cx-spotlight ${zoom3d ? `cx-zoom-3d ${inView ? 'is-in' : ''}` : ''} ${className}`.trim()}
    >
      {children}
    </div>
  );
}

/** Pattern 1: True continuous multi-layer parallax wrapper (transform-only 60fps via rAF). */
export function ParallaxLayer({
  children,
  speed = -0.15,
  maxOffset = 110,
  scaleEnd = 1,
  className = ''
}: {
  children: React.ReactNode;
  speed?: number;
  maxOffset?: number;
  scaleEnd?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let rafId: number | null = null;
    const update = () => {
      rafId = null;
      const mobileFactor = window.innerWidth < 768 ? 0.35 : 1;
      const raw = window.scrollY * speed * mobileFactor;
      const y = Math.max(-maxOffset, Math.min(maxOffset, raw));
      const ratio = Math.min(1, window.scrollY / 650);
      const sc = scaleEnd !== 1 ? 1 + (scaleEnd - 1) * ratio * mobileFactor : 1;
      el.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0) scale(${sc.toFixed(4)})`;
    };
    const onScroll = () => {
      if (rafId === null) rafId = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [speed, maxOffset, scaleEnd]);

  return (
    <div ref={ref} className={`will-change-transform ${className}`.trim()}>
      {children}
    </div>
  );
}

/** Pattern 3: Continuous scroll-scrubbed 3D card zoom (reversibly pitches & scales across full viewport pass). */
export function ScrollZoom3D({
  children,
  className = ''
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let rafId: number | null = null;
    const update = () => {
      rafId = null;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const mobileFactor = window.innerWidth < 768 ? 0.45 : 1;
      const center = rect.top + rect.height * 0.5;
      const delta = Math.max(-1, Math.min(1, (center - vh * 0.5) / (vh * 0.72)));
      const closeness = 1 - Math.abs(delta);
      const rot = (delta > 0 ? delta * 14 : delta * 6) * mobileFactor;
      const sc = 1 - (1 - closeness) * 0.1 * mobileFactor;
      const y = delta * 16 * mobileFactor;
      el.style.transform = `perspective(1200px) translate3d(0, ${y.toFixed(1)}px, 0) rotateX(${rot.toFixed(2)}deg) scale(${sc.toFixed(4)})`;
      el.style.opacity = `${(0.72 + closeness * 0.28).toFixed(3)}`;
    };
    const onScroll = () => {
      if (rafId === null) rafId = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div ref={ref} data-scroll-zoom-3d="1" className={`will-change-transform ${className}`.trim()}>
      {children}
    </div>
  );
}

/** Pattern 7: Scroll-driven exploded 3D architectural layer sculpture (CSS 3D transform driven by 0..1 progress). */
export function ScrollVault3D({
  progress,
  activeIdx
}: {
  progress: number;
  activeIdx: number;
}) {
  const layers = [
    { id: '01', name: 'MongoDB Identity Vault', detail: 'AES-256 PII + HttpOnly UID', color: '#ffb800' },
    { id: '02', name: 'Cloud Firestore Isolation', detail: '/users/{uid}/* strictly scoped', color: '#3ce8a6' },
    { id: '03', name: 'Ollama Local Inference', detail: 'localhost:11434 3B / 7B stream', color: '#2b3cff' },
    { id: '04', name: 'Human Authorization Gate', detail: 'Approve / Skip + TOTP verify', color: '#ff2e7e' }
  ];

  // Continuous rotation & explosion gap driven by section scroll progress (0..1)
  const rotateX = 24 - progress * 14;
  const rotateY = -14 + progress * 28;
  const explodeGap = 8 + Math.sin(progress * Math.PI) * 14;

  return (
    <div
      aria-hidden="true"
      className="rounded-2xl border border-white/[0.08] bg-[#0a0a09] p-4 overflow-hidden select-none"
      style={{ perspective: '900px' }}
    >
      <div className="flex items-center justify-between font-mono text-[10px] text-[#c5bfb2] mb-3">
        <span>SYSTEM LAYERS</span>
        <span className="text-[#ffb800] tabular-nums">{Math.round(progress * 100)}%</span>
      </div>
      <div
        className="space-y-1.5 transition-transform duration-150 ease-out will-change-transform"
        style={{
          transformStyle: 'preserve-3d',
          transform: `rotateX(${rotateX.toFixed(1)}deg) rotateY(${rotateY.toFixed(1)}deg)`
        }}
      >
        {layers.map((layer, idx) => {
          const selected = idx === activeIdx;
          const zShift = selected ? explodeGap + 12 : idx * 2;
          return (
            <div
              key={layer.id}
              className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 transition-all duration-200 ${
                selected
                  ? 'border-[#ffb800]/60 bg-[#181611] text-white'
                  : 'border-white/10 bg-[#12110f] text-[#989083]'
              }`}
              style={{
                transform: `translateZ(${zShift.toFixed(1)}px) translateX(${selected ? '6px' : '0px'})`
              }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="h-2 w-2 shrink-0" style={{ backgroundColor: layer.color }} />
                <span className="font-mono text-[11px] font-bold truncate">{layer.name}</span>
              </div>
              <span className="font-mono text-[9px] uppercase tracking-wider shrink-0 opacity-85">
                {layer.detail}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Pattern 5: Scroll-linked horizontal drift track (supports left or right direction cleanly). */
export function ScrollDriftTrack({
  children,
  range = 320,
  direction = 'left',
  className = ''
}: {
  children: React.ReactNode;
  range?: number;
  direction?: 'left' | 'right';
  className?: string;
}) {
  const trackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = trackRef.current;
    if (!el || typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let rafId: number | null = null;
    const update = () => {
      rafId = null;
      const d = document.documentElement;
      const maxScroll = Math.max(1, d.scrollHeight - window.innerHeight);
      const ratio = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      const offset = direction === 'left' ? -ratio * range : -range + ratio * range;
      el.style.transform = `translate3d(${offset.toFixed(1)}px, 0, 0)`;
    };
    const onScroll = () => {
      if (rafId === null) rafId = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [range, direction]);

  return (
    <div ref={trackRef} className={className}>
      {children}
    </div>
  );
}

/** Pattern 6 & 8: Interactive Arc / Focus-Frame Slider with keyboard navigation & angled flanking wings. */
export interface FocusFrameItem {
  id: string;
  tag: string;
  title: string;
  summary: string;
  spec: string;
}

export function FocusFrameSlider({
  items,
  runwayRef
}: {
  items: FocusFrameItem[];
  runwayRef?: React.RefObject<HTMLElement>;
}) {
  const [active, setActive] = useState(0);
  const [scrubPct, setScrubPct] = useState(0);
  const deckRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Array<HTMLElement | null>>([]);
  const activeRef = useRef(0);

  const count = items.length;
  const maxIdx = Math.max(1, count - 1);

  const applyCardTransforms = useCallback(
    (floatIdx: number) => {
      const compact = typeof window !== 'undefined' && window.innerWidth < 768;
      const xStep = compact ? 185 : 340;
      const zStep = compact ? 115 : 155;
      const yawStep = compact ? 28 : 23;

      for (let idx = 0; idx < count; idx++) {
        const card = cardRefs.current[idx];
        if (!card) continue;
        const offset = idx - floatIdx;
        const abs = Math.abs(offset);
        const x = offset * xStep;
        const z = -abs * zStep;
        const rotY = Math.max(-44, Math.min(44, offset * -yawStep));
        const rotX = Math.min(10, abs * 3.2);
        const sc = Math.max(0.7, 1 - abs * 0.14);
        const op = compact ? (abs > 1.35 ? 0 : Math.max(0.22, 1 - abs * 0.56)) : abs > 2.25 ? 0 : Math.max(0.2, 1 - abs * 0.36);

        card.style.transform = `translate3d(calc(-50% + ${x.toFixed(1)}px), -50%, ${z.toFixed(1)}px) rotateY(${rotY.toFixed(2)}deg) rotateX(${rotX.toFixed(2)}deg) scale(${sc.toFixed(4)})`;
        card.style.opacity = `${op.toFixed(3)}`;
        card.style.zIndex = String(30 - Math.round(abs * 6));
        card.style.pointerEvents = abs > 1.65 ? 'none' : 'auto';
      }
    },
    [count]
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      applyCardTransforms(activeRef.current);
      return;
    }

    let rafId: number | null = null;
    const update = () => {
      rafId = null;
      const target = runwayRef?.current || deckRef.current;
      if (!target) return;
      const rect = target.getBoundingClientRect();
      const travel = Math.max(1, target.offsetHeight - window.innerHeight);
      const ratio = runwayRef?.current
        ? Math.min(1, Math.max(0, (72 - rect.top) / travel))
        : Math.min(1, Math.max(0, (window.innerHeight * 0.7 - rect.top) / Math.max(1, window.innerHeight * 0.7)));

      const floatIdx = ratio * maxIdx;
      applyCardTransforms(floatIdx);

      const nextActive = Math.min(count - 1, Math.max(0, Math.round(floatIdx)));
      if (nextActive !== activeRef.current) {
        activeRef.current = nextActive;
        setActive(nextActive);
      }
      setScrubPct(Math.round(ratio * 100));
    };

    const onScroll = () => {
      if (rafId === null) rafId = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [runwayRef, count, maxIdx, applyCardTransforms]);

  const jumpToSlide = (targetIdx: number) => {
    const clamped = ((targetIdx % count) + count) % count;
    const runway = runwayRef?.current;
    if (runway && typeof window !== 'undefined') {
      const rect = runway.getBoundingClientRect();
      const docTop = window.scrollY + rect.top;
      const travel = Math.max(1, runway.offsetHeight - window.innerHeight);
      if (travel > 40) {
        const destY = docTop - 72 + (clamped / maxIdx) * travel;
        window.scrollTo({ top: destY, behavior: 'smooth' });
        return;
      }
    }
    activeRef.current = clamped;
    setActive(clamped);
    applyCardTransforms(clamped);
  };

  return (
    <div ref={deckRef} data-scroll-deck-3d="1" className="space-y-4">
      {/* Live 3D Scroll-Scrub Progress Indicator */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--t2)]">
          <span>CAPABILITIES · {items[active]?.tag}</span>
          <span className="text-[#ffb800] tabular-nums">
            0{active + 1} / 0{count} · {scrubPct}%
          </span>
        </div>
        <div className="h-[3px] w-full bg-[var(--s2)] overflow-hidden" aria-hidden="true">
          <div
            className="h-full bg-[#ffb800] origin-left transition-transform duration-100"
            style={{ transform: `scaleX(${Math.max(0.06, scrubPct / 100)})` }}
          />
        </div>
      </div>

      {/* True 5-Card Perspective 3D Arc Stage */}
      <div
        role="region"
        aria-roledescription="carousel"
        aria-label="Core BANTAI capabilities"
        tabIndex={0}
        onKeyDown={e => {
          if (e.key === 'ArrowRight') {
            e.preventDefault();
            jumpToSlide(active + 1);
          } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            jumpToSlide(active - 1);
          }
        }}
        className="relative h-[275px] sm:h-[295px] w-full overflow-x-clip select-none"
        style={{ perspective: '1500px', transformStyle: 'preserve-3d' }}
      >
        {items.map((item, idx) => {
          const isCenter = idx === active;
          return (
            <article
              key={item.id}
              ref={el => {
                cardRefs.current[idx] = el;
              }}
              data-scroll-deck-card={idx}
              data-scroll-deck-center={isCenter ? '1' : undefined}
              onClick={() => {
                if (!isCenter) jumpToSlide(idx);
              }}
              className={`absolute left-1/2 top-1/2 w-[92%] max-w-[540px] min-h-[235px] sm:min-h-[250px] rounded-2xl p-5 sm:p-7 flex flex-col justify-between gap-3.5 transition-[border-color,box-shadow,background-color] duration-200 will-change-transform ${
                isCenter
                  ? 'border border-[#ffb800]/55 bg-[#12110f] text-[#f7f3e8] shadow-[0_24px_60px_rgba(0,0,0,0.45)]'
                  : 'cursor-pointer border border-[var(--line)] bg-[var(--s1)] text-[var(--t)] hover:border-[#ffb800]/50'
              }`}
              style={{
                transform: `translate3d(calc(-50% + ${idx * 340}px), -50%, ${-idx * 155}px) rotateY(${Math.max(-44, idx * -23)}deg) scale(${Math.max(0.7, 1 - idx * 0.14)})`,
                opacity: idx > 2 ? 0 : Math.max(0.2, 1 - idx * 0.36),
                zIndex: 30 - idx * 6
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`font-mono text-[10px] sm:text-[11px] font-black uppercase tracking-wider px-2.5 py-0.5 ${
                    isCenter ? 'bg-[#ffb800] text-[#111110]' : 'bg-[var(--s2)] text-[var(--t2)]'
                  }`}
                >
                  {item.tag}
                </span>
                <span
                  className={`font-mono text-xs tabular-nums ${
                    isCenter ? 'text-[#3ce8a6] font-bold' : 'text-[var(--t2)]'
                  }`}
                >
                  {idx + 1} / {count}
                </span>
              </div>
              <div className="space-y-1.5">
                <h3 className={`font-display text-xl sm:text-2xl font-black ${isCenter ? 'text-white' : 'text-[var(--t)]'}`}>
                  {item.title}
                </h3>
                <p
                  className={`text-xs sm:text-sm leading-relaxed line-clamp-3 ${
                    isCenter ? 'text-[#c5bfb2]' : 'text-[var(--t2)]'
                  }`}
                >
                  {item.summary}
                </p>
              </div>
              <p
                className={`border-t pt-2.5 font-mono text-[11px] truncate ${
                  isCenter ? 'border-white/15 text-[#3ce8a6]' : 'border-[var(--line)] text-[var(--t2)]'
                }`}
              >
                {item.spec}
              </p>
            </article>
          );
        })}
      </div>

      {/* Tactile Pagination Bar + Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5" role="group" aria-label="Slide index">
          {items.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => jumpToSlide(idx)}
              aria-label={`Show slide ${idx + 1}: ${item.title}`}
              aria-current={idx === active ? 'true' : undefined}
              className={`min-h-[44px] min-w-[44px] rounded-full font-mono text-xs font-bold border transition-colors tabular-nums ${
                idx === active
                  ? 'bg-[#ffb800] text-[#111110] border-[#ffb800]'
                  : 'bg-[var(--s1)] text-[var(--t2)] border-black/15 dark:border-white/15 hover:border-[#ffb800]'
              }`}
            >
              0{idx + 1}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => jumpToSlide(active - 1)}
            aria-label="Previous capability"
            className="min-h-[44px] min-w-[44px] rounded-full inline-flex items-center justify-center border border-black/15 dark:border-white/15 bg-[var(--s1)] text-[var(--t)] hover:border-[#ffb800] transition-colors"
          >
            <ArrowLeft size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => jumpToSlide(active + 1)}
            aria-label="Next capability"
            className="min-h-[44px] min-w-[44px] rounded-full inline-flex items-center justify-center border border-black/15 dark:border-white/15 bg-[var(--s1)] text-[var(--t)] hover:border-[#ffb800] transition-colors"
          >
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}

/** Compute normalized scroll progress (0..1) through a target section container element. */
export function useSectionScrollProgress(ref: React.RefObject<HTMLElement>): number {
  const [ratio, setRatio] = useState(0);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let rafId: number | null = null;
    const update = () => {
      rafId = null;
      const el = ref.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const total = Math.max(1, el.offsetHeight - window.innerHeight * 0.55);
      const passed = -rect.top + window.innerHeight * 0.25;
      setRatio(Math.min(1, Math.max(0, passed / total)));
    };
    const onScroll = () => {
      if (rafId === null) rafId = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [ref]);

  return ratio;
}

/** Magnetic primary hero CTA (max +/-6px pointer pull on desktop pointer devices only). */
export function MagneticLink({
  href,
  children,
  className = ''
}: {
  href: string;
  children: React.ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLAnchorElement>(null);

  const onMove = (e: React.MouseEvent<HTMLAnchorElement>) => {
    const el = ref.current;
    if (!el || typeof window === 'undefined') return;
    if (
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      !window.matchMedia('(hover: hover) and (pointer: fine)').matches
    ) {
      return;
    }
    const r = el.getBoundingClientRect();
    const dx = Math.max(-6, Math.min(6, ((e.clientX - (r.left + r.width / 2)) / (r.width / 2)) * 6));
    const dy = Math.max(-5, Math.min(5, ((e.clientY - (r.top + r.height / 2)) / (r.height / 2)) * 5));
    el.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
  };

  const onLeave = () => {
    if (ref.current) ref.current.style.transform = '';
  };

  return (
    <Link
      ref={ref}
      href={href}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      className={className}
    >
      {children}
    </Link>
  );
}

/** Streaming typewriter hook respecting prefers-reduced-motion. */
export function useTypewriter(text: string, restartKey: unknown, speed = 3): string {
  const [n, setN] = useState(0);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setN(text.length);
      return;
    }
    setN(0);
    const id = setInterval(() => {
      setN(p => (p + speed >= text.length ? (clearInterval(id), text.length) : p + speed));
    }, 22);
    return () => clearInterval(id);
  }, [text, restartKey, speed]);

  return text.slice(0, n);
}

/** Scroll-linked vertical progress meter percentage (0-100) + scrolledY pixels. */
export function useScrollMetrics(): { progress: number; scrolledY: number } {
  const [metrics, setMetrics] = useState({ progress: 0, scrolledY: 0 });

  useEffect(() => {
    let rafId: number | null = null;
    const update = () => {
      rafId = null;
      const d = document.documentElement;
      const m = d.scrollHeight - window.innerHeight;
      const y = window.scrollY;
      setMetrics({
        progress: m > 0 ? Math.min(100, Math.max(0, (y / m) * 100)) : 0,
        scrolledY: y
      });
    };
    const onScroll = () => {
      if (rafId === null) rafId = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, []);

  return metrics;
}

/** Floating back-to-top button appearing after scrolling (Phase 7C Scroll Progress UI). */
export function BackToTopPill({ visible }: { visible: boolean }) {
  if (!visible) return null;
  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      aria-label="Scroll back to top"
      className="animate-panel-swap cx-btn fixed bottom-[76px] right-4 md:bottom-6 md:right-6 z-30 inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-black/15 dark:border-white/15 bg-[var(--s1)] px-4 py-2 font-mono text-xs font-bold uppercase text-[var(--t)] shadow-[0_8px_24px_rgba(0,0,0,0.28)] backdrop-blur-md"
    >
      <ArrowUp size={14} aria-hidden="true" />
      <span>Top</span>
    </button>
  );
}

export function useScrollProgress(): number {
  return useScrollMetrics().progress;
}

/** Normalized 0..1 entrance progress as an element enters upward into the viewport (e.g. footer stage). */
export function useElementEnterProgress(ref: React.RefObject<HTMLElement>): number {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setProgress(1);
      return;
    }

    let rafId: number | null = null;
    const update = () => {
      rafId = null;
      const el = ref.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const total = Math.max(120, Math.min(vh * 0.58, rect.height * 0.8));
      const entered = vh - rect.top;
      setProgress(Math.min(1, Math.max(0, entered / total)));
    };
    const onScroll = () => {
      if (rafId === null) rafId = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [ref]);

  return progress;
}
