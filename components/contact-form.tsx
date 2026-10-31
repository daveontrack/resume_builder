"use client";

import { useState, type FormEvent } from "react";

const issueTypes = ["Billing", "My account", "Technical", "Feedback", "Other"] as const;

export function ContactForm() {
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");

    const form = event.currentTarget;
    const data = new FormData(form);
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: data.get("name"),
          email: data.get("email"),
          issueType: data.get("issueType"),
          message: data.get("message"),
        }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error || "Something went wrong. Please try again.");
      form.reset();
      setSent(true);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Something went wrong. Please try again.");
    } finally {
      setPending(false);
    }
  }

  if (sent) {
    return (
      <div className="rounded-2xl bg-[#eeedff] p-6 text-indigo-950 sm:p-8" role="status">
        <div className="grid size-11 place-items-center rounded-full bg-white text-xl text-indigo-600">✓</div>
        <h2 className="mt-5 text-xl font-semibold">Message received</h2>
        <p className="mt-2 text-sm leading-6 text-indigo-950/70">Thanks for reaching out. We&apos;ll get back to you at the email address you provided.</p>
        <button type="button" onClick={() => setSent(false)} className="mt-6 text-sm font-semibold text-indigo-700 underline underline-offset-4">
          Send another message
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="block text-sm font-medium text-slate-700">
          Name
          <input name="name" required maxLength={120} className="mt-2 w-full rounded-xl border border-[#e1e3eb] bg-white px-4 py-3 font-normal text-slate-900 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10" />
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Email
          <input name="email" type="email" required maxLength={320} className="mt-2 w-full rounded-xl border border-[#e1e3eb] bg-white px-4 py-3 font-normal text-slate-900 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10" />
        </label>
      </div>
      <label className="block text-sm font-medium text-slate-700">
        What can we help with?
        <select name="issueType" defaultValue="" required className="mt-2 w-full rounded-xl border border-[#e1e3eb] bg-white px-4 py-3 font-normal text-slate-900 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10">
          <option value="" disabled>Select an issue type</option>
          {issueTypes.map((type) => <option key={type}>{type}</option>)}
        </select>
      </label>
      <label className="block text-sm font-medium text-slate-700">
        Message
        <textarea name="message" required maxLength={5000} rows={7} placeholder="Tell us what&apos;s going on..." className="mt-2 w-full resize-y rounded-xl border border-[#e1e3eb] bg-white px-4 py-3 font-normal text-slate-900 outline-none placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10" />
      </label>
      {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      <p className="text-xs leading-5 text-slate-500">By sending this message, you agree that we may use your information to respond to your request.</p>
      <button type="submit" disabled={pending} className="w-full rounded-full bg-[#292754] px-5 py-3 font-medium text-white shadow-sm transition hover:bg-[#3b3973] disabled:opacity-60 sm:w-auto">
        {pending ? "Sending…" : "Send message"}
      </button>
    </form>
  );
}