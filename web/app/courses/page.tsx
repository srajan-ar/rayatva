import type { Metadata } from 'next';
import LearningPage from '@/components/learning/LearningPage';
import CourseCatalogue from '@/components/learning/CourseCatalogue';

export const metadata: Metadata = {
    title: 'Courses — RAYATVA',
    description: 'Skill-based courses from RAYATVA.',
};

export default function CoursesPage() {
    return (
        <LearningPage
            wide
            eyebrow="Learn and grow"
            title={
                <>
                    The learning<br />
                    <span className="text-white/35">collection.</span>
                </>
            }
            intro="Practical, creator-first courses. Sign in to continue the courses you are enrolled in."
        >
            <CourseCatalogue />
        </LearningPage>
    );
}
