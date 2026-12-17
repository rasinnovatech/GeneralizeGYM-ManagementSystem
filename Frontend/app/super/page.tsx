'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Copy, KeyRound, LogOut, Plus } from 'lucide-react';
import { Badge, Card, ConfirmDialog, EmptyState, ErrorAlert, Input, LoadingButton, Modal, PageHeader, Select } from '@/components/ui/SharedComponents';
import { Skeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import {
  getErrorMessage, platformAPI,
  type NewGymInput, type PlatformGym,
} from '@/lib/api';

type Reveal = { title: string; lines: { label: string; value: string }[]; note: string };
type Pending = { kind: 'deactivate' | 'reactivate' | 'delete' | 'key'; gym: PlatformGym };

const EMPTY_FORM = {
  gymName: '', city: '', gymPhone: '', gymEmail: '', plan: 'trial', paidUntil: '',
  adminName: '', adminEmail: '', adminPhone: '',
};

const PLANS = [
  { value: 'trial', label: 'Free trial (15 days)' },
  { value: '3_months', label: '3 months' },
  { value: '6_months', label: '6 months' },
];

/** `ymd` plus whole months, clamped to the end of shorter months (31 Jan + 1 month = 28/29 Feb). */
function addMonthsYmd(ymd: string, months: number): string {
  const [y, m, d] = ymd.split('-').map(Number) as [number, number, number];
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return target.toISOString().slice(0, 10);
}

function dateLabel(v: string | null): string {
  if (!v) return '-';
  return new Date(v).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function Stat({ label, value, hint }: { label: string; value: number | string; hint?: string }) {
  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 px-4 py-3">
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="text-2xl font-bold tabular-nums mt-0.5">{value}</p>
      {hint && <p className="text-xs text-zinc-500 mt-0.5">{hint}</p>}
    </div>
  );
}

const SOON_DAYS = 14;

function summarize(gyms: PlatformGym[]) {
  const soon = Date.now() + SOON_DAYS * 86_400_000;
  return {
    total: gyms.length,
    active: gyms.filter((g) => g.status === 'active').length,
    deactivated: gyms.filter((g) => g.status !== 'active').length,
    members: gyms.reduce((sum, g) => sum + g.memberCount, 0),
    waiting: gyms.filter((g) => g.keyState === 'waiting_for_login').length,
    expiring: gyms.filter((g) => g.paidUntil && new Date(g.paidUntil).getTime() <= soon).length,
  };
}

function keyBadge(g: PlatformGym) {
  if (g.keyState === 'in_session') return <Badge variant="success">Key valid until {dateLabel(g.sessionExpiresAt)}</Badge>;
  if (g.keyState === 'waiting_for_login') return <Badge variant="warning">Key issued, not used</Badge>;
  return <Badge>No key</Badge>;
}

function CopyLine({ label, value }: { label: string; value: string }) {
  const toast = useToast();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success('Copied');
    } catch {
      toast.error('Could not copy', 'Select the text and copy it by hand.');
    }
  };
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-700 bg-zinc-900/60 px-3 py-2.5">
      <div className="min-w-0">
        <p className="text-xs text-zinc-500">{label}</p>
        <p className="font-mono text-sm text-white break-all select-all">{value}</p>
      </div>
      <button type="button" onClick={copy} aria-label={`Copy ${label}`} className="shrink-0 p-2 text-zinc-400 hover:text-white">
        <Copy size={16} />
      </button>
    </div>
  );
}

