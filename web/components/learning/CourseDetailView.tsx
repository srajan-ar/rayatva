'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import LearningPage from '@/components/learning/LearningPage';
import { buttonClass, ghostButtonClass, LoadingPanel, StatePanel } from '@/components/learning/StatePanel';
import { ApiError, learningApi, type CourseDetail } from '@/lib/learning/api';
import { formatDuration, formatPrice } from '@/lib/learning/format';

type Result = { slug: string; course?: CourseDetail; error?: ApiError };

export default function CourseDetailPage() {
    const { slug } = useParams<{ slug: string }>();
    const [result, setResult] = useState<Result | null>(null);

    useEffect(() => {
        const controller = new AbortController();
        learningApi.getCourse(slug, controller.signal).then(
            (course) => setResult({ slug, course }),
            (error: unknown) => {
                if (controller.signal.aborted) return;
                setResult({ slug, error: error instanceof ApiError ? error : new ApiError(0, 'Unable to load this course.') });
            }
        );
        return () => controller.abort();
    }, [slug]);

    const current = result?.slug === slug ? result : null;
    const course = current?.course;

    if (!current || (!course && !current.error)) {
        return (
            <LearningPage eyebrow="Course" title="Loading">
                <LoadingPanel label="Loading course" />
            </LearningPage>
        );
    }

    if (!course) {
        const notFound = current.error?.status === 404;
        return (
            <LearningPage eyebrow="Course" title={notFound ? 'Course not found' : 'Something went wrong'}>
                <StatePanel tone={notFound ? 'neutral' : 'error'} title={notFound ? 'This course is not available' : 'The course could not be loaded'} action={{ label: 'All courses', href: '/courses' }}>
                    {notFound ? 'It may not be published yet.' : current.error?.message}
                </StatePanel>
            </LearningPage>
        );
    }

    const lessons = course.modules.flatMap((module) => module.lessons);
    const totalDuration = formatDuration(lessons.reduce((sum, lesson) => sum + (lesson.durationSeconds ?? 0), 0));

    return (
        <LearningPage eyebrow="Course" title={course.title} intro={course.shortDescription}>
            <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_340px]">
                <section aria-labelledby="curriculum-heading">
                    {course.description ? (
                        <p className="mb-10 whitespace-pre-line text-sm leading-7 text-white/65">{course.description}</p>
                    ) : null}
                    <h2 id="curriculum-heading" className="text-[10px] font-semibold uppercase tracking-[0.42em] text-white/45">
                        Curriculum
                    </h2>
                    {course.modules.length === 0 ? (
                        <p className="mt-6 text-sm text-white/50">The curriculum will be published soon.</p>
                    ) : (
                        <ol className="mt-6 space-y-6">
                            {course.modules.map((module, moduleIndex) => (
                                <li key={module.id} className="border border-white/15">
                                    <div className="border-b border-white/10 p-5">
                                        <p className="font-mono text-[10px] text-[#f15a24]">MODULE {String(moduleIndex + 1).padStart(2, '0')}</p>
                                        <h3 className="mt-2 text-lg font-semibold uppercase tracking-[-0.02em]">{module.title}</h3>
                                        {module.description ? <p className="mt-2 text-sm leading-6 text-white/50">{module.description}</p> : null}
                                    </div>
                                    <ol>
                                        {module.lessons.map((lesson) => (
                                            <li key={lesson.id} className="flex items-center justify-between gap-4 border-b border-white/5 px-5 py-3 text-sm last:border-b-0">
                                                <span className="text-white/75">{lesson.title}</span>
                                                <span className="shrink-0 font-mono text-[11px] text-white/40">{formatDuration(lesson.durationSeconds) ?? ''}</span>
                                            </li>
                                        ))}
                                    </ol>
                                </li>
                            ))}
                        </ol>
                    )}
                </section>

                <aside className="h-fit border border-white/15 bg-white/[0.02] p-6 lg:sticky lg:top-32">
                    <p className="text-[10px] uppercase tracking-[0.32em] text-white/45">Course access</p>
                    <p className="mt-3 text-2xl font-semibold tracking-[-0.03em]">{formatPrice(course.price)}</p>
                    <ul className="mt-5 space-y-2 text-[11px] uppercase tracking-[0.2em] text-white/55">
                        <li>{lessons.length} lessons</li>
                        {totalDuration ? <li>{totalDuration} of video</li> : null}
                    </ul>
                    <p className="mt-6 text-sm leading-6 text-white/55">
                        Online enrolment is not open yet. Contact RAYATVA to enrol; once your enrolment is confirmed the course appears in My Learning.
                    </p>
                    <Link href="/contact" className={buttonClass}>Enquire to enrol</Link>
                    <div className="mt-4">
                        <Link href="/learn" className={ghostButtonClass}>My learning</Link>
                    </div>
                </aside>
            </div>
        </LearningPage>
    );
}
