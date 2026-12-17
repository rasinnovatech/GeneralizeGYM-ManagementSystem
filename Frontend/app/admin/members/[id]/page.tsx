'use client';

import { use, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, MessageCircle, Wallet, Pencil, KeyRound, Printer } from 'lucide-react';
import { PageHeader, Card, Badge, LoadingButton, Modal, Input, Select, ErrorAlert } from '@/components/ui/SharedComponents';
import { Skeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { gymAPI, getErrorMessage, type GymMemberDetail, type GymTrainer, type PaymentMethod } from '@/lib/api';
import { IdCard } from '@/components/id-card/IdCard';
import { PhotoPicker } from '@/components/id-card/PhotoPicker';
import { formatPKR, formatDate, formatPhone, feeStatusLabel } from '@/lib/format';

const METHODS = [
    { value: 'cash', label: 'Cash' }, { value: 'jazzcash', label: 'JazzCash' },
    { value: 'easypaisa', label: 'Easypaisa' }, { value: 'bank', label: 'Bank transfer' },
];

function Field({ label, value }: { label: string; value: React.ReactNode }) {
    return (
        <div>
            <dt className="text-xs text-zinc-500">{label}</dt>
            <dd className="text-sm text-white mt-0.5 break-words">{value || '—'}</dd>
        </div>
    );
}

export default function MemberDetailPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = use(params);
    const toast = useToast();
    const router = useRouter();
    const [member, setMember] = useState<GymMemberDetail | null>(null);
    const [trainers, setTrainers] = useState<GymTrainer[]>([]);
    const [error, setError] = useState('');
    const [payOpen, setPayOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [pay, setPay] = useState({ amount: '', months: '1', method: 'cash', note: '' });
    const [editOpen, setEditOpen] = useState(false);
    const [edit, setEdit] = useState({ fullName: '', fatherName: '', phone: '', cnic: '', address: '', email: '', monthlyFee: '', joinDate: '', nextDueDate: '' });
    const [pwOpen, setPwOpen] = useState(false);
    const [newPw, setNewPw] = useState('');

    const load = useCallback(() => {
        gymAPI.member(id)
            .then(m => { setMember(m); setPay(p => ({ ...p, amount: String(m.monthlyFee) })); })
            .catch(e => setError(getErrorMessage(e)));
    }, [id]);
    useEffect(load, [load]);
    useEffect(() => { gymAPI.trainers().then(setTrainers).catch(() => undefined); }, []);

    const update = async (data: Record<string, unknown>, okMsg: string) => {
        try { setMember(await gymAPI.updateMember(id, data)); toast.success(okMsg); }
        catch (e) { toast.error('Update failed', getErrorMessage(e)); }
    };

    const changePhoto = async (photo: string) => {
        try { await gymAPI.setPhoto(id, photo); toast.success('Photo saved'); load(); }
        catch (e) { toast.error('Could not save photo', getErrorMessage(e)); }
    };

    const openEdit = () => {
        if (!member) return;
        setEdit({
            fullName: member.fullName, fatherName: member.fatherName ?? '', phone: member.phone ?? '', cnic: member.cnic ?? '',
            address: member.address ?? '', email: member.email ?? '', monthlyFee: String(member.monthlyFee),
            joinDate: member.joinDate ?? '', nextDueDate: member.nextDueDate ?? '',
        });
        setEditOpen(true);
    };

    // Arriving from the Members list with ?edit=1 opens the edit form straight away, once.
    const autoEditChecked = useRef(false);
    useEffect(() => {
        if (!member || autoEditChecked.current) return;
        autoEditChecked.current = true;
        if (new URLSearchParams(window.location.search).get('edit') === '1') {
            openEdit();
            window.history.replaceState(null, '', window.location.pathname);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [member]);

    const submitEdit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            const { joinDate, nextDueDate, ...rest } = edit;
            // Dates are sent only when changed, so saving a name never overwrites a due date moved by a new payment.
            setMember(await gymAPI.updateMember(id, {
                ...rest, monthlyFee: Number(edit.monthlyFee),
                ...(joinDate && joinDate !== member?.joinDate && { joinDate }),
                ...(nextDueDate && nextDueDate !== member?.nextDueDate && { nextDueDate }),
            }));
            toast.success('Member updated');
            setEditOpen(false);
        } catch (err) { toast.error('Could not update member', getErrorMessage(err)); }
        finally { setSaving(false); }
    };

    const submitPassword = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            await gymAPI.resetPassword(id, newPw);
            toast.success('Password reset', `Give "${newPw}" to ${member?.fullName}`);
            setPwOpen(false); setNewPw('');
        } catch (err) { toast.error('Could not reset password', getErrorMessage(err)); }
        finally { setSaving(false); }
    };

    const submitPayment = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            const r = await gymAPI.recordPayment(id, {
                amount: Number(pay.amount), months: Number(pay.months) || 1,
                method: pay.method as PaymentMethod, note: pay.note || undefined,
            });
            toast.success('Payment recorded', `Receipt ${r.receiptNo}`);
            setPayOpen(false);
            router.push(`/admin/payments/${r.id}/receipt`);
        } catch (err) { toast.error('Could not record payment', getErrorMessage(err)); }
        finally { setSaving(false); }
    };

    if (error) return <ErrorAlert message={error} onRetry={load} />;
    if (!member) return <Skeleton className="h-96" />;

    return (
        <div className="space-y-6">
            <Link href="/admin/members" className="inline-flex items-center gap-1 text-sm text-zinc-400 hover:text-white">
                <ArrowLeft size={14} /> Members
            </Link>
            <PageHeader
                title={member.fullName}
                subtitle={`${member.memberCode} · joined ${formatDate(member.joinDate)}`}
                badge={feeStatusLabel(member.feeStatus, member.daysToDue)}
                badgeColor={member.feeStatus === 'overdue' ? 'red' : member.feeStatus === 'due_soon' ? 'amber' : 'green'}
                actions={
                    <>
                        <LoadingButton variant="secondary" icon={Pencil} onClick={openEdit}>Edit details</LoadingButton>
                        <LoadingButton icon={Wallet} onClick={() => setPayOpen(true)}>Record payment</LoadingButton>
                    </>
                }
            />

            <div className="grid lg:grid-cols-3 gap-6">
                <Card className="lg:col-span-2">
                    <h3 className="font-semibold text-white mb-4">Register details</h3>
                    <dl className="grid sm:grid-cols-2 gap-4">
                        <Field label="Father name" value={member.fatherName} />
                        <Field label="Mobile" value={formatPhone(member.phone)} />
                        <Field label="CNIC" value={member.cnic} />
                        <Field label="Email" value={member.email} />
                        <Field label="Address" value={member.address} />
                        <Field label="Monthly fee" value={formatPKR(member.monthlyFee)} />
                        <Field label="Next due date" value={formatDate(member.nextDueDate)} />
                        <Field label="Account" value={<Badge variant={member.status === 'active' ? 'success' : 'warning'} className="capitalize">{member.status}</Badge>} />
                    </dl>
                </Card>

                <Card className="space-y-4">
                    <h3 className="font-semibold text-white">Manage</h3>
                    <Select label="Trainer" value={member.trainerId ?? ''} placeholder="No trainer"
                        options={trainers.map(t => ({ value: t.id, label: t.fullName }))}
                        onChange={e => update({ trainerId: e.target.value || null }, 'Trainer updated')} />
                    <Select label="Status" value={member.status}
                        options={[{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }, { value: 'suspended', label: 'Suspended' }]}
                        onChange={e => update({ status: e.target.value }, 'Status updated')} />
                    <LoadingButton variant="secondary" icon={KeyRound} onClick={() => setPwOpen(true)} className="w-full">Reset portal password</LoadingButton>
                    {member.phone && member.feeStatus !== 'paid' && (
                        <Link href="/admin/reminders" className="inline-flex items-center gap-2 text-sm text-emerald-400 hover:underline">
                            <MessageCircle size={16} /> Send WhatsApp reminder
                        </Link>
                    )}
                </Card>
            </div>

            <Card className="space-y-4">
                <h3 className="font-semibold text-white">ID card</h3>
                <IdCard variant="member" name={member.fullName} code={member.memberCode} photo={member.photo} gymName={member.gymName} />
                <PhotoPicker label={member.photo ? 'Change photo' : 'Add photo'} onPick={changePhoto} />
            </Card>

            <Card padding="sm" className="overflow-x-auto">
                <h3 className="font-semibold text-white px-3 pt-3 pb-2">Payment history</h3>
                {member.payments.length === 0 ? (
                    <p className="text-sm text-zinc-500 px-3 pb-6">No payments yet.</p>
                ) : (
                    <table className="w-full text-sm min-w-[640px]">
                        <thead className="text-left text-zinc-400 border-b border-zinc-700">
                            <tr>{['Receipt', 'Paid on', 'Period', 'Method', 'Amount', ''].map(h => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-700/60">
                            {member.payments.map(p => (
                                <tr key={p.id}>
                                    <td className="px-3 py-2.5 tabular-nums text-zinc-300">{p.receiptNo}</td>
                                    <td className="px-3 py-2.5 tabular-nums text-zinc-300">{formatDate(p.paidOn)}</td>
                                    <td className="px-3 py-2.5 tabular-nums text-zinc-300">{formatDate(p.periodFrom)} → {formatDate(p.periodTo)}</td>
                                    <td className="px-3 py-2.5 capitalize text-zinc-300">{p.method}</td>
                                    <td className="px-3 py-2.5 tabular-nums text-white">{formatPKR(p.amount)}</td>
                                    <td className="px-3 py-2.5 text-right">
                                        <Link href={`/admin/payments/${p.id}/receipt`} className="inline-flex items-center gap-1 text-xs text-blue-400 hover:underline"><Printer size={14} /> Receipt</Link>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </Card>

            <Modal isOpen={editOpen} onClose={() => setEditOpen(false)} title="Edit member" size="lg">
                <form onSubmit={submitEdit} className="space-y-4">
                    <div className="grid sm:grid-cols-2 gap-4">
                        <Input label="Full name" required value={edit.fullName} onChange={e => setEdit({ ...edit, fullName: e.target.value })} />
                        <Input label="Father name" value={edit.fatherName} onChange={e => setEdit({ ...edit, fatherName: e.target.value })} />
                        <Input label="Mobile number" required value={edit.phone} onChange={e => setEdit({ ...edit, phone: e.target.value })} />
                        <Input label="CNIC" value={edit.cnic} onChange={e => setEdit({ ...edit, cnic: e.target.value })} />
                        <Input label="Monthly fee (Rs)" type="number" min={0} required value={edit.monthlyFee} onChange={e => setEdit({ ...edit, monthlyFee: e.target.value })} />
                        <Input label="Email (optional)" type="email" value={edit.email} onChange={e => setEdit({ ...edit, email: e.target.value })} />
                        <Input label="Joining date" type="date" value={edit.joinDate} onChange={e => setEdit({ ...edit, joinDate: e.target.value })} />
                        <Input label="Next due date" type="date" value={edit.nextDueDate} onChange={e => setEdit({ ...edit, nextDueDate: e.target.value })} />
                    </div>
                    <Input label="Address" value={edit.address} onChange={e => setEdit({ ...edit, address: e.target.value })} />
                    <div className="flex justify-end gap-3">
                        <LoadingButton type="button" variant="secondary" onClick={() => setEditOpen(false)}>Cancel</LoadingButton>
                        <LoadingButton type="submit" loading={saving}>Save changes</LoadingButton>
                    </div>
                </form>
            </Modal>

            <Modal isOpen={pwOpen} onClose={() => setPwOpen(false)} title="Reset portal password" description="The member signs in with their Member ID and this password.">
                <form onSubmit={submitPassword} className="space-y-4">
                    <Input label="New password" required minLength={6} value={newPw} onChange={e => setNewPw(e.target.value)} />
                    <div className="flex justify-end gap-3">
                        <LoadingButton type="button" variant="secondary" onClick={() => setPwOpen(false)}>Cancel</LoadingButton>
                        <LoadingButton type="submit" loading={saving}>Reset password</LoadingButton>
                    </div>
                </form>
            </Modal>

            <Modal isOpen={payOpen} onClose={() => setPayOpen(false)} title="Record payment" description={`${member.fullName} · next due ${formatDate(member.nextDueDate)}`}>
                <form onSubmit={submitPayment} className="space-y-4">
                    <Input label="Amount (Rs)" type="number" min={1} required value={pay.amount} onChange={e => setPay({ ...pay, amount: e.target.value })} />
                    <Input label="Months covered" type="number" min={1} max={24} required value={pay.months} onChange={e => setPay({ ...pay, months: e.target.value })} />
                    <Select label="Method" options={METHODS} value={pay.method} onChange={e => setPay({ ...pay, method: e.target.value })} />
                    <Input label="Note (optional)" value={pay.note} onChange={e => setPay({ ...pay, note: e.target.value })} />
                    <div className="flex justify-end gap-3">
                        <LoadingButton type="button" variant="secondary" onClick={() => setPayOpen(false)}>Cancel</LoadingButton>
                        <LoadingButton type="submit" loading={saving}>Save payment</LoadingButton>
                    </div>
                </form>
            </Modal>
        </div>
    );
}
