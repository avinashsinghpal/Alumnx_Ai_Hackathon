import Link from "next/link";
import { ShieldAlert } from "lucide-react";

export default function ForbiddenPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-black px-6 text-center text-white">
      <ShieldAlert className="h-8 w-8 text-amber-400" />
      <p className="mt-3 text-xs uppercase tracking-widest text-zinc-500">403</p>
      <h1 className="mt-1 text-3xl font-light">Access denied</h1>
      <p className="mt-2 max-w-md text-sm text-zinc-400">
        You do not have permission to view this page.
      </p>
      <Link
        href="/chat"
        className="mt-6 rounded-full bg-white px-5 py-2 text-xs font-medium text-black hover:bg-zinc-200"
      >
        Go to Chat
      </Link>
    </main>
  );
}
