'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { buttonClass, ghostButtonClass, LoadingPanel, StatePanel } from '@/components/learning/StatePanel';
import { adminApi, describeError, type AdminCourse, type AdminLesson } from '@/lib/learning/api';
import { formatDuration } from '@/lib/learning/format';
import { useAuthedData } from '@/lib/learning/use-authed-data';
import { fieldClass, labelClass, optional } from './form';
import VideoUploader from './VideoUploader';

type Props = { courseId: string; getToken: () => string | null };

/** Runs an admin action with shared busy/error/notice state. */
function useAction() {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    async function run(action: () => Promise<unknown>, success?: string) {
        if (busy) return false;
        setBusy(true);
        setError('');
        setNotice('');
        try {
            await action();
            if (success) setNotice(success);
            return true;
        } catch (caught) {
            setError(describeError(caught));
            return false;
        } finally {
            setBusy(false);
        }
    }
    return { busy, error, notice, run };
}

function Feedback({ error, notice }: { error: string; notice: string }) {
    return (
        <>
            {error ? <p role="alert" className="mt-3 text-sm text-[#f15a24]">{error}</p> : null}
            {notice ? <p role="status" className="mt-3 text-sm text-white/70">{notice}</p> : null}
        </>
    );
}

export default function AdminCourseEditor({ courseId, getToken }: Props) {
    const { state, reload } = useAuthedData(`admin-course:${courseId}`, (token, signal) => adminApi.course(token, courseId, signal));

    if (state.status === 'loading' || state.status === 'idle') return <LoadingPanel label="Loading course" />;
    if (state.status === 'error') {
        return (
            <StatePanel
                tone={state.error.status === 404 ? 'neutral' : 'error'}
                title={state.error.status === 404 ? 'Course not found' : 'The course could not be loaded'}
                action={state.error.status === 404 ? { label: 'All courses', href: '/admin/courses' } : { label: 'Try again', onClick: reload }}
            >
                {state.error.message}
            </StatePanel>
        );
    }

    const course = state.data;
    return (
        <div className="space-y-12">
            <div className="flex flex-wrap items-center justify-between gap-4">
                <Link href="/admin/courses" className="text-[10px] uppercase tracking-[0.28em] text-white/45 hover:text-[#f15a24]">
                    ← All courses
                </Link>
                <p className="text-[10px] uppercase tracking-[0.28em] text-white/45">
                    {course.status} · {course._count.enrollments} enrolments
                    {course.status === 'PUBLISHED' ? (
                        <>
                            {' · '}
                            <Link href={`/courses/${course.slug}`} className="text-[#f15a24]">View public page</Link>
                        </>
                    ) : null}
                </p>
            </div>
            <CourseDetailsForm key={`${course.id}:${course.status}`} course={course} getToken={getToken} onSaved={reload} />
            <Curriculum course={course} getToken={getToken} onChanged={reload} />
            <EnrollmentGrant courseId={course.id} getToken={getToken} />
        </div>
    );
}

