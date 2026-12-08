'use client';

import { useEffect, useState } from 'react';
import { UserCheck, UserPlus } from 'lucide-react';
import { PageHeader, Card, LoadingButton, Modal, Input, EmptyState, ErrorAlert } from '@/components/ui/SharedComponents';
import { SkeletonTable } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { gymAPI, getErrorMessage, type GymTrainer } from '@/lib/api';
import { formatPKR, formatDate } from '@/lib/format';
import { TrainerCardModal } from '@/components/id-card/TrainerCardModal';

const empty = { fullName: '', phone: '', specialization: '', salary: '', email: '' };

export default function AdminTrainersPage() {
    const toast = useToast();
    const [trainers, setTrainers] = useState<GymTrainer[] | null>(null);
    const [error, setError] = useState('');
    const [open, setOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [form, setForm] = useState(empty);
    const [selected, setSelected] = useState<string | null>(null);

    const load = () => { setError(''); gymAPI.trainers().then(setTrainers).catch(e => setError(getErrorMessage(e))); };
    useEffect(load, []);

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            await gymAPI.createTrainer({ ...form, salary: form.salary ? Number(form.salary) : undefined });
            toast.success('Trainer added');
            setOpen(false); setForm(empty); load();
        } catch (err) { toast.error('Could not add trainer', getErrorMessage(err)); }
        finally { setSaving(false); }
    };

    return (
        <div className="space-y-6">
            <PageHeader title="Trainers" subtitle="Staff and their assigned members"
                actions={<LoadingButton icon={UserPlus} onClick={() => setOpen(true)}>Add trainer</LoadingButton>} />
            {error ? <ErrorAlert message={error} onRetry={load} /> : !trainers ? <SkeletonTable rows={4} cols={5} /> : trainers.length === 0 ? (
                <EmptyState icon={UserCheck} title="No trainers yet" actionLabel="Add trainer" onAction={() => setOpen(true)} />
            ) : (
                <Card padding="sm" className="overflow-x-auto">
                    <table className="w-full text-sm min-w-[640px]">
                        <thead className="text-left text-zinc-400 border-b border-zinc-700">
                            <tr>{['Name', 'Phone', 'Specialization', 'Salary', 'Joined', 'Members', ''].map(h => <th key={h} className="px-3 py-3 font-medium">{h}</th>)}</tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-700/60">
                            {trainers.map(t => (
                                <tr key={t.id}>
                                    <td className="px-3 py-3 text-white font-medium">{t.fullName}</td>
                                    <td className="px-3 py-3 tabular-nums text-zinc-300">{t.phone}</td>
                                    <td className="px-3 py-3 text-zinc-300">{t.specialization ?? '—'}</td>
                                    <td className="px-3 py-3 tabular-nums text-zinc-300">{t.salary != null ? formatPKR(t.salary) : '—'}</td>
                                    <td className="px-3 py-3 tabular-nums text-zinc-300">{formatDate(t.hireDate)}</td>
                                    <td className="px-3 py-3 tabular-nums text-white">{t.memberCount}</td>
                                    <td className="px-3 py-3 text-right">
                                        <button type="button" onClick={() => setSelected(t.id)} className="text-sm text-zinc-300 underline hover:text-white">Card / edit</button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </Card>
            )}
            {selected && <TrainerCardModal trainerId={selected} onClose={() => setSelected(null)} onSaved={load} />}
            <Modal isOpen={open} onClose={() => setOpen(false)} title="Add trainer">
                <form onSubmit={submit} className="space-y-4">
                    <Input label="Full name" required value={form.fullName} onChange={e => setForm({ ...form, fullName: e.target.value })} />
                    <Input label="Mobile number" required value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} />
                    <Input label="Specialization" value={form.specialization} onChange={e => setForm({ ...form, specialization: e.target.value })} />
                    <Input label="Monthly salary (Rs)" type="number" min={0} value={form.salary} onChange={e => setForm({ ...form, salary: e.target.value })} />
                    <Input label="Email (optional)" type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} />
                    <div className="flex justify-end gap-3">
                        <LoadingButton type="button" variant="secondary" onClick={() => setOpen(false)}>Cancel</LoadingButton>
                        <LoadingButton type="submit" loading={saving}>Save trainer</LoadingButton>
                    </div>
                </form>
            </Modal>
        </div>
    );
}
