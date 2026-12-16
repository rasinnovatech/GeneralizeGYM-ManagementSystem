'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Lock, Mail } from 'lucide-react';
import { getErrorMessage, platformAPI } from '@/lib/api';

export default function SuperLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError('');
    try {
      await platformAPI.login(email, password);
      router.replace('/super');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const field = 'w-full bg-zinc-800/80 border border-zinc-700 rounded-xl py-3 pl-10 pr-4 text-white placeholder-zinc-500 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600';

  return (
    <div className="min-h-screen bg-app text-white flex items-center justify-center p-6">
      <form onSubmit={submit} className="w-full max-w-sm space-y-5 bg-zinc-800/80 border border-zinc-700 p-8 rounded-2xl" id="super-login-form">
        <div>
          <h1 className="text-2xl font-bold">Platform sign in</h1>
          <p className="text-sm text-zinc-400 mt-1">Team access only.</p>
        </div>
        {error && <div role="alert" className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">{error}</div>}
        <label className="block space-y-2">
          <span className="text-sm font-medium text-zinc-300">Email</span>
          <span className="relative block">
            <Mail className="absolute left-3 top-3.5 text-zinc-500" size={18} />
            <input id="super-email" className={field} type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
          </span>
        </label>
        <label className="block space-y-2">
          <span className="text-sm font-medium text-zinc-300">Password</span>
          <span className="relative block">
            <Lock className="absolute left-3 top-3.5 text-zinc-500" size={18} />
            <input id="super-password" className={field} type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </span>
        </label>
        <button id="super-submit" type="submit" disabled={loading} className="w-full py-3 rounded-xl font-bold bg-blue-700 hover:bg-blue-800 disabled:opacity-60 flex items-center justify-center gap-2">
          {loading ? <Loader2 className="animate-spin" size={18} /> : 'Sign in'}
        </button>
      </form>
    </div>
  );
}
