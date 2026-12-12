/**
 * Typed client for the RAYATVA learning API. The backend is the authority for
 * every access decision; this module only forwards the user's access token.
 */

export const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

export class ApiError extends Error {
    constructor(
        public readonly status: number,
        message: string
    ) {
        super(message);
        this.name = 'ApiError';
    }
}

type RequestOptions = {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: unknown;
    token?: string | null;
    signal?: AbortSignal;
    keepalive?: boolean;
};

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const headers: Record<string, string> = {};
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';
    if (options.token) headers.Authorization = `Bearer ${options.token}`;

    let response: Response;
    try {
        response = await fetch(`${API_URL}${path}`, {
            method: options.method ?? 'GET',
            headers,
            body: options.body === undefined ? undefined : JSON.stringify(options.body),
            signal: options.signal,
            keepalive: options.keepalive,
            cache: 'no-store',
        });
    } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') throw error;
        throw new ApiError(0, 'Unable to reach RAYATVA right now. Check your connection and try again.');
    }

    const payload = (await response.json().catch(() => null)) as
        | { success?: boolean; data?: T; message?: string }
        | null;

    if (!response.ok) {
        throw new ApiError(response.status, payload?.message || 'Something went wrong. Please try again.');
    }
    return payload?.data as T;
}

/** Error details for form feedback (validation issues from the API). */
export function describeError(error: unknown): string {
    return error instanceof ApiError ? error.message : 'Something went wrong. Please try again.';
}

export type Price = { amount: number; currency: string } | null;

export type CourseSummary = {
    id: string;
    slug: string;
    title: string;
    shortDescription: string | null;
    thumbnailUrl: string | null;
    publishedAt: string | null;
    price: Price;
    lessonCount: number;
    totalDurationSeconds: number;
};

export type PublicLesson = {
    id: string;
    title: string;
    position: number;
    type: 'VIDEO' | 'RESOURCE';
    durationSeconds: number | null;
};

export type CourseDetail = {
    id: string;
    slug: string;
    title: string;
    shortDescription: string | null;
    description: string | null;
    thumbnailUrl: string | null;
    price: Price;
    modules: { id: string; title: string; description: string | null; position: number; lessons: PublicLesson[] }[];
};

export type LessonProgress = {
    positionSeconds: number;
    completed: boolean;
    completedAt?: string | null;
    lastWatchedAt?: string;
};

export type MyCourseSummary = {
    id: string;
    slug: string;
    title: string;
    shortDescription: string | null;
    thumbnailUrl: string | null;
    enrolledAt: string | null;
    expiresAt: string | null;
    lessonCount: number;
    completedLessonCount: number;
};

export type MyLesson = PublicLesson & {
    description: string | null;
    videoReady: boolean;
    progress: LessonProgress | null;
};

export type MyCourseDetail = Omit<CourseDetail, 'modules'> & {
    modules: { id: string; title: string; description: string | null; position: number; lessons: MyLesson[] }[];
};

export type LessonPlayback = {
    lessonId: string;
    hlsUrl: string;
    dashUrl: string;
    iframeUrl: string;
    thumbnailUrl: string;
    expiresAt: string;
};

export const learningApi = {
    listCourses: (signal?: AbortSignal) => apiRequest<CourseSummary[]>('/api/v1/courses', { signal }),
    getCourse: (slug: string, signal?: AbortSignal) =>
        apiRequest<CourseDetail>(`/api/v1/courses/${encodeURIComponent(slug)}`, { signal }),
    myCourses: (token: string, signal?: AbortSignal) =>
        apiRequest<MyCourseSummary[]>('/api/v1/me/courses', { token, signal }),
    myCourse: (token: string, courseId: string, signal?: AbortSignal) =>
        apiRequest<MyCourseDetail>(`/api/v1/me/courses/${encodeURIComponent(courseId)}`, { token, signal }),
    playback: (token: string, lessonId: string, signal?: AbortSignal) =>
        apiRequest<LessonPlayback>(`/api/v1/me/lessons/${encodeURIComponent(lessonId)}/playback`, {
            token,
            signal,
        }),
    saveProgress: (
        token: string,
        lessonId: string,
        body: { positionSeconds: number; completed?: boolean },
        keepalive = false
    ) =>
        apiRequest<LessonProgress>(`/api/v1/me/lessons/${encodeURIComponent(lessonId)}/progress`, {
            method: 'PATCH',
            token,
            body,
            keepalive,
        }),
};

