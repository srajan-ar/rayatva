
import Link from "next/link";
import Image from 'next/image';
import AboutCarousel from "./AboutCarousel";

export default function AboutPage() {
    return (
        <main className="min-h-screen overflow-hidden bg-[#080808] text-[#f4eee8]">
            {/* HERO + CAROUSEL */}
            <section className="relative px-5 pb-24 pt-28 sm:px-10 sm:pt-36">
                <div className="pointer-events-none absolute left-1/2 top-40 h-[500px] w-[700px] -translate-x-1/2 rounded-full bg-[#f15a24]/[0.055] blur-[140px]" />

                <div className="relative mx-auto max-w-7xl">
                    <div className="mb-10 flex items-center justify-between">
                        <span className="text-[10px] tracking-[0.35em] text-white/40">
                            ABOUT RAYATVA
                        </span>
                        <span className="text-[10px] tracking-[0.25em] text-[#f15a24]">
                            MULTI-DIMENSIONAL GROWTH
                        </span>
                    </div>

                    <div className="mb-14 max-w-4xl sm:mb-20">
                        <h1 className="text-5xl font-medium leading-[0.96] tracking-[-0.07em] sm:text-7xl md:text-8xl">
                            Not just one
                            <br />
                            way to <span className="text-[#f15a24]">grow.</span>
                        </h1>

                        <p className="mt-7 max-w-lg text-sm leading-7 text-white/45 sm:text-base">
                            A closer look at the thinking, learning and possibilities behind
                            RAYATVA — a multi-dimensional growth company.
                        </p>
                    </div>

                    {/* REACT BITS CAROUSEL */}
                    <div className="mx-auto flex w-full justify-center">
                        <AboutCarousel />
                    </div>

                    {/* MOVE THROUGH THE DIMENSIONS */}
                    <div className="mt-16 sm:mt-20">
                        <div className="mb-7 flex flex-col items-center gap-3 text-center">
                            <span className="text-[9px] tracking-[0.35em] text-white/30">
                                MOVE THROUGH THE DIMENSIONS
                            </span>
                            <span className="text-xl text-[#f15a24]">↓</span>
                        </div>

                        {/* TEMPORARY IMAGE CARDS — REPLACE BEFORE PRODUCTION */}
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-5">
                            {/* IMAGE 01 */}
                            <div className="group relative h-64 overflow-hidden rounded-xl sm:h-72">
                                <Image
                                    fill
                                    sizes="(min-width: 640px) 33vw, 100vw"
                                    src="https://images.unsplash.com/photo-1470252649378-9c29740c9fa8?w=900&q=85"
                                    alt="Sunlight across an open landscape"
                                    className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                                />

                                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />

                                <span className="absolute bottom-5 left-5 text-[10px] tracking-[0.25em] text-white/80">
                                    EXPLORE
                                </span>
                            </div>

                            {/* IMAGE 02 */}
                            <div className="group relative h-64 overflow-hidden rounded-xl sm:h-72">
                                <Image
                                    fill
                                    sizes="(min-width: 640px) 33vw, 100vw"
                                    src="https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=900&q=85"
                                    alt="Creative work and technology"
                                    className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                                />

                                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />

                                <span className="absolute bottom-5 left-5 text-[10px] tracking-[0.25em] text-white/80">
                                    CREATE
                                </span>
                            </div>

                            {/* IMAGE 03 */}
                            <div className="group relative h-64 overflow-hidden rounded-xl sm:h-72">
                                <Image
                                    fill
                                    sizes="(min-width: 640px) 33vw, 100vw"
                                    src="https://images.unsplash.com/photo-1519681393784-d120267933ba?w=900&q=85"
                                    alt="Mountain landscape beneath a starry sky"
                                    className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                                />

                                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />

                                <span className="absolute bottom-5 left-5 text-[10px] tracking-[0.25em] text-white/80">
                                    BECOME
                                </span>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* THE RAYATVA OUTLOOK */}
            <section className="border-t border-white/[0.08] bg-[#f4eee8] px-5 py-24 text-[#191916] sm:px-10 sm:py-32">
                <div className="mx-auto grid max-w-7xl gap-12 md:grid-cols-[1fr_1.2fr] md:gap-24">
                    <div>
                        <span className="text-[10px] tracking-[0.3em] text-black/40">
                            THE RAYATVA OUTLOOK
                        </span>

                        <h2 className="mt-7 text-4xl font-medium leading-[1.02] tracking-[-0.06em] sm:text-6xl">
                            Growth is
                            <br />
                            not linear.
                            <br />
                            <span className="text-[#f15a24]">Neither are we.</span>
                        </h2>
                    </div>

                    <div className="flex flex-col justify-end">
                        <p className="max-w-xl text-base leading-8 text-black/60">
                            Every person has different interests, ambitions and starting
                            points. RAYATVA is built around the idea that growth can take
                            different forms — and that there is value in exploring more
                            than one.
                        </p>

                        <div className="mt-10 border-t border-black/15 pt-5">
                            <p className="text-xs tracking-[0.2em] text-black/40">
                                ONE NAME. MANY DIMENSIONS.
                            </p>
                        </div>
                    </div>
                </div>
            </section>

            {/* FINAL CTA */}
            <section className="relative overflow-hidden bg-[#11110f] px-5 py-28 sm:px-10 sm:py-36">
                <div className="absolute -right-32 top-0 h-[420px] w-[420px] rounded-full bg-[#f15a24]/10 blur-[130px]" />

                <div className="relative mx-auto flex max-w-7xl flex-col items-start justify-between gap-10 md:flex-row md:items-end">
                    <div>
                        <span className="text-[10px] tracking-[0.3em] text-white/35">
                            YOUR NEXT CHAPTER
                        </span>

                        <h2 className="mt-7 text-5xl font-medium leading-[0.96] tracking-[-0.065em] sm:text-7xl">
                            Find your
                            <br />
                            <span className="text-[#f15a24]">dimension.</span>
                        </h2>
                    </div>

                    <Link
                        href="/courses"
                        className="group inline-flex items-center gap-8 border border-white/20 px-7 py-5 text-xs tracking-[0.2em] transition-all duration-300 hover:border-[#f15a24] hover:bg-[#f15a24] hover:text-white"
                    >
                        EXPLORE RAYATVA
                        <span className="text-lg transition-transform duration-300 group-hover:translate-x-2">
                            ↗
                        </span>
                    </Link>
                </div>
            </section>
        </main>
    );
}
