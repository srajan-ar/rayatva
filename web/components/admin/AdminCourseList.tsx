'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { buttonClass, LoadingPanel, StatePanel } from '@/components/learning/StatePanel';
import { adminApi, describeError } from '@/lib/learning/api';
import { formatPrice } from '@/lib/learning/format';
import { useAuthedData } from '@/lib/learning/use-authed-data';
import { fieldClass, labelClass, optional } from './form';

export default function AdminCourseList({ getToken }: { getToken: () => string | null }) {
    const { state, reload } = useAuthedData('admin-courses', (token, signal) => adminApi.courses(token, signal));
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    async function createCourse(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const form = event.currentTarget;
        const token = getToken();
        if (!token || busy || !form.reportValidity()) return;
        const data = new FormData(form);
        setBusy(true);
        setError('');
        try {
            await adminApi.createCourse(token, {
                slug: String(data.get('slug')).trim().toLowerCase(),
                title: String(data.get('title')).trim(),
                shortDescription: optional(data.get('shortDescription')),
            });
            form.reset();
            reload();
        } catch (caught) {
            setError(describeError(caught));
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_360px]">
            <section aria-labelledby="courses-list">
                <h2 id="courses-list" className={labelClass}>All courses</h2>
                {state.status === 'loading' || state.status === 'idle' ? <LoadingPanel label="Loading courses" /> : null}
                {state.status === 'error' ? (
                    <StatePanel tone="error" title="Courses could not be loaded" action={{ label: 'Try again', onClick: reload }}>
                        {state.error.message}
                    </StatePanel>
                ) : null}
                {state.status === 'ready' && state.data.length === 0 ? (
                    <p className="mt-4 text-sm text-white/55">No courses yet. Create the first one.</p>
                ) : null}
                {state.status === 'ready' && state.data.length > 0 ? (
                    <ul className="mt-4 divide-y divide-white/10 border border-white/15">
                        {state.data.map((course) => (
                            <li key={course.id}>
                                <Link
                                    href={`/admin/courses/${course.id}`}
                                    className="flex flex-wrap items-center justify-between gap-4 p-5 transition hover:bg-white/[0.03] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#f15a24]"
                                >
                                    <span>
                                        <span className="block text-lg font-semibold uppercase tracking-[-0.02em]">{course.title}</span>
                                        <span className="font-mono text-[11px] text-white/40">/{course.slug}</span>
                                    </span>
                                    <span className="flex flex-wrap gap-2 text-[10px] uppercase tracking-[0.2em] text-white/55">
                                        <span className={course.status === 'PUBLISHED' ? 'text-[#f15a24]' : ''}>{course.status}</span>
                                        <span>· {course.moduleCount} modules</span>
                                        <span>· {course.enrollmentCount} enrolments</span>
                                        <span>· {formatPrice(course.price)}</span>
                                    </span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                ) : null}
            </section>

            <form onSubmit={createCourse} className="h-fit border border-white/15 p-6" aria-labelledby="new-course">
                <h2 id="new-course" className={labelClass}>New course (draft)</h2>
                <label className={`${labelClass} mt-5`}>
                    Title
                    <input name="title" required maxLength={200} className={fieldClass} />
                </label>
                <label className={`${labelClass} mt-4`}>
                    URL slug
                    <input
                        name="slug"
                        required
                        minLength={3}
                        maxLength={120}
                        pattern="[a-z0-9]+(-[a-z0-9]+)*"
                        title="Lowercase words separated by hyphens"
                        placeholder="video-editing"
                        className={fieldClass}
                    />
                </label>
                <label className={`${labelClass} mt-4`}>
                    Short description
                    <textarea name="shortDescription" maxLength={500} rows={3} className={fieldClass} />
                </label>
                {error ? <p role="alert" className="mt-4 text-sm text-[#f15a24]">{error}</p> : null}
                <button type="submit" disabled={busy} className={buttonClass}>{busy ? 'Creating…' : 'Create course'}</button>
            </form>
        </div>
    );
}
