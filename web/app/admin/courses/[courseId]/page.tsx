import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AdminCourseScreen } from '@/components/admin/AdminScreens';
import LearningPage from '@/components/learning/LearningPage';
import { LoadingPanel } from '@/components/learning/StatePanel';

export const metadata: Metadata = {
    title: 'Edit course — RAYATVA',
    robots: { index: false },
};

export default function AdminCoursePage() {
    return (
        <LearningPage wide eyebrow="Administration" title="Edit course">
            <Suspense fallback={<LoadingPanel />}>
                <AdminCourseScreen />
            </Suspense>
        </LearningPage>
    );
}
