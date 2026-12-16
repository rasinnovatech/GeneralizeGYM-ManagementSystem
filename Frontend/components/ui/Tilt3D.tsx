'use client';

import { useRef } from 'react';

/**
 * Gentle 3D tilt that follows the pointer, with a soft light sheen.
 * Off for people who prefer reduced motion, and flattened when printing.
 */
export function Tilt3D({ children, max = 7, className = '' }: { children: React.ReactNode; max?: number; className?: string }) {
    const ref = useRef<HTMLDivElement>(null);

    const move = (e: React.PointerEvent<HTMLDivElement>) => {
        const el = ref.current;
        if (!el || e.pointerType === 'touch') return;
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const r = el.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width - 0.5;
        const py = (e.clientY - r.top) / r.height - 0.5;
        el.style.setProperty('--ry', `${(px * max * 2).toFixed(2)}deg`);
        el.style.setProperty('--rx', `${(-py * max * 2).toFixed(2)}deg`);
        el.style.setProperty('--sx', `${((px + 0.5) * 100).toFixed(0)}%`);
        el.style.setProperty('--sy', `${((py + 0.5) * 100).toFixed(0)}%`);
    };

    const reset = () => {
        const el = ref.current;
        if (!el) return;
        el.style.setProperty('--rx', '0deg');
        el.style.setProperty('--ry', '0deg');
    };

    return (
        <div
            ref={ref}
            onPointerMove={move}
            onPointerLeave={reset}
            style={{ '--rx': '0deg', '--ry': '0deg', '--sx': '50%', '--sy': '50%' } as React.CSSProperties}
            className={`group/tilt relative transition-transform duration-200 ease-out [transform:perspective(1000px)_rotateX(var(--rx))_rotateY(var(--ry))] print:[transform:none] ${className}`}
        >
            {children}
            <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-[18px] opacity-0 transition-opacity duration-200 group-hover/tilt:opacity-100 print:hidden"
                style={{ background: 'radial-gradient(420px circle at var(--sx) var(--sy), rgba(255,255,255,0.14), transparent 55%)' }}
            />
        </div>
    );
}
