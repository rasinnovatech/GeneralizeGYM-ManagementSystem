'use client';

import { useState } from 'react';
import { Card, Input, LoadingButton, PageHeader } from '@/components/ui/SharedComponents';
import { useToast } from '@/components/ui/Toast';
import { authAPI, getErrorMessage } from '@/lib/api';

/** Members cannot edit their details (the admin does), only their password. */
export default function MemberProfilePage() {
  const toast = useToast();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await authAPI.changePassword(current, next);
      toast.success('Password changed');
      setCurrent('');
      setNext('');
    } catch (err) {
      toast.error('Could not change password', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-md space-y-6">
      <PageHeader title="Account" subtitle="To change your details or photo, ask the gym admin." />
      <Card>
        <form onSubmit={submit} className="space-y-4">
          <Input label="Current password" type="password" autoComplete="current-password" required value={current} onChange={e => setCurrent(e.target.value)} />
          <Input label="New password" type="password" autoComplete="new-password" required minLength={8} value={next} onChange={e => setNext(e.target.value)} />
          <LoadingButton type="submit" loading={saving}>Change password</LoadingButton>
        </form>
      </Card>
    </div>
  );
}
