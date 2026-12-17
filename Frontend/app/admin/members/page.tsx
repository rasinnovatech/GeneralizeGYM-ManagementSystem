'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { UserPlus, Users, Download, Upload, Pencil } from 'lucide-react';
import {
    PageHeader, Card, SearchInput, Badge, LoadingButton, Modal, Input, Select, EmptyState, ErrorAlert, Textarea,
} from '@/components/ui/SharedComponents';
import { SkeletonTable } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import {
    gymAPI, getErrorMessage, type GymMember, type GymTrainer, type PaymentMethod,
} from '@/lib/api';
import { PhotoPicker } from '@/components/id-card/PhotoPicker';
import { formatPKR, formatDate, formatPhone, todayYmd, feeStatusLabel, feeStatusVariant, downloadBlob } from '@/lib/format';
import { ImportMembersModal } from '@/components/members/ImportMembersModal';

const FILTERS = [
    { value: '', label: 'All members' },
    { value: 'paid', label: 'Fee paid' },
    { value: 'due_soon', label: 'Due soon' },
    { value: 'overdue', label: 'Overdue' },
    { value: 'inactive', label: 'Inactive / lapsed' },
];
const METHODS = [
    { value: 'cash', label: 'Cash' }, { value: 'jazzcash', label: 'JazzCash' },
    { value: 'easypaisa', label: 'Easypaisa' }, { value: 'bank', label: 'Bank transfer' },
];

const emptyForm = () => ({
    fullName: '', fatherName: '', phone: '', cnic: '', address: '', email: '', joinDate: todayYmd(),
    monthlyFee: '', trainerId: '', password: '', paidNow: true, amount: '', months: '1', method: 'cash',
});

