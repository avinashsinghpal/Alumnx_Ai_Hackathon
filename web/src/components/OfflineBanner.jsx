"use client";

import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";

export function OfflineBanner() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    setOffline(!navigator.onLine);
    const onOffline = () => setOffline(true);
    const onOnline = () => setOffline(false);
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
    };
  }, []);

  if (!offline) return null;

  return (
    <div
      role="status"
      className="fixed right-4 bottom-4 z-50 flex items-center gap-2 rounded-full border border-amber-500/40 bg-zinc-900/95 px-4 py-2 text-xs text-amber-300 shadow-lg backdrop-blur"
    >
      <WifiOff className="h-3.5 w-3.5" />
      <span>You appear to be offline. Reconnecting when network returns.</span>
    </div>
  );
}
