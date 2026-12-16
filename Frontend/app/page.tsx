'use client';

import Link from 'next/link';
import {
    ArrowRight, UserPlus, Wallet, UserCheck, Bell, IdCard, BarChart3, ShieldCheck, LayoutDashboard, Users, ScanLine,
} from 'lucide-react';
import { useAuth, dashboardPathForRole } from '@/context/AuthContext';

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
    { n: '1', title: 'Admit', text: 'Front desk fills the admission form. The member gets an ID such as GYM-0001.' },
    { n: '2', title: 'Collect', text: 'Fee is recorded and the next due date moves forward one month.' },
    { n: '3', title: 'Remind', text: 'Two days before the due date a WhatsApp reminder appears for one-tap sending.' },
    { n: '4', title: 'Track', text: 'Admin watches members, revenue and trainers live from the dashboard.' },
];

export default function HomePage() {
    const { user, isAuthenticated, isLoading } = useAuth();
    const signedIn = !isLoading && isAuthenticated && user;

    return (
        <div className="min-h-screen bg-app text-white selection:bg-red-600/30">
            <section id="home" className="relative flex min-h-[88vh] items-center justify-center pt-28 pb-16">
                <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,#3c3c3c35_1px,transparent_1px),linear-gradient(to_bottom,#3c3c3c35_1px,transparent_1px)] bg-[size:24px_24px] [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_75%)]" />
                <div className="relative z-10 mx-auto max-w-4xl px-6 text-center">
                    <h1 className="text-4xl font-bold tracking-tight sm:text-6xl">
                        Run your gym <span className="text-red-500">without the paper register</span>
                    </h1>
                    <p className="mx-auto mt-6 max-w-2xl text-lg text-zinc-400">
                        Admissions, monthly fees, revenue, trainers and WhatsApp fee reminders in one simple system.
                    </p>

                    {signedIn ? (
                        <div className="mt-10 flex flex-col items-center gap-3">
                            <p className="text-zinc-400">Signed in as <span className="text-white">{user.fullName}</span></p>
                            <Link
                                href={dashboardPathForRole(user.role)}
                                className="inline-flex items-center gap-2 rounded-xl bg-red-700 px-8 py-4 font-bold hover:bg-red-800 transition-colors"
                            >
                                <LayoutDashboard size={20} />
                                {user.role === 'member' ? 'Open my card' : 'Open admin dashboard'}
                                <ArrowRight size={18} />
                            </Link>
                        </div>
                    ) : (
                        <div className="mt-10 grid gap-4 sm:grid-cols-2 max-w-2xl mx-auto text-left">
                            <Link href="/login?role=admin" className="group rounded-2xl border border-zinc-700 bg-zinc-800/60 p-6 hover:border-red-600 transition-colors">
                                <ShieldCheck className="text-red-500" size={28} />
                                <div className="mt-4 text-xl font-bold">Admin / Owner</div>
                                <p className="mt-1 text-sm text-zinc-400">Members, payments, trainers, revenue and reminders.</p>
                                <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-red-400 group-hover:gap-2 transition-all">
                                    Admin login <ArrowRight size={16} />
                                </span>
                            </Link>
                            <Link href="/login?role=member" className="group rounded-2xl border border-zinc-700 bg-zinc-800/60 p-6 hover:border-red-600 transition-colors">
                                <Users className="text-red-500" size={28} />
                                <div className="mt-4 text-xl font-bold">Member</div>
                                <p className="mt-1 text-sm text-zinc-400">See your card, trainer, due date and payment history.</p>
                                <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-red-400 group-hover:gap-2 transition-all">
                                    Member login <ArrowRight size={16} />
                                </span>
                            </Link>
                        </div>
                    )}
                </div>
            </section>

            <section id="features" className="mx-auto max-w-6xl px-6 py-20">
                <h2 className="text-3xl font-bold text-center">Everything the front desk needs</h2>
                <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                    {FEATURES.map(f => (
                        <div key={f.title} className="rounded-2xl border border-zinc-700 bg-zinc-800/50 p-5">
                            <f.icon className="text-red-500" size={24} />
                            <h3 className="mt-3 font-semibold">{f.title}</h3>
                            <p className="mt-1 text-sm text-zinc-400">{f.text}</p>
                        </div>
                    ))}
                </div>
            </section>

            <section id="how-it-works" className="mx-auto max-w-5xl px-6 pb-24">
                <h2 className="text-3xl font-bold text-center">How it works</h2>
                <ol className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                    {STEPS.map(s => (
                        <li key={s.n} className="rounded-2xl border border-zinc-700 p-5">
                            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-red-700 text-sm font-bold">{s.n}</span>
                            <h3 className="mt-3 font-semibold">{s.title}</h3>
                            <p className="mt-1 text-sm text-zinc-400">{s.text}</p>
                        </li>
                    ))}
                </ol>
            </section>

            <footer className="border-t border-zinc-800 py-8 text-center text-sm text-zinc-500">
                Gym Management System · Proof of concept
                <span aria-hidden="true"> · </span>
                <Link href="/super/login" className="text-zinc-600 hover:text-zinc-300 transition-colors">Team login</Link>
            </footer>
        </div>
    );
}
