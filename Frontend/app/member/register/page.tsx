import { redirect } from 'next/navigation';

/** Self-registration is disabled in this version: members are admitted at the front desk. */
export default function RegisterPage() {
    redirect('/login?role=member');
}
