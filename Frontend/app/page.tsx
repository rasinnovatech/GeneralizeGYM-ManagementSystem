'use client';

import Link from 'next/link';
import dynamic from 'next/dynamic';
import {
    ArrowRight, UserPlus, Wallet, UserCheck, Bell, IdCard, BarChart3, ShieldCheck, LayoutDashboard, Users, ScanLine, Check,
} from 'lucide-react';
import { useAuth, dashboardPathForRole } from '@/context/AuthContext';
import { formatPKR } from '@/lib/format';

// The 3D scene loads after the page, only here, and only in the browser.
const GymScene = dynamic(() => import('@/components/three/GymScene'), { ssr: false });

const FEATURES = [
    { icon: UserPlus, title: 'Front-desk admission', text: 'Register a member in one form: name, father name, CNIC, mobile, address, trainer and first fee.' },
    { icon: Wallet, title: 'Fee collection', text: 'Record cash, JazzCash or Easypaisa payments, print receipts and track every rupee.' },
    { icon: BarChart3, title: 'Revenue & profit', text: 'Daily, monthly and total revenue, expenses and profit on one dashboard.' },
    { icon: UserCheck, title: 'Trainers', text: 'See each trainer and exactly which members are assigned to them.' },
    { icon: Bell, title: 'WhatsApp fee reminders', text: 'A reminder is ready 2 days before every due date. One tap opens WhatsApp with the message.' },
    { icon: IdCard, title: 'Digital member card', text: 'Members log in to see their card, QR code, due date and payment history.' },
    { icon: ScanLine, title: 'Daily check-in', text: 'Type or scan the Member ID at the door. Lapsed members are flagged instantly.' },
    { icon: ShieldCheck, title: 'Auto-lapse', text: 'Members who stay unpaid for 2 months are moved to inactive automatically.' },
];

const STEPS = [
    { n: '1', title: 'Admit', text: 'Front desk fills the admission form. The member gets a personal ID and a digital card with a QR code.' },
    { n: '2', title: 'Collect', text: 'Fee is recorded and the next due date moves forward one month.' },
    { n: '3', title: 'Remind', text: 'Two days before the due date a WhatsApp reminder appears for one-tap sending.' },
    { n: '4', title: 'Track', text: 'Admin watches members, revenue and trainers live from the dashboard.' },
];

/** Where the Subscribe buttons lead (a wa.me link, mailto: or contact page). Set NEXT_PUBLIC_CONTACT_URL to show them. */
const CONTACT_URL = process.env.NEXT_PUBLIC_CONTACT_URL?.trim() ?? '';

const INCLUDED = [
    'Member admission and records',
    'Fee collection with receipts',
    'WhatsApp fee reminders',
    'Trainers and daily check-in',
    'Digital member card',
    'Revenue and expense dashboard',
];

const PLANS = [
    { name: 'Free trial', price: 0, period: '15 days', note: 'Try every feature before you pay.', cta: 'Start free trial' },
    { name: '3 months', price: 15_000, period: '3 months', perMonth: 5_000, note: 'One price for the whole term.', cta: 'Subscribe' },
    { name: '6 months', price: 30_000, period: '6 months', perMonth: 5_000, note: 'One price for the whole term.', cta: 'Subscribe' },
];

