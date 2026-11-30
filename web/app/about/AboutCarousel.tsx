
"use client";

import dynamic from "next/dynamic";
import Link from "next/link";

const Carousel = dynamic(() => import("@/components/Carousel"), {
  ssr: false,
  loading: () => (
    <div className="mx-auto aspect-[1.25] w-full max-w-[760px] animate-pulse rounded-[28px] border border-white/10 bg-white/[0.04]" />
  ),
});

const slides = [
  {
    id: "identity",
    content: (
      <div className="relative flex h-full flex-col justify-between overflow-hidden bg-[#11110f] p-7 text-[#f4eee8] sm:p-12">
        <div className="absolute -right-20 -top-20 h-[420px] w-[420px] rounded-full border border-white/[0.08]" />
        <div className="absolute -right-8 -top-8 h-[300px] w-[300px] rounded-full border border-white/[0.08]" />
        <div className="absolute right-12 top-16 h-48 w-48 rounded-full bg-[#f15a24]/20 blur-[90px]" />
        <div className="relative flex justify-between">
          <span className="text-[10px] tracking-[0.35em] text-white/45">01 — THE IDENTITY</span>
          <span className="text-[10px] tracking-[0.2em] text-[#f15a24]">R / 01</span>
        </div>
        <div className="relative max-w-xl">
          <p className="mb-5 text-xs uppercase tracking-[0.28em] text-white/45">More than one direction.</p>
          <h2 className="text-5xl font-medium leading-[0.94] tracking-[-0.065em] sm:text-7xl">
            Growth has<br />
            <span className="text-[#f15a24]">many</span> dimensions.
          </h2>
          <p className="mt-7 max-w-sm text-sm leading-7 text-white/55 sm:text-base">
            RAYATVA is a multi-dimensional growth company. A space for exploring
            ideas, developing capabilities and moving forward.
          </p>
        </div>
        <div className="relative flex items-end justify-between border-t border-white/10 pt-5">
          <span className="text-[10px] tracking-[0.2em] text-white/40">A DIFFERENT WAY TO GROW</span>
          <span className="text-2xl font-light tracking-[0.3em]">R.</span>
        </div>
      </div>
    ),
  },
  {
    id: "philosophy",
    content: (
      <div className="relative flex h-full flex-col justify-between overflow-hidden bg-[#e9e2d8] p-7 text-[#191916] sm:p-12">
        <div className="absolute -bottom-32 -right-20 h-[440px] w-[440px] rounded-full border border-black/[0.09]" />
        <div className="absolute -bottom-20 -right-8 h-[320px] w-[320px] rounded-full border border-black/[0.09]" />
        <div className="relative flex justify-between">
          <span className="text-[10px] tracking-[0.35em] text-black/45">02 — THE PHILOSOPHY</span>
          <span className="text-[10px] tracking-[0.2em] text-[#f15a24]">R / 02</span>
        </div>
        <div className="relative max-w-xl">
          <p className="mb-5 text-xs uppercase tracking-[0.28em] text-black/45">A thought to carry with you.</p>
          <h2 className="text-4xl font-medium leading-[1.04] tracking-[-0.055em] sm:text-6xl">
            Become more<br />
            than who you<br />
            <span className="text-[#f15a24]">were yesterday.</span>
          </h2>
          <p className="mt-7 max-w-sm text-sm leading-7 text-black/55 sm:text-base">
            Growth is not a single destination. It is the willingness to keep
            learning, questioning and becoming.
          </p>
        </div>
        <div className="relative flex items-end justify-between border-t border-black/10 pt-5">
          <span className="text-[10px] tracking-[0.2em] text-black/40">THE PROCESS MATTERS</span>
          <span className="text-2xl font-light tracking-[0.3em]">R.</span>
        </div>
      </div>
    ),
  },
  {
    id: "learning",
    content: (
      <div className="relative flex h-full flex-col justify-between overflow-hidden bg-[#191916] p-7 text-[#f4eee8] sm:p-12">
        <div
          className="absolute inset-0 opacity-30"
          style={{
            backgroundImage:
              "linear-gradient(rgba(255,255,255,.07) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.07) 1px, transparent 1px)",
            backgroundSize: "48px 48px",
          }}
        />
        <div className="absolute -right-12 top-1/4 h-72 w-72 rounded-full bg-[#f15a24]/20 blur-[100px]" />
        <div className="relative flex justify-between">
          <span className="text-[10px] tracking-[0.35em] text-white/45">03 — THE LEARNING</span>
          <span className="text-[10px] tracking-[0.2em] text-[#f15a24]">R / 03</span>
        </div>
        <div className="relative">
          <p className="mb-5 text-xs uppercase tracking-[0.28em] text-white/45">Ideas become abilities.</p>
          <h2 className="text-5xl font-medium leading-[0.95] tracking-[-0.065em] sm:text-7xl">
            Learn.<br />
            Create.<br />
            <span className="text-[#f15a24]">Make it real.</span>
          </h2>
          <p className="mt-7 max-w-sm text-sm leading-7 text-white/55 sm:text-base">
            Learning should lead somewhere. Explore the courses currently
            available through RAYATVA and turn curiosity into practice.
          </p>
          <Link href="/courses" className="mt-7 inline-flex items-center gap-3 border-b border-[#f15a24] pb-2 text-xs tracking-[0.18em] text-[#f15a24] hover:text-white">
            EXPLORE COURSES <span>↗</span>
          </Link>
        </div>
        <div className="relative flex items-end justify-between border-t border-white/10 pt-5">
          <span className="text-[10px] tracking-[0.2em] text-white/40">KNOWLEDGE IN MOTION</span>
          <span className="text-2xl font-light tracking-[0.3em]">R.</span>
        </div>
      </div>
    ),
  },
  {
    id: "possibility",
    content: (
      <div className="relative flex h-full flex-col justify-between overflow-hidden bg-[#f4eee8] p-7 text-[#191916] sm:p-12">
        <div className="absolute -right-20 -top-20 h-[420px] w-[420px] rounded-full border border-black/[0.08]" />
        <div className="absolute -right-5 top-[-30px] h-[300px] w-[300px] rounded-full border border-black/[0.08]" />
        <div className="absolute right-20 top-24 h-44 w-44 rounded-full bg-[#f15a24]/15 blur-[80px]" />
        <div className="relative flex justify-between">
          <span className="text-[10px] tracking-[0.35em] text-black/45">04 — WHAT NEXT</span>
          <span className="text-[10px] tracking-[0.2em] text-[#f15a24]">R / 04</span>
        </div>
        <div className="relative max-w-xl">
          <p className="mb-5 text-xs uppercase tracking-[0.28em] text-black/45">The story is still unfolding.</p>
          <h2 className="text-5xl font-medium leading-[0.94] tracking-[-0.065em] sm:text-7xl">
            There is<br />
            more to<br />
            <span className="text-[#f15a24]">become.</span>
          </h2>
          <p className="mt-7 max-w-sm text-sm leading-7 text-black/55 sm:text-base">
            RAYATVA is an evolving journey. Discover what is here, explore
            what interests you and be part of what comes next.
          </p>
          <Link href="/contact" className="mt-7 inline-flex items-center gap-3 border-b border-[#f15a24] pb-2 text-xs tracking-[0.18em] text-[#f15a24] hover:text-black">
            CONNECT WITH RAYATVA <span>↗</span>
          </Link>
        </div>
        <div className="relative flex items-end justify-between border-t border-black/10 pt-5">
          <span className="text-[10px] tracking-[0.2em] text-black/40">A CONTINUOUS JOURNEY</span>
          <span className="text-2xl font-light tracking-[0.3em]">R.</span>
        </div>
      </div>
    ),
  },
];

export default function AboutCarousel() {
  return (
    <Carousel
      items={slides.map((slide) => (
        <div key={slide.id} className="h-full w-full">
          {slide.content}
        </div>
      ))}
      baseWidth="min(82vw, 760px)"
      aspectRatio={1.25}
      peek={48}
      gap={18}
      radius={18}
      frame
      effect="scale"
      indicator="counter"
      arrows
      loop
      draggable
      autoplay={false}
      theme="dark"
      className="mx-auto"
    />
  );
}
