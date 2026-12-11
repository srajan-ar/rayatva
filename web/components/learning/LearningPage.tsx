import type { ReactNode } from 'react';

type Props = {
    eyebrow: string;
    title: ReactNode;
    intro?: ReactNode;
    children: ReactNode;
    wide?: boolean;
};

/** Page frame for learning routes, matching RAYATVA's dark cinematic sections. */
export default function LearningPage({ eyebrow, title, intro, children, wide = false }: Props) {
    return (
        <main className="relative isolate min-h-screen overflow-hidden bg-[#080808] text-[#f4eee8] selection:bg-[#f15a24] selection:text-black">
            <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 -z-10 opacity-60 [background-image:linear-gradient(rgba(255,255,255,0.035)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.035)_1px,transparent_1px)] [background-size:72px_72px]"
            />
            <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-40 -top-40 -z-10 h-[520px] w-[520px] rounded-full bg-[#f15a24]/15 blur-[140px]"
            />
            <div className={`mx-auto px-5 pb-24 pt-32 sm:px-9 lg:px-16 lg:pt-40 ${wide ? 'max-w-[1600px]' : 'max-w-[1280px]'}`}>
                <header className="border-b border-white/15 pb-8">
                    <p className="mb-4 text-[10px] font-semibold uppercase tracking-[0.42em] text-[#f15a24]">{eyebrow}</p>
                    <h1 className="max-w-4xl text-[clamp(2.2rem,5.4vw,5.6rem)] font-semibold uppercase leading-[0.9] tracking-[-0.06em]">
                        {title}
                    </h1>
                    {intro ? <div className="mt-6 max-w-2xl text-sm leading-7 text-white/55">{intro}</div> : null}
                </header>
                <div className="mt-10">{children}</div>
            </div>
        </main>
    );
}
