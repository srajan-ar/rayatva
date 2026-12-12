import type { Metadata } from 'next';
import { AdminCoursesScreen } from '@/components/admin/AdminScreens';
import LearningPage from '@/components/learning/LearningPage';

export const metadata: Metadata = {
    title: 'Course admin — RAYATVA',
    robots: { index: false },
};

export default function AdminCoursesPage() {
    return (
        <LearningPage wide eyebrow="Administration" title={<>Course<br /><span className="text-white/35">studio.</span></>}>
            <AdminCoursesScreen />
        </LearningPage>
    );
}
