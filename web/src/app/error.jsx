"use client";

import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";

export default function ErrorPage({ reset }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-black px-6 text-center text-white">
      <AlertTriangle className="h-8 w-8 text-red-400" />
      <p className="mt-3 text-xs uppercase tracking-widest text-zinc-500">500</p>
      <h1 className="mt-1 text-3xl font-light">Something went wrong</h1>
      <p className="mt-2 max-w-md text-sm text-zinc-400">
        An unexpected error occurred while loading this page. Please try again.
      </p>
      <div className="mt-6 flex gap-3">
        <button
          type="button"
          onClick={() => reset?.()}
          className="inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-2 text-xs font-medium text-black hover:bg-zinc-200"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Try again</span>
        </button>
        <Link
          href="/"
          className="rounded-full border border-white/15 px-5 py-2 text-xs text-white hover:bg-white/10"
        >
          Home
        </Link>
      </div>
    </main>
  );
}