// ---------------------------------------------------------------------------
// Administration (the server enforces the ADMIN role on every call)
// ---------------------------------------------------------------------------

export type Profile = { id: string; email: string | null; displayName: string | null; role: 'STUDENT' | 'ADMIN' };
export type ContentStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export type VideoStatus = 'PENDING_UPLOAD' | 'PROCESSING' | 'READY' | 'FAILED' | 'DELETED';

export type AdminCourseSummary = {
    id: string;
    slug: string;
    title: string;
    status: ContentStatus;
    price: Price;
    publishedAt: string | null;
    updatedAt: string;
    moduleCount: number;
    enrollmentCount: number;
};

export type AdminLesson = {
    id: string;
    title: string;
    description: string | null;
    position: number;
    type: 'VIDEO' | 'RESOURCE';
    status: ContentStatus;
    durationSeconds: number | null;
    activeVideoAsset: { id: string; status: VideoStatus; durationSeconds: number | null } | null;
    videoAssets: { id: string; status: VideoStatus; errorCode: string | null; createdAt: string }[];
};

export type AdminCourse = {
    id: string;
    slug: string;
    title: string;
    shortDescription: string | null;
    description: string | null;
    thumbnailUrl: string | null;
    priceAmount: number | null;
    currency: string | null;
    status: ContentStatus;
    publishedAt: string | null;
    modules: { id: string; title: string; description: string | null; position: number; lessons: AdminLesson[] }[];
    _count: { enrollments: number };
};

export type UploadSession = {
    videoAssetId: string;
    method: 'TUS' | 'BASIC';
    uploadUrl: string;
    expiresAt: string;
    maxDurationSeconds: number;
};

export type AdminVideo = { id: string; status: VideoStatus; errorCode: string | null; durationSeconds: number | null };

export const adminApi = {
    profile: (token: string, signal?: AbortSignal) => apiRequest<Profile>('/api/v1/me', { token, signal }),
    courses: (token: string, signal?: AbortSignal) =>
        apiRequest<AdminCourseSummary[]>('/api/v1/admin/courses', { token, signal }),
    course: (token: string, courseId: string, signal?: AbortSignal) =>
        apiRequest<AdminCourse>(`/api/v1/admin/courses/${encodeURIComponent(courseId)}`, { token, signal }),
    createCourse: (token: string, body: { slug: string; title: string; shortDescription?: string | null }) =>
        apiRequest<{ id: string }>('/api/v1/admin/courses', { method: 'POST', token, body }),
    updateCourse: (token: string, courseId: string, body: Record<string, unknown>) =>
        apiRequest<{ id: string }>(`/api/v1/admin/courses/${encodeURIComponent(courseId)}`, {
            method: 'PATCH',
            token,
            body,
        }),
    createModule: (token: string, courseId: string, body: { title: string }) =>
        apiRequest(`/api/v1/admin/courses/${encodeURIComponent(courseId)}/modules`, { method: 'POST', token, body }),
    createLesson: (token: string, moduleId: string, body: { title: string; type: 'VIDEO' | 'RESOURCE' }) =>
        apiRequest(`/api/v1/admin/modules/${encodeURIComponent(moduleId)}/lessons`, { method: 'POST', token, body }),
    updateLesson: (token: string, lessonId: string, body: Record<string, unknown>) =>
        apiRequest(`/api/v1/admin/lessons/${encodeURIComponent(lessonId)}`, { method: 'PATCH', token, body }),
    createUpload: (
        token: string,
        lessonId: string,
        body: { method: 'TUS'; uploadLengthBytes: number; contentType: string; fileName?: string }
    ) =>
        apiRequest<UploadSession>(`/api/v1/admin/lessons/${encodeURIComponent(lessonId)}/video-upload`, {
            method: 'POST',
            token,
            body,
        }),
    video: (token: string, videoId: string, refresh = false) =>
        apiRequest<AdminVideo>(`/api/v1/admin/videos/${encodeURIComponent(videoId)}${refresh ? '?refresh=true' : ''}`, {
            token,
        }),
    grantEnrollment: (token: string, courseId: string, body: { email: string; expiresAt?: string | null }) =>
        apiRequest(`/api/v1/admin/courses/${encodeURIComponent(courseId)}/enrollments`, { method: 'POST', token, body }),
};
