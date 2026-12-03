'use client';

import { useEffect, useState } from 'react';
import { Plus, Trash2, Receipt } from 'lucide-react';
import { PageHeader, Card, LoadingButton, Modal, Input, Select, EmptyState, ErrorAlert, Badge } from '@/components/ui/SharedComponents';
import { SkeletonTable } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { gymAPI, getErrorMessage, type GymExpense, type ExpenseCategory } from '@/lib/api';
import { formatPKR, formatDate, todayYmd } from '@/lib/format';

const CATEGORIES: { value: ExpenseCategory; label: string }[] = [
    { value: 'salary', label: 'Salary' }, { value: 'rent', label: 'Rent' }, { value: 'utilities', label: 'Utilities' },
    { value: 'equipment', label: 'Equipment' }, { value: 'maintenance', label: 'Maintenance' }, { value: 'other', label: 'Other' },
];
const blank = () => ({ category: 'salary', amount: '', spentOn: todayYmd(), note: '' });

export default function AdminExpensesPage() {
    const toast = useToast();
    const [rows, setRows] = useState<GymExpense[] | null>(null);
    const [error, setError] = useState('');
    const [open, setOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [form, setForm] = useState(blank());

    const load = () => { setError(''); gymAPI.expenses().then(setRows).catch(e => setError(getErrorMessage(e))); };
    useEffect(load, []);

    const monthKey = todayYmd().slice(0, 7);
    const monthTotal = (rows ?? []).filter(r => r.spentOn.startsWith(monthKey)).reduce((s, r) => s + r.amount, 0);

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            await gymAPI.createExpense({ category: form.category as ExpenseCategory, amount: Number(form.amount), spentOn: form.spentOn, note: form.note || undefined });
            toast.success('Expense recorded');
            setOpen(false); setForm(blank()); load();
        } catch (err) { toast.error('Could not save expense', getErrorMessage(err)); }
        finally { setSaving(false); }
    };

    const remove = async (id: string) => {
        if (!window.confirm('Delete this expense?')) return;
        try { await gymAPI.deleteExpense(id); toast.success('Expense deleted'); load(); }
        catch (err) { toast.error('Could not delete', getErrorMessage(err)); }
    };

    return (
        <div className="space-y-6">
            <PageHeader title="Expenses" subtitle="Salaries, rent, bills — used to calculate profit"
                badge={`This month ${formatPKR(monthTotal)}`} badgeColor="amber"
                actions={<LoadingButton icon={Plus} onClick={() => setOpen(true)}>Add expense</LoadingButton>} />
            {error ? <ErrorAlert message={error} onRetry={load} /> : !rows ? <SkeletonTable rows={5} cols={5} /> : rows.length === 0 ? (
                <EmptyState icon={Receipt} title="No expenses yet" actionLabel="Add expense" onAction={() => setOpen(true)} />
            ) : (
                <Card padding="sm" className="overflow-x-auto">
                    <table className="w-full text-sm min-w-[560px]">
                        <thead className="text-left text-zinc-400 border-b border-zinc-700">
                            <tr>{['Date', 'Category', 'Note', 'Amount', ''].map(h => <th key={h} className="px-3 py-3 font-medium">{h}</th>)}</tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-700/60">
                            {rows.map(r => (
                                <tr key={r.id}>
                                    <td className="px-3 py-3 tabular-nums text-zinc-300">{formatDate(r.spentOn)}</td>
                                    <td className="px-3 py-3"><Badge className="capitalize">{r.category}</Badge></td>
                                    <td className="px-3 py-3 text-zinc-300">{r.note ?? '—'}</td>
                                    <td className="px-3 py-3 tabular-nums text-white">{formatPKR(r.amount)}</td>
                                    <td className="px-3 py-3 text-right">
                                        <button onClick={() => remove(r.id)} aria-label="Delete expense" className="text-zinc-500 hover:text-red-400"><Trash2 size={16} /></button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </Card>
            )}
            <Modal isOpen={open} onClose={() => setOpen(false)} title="Add expense">
                <form onSubmit={submit} className="space-y-4">
                    <Select label="Category" options={CATEGORIES} value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} />
                    <Input label="Amount (Rs)" type="number" min={1} required value={form.amount} onChange={e => setForm({ ...form, amount: e.target.value })} />
                    <Input label="Date" type="date" max={todayYmd()} required value={form.spentOn} onChange={e => setForm({ ...form, spentOn: e.target.value })} />
                    <Input label="Note (optional)" value={form.note} onChange={e => setForm({ ...form, note: e.target.value })} />
                    <div className="flex justify-end gap-3">
                        <LoadingButton type="button" variant="secondary" onClick={() => setOpen(false)}>Cancel</LoadingButton>
                        <LoadingButton type="submit" loading={saving}>Save</LoadingButton>
                    </div>
                </form>
            </Modal>
        </div>
    );
}