export default function HomePage() {
    const { user, isAuthenticated, isLoading } = useAuth();
    const signedIn = !isLoading && isAuthenticated && user;

    return (
        <div className="relative min-h-screen bg-app text-white selection:bg-blue-600/30">
            <GymScene />
            <section id="home" className="relative z-10 flex min-h-[88vh] items-center pt-28 pb-16">
                <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(148,163,255,0.07)_1px,transparent_1px),linear-gradient(to_bottom,rgba(148,163,255,0.07)_1px,transparent_1px)] bg-[size:28px_28px] [mask-image:radial-gradient(ellipse_at_center,black_15%,transparent_72%)]" />
                <div className="relative z-10 mx-auto w-full max-w-6xl px-6 text-center lg:text-left">
                    <h1 className="text-4xl font-bold tracking-tight sm:text-6xl lg:max-w-2xl">
                        Run your gym <span className="text-gradient-blue">without the paper register</span>
                    </h1>
                    <p className="mx-auto mt-6 max-w-2xl text-lg text-zinc-300 lg:mx-0 lg:max-w-xl">
                        Admissions, monthly fees, revenue, trainers and WhatsApp fee reminders in one simple system.
                    </p>

                    {signedIn ? (
                        <div className="mt-10 flex flex-col items-center gap-3 lg:items-start">
                            <p className="text-zinc-400">Signed in as <span className="text-white">{user.fullName}</span></p>
                            <Link
                                href={dashboardPathForRole(user.role)}
                                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-8 py-4 font-bold shadow-lg shadow-blue-600/30 hover:bg-blue-500 transition-colors"
                            >
                                <LayoutDashboard size={20} />
                                {user.role === 'member' ? 'Open my card' : 'Open admin dashboard'}
                                <ArrowRight size={18} />
                            </Link>
                        </div>
                    ) : (
                        <div className="mt-10 grid gap-4 sm:grid-cols-2 max-w-2xl mx-auto lg:mx-0 text-left">
                            <Link href="/login?role=admin" className="group glass tilt-3d rounded-2xl p-6 hover:border-blue-400/60">
                                <ShieldCheck className="text-blue-500" size={28} />
                                <div className="mt-4 text-xl font-bold">Admin / Owner</div>
                                <p className="mt-1 text-sm text-zinc-400">Members, payments, trainers, revenue and reminders.</p>
                                <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-blue-400 group-hover:gap-2 transition-all">
                                    Admin login <ArrowRight size={16} />
                                </span>
                            </Link>
                            <Link href="/login?role=member" className="group glass tilt-3d rounded-2xl p-6 hover:border-blue-400/60">
                                <Users className="text-blue-500" size={28} />
                                <div className="mt-4 text-xl font-bold">Member</div>
                                <p className="mt-1 text-sm text-zinc-400">See your card, trainer, due date and payment history.</p>
                                <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-blue-400 group-hover:gap-2 transition-all">
                                    Member login <ArrowRight size={16} />
                                </span>
                            </Link>
                        </div>
                    )}
                </div>
            </section>

            <section id="features" className="relative z-10 mx-auto max-w-6xl px-6 py-24">
                <h2 className="text-3xl font-bold text-center lg:text-right">Everything the front desk needs</h2>
                <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                    {FEATURES.map(f => (
                        <div key={f.title} className="glass tilt-3d rounded-2xl p-5">
                            <span className="grid h-11 w-11 place-items-center rounded-xl bg-blue-500/15 text-blue-300"><f.icon size={22} /></span>
                            <h3 className="mt-3 font-semibold">{f.title}</h3>
                            <p className="mt-1 text-sm text-zinc-300">{f.text}</p>
                        </div>
                    ))}
                </div>
            </section>

            <section id="how-it-works" className="relative z-10 mx-auto max-w-5xl px-6 pb-28 pt-10">
                <h2 className="text-3xl font-bold text-center lg:text-left">How it works</h2>
                <ol className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                    {STEPS.map(s => (
                        <li key={s.n} className="glass tilt-3d rounded-2xl p-5">
                            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 text-sm font-bold shadow-md shadow-blue-600/30">{s.n}</span>
                            <h3 className="mt-3 font-semibold">{s.title}</h3>
                            <p className="mt-1 text-sm text-zinc-300">{s.text}</p>
                        </li>
                    ))}
                </ol>
            </section>

            <section id="pricing" className="relative z-10 mx-auto max-w-5xl px-6 pb-28 pt-10">
                <h2 className="text-3xl font-bold text-center">Simple pricing</h2>
                <p className="mx-auto mt-3 max-w-xl text-center text-zinc-300">Every plan includes every feature. Pick how long you want to run it.</p>
                <div className="mt-12 grid gap-5 md:grid-cols-3">
                    {PLANS.map(plan => (
                        <div key={plan.name} className="glass tilt-3d flex flex-col rounded-2xl p-6">
                            <h3 className="text-lg font-semibold">{plan.name}</h3>
                            <p className="mt-4 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                                <span className="whitespace-nowrap text-3xl font-bold tabular-nums sm:text-4xl">{plan.price === 0 ? 'Free' : formatPKR(plan.price)}</span>
                                <span className="basis-full text-sm text-zinc-400">for {plan.period}</span>
                            </p>
                            <p className="mt-1 min-h-5 text-sm text-zinc-400 tabular-nums">
                                {plan.perMonth ? `${formatPKR(plan.perMonth)} per month` : 'No payment needed'}
                            </p>
                            <p className="mt-3 text-sm text-zinc-300">{plan.note}</p>
                            <ul className="mt-5 space-y-2 text-sm text-zinc-300">
                                {INCLUDED.map(item => (
                                    <li key={item} className="flex items-start gap-2">
                                        <Check size={16} className="mt-0.5 shrink-0 text-blue-400" aria-hidden="true" />
                                        <span>{item}</span>
                                    </li>
                                ))}
                            </ul>
                            {CONTACT_URL && (
                                <a
                                    href={CONTACT_URL}
                                    className="mt-6 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold hover:bg-blue-500 transition-colors"
                                >
                                    {plan.cta} <ArrowRight size={16} />
                                </a>
                            )}
                        </div>
                    ))}
                </div>
                <p className="mt-8 text-center text-sm text-zinc-400">
                    To start, contact our team. We set up your gym account and send your admin login.
                </p>
            </section>

            <footer className="relative z-10 border-t border-white/10 py-8 text-center text-sm text-zinc-400">
                Gym Management System
                <span aria-hidden="true"> · </span>
                <Link href="/super/login" className="text-zinc-500 hover:text-zinc-200 transition-colors">Team login</Link>
            </footer>
        </div>
    );
}
