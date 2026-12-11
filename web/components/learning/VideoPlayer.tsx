'use client';

import { useEffect, useRef, useState } from 'react';
import type { LessonPlayback } from '@/lib/learning/api';
import { ghostButtonClass } from './StatePanel';

type Props = {
    title: string;
    playback: LessonPlayback;
    /** Saved position to resume from, in seconds. */
    startAt: number;
    onTimeUpdate: (positionSeconds: number, durationSeconds: number) => void;
    onPause: (positionSeconds: number) => void;
    onEnded: (positionSeconds: number) => void;
    /** Called when the signed URL has expired or was refused; the parent fetches a new one. */
    onAuthorizationExpired: () => void;
};

type PlayerState = { key: string; status: 'ready' } | { key: string; status: 'error'; message: string };

/**
 * Plays a signed Cloudflare Stream HLS URL with the browser's own controls.
 * Safari/iOS play HLS natively; other browsers use hls.js. Never autoplays.
 */
export default function VideoPlayer({
    title,
    playback,
    startAt,
    onTimeUpdate,
    onPause,
    onEnded,
    onAuthorizationExpired,
}: Props) {
    const videoRef = useRef<HTMLVideoElement>(null);
    const [attempt, setAttempt] = useState(0);
    const sourceKey = `${playback.hlsUrl}#${attempt}`;
    const [result, setResult] = useState<PlayerState | null>(null);
    const state = result && result.key === sourceKey ? result : ({ status: 'loading' } as const);

    // Keep the latest callbacks without re-initialising the player.
    const callbacks = useRef({ onTimeUpdate, onPause, onEnded, onAuthorizationExpired, startAt });
    useEffect(() => {
        callbacks.current = { onTimeUpdate, onPause, onEnded, onAuthorizationExpired, startAt };
    });

    useEffect(() => {
        const video = videoRef.current;
        if (!video) return;

        let destroyed = false;
        let hls: import('hls.js').default | null = null;
        let resumeApplied = false;

        const fail = (message: string) => {
            if (!destroyed) setResult({ key: sourceKey, status: 'error', message });
        };

        const handleLoadedMetadata = () => {
            const resumeAt = callbacks.current.startAt;
            if (!resumeApplied && resumeAt > 5 && resumeAt < video.duration - 5) {
                video.currentTime = resumeAt;
            }
            resumeApplied = true;
            setResult({ key: sourceKey, status: 'ready' });
        };
        const handleTimeUpdate = () => callbacks.current.onTimeUpdate(video.currentTime, video.duration);
        const handlePause = () => {
            if (!video.ended) callbacks.current.onPause(video.currentTime);
        };
        const handleEnded = () => callbacks.current.onEnded(video.duration || video.currentTime);
        const handleNativeError = () => {
            if (!hls) fail('This video could not be played. Please try again.');
        };

        video.addEventListener('loadedmetadata', handleLoadedMetadata);
        video.addEventListener('timeupdate', handleTimeUpdate);
        video.addEventListener('pause', handlePause);
        video.addEventListener('ended', handleEnded);
        video.addEventListener('error', handleNativeError);

        if (video.canPlayType('application/vnd.apple.mpegurl')) {
            video.src = playback.hlsUrl;
        } else {
            import('hls.js')
                .then(({ default: Hls }) => {
                    if (destroyed) return;
                    if (!Hls.isSupported()) {
                        fail('Your browser cannot play this video. Please try an up-to-date browser.');
                        return;
                    }
                    const instance = new Hls({ enableWorker: true });
                    hls = instance;
                    let networkRetries = 0;
                    instance.on(Hls.Events.ERROR, (_event, data) => {
                        if (!data.fatal) return;
                        const code = data.response?.code;
                        if (code === 401 || code === 403) {
                            instance.destroy();
                            callbacks.current.onAuthorizationExpired();
                        } else if (data.type === Hls.ErrorTypes.NETWORK_ERROR && networkRetries < 2) {
                            networkRetries += 1;
                            instance.startLoad();
                        } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
                            instance.recoverMediaError();
                        } else {
                            instance.destroy();
                            fail('The video stopped unexpectedly. Please check your connection and try again.');
                        }
                    });
                    instance.loadSource(playback.hlsUrl);
                    instance.attachMedia(video);
                })
                .catch(() => fail('The video player could not be loaded. Please refresh the page.'));
        }

        return () => {
            destroyed = true;
            video.removeEventListener('loadedmetadata', handleLoadedMetadata);
            video.removeEventListener('timeupdate', handleTimeUpdate);
            video.removeEventListener('pause', handlePause);
            video.removeEventListener('ended', handleEnded);
            video.removeEventListener('error', handleNativeError);
            hls?.destroy();
            video.removeAttribute('src');
            video.load();
        };
    }, [playback.hlsUrl, sourceKey]);

    return (
        <div className="relative aspect-video w-full overflow-hidden border border-white/15 bg-black">
            <video
                ref={videoRef}
                className="h-full w-full bg-black"
                controls
                playsInline
                preload="metadata"
                poster={playback.thumbnailUrl}
                aria-label={`Lesson video: ${title}`}
                controlsList="nodownload"
            />
            {state.status === 'loading' ? (
                <div role="status" aria-live="polite" className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/50">
                    <span className="flex items-center gap-3 text-[10px] uppercase tracking-[0.32em] text-white/70">
                        <span aria-hidden="true" className="h-2 w-2 animate-pulse rounded-full bg-[#f15a24]" />
                        Loading video…
                    </span>
                </div>
            ) : null}
            {state.status === 'error' ? (
                <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/85 p-6 text-center">
                    <p className="max-w-md text-sm leading-6 text-white/75">{state.message}</p>
                    <button type="button" className={ghostButtonClass} onClick={() => setAttempt((value) => value + 1)}>
                        Try again
                    </button>
                </div>
            ) : null}
        </div>
    );
}
