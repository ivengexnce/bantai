'use client';

import React from 'react';

interface AutoEmblemProps {
  size?: number;
  className?: string;
}

/**
 * Geometric Mumbai Kaali-Peeli emblem designed for brand marks across nav, auth, and status bars.
 */
export function AutoEmblem({ size = 24, className = '' }: AutoEmblemProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Charcoal canopy with crisp warm rim */}
      <path
        d="M8 17C8 10.6 12.2 7 18.8 7H25.2C27.5 7 29.2 8.7 29.4 11L30 17H8Z"
        fill="#181a24"
        stroke="rgba(244,241,234,0.45)"
        strokeWidth="1.4"
      />
      {/* Tinted windshield + side passenger cutout */}
      <path d="M12.5 16.6L14 10H19.5V16.6H12.5Z" fill="#0d0e15" />
      <path d="M21.4 10H26.4L27.5 16.6H21.4V10Z" fill="#2a3548" />
      <path d="M22.8 11.1L25.4 15.2" stroke="rgba(255,255,255,0.45)" strokeWidth="1.1" strokeLinecap="round" />

      {/* Marigold lower body tub */}
      <path
        d="M5.5 22.8C5.5 18.7 7.6 16.8 11.4 16.8H29.4C31.3 16.8 32.5 18.1 32.5 20.1V23.2C32.5 24.4 31.6 25.2 30.4 25.2H7.6C6.4 25.2 5.5 24.2 5.5 22.8Z"
        fill="#f0b232"
      />
      {/* Beltline trim */}
      <path d="M7 19.3H31" stroke="#b9770e" strokeWidth="1.1" strokeLinecap="round" />

      {/* Warm headlamp + flag */}
      <circle cx="31.5" cy="21" r="1.4" fill="#fff3c4" />
      <line x1="25.2" y1="16.8" x2="27.2" y2="12.5" stroke="#f4f1ea" strokeWidth="1.1" strokeLinecap="round" />
      <rect x="26.8" y="11.2" width="3.1" height="2" rx="0.5" fill="#10b981" />

      {/* Rear & front alloy wheels */}
      <circle cx="11.5" cy="26" r="3.4" fill="#0d0f16" stroke="#f0b232" strokeWidth="1.3" />
      <circle cx="11.5" cy="26" r="1.1" fill="#f4f1ea" />
      <circle cx="26.5" cy="26" r="3.4" fill="#0d0f16" stroke="#f0b232" strokeWidth="1.3" />
      <circle cx="26.5" cy="26" r="1.1" fill="#f4f1ea" />
    </svg>
  );
}
