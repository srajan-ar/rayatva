'use client';

import { useEffect, useState } from 'react';
import { ApiError, learningApi, type CourseSummary } from '@/lib/learning/api';
import { formatDuration, formatPrice } from '@/lib/learning/format';
import CourseCard from './CourseCard';
import { LoadingPanel, StatePanel } from './StatePanel';

type State = { status: 'ready'; courses: CourseSummary[] } | { status: 'error'; message: string };

export default function CourseCatalogue() {
    const [attempt, setAttempt] = useState(0);
    const [result, setResult] = useState<(State & { attempt: number }) | null>(null);

    useEffect(() => {
        const controller = new AbortController();
        learningApi.listCourses(controller.signal).then(
            (courses) => setResult({ status: 'ready', courses, attempt }),
            (error: unknown) => {
                if (controller.signal.aborted) return;
                setResult({
                    status: 'error',
                    message: error instanceof ApiError ? error.message : 'Unable to load courses.',
                    attempt,
                });
            }
        );
        return () => controller.abort();
    }, [attempt]);

    if (!result || result.attempt !== attempt) return <LoadingPanel label="Loading courses" />;

    if (result.status === 'error') {
        return (
            <StatePanel tone="error" title="Courses could not be loaded" action={{ label: 'Try again', onClick: () => setAttempt((n) => n + 1) }}>
                {result.message}
            </StatePanel>
        );
    }

    if (result.courses.length === 0) {
        return (
            <StatePanel title="New courses are on their way">
                The RAYATVA learning collection is being prepared. Check back soon.
            </StatePanel>
        );
    }

    return (
        <ul className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            {result.courses.map((course, index) => {
                const duration = formatDuration(course.totalDurationSeconds);
                return (
                    <li key={course.id} className="flex">
                        <CourseCard
                            href={`/courses/${course.slug}`}
                            index={index}
                            title={course.title}
                            description={course.shortDescription}
                            thumbnailUrl={course.thumbnailUrl}
                            meta={[`${course.lessonCount} lessons`, ...(duration ? [duration] : [])]}
                            footer={
                                <div className="flex items-center justify-between border-t border-white/10 pt-4 text-[11px] uppercase tracking-[0.2em]">
                                    <span className="text-white/70">{formatPrice(course.price)}</span>
                                    <span className="text-[#f15a24]">View course →</span>
                                </div>
                            }
                        />
                    </li>
                );
            })}
        </ul>
    );
}
