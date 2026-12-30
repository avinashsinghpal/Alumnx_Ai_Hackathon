import Link from "next/link";
import { ArrowRight, MessageSquare, ShieldCheck } from "lucide-react";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col justify-center px-6 py-16">
      <div className="mb-4 inline-flex w-fit items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs text-zinc-300">
        <ShieldCheck className="h-3.5 w-3.5 text-blue-400" />
        <span>Alumnx AI Labs</span>
      </div>
      <h1 className="text-4xl font-light tracking-tight text-white sm:text-5xl">
        Learn AI by building it. Get hired for it.
      </h1>
      <p className="mt-4 max-w-2xl text-base text-zinc-400">
        Official AI assistant for Alumnx AI Labs programs, curriculum guidance, and resume-based
        job matching.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link
          href="/login"
          className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-medium text-black transition hover:bg-zinc-200"
        >
          <span>Sign in</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
        <Link
          href="/register"
          className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-white/10"
        >
          <MessageSquare className="h-4 w-4" />
          <span>Create account</span>
        </Link>
      </div>
    </main>
  );
}
