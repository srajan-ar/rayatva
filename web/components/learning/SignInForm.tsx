'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { safeNextPath } from '@/lib/learning/format';
import { getSupabase } from '@/lib/learning/supabase';
import { useSession } from '@/lib/learning/use-session';
import { buttonClass, StatePanel } from './StatePanel';

const inputClass =
    'mt-2 w-full border border-white/15 bg-transparent px-4 py-3 text-sm text-[#f4eee8] outline-none transition placeholder:text-white/25 focus:border-[#f15a24]';

export default function SignInForm() {
    const router = useRouter();
    const params = useSearchParams();
    const next = safeNextPath(params.get('next'));
    const session = useSession();
    const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');

    if (session.status === 'unconfigured') {
        return (
            <StatePanel title="Student sign-in is not available yet">
                Online student accounts are being set up. Please contact RAYATVA for course access in the meantime.
            </StatePanel>
        );
    }

    if (session.status === 'signed-in') {
        return (
            <StatePanel title="You are signed in" action={{ label: 'Go to my learning', href: next }}>
                Signed in as {session.session.user.email}.
            </StatePanel>
        );
    }

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const supabase = getSupabase();
        const form = event.currentTarget;
        if (!supabase || busy || !form.reportValidity()) return;

        const data = new FormData(form);
        const email = String(data.get('email') ?? '').trim();
        const password = String(data.get('password') ?? '');

        setBusy(true);
        setError('');
        setNotice('');
        try {
            if (mode === 'sign-in') {
                const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
                if (signInError) throw signInError;
                router.replace(next);
            } else {
                const { data: signUp, error: signUpError } = await supabase.auth.signUp({
                    email,
                    password,
                    options: { emailRedirectTo: `${window.location.origin}/login` },
                });
                if (signUpError) throw signUpError;
                if (signUp.session) {
                    router.replace(next);
                } else {
                    setNotice('Check your inbox to confirm your email address, then sign in.');
                    setMode('sign-in');
                }
            }
        } catch {
            setError(
                mode === 'sign-in'
                    ? 'Sign-in failed. Check your email and password and try again.'
                    : 'We could not create your account. Please try again.'
            );
        } finally {
            setBusy(false);
        }
    }

    return (
        <form onSubmit={handleSubmit} className="max-w-md border border-white/15 bg-white/[0.02] p-6 sm:p-8" noValidate={false}>
            <div className="flex gap-6 border-b border-white/10 pb-4 text-[11px] uppercase tracking-[0.24em]" role="tablist">
                {(['sign-in', 'sign-up'] as const).map((value) => (
                    <button
                        key={value}
                        type="button"
                        role="tab"
                        aria-selected={mode === value}
                        onClick={() => {
                            setMode(value);
                            setError('');
                        }}
                        className={mode === value ? 'text-[#f15a24]' : 'text-white/45 hover:text-white/80'}
                    >
                        {value === 'sign-in' ? 'Sign in' : 'Create account'}
                    </button>
                ))}
            </div>

            <label className="mt-6 block text-[10px] uppercase tracking-[0.28em] text-white/50">
                Email
                <input name="email" type="email" autoComplete="email" required maxLength={254} className={inputClass} />
            </label>
            <label className="mt-5 block text-[10px] uppercase tracking-[0.28em] text-white/50">
                Password
                <input
                    name="password"
                    type="password"
                    required
                    minLength={mode === 'sign-up' ? 8 : 1}
                    maxLength={128}
                    autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'}
                    className={inputClass}
                />
            </label>

            {error ? <p role="alert" className="mt-5 text-sm text-[#f15a24]">{error}</p> : null}
            {notice ? <p role="status" className="mt-5 text-sm text-white/70">{notice}</p> : null}

            <button type="submit" disabled={busy || session.status === 'loading'} className={buttonClass}>
                {busy ? 'Please wait…' : mode === 'sign-in' ? 'Sign in' : 'Create account'}
            </button>
        </form>
    );
}
