'use client';

import { useState } from 'react';
import { Camera } from 'lucide-react';

const SIZE = 360;

/** Centre-crops to a square and shrinks to a small JPEG before it ever leaves the browser. */
async function toCardPhoto(file: File): Promise<string> {
    const bitmap = await createImageBitmap(file);
    const side = Math.min(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = SIZE;
    canvas.height = SIZE;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas is not supported');
    context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
    bitmap.close();
    return canvas.toDataURL('image/jpeg', 0.82);
}

type Props = { label: string; onPick: (photo: string) => void; disabled?: boolean };

export function PhotoPicker({ label, onPick, disabled }: Props) {
    const [error, setError] = useState('');

    const choose = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;
        setError('');
        try {
            onPick(await toCardPhoto(file));
        } catch {
            setError('Could not read that image. Try a JPG or PNG photo.');
        }
    };

    return (
        <div>
            <label className={`inline-flex cursor-pointer items-center gap-2 rounded-md border border-zinc-700 px-3 py-2 text-sm text-zinc-300 hover:bg-zinc-800 ${disabled ? 'pointer-events-none opacity-50' : ''}`}>
                <Camera size={16} /> {label}
                <input type="file" accept="image/*" className="sr-only" disabled={disabled} onChange={choose} />
            </label>
            {error && <p role="alert" className="mt-1 text-sm text-red-400">{error}</p>}
        </div>
    );
}
