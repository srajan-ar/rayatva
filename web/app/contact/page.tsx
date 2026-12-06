'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';

const services = [
    'Digital marketing',
    'Web development',
    'Social media',
    'Influencer marketing',
    'Brand marketing',
    'Business website',
];

const inputClass =
    'w-full bg-transparent py-4 text-sm text-[#f4eee8] outline-none placeholder:text-white/25 focus-visible:ring-0';

export default function ContactPage() {
    const [selectedService, setSelectedService] = useState('Digital marketing');
    const [submitting, setSubmitting] = useState(false);
    const [successMessage, setSuccessMessage] = useState('');
    const [errorMessage, setErrorMessage] = useState('');

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const form = event.currentTarget;
        if (!form.reportValidity() || submitting) return;

        const data = new FormData(form);
        const serviceMap: Record<string, string> = {
            'Digital marketing': 'DIGITAL_MARKETING',
            'Web development': 'WEB_DEVELOPMENT',
            'Social media': 'SOCIAL_MEDIA',
            'Influencer marketing': 'INFLUENCER_MARKETING',
            'Brand marketing': 'BRAND_MARKETING',
            'Business website': 'BUSINESS_WEBSITE',
        };

        setSubmitting(true);
        setSuccessMessage('');
        setErrorMessage('');

        try {
            const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';
            const response = await fetch(`${apiUrl}/api/v1/enquiries`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    service: serviceMap[selectedService],
                    name: data.get('name'),
                    email: data.get('email'),
                    phone: data.get('phone') || '',
                    message: data.get('message'),
                    website: data.get('website') || '',
                }),
            });

            const result = await response.json();
            if (!response.ok) {
                throw new Error(result.message || 'Unable to submit your enquiry.');
            }

            form.reset();
            setSelectedService('Digital marketing');
            setSuccessMessage('Your enquiry was submitted successfully. RAYATVA will be in touch.');
        } catch (error) {
            setErrorMessage(
                error instanceof Error
                    ? error.message
                    : 'Unable to submit your enquiry. Please try again.'
            );
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <main className="relative isolate min-h-screen overflow-hidden bg-[#080808] text-[#f4eee8] selection:bg-[#f15a24] selection:text-black">
            {/* Atmospheric brand field */}
            <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_76%_17%,rgba(241,90,36,0.12),transparent_27%),radial-gradient(ellipse_at_8%_62%,rgba(241,90,36,0.055),transparent_32%)]"
            />
            <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 -z-10 opacity-[0.09] [background-image:linear-gradient(rgba(255,255,255,0.06)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.06)_1px,transparent_1px)] [background-size:64px_64px]"
            />

            <div className="mx-auto max-w-[1600px] px-5 sm:px-9 lg:px-16">
                {/* Minimal utility bar */}
                <header className="flex items-center justify-between border-b border-white/10 py-5">
                    <Link href="/" className="group inline-flex items-center gap-2 text-xs font-black tracking-[-0.04em] text-white">
                        <span className="grid h-7 w-7 place-items-center rounded-full border border-[#f15a24]/70 text-[10px] text-[#f15a24] transition-colors group-hover:bg-[#f15a24] group-hover:text-black">R</span>
                        RAYATVA<span className="text-[#f15a24]">.</span>
                    </Link>
                    
                    <Link href="/" className="text-[10px] uppercase tracking-[0.16em] text-white/45 transition-colors hover:text-[#ff8157]">
                        Exit <span className="ml-1 text-[#f15a24]">↗</span>
                    </Link>
                </header>

                {/* Signature hero: oversized type + signal instrument */}
                <section className="relative grid min-h-[650px] items-center gap-8 py-16 sm:min-h-[720px] sm:py-20 lg:min-h-[760px] lg:grid-cols-[1.25fr_0.75fr] lg:py-24">
                    <div className="relative z-10">
                        <p className="mb-8 flex items-center gap-3 text-[9px] font-semibold uppercase tracking-[0.35em] text-[#f15a24] sm:text-[10px]">
                            <span className="h-px w-8 bg-[#f15a24]" />
                            THE FIRST MOVE IS YOURS / 01
                        </p>

                        <h1 className="text-[clamp(4rem,11.5vw,11.5rem)] font-semibold uppercase leading-[0.76] tracking-[-0.095em]">
                            <span className="block text-white">Let&apos;s</span>
                            <span className="block text-white/25">make</span>
                            <span className="block text-[#f15a24]">contact<span className="text-white/80">.</span></span>
                        </h1>

                        <div className="mt-10 flex max-w-xl flex-col gap-5 border-l border-[#f15a24]/50 pl-5 sm:mt-12 sm:flex-row sm:items-end sm:gap-10">
                            <p className="max-w-sm text-sm leading-7 text-white/55 sm:text-base">
                                An idea, a challenge, a big plan — whatever brought you here, this is where it starts taking shape.
                            </p>
                            <a href="#transmission" className="group inline-flex shrink-0 items-center gap-3 text-[10px] font-bold uppercase tracking-[0.2em] text-white">
                                Start a conversation
                                <span className="grid h-9 w-9 place-items-center rounded-full border border-[#f15a24]/50 text-[#f15a24] transition-all group-hover:translate-y-1 group-hover:bg-[#f15a24] group-hover:text-black">↓</span>
                            </a>
                        </div>
                    </div>

                    {/* Animated signal dial — decorative, not a generic illustration */}
                    <div className="relative mx-auto flex aspect-square w-full max-w-[440px] items-center justify-center lg:mr-0">
                        <div className="absolute inset-[5%] rounded-full border border-white/[0.08]" />
                        <div className="absolute inset-[15%] rounded-full border border-dashed border-white/[0.13]" />
                        <div className="absolute inset-[27%] rounded-full border border-[#f15a24]/25" />
                        <div className="absolute inset-[38%] rounded-full bg-[radial-gradient(circle,rgba(241,90,36,0.19),rgba(241,90,36,0.035)_55%,transparent_72%)] blur-xl" />

                        <div className="absolute inset-[15%] animate-[spin_28s_linear_infinite] rounded-full">
                            <span className="absolute left-1/2 top-0 h-2 w-2 -translate-x-1/2 rounded-full bg-[#f15a24] shadow-[0_0_22px_5px_rgba(241,90,36,0.55)]" />
                            <span className="absolute bottom-[8%] right-[9%] h-1.5 w-1.5 rounded-full bg-white/70" />
                        </div>

                        <div className="absolute inset-[27%] animate-[spin_18s_linear_infinite_reverse] rounded-full border border-transparent border-t-[#f15a24]/70">
                            <span className="absolute right-[5%] top-[16%] h-1.5 w-1.5 rounded-full bg-[#ff9975]" />
                        </div>

                        <div className="relative flex flex-col items-center text-center">
                            <span className="font-mono text-[9px] tracking-[0.35em] text-white/35">SIGNAL DETECTED</span>
                            <span className="my-2 text-5xl font-light tracking-[-0.09em] text-white sm:text-6xl">R<span className="text-[#f15a24]">/</span>01</span>
                            <span className="text-[8px] uppercase tracking-[0.3em] text-white/35">Ideas become action</span>
                        </div>

                        <span className="absolute left-[4%] top-[31%] font-mono text-[8px] tracking-[0.2em] text-white/25">LAT. 00°</span>
                        <span className="absolute bottom-[20%] right-[0%] font-mono text-[8px] tracking-[0.2em] text-white/25">RVT—001</span>
                        <span className="absolute bottom-[5%] left-1/2 -translate-x-1/2 whitespace-nowrap text-[8px] uppercase tracking-[0.3em] text-white/30">A new direction starts here</span>
                    </div>

                    <div className="absolute bottom-0 left-0 right-0 flex items-center justify-between border-t border-white/10 pt-4 text-[8px] uppercase tracking-[0.22em] text-white/30">
                        <span>01 — 03 / INITIATE</span>
                        <span className="hidden sm:block">No scripts. Just real conversations.</span>
                        <span>SCROLL TO CONNECT ↓</span>
                    </div>
                </section>

                {/* Transmission form: editorial rows, not a floating generic card */}
                <section id="transmission" className="scroll-mt-8 border-t border-white/15 pb-20 pt-12 sm:pb-28 sm:pt-16 lg:pt-20">
                    <div className="grid gap-10 lg:grid-cols-[0.65fr_1.35fr] lg:gap-20">
                        <div className="lg:sticky lg:top-10 lg:self-start">
                            <p className="text-[9px] font-bold uppercase tracking-[0.3em] text-[#f15a24]">02 / TRANSMISSION</p>
                            <h2 className="mt-5 text-4xl font-medium uppercase leading-[0.92] tracking-[-0.075em] sm:text-5xl">
                                Give the<br /><span className="text-white/30">idea a</span><br /><span className="text-[#f15a24]">starting point.</span>
                            </h2>
                            <p className="mt-6 max-w-xs text-xs leading-6 text-white/45">
                                A few details are all we need. Tell us where you want to go — we&apos;ll help you explore the way forward.
                            </p>

                            <div className="mt-10 space-y-5 border-t border-white/10 pt-5">
                                <a href="mailto:rayatva.co@gmail.com" className="group flex items-center justify-between gap-3 text-xs text-white/65 transition-colors hover:text-[#ff8157]">
                                    <span><span className="mb-1 block text-[8px] uppercase tracking-[0.24em] text-white/30">DIRECT LINE</span>rayatva.co@gmail.com</span>
                                    <span className="text-[#f15a24] transition-transform group-hover:translate-x-1">↗</span>
                                </a>
                                <a href="https://www.instagram.com/rayatva/" target="_blank" rel="noreferrer" className="group flex items-center justify-between gap-3 text-xs text-white/65 transition-colors hover:text-[#ff8157]">
                                    <span><span className="mb-1 block text-[8px] uppercase tracking-[0.24em] text-white/30">ELSEWHERE</span>@rayatva on Instagram</span>
                                    <span className="text-[#f15a24] transition-transform group-hover:translate-x-1">↗</span>
                                </a>
                            </div>
                        </div>

                        <form onSubmit={handleSubmit} className="min-w-0">
                            <div className="hidden" aria-hidden="true">
                                <label htmlFor="website">Website</label>
                                <input id="website" name="website" tabIndex={-1} autoComplete="off" />
                            </div>
                            <div className="flex items-center justify-between border-b border-white/15 pb-4">
                                <p className="text-[9px] font-bold uppercase tracking-[0.25em] text-white/45">SELECT YOUR DIRECTION</p>
                                <span className="font-mono text-[9px] text-white/25">01 / SERVICE</span>
                            </div>

                            <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3">
                                {services.map((service, index) => {
                                    const active = selectedService === service;
                                    return (
                                        <button
                                            key={service}
                                            type="button"
                                            aria-pressed={active}
                                            onClick={() => setSelectedService(service)}
                                            className={`group flex min-h-[76px] min-w-0 flex-col items-start justify-between border p-3 text-left transition-all cursor-pointer duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f15a24] sm:min-h-[88px] sm:p-4 ${active
                                                    ? 'border-[#f15a24]/70 bg-[#f15a24]/[0.09] text-white'
                                                    : 'border-white/10 bg-white/[0.015] text-white/50 hover:border-white/30 hover:text-white/85'
                                                }`}
                                        >
                                            <span className={`font-mono text-[8px] ${active ? 'text-[#f15a24]' : 'text-white/25'}`}>0{index + 1}</span>
                                            <span className="text-[10px] leading-4 sm:text-xs">{service}</span>
                                        </button>
                                    );
                                })}
                            </div>

                            <div className="mt-12 flex items-center justify-between border-b border-white/15 pb-4">
                                <p className="text-[9px] font-bold uppercase tracking-[0.25em] text-white/45">TELL US WHO&apos;S REACHING OUT</p>
                                <span className="font-mono text-[9px] text-white/25">02 / YOU</span>
                            </div>

                            <div className="mt-2 grid gap-x-8 sm:grid-cols-2">
                                <label className="block border-b border-white/15 py-2 focus-within:border-[#f15a24]">
                                    <span className="text-[8px] uppercase tracking-[0.22em] text-white/35">YOUR NAME <i className="text-[#f15a24] not-italic">*</i></span>
                                    <input name="name" required autoComplete="name" placeholder="Name" className={inputClass} />
                                </label>
                                <label className="block border-b border-white/15 py-2 focus-within:border-[#f15a24]">
                                    <span className="text-[8px] uppercase tracking-[0.22em] text-white/35">EMAIL ADDRESS <i className="text-[#f15a24] not-italic">*</i></span>
                                    <input name="email" type="email" required autoComplete="email" placeholder="you@example.com" className={inputClass} />
                                </label>
                                <label className="block border-b border-white/15 py-2 focus-within:border-[#f15a24]">
                                    <span className="text-[8px] uppercase tracking-[0.22em] text-white/35">PHONE / WHATSAPP</span>
                                    <input name="phone" type="tel" autoComplete="tel" placeholder="Optional" className={inputClass} />
                                </label>
                                <label className="block border-b border-white/15 py-2 focus-within:border-[#f15a24]">
                                    <span className="text-[8px] uppercase tracking-[0.22em] text-white/35">WHAT ARE YOU ENVISIONING? <i className="text-[#f15a24] not-italic">*</i></span>
                                    <input name="message" required placeholder="Give us the short version" className={inputClass} />
                                </label>
                            </div>

                            <div className="mt-10 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                                <p className="max-w-[260px] text-[9px] leading-5 text-white/30">
                                    By sending this, you&apos;re opening a conversation — not making a commitment.
                                </p>
                                <button
                                    type="submit"
                                    disabled={submitting}
                                    className="group inline-flex min-h-14 w-full items-center justify-between gap-8 bg-[#f15a24] px-6 text-left text-[10px] font-bold uppercase tracking-[0.18em] text-[#080808] transition-all hover:bg-[#ff8055] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#f15a24] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto sm:min-w-[230px]"
                                >
                                    <span>{submitting ? 'Transmitting…' : 'Transmit enquiry'}</span>
                                    <span className="text-lg transition-transform group-hover:translate-x-1">↗</span>
                                </button>
                            </div>

                            {successMessage && (
                                <p role="status" className="mt-5 border-l border-[#f15a24] pl-3 text-xs leading-5 text-[#ff9975]">
                                    {successMessage}
                                </p>
                            )}
                            {errorMessage && (
                                <p role="alert" className="mt-5 border-l border-red-500 pl-3 text-xs leading-5 text-red-500">
                                    {errorMessage}
                                </p>
                            )}
                        </form>
                    </div>
                </section>

                {/* Closing brand signature */}
                <footer className="flex flex-col gap-4 border-t border-white/10 py-6 text-[8px] uppercase tracking-[0.2em] text-white/30 sm:flex-row sm:items-center sm:justify-between">
                    <span>RAYATVA / MULTI-DIMENSIONAL GROWTH</span>
                    <Link href="/" className="transition-colors hover:text-[#ff8157]">Return to the beginning ↑</Link>
                    <span>03 / CONNECTION ESTABLISHED?</span>
                </footer>
            </div>
        </main>
    );
}
