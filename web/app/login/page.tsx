import type { Metadata } from 'next';
import { Suspense } from 'react';
import LearningPage from '@/components/learning/LearningPage';
import SignInForm from '@/components/learning/SignInForm';
import { LoadingPanel } from '@/components/learning/StatePanel';

export const metadata: Metadata = {
    title: 'Sign in — RAYATVA',
    robots: { index: false },
};

export default function LoginPage() {
    return (
        <LearningPage eyebrow="Student account" title={<>Welcome<br /><span className="text-white/35">back.</span></>}>
            <Suspense fallback={<LoadingPanel />}>
                <SignInForm />
            </Suspense>
        </LearningPage>
    );
}
