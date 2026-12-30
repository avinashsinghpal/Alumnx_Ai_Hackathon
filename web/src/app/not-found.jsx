import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-black px-6 text-center text-white">
      <p className="text-xs uppercase tracking-widest text-zinc-500">404</p>
      <h1 className="mt-2 text-3xl font-light">Page not found</h1>
      <p className="mt-2 max-w-md text-sm text-zinc-400">
        The page you requested does not exist or has moved.
      </p>
      <Link
        href="/"
        className="mt-6 inline-flex items-center gap-2 rounded-full bg-white px-5 py-2 text-xs font-medium text-black hover:bg-zinc-200"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Return home</span>
      </Link>
    </main>
  );
}
