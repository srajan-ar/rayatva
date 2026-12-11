import Link from 'next/link';
import type { ReactNode } from 'react';

type Props = {
    href: string;
    index: number;
    title: string;
    description: string | null;
    thumbnailUrl: string | null;
    meta: string[];
    footer: ReactNode;
};

export default function CourseCard({ href, index, title, description, thumbnailUrl, meta, footer }: Props) {
    return (
        <Link
            href={href}
            className="group relative flex flex-col border border-white/15 bg-white/[0.02] transition hover:border-[#f15a24]/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#f15a24]"
        >
            <div className="relative aspect-[16/9] overflow-hidden border-b border-white/10 bg-[#111]">
                {thumbnailUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- thumbnails come from admin-configured hosts
                    <img
                        src={thumbnailUrl}
                        alt=""
                        className="h-full w-full object-cover opacity-80 transition duration-700 group-hover:scale-[1.03] group-hover:opacity-100"
                    />
                ) : (
                    <div aria-hidden="true" className="flex h-full items-end bg-[radial-gradient(circle_at_80%_10%,rgba(241,90,36,0.35),transparent_55%)] p-6">
                        <span className="font-mono text-5xl text-white/10">{String(index + 1).padStart(2, '0')}</span>
                    </div>
                )}
            </div>
            <div className="flex flex-1 flex-col p-6">
                <p className="font-mono text-[10px] text-[#f15a24]">{String(index + 1).padStart(2, '0')}</p>
                <h2 className="mt-3 text-2xl font-semibold uppercase leading-none tracking-[-0.04em]">{title}</h2>
                {description ? <p className="mt-4 text-sm leading-6 text-white/55">{description}</p> : null}
                {meta.length ? (
                    <ul className="mt-5 flex flex-wrap gap-2">
                        {meta.map((item) => (
                            <li key={item} className="border border-white/15 px-3 py-1 text-[9px] uppercase tracking-[0.22em] text-white/55">
                                {item}
                            </li>
                        ))}
                    </ul>
                ) : null}
                <div className="mt-auto pt-6">{footer}</div>
            </div>
        </Link>
    );
}
