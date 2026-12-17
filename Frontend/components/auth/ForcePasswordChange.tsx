'use client';

import { useEffect, useRef, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { Input, LoadingButton } from '@/components/ui/SharedComponents';
import { useAuth } from '@/context/AuthContext';
import { authAPI, getErrorMessage } from '@/lib/api';

/** Mirrors the server rule: 8+ characters with an upper-case letter, a lower-case letter and a digit. */
function passwordProblem(value: string): string {
    if (value.length < 8) return 'Use at least 8 characters.';
    if (!/[A-Z]/.test(value)) return 'Add an upper-case letter.';
    if (!/[a-z]/.test(value)) return 'Add a lower-case letter.';
    if (!/\d/.test(value)) return 'Add a number.';
    return '';
}

/**
 * Shown over the admin area right after the first sign-in with the temporary password.
 * It cannot be dismissed: the admin sets their own password before using anything else.
 */
export default function ForcePasswordChange() {
    const { user, refreshUser } = useAuth();
    const [current, setCurrent] = useState('');
    const [next, setNext] = useState('');
    const [confirm, setConfirm] = useState('');
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);
    const firstField = useRef<HTMLDivElement>(null);

    const open = user?.role === 'admin' && user.mustChangePassword === true;

    useEffect(() => {
        if (!open) return;
        firstField.current?.querySelector('input')?.focus();
        const previous = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => { document.body.style.overflow = previous; };
    }, [open]);

    if (!open) return null;

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        const problem = passwordProblem(next);
        if (problem) return setError(problem);
        if (next !== confirm) return setError('The two new passwords do not match.');
        if (next === current) return setError('Choose a password different from the temporary one.');

        setSaving(true);
        try {
            await authAPI.changePassword(current, next);
            await refreshUser();
        } catch (err) {
            setError(getErrorMessage(err));
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70" role="presentation">
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="force-pw-title"
                className="w-full max-w-md glass rounded-2xl border border-zinc-700/70 p-6 space-y-5"
            >
                <div className="flex items-start gap-3">
                    <div className="h-10 w-10 shrink-0 rounded-xl bg-blue-500/15 text-blue-300 flex items-center justify-center">
                        <ShieldCheck size={20} />
                    </div>
                    <div>
                        <h2 id="force-pw-title" className="text-lg font-semibold text-white">Set your own password</h2>
                        <p className="text-sm text-zinc-400 mt-1">
                            You signed in with a temporary password. Choose a new one now, before you continue.
                        </p>
                    </div>
                </div>

                <form onSubmit={submit} className="space-y-4">
                    {error && (
                        <div role="alert" className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">{error}</div>
                    )}
                    <div ref={firstField}>
                        <Input label="Temporary password" type="password" autoComplete="current-password" required
                            value={current} onChange={(e) => setCurrent(e.target.value)} />
                    </div>
                    <Input label="New password" type="password" autoComplete="new-password" required
                        value={next} onChange={(e) => setNext(e.target.value)} />
                    <Input label="Repeat new password" type="password" autoComplete="new-password" required
                        value={confirm} onChange={(e) => setConfirm(e.target.value)} />
                    <p className="text-xs text-zinc-500">At least 8 characters, with an upper-case letter, a lower-case letter and a number.</p>
                    <p className="text-xs text-amber-400">
                        Do not sign out before saving. Your access key stops working if you do, and the platform team has to issue a new one.
                    </p>
                    <LoadingButton type="submit" loading={saving} className="w-full">Save password</LoadingButton>
                </form>
            </div>
        </div>
    );
}
