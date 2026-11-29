'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';

const services = [
  'Digital marketing',
  'Web development',
  'Social media management',
  'Influencer marketing',
  'Brand marketing',
  'Business website',
];

export default function ContactPage() {
  const [selectedService, setSelectedService] = useState('Digital marketing');
  const [submitted, setSubmitted] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const form = event.currentTarget;
    if (!form.reportValidity()) return;

    const data = new FormData(form);
    const subject = encodeURIComponent(`RAYATVA enquiry — ${selectedService}`);
    const body = encodeURIComponent(
      `Hello RAYATVA,\n\nI'd like to enquire about: ${selectedService}\n\nName: ${data.get('name')}\nEmail: ${data.get('email')}\nContact number: ${data.get('phone') || 'Not provided'}\nLocation: ${data.get('location') || 'Not provided'}\n\nA little about my idea:\n${data.get('message')}\n\nThank you.`
    );

    window.location.href = `mailto:rayatva.co@gmail.com?subject=${subject}&body=${body}`;
    setSubmitted(true);
  }

  return (
    <main className="relative isolate min-h-screen overflow-hidden bg-[#080808] text-[#f4eee8]">
      {/* Atmospheric background */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_18%_25%,rgba(241,90,36,0.09),transparent_34%),radial-gradient(ellipse_at_88%_72%,rgba(241,90,36,0.055),transparent_30%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 opacity-[0.11] [background-image:linear-gradient(rgba(255,255,255,0.045)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.045)_1px,transparent_1px)] [background-size:76px_76px] [mask-image:linear-gradient(to_bottom,transparent,black_12%,black_88%,transparent)]"
      />

      <div className="mx-auto max-w-[1600px] px-5 pb-16 pt-28 sm:px-9 sm:pb-20 sm:pt-32 lg:px-16 lg:pb-24 lg:pt-36">
        {/* Page marker */}
        <div className="mb-12 flex items-center justify-between gap-4 sm:mb-16">
          <p className="flex items-center gap-3 text-[9px] font-semibold uppercase tracking-[0.34em] text-[#f15a24] sm:text-[10px]">
            <span className="h-px w-7 bg-[#f15a24]" />
            RAYATVA / CONTACT
          </p>
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-[11px] text-white/50 transition-colors hover:text-[#ff8157] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#f15a24]"
          >
            <span aria-hidden="true">←</span> Back to home
          </Link>
        </div>

        <section className="grid gap-14 lg:grid-cols-[0.92fr_1.08fr] lg:gap-20">
          {/* Editorial introduction */}
          <div className="flex flex-col justify-between">
            <div>
              <p className="mb-6 text-[10px] uppercase tracking-[0.32em] text-white/35">
                Every meaningful thing starts somewhere.
              </p>

              <h1 className="max-w-[760px] text-[clamp(3.6rem,8vw,8.4rem)] font-semibold uppercase leading-[0.82] tracking-[-0.085em]">
                Have an
                <br />
                <span className="text-white/35">idea?</span>
                <br />
                <span className="text-[#f15a24]">Let&apos;s make</span>
                <br />
                it matter.
              </h1>

              <p className="mt-8 max-w-md text-sm font-light leading-7 text-white/55 sm:text-base sm:leading-8">
                Tell us what you&apos;re imagining, building or working towards.
                We&apos;ll take it from there — one conversation at a time.
              </p>
            </div>

            {/* Direct contact links */}
            <div className="mt-14 grid gap-5 border-t border-white/10 pt-6 sm:grid-cols-2 lg:mt-20 lg:grid-cols-1">
              <a
                href="mailto:rayatva.co@gmail.com"
                className="group flex min-w-0 items-center gap-3"
              >
                <span className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-full border border-[#f15a24]/30 bg-[#f15a24]/[0.06] text-[#ff8157] transition-colors group-hover:bg-[#f15a24]/15">
                  <svg viewBox="0 0 24 24" fill="none" className="h-[17px] w-[17px]" stroke="currentColor" strokeWidth="1.5">
                    <rect x="3.5" y="5" width="17" height="14" rx="2" />
                    <path d="m4.5 7 7.5 6 7.5-6" />
                  </svg>
                </span>
                <span className="flex min-w-0 flex-col gap-1">
                  <span className="text-[9px] font-bold tracking-[0.22em] text-white/40">WRITE TO US</span>
                  <span className="break-all text-xs text-white/80 transition-colors group-hover:text-[#ff8157]">rayatva.co@gmail.com</span>
                </span>
                <span className="ml-auto text-[#f15a24] transition-transform group-hover:translate-x-1" aria-hidden="true">↗</span>
              </a>

              <a
                href="https://www.instagram.com/rayatva/"
                target="_blank"
                rel="noreferrer"
                className="group flex min-w-0 items-center gap-3"
              >
                <span className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-full border border-[#f15a24]/30 bg-[#f15a24]/[0.06] text-[#ff8157] transition-colors group-hover:bg-[#f15a24]/15">
                  <svg viewBox="0 0 24 24" fill="none" className="h-[17px] w-[17px]" stroke="currentColor" strokeWidth="1.5">
                    <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
                    <circle cx="12" cy="12" r="3.7" />
                    <circle cx="17.6" cy="6.7" r=".8" fill="currentColor" stroke="none" />
                  </svg>
                </span>
                <span className="flex min-w-0 flex-col gap-1">
                  <span className="text-[9px] font-bold tracking-[0.22em] text-white/40">FOLLOW THE JOURNEY</span>
                  <span className="text-xs text-white/80 transition-colors group-hover:text-[#ff8157]">@rayatva</span>
                </span>
                <span className="ml-auto text-[#f15a24] transition-transform group-hover:translate-x-1" aria-hidden="true">↗</span>
              </a>
            </div>
          </div>

          {/* Enquiry form */}
          <div className="relative overflow-hidden border border-white/[0.12] bg-[linear-gradient(145deg,rgba(255,255,255,0.055),rgba(255,255,255,0.018))] p-[clamp(22px,4vw,42px)] shadow-[0_28px_100px_rgba(0,0,0,0.24)] before:absolute before:left-0 before:top-0 before:h-px before:w-[34%] before:bg-gradient-to-r before:from-[#f15a24] before:to-transparent">
            <div className="mb-8 flex items-start justify-between gap-4">
              <div>
                <p className="text-[9px] font-bold tracking-[0.22em] text-white/40">LET&apos;S START A CONVERSATION</p>
                <h2 className="mt-3 text-2xl font-medium tracking-[-0.045em] text-white sm:text-3xl">
                  Tell us a little about it.
                </h2>
              </div>
              <span className="hidden font-mono text-[10px] text-white/25 sm:block">FORM / 01</span>
            </div>

            <form onSubmit={handleSubmit} className="space-y-7">
              <fieldset>
                <legend className="text-[9px] font-bold tracking-[0.22em] text-white/45">
                  WHAT CAN WE HELP YOU WITH?
                </legend>
                <div className="mt-3 flex flex-wrap gap-2">
                  {services.map((service) => {
                    const active = selectedService === service;
                    return (
                      <button
                        key={service}
                        type="button"
                        onClick={() => setSelectedService(service)}
                        aria-pressed={active}
                        className={`cursor-pointer rounded-full border px-3 py-[10px] text-[10px] leading-none transition-all duration-200 hover:-translate-y-px hover:border-[#f15a24]/60 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#f15a24] sm:text-[11px] ${
                          active
                            ? 'border-[#f15a24]/75 bg-[#f15a24]/[0.13] text-[#ff9975]'
                            : 'border-white/[0.13] text-white/60'
                        }`}
                      >
                        {service}
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <div className="grid gap-5 sm:grid-cols-2">
                <label className="flex min-w-0 flex-col gap-[11px]">
                  <span className="text-[9px] font-bold tracking-[0.22em] text-white/45">YOUR NAME <i className="text-[#f15a24] not-italic">*</i></span>
                  <input
                    name="name"
                    type="text"
                    autoComplete="name"
                    placeholder="How should we call you?"
                    required
                    className="w-full min-w-0 border-0 border-b border-white/[0.17] bg-transparent pb-[13px] text-[13px] text-[#f4eee8] outline-none transition-colors placeholder:text-white/25 focus:border-[#f15a24]"
                  />
                </label>
                <label className="flex min-w-0 flex-col gap-[11px]">
                  <span className="text-[9px] font-bold tracking-[0.22em] text-white/45">EMAIL ADDRESS <i className="text-[#f15a24] not-italic">*</i></span>
                  <input
                    name="email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    required
                    className="w-full min-w-0 border-0 border-b border-white/[0.17] bg-transparent pb-[13px] text-[13px] text-[#f4eee8] outline-none transition-colors placeholder:text-white/25 focus:border-[#f15a24]"
                  />
                </label>
                <label className="flex min-w-0 flex-col gap-[11px]">
                  <span className="text-[9px] font-bold tracking-[0.22em] text-white/45">CONTACT NUMBER</span>
                  <input
                    name="phone"
                    type="tel"
                    autoComplete="tel"
                    placeholder="+91 ..."
                    className="w-full min-w-0 border-0 border-b border-white/[0.17] bg-transparent pb-[13px] text-[13px] text-[#f4eee8] outline-none transition-colors placeholder:text-white/25 focus:border-[#f15a24]"
                  />
                </label>
                <label className="flex min-w-0 flex-col gap-[11px]">
                  <span className="text-[9px] font-bold tracking-[0.22em] text-white/45">YOUR LOCATION</span>
                  <input
                    name="location"
                    type="text"
                    autoComplete="address-level2"
                    placeholder="City / Country"
                    className="w-full min-w-0 border-0 border-b border-white/[0.17] bg-transparent pb-[13px] text-[13px] text-[#f4eee8] outline-none transition-colors placeholder:text-white/25 focus:border-[#f15a24]"
                  />
                </label>
              </div>

              <label className="flex min-w-0 flex-col gap-[11px]">
                <span className="text-[9px] font-bold tracking-[0.22em] text-white/45">
                  TELL US ABOUT YOUR IDEA <i className="text-[#f15a24] not-italic">*</i>
                </span>
                <textarea
                  name="message"
                  rows={4}
                  placeholder="A little context helps us understand what you’re looking to create..."
                  required
                  className="w-full min-w-0 resize-y border-0 border-b border-white/[0.17] bg-transparent pb-[13px] text-[13px] text-[#f4eee8] outline-none transition-colors placeholder:text-white/25 focus:border-[#f15a24]"
                />
              </label>

              <div className="flex flex-col gap-4 border-t border-white/10 pt-6 sm:flex-row sm:items-center sm:justify-between">
                <p className="max-w-[250px] text-[10px] leading-5 text-white/35">
                  Your details are used only to respond to this enquiry.
                </p>
                <button
                  type="submit"
                  className="inline-flex min-h-12 items-center justify-center gap-7 rounded-full border border-[#f15a24] bg-[#f15a24] px-[21px] text-[11px] font-bold text-[#090909] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#ff7848] hover:shadow-[0_10px_32px_rgba(241,90,36,0.2)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#ff8157]"
                >
                  Send your enquiry <span aria-hidden="true">↗</span>
                </button>
              </div>

              {submitted && (
                <p role="status" className="text-xs leading-5 text-[#ff9a76]">
                  Your email app should open with your enquiry ready to send. If it doesn&apos;t, email rayatva.co@gmail.com.
                </p>
              )}
            </form>
          </div>
        </section>

        <div className="mt-12 flex flex-wrap justify-between gap-3 border-t border-white/10 pt-4 text-[8px] font-semibold tracking-[0.2em] text-white/30 sm:mt-[70px]">
          <span>RAYATVA / MULTI-DIMENSIONAL GROWTH</span>
          <span>GOOD THINGS BEGIN WITH A CONVERSATION <b className="text-[11px] text-[#f15a24]">✳</b></span>
        </div>
      </div>
    </main>
  );
}
