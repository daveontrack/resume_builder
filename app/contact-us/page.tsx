import Link from "next/link";
import { ContactForm } from "@/components/contact-form";
import { Logo } from "@/components/landing/logo";
import { SUPPORT_EMAIL } from "@/components/ui";

export const metadata = { title: "Contact us" };

export default function ContactUs() {
  return (
    <div className="min-h-svh bg-[#f7f8fb]">
      <header className="border-b border-[#e8e9ef] bg-white/90">
        <div className="mx-auto flex h-[72px] max-w-6xl items-center justify-between px-4 sm:px-8">
          <Logo />
          <Link href="/auth/sign-in" className="rounded-full bg-[#292754] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#3b3973]">Sign in</Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-14 sm:px-8 sm:py-20">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold tracking-[0.18em] text-indigo-600 uppercase">Support</p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight text-[#25243f] sm:text-5xl">How can we help?</h1>
          <p className="mx-auto mt-4 max-w-xl text-lg leading-8 text-slate-500">Have a question about your resume, account, billing, or DawitLaunch? Send us a message and our support team will get back to you.</p>
        </div>

        <div className="mx-auto mt-12 grid max-w-5xl gap-6 lg:grid-cols-[0.72fr_1.28fr]">
          <aside className="rounded-2xl bg-[#292754] p-7 text-white sm:p-9">
            <p className="text-sm font-medium text-indigo-200">Get in touch</p>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight">We&apos;re here to help you move forward.</h2>
            <p className="mt-4 text-sm leading-6 text-white/70">For account, billing, or product questions, email us directly or use the form. We usually reply within one business day.</p>
            <div className="mt-10 border-t border-white/15 pt-6">
              <p className="text-xs font-semibold tracking-[0.14em] text-indigo-200 uppercase">Email support</p>
              <a href={`mailto:${SUPPORT_EMAIL}`} className="mt-2 inline-block text-sm font-medium text-white underline decoration-white/30 underline-offset-4 hover:decoration-white">{SUPPORT_EMAIL}</a>
            </div>
            <Link href="/" className="mt-10 inline-block text-sm font-medium text-indigo-200 hover:text-white">Back to home →</Link>
          </aside>
          <section className="app-card p-6 sm:p-9" aria-labelledby="contact-form-title">
            <h2 id="contact-form-title" className="text-xl font-semibold text-[#25243f]">Send us a message</h2>
            <p className="mt-2 text-sm text-slate-500">Fill out the form below and we&apos;ll route your request to the right person.</p>
            <div className="mt-7"><ContactForm /></div>
          </section>
        </div>
      </main>
    </div>
  );
}