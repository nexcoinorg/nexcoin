'use client';

import React, { useMemo } from 'react';

interface QrCodeSvgProps {
  value: string;
  sizeClass?: string;
  label?: string;
}

/**
 * Crisp deterministic matrix QR-style visual encoder for UPI URIs & Login Tokens.
 */
export function QrCodeSvg({
  value,
  sizeClass = 'h-44 w-44',
  label = 'QR Code',
}: QrCodeSvgProps) {
  const { modules, gridSize } = useMemo(() => {
    const dim = 25;
    const grid: boolean[] = [];

    const isFinder = (r: number, c: number) =>
      (r < 7 && c < 7) ||
      (r < 7 && c >= dim - 7) ||
      (r >= dim - 7 && c < 7);

    let hash = 2166136261;
    for (let i = 0; i < value.length; i++) {
      hash ^= value.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }

    for (let r = 0; r < dim; r++) {
      for (let c = 0; c < dim; c++) {
        if (isFinder(r, c)) {
          const lr = r >= dim - 7 ? r - (dim - 7) : r;
          const lc = c >= dim - 7 ? c - (dim - 7) : c;
          const outer = lr === 0 || lr === 6 || lc === 0 || lc === 6;
          const inner = lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4;
          grid.push(outer || inner);
        } else if (
          (r === 7 && c < 8) ||
          (c === 7 && r < 8) ||
          (r === 7 && c >= dim - 8) ||
          (c === dim - 8 && r < 8) ||
          (r === dim - 8 && c < 8) ||
          (c === 7 && r >= dim - 8)
        ) {
          grid.push(false);
        } else if (r === 6 || c === 6) {
          grid.push((r + c) % 2 === 0);
        } else {
          const ch = value.charCodeAt((r * dim + c) % Math.max(1, value.length));
          const mix = (hash ^ (ch * 31 + r * 17 + c * 13)) >>> 0;
          grid.push(mix % 11 < 6);
        }
      }
    }

    return { modules: grid, gridSize: dim };
  }, [value]);

  return (
    <svg
      viewBox={`0 0 ${gridSize} ${gridSize}`}
      className={`${sizeClass} rounded-2xl border border-[var(--ct-border)] bg-white p-3 shadow-inner`}
      aria-label={label}
    >
      {modules.map((filled, idx) => {
        if (!filled) return null;
        const x = idx % gridSize;
        const y = Math.floor(idx / gridSize);
        return (
          <rect
            key={idx}
            x={x}
            y={y}
            width={1}
            height={1}
            rx={0.12}
            fill="#181A20"
          />
        );
      })}
    </svg>
  );
}