function CourseDetailsForm({ course, getToken, onSaved }: { course: AdminCourse; getToken: () => string | null; onSaved: () => void }) {
    const { busy, error, notice, run } = useAction();

    async function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const form = event.currentTarget;
        const token = getToken();
        if (!token || !form.reportValidity()) return;
        const data = new FormData(form);
        const priceText = optional(data.get('price'));
        const currency = optional(data.get('currency'));
        const ok = await run(
            () =>
                adminApi.updateCourse(token, course.id, {
                    title: String(data.get('title')).trim(),
                    slug: String(data.get('slug')).trim().toLowerCase(),
                    shortDescription: optional(data.get('shortDescription')),
                    description: optional(data.get('description')),
                    thumbnailUrl: optional(data.get('thumbnailUrl')),
                    // Prices are entered in major units and stored in minor units (e.g. paise).
                    priceAmount: priceText === null ? null : Math.round(Number(priceText) * 100),
                    currency: priceText === null ? null : currency?.toUpperCase() ?? null,
                    status: String(data.get('status')),
                }),
            'Course saved.'
        );
        if (ok) onSaved();
    }

    return (
        <form onSubmit={save} className="border border-white/15 p-6" aria-labelledby="course-details">
            <h2 id="course-details" className={labelClass}>Course details</h2>
            <div className="mt-5 grid gap-4 md:grid-cols-2">
                <label className={labelClass}>
                    Title
                    <input name="title" required maxLength={200} defaultValue={course.title} className={fieldClass} />
                </label>
                <label className={labelClass}>
                    URL slug
                    <input name="slug" required minLength={3} maxLength={120} pattern="[a-z0-9]+(-[a-z0-9]+)*" defaultValue={course.slug} className={fieldClass} />
                </label>
                <label className={`${labelClass} md:col-span-2`}>
                    Short description
                    <textarea name="shortDescription" maxLength={500} rows={2} defaultValue={course.shortDescription ?? ''} className={fieldClass} />
                </label>
                <label className={`${labelClass} md:col-span-2`}>
                    Description
                    <textarea name="description" maxLength={20000} rows={5} defaultValue={course.description ?? ''} className={fieldClass} />
                </label>
                <label className={`${labelClass} md:col-span-2`}>
                    Thumbnail URL (https)
                    <input name="thumbnailUrl" type="url" pattern="https://.*" maxLength={2048} defaultValue={course.thumbnailUrl ?? ''} className={fieldClass} />
                </label>
                <label className={labelClass}>
                    Price (leave empty while pricing is pending)
                    <input
                        name="price"
                        type="number"
                        min="0"
                        step="0.01"
                        defaultValue={course.priceAmount === null ? '' : (course.priceAmount / 100).toFixed(2)}
                        className={fieldClass}
                    />
                </label>
                <label className={labelClass}>
                    Currency (ISO code, required with a price)
                    <input name="currency" maxLength={3} pattern="[A-Za-z]{3}" placeholder="e.g. INR" defaultValue={course.currency ?? ''} className={fieldClass} />
                </label>
                <label className={labelClass}>
                    Status
                    <select name="status" defaultValue={course.status} className={`${fieldClass} bg-[#080808]`}>
                        <option value="DRAFT">Draft</option>
                        <option value="PUBLISHED">Published</option>
                        <option value="ARCHIVED">Archived</option>
                    </select>
                </label>
            </div>
            <Feedback error={error} notice={notice} />
            <button type="submit" disabled={busy} className={buttonClass}>{busy ? 'Saving…' : 'Save course'}</button>
        </form>
    );
}

function Curriculum({ course, getToken, onChanged }: { course: AdminCourse; getToken: () => string | null; onChanged: () => void }) {
    const moduleAction = useAction();

    async function addModule(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const form = event.currentTarget;
        const token = getToken();
        if (!token || !form.reportValidity()) return;
        const title = String(new FormData(form).get('title')).trim();
        if (await moduleAction.run(() => adminApi.createModule(token, course.id, { title }))) {
            form.reset();
            onChanged();
        }
    }

    return (
        <section aria-labelledby="curriculum">
            <h2 id="curriculum" className={labelClass}>Curriculum</h2>
            <ol className="mt-4 space-y-6">
                {course.modules.map((module, index) => (
                    <li key={module.id} className="border border-white/15">
                        <div className="border-b border-white/10 p-5">
                            <p className="font-mono text-[10px] text-[#f15a24]">MODULE {String(index + 1).padStart(2, '0')}</p>
                            <h3 className="mt-1 text-lg font-semibold uppercase tracking-[-0.02em]">{module.title}</h3>
                        </div>
                        <ol className="divide-y divide-white/5">
                            {module.lessons.map((lesson) => (
                                <LessonRow key={lesson.id} lesson={lesson} getToken={getToken} onChanged={onChanged} />
                            ))}
                        </ol>
                        <AddLessonForm moduleId={module.id} getToken={getToken} onAdded={onChanged} />
                    </li>
                ))}
            </ol>
            <form onSubmit={addModule} className="mt-6 flex flex-wrap items-end gap-3">
                <label className={`${labelClass} min-w-64 flex-1`}>
                    New module title
                    <input name="title" required maxLength={200} className={fieldClass} />
                </label>
                <button type="submit" disabled={moduleAction.busy} className={ghostButtonClass}>Add module</button>
            </form>
            <Feedback error={moduleAction.error} notice={moduleAction.notice} />
        </section>
    );
}

