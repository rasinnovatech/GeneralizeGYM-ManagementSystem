'use client';

import { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Pencil } from 'lucide-react';
import { IdCard } from '@/components/id-card/IdCard';
import { PhotoPicker } from '@/components/id-card/PhotoPicker';
import { Card, ErrorAlert, Input, LoadingButton, Modal, PageHeader } from '@/components/ui/SharedComponents';
import { Skeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { gymAPI, getErrorMessage, type GymTrainerDetail } from '@/lib/api';
import { formatDate, formatPhone, formatPKR, todayYmd } from '@/lib/format';

const emptyForm = { fullName: '', phone: '', email: '', specialization: '', salary: '', hireDate: '' };

function Field({ label, value }: { label: string; value: React.ReactNode }) {
    return (
        <div>
            <dt className="text-xs text-zinc-500">{label}</dt>
            <dd className="mt-0.5 break-words text-sm text-white">{value || '—'}</dd>
        </div>
    );
}

export default function TrainerDetailPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = use(params);
    const toast = useToast();
    const [trainer, setTrainer] = useState<GymTrainerDetail | null>(null);
    const [error, setError] = useState('');
    const [editOpen, setEditOpen] = useState(false);
    const [form, setForm] = useState(emptyForm);
    const [saving, setSaving] = useState(false);

    const load = useCallback(() => {
        setError('');
        gymAPI.trainer(id).then(setTrainer).catch(e => setError(getErrorMessage(e)));
    }, [id]);
    useEffect(load, [load]);

    const openEdit = () => {
        if (!trainer) return;
        setForm({
            fullName: trainer.fullName, phone: trainer.phone ?? '', email: trainer.email ?? '',
            specialization: trainer.specialization ?? '', salary: trainer.salary == null ? '' : String(trainer.salary),
            hireDate: trainer.hireDate ?? '',
        });
        setEditOpen(true);
    };

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            setTrainer(await gymAPI.updateTrainer(id, {
                fullName: form.fullName, phone: form.phone, specialization: form.specialization,
                email: form.email || undefined,
                salary: form.salary ? Number(form.salary) : undefined,
                hireDate: form.hireDate || undefined,
            }));
            toast.success('Trainer updated');
            setEditOpen(false);
        } catch (err) { toast.error('Could not update trainer', getErrorMessage(err)); }
        finally { setSaving(false); }
    };

    const changePhoto = async (photo: string) => {
        try {
            await gymAPI.setPhoto(id, photo);
            toast.success('Photo saved');
            load();
        } catch (e) { toast.error('Could not save photo', getErrorMessage(e)); }
    };

    if (error) return <ErrorAlert message={error} onRetry={load} />;
    if (!trainer) return <Skeleton className="h-96" />;

    return (
        <div className="space-y-6">
            <Link href="/admin/trainers" className="inline-flex items-center gap-1 text-sm text-zinc-400 hover:text-white">
                <ArrowLeft size={14} /> Trainers
            </Link>
            <PageHeader title={trainer.fullName} subtitle={`${trainer.code} · joined ${formatDate(trainer.hireDate)}`}
                actions={<LoadingButton icon={Pencil} onClick={openEdit}>Edit details</LoadingButton>} />

            <Card>
                <h3 className="mb-4 font-semibold text-white">Details</h3>
                <dl className="grid gap-4 sm:grid-cols-2">
                    <Field label="Mobile" value={formatPhone(trainer.phone)} />
                    <Field label="Email" value={trainer.email} />
                    <Field label="Specialization" value={trainer.specialization} />
                    <Field label="Monthly salary" value={trainer.salary == null ? null : formatPKR(trainer.salary)} />
                    <Field label="Joining date" value={formatDate(trainer.hireDate)} />
                    <Field label="Assigned members" value={String(trainer.memberCount)} />
                </dl>
            </Card>

            <Card className="space-y-4">
                <h3 className="font-semibold text-white">ID card</h3>
                <IdCard variant="trainer" name={trainer.fullName} code={trainer.code} photo={trainer.photo} gymName={trainer.gymName} />
                <PhotoPicker label={trainer.photo ? 'Change photo' : 'Add photo'} onPick={changePhoto} />
            </Card>

            <Modal isOpen={editOpen} onClose={() => setEditOpen(false)} title="Edit trainer" size="lg">
                <form onSubmit={submit} className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Input label="Full name" required value={form.fullName} onChange={e => setForm({ ...form, fullName: e.target.value })} />
                        <Input label="Mobile number" required value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} />
                        <Input label="Email (optional)" type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} />
                        <Input label="Specialization" value={form.specialization} onChange={e => setForm({ ...form, specialization: e.target.value })} />
                        <Input label="Monthly salary (Rs)" type="number" min={0} value={form.salary} onChange={e => setForm({ ...form, salary: e.target.value })} />
                        <Input label="Joining date" type="date" max={todayYmd()} value={form.hireDate} onChange={e => setForm({ ...form, hireDate: e.target.value })} />
                    </div>
                    <div className="flex justify-end gap-3">
                        <LoadingButton type="button" variant="secondary" onClick={() => setEditOpen(false)}>Cancel</LoadingButton>
                        <LoadingButton type="submit" loading={saving}>Save changes</LoadingButton>
                    </div>
                </form>
            </Modal>
        </div>
    );
}
