'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Printer } from 'lucide-react';
import { Card, Badge, ErrorAlert } from '@/components/ui/SharedComponents';
import { Skeleton } from '@/components/ui/Skeleton';
import { gymAPI, getErrorMessage, type GymMemberCard } from '@/lib/api';
import { formatPKR, formatDate, formatPhone, feeStatusLabel, feeStatusVariant } from '@/lib/format';

function Row({ label, value }: { label: string; value: React.ReactNode }) {
    return (
        <div className="flex justify-between gap-4 py-2 border-b border-zinc-700/60 last:border-0 text-sm">
            <span className="text-zinc-400">{label}</span>
            <span className="text-white text-right break-words">{value || '—'}</span>
        </div>
    );
}

export default function MemberCardPage() {
    const [card, setCard] = useState<GymMemberCard | null>(null);
    const [qr, setQr] = useState('');
    const [error, setError] = useState('');

    const load = () => {
        setError('');
        gymAPI.myCard().then(async c => {
            setCard(c);
            setQr(await QRCode.toDataURL(`${c.memberCode}|${c.fullName}`, { margin: 1, width: 160 }));
        }).catch(e => setError(getErrorMessage(e)));
    };
    useEffect(load, []);

    if (error) return <ErrorAlert message={error} onRetry={load} />;
    if (!card) return <Skeleton className="h-96 max-w-xl" />;

    return (
        <div className="space-y-6 max-w-3xl">
            <div className="flex items-center justify-between print:hidden">
                <h2 className="text-2xl sm:text-3xl font-bold text-white">My membership card</h2>
                <button onClick={() => window.print()}
                    className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 px-3 py-2 text-sm text-zinc-300 hover:bg-zinc-800">
                    <Printer size={16} /> Print
                </button>
            </div>

            <div className="rounded-2xl border border-zinc-600 bg-zinc-900 p-6 shadow-lg">
                <div className="flex items-start justify-between gap-4">
                    <div>
                        <div className="text-xs uppercase tracking-widest text-red-400">{card.gymName}</div>
                        <div className="mt-3 text-2xl font-bold text-white">{card.fullName}</div>
                        {card.fatherName && <div className="text-sm text-zinc-400">s/o {card.fatherName}</div>}
                        <div className="mt-4 text-3xl font-mono font-bold tracking-wider text-white tabular-nums">{card.memberCode}</div>
                    </div>
                    {qr && <img src={qr} alt="Member QR code" width={112} height={112} className="rounded bg-white p-1" />}
                </div>
                <div className="mt-5 grid grid-cols-2 gap-4 text-sm">
                    <div><div className="text-zinc-500 text-xs">Joined</div><div className="text-white tabular-nums">{formatDate(card.joinDate)}</div></div>
                    <div><div className="text-zinc-500 text-xs">Next fee due</div><div className="text-white tabular-nums">{formatDate(card.nextDueDate)}</div></div>
                </div>
            </div>

            <Card>
                <div className="flex items-center justify-between mb-2">
                    <h3 className="font-semibold text-white">Fee status</h3>
                    <Badge variant={feeStatusVariant(card.feeStatus)}>{feeStatusLabel(card.feeStatus, card.daysToDue)}</Badge>
                </div>
                <Row label="Monthly fee" value={formatPKR(card.monthlyFee)} />
                <Row label="Next due date" value={formatDate(card.nextDueDate)} />
                <Row label="Trainer" value={card.trainerName ?? 'Not assigned'} />
            </Card>

            <Card>
                <h3 className="font-semibold text-white mb-2">My details</h3>
                <Row label="Mobile" value={formatPhone(card.phone)} />
                <Row label="CNIC" value={card.cnic} />
                <Row label="Address" value={card.address} />
            </Card>

            <Card padding="sm" className="overflow-x-auto print:hidden">
                <h3 className="font-semibold text-white px-3 pt-3 pb-2">Payment history</h3>
                {card.payments.length === 0 ? (
                    <p className="text-sm text-zinc-500 px-3 pb-4">No payments yet.</p>
                ) : (
                    <table className="w-full text-sm min-w-[480px]">
                        <thead className="text-left text-zinc-400 border-b border-zinc-700">
                            <tr>{['Receipt', 'Paid on', 'Amount'].map(h => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-700/60">
                            {card.payments.map(p => (
                                <tr key={p.id}>
                                    <td className="px-3 py-2.5 tabular-nums text-zinc-300">{p.receiptNo}</td>
                                    <td className="px-3 py-2.5 tabular-nums text-zinc-300">{formatDate(p.paidOn)}</td>
                                    <td className="px-3 py-2.5 tabular-nums text-white">{formatPKR(p.amount)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </Card>
        </div>
    );
}