function LessonRow({ lesson, getToken, onChanged }: { lesson: AdminLesson; getToken: () => string | null; onChanged: () => void }) {
    const { busy, error, run } = useAction();
    const videoStatus = lesson.activeVideoAsset?.status;
    const latest = lesson.videoAssets[0];

    async function setStatus(status: 'DRAFT' | 'PUBLISHED') {
        const token = getToken();
        if (token && (await run(() => adminApi.updateLesson(token, lesson.id, { status })))) onChanged();
    }

    return (
        <li className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <p className="font-medium">{lesson.title}</p>
                    <p className="mt-1 text-[10px] uppercase tracking-[0.2em] text-white/45">
                        {lesson.type} · {lesson.status}
                        {lesson.type === 'VIDEO' ? ` · video: ${videoStatus ?? 'none'}` : ''}
                        {formatDuration(lesson.durationSeconds) ? ` · ${formatDuration(lesson.durationSeconds)}` : ''}
                    </p>
                    {latest && latest.id !== lesson.activeVideoAsset?.id ? (
                        <p className="mt-1 text-[10px] uppercase tracking-[0.2em] text-white/35">
                            Latest upload: {latest.status}
                            {latest.errorCode ? ` (${latest.errorCode})` : ''}
                        </p>
                    ) : null}
                </div>
                <div className="flex gap-2">
                    {lesson.status === 'PUBLISHED' ? (
                        <button type="button" className={ghostButtonClass} disabled={busy} onClick={() => setStatus('DRAFT')}>
                            Unpublish
                        </button>
                    ) : (
                        <button
                            type="button"
                            className={ghostButtonClass}
                            disabled={busy || (lesson.type === 'VIDEO' && videoStatus !== 'READY')}
                            title={lesson.type === 'VIDEO' && videoStatus !== 'READY' ? 'Upload a video and wait until it is ready' : undefined}
                            onClick={() => setStatus('PUBLISHED')}
                        >
                            Publish
                        </button>
                    )}
                </div>
            </div>
            {lesson.type === 'VIDEO' ? <VideoUploader lessonId={lesson.id} getToken={getToken} onFinished={onChanged} /> : null}
            <Feedback error={error} notice="" />
        </li>
    );
}

function AddLessonForm({ moduleId, getToken, onAdded }: { moduleId: string; getToken: () => string | null; onAdded: () => void }) {
    const { busy, error, run } = useAction();

    async function add(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const form = event.currentTarget;
        const token = getToken();
        if (!token || !form.reportValidity()) return;
        const data = new FormData(form);
        const body = { title: String(data.get('title')).trim(), type: data.get('type') === 'RESOURCE' ? ('RESOURCE' as const) : ('VIDEO' as const) };
        if (await run(() => adminApi.createLesson(token, moduleId, body))) {
            form.reset();
            onAdded();
        }
    }

    return (
        <form onSubmit={add} className="flex flex-wrap items-end gap-3 border-t border-white/10 p-5">
            <label className={`${labelClass} min-w-56 flex-1`}>
                New lesson title
                <input name="title" required maxLength={200} className={fieldClass} />
            </label>
            <label className={labelClass}>
                Type
                <select name="type" defaultValue="VIDEO" className={`${fieldClass} bg-[#080808]`}>
                    <option value="VIDEO">Video</option>
                    <option value="RESOURCE">Resource</option>
                </select>
            </label>
            <button type="submit" disabled={busy} className={ghostButtonClass}>Add lesson</button>
            {error ? <p role="alert" className="w-full text-sm text-[#f15a24]">{error}</p> : null}
        </form>
    );
}

function EnrollmentGrant({ courseId, getToken }: { courseId: string; getToken: () => string | null }) {
    const { busy, error, notice, run } = useAction();

    async function grant(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const form = event.currentTarget;
        const token = getToken();
        if (!token || !form.reportValidity()) return;
        const data = new FormData(form);
        const expires = optional(data.get('expiresAt'));
        const ok = await run(
            () =>
                adminApi.grantEnrollment(token, courseId, {
                    email: String(data.get('email')).trim(),
                    expiresAt: expires ? new Date(`${expires}T23:59:59`).toISOString() : null,
                }),
            'Access granted.'
        );
        if (ok) form.reset();
    }

    return (
        <form onSubmit={grant} className="border border-white/15 p-6" aria-labelledby="grant-access">
            <h2 id="grant-access" className={labelClass}>Grant access</h2>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-white/55">
                Use after a confirmed payment or approval. The student must have signed in to RAYATVA at least once.
            </p>
            <div className="mt-4 flex flex-wrap items-end gap-3">
                <label className={`${labelClass} min-w-64 flex-1`}>
                    Student email
                    <input name="email" type="email" required maxLength={254} className={fieldClass} />
                </label>
                <label className={labelClass}>
                    Access until (optional)
                    <input name="expiresAt" type="date" className={`${fieldClass} [color-scheme:dark]`} />
                </label>
                <button type="submit" disabled={busy} className={ghostButtonClass}>Grant access</button>
            </div>
            <Feedback error={error} notice={notice} />
        </form>
    );
}
