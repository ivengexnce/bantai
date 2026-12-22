'use client';

import React from 'react';

interface AutoEmblemProps {
  size?: number;
  className?: string;
  alt?: string;
  variant?: 'mark' | 'full';
}

/**
 * Official BANTAI monochrome monogram / lockup logo badge rendered across nav, auth, chat, and legal pages.
 */
export function AutoEmblem({ size = 24, className = '', alt, variant = 'mark' }: AutoEmblemProps) {
  const src = variant === 'full' ? '/bantai-logo.png' : '/bantai-logo-mark.png';
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#ffffff] border border-[#14110f]/20 ${className}`.trim()}
      style={{ width: size, height: size }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt || 'BANTAI brand logo'}
        width={size}
        height={size}
        className="h-full w-full object-contain select-none"
        decoding="async"
      />
    </span>
  );
}
