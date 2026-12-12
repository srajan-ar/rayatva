'use client';

import type { ReactNode } from 'react';
import SessionGate from '@/components/learning/SessionGate';
import { LoadingPanel, StatePanel } from '@/components/learning/StatePanel';
import { adminApi } from '@/lib/learning/api';
import { useAuthedData } from '@/lib/learning/use-authed-data';

/**
 * Shows admin screens only to users whose database role is ADMIN. This is a
 * convenience for the UI; every admin API call is authorised by the server.
 */
export default function AdminGate({ children }: { children: (getToken: () => string | null) => ReactNode }) {
    const { session, state, reload, getToken } = useAuthedData('profile', (token, signal) => adminApi.profile(token, signal));

    return (
        <SessionGate session={session}>
            {state.status === 'loading' || state.status === 'idle' ? <LoadingPanel label="Checking access" /> : null}
            {state.status === 'error' ? (
                <StatePanel tone="error" title="Access could not be checked" action={{ label: 'Try again', onClick: reload }}>
                    {state.error.message}
                </StatePanel>
            ) : null}
            {state.status === 'ready' && state.data.role !== 'ADMIN' ? (
                <StatePanel title="Administrator access required" action={{ label: 'My learning', href: '/learn' }}>
                    This area is only available to RAYATVA administrators.
                </StatePanel>
            ) : null}
            {state.status === 'ready' && state.data.role === 'ADMIN' ? children(getToken) : null}
        </SessionGate>
    );
}
