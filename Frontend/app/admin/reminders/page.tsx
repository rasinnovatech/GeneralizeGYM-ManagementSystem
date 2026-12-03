'use client';

import { useCallback, useEffect, useState } from 'react';
import { Bell, MessageCircle } from 'lucide-react';
import { PageHeader, Card, Badge, EmptyState, ErrorAlert } from '@/components/ui/SharedComponents';
import { SkeletonTable } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { gymAPI, getErrorMessage, type GymReminder } from '@/lib/api';
import { formatPKR, formatDate, formatPhone, feeStatusLabel, feeStatusVariant } from '@/lib/format';

export default function AdminRemindersPage() {
    const toast = useToast();
    const [items, setItems] = useState<GymReminder[] | null>(null);
    const [days, setDays] = useState(2);
    const [error, setError] = useState('');

    const load = useCallback(() => {
        setError('');
        gymAPI.reminders().then(r => { setItems(r.items); setDays(r.reminderDays); }).catch(e => setError(getErrorMessage(e)));
    }, []);
    useEffect(load, [load]);

    const send = async (r: GymReminder) => {
        if (!r.whatsappUrl) return;
        window.open(r.whatsappUrl, '_blank', 'noopener,noreferrer');
        try { await gymAPI.reminderSent(r.memberId); load(); }
        catch (e) { toast.error('Reminder not logged', getErrorMessage(e)); }
    };

    return (
        <div className="space-y-6">
            <PageHeader
                title="Fee reminders"
                subtitle={`Members whose fee is due within ${days} days, or already overdue. Tap Send to open WhatsApp with the message ready.`}
                badge={items ? `${items.length} pending` : undefined}
                badgeColor="amber"
            />
            {error ? <ErrorAlert message={error} onRetry={load} /> : !items ? <SkeletonTable rows={5} cols={5} /> : items.length === 0 ? (
                <EmptyState icon={Bell} title="No reminders due" description="Every member's fee is paid up for now." />
            ) : (
                <div className="grid gap-4">
                    {items.map(r => (
                        <Card key={r.memberId} className="flex flex-col md:flex-row md:items-center gap-4 justify-between">
                            <div className="min-w-0 space-y-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-white font-semibold">{r.fullName}</span>
                                    <span className="text-xs text-zinc-500">{r.memberCode}</span>
                                    <Badge variant={feeStatusVariant(r.feeStatus)}>{feeStatusLabel(r.feeStatus, r.daysToDue)}</Badge>
                                </div>
                                <div className="text-sm text-zinc-400 tabular-nums">
                                    {formatPKR(r.monthlyFee)} due {formatDate(r.nextDueDate)} · {r.phone ? formatPhone(r.phone) : 'no phone'}
                                </div>
                                {r.lastSentAt && (
                                    <div className="text-xs text-zinc-500">
                                        Reminder sent {r.timesSent}× · last {new Date(r.lastSentAt).toLocaleString('en-GB', { timeZone: 'Asia/Karachi' })}
                                    </div>
                                )}
                            </div>
                            <button
                                onClick={() => send(r)}
                                disabled={!r.whatsappUrl}
                                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-medium px-4 py-2.5"
                            >
                                <MessageCircle size={16} /> {r.timesSent ? 'Send again' : 'Send on WhatsApp'}
                            </button>
                        </Card>
                    ))}
                </div>
            )}
        </div>
    );
}