export default function AdminMembersPage() {
    const toast = useToast();
    const [members, setMembers] = useState<GymMember[] | null>(null);
    const [trainers, setTrainers] = useState<GymTrainer[]>([]);
    const [search, setSearch] = useState('');
    const [filter, setFilter] = useState('');
    const [error, setError] = useState('');
    const [open, setOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [form, setForm] = useState(emptyForm());
    const [importOpen, setImportOpen] = useState(false);
    const [exporting, setExporting] = useState(false);

    const load = useCallback(() => {
        setError('');
        gymAPI.members({ search: search || undefined, feeStatus: filter || undefined })
            .then(setMembers).catch(e => setError(getErrorMessage(e)));
    }, [search, filter]);

    useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);
    useEffect(() => { gymAPI.trainers().then(setTrainers).catch(() => undefined); }, []);

    const exportExcel = async () => {
        setExporting(true);
        try { downloadBlob(`members-${todayYmd()}.xlsx`, await gymAPI.exportMembers()); }
        catch (err) { toast.error('Could not export members', getErrorMessage(err)); }
        finally { setExporting(false); }
    };

    const set = (k: keyof ReturnType<typeof emptyForm>, v: string | boolean) => setForm(f => ({ ...f, [k]: v }));

    const [photo, setPhoto] = useState<string | null>(null);

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            const created = await gymAPI.createMember({
                fullName: form.fullName, fatherName: form.fatherName, phone: form.phone, cnic: form.cnic,
                address: form.address, email: form.email, joinDate: form.joinDate, monthlyFee: Number(form.monthlyFee),
                trainerId: form.trainerId || null, password: form.password || undefined,
                firstPayment: form.paidNow ? {
                    amount: Number(form.amount || form.monthlyFee), months: Number(form.months) || 1,
                    method: form.method as PaymentMethod,
                } : null,
            });
            toast.success('Member admitted', `${created.fullName} — ID ${created.memberCode}`);
            if (photo) {
                // The member is already saved: a photo problem must not look like a failed admission.
                await gymAPI.setPhoto(created.id, photo)
                    .catch(err => toast.error('Photo not saved', `Add it from the member page. ${getErrorMessage(err)}`));
                setPhoto(null);
            }
            setOpen(false);
            setForm(emptyForm());
            load();
        } catch (err) {
            toast.error('Could not admit member', getErrorMessage(err));
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="space-y-6">
            <PageHeader
                title="Members"
                subtitle="Admission records and fee status"
                actions={
                    <>
                        <LoadingButton variant="secondary" icon={Upload} onClick={() => setImportOpen(true)}>Import</LoadingButton>
                        <LoadingButton variant="secondary" icon={Download} loading={exporting} disabled={!members?.length} onClick={exportExcel}>
                            Export
                        </LoadingButton>
                        <LoadingButton icon={UserPlus} onClick={() => setOpen(true)}>New admission</LoadingButton>
                    </>
                }
            />

            <div className="flex flex-col sm:flex-row gap-3">
                <SearchInput value={search} onChange={setSearch} placeholder="Search name, phone, CNIC or member ID" className="flex-1" />
                <div className="sm:w-48">
                    <Select options={FILTERS} value={filter} onChange={e => setFilter(e.target.value)} aria-label="Fee status filter" />
                </div>
            </div>

            {error ? <ErrorAlert message={error} onRetry={load} /> : !members ? <SkeletonTable rows={6} cols={6} /> : members.length === 0 ? (
                <EmptyState icon={Users} title="No members found" description="Admit your first member to get started."
                    actionLabel="New admission" onAction={() => setOpen(true)} />
            ) : (
                <>
                <ul className="space-y-3 md:hidden" aria-label="Members">
                    {members.map(m => (
                        <li key={m.id}>
                            <Card padding="sm" className="space-y-2">
                                <Link href={`/admin/members/${m.id}`} className="block space-y-2">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <div className="font-semibold text-white truncate">{m.fullName}</div>
                                            <div className="text-xs text-zinc-500 tabular-nums">{m.memberCode}</div>
                                        </div>
                                        <Badge variant={feeStatusVariant(m.feeStatus)}>{feeStatusLabel(m.feeStatus, m.daysToDue)}</Badge>
                                    </div>
                                    <div className="flex items-center justify-between text-sm text-zinc-300">
                                        <span className="tabular-nums">{formatPhone(m.phone)}</span>
                                        <span className="tabular-nums">{formatPKR(m.monthlyFee)}</span>
                                    </div>
                                    <div className="flex items-center justify-between text-xs text-zinc-400">
                                        <span>Next due <span className="tabular-nums text-zinc-200">{formatDate(m.nextDueDate)}</span></span>
                                        <span>{m.trainerName ?? 'No trainer'}</span>
                                    </div>
                                </Link>
                                <Link href={`/admin/members/${m.id}?edit=1`} aria-label={`Edit ${m.fullName}`}
                                    className="flex items-center justify-center gap-2 min-h-10 rounded-xl border border-zinc-700 bg-zinc-800 text-sm font-medium text-zinc-100 hover:bg-zinc-700">
                                    <Pencil size={14} /> Edit details
                                </Link>
                            </Card>
                        </li>
                    ))}
                </ul>
                <Card padding="sm" className="hidden md:block overflow-x-auto">
                    <table className="w-full text-sm min-w-[820px]">
                        <thead className="text-left text-zinc-400 border-b border-zinc-700">
                            <tr>
                                {['ID', 'Member', 'Phone', 'Joined', 'Trainer', 'Fee', 'Next due', 'Status', ''].map(h => (
                                    <th key={h} className="px-3 py-3 font-medium">{h}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-700/60">
                            {members.map(m => (
                                <tr key={m.id} className="hover:bg-zinc-700/20">
                                    <td className="px-3 py-3 tabular-nums text-zinc-300">{m.memberCode}</td>
                                    <td className="px-3 py-3">
                                        <Link href={`/admin/members/${m.id}`} className="text-white font-medium hover:underline">{m.fullName}</Link>
                                        {m.fatherName && <div className="text-xs text-zinc-500">s/o {m.fatherName}</div>}
                                    </td>
                                    <td className="px-3 py-3 tabular-nums text-zinc-300">{formatPhone(m.phone)}</td>
                                    <td className="px-3 py-3 tabular-nums text-zinc-300">{formatDate(m.joinDate)}</td>
                                    <td className="px-3 py-3 text-zinc-300">{m.trainerName ?? '—'}</td>
                                    <td className="px-3 py-3 tabular-nums text-zinc-300">{formatPKR(m.monthlyFee)}</td>
                                    <td className="px-3 py-3 tabular-nums text-zinc-300">{formatDate(m.nextDueDate)}</td>
                                    <td className="px-3 py-3"><Badge variant={feeStatusVariant(m.feeStatus)}>{feeStatusLabel(m.feeStatus, m.daysToDue)}</Badge></td>
                                    <td className="px-3 py-3 text-right">
                                        <Link href={`/admin/members/${m.id}?edit=1`} aria-label={`Edit ${m.fullName}`}
                                            className="inline-flex items-center gap-1.5 min-h-9 px-3 rounded-xl border border-zinc-700 bg-zinc-800 text-xs font-medium text-zinc-100 hover:bg-zinc-700">
                                            <Pencil size={14} /> Edit
                                        </Link>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </Card>
                </>
            )}

            <ImportMembersModal isOpen={importOpen} onClose={() => setImportOpen(false)} onImported={load} />

            <Modal isOpen={open} onClose={() => setOpen(false)} title="New admission" description="Fill the member's register details" size="lg">
                <form onSubmit={submit} className="space-y-4">
                    <div className="grid sm:grid-cols-2 gap-4">
                        <Input label="Full name" required value={form.fullName} onChange={e => set('fullName', e.target.value)} />
                        <Input label="Father name" value={form.fatherName} onChange={e => set('fatherName', e.target.value)} />
                        <Input label="Mobile number" required placeholder="0300-1234567" inputMode="tel" value={form.phone} onChange={e => set('phone', e.target.value)} />
                        <Input label="CNIC" placeholder="35202-1234567-1" value={form.cnic} onChange={e => set('cnic', e.target.value)} />
                        <Input label="Joining date" type="date" max={todayYmd()} required value={form.joinDate} onChange={e => set('joinDate', e.target.value)} />
                        <Input label="Monthly fee (Rs)" type="number" min={0} required value={form.monthlyFee} onChange={e => set('monthlyFee', e.target.value)} />
                        <Select label="Trainer" value={form.trainerId} onChange={e => set('trainerId', e.target.value)}
                            placeholder="No trainer"
                            options={trainers.map(t => ({ value: t.id, label: t.fullName }))} />
                        <Input label="Email (optional)" type="email" value={form.email} onChange={e => set('email', e.target.value)} />
                    </div>
                    <Textarea label="Address" rows={2} value={form.address} onChange={e => set('address', e.target.value)} />
                    <div className="flex items-center gap-3">
                        {photo && <img src={photo} alt="Selected member photo" className="h-16 w-16 rounded-md object-cover" />}
                        <PhotoPicker label={photo ? 'Change photo' : 'Add photo (optional)'} onPick={setPhoto} />
                    </div>
                    <Input label="Portal password" placeholder="Leave empty for no portal login" value={form.password} onChange={e => set('password', e.target.value)} />

                    <div className="rounded-xl border border-zinc-700 p-4 space-y-3">
                        <label className="flex items-center gap-2 text-sm text-white">
                            <input type="checkbox" checked={form.paidNow} onChange={e => set('paidNow', e.target.checked)} />
                            First fee received now
                        </label>
                        {form.paidNow && (
                            <div className="grid sm:grid-cols-3 gap-3">
                                <Input label="Amount (Rs)" type="number" min={1} placeholder={form.monthlyFee} value={form.amount} onChange={e => set('amount', e.target.value)} />
                                <Input label="Months covered" type="number" min={1} max={24} value={form.months} onChange={e => set('months', e.target.value)} />
                                <Select label="Method" options={METHODS} value={form.method} onChange={e => set('method', e.target.value)} />
                            </div>
                        )}
                        <p className="text-xs text-zinc-500">
                            Next fee is due one month after the joining date{form.paidNow ? '' : ' — with no payment it is due on the joining date'}.
                        </p>
                    </div>

                    <div className="flex justify-end gap-3 pt-2">
                        <LoadingButton type="button" variant="secondary" onClick={() => setOpen(false)}>Cancel</LoadingButton>
                        <LoadingButton type="submit" loading={saving}>Admit member</LoadingButton>
                    </div>
                </form>
            </Modal>
        </div>
    );
}
