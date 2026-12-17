"use client";

import React, { useEffect, useRef } from 'react';

export interface KgaLogoProps {
  size?: number;
  mode?: 'loop' | 'hover' | 'static';
  direction?: 'diag' | 'cross';
  pauseAtLogo?: boolean;
  speed?: number;
  className?: string;
}

interface DotSlot {
  x: number;
  y: number;
  a: number;
  b: number;
  edge?: boolean;
}

const TRACKS: DotSlot[][] = [
  [
    { x: 0.525, y: 0.760, a: 0.133, b: 0.079 },
    { x: 0.760, y: 0.525, a: 0.133, b: 0.079 },
  ],
  [
    { x: 0.000, y: 0.884, a: 0.148, b: 0.095 },
    { x: 0.312, y: 0.625, a: 0.188, b: 0.137 },
    { x: 0.625, y: 0.312, a: 0.188, b: 0.137 },
    { x: 0.884, y: 0.000, a: 0.148, b: 0.095 },
  ],
  [
    { x: -0.525, y:  0.760, a: 0.133, b: 0.079 },
    { x: -0.312, y:  0.625, a: 0.188, b: 0.137 },
    { x:  0.000, y:  0.362, a: 0.219, b: 0.214 },
    { x:  0.362, y:  0.000, a: 0.219, b: 0.214 },
    { x:  0.625, y: -0.312, a: 0.188, b: 0.137 },
    { x:  0.760, y: -0.525, a: 0.133, b: 0.079 },
  ],
  [
    { x: -0.760, y:  0.525, a: 0.133, b: 0.079 },
    { x: -0.625, y:  0.312, a: 0.188, b: 0.137 },
    { x: -0.362, y:  0.000, a: 0.219, b: 0.214 },
    { x:  0.000, y: -0.362, a: 0.219, b: 0.214 },
    { x:  0.312, y: -0.625, a: 0.188, b: 0.137 },
    { x:  0.525, y: -0.760, a: 0.133, b: 0.079 },
  ],
  [
    { x: -0.884, y:  0.000, a: 0.148, b: 0.095 },
    { x: -0.625, y: -0.312, a: 0.188, b: 0.137 },
    { x: -0.312, y: -0.625, a: 0.188, b: 0.137 },
    { x:  0.000, y: -0.884, a: 0.148, b: 0.095 },
  ],
  [
    { x: -0.760, y: -0.525, a: 0.133, b: 0.079 },
    { x: -0.525, y: -0.760, a: 0.133, b: 0.079 },
  ],
];

const EXT_TRACKS: DotSlot[][] = TRACKS.map((row) => {
  const first = row[0];
  const last = row[row.length - 1];
  const dx = last.x - first.x;
  const dy = last.y - first.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;

  const rimPoint = (pt: DotSlot, dir: number): DotSlot => {
    const R = 0.99;
    const vx = ux * dir;
    const vy = uy * dir;
    const b = 2 * (pt.x * vx + pt.y * vy);
    const c = pt.x * pt.x + pt.y * pt.y - R * R;
    const disc = Math.max(0, b * b - 4 * c);
    const t = Math.min(0.26, Math.max(0.06, (-b + Math.sqrt(disc)) / 2));
    return { x: pt.x + vx * t, y: pt.y + vy * t, a: pt.a * 0.45, b: 0, edge: true };
  };

  return [rimPoint(first, -1), ...row, rimPoint(last, 1)];
});

const TOTAL_SLOTS = EXT_TRACKS.reduce((sum, ext) => sum + (ext.length - 1), 0);
const RAD2DEG = 180 / Math.PI;

const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export const KgaLogo: React.FC<KgaLogoProps> = ({
  size = 32,
  mode = 'loop',
  direction = 'diag',
  pauseAtLogo = true,
  speed = 1,
  className = '',
}) => {
  const ellipsesRef = useRef<(SVGEllipseElement | null)[]>([]);
  const hoverStateRef = useRef({ running: false, progress: 0, cycle: 0 });
  const startHoverRef = useRef<() => void>(() => {});

  useEffect(() => {
    let rafId = 0;
    let phase = 0;
    let lastTime = performance.now();

    const renderState = (p: number, rotate90: boolean) => {
      let idx = 0;
      for (const ext of EXT_TRACKS) {
        for (let i = 0; i < ext.length - 1; i++) {
          const el = ellipsesRef.current[idx++];
          if (!el) continue;

          const from = ext[i];
          const to = ext[i + 1];

          let x = lerp(from.x, to.x, p);
          let y = lerp(from.y, to.y, p);
          const a = lerp(from.a, to.a, p);
          const b = lerp(from.b, to.b, p);

          if (rotate90) {
            const nx = y;
            const ny = -x;
            x = nx;
            y = ny;
          }

          let alpha = 1;
          if (from.edge) alpha = Math.min(1, p * 2.5);
          if (to.edge) alpha = Math.min(1, (1 - p) * 2.5);

          if (b <= 0.004 || alpha <= 0.01) {
            el.setAttribute('opacity', '0');
            continue;
          }

          const cy = -y;
          const deg = Math.atan2(cy, x) * RAD2DEG;
          el.setAttribute('cx', x.toFixed(4));
          el.setAttribute('cy', cy.toFixed(4));
          el.setAttribute('rx', b.toFixed(4));
          el.setAttribute('ry', a.toFixed(4));
          el.setAttribute('opacity', alpha.toFixed(3));
          el.setAttribute('transform', `rotate(${deg.toFixed(2)} ${x.toFixed(4)} ${cy.toFixed(4)})`);
        }
      }
    };

    const tick = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      const isCross = direction === 'cross';

      if (mode === 'loop') {
        const cycleDur = pauseAtLogo ? 1.85 : 1.15;
        phase += (dt * speed) / cycleDur;
        const cycleIdx = Math.floor(phase);
        const frac = phase - cycleIdx;
        const hold = 0.32;
        const p = pauseAtLogo
          ? frac < hold
            ? 0
            : easeInOutCubic((frac - hold) / (1 - hold))
          : frac;
        renderState(p, isCross && cycleIdx % 2 === 1);
        rafId = requestAnimationFrame(tick);
      } else if (mode === 'hover' && hoverStateRef.current.running) {
        hoverStateRef.current.progress += (dt * speed) / 0.95;
        if (hoverStateRef.current.progress >= 1) {
          hoverStateRef.current.running = false;
          hoverStateRef.current.cycle += 1;
          renderState(0, false);
          rafId = 0;
          return;
        }
        const p = easeInOutCubic(hoverStateRef.current.progress);
        renderState(p, isCross && hoverStateRef.current.cycle % 2 === 1);
        rafId = requestAnimationFrame(tick);
      }
    };

    renderState(0, false);

    startHoverRef.current = () => {
      if (mode === 'hover' && !hoverStateRef.current.running) {
        hoverStateRef.current.running = true;
        hoverStateRef.current.progress = 0;
        lastTime = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    if (mode === 'loop') {
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [mode, direction, pauseAtLogo, speed]);

  return (
    <svg
      viewBox="-1.06 -1.06 2.12 2.12"
      width={size}
      height={size}
      fill="currentColor"
      aria-label="KGA-GROUP"
      className={className}
      onMouseEnter={() => startHoverRef.current()}
      style={{ display: 'inline-block', flexShrink: 0 }}
    >
      {Array.from({ length: TOTAL_SLOTS }).map((_, i) => (
        <ellipse
          key={i}
          ref={(el) => {
            ellipsesRef.current[i] = el;
          }}
        />
      ))}
    </svg>
  );
};

export default KgaLogo;

