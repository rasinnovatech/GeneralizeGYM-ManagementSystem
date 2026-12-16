'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, XCircle, AlertTriangle, ScanLine, Camera } from 'lucide-react';
import { CardScanner } from '@/components/id-card/CardScanner';
import { PageHeader, Card, LoadingButton, Badge } from '@/components/ui/SharedComponents';
import { gymAPI, getErrorMessage, type GymCheckInResult, type GymVisit } from '@/lib/api';
import { formatDate, formatPhone, feeStatusLabel, feeStatusVariant } from '@/lib/format';

export default function AdminCheckInPage() {
    const inputRef = useRef<HTMLInputElement>(null);
    const [code, setCode] = useState('');
    const [busy, setBusy] = useState(false);
    const [result, setResult] = useState<GymCheckInResult | null>(null);
    const [error, setError] = useState('');
    const [visits, setVisits] = useState<GymVisit[]>([]);

    const loadVisits = useCallback(() => { gymAPI.visitsToday().then(setVisits).catch(() => undefined); }, []);
    useEffect(() => { loadVisits(); inputRef.current?.focus(); }, [loadVisits]);

    const [scanning, setScanning] = useState(false);

    const checkIn = async (value: string) => {
        setBusy(true); setError(''); setResult(null);
        try {
            setResult(await gymAPI.checkIn(value));
            setCode('');
            loadVisits();
        } catch (err) {
            setError(getErrorMessage(err));
        } finally {
            setBusy(false);
            inputRef.current?.focus();
        }
    };

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        if (code.trim()) void checkIn(code.trim());
    };

    const tone = !result ? '' : !result.allowed ? 'red' : result.reason ? 'amber' : 'green';

    return (
        <div className="space-y-6 max-w-3xl">
            <PageHeader title="Check-in" subtitle="Type or scan the Member ID (or mobile number)" badge={`${visits.length} today`} badgeColor="green" />

            <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row">
                <input
                    ref={inputRef}
                    value={code}
                    onChange={e => setCode(e.target.value)}
                    placeholder="Member ID or mobile number"
                    autoComplete="off"
                    className="min-w-0 flex-1 rounded-xl border border-zinc-700 bg-zinc-800/80 px-4 py-4 text-lg sm:text-xl font-mono text-white placeholder-zinc-600 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                    aria-label="Member ID"
                />
                <LoadingButton type="submit" icon={ScanLine} loading={busy} size="lg" className="w-full sm:w-auto">Check in</LoadingButton>
            </form>

            <LoadingButton variant="secondary" icon={Camera} onClick={() => setScanning(s => !s)}>
                {scanning ? 'Stop camera' : 'Scan card with camera'}
            </LoadingButton>
            {scanning && <CardScanner onScan={checkIn} />}

            {error && (
                <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-red-300 flex items-center gap-2">
                    <XCircle size={20} /> {error}
                </div>
            )}

            {result && (
                <Card className={tone === 'green' ? 'border-emerald-500/40' : tone === 'amber' ? 'border-amber-500/40' : 'border-red-500/40'}>
                    <div className="flex items-start gap-4">
                        {tone === 'green' && <CheckCircle2 className="text-emerald-400 shrink-0" size={36} />}
                        {tone === 'amber' && <AlertTriangle className="text-amber-400 shrink-0" size={36} />}
                        {tone === 'red' && <XCircle className="text-red-400 shrink-0" size={36} />}
                        {result.member.photo && (
                            <img src={result.member.photo} alt={`Photo of ${result.member.fullName}`} className="h-20 w-20 shrink-0 rounded-md object-cover" />
                        )}
                        <div className="min-w-0 flex-1">
                            <div className="text-xl font-bold text-white">
                                {result.allowed ? (result.alreadyCheckedIn ? 'Already checked in today' : 'Welcome — checked in') : 'Entry not allowed'}
                            </div>
                            <Link href={`/admin/members/${result.member.id}`} className="text-white hover:underline">
                                {result.member.fullName}
                            </Link>
                            <span className="text-zinc-500"> · {result.member.memberCode} · {formatPhone(result.member.phone)}</span>
                            {result.reason && <p className={`mt-2 text-sm ${tone === 'red' ? 'text-red-300' : 'text-amber-300'}`}>{result.reason}</p>}
                            <div className="mt-3 flex items-center gap-3 text-sm text-zinc-400 flex-wrap">
                                <Badge variant={feeStatusVariant(result.member.feeStatus)}>{feeStatusLabel(result.member.feeStatus, result.member.daysToDue)}</Badge>
                                <span className="tabular-nums">Next due {formatDate(result.member.nextDueDate)}</span>
                                <span>Trainer: {result.member.trainerName ?? '—'}</span>
                            </div>
                        </div>
                    </div>
                </Card>
            )}

            <Card padding="sm">
                <h3 className="font-semibold text-white px-3 pt-3 pb-2">Today&apos;s visitors</h3>
                {visits.length === 0 ? (
                    <p className="px-3 pb-5 text-sm text-zinc-500">No check-ins yet today.</p>
                ) : (
                    <ul className="divide-y divide-zinc-700/60">
                        {visits.map(v => (
                            <li key={v.memberId} className="flex items-center justify-between px-3 py-2.5 text-sm">
                                <Link href={`/admin/members/${v.memberId}`} className="text-white hover:underline">{v.fullName}</Link>
                                <span className="tabular-nums text-zinc-400">{v.memberCode} · {v.time}</span>
                            </li>
                        ))}
                    </ul>
                )}
            </Card>
        </div>
    );
}
