'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Montserrat } from 'next/font/google';
import QRCode from 'qrcode';
import { Printer } from 'lucide-react';

const montserrat = Montserrat({ subsets: ['latin'], weight: ['700', '800', '900'] });

const THEMES = {
    member: {
        title: 'MEMBER',
        background: ['#121519', '#171b20', '#1d2228'],
        accent: '#e11d2a',
        titleColor: '#d71a27',
        blade: ['#c91622', '#e31e2b', '#9e0e18'],
        ribbon: ['#8a1119', '#4d080d'],
        bevel: '#ff5c67',
        panel: ['#383e45', '#191d22'],
        hatch: '#2c3138',
    },
    trainer: {
        title: 'TRAINER',
        background: ['#0a1224', '#0f1b33', '#172542'],
        accent: '#e0a526',
        titleColor: '#f0b93f',
        blade: ['#d99a1b', '#f2bb3d', '#a86f08'],
        ribbon: ['#7a5410', '#412c06'],
        bevel: '#ffe09a',
        panel: ['#2b3a5c', '#111c35'],
        hatch: '#223155',
    },
} as const;

/** Keeps long names readable where they cross the coloured shapes. */
const OUTLINE = { paintOrder: 'stroke', stroke: '#0b0d10', strokeWidth: 3.5, strokeLinejoin: 'round' } as const;

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

const initials = (name: string) =>
    name.split(/\s+/).filter(Boolean).slice(0, 2).map(word => word[0]).join('').toUpperCase();

/**
 * A copy needs its own gradient ids: url(#id) would otherwise point at the hidden
 * original and the colours would print blank.
 */
function copyForPrint(card: SVGSVGElement): Node {
    const copy = card.cloneNode(true) as SVGSVGElement;
    copy.querySelectorAll('[id]').forEach(node => { node.id = `print-${node.id}`; });
    copy.querySelectorAll('[fill^="url(#"], [clip-path^="url(#"]').forEach(node => {
        for (const name of ['fill', 'clip-path']) {
            const value = node.getAttribute(name);
            if (value?.startsWith('url(#')) node.setAttribute(name, value.replace('url(#', 'url(#print-'));
        }
    });
    return copy;
}

/** Prints a copy of the card on its own, so sidebars and modals never affect the layout. */
function printCard(card: SVGSVGElement) {
    const root = document.createElement('div');
    root.className = 'id-card-print';
    root.appendChild(copyForPrint(card));
    document.body.appendChild(root);
    document.body.classList.add('printing-card');
    window.addEventListener('afterprint', () => {
        root.remove();
        document.body.classList.remove('printing-card');
    }, { once: true });
    window.print();
}

type Props = { variant: keyof typeof THEMES; name: string; code: string; photo: string | null; gymName?: string };

/** Longer gym names get a smaller font so the title never runs into the blade graphic. */
function titleSize(text: string): number {
    return Math.max(22, Math.min(46, 380 / (Math.max(text.length, 1) * 0.82)));
}

