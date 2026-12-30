import { Loader2 } from "lucide-react";

export default function Loading() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-black text-white">
      <div className="flex items-center gap-3 rounded-full border border-white/15 bg-white/5 px-5 py-2.5">
        <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none text-blue-400" />
        <span className="text-xs font-medium tracking-wide text-zinc-200">
          Alumnx AI Labs
        </span>
      </div>
    </div>
  );
}
