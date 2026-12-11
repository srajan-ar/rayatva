import type { Metadata } from 'next';
import LearningPage from '@/components/learning/LearningPage';
import MyLearning from '@/components/learning/MyLearning';

export const metadata: Metadata = {
    title: 'My learning — RAYATVA',
    robots: { index: false },
};

export default function LearnPage() {
    return (
        <LearningPage wide eyebrow="My learning" title={<>Keep<br /><span className="text-white/35">growing.</span></>}>
            <MyLearning />
        </LearningPage>
    );
}
