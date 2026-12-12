'use client';

import { useParams } from 'next/navigation';
import AdminCourseEditor from './AdminCourseEditor';
import AdminCourseList from './AdminCourseList';
import AdminGate from './AdminGate';

export function AdminCoursesScreen() {
    return <AdminGate>{(getToken) => <AdminCourseList getToken={getToken} />}</AdminGate>;
}

export function AdminCourseScreen() {
    const { courseId } = useParams<{ courseId: string }>();
    return <AdminGate>{(getToken) => <AdminCourseEditor courseId={courseId} getToken={getToken} />}</AdminGate>;
}
