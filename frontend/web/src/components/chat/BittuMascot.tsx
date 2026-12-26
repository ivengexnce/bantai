'use client';

import React, { useEffect, useRef, useState } from 'react';

export type BittuMood = 'idle' | 'typing' | 'thinking' | 'sleep' | 'happy';

interface BittuMascotProps {
  mood: BittuMood;
  speech: string;
  compact?: boolean;
  onQuip?: (line: string) => void;
}

const QUIPS = [
  'Haan bantai, bol!',
  'Chai break le lo ☕',
  'Bug hai? Dikhao!'
];

export function BittuMascot({ mood, speech, compact = false, onQuip }: BittuMascotProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const pupilsRef = useRef<SVGGElement>(null);
  const [jumping, setJumping] = useState(false);
  const [speechBump, setSpeechBump] = useState(false);

  // Publish serialized Bittu SVG data URI into CSS --bittu-pic for peeking & running micro-animations
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || typeof document === 'undefined') return;
    try {
      const clone = svg.cloneNode(true) as SVGSVGElement;
      clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      clone.removeAttribute('id');
      const serialized = new XMLSerializer().serializeToString(clone);
      document.documentElement.style.setProperty(
        '--bittu-pic',
        `url("data:image/svg+xml,${encodeURIComponent(serialized)}")`
      );
    } catch {
      // Safe fallback if XMLSerializer is unavailable
    }
  }, []);

  // Pointer-tracking pupils (clamped -3px..+3px)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onMove = (e: PointerEvent) => {
      const svg = svgRef.current;
      const pupils = pupilsRef.current;
      if (!svg || !pupils) return;
      if (mood === 'sleep') {
        pupils.style.transform = '';
        return;
      }
      const r = svg.getBoundingClientRect();
      if (!r.width) return;
      const clamp = (v: number) => Math.max(-3, Math.min(3, v / 80));
      pupils.style.transform = `translate(${clamp(e.clientX - r.x - r.width / 2)}px, ${clamp(
        e.clientY - r.y - r.height / 2
      )}px)`;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [mood]);

  // Subtle speech bubble pop whenever Bittu's text updates
  useEffect(() => {
    setSpeechBump(true);
    const t = setTimeout(() => setSpeechBump(false), 320);
    return () => clearTimeout(t);
  }, [speech]);

  const handleClick = () => {
    setJumping(false);
    requestAnimationFrame(() => setJumping(true));
    setTimeout(() => setJumping(false), 620);
    if (onQuip) {
      const line = QUIPS[Math.floor(Math.random() * QUIPS.length)];
      onQuip(line);
    }
  };

  const moodClass =
    mood === 'thinking'
      ? 'bittu-thinking'
      : mood === 'typing'
      ? 'bittu-typing'
      : mood === 'sleep'
      ? 'bittu-sleep'
      : mood === 'happy'
      ? 'bittu-happy'
      : '';

  return (
    <div className={`bittu-mascot-block flex flex-col items-center select-none ${moodClass}`}>
      <button
        type="button"
        onClick={handleClick}
        aria-label="Bittu, Bantai’s helmet buddy"
        className="group bg-transparent border-0 p-1 rounded-2xl focus-visible:outline-[#a6e275]"
      >
        <svg
          ref={svgRef}
          viewBox="0 0 140 112"
          shapeRendering="crispEdges"
          role="img"
          aria-hidden="true"
          className={`bittu-svg block ${jumping ? 'bittu-jump' : ''} ${
            compact ? 'w-[70px] h-[56px]' : 'w-[140px] h-[112px]'
          }`}
        >
          {/* Antenna & blinking gold LED */}
          <rect x="66.8" y="8" width="6.7" height="8.3" fill="#5b42b5" />
          <rect className="bittu-led" x="64.0" y="0" width="12.3" height="8.3" fill="#ffcc33" />

          {/* Legs */}
          <rect x="30" y="88" width="8.3" height="16.3" fill="#5b42b5" />

          {/* Waving Arm */}
          <g className="bittu-arm">
            <rect x="102" y="88" width="8.3" height="16.3" fill="#5b42b5" />
            <rect x="102" y="104" width="8.3" height="8.3" fill="#fffaf0" />
          </g>

          {/* Exact HTML SVG pixel geometry & colors */}
          <rect x="46" y="16" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="54" y="16" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="62" y="16" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="70" y="16" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="78" y="16" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="86" y="16" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="30" y="24" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="38" y="24" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="46" y="24" width="8.3" height="8.3" fill="#a78bfa" />
          <rect x="54" y="24" width="8.3" height="8.3" fill="#a78bfa" />
          <rect x="62" y="24" width="8.3" height="8.3" fill="#a78bfa" />
          <rect x="70" y="24" width="8.3" height="8.3" fill="#a78bfa" />
          <rect x="78" y="24" width="8.3" height="8.3" fill="#a78bfa" />
          <rect x="86" y="24" width="8.3" height="8.3" fill="#a78bfa" />
          <rect x="94" y="24" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="102" y="24" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="22" y="32" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="30" y="32" width="8.3" height="8.3" fill="#a78bfa" />
          <rect x="38" y="32" width="8.3" height="8.3" fill="#a78bfa" />
          <rect x="46" y="32" width="8.3" height="8.3" fill="#fffaf0" />
          <rect x="54" y="32" width="8.3" height="8.3" fill="#fffaf0" />
          <rect x="62" y="32" width="8.3" height="8.3" fill="#a78bfa" />
          <rect x="70" y="32" width="8.3" height="8.3" fill="#a78bfa" />
          <rect x="78" y="32" width="8.3" height="8.3" fill="#a78bfa" />
          <rect x="86" y="32" width="8.3" height="8.3" fill="#8b6cf0" />
          <rect x="94" y="32" width="8.3" height="8.3" fill="#8b6cf0" />
          <rect x="102" y="32" width="8.3" height="8.3" fill="#8b6cf0" />
          <rect x="110" y="32" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="22" y="40" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="30" y="40" width="8.3" height="8.3" fill="#a78bfa" />
          <rect x="38" y="40" width="8.3" height="8.3" fill="#fffaf0" />
          <rect x="46" y="40" width="8.3" height="8.3" fill="#8b6cf0" />
          <rect x="54" y="40" width="8.3" height="8.3" fill="#8b6cf0" />
          <rect x="62" y="40" width="8.3" height="8.3" fill="#8b6cf0" />
          <rect x="70" y="40" width="8.3" height="8.3" fill="#8b6cf0" />
          <rect x="78" y="40" width="8.3" height="8.3" fill="#8b6cf0" />
          <rect x="86" y="40" width="8.3" height="8.3" fill="#8b6cf0" />
          <rect x="94" y="40" width="8.3" height="8.3" fill="#8b6cf0" />
          <rect x="102" y="40" width="8.3" height="8.3" fill="#8b6cf0" />
          <rect x="110" y="40" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="14" y="48" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="22" y="48" width="8.3" height="8.3" fill="#ffcc33" />
          <rect x="30" y="48" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="38" y="48" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="46" y="48" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="54" y="48" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="62" y="48" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="70" y="48" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="78" y="48" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="86" y="48" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="94" y="48" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="102" y="48" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="110" y="48" width="8.3" height="8.3" fill="#ffcc33" />
          <rect x="118" y="48" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="14" y="56" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="22" y="56" width="8.3" height="8.3" fill="#ffcc33" />
          <rect x="30" y="56" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="38" y="56" width="8.3" height="8.3" fill="#2b2540" />
          <rect x="46" y="56" width="8.3" height="8.3" fill="#2b2540" />
          <rect x="54" y="56" width="8.3" height="8.3" fill="#2b2540" />
          <rect x="62" y="56" width="8.3" height="8.3" fill="#2b2540" />
          <rect x="70" y="56" width="8.3" height="8.3" fill="#2b2540" />
          <rect x="78" y="56" width="8.3" height="8.3" fill="#2b2540" />
          <rect x="86" y="56" width="8.3" height="8.3" fill="#2b2540" />
          <rect x="94" y="56" width="8.3" height="8.3" fill="#2b2540" />
          <rect x="102" y="56" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="110" y="56" width="8.3" height="8.3" fill="#ffcc33" />
          <rect x="118" y="56" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="14" y="64" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="22" y="64" width="8.3" height="8.3" fill="#ffcc33" />
          <rect x="30" y="64" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="38" y="64" width="8.3" height="8.3" fill="#2b2540" />
          <rect x="46" y="64" width="8.3" height="8.3" fill="#2b2540" />
          <rect x="54" y="64" width="8.3" height="8.3" fill="#2b2540" />
          <rect x="62" y="64" width="8.3" height="8.3" fill="#2b2540" />
          <rect x="70" y="64" width="8.3" height="8.3" fill="#2b2540" />
          <rect x="78" y="64" width="8.3" height="8.3" fill="#2b2540" />
          <rect x="86" y="64" width="8.3" height="8.3" fill="#2b2540" />
          <rect x="94" y="64" width="8.3" height="8.3" fill="#2b2540" />
          <rect x="102" y="64" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="110" y="64" width="8.3" height="8.3" fill="#ffcc33" />
          <rect x="118" y="64" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="14" y="72" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="22" y="72" width="8.3" height="8.3" fill="#5b42b5" />
          <rect x="30" y="72" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="38" y="72" width="8.3" height="8.3" fill="#2b2540" />
          <rect x="46" y="72" width="8.3" height="8.3" fill="#2b2540" />
          <rect x="54" y="72" width="8.3" height="8.3" fill="#2b2540" />
          <rect x="62" y="72" width="8.3" height="8.3" fill="#2b2540" />
          <rect x="70" y="72" width="8.3" height="8.3" fill="#2b2540" />
          <rect x="78" y="72" width="8.3" height="8.3" fill="#2b2540" />
          <rect x="86" y="72" width="8.3" height="8.3" fill="#2b2540" />
          <rect x="94" y="72" width="8.3" height="8.3" fill="#2b2540" />
          <rect x="102" y="72" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="110" y="72" width="8.3" height="8.3" fill="#5b42b5" />
          <rect x="118" y="72" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="22" y="80" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="30" y="80" width="8.3" height="8.3" fill="#5b42b5" />
          <rect x="38" y="80" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="46" y="80" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="54" y="80" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="62" y="80" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="70" y="80" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="78" y="80" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="86" y="80" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="94" y="80" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="102" y="80" width="8.3" height="8.3" fill="#5b42b5" />
          <rect x="110" y="80" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="30" y="88" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="38" y="88" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="46" y="88" width="8.3" height="8.3" fill="#8b6cf0" />
          <rect x="54" y="88" width="8.3" height="8.3" fill="#8b6cf0" />
          <rect x="62" y="88" width="8.3" height="8.3" fill="#ffcc33" />
          <rect x="70" y="88" width="8.3" height="8.3" fill="#ffcc33" />
          <rect x="78" y="88" width="8.3" height="8.3" fill="#8b6cf0" />
          <rect x="86" y="88" width="8.3" height="8.3" fill="#8b6cf0" />
          <rect x="94" y="88" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="102" y="88" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="38" y="96" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="46" y="96" width="8.3" height="8.3" fill="#8b6cf0" />
          <rect x="54" y="96" width="8.3" height="8.3" fill="#8b6cf0" />
          <rect x="62" y="96" width="8.3" height="8.3" fill="#ffcc33" />
          <rect x="70" y="96" width="8.3" height="8.3" fill="#ffcc33" />
          <rect x="78" y="96" width="8.3" height="8.3" fill="#8b6cf0" />
          <rect x="86" y="96" width="8.3" height="8.3" fill="#8b6cf0" />
          <rect x="94" y="96" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="38" y="104" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="46" y="104" width="8.3" height="8.3" fill="#5b42b5" />
          <rect x="54" y="104" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="78" y="104" width="8.3" height="8.3" fill="#1a1626" />
          <rect x="86" y="104" width="8.3" height="8.3" fill="#5b42b5" />
          <rect x="94" y="104" width="8.3" height="8.3" fill="#1a1626" />

          {/* Animated Eyes + Raised Brows */}
          <g className="bittu-eye">
            <g ref={pupilsRef} className="bittu-pupils">
              <rect className="bittu-brow" x="46" y="56" width="12.3" height="16.3" fill="#35d0c0" />
              <rect className="bittu-brow" x="82.0" y="56" width="12.3" height="16.3" fill="#35d0c0" />
              <rect className="bittu-brow" x="46" y="56" width="4.3" height="4.3" fill="#fffaf0" />
              <rect className="bittu-brow" x="82.0" y="56" width="4.3" height="4.3" fill="#fffaf0" />
            </g>
          </g>

          {/* Pixel Smile */}
          <rect x="62" y="72" width="16.3" height="4.3" fill="#35d0c0" />
        </svg>
      </button>

      {!compact && (
        <p
          aria-live="polite"
          className={`mt-2 w-fit rounded-full border border-[var(--bt-shell-line,#ffffff14)] bg-[var(--bt-shell-card,#121516)] px-3 py-1 text-[13px] font-medium text-[var(--bt-shell-mute,#8f9994)] ${
            speechBump ? 'bittu-say-bump' : ''
          }`}
        >
          {speech}
        </p>
      )}
    </div>
  );
}