export default function SuperPortalPage() {
  const router = useRouter();
  const toast = useToast();
  const [gyms, setGyms] = useState<PlatformGym[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [paidFor, setPaidFor] = useState<PlatformGym | null>(null);
  const [paidValue, setPaidValue] = useState('');
  const [who, setWho] = useState('');

  const load = useCallback(async () => {
    setLoadError('');
    try {
      const res = await platformAPI.listGyms();
      setGyms(res.data.data);
    } catch (err) {
      const status = (err as { response?: { status?: number } }).response?.status;
      if (status === 401) {
        router.replace('/super/login');
        return;
      }
      setLoadError(getErrorMessage(err));
    }
  }, [router]);

  useEffect(() => {
    void load();
    platformAPI.me().then((r) => setWho(r.data.data.user.fullName)).catch(() => {});
  }, [load]);

  const set = (k: keyof typeof EMPTY_FORM) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFormError('');
    const payload: NewGymInput = {
      gym: {
        name: form.gymName, city: form.city, phone: form.gymPhone, email: form.gymEmail,
        plan: form.plan as 'trial' | '3_months' | '6_months',
        ...(form.paidUntil && { paidUntil: form.paidUntil }),
      },
      admin: { fullName: form.adminName, email: form.adminEmail, phone: form.adminPhone },
    };
    try {
      const { credentials, gym, admin, paidUntil } = (await platformAPI.createGym(payload)).data.data;
      setCreating(false);
      setForm(EMPTY_FORM);
      setReveal({
        title: `${gym.name} is ready`,
        lines: [
          { label: 'Gym code', value: gym.code },
          { label: 'Admin email', value: admin.email },
          { label: 'Temporary password', value: credentials.temporaryPassword },
          { label: 'Access key (one sign-in)', value: credentials.accessKey },
        ],
        note: `Send these to the gym admin now. They are shown once. The key must be used by ${dateLabel(credentials.keyUsableUntil)}. The admin has to set a new password at first sign-in; after that the key works until the plan ends (${dateLabel(paidUntil)}).`,
      });
      await load();
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const confirm = async () => {
    if (!pending) return;
    setBusy(true);
    try {
      const { kind, gym } = pending;
      if (kind === 'deactivate') await platformAPI.deactivate(gym.id);
      if (kind === 'reactivate') await platformAPI.reactivate(gym.id);
      if (kind === 'delete') await platformAPI.deleteGym(gym.id);
      if (kind === 'key') {
        const k = (await platformAPI.newKey(gym.id)).data.data;
        setReveal({
          title: `New key for ${gym.name}`,
          lines: [
            { label: 'Admin email', value: k.adminEmail },
            { label: 'Access key (one sign-in)', value: k.accessKey },
          ],
          note: `Shown once. Usable until ${dateLabel(k.keyUsableUntil)}. Any older key and any open session for this admin has ended.`,
        });
      } else {
        toast.success('Done');
      }
      setPending(null);
      await load();
    } catch (err) {
      toast.error('Action failed', getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const savePaid = async () => {
    if (!paidFor) return;
    setBusy(true);
    try {
      await platformAPI.updateGym(paidFor.id, { paidUntil: paidValue || null });
      toast.success('Paid-until date saved');
      setPaidFor(null);
      await load();
    } catch (err) {
      toast.error('Could not save', getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    await platformAPI.logout().catch(() => {});
    router.replace('/super/login');
  };

  const confirmText: Record<Pending['kind'], { title: string; message: (g: PlatformGym) => string; label: string; variant: 'danger' | 'warning' | 'default' }> = {
    deactivate: { title: 'Deactivate gym', label: 'Deactivate', variant: 'warning', message: (g) => `${g.name} and everyone in it are signed out now and cannot sign in until you reactivate.` },
    reactivate: { title: 'Reactivate gym', label: 'Reactivate', variant: 'default', message: (g) => `${g.name} is allowed to sign in again. Issue a new key for its admin afterwards.` },
    delete: { title: 'Delete gym', label: 'Delete', variant: 'danger', message: (g) => `${g.name} is hidden and everyone in it is signed out. The data is kept, not erased.` },
    key: { title: 'Issue a new key', label: 'Issue key', variant: 'default', message: (g) => `The admin of ${g.name} is signed out and any older key stops working.` },
  };

  return (
    <div className="min-h-screen bg-app text-white p-4 sm:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        <PageHeader
          title="Gyms"
          subtitle={who ? `Signed in as ${who}` : 'Platform control'}
          actions={
            <div className="flex gap-3">
              <LoadingButton icon={Plus} onClick={() => { setFormError(''); setCreating(true); }}>New gym</LoadingButton>
              <LoadingButton variant="secondary" icon={LogOut} onClick={signOut}>Sign out</LoadingButton>
            </div>
          }
        />

        {loadError && <ErrorAlert message={loadError} onRetry={load} />}

        {!gyms && !loadError && (
          <div className="space-y-3"><Skeleton className="h-16 w-full" /><Skeleton className="h-16 w-full" /></div>
        )}

        {gyms && gyms.length > 0 && (() => {
          const s = summarize(gyms);
          return (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3" id="super-summary">
              <Stat label="Gyms" value={s.total} />
              <Stat label="Active" value={s.active} />
              <Stat label="Deactivated" value={s.deactivated} />
              <Stat label="Members" value={s.members} hint="across all gyms" />
              <Stat label="Keys not used" value={s.waiting} hint="admin has not signed in" />
              <Stat label="Paid-until soon" value={s.expiring} hint={`within ${SOON_DAYS} days or past`} />
            </div>
          );
        })()}

        {gyms && gyms.length === 0 && (
          <EmptyState icon={KeyRound} title="No gyms yet" description="Create the first gym and its admin." actionLabel="New gym" onAction={() => setCreating(true)} />
        )}

        {gyms && gyms.length > 0 && (
          <Card padding="none">
            <div className="overflow-x-auto">
              <table className="w-full text-sm" id="gym-table">
                <thead>
                  <tr className="text-left text-xs text-zinc-500 border-b border-zinc-800">
                    <th className="px-4 py-3 font-medium">Gym</th>
                    <th className="px-4 py-3 font-medium">Code</th>
                    <th className="px-4 py-3 font-medium">Members</th>
                    <th className="px-4 py-3 font-medium">Paid until</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Admin session</th>
                    <th className="px-4 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {gyms.map((g) => (
                    <tr key={g.id} className="border-b border-zinc-800/60 last:border-0" data-gym={g.name}>
                      <td className="px-4 py-3">
                        <p className="font-medium">{g.name}</p>
                        <p className="text-xs text-zinc-500">{g.ownerName}{g.city ? ` · ${g.city}` : ''}</p>
                      </td>
                      <td className="px-4 py-3 font-mono text-zinc-300">{g.code}</td>
                      <td className="px-4 py-3 tabular-nums">{g.memberCount}</td>
                      <td className="px-4 py-3">
                        <button type="button" className="underline decoration-dotted text-zinc-300 hover:text-white tabular-nums"
                          onClick={() => { setPaidFor(g); setPaidValue(g.paidUntil ? new Date(g.paidUntil).toISOString().slice(0, 10) : ''); }}>
                          {dateLabel(g.paidUntil)}
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={g.status === 'active' ? 'success' : 'error'}>{g.status === 'active' ? 'Active' : 'Deactivated'}</Badge>
                      </td>
                      <td className="px-4 py-3">{keyBadge(g)}</td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-2 flex-wrap">
                          {g.status === 'active' && (
                            <LoadingButton size="sm" variant="secondary" onClick={() => setPending({ kind: 'key', gym: g })}>New key</LoadingButton>
                          )}
                          {g.status === 'active'
                            ? <LoadingButton size="sm" variant="secondary" onClick={() => setPending({ kind: 'deactivate', gym: g })}>Deactivate</LoadingButton>
                            : <LoadingButton size="sm" variant="secondary" onClick={() => setPending({ kind: 'reactivate', gym: g })}>Reactivate</LoadingButton>}
                          {g.id !== 'default-gym' && (
                            <LoadingButton size="sm" variant="danger" onClick={() => setPending({ kind: 'delete', gym: g })}>Delete</LoadingButton>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>

      <Modal isOpen={creating} onClose={() => setCreating(false)} title="New gym" description="Basic details for the gym and its admin." size="lg">
        <form onSubmit={create} className="space-y-4" id="new-gym-form">
          {formError && <div role="alert" className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">{formError}</div>}
          <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Gym</p>
          <Input label="Gym name" required value={form.gymName} onChange={set('gymName')} name="gymName" />
          <div className="grid sm:grid-cols-2 gap-4">
            <Input label="City" value={form.city} onChange={set('city')} name="city" />
            <Input label="Gym phone" value={form.gymPhone} onChange={set('gymPhone')} name="gymPhone" />
            <Input label="Gym email (optional)" type="email" value={form.gymEmail} onChange={set('gymEmail')} name="gymEmail" />
            <Select label="Plan" options={PLANS} value={form.plan} onChange={set('plan')} name="plan" />
            <Input label="Exact end date (optional)" type="date" value={form.paidUntil} onChange={set('paidUntil')} name="paidUntil" />
          </div>
          <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500 pt-2">Admin</p>
          <div className="grid sm:grid-cols-2 gap-4">
            <Input label="Full name" required value={form.adminName} onChange={set('adminName')} name="adminName" />
            <Input label="Login email" required type="email" value={form.adminEmail} onChange={set('adminEmail')} name="adminEmail" />
            <Input label="Mobile" value={form.adminPhone} onChange={set('adminPhone')} name="adminPhone" />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <LoadingButton type="button" variant="secondary" onClick={() => setCreating(false)}>Cancel</LoadingButton>
            <LoadingButton type="submit" loading={busy}>Create gym</LoadingButton>
          </div>
        </form>
      </Modal>

      <Modal isOpen={!!reveal} onClose={() => setReveal(null)} title={reveal?.title ?? ''} size="md">
        <div className="space-y-3" id="reveal-box">
          {reveal?.lines.map((l) => <CopyLine key={l.label} label={l.label} value={l.value} />)}
          <p className="text-sm text-amber-400 pt-1">{reveal?.note}</p>
          <div className="flex justify-end pt-2"><LoadingButton onClick={() => setReveal(null)}>I have saved these</LoadingButton></div>
        </div>
      </Modal>

      <Modal isOpen={!!paidFor} onClose={() => setPaidFor(null)} title="Paid until" description={paidFor?.name} size="sm">
        <div className="space-y-4">
          <Input label="Subscription paid until" type="date" value={paidValue} onChange={(e) => setPaidValue(e.target.value)} />
          <div className="flex gap-2">
            {[3, 6].map((n) => (
              <LoadingButton key={n} size="sm" variant="secondary" type="button"
                onClick={() => {
                  const today = new Date().toISOString().slice(0, 10);
                  const base = paidValue && paidValue > today ? paidValue : today;
                  setPaidValue(addMonthsYmd(base, n));
                }}>
                +{n} months
              </LoadingButton>
            ))}
          </div>
          <p className="text-xs text-zinc-500">
            After this date the gym is blocked and the admin&apos;s access key ends with it. A renewal moves the key too, so no new key is needed.
            With no date, a key lasts 15 days from first sign-in.
          </p>
          <div className="flex justify-end gap-3">
            <LoadingButton variant="secondary" onClick={() => setPaidFor(null)}>Cancel</LoadingButton>
            <LoadingButton loading={busy} onClick={savePaid}>Save</LoadingButton>
          </div>
        </div>
      </Modal>

      {pending && (
        <ConfirmDialog
          isOpen
          onClose={() => setPending(null)}
          onConfirm={confirm}
          title={confirmText[pending.kind].title}
          message={confirmText[pending.kind].message(pending.gym)}
          confirmText={confirmText[pending.kind].label}
          variant={confirmText[pending.kind].variant}
          loading={busy}
        />
      )}
    </div>
  );
}
