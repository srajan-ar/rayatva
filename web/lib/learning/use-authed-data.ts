'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from './api';
import { useSession, type SessionState } from './use-session';

export type DataState<T> =
    | { status: 'idle' }
    | { status: 'loading' }
    | { status: 'ready'; data: T }
    | { status: 'error'; error: ApiError };

type Result<T> = { key: string; data?: T; error?: ApiError };

/**
 * Loads data for the signed-in user. The access token is read through a ref
 * so a background token refresh does not reload data (or restart a video).
 */
export function useAuthedData<T>(
    key: string | null,
    load: (token: string, signal: AbortSignal) => Promise<T>
): { session: SessionState; state: DataState<T>; reload: () => void; getToken: () => string | null } {
    const session = useSession();
    const token = session.status === 'signed-in' ? session.session.access_token : null;
    const tokenRef = useRef(token);
    const loadRef = useRef(load);
    useEffect(() => {
        tokenRef.current = token;
        loadRef.current = load;
    });

    const [nonce, setNonce] = useState(0);
    const [result, setResult] = useState<Result<T> | null>(null);
    const signedIn = token !== null;
    const requestKey = key && signedIn ? `${key}#${nonce}` : null;

    useEffect(() => {
        const currentToken = tokenRef.current;
        if (!requestKey || !currentToken) return;
        const controller = new AbortController();
        loadRef.current(currentToken, controller.signal).then(
            (data) => setResult({ key: requestKey, data }),
            (error: unknown) => {
                if (controller.signal.aborted) return;
                setResult({
                    key: requestKey,
                    error: error instanceof ApiError ? error : new ApiError(0, 'Something went wrong. Please try again.'),
                });
            }
        );
        return () => controller.abort();
    }, [requestKey]);

    const reload = useCallback(() => setNonce((value) => value + 1), []);
    const getToken = useCallback(() => tokenRef.current, []);

    let state: DataState<T>;
    if (!requestKey) state = { status: 'idle' };
    else if (!result || result.key !== requestKey) state = { status: 'loading' };
    else if (result.error) state = { status: 'error', error: result.error };
    else state = { status: 'ready', data: result.data as T };

    return { session, state, reload, getToken };
}
