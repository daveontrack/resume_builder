"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Dialog } from "@/components/dialog";
import { button, Loading, Meter, Sparkle } from "@/components/ui";
import { COST } from "@/lib/resume";
import { openBillingPortal, PLANS, refreshBilling, setCancelAtPeriodEnd, startCheckout, usage, useAppState } from "@/lib/store";

const onDark =
  "rounded-full px-4 py-2 text-sm font-medium text-slate-300 transition hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white";

const formatDate = (iso: string) => new Date(iso).toLocaleDateString("en", { month: "long", day: "numeric", year: "numeric" });

export function Billing() {
  const state = useAppState();
  const [dialog, setDialog] = useState<"checkout" | "cancel" | null>(null);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState("");

  if (!state) return <Loading />;
  const u = usage(state);
  const pro = state.plan === "pro";
  const close = () => setDialog(null);

  // Checkout and the portal are Stripe pages; on failure we stay here and say so.
  const openStripe = (open: () => Promise<void>) => {
    setOpening(true);
    setError("");
    open()
      .catch(() => setError("Couldn't reach Stripe. Check your connection and try again."))
      .finally(() => setOpening(false));
  };

  return (
    <>
      <p className="text-xs font-semibold tracking-[0.16em] text-indigo-600 uppercase">Workspace</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#25243f]">Billing</h1>
      <p className="mt-2 text-slate-500">Your plan, credits, and subscription.</p>

      <section className="mt-8 grid gap-4 lg:grid-cols-3">
        <div className={`rounded-3xl p-6 sm:p-8 lg:col-span-1 ${pro ? "bg-slate-900 text-white" : "bg-white ring-1 ring-slate-200"}`}>
          <p className={pro ? "text-indigo-200" : "text-slate-500"}>Current plan</p>
          <p className="mt-1 text-4xl font-semibold tracking-tight">
            {u.plan.name}
            <span className={`ml-2 text-base font-normal ${pro ? "text-slate-400" : "text-slate-500"}`}>
              {pro ? "$9 / month" : "$0"}
            </span>
          </p>
          <p className={`mt-3 text-sm ${pro ? "text-slate-300" : "text-slate-600"}`}>
            {!pro && "10 lifetime AI credits and 2 saved resumes."}
            {pro && !state.cancelAtPeriodEnd && `Renews on ${formatDate(state.periodEnd)}.`}
            {pro && state.cancelAtPeriodEnd && `Renewal is off. Pro stays active until ${formatDate(state.periodEnd)}.`}
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            {!pro && (
              <button type="button" className={button.primary} onClick={() => (setError(""), setDialog("checkout"))}>
                Upgrade to Pro
              </button>
            )}
            {pro && (
              <button type="button" className={`${button.secondary} ring-0`} disabled={opening} onClick={() => openStripe(openBillingPortal)}>
                {opening ? "Opening…" : "Manage payment method"}
              </button>
            )}
            {pro && !state.cancelAtPeriodEnd && (
              <button type="button" className={onDark} onClick={() => setDialog("cancel")}>
                Cancel subscription
              </button>
            )}
            {pro && state.cancelAtPeriodEnd && (
              <button type="button" className={onDark} onClick={() => setCancelAtPeriodEnd(false)}>
                Resume subscription
              </button>
            )}
          </div>
          {pro && error && (
            <p role="alert" className="mt-3 text-sm text-red-300">
              {error}
            </p>
          )}
        </div>

        <Meter
          label="AI credits left"
          value={u.credits}
          max={u.plan.credits}
          hint={pro ? "Pro credits reset each billing month and don't roll over." : "Free credits are a one-time grant."}
        />
        <Meter
          label="Saved resumes"
          value={u.resumes}
          max={u.plan.resumes}
          hint="Over the limit after a downgrade? Everything stays editable and downloadable."
        />
      </section>

      <section className="mt-12">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <p className="text-sm font-medium text-indigo-700">Choose what fits</p>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight">Compare plans</h2>
            <p className="mt-2 max-w-xl text-sm text-slate-600">Start free, then upgrade when you need more room and monthly AI credits.</p>
          </div>
          <p className="text-sm text-slate-500">Prices in USD</p>
        </div>

        <div className="mt-6 grid gap-4 md:hidden">
          {[
            {
              key: "free",
              name: "Free",
              price: "$0",
              period: "forever",
              description: "Everything you need to build and download your first resumes.",
              features: [
                `${PLANS.free.resumes} saved resumes`,
                `${PLANS.free.credits} AI credits, one time`,
                "Unlimited watermark-free PDFs",
                "Job tailoring included",
              ],
            },
            {
              key: "pro",
              name: "Pro",
              price: "$9",
              period: "per month",
              description: "More resumes and fresh AI credits every billing month.",
              features: [
                `${PLANS.pro.resumes} saved resumes`,
                `${PLANS.pro.credits} AI credits every billing month`,
                "Unlimited watermark-free PDFs",
                "Cancel anytime from the billing portal",
              ],
            },
          ].map((plan) => {
            const current = state.plan === plan.key;
            return (
              <article key={plan.key} className={`rounded-3xl p-6 ${plan.key === "pro" ? "bg-slate-900 text-white" : "bg-white ring-1 ring-slate-200"}`}>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="text-lg font-semibold">{plan.name}</h3>
                    <p className={`mt-1 text-sm ${plan.key === "pro" ? "text-slate-300" : "text-slate-500"}`}>{plan.description}</p>
                  </div>
                  {current && <span className="rounded-full bg-indigo-100 px-2.5 py-1 text-xs font-medium text-indigo-700">Current</span>}
                </div>
                <p className="mt-6 text-3xl font-semibold tracking-tight">
                  {plan.price} <span className={`text-sm font-normal ${plan.key === "pro" ? "text-slate-400" : "text-slate-500"}`}>{plan.period}</span>
                </p>
                <ul className={`mt-6 space-y-3 text-sm ${plan.key === "pro" ? "text-slate-200" : "text-slate-600"}`}>
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex gap-2">
                      <span className={`mt-0.5 ${plan.key === "pro" ? "text-indigo-300" : "text-indigo-600"}`} aria-hidden>✓</span>
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
                {plan.key === "pro" && !current && (
                  <button type="button" className={`${button.primary} mt-6 w-full bg-white text-slate-900 hover:bg-slate-100`} onClick={() => (setError(""), setDialog("checkout"))}>
                    Upgrade to Pro
                  </button>
                )}
                {current && <p className={`mt-6 text-sm font-medium ${plan.key === "pro" ? "text-indigo-200" : "text-slate-500"}`}>Your current plan</p>}
              </article>
            );
          })}
        </div>

        <div className="mt-6 hidden overflow-hidden rounded-3xl bg-white ring-1 ring-slate-200 md:block">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Comparison of Free and Pro plans</caption>
            <thead>
              <tr className="border-b border-slate-200">
                <th scope="col" className="w-1/2 p-6 font-medium text-slate-500">Feature</th>
                <th scope="col" className={`p-6 font-semibold ${state.plan === "free" ? "bg-indigo-50 text-indigo-900" : "text-slate-900"}`}>
                  <span className="flex items-center gap-2">Free {state.plan === "free" && <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-medium text-indigo-700">Current</span>}</span>
                  <span className="mt-1 block text-2xl tracking-tight">$0 <span className="text-sm font-normal text-slate-500">forever</span></span>
                </th>
                <th scope="col" className={`p-6 font-semibold ${state.plan === "pro" ? "bg-indigo-50 text-indigo-900" : "text-slate-900"}`}>
                  <span className="flex items-center gap-2">Pro {state.plan === "pro" && <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-medium text-indigo-700">Current</span>}</span>
                  <span className="mt-1 block text-2xl tracking-tight">$9 <span className="text-sm font-normal text-slate-500">per month</span></span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {[
                ["Saved resumes", PLANS.free.resumes, PLANS.pro.resumes],
                ["AI credits", `${PLANS.free.credits}, one time`, `${PLANS.pro.credits} every billing month`],
                ["PDF downloads", "Unlimited, no watermark", "Unlimited, no watermark"],
                ["Job tailoring", "Included", "Included"],
                ["Billing", "No card required", "Cancel anytime"],
              ].map(([feature, free, proValue]) => (
                <tr key={String(feature)}>
                  <th scope="row" className="p-5 font-medium text-slate-600">{feature}</th>
                  <td className={`p-5 ${state.plan === "free" ? "bg-indigo-50/60" : ""}`}>{free}</td>
                  <td className={`p-5 font-medium ${state.plan === "pro" ? "bg-indigo-50/60" : ""}`}>{proValue}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-500">
          <span className="flex items-center gap-1.5 text-indigo-700">
            <Sparkle /> Credit costs:
          </span>
          <span>Improve bullet · {COST.bullet}</span>
          <span>Write summary · {COST.summary}</span>
          <span>Tailor to a job · {COST.tailor}</span>
        </p>
        <p className="mt-2 text-sm text-slate-500">
          Prices in USD before applicable taxes. Refund requests are handled by{" "}
          <Link href="/account" className="underline underline-offset-2">
            support
          </Link>
          .
        </p>
      </section>

      <Dialog open={dialog === "checkout"} onClose={close} title="Upgrade to Pro">
        <p>
          <span className="font-medium text-slate-900">DawitLaunch Pro · $9.00 / month</span>
          <br />
          20 saved resumes and 200 AI credits every billing month. Cancel anytime.
        </p>
        <p className="mt-3 rounded-lg bg-slate-50 p-3 text-xs">You&apos;ll pay on Stripe&apos;s secure checkout page.</p>
        {error && (
          <p role="alert" className="mt-3 text-sm text-red-700">
            {error}
          </p>
        )}
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" className={button.secondary} onClick={close}>
            Not now
          </button>
          <button type="button" className={button.primary} disabled={opening} onClick={() => openStripe(startCheckout)}>
            {opening ? "Opening checkout…" : "Continue to checkout"}
          </button>
        </div>
      </Dialog>

      <Dialog open={dialog === "cancel"} onClose={close} title="Cancel Pro?">
        <p>
          Renewal stops, and you keep Pro until {pro && formatDate(state.periodEnd)}. After that, all your resumes stay
          editable and downloadable; you just can&apos;t create new ones above the Free limit.
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" className={button.secondary} onClick={close}>
            Keep Pro
          </button>
          <button
            type="button"
            className={button.danger}
            onClick={() => {
              setCancelAtPeriodEnd(true);
              close();
            }}
          >
            Cancel renewal
          </button>
        </div>
      </Dialog>
    </>
  );
}

export function BillingSuccess() {
  const state = useAppState();
  const [verified, setVerified] = useState(false);
  const [failed, setFailed] = useState(false);

  // The redirect here proves nothing; Pro shows up once Stripe reports the payment. Ask Stripe every 2s for ~30s.
  useEffect(() => {
    let stopped = false;
    (async () => {
      for (let i = 0; i < 15 && !stopped; i++) {
        const account = await refreshBilling().catch(() => null);
        if (account?.plan === "pro") return setVerified(true);
        await new Promise((r) => setTimeout(r, 2000));
      }
      if (!stopped) setFailed(true);
    })();
    return () => {
      stopped = true;
    };
  }, []);

  if (!state) return <Loading />;

  return (
    <div className="mx-auto max-w-md rounded-3xl bg-white p-8 text-center ring-1 ring-slate-200 sm:p-10" aria-live="polite">
      {failed ? (
        <>
          <h1 className="text-2xl font-semibold tracking-tight">We couldn&apos;t confirm your subscription</h1>
          <p role="alert" className="mt-2 text-slate-600">
            If you paid, Pro can take a little longer to appear. Refresh this page in a minute, or contact support if it
            doesn&apos;t.
          </p>
          <Link href="/billing" className={`${button.secondary} mt-8`}>
            Back to billing
          </Link>
        </>
      ) : verified ? (
        <>
          <div className="mx-auto grid size-14 place-items-center rounded-full bg-indigo-50 text-indigo-600">
            <Sparkle className="size-6" />
          </div>
          <h1 className="mt-5 text-2xl font-semibold tracking-tight">You&apos;re on Pro</h1>
          <p className="mt-2 text-slate-600">
            {usage(state).credits} AI credits and room for {PLANS.pro.resumes} resumes are ready.
          </p>
          <Link href="/dashboard" className={`${button.primary} mt-8`}>
            Back to resumes
          </Link>
        </>
      ) : (
        <>
          <div className="mx-auto size-10 animate-spin rounded-full border-4 border-indigo-100 border-t-indigo-600" aria-hidden />
          <h1 className="mt-5 text-2xl font-semibold tracking-tight">Confirming your subscription…</h1>
          <p className="mt-2 text-slate-600">This usually takes a few seconds. It&apos;s safe to leave this page.</p>
        </>
      )}
    </div>
  );
}
