'use client';

import { useCallback, useEffect, useState } from 'react';
import { ErrorAlert, Input, LoadingButton, Modal } from '@/components/ui/SharedComponents';
import { Skeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { gymAPI, getErrorMessage, type GymTrainerDetail } from '@/lib/api';
import { IdCard } from './IdCard';
import { PhotoPicker } from './PhotoPicker';

type Props = { trainerId: string; onClose: () => void; onSaved: () => void };

/** Admin view of one trainer: ID card, photo and editable details. */
export function TrainerCardModal({ trainerId, onClose, onSaved }: Props) {
    const toast = useToast();
    const [trainer, setTrainer] = useState<GymTrainerDetail | null>(null);
    const [form, setForm] = useState({ fullName: '', phone: '', specialization: '', salary: '' });
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);

    const load = useCallback(() => {
        setError('');
        gymAPI.trainer(trainerId).then(t => {
            setTrainer(t);
            setForm({
                fullName: t.fullName, phone: t.phone ?? '', specialization: t.specialization ?? '',
                salary: t.salary == null ? '' : String(t.salary),
            });
        }).catch(e => setError(getErrorMessage(e)));
    }, [trainerId]);
    useEffect(load, [load]);

    const changePhoto = async (photo: string) => {
        try {
            await gymAPI.setPhoto(trainerId, photo);
            toast.success('Photo saved');
            load();
        } catch (e) { toast.error('Could not save photo', getErrorMessage(e)); }
    };

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            setTrainer(await gymAPI.updateTrainer(trainerId, {
                fullName: form.fullName, phone: form.phone, specialization: form.specialization,
                salary: form.salary ? Number(form.salary) : undefined,
            }));
            toast.success('Trainer updated');
            onSaved();
        } catch (err) { toast.error('Could not update trainer', getErrorMessage(err)); }
        finally { setSaving(false); }
    };

    return (
        <Modal isOpen onClose={onClose} title="Trainer card" size="lg">
            {error ? <ErrorAlert message={error} onRetry={load} /> : !trainer ? <Skeleton className="h-64" /> : (
                <div className="space-y-4">
                    <IdCard variant="trainer" name={trainer.fullName} code={trainer.code} photo={trainer.photo} />
                    <PhotoPicker label={trainer.photo ? 'Change photo' : 'Add photo'} onPick={changePhoto} />
                    <form onSubmit={submit} className="space-y-4">
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Input label="Full name" required value={form.fullName} onChange={e => setForm({ ...form, fullName: e.target.value })} />
                            <Input label="Mobile number" required value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} />
                            <Input label="Specialization" value={form.specialization} onChange={e => setForm({ ...form, specialization: e.target.value })} />
                            <Input label="Monthly salary (Rs)" type="number" min={0} value={form.salary} onChange={e => setForm({ ...form, salary: e.target.value })} />
                        </div>
                        <div className="flex justify-end">
                            <LoadingButton type="submit" loading={saving}>Save changes</LoadingButton>
                        </div>
                    </form>
                </div>
            )}
        </Modal>
    );
}
