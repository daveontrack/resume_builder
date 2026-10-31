import Image from "next/image";
import Link from "next/link";
import { EmailSignIn } from "@/components/email-sign-in";
import { Logo } from "@/components/landing/logo";
import hill from "@/public/images/scene-hill.jpg";

export const metadata = { title: "Sign in" };

export default function SignIn() {
  return (
    <div className="grid min-h-svh flex-1 bg-[#f7f8fb] lg:grid-cols-[0.9fr_1.1fr]">
      <div className="relative hidden overflow-hidden bg-[#292754] lg:block">
        <Image src={hill} alt="" placeholder="blur" priority sizes="50vw" className="absolute inset-0 size-full object-cover" />
        <div className="absolute inset-0 bg-[#292754]/45 mix-blend-multiply" />
        <p className="absolute bottom-10 left-10 max-w-sm text-2xl font-semibold tracking-tight text-white [text-shadow:0_2px_20px_rgb(15_23_42/0.5)]">
          Your story, clearly told.
        </p>
      </div>

      <div className="flex flex-col px-6 py-8 sm:px-12 lg:px-20">
        <Logo />
        <div className="m-auto w-full max-w-sm py-16">
          <p className="text-xs font-semibold tracking-[0.18em] text-indigo-600 uppercase">Welcome back</p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight text-[#25243f]">Welcome to DawitLaunch</h1>
          <p className="mt-2 text-slate-600">Sign in to create, tailor, and download your resumes. New here? This creates your free account.</p>

          <EmailSignIn />

          <p className="mt-10 text-xs text-slate-500">
            We use your email to identify your account and keep your resumes private.{" "}
            <Link href="/privacy" className="underline underline-offset-2">
              How we handle your data
            </Link>
            . By continuing, you agree to the{" "}
            <Link href="/terms" className="underline underline-offset-2">
              Terms of Service
            </Link>
            .
          </p>
        </div>
      </div>
    </div>
  );
}