export function IdCard({ variant, name, code, photo, gymName }: Props) {
    const theme = THEMES[variant];
    const cardTitle = clip((gymName?.trim() || 'GYM').toUpperCase(), 18);
    const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
    const ref = useRef<SVGSVGElement>(null);
    const [qr, setQr] = useState('');

    useEffect(() => {
        let current = true;
        QRCode.toDataURL(code, { errorCorrectionLevel: 'H', margin: 1, width: 320 })
            .then(url => { if (current) setQr(url); })
            .catch(() => { if (current) setQr(''); });
        return () => { current = false; };
    }, [code]);

    const fill = (key: string) => `url(#${key}${uid})`;
    const gradient = (key: string, colors: readonly string[]) => (
        <linearGradient id={`${key}${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            {colors.map((color, i) => <stop key={color} offset={`${(i / (colors.length - 1)) * 100}%`} stopColor={color} />)}
        </linearGradient>
    );

    return (
        <div className="w-full max-w-[540px] space-y-3">
            <svg ref={ref} viewBox="0 0 540 360" role="img" aria-label={`${theme.title} card of ${name}, ID ${code}`}
                className={`${montserrat.className} block w-full h-auto select-none`}>
                <defs>
                    <clipPath id={`frame${uid}`}><rect width="540" height="360" rx="18" /></clipPath>
                    {gradient('bg', theme.background)}
                    {gradient('blade', theme.blade)}
                    {gradient('ribbon', theme.ribbon)}
                    {gradient('panel', theme.panel)}
                    {gradient('silver', ['#d7dde3', '#8c959f'])}
                    <radialGradient id={`glow${uid}`} cx="20%" cy="20%" r="55%">
                        <stop offset="0%" stopColor={theme.accent} stopOpacity="0.16" />
                        <stop offset="100%" stopColor={theme.accent} stopOpacity="0" />
                    </radialGradient>
                    <pattern id={`hatch${uid}`} width="12" height="12" patternTransform="rotate(35)" patternUnits="userSpaceOnUse">
                        <line x1="0" y1="0" x2="0" y2="12" stroke={theme.hatch} strokeWidth="4" />
                    </pattern>
                </defs>

                <g clipPath={fill('frame')}>
                    <rect width="540" height="360" fill={fill('bg')} />
                    <polygon points="468,0 540,0 540,360 326,360" fill={fill('panel')} opacity="0.85" />
                    <polygon points="540,145 540,360 390,360" fill={fill('hatch')} />
                    <line x1="418" y1="0" x2="232" y2="278" stroke={theme.accent} strokeWidth="2" />
                    <polygon points="428,68 540,68 540,122 454,230 370,244 294,360 225,360 398,96" fill={fill('blade')} />
                    <polyline points="428,68 398,96 225,360" fill="none" stroke={theme.bevel} strokeWidth="2" strokeOpacity="0.65" />
                    <polygon points="540,118 540,148 394,360 356,360" fill={fill('ribbon')} />
                    <rect width="540" height="360" fill={fill('glow')} />

                    <text x="32" y="66" fill="#ffffff" fontSize={titleSize(cardTitle)} fontWeight="900">{cardTitle}</text>
                    <text x="32" y="102" fill={theme.titleColor} fontSize="36" fontWeight="900">{theme.title}</text>

                    <rect x="32" y="140" width="118" height="118" fill={fill('silver')} />
                    <rect x="35" y="143" width="112" height="112" fill="#14181d" />
                    {photo ? (
                        <image href={photo} x="35" y="143" width="112" height="112" preserveAspectRatio="xMidYMin slice" />
                    ) : (
                        <text x="91" y="213" textAnchor="middle" fill="#cfd5dc" fontSize="40" fontWeight="800">{initials(name)}</text>
                    )}

                    <text {...OUTLINE} x="32" y="308" fontSize="13.5" letterSpacing="0.5" fill="#cfd5dc" fontWeight="700">
                        {theme.title} NAME:<tspan dx="6" fill="#ffffff" fontWeight="800">{clip(name.toUpperCase(), 22)}</tspan>
                    </text>
                    <text {...OUTLINE} x="32" y="331" fontSize="13.5" letterSpacing="0.5" fill="#cfd5dc" fontWeight="700">
                        {theme.title} ID:<tspan dx="6" fill="#ffffff" fontWeight="800">{code}</tspan>
                    </text>

                    <rect x="418" y="240" width="96" height="96" rx="4" fill="#ffffff" />
                    {qr && <image href={qr} x="422" y="244" width="88" height="88" />}
                </g>
            </svg>

            <button type="button" disabled={!qr} onClick={() => ref.current && printCard(ref.current)}
                className="inline-flex items-center gap-2 rounded-md border border-zinc-700 px-3 py-2 text-sm text-zinc-300 hover:bg-zinc-800 disabled:opacity-50">
                <Printer size={16} /> Print card
            </button>
        </div>
    );
}
