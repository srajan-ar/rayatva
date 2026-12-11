import { Suspense } from 'react';
import { LoadingPanel } from '@/components/learning/StatePanel';
import CourseDetailView from '@/components/learning/CourseDetailView';

export default function Page() {
    return (
        <Suspense
            fallback={
                <main className="min-h-screen bg-[#080808] px-5 pt-32 text-[#f4eee8] sm:px-9 lg:px-16">
                    <LoadingPanel />
                </main>
            }
        >
            <CourseDetailView />
        </Suspense>
    );
}
