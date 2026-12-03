'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Users, UserCheck, Wallet, AlertTriangle, Clock, TrendingUp, ScanLine, Receipt, PiggyBank } from 'lucide-react';
import { PageHeader, Card, ErrorAlert, Badge } from '@/components/ui/SharedComponents';
import { Skeleton } from '@/components/ui/Skeleton';
import { gymAPI, getErrorMessage, type GymDashboard } from '@/lib/api';
import { formatPKR, formatDate } from '@/lib/format';

function Stat({ label, value, hint, icon: Icon, href }: {
    label: string; value: string | number; hint?: string; icon: typeof Users; href?: string;
}) {
    const body = (
        <Card padding="md" className="h-full hover:border-zinc-500 transition-colors">
            <div className="flex items-center justify-between text-zinc-400 text-sm">
                {label}<Icon size={18} />
            </div>
            <div className="mt-2 text-3xl font-bold text-white tabular-nums">{value}</div>
            {hint && <div className="mt-1 text-xs text-zinc-500">{hint}</div>}
        </Card>
    );
    return href ? <Link href={href}>{body}</Link> : body;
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
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-28" />)}
                </div>
            </div>
        );
    }

    const max = Math.max(1, ...data.revenueByMonth.map(m => m.total));

    return (
        <div className="space-y-8">
            <PageHeader title="Dashboard" subtitle="Members, fees and revenue at a glance" />

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <Stat label="Total members" value={data.members.total} hint={`${data.members.newThisMonth} joined this month`} icon={Users} href="/admin/members" />
                <Stat label="Trainers" value={data.trainers} icon={UserCheck} href="/admin/trainers" />
                <Stat label="Fee due soon" value={data.members.dueSoon} hint="Within reminder window" icon={Clock} href="/admin/reminders" />
                <Stat label="Overdue" value={data.members.overdue} hint={`${formatPKR(data.revenue.pendingDues)} pending`} icon={AlertTriangle} href="/admin/reminders" />
                <Stat label="Revenue this month" value={formatPKR(data.revenue.thisMonth)} icon={TrendingUp} href="/admin/payments" />
                <Stat label="Collected today" value={formatPKR(data.revenue.today)} icon={Wallet} href="/admin/payments" />
                <Stat label="Total revenue" value={formatPKR(data.revenue.total)} icon={Wallet} href="/admin/payments" />
                <Stat label="Active members" value={data.members.active} hint={`${data.members.inactive} inactive / lapsed`} icon={Users} href="/admin/members" />
                <Stat label="Visitors today" value={data.visitsToday} icon={ScanLine} href="/admin/checkin" />
                <Stat label="Expenses this month" value={formatPKR(data.expenses.thisMonth)} icon={Receipt} href="/admin/expenses" />
                <Stat label="Profit this month" value={formatPKR(data.expenses.profitThisMonth)} hint="Revenue minus expenses" icon={PiggyBank} href="/admin/expenses" />
            </div>

            <div className="grid lg:grid-cols-2 gap-6">
                <Card>
                    <h3 className="font-semibold text-white mb-4">Revenue — last 6 months</h3>
                    <div className="flex items-end gap-3 h-48">
                        {data.revenueByMonth.map(m => (
                            <div key={m.month} className="flex-1 flex flex-col items-center justify-end gap-2 h-full">
                                <span className="text-xs text-zinc-400 tabular-nums">{m.total ? formatPKR(m.total) : ''}</span>
                                <div className="w-full rounded-t bg-red-700/80" style={{ height: `${Math.max(2, (m.total / max) * 100)}%` }} />
                                <span className="text-xs text-zinc-500">{m.month.slice(5)}/{m.month.slice(2, 4)}</span>
                            </div>
                        ))}
                    </div>
                </Card>

                <Card>
                    <div className="flex items-center justify-between mb-4">
                        <h3 className="font-semibold text-white">Recent payments</h3>
                        <Link href="/admin/payments" className="text-xs text-red-400 hover:underline">View all</Link>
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
