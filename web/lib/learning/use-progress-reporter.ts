'use client';

import { useCallback, useEffect, useRef } from 'react';
import { learningApi } from './api';

const SAVE_INTERVAL_MS = 30_000;
const MIN_POSITION_CHANGE_SECONDS = 5;
/** Slightly above the server's 90% rule so rounding never causes a rejection. */
const CLIENT_COMPLETION_THRESHOLD = 0.92;

type Options = {
    lessonId: string;
    initialPosition: number;
    initiallyCompleted: boolean;
    getToken: () => string | null;
    onCompleted: () => void;
};

/**
 * Reports playback position sparingly: at most every 30 s while playing, on
 * pause, on leaving the page, and once on completion. The server validates
 * every report; progress never affects course access.
 */
export function useProgressReporter({ lessonId, initialPosition, initiallyCompleted, getToken, onCompleted }: Options) {
    const lastSent = useRef({ position: initialPosition, at: 0 });
    const lastKnown = useRef(initialPosition);
    const completedSent = useRef(initiallyCompleted);
    const onCompletedRef = useRef(onCompleted);
    useEffect(() => {
        onCompletedRef.current = onCompleted;
    });

    const send = useCallback(
        (position: number, completed = false, keepalive = false) => {
            const token = getToken();
            if (!token || !Number.isFinite(position)) return;
            const positionSeconds = Math.max(0, Math.floor(position));
            lastSent.current = { position: positionSeconds, at: Date.now() };
            learningApi
                .saveProgress(token, lessonId, { positionSeconds, ...(completed ? { completed: true } : {}) }, keepalive)
                .then((saved) => {
                    if (saved?.completed) onCompletedRef.current();
                })
                .catch(() => {
                    // Progress is best-effort; allow completion to be retried.
                    if (completed) completedSent.current = false;
                });
        },
        [getToken, lessonId]
    );

    const markComplete = useCallback(
        (position: number) => {
            if (completedSent.current) return;
            completedSent.current = true;
            send(position, true);
        },
        [send]
    );

    const onTimeUpdate = useCallback(
        (position: number, duration: number) => {
            lastKnown.current = position;
            if (!completedSent.current && duration > 0 && position >= duration * CLIENT_COMPLETION_THRESHOLD) {
                markComplete(position);
                return;
            }
            const elapsed = Date.now() - lastSent.current.at;
            if (elapsed >= SAVE_INTERVAL_MS && Math.abs(position - lastSent.current.position) >= MIN_POSITION_CHANGE_SECONDS) {
                send(position);
            }
        },
        [markComplete, send]
    );

    const onPause = useCallback(
        (position: number) => {
            lastKnown.current = position;
            if (Math.abs(position - lastSent.current.position) >= 2) send(position);
        },
        [send]
    );

    const onEnded = useCallback(
        (position: number) => {
            lastKnown.current = position;
            if (!completedSent.current) markComplete(position);
            else send(position);
        },
        [markComplete, send]
    );

    useEffect(() => {
        const flush = () => {
            if (Math.abs(lastKnown.current - lastSent.current.position) >= 2) send(lastKnown.current, false, true);
        };
        const onVisibility = () => {
            if (document.visibilityState === 'hidden') flush();
        };
        window.addEventListener('pagehide', flush);
        document.addEventListener('visibilitychange', onVisibility);
        return () => {
            flush();
            window.removeEventListener('pagehide', flush);
            document.removeEventListener('visibilitychange', onVisibility);
        };
    }, [send]);

    return { onTimeUpdate, onPause, onEnded, markComplete, lastKnown };
}
