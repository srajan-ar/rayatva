'use client';

import { useState } from 'react';
import { learningApi, type MyLesson } from '@/lib/learning/api';
import { useAuthedData } from '@/lib/learning/use-authed-data';
import { useProgressReporter } from '@/lib/learning/use-progress-reporter';
import { LoadingPanel, StatePanel } from './StatePanel';
import VideoPlayer from './VideoPlayer';

type Props = { lesson: MyLesson; onCompleted: () => void };

/** Fetches short-lived playback authorisation and reports progress. Mount with key={lesson.id}. */
export default function LessonVideo({ lesson, onCompleted }: Props) {
    const { state, reload, getToken } = useAuthedData(`playback:${lesson.id}`, (token, signal) =>
        learningApi.playback(token, lesson.id, signal)
    );
    const reporter = useProgressReporter({
        lessonId: lesson.id,
        initialPosition: lesson.progress?.completed ? 0 : (lesson.progress?.positionSeconds ?? 0),
        initiallyCompleted: lesson.progress?.completed ?? false,
        getToken,
        onCompleted,
    });
    const [resumeFrom, setResumeFrom] = useState(
        lesson.progress?.completed ? 0 : (lesson.progress?.positionSeconds ?? 0)
    );

    if (state.status === 'loading' || state.status === 'idle') {
        return (
            <div className="aspect-video border border-white/15 bg-black">
                <LoadingPanel label="Preparing secure playback" />
            </div>
        );
    }

    if (state.status === 'error') {
        const { status, message } = state.error;
        return (
            <StatePanel
                tone={status === 409 || status === 403 ? 'neutral' : 'error'}
                title={
                    status === 403
                        ? 'An active enrolment is required'
                        : status === 409
                          ? 'This video is not ready yet'
                          : 'Playback is unavailable'
                }
                action={status === 403 ? { label: 'My learning', href: '/learn' } : { label: 'Try again', onClick: reload }}
            >
                {message}
            </StatePanel>
        );
    }

    return (
        <VideoPlayer
            title={lesson.title}
            playback={state.data}
            startAt={resumeFrom}
            onTimeUpdate={reporter.onTimeUpdate}
            onPause={reporter.onPause}
            onEnded={reporter.onEnded}
            onAuthorizationExpired={() => {
                // Signed URL expired mid-lesson: resume where the student was.
                setResumeFrom(reporter.lastKnown.current);
                reload();
            }}
        />
    );
}
