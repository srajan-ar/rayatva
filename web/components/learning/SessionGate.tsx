'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import type { SessionState } from '@/lib/learning/use-session';
import { LoadingPanel, StatePanel } from './StatePanel';

/** Renders children only for a signed-in user; otherwise the right prompt. */
export default function SessionGate({ session, children }: { session: SessionState; children: ReactNode }) {
    const pathname = usePathname();

    if (session.status === 'loading') return <LoadingPanel label="Checking your session" />;
    if (session.status === 'unconfigured') {
        return (
            <StatePanel title="Student sign-in is not available yet">
                Online student accounts are being set up. Please contact RAYATVA for course access in the meantime.
            </StatePanel>
        );
    }
    if (session.status === 'signed-out') {
        return (
            <StatePanel
                title="Sign in to continue"
                action={{ label: 'Sign in', href: `/login?next=${encodeURIComponent(pathname)}` }}
            >
                Your courses and progress are available after you sign in to your RAYATVA account.
            </StatePanel>
        );
    }
    return <>{children}</>;
}
