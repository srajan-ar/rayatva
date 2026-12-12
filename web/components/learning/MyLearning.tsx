'use client';

import Link from 'next/link';
import { adminApi, learningApi } from '@/lib/learning/api';
import { signOut } from '@/lib/learning/use-session';
import { useAuthedData } from '@/lib/learning/use-authed-data';
import CourseCard from './CourseCard';
import SessionGate from './SessionGate';
import { ghostButtonClass, LoadingPanel, StatePanel } from './StatePanel';

export default function MyLearning() {
    const { session, state, reload } = useAuthedData('my-courses', (token, signal) => learningApi.myCourses(token, signal));
    const profile = useAuthedData('profile', (token, signal) => adminApi.profile(token, signal));
    const isAdmin = profile.state.status === 'ready' && profile.state.data.role === 'ADMIN';

    return (
        <SessionGate session={session}>
            <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
                <p className="text-[10px] uppercase tracking-[0.32em] text-white/45">
                    {session.status === 'signed-in' ? session.session.user.email : ''}
                </p>
                <div className="flex flex-wrap gap-3">
                    {isAdmin ? (
                        <Link href="/admin/courses" className={ghostButtonClass}>
                            Course studio
                        </Link>
                    ) : null}
                    <button type="button" className={ghostButtonClass} onClick={() => void signOut()}>
                        Sign out
                    </button>
                </div>
            </div>

            {state.status === 'loading' || state.status === 'idle' ? <LoadingPanel label="Loading your courses" /> : null}
            {state.status === 'error' ? (
                <StatePanel tone="error" title="Your courses could not be loaded" action={{ label: 'Try again', onClick: reload }}>
                    {state.error.message}
                </StatePanel>
            ) : null}
            {state.status === 'ready' && state.data.length === 0 ? (
                <StatePanel title="No active courses yet" action={{ label: 'Explore courses', href: '/courses' }}>
                    Courses appear here once your enrolment has been confirmed.
                </StatePanel>
            ) : null}
            {state.status === 'ready' && state.data.length > 0 ? (
                <ul className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
                    {state.data.map((course, index) => {
                        const percent = course.lessonCount ? Math.round((course.completedLessonCount / course.lessonCount) * 100) : 0;
                        return (
                            <li key={course.id} className="flex">
                                <CourseCard
                                    href={`/learn/${course.id}`}
                                    index={index}
                                    title={course.title}
                                    description={course.shortDescription}
                                    thumbnailUrl={course.thumbnailUrl}
                                    meta={[
                                        `${course.completedLessonCount}/${course.lessonCount} lessons`,
                                        ...(course.expiresAt ? [`Access until ${new Date(course.expiresAt).toLocaleDateString()}`] : []),
                                    ]}
                                    footer={
                                        <div>
                                            <div
                                                className="h-1 w-full bg-white/10"
                                                role="progressbar"
                                                aria-label={`${course.title} progress`}
                                                aria-valuemin={0}
                                                aria-valuemax={100}
                                                aria-valuenow={percent}
                                            >
                                                <div className="h-full bg-[#f15a24]" style={{ width: `${percent}%` }} />
                                            </div>
                                            <p className="mt-3 text-[11px] uppercase tracking-[0.2em] text-[#f15a24]">
                                                {percent === 0 ? 'Start learning →' : percent === 100 ? 'Review course →' : 'Continue →'}
                                            </p>
                                        </div>
                                    }
                                />
                            </li>
                        );
                    })}
                </ul>
            ) : null}
        </SessionGate>
    );
}
