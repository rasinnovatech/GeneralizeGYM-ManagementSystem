'use client';

import { use, useEffect, useState } from 'react';
import { ArrowLeft, Printer } from 'lucide-react';
import { ErrorAlert } from '@/components/ui/SharedComponents';
import { Skeleton } from '@/components/ui/Skeleton';
import { gymAPI, getErrorMessage, type GymReceipt } from '@/lib/api';
import { formatPKR, formatDate, formatPhone } from '@/lib/format';

function Line({ label, value }: { label: string; value: React.ReactNode }) {
    return (
        <div className="flex justify-between gap-6 py-2 border-b border-dashed border-zinc-300 text-sm">
            <span className="text-zinc-500">{label}</span>
            <span className="text-zinc-900 text-right font-medium tabular-nums">{value || '—'}</span>
        </div>
    );
}

export default function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = use(params);
    const [r, setR] = useState<GymReceipt | null>(null);
    const [error, setError] = useState('');

    useEffect(() => { gymAPI.receipt(id).then(setR).catch(e => setError(getErrorMessage(e))); }, [id]);

    if (error) return <ErrorAlert message={error} />;
    if (!r) return <Skeleton className="h-96 max-w-md" />;

    return (
        <div className="max-w-md space-y-4">
            <div className="flex items-center justify-between print:hidden">
                <button type="button" onClick={() => history.back()}
                    className="inline-flex items-center gap-1 text-sm text-zinc-400 hover:text-white">
                    <ArrowLeft size={14} /> Back
                </button>
                <button onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800">
                    <Printer size={16} /> Print receipt
                </button>
            </div>

            <div id="receipt" className="rounded-lg bg-white p-6 text-zinc-900 shadow-lg">
                <div className="text-center">
                    <div className="text-xl font-bold">{r.gymName}</div>
                    <div className="text-xs uppercase tracking-widest text-zinc-500">Fee receipt</div>
                </div>
                <div className="mt-4">
                    <Line label="Receipt no." value={r.receiptNo} />
                    <Line label="Date" value={formatDate(r.paidOn)} />
                    <Line label="Member" value={`${r.memberName} (${r.memberCode})`} />
                    <Line label="Father name" value={r.fatherName} />
                    <Line label="Mobile" value={formatPhone(r.phone)} />
                    <Line label="Fee period" value={`${formatDate(r.periodFrom)} to ${formatDate(r.periodTo)}`} />
                    <Line label="Months" value={r.months} />
                    <Line label="Method" value={<span className="capitalize">{r.method}</span>} />
                    {r.note && <Line label="Note" value={r.note} />}
                </div>
                <div className="mt-4 flex justify-between items-center border-t-2 border-zinc-900 pt-3">
                    <span className="font-semibold">Amount received</span>
                    <span className="text-2xl font-bold tabular-nums">{formatPKR(r.amount)}</span>
                </div>
                <div className="mt-6 flex justify-between text-xs text-zinc-500">
                    <span>Received by: {r.receivedBy ?? '—'}</span>
                    <span>Thank you</span>
                </div>
            </div>

            <style>{`@media print { body * { visibility: hidden; } #receipt, #receipt * { visibility: visible; } #receipt { position: absolute; left: 0; top: 0; width: 100%; box-shadow: none; } }`}</style>
        </div>
    );
}
