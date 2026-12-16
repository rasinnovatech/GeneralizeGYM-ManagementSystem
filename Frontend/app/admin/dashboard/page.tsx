'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Users, UserCheck, Wallet, AlertTriangle, Clock, TrendingUp, ScanLine, Receipt, PiggyBank } from 'lucide-react';
import { PageHeader, Card, ErrorAlert, Badge } from '@/components/ui/SharedComponents';
import { Skeleton } from '@/components/ui/Skeleton';
import { gymAPI, getErrorMessage, type GymDashboard } from '@/lib/api';
import { formatPKR, formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

type Tone = 'danger' | 'warning' | 'success' | 'neutral';

const TONE: Record<Tone, { edge: string; icon: string; value: string }> = {
    danger: { edge: 'border-l-red-500', icon: 'bg-red-500/15 text-red-400', value: 'text-red-300' },
    warning: { edge: 'border-l-amber-400', icon: 'bg-amber-500/15 text-amber-300', value: 'text-amber-200' },
    success: { edge: 'border-l-emerald-400', icon: 'bg-emerald-500/15 text-emerald-300', value: 'text-emerald-200' },
    neutral: { edge: 'border-l-transparent', icon: 'bg-blue-500/15 text-blue-300', value: 'text-white' },
};

/** Big tile for the things that need action. The colour carries the meaning (red overdue, amber due, green collected). */
function Priority({ label, value, hint, icon: Icon, href, tone }: {
    label: string; value: string | number; hint?: string; icon: typeof Users; href: string; tone: Tone;
}) {
    const t = TONE[tone];
    return (
        <Link href={href} className="block">
            <Card padding="md" className={cn('h-full border-l-4', t.edge)}>
                <div className="flex items-center justify-between gap-3">
                    <span className="text-sm font-medium text-zinc-300">{label}</span>
                    <span className={cn('grid h-9 w-9 place-items-center rounded-xl', t.icon)}><Icon size={18} /></span>
                </div>
                <div className={cn('mt-3 text-4xl font-bold tabular-nums whitespace-nowrap', t.value)}>{value}</div>
                {hint && <div className="mt-1 text-sm text-zinc-400">{hint}</div>}
            </Card>
        </Link>
    );
}

/** Smaller tile for everyday numbers. */
function Stat({ label, value, hint, icon: Icon, href, valueClass }: {
    label: string; value: string | number; hint?: string; icon: typeof Users; href?: string; valueClass?: string;
}) {
    const body = (
        <Card padding="md" className="h-full">
            <div className="flex items-center justify-between gap-2 text-sm text-zinc-400">
                <span className="min-w-0">{label}</span><Icon size={16} className="shrink-0" />
            </div>
            <div className={cn('mt-2 text-xl sm:text-2xl font-bold tabular-nums whitespace-nowrap text-white', valueClass)}>{value}</div>
            {hint && <div className="mt-1 text-xs text-zinc-500">{hint}</div>}
        </Card>
    );
    return href ? <Link href={href} className="block">{body}</Link> : body;
}

function Group({ title, children, cols = 'sm:grid-cols-3' }: { title: string; children: React.ReactNode; cols?: string }) {
    return (
        <section className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">{title}</h2>
            <div className={cn('grid grid-cols-2 gap-3 sm:gap-4', cols)}>{children}</div>
        </section>
    );
}

export default function AdminDashboardPage() {
    const [data, setData] = useState<GymDashboard | null>(null);
    const [error, setError] = useState('');

    const load = () => {
        setError('');
        gymAPI.dashboard().then(setData).catch(e => setError(getErrorMessage(e)));
    };
    useEffect(load, []);

    if (error) return <ErrorAlert message={error} onRetry={load} />;
    if (!data) {
        return (
            <div className="space-y-6">
                <Skeleton className="h-10 w-64" />
                <div className="grid sm:grid-cols-3 gap-4">
                    {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-32" />)}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24" />)}
                </div>
            </div>
        );
    }

    const max = Math.max(1, ...data.revenueByMonth.map(m => m.total));
    const profit = data.expenses.profitThisMonth;

    return (
        <div className="space-y-8">
            <PageHeader title="Dashboard" subtitle="Who needs attention today, and how the month is going" />

            <section className="grid gap-3 sm:gap-4 sm:grid-cols-3" aria-label="Needs attention">
                <Priority tone="danger" label="Overdue" value={data.members.overdue} hint={`${formatPKR(data.revenue.pendingDues)} to collect`} icon={AlertTriangle} href="/admin/reminders" />
                <Priority tone="warning" label="Due soon" value={data.members.dueSoon} hint="Within the reminder window" icon={Clock} href="/admin/reminders" />
                <Priority tone="success" label="Collected today" value={formatPKR(data.revenue.today)} hint={`${data.visitsToday} visitor${data.visitsToday === 1 ? '' : 's'} today`} icon={Wallet} href="/admin/payments" />
            </section>

            <Group title="This month" cols="sm:grid-cols-4">
                <Stat label="Revenue" value={formatPKR(data.revenue.thisMonth)} icon={TrendingUp} href="/admin/payments" />
                <Stat label="Expenses" value={formatPKR(data.expenses.thisMonth)} icon={Receipt} href="/admin/expenses" />
                <Stat label="Profit" value={formatPKR(profit)} hint="Revenue minus expenses" icon={PiggyBank} href="/admin/expenses"
                    valueClass={profit < 0 ? 'text-red-300' : 'text-emerald-200'} />
                <Stat label="All-time revenue" value={formatPKR(data.revenue.total)} icon={Wallet} href="/admin/payments" />
            </Group>

            <Group title="Members" cols="sm:grid-cols-4">
                <Stat label="Total members" value={data.members.total} hint={`${data.members.newThisMonth} joined this month`} icon={Users} href="/admin/members" />
                <Stat label="Active" value={data.members.active} hint={`${data.members.inactive} inactive / lapsed`} icon={Users} href="/admin/members" />
                <Stat label="Visitors today" value={data.visitsToday} icon={ScanLine} href="/admin/checkin" />
                <Stat label="Trainers" value={data.trainers} icon={UserCheck} href="/admin/trainers" />
            </Group>

            <div className="grid lg:grid-cols-2 gap-6">
                <Card>
                    <h3 className="font-semibold text-white mb-4">Revenue, last 6 months</h3>
                    <div className="flex items-end gap-2 sm:gap-3 h-48">
                        {data.revenueByMonth.map(m => (
                            <div key={m.month} className="flex-1 min-w-0 flex flex-col items-center justify-end gap-2 h-full">
                                <span className="text-[11px] sm:text-xs text-zinc-400 tabular-nums">{m.total ? formatPKR(m.total) : ''}</span>
                                <div
                                    className="w-full rounded-t-lg bg-gradient-to-t from-blue-700 to-sky-400 shadow-[0_0_18px_rgba(59,130,246,0.35)]"
                                    style={{ height: `${Math.max(2, (m.total / max) * 100)}%` }}
                                />
                                <span className="text-xs text-zinc-500">{m.month.slice(5)}/{m.month.slice(2, 4)}</span>
                            </div>
                        ))}
                    </div>
                </Card>

                <Card>
                    <div className="flex items-center justify-between mb-4">
                        <h3 className="font-semibold text-white">Recent payments</h3>
                        <Link href="/admin/payments" className="text-sm text-blue-400 hover:underline">View all</Link>
                    </div>
                    {data.recentPayments.length === 0 ? (
                        <p className="text-sm text-zinc-500 py-8 text-center">No payments recorded yet.</p>
                    ) : (
                        <ul className="divide-y divide-zinc-700/60">
                            {data.recentPayments.map(p => (
                                <li key={p.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                                    <div className="min-w-0">
                                        <Link href={`/admin/members/${p.memberId}`} className="text-white hover:underline truncate block">{p.memberName}</Link>
                                        <span className="text-xs text-zinc-500">{p.memberCode} · {formatDate(p.paidOn)}</span>
                                    </div>
                                    <div className="text-right">
                                        <div className="tabular-nums text-white">{formatPKR(p.amount)}</div>
                                        <Badge variant="default" className="capitalize">{p.method}</Badge>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                </Card>
            </div>
        </div>
    );
}
