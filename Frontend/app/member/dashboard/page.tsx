'use client';

import { useEffect, useState } from 'react';
import { IdCard } from '@/components/id-card/IdCard';
import { Tilt3D } from '@/components/ui/Tilt3D';
import { PhotoPicker } from '@/components/id-card/PhotoPicker';
import { useToast } from '@/components/ui/Toast';
import { Card, Badge, ErrorAlert, LoadingButton } from '@/components/ui/SharedComponents';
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
    const [pending, setPending] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const toast = useToast();
    const [error, setError] = useState('');

    const load = () => {
        setError('');
        gymAPI.myCard().then(setCard).catch(e => setError(getErrorMessage(e)));
    };
    useEffect(load, []);

    const savePhoto = async () => {
        if (!pending) return;
        setSaving(true);
        try {
            await gymAPI.addMyPhoto(pending);
            toast.success('Photo saved');
            setPending(null);
            load();
        } catch (err) {
            toast.error('Could not save photo', getErrorMessage(err));
        } finally {
            setSaving(false);
        }
    };

    if (error) return <ErrorAlert message={error} onRetry={load} />;
    if (!card) return <Skeleton className="h-96 max-w-xl" />;

    return (
        <div className="space-y-6 max-w-3xl">
            <h2 className="text-2xl sm:text-3xl font-bold text-white">My membership card</h2>

            <Tilt3D>
                <IdCard variant="member" name={card.fullName} code={card.memberCode} photo={pending ?? card.photo} gymName={card.gymName} />
            </Tilt3D>

            {!card.photo && (
                <Card className="space-y-3">
                    <h3 className="font-semibold text-white">Add your photo</h3>
                    <p className="text-sm text-zinc-400">You can do this only once. After that, only the gym admin can change it.</p>
                    <div className="flex flex-wrap items-start gap-3">
                        <PhotoPicker label={pending ? 'Choose another' : 'Choose photo'} onPick={setPending} disabled={saving} />
                        {pending && <LoadingButton loading={saving} onClick={savePhoto}>Save photo permanently</LoadingButton>}
                    </div>
                </Card>
            )}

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
