'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Wallet, Download, Printer } from 'lucide-react';
import { PageHeader, Card, SearchInput, EmptyState, ErrorAlert, Badge, LoadingButton } from '@/components/ui/SharedComponents';
import { SkeletonTable } from '@/components/ui/Skeleton';
import { gymAPI, getErrorMessage, type GymPayment } from '@/lib/api';
import { formatPKR, formatDate, downloadCsv } from '@/lib/format';

export default function AdminPaymentsPage() {
    const [payments, setPayments] = useState<GymPayment[] | null>(null);
    const [error, setError] = useState('');
    const [search, setSearch] = useState('');

    const load = () => { setError(''); gymAPI.payments().then(setPayments).catch(e => setError(getErrorMessage(e))); };
    useEffect(load, []);

    const rows = useMemo(() => {
        const q = search.trim().toLowerCase();
        return (payments ?? []).filter(p => !q || p.memberName.toLowerCase().includes(q)
            || p.memberCode.toLowerCase().includes(q) || p.receiptNo.toLowerCase().includes(q));
    }, [payments, search]);
    const total = rows.reduce((s, p) => s + p.amount, 0);

    return (
        <div className="space-y-6">
            <PageHeader title="Payments" subtitle="All fee payments received" badge={`Total ${formatPKR(total)}`} badgeColor="green"
                actions={<LoadingButton variant="secondary" icon={Download} disabled={!rows.length} onClick={() => downloadCsv('payments.csv',
                    ['Receipt', 'Date', 'Member ID', 'Member', 'Period from', 'Period to', 'Method', 'Amount'],
                    rows.map(p => [p.receiptNo, p.paidOn, p.memberCode, p.memberName, p.periodFrom, p.periodTo, p.method, p.amount]))}>Export</LoadingButton>} />
            <SearchInput value={search} onChange={setSearch} placeholder="Search member, ID or receipt" />
            {error ? <ErrorAlert message={error} onRetry={load} /> : !payments ? <SkeletonTable rows={6} cols={6} /> : rows.length === 0 ? (
                <EmptyState icon={Wallet} title="No payments yet" description="Record a payment from a member's page." />
            ) : (
                <Card padding="sm" className="overflow-x-auto">
                    <table className="w-full text-sm min-w-[760px]">
                        <thead className="text-left text-zinc-400 border-b border-zinc-700">
                            <tr>{['Receipt', 'Date', 'Member', 'Period', 'Method', 'Amount', ''].map(h => <th key={h} className="px-3 py-3 font-medium">{h}</th>)}</tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-700/60">
                            {rows.map(p => (
                                <tr key={p.id} className="hover:bg-zinc-700/20">
                                    <td className="px-3 py-3 tabular-nums text-zinc-300">{p.receiptNo}</td>
                                    <td className="px-3 py-3 tabular-nums text-zinc-300">{formatDate(p.paidOn)}</td>
                                    <td className="px-3 py-3">
                                        <Link href={`/admin/members/${p.memberId}`} className="text-white hover:underline">{p.memberName}</Link>
                                        <div className="text-xs text-zinc-500">{p.memberCode}</div>
                                    </td>
                                    <td className="px-3 py-3 tabular-nums text-zinc-300">{formatDate(p.periodFrom)} → {formatDate(p.periodTo)}</td>
                                    <td className="px-3 py-3"><Badge className="capitalize">{p.method}</Badge></td>
                                    <td className="px-3 py-3 tabular-nums text-white">{formatPKR(p.amount)}</td>
                                    <td className="px-3 py-3 text-right">
                                        <Link href={`/admin/payments/${p.id}/receipt`} className="inline-flex items-center gap-1 text-xs text-blue-400 hover:underline"><Printer size={14} /> Receipt</Link>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </Card>
            )}
        </div>
    );
}
