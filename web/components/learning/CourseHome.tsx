'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import CourseOutline from '@/components/learning/CourseOutline';
import LearningPage from '@/components/learning/LearningPage';
import SessionGate from '@/components/learning/SessionGate';
import { buttonClass, LoadingPanel, StatePanel } from '@/components/learning/StatePanel';
import { learningApi } from '@/lib/learning/api';
import { flattenLessons, resumeLesson } from '@/lib/learning/outline';
import { useAuthedData } from '@/lib/learning/use-authed-data';

export default function CourseHomePage() {
    const { courseId } = useParams<{ courseId: string }>();
    const { session, state, reload } = useAuthedData(`course:${courseId}`, (token, signal) =>
        learningApi.myCourse(token, courseId, signal)
    );

    const course = state.status === 'ready' ? state.data : null;
    const lessons = course ? flattenLessons(course) : [];
    const completed = lessons.filter((lesson) => lesson.progress?.completed).length;
    const next = course ? resumeLesson(course) : null;

    return (
        <LearningPage wide eyebrow="My learning" title={course?.title ?? 'Course'} intro={course?.shortDescription}>
            <SessionGate session={session}>
                {state.status === 'loading' || state.status === 'idle' ? <LoadingPanel label="Loading course" /> : null}
                {state.status === 'error' ? (
                    <StatePanel
                        tone={state.error.status === 403 || state.error.status === 404 ? 'neutral' : 'error'}
                        title={
                            state.error.status === 403
                                ? 'You are not enrolled in this course'
                                : state.error.status === 404
                                  ? 'Course not found'
                                  : 'The course could not be loaded'
                        }
                        action={
                            state.error.status === 403 || state.error.status === 404
                                ? { label: 'My learning', href: '/learn' }
                                : { label: 'Try again', onClick: reload }
                        }
                    >
                        {state.error.message}
                    </StatePanel>
                ) : null}
                {course ? (
                    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_380px]">
                        <section>
                            <p className="text-[10px] uppercase tracking-[0.32em] text-white/45">
                                {completed} of {lessons.length} lessons completed
                            </p>
                            {next ? (
                                <Link href={`/learn/${course.id}/${next.id}`} className={buttonClass}>
                                    {completed === 0 ? 'Start first lesson' : `Continue: ${next.title}`}
                                </Link>
                            ) : (
                                <p className="mt-6 text-sm text-white/55">Lessons will appear here once they are published.</p>
                            )}
                            {course.description ? (
                                <p className="mt-10 whitespace-pre-line text-sm leading-7 text-white/60">{course.description}</p>
                            ) : null}
                        </section>
                        <aside className="border border-white/15 p-6">
                            <CourseOutline course={course} />
                        </aside>
                    </div>
                ) : null}
            </SessionGate>
        </LearningPage>
    );
}
