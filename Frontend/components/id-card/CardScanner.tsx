'use client';

import { useEffect, useRef, useState } from 'react';

const REGION_ID = 'card-scanner';
const REPEAT_GUARD_MS = 5000;

/** Live camera QR reader. Mount it to start the camera, unmount to stop. */
export function CardScanner({ onScan }: { onScan: (code: string) => void }) {
    const onScanRef = useRef(onScan);
    const [error, setError] = useState('');
    useEffect(() => { onScanRef.current = onScan; }, [onScan]);

    useEffect(() => {
        let last = { code: '', at: 0 };
        const started = import('html5-qrcode').then(async ({ Html5Qrcode }) => {
            const scanner = new Html5Qrcode(REGION_ID);
            await scanner.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 220, height: 220 } }, code => {
                // The camera reports the same card many times a second.
                if (code === last.code && Date.now() - last.at < REPEAT_GUARD_MS) return;
                last = { code, at: Date.now() };
                onScanRef.current(code);
            }, undefined);
            return scanner;
        });
        started.catch(() => setError('Camera not available. Allow camera access, or type the Member ID.'));

        return () => {
            started.then(async scanner => { await scanner.stop(); scanner.clear(); }).catch(() => undefined);
        };
    }, []);

    return (
        <div>
            <div id={REGION_ID} className="max-w-sm overflow-hidden rounded-lg" />
            {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
        </div>
    );
}
