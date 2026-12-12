'use client';

import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Upload } from 'tus-js-client';
import { ghostButtonClass } from '@/components/learning/StatePanel';
import { adminApi, describeError, type VideoStatus } from '@/lib/learning/api';
import { formatBytes, MAX_VIDEO_BYTES, videoContentType } from '@/lib/learning/video-file';

/** Cloudflare requires tus chunks to be multiples of 256 KiB; 50 MiB is its recommendation. */
const CHUNK_SIZE = 50 * 1024 * 1024;
const POLL_INTERVAL_MS = 10_000;
const POLL_LIMIT = 180; // ~30 minutes

type Phase =
    | { kind: 'idle' }
    | { kind: 'preparing' }
    | { kind: 'uploading'; percent: number }
    | { kind: 'processing'; videoId: string; status: VideoStatus }
    | { kind: 'done'; status: VideoStatus; errorCode?: string | null }
    | { kind: 'error'; message: string };

type Props = { lessonId: string; getToken: () => string | null; onFinished: () => void };

/**
 * Uploads a lesson video straight from the browser to Cloudflare with a
 * resumable tus upload. The backend only issues a one-time upload URL; the
 * file never passes through the API server.
 */
export default function VideoUploader({ lessonId, getToken, onFinished }: Props) {
    const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
    const uploadRef = useRef<Upload | null>(null);
    const onFinishedRef = useRef(onFinished);
    useEffect(() => {
        onFinishedRef.current = onFinished;
    });

    // Stop any running upload when the component goes away.
    useEffect(() => () => void uploadRef.current?.abort(), []);

    const processingVideoId = phase.kind === 'processing' ? phase.videoId : null;
    useEffect(() => {
        if (!processingVideoId) return;
        let polls = 0;
        const timer = window.setInterval(async () => {
            const token = getToken();
            if (!token) return;
            polls += 1;
            try {
                const video = await adminApi.video(token, processingVideoId, true);
                if (video.status === 'READY' || video.status === 'FAILED' || video.status === 'DELETED') {
                    window.clearInterval(timer);
                    setPhase({ kind: 'done', status: video.status, errorCode: video.errorCode });
                    onFinishedRef.current();
                } else {
                    setPhase({ kind: 'processing', videoId: processingVideoId, status: video.status });
                }
            } catch {
                // Transient: keep polling until the limit.
            }
            if (polls >= POLL_LIMIT) {
                window.clearInterval(timer);
                setPhase({ kind: 'error', message: 'Still processing. Refresh the page later to check the status.' });
            }
        }, POLL_INTERVAL_MS);
        return () => window.clearInterval(timer);
    }, [processingVideoId, getToken]);

    async function handleFile(event: ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;

        const contentType = videoContentType(file);
        if (!contentType) {
            setPhase({ kind: 'error', message: 'Choose a video file (MP4, MOV, MKV, WebM, AVI…).' });
            return;
        }
        if (file.size > MAX_VIDEO_BYTES) {
            setPhase({ kind: 'error', message: 'Videos must be 30 GB or smaller.' });
            return;
        }
        const token = getToken();
        if (!token) return;

        setPhase({ kind: 'preparing' });
        let session;
        try {
            session = await adminApi.createUpload(token, lessonId, {
                method: 'TUS',
                uploadLengthBytes: file.size,
                contentType,
                fileName: file.name.slice(0, 200),
            });
        } catch (error) {
            setPhase({ kind: 'error', message: describeError(error) });
            return;
        }

        const upload = new Upload(file, {
            uploadUrl: session.uploadUrl,
            uploadSize: file.size,
            chunkSize: CHUNK_SIZE,
            retryDelays: [0, 3000, 10000, 30000],
            storeFingerprintForResuming: false,
            onProgress: (sent, total) => setPhase({ kind: 'uploading', percent: total ? Math.floor((sent / total) * 100) : 0 }),
            onError: () =>
                setPhase({ kind: 'error', message: 'The upload failed. Check your connection and try again with a new upload.' }),
            onSuccess: () => setPhase({ kind: 'processing', videoId: session.videoAssetId, status: 'PROCESSING' }),
        });
        uploadRef.current = upload;
        setPhase({ kind: 'uploading', percent: 0 });
        upload.start();
    }

    const busy = phase.kind === 'preparing' || phase.kind === 'uploading' || phase.kind === 'processing';

    return (
        <div className="mt-3">
            <label className={`${ghostButtonClass} cursor-pointer ${busy ? 'pointer-events-none opacity-40' : ''}`}>
                <input type="file" accept="video/*,.mkv,.mov,.ts" className="sr-only" onChange={handleFile} disabled={busy} />
                Upload video
            </label>
            <div aria-live="polite" className="mt-2 text-[11px] uppercase tracking-[0.18em] text-white/55">
                {phase.kind === 'preparing' ? 'Preparing secure upload…' : null}
                {phase.kind === 'uploading' ? (
                    <div>
                        <div className="h-1 w-full max-w-xs bg-white/10" role="progressbar" aria-label="Upload progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={phase.percent}>
                            <div className="h-full bg-[#f15a24]" style={{ width: `${phase.percent}%` }} />
                        </div>
                        <p className="mt-1">Uploading {phase.percent}% · keep this page open</p>
                    </div>
                ) : null}
                {phase.kind === 'processing' ? `Uploaded · Cloudflare is processing (${phase.status.toLowerCase()})…` : null}
                {phase.kind === 'done' ? (
                    phase.status === 'READY' ? 'Video ready' : `Processing failed${phase.errorCode ? ` (${phase.errorCode})` : ''}`
                ) : null}
                {phase.kind === 'error' ? <span className="text-[#f15a24]">{phase.message}</span> : null}
            </div>
            <p className="mt-1 text-[10px] text-white/30">Max {formatBytes(MAX_VIDEO_BYTES)} · resumable upload direct to Cloudflare</p>
        </div>
    );
}
