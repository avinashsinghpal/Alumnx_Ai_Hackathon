"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

export function RouteProgress() {
  const pathname = usePathname();
  const [active, setActive] = useState(false);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;

    setActive(true);
    const timer = setTimeout(() => setActive(false), 260);
    return () => clearTimeout(timer);
  }, [pathname]);

  if (!active) return null;

  return (
    <div
      aria-hidden="true"
      className="fixed top-0 right-0 left-0 z-50 h-0.5 bg-gradient-to-r from-[#1275d8] via-[#0066ff] to-[#e19136]"
    />
  );
}
