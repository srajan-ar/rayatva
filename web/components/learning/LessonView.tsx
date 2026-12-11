'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import CourseOutline from '@/components/learning/CourseOutline';
import LessonVideo from '@/components/learning/LessonVideo';
import SessionGate from '@/components/learning/SessionGate';
import { buttonClass, ghostButtonClass, LoadingPanel, StatePanel } from '@/components/learning/StatePanel';
import { learningApi } from '@/lib/learning/api';
import { formatDuration } from '@/lib/learning/format';
import { flattenLessons } from '@/lib/learning/outline';
import { useAuthedData } from '@/lib/learning/use-authed-data';

export default function LessonPage() {
    const { courseId, lessonId } = useParams<{ courseId: string; lessonId: string }>();
    const { session, state, reload, getToken } = useAuthedData(`course:${courseId}`, (token, signal) =>
        learningApi.myCourse(token, courseId, signal)
    );
    const [completedNow, setCompletedNow] = useState<ReadonlySet<string>>(new Set());
    const [savingResource, setSavingResource] = useState(false);

    const course = state.status === 'ready' ? state.data : null;
    const lessons = course ? flattenLessons(course) : [];
    const index = lessons.findIndex((lesson) => lesson.id === lessonId);
    const lesson = index >= 0 ? lessons[index] : null;
    const previous = index > 0 ? lessons[index - 1] : null;
    const next = index >= 0 && index < lessons.length - 1 ? lessons[index + 1] : null;
    const completedCount = lessons.filter((item) => item.progress?.completed || completedNow.has(item.id)).length;
    const lessonCompleted = lesson ? Boolean(lesson.progress?.completed || completedNow.has(lesson.id)) : false;

    const markCompleted = (id: string) => setCompletedNow((current) => new Set(current).add(id));

    async function completeResourceLesson() {
        const token = getToken();
        if (!lesson || !token || savingResource) return;
        setSavingResource(true);
        try {
            await learningApi.saveProgress(token, lesson.id, { positionSeconds: 0, completed: true });
            markCompleted(lesson.id);
        } catch {
            // Leave the button available to retry.
        } finally {
            setSavingResource(false);
        }
    }

    return (
        <main className="relative isolate min-h-screen bg-[#080808] text-[#f4eee8] selection:bg-[#f15a24] selection:text-black">
            <div className="mx-auto max-w-[1600px] px-5 pb-24 pt-28 sm:px-9 lg:px-16 lg:pt-32">
                <SessionGate session={session}>
                    {state.status === 'loading' || state.status === 'idle' ? <LoadingPanel label="Loading lesson" /> : null}
                    {state.status === 'error' ? (
                        <StatePanel
                            tone={state.error.status === 403 || state.error.status === 404 ? 'neutral' : 'error'}
                            title={state.error.status === 403 ? 'You are not enrolled in this course' : 'The lesson could not be loaded'}
                            action={
                                state.error.status === 403 || state.error.status === 404
                                    ? { label: 'My learning', href: '/learn' }
                                    : { label: 'Try again', onClick: reload }
                            }
                        >
                            {state.error.message}
                        </StatePanel>
                    ) : null}
                    {course && !lesson ? (
                        <StatePanel title="Lesson not found" action={{ label: 'Back to course', href: `/learn/${course.id}` }}>
                            This lesson may have been moved or is not published.
                        </StatePanel>
                    ) : null}
                    {course && lesson ? (
                        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
                            <section aria-labelledby="lesson-title">
                                <nav aria-label="Breadcrumb" className="mb-4 text-[10px] uppercase tracking-[0.28em] text-white/45">
                                    <Link href="/learn" className="hover:text-[#f15a24]">My learning</Link>
                                    <span aria-hidden="true"> / </span>
                                    <Link href={`/learn/${course.id}`} className="hover:text-[#f15a24]">{course.title}</Link>
                                </nav>

                                {lesson.type === 'VIDEO' && lesson.videoReady ? (
                                    <LessonVideo key={lesson.id} lesson={lesson} onCompleted={() => markCompleted(lesson.id)} />
                                ) : lesson.type === 'VIDEO' ? (
                                    <StatePanel title="This video is being prepared">Check back shortly.</StatePanel>
                                ) : (
                                    <StatePanel title="Lesson resources">
                                        Resources for this lesson will be shared here.
                                    </StatePanel>
                                )}

                                <div className="mt-8 flex flex-wrap items-start justify-between gap-6 border-b border-white/15 pb-8">
                                    <div>
                                        <p className="font-mono text-[10px] uppercase text-[#f15a24]">
                                            {lesson.moduleTitle} · Lesson {index + 1} of {lessons.length}
                                        </p>
                                        <h1 id="lesson-title" className="mt-3 text-[clamp(1.6rem,3.4vw,3rem)] font-semibold uppercase leading-none tracking-[-0.05em]">
                                            {lesson.title}
                                        </h1>
                                        <p className="mt-3 text-[11px] uppercase tracking-[0.22em] text-white/45">
                                            {[formatDuration(lesson.durationSeconds), lessonCompleted ? 'Completed' : null].filter(Boolean).join(' · ')}
                                        </p>
                                    </div>
                                    {lesson.type === 'RESOURCE' && !lessonCompleted ? (
                                        <button type="button" className={buttonClass} onClick={completeResourceLesson} disabled={savingResource}>
                                            {savingResource ? 'Saving…' : 'Mark as complete'}
                                        </button>
                                    ) : null}
                                </div>

                                {lesson.description ? (
                                    <p className="mt-8 max-w-3xl whitespace-pre-line text-sm leading-7 text-white/65">{lesson.description}</p>
                                ) : null}

                                <div className="mt-10 flex flex-wrap justify-between gap-4">
                                    {previous ? (
                                        <Link href={`/learn/${course.id}/${previous.id}`} className={ghostButtonClass}>
                                            ← {previous.title}
                                        </Link>
                                    ) : <span />}
                                    {next ? (
                                        <Link href={`/learn/${course.id}/${next.id}`} className={ghostButtonClass}>
                                            {next.title} →
                                        </Link>
                                    ) : null}
                                </div>
                            </section>

                            <aside className="h-fit border border-white/15 p-6 lg:sticky lg:top-28">
                                <p className="text-[10px] uppercase tracking-[0.32em] text-white/45">
                                    {completedCount} / {lessons.length} completed
                                </p>
                                <div
                                    className="mb-6 mt-3 h-1 w-full bg-white/10"
                                    role="progressbar"
                                    aria-label="Course progress"
                                    aria-valuemin={0}
                                    aria-valuemax={lessons.length}
                                    aria-valuenow={completedCount}
                                >
                                    <div
                                        className="h-full bg-[#f15a24] transition-[width]"
                                        style={{ width: `${lessons.length ? (completedCount / lessons.length) * 100 : 0}%` }}
                                    />
                                </div>
                                <CourseOutline course={course} activeLessonId={lesson.id} completedOverrides={completedNow} />
                            </aside>
                        </div>
                    ) : null}
                </SessionGate>
            </div>
        </main>
    );
}
