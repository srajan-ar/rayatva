import Link from 'next/link';
import type { ReactNode } from 'react';

type Props = {
    tone?: 'neutral' | 'error';
    title: string;
    children?: ReactNode;
    action?: { label: string; href?: string; onClick?: () => void };
};

/** Loading, empty, error and sign-in-required states. */
export function StatePanel({ tone = 'neutral', title, children, action }: Props) {
    return (
        <div
            role={tone === 'error' ? 'alert' : 'status'}
            className={`border p-8 sm:p-10 ${tone === 'error' ? 'border-[#f15a24]/50 bg-[#f15a24]/[0.06]' : 'border-white/15 bg-white/[0.02]'}`}
        >
            <p className="text-lg font-semibold uppercase tracking-[-0.02em]">{title}</p>
            {children ? <div className="mt-3 max-w-xl text-sm leading-7 text-white/55">{children}</div> : null}
            {action ? (
                action.href ? (
                    <Link href={action.href} className={buttonClass}>
                        {action.label}
                    </Link>
                ) : (
                    <button type="button" onClick={action.onClick} className={buttonClass}>
                        {action.label}
                    </button>
                )
            ) : null}
        </div>
    );
}

export function LoadingPanel({ label = 'Loading' }: { label?: string }) {
    return (
        <div role="status" aria-live="polite" className="flex items-center gap-4 border border-white/10 p-8 text-[10px] uppercase tracking-[0.32em] text-white/45">
            <span aria-hidden="true" className="h-2 w-2 animate-pulse rounded-full bg-[#f15a24]" />
            {label}…
        </div>
    );
}

export const buttonClass =
    'mt-6 inline-flex items-center gap-3 border border-[#f15a24] bg-[#f15a24] px-6 py-3 text-[11px] font-semibold uppercase tracking-[0.24em] text-black transition hover:bg-transparent hover:text-[#f15a24] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#f15a24] disabled:cursor-not-allowed disabled:opacity-50';

export const ghostButtonClass =
    'inline-flex items-center gap-3 border border-white/20 px-5 py-3 text-[11px] font-semibold uppercase tracking-[0.24em] text-white/80 transition hover:border-[#f15a24] hover:text-[#f15a24] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#f15a24] disabled:cursor-not-allowed disabled:opacity-40';
