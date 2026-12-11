'use client';

import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { getSupabase } from './supabase';

export type SessionState =
    | { status: 'loading'; session: null }
    | { status: 'unconfigured'; session: null }
    | { status: 'signed-out'; session: null }
    | { status: 'signed-in'; session: Session };

export function useSession(): SessionState {
    const [state, setState] = useState<SessionState>(() =>
        getSupabase() ? { status: 'loading', session: null } : { status: 'unconfigured', session: null }
    );

    useEffect(() => {
        const supabase = getSupabase();
        if (!supabase) return;

        let active = true;
        const apply = (session: Session | null) => {
            if (!active) return;
            setState(session ? { status: 'signed-in', session } : { status: 'signed-out', session: null });
        };

        supabase.auth.getSession().then(({ data }) => apply(data.session));
        const { data } = supabase.auth.onAuthStateChange((_event, session) => apply(session));
        return () => {
            active = false;
            data.subscription.unsubscribe();
        };
    }, []);

    return state;
}

export async function signOut() {
    await getSupabase()?.auth.signOut();
}
