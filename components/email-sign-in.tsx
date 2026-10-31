"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export function EmailSignIn() {
  const router = useRouter();
  const [mode, setMode] = useState<"sign-in" | "sign-up">("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPending(true);
    setMessage("");
    setError("");

    const result =
      mode === "sign-in"
        ? await authClient.auth.signInWithPassword({ email, password })
        : await authClient.auth.signUp({
            email,
            password,
            options: {
              emailRedirectTo: `${window.location.origin}/auth/callback?next=/dashboard`,
            },
          });

    if (result.error) {
      setError(result.error.message);
      setPending(false);
      return;
    }

    if (mode === "sign-up" && !result.data.session) {
      setMessage("Check your email to confirm your account, then come back to sign in.");
      setPending(false);
      return;
    }

    router.push("/dashboard");
  };

  const isSignIn = mode === "sign-in";

  return (
    <div className="mt-8">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="email" className="text-sm font-medium text-slate-700">
            Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="mt-1 w-full rounded-xl border border-[#e1e3eb] bg-white px-3.5 py-3 text-slate-900 outline-none ring-indigo-500 focus:ring-4 focus:ring-indigo-500/10"
          />
        </div>

        <div>
          <label htmlFor="password" className="text-sm font-medium text-slate-700">
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete={isSignIn ? "current-password" : "new-password"}
            minLength={6}
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="mt-1 w-full rounded-xl border border-[#e1e3eb] bg-white px-3.5 py-3 text-slate-900 outline-none ring-indigo-500 focus:ring-4 focus:ring-indigo-500/10"
          />
        </div>

        <button
          type="submit"
          disabled={pending}
          className="w-full rounded-full bg-[#292754] px-4 py-3 font-medium text-white shadow-sm transition hover:bg-[#3b3973] disabled:opacity-60"
        >
          {pending ? "Please wait…" : isSignIn ? "Sign in" : "Create account"}
        </button>
      </form>

      {message && <p className="mt-3 text-sm text-emerald-700">{message}</p>}
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-600">
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={() => {
          setMode(isSignIn ? "sign-up" : "sign-in");
          setMessage("");
          setError("");
        }}
        className="mt-5 text-sm text-indigo-600 underline underline-offset-2"
      >
        {isSignIn ? "Need an account? Create one" : "Already have an account? Sign in"}
      </button>
    </div>
  );
}