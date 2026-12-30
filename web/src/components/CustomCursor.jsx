"use client";

import { useEffect, useRef, useState } from "react";

export function CustomCursor() {
  const outerRef = useRef(null);
  const innerRef = useRef(null);
  const positionRef = useRef({ x: -100, y: -100 });
  const targetRef = useRef({ x: -100, y: -100 });
  const isPointerRef = useRef(false);
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    const finePointer = window.matchMedia("(pointer: fine)").matches;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!finePointer || reducedMotion) return;

    setEnabled(true);
    let rafId;

    const lerp = (a, b, f) => a + (b - a) * f;

    const tick = () => {
      positionRef.current.x = lerp(positionRef.current.x, targetRef.current.x, 0.16);
      positionRef.current.y = lerp(positionRef.current.y, targetRef.current.y, 0.16);

      if (outerRef.current && innerRef.current) {
        const scale = isPointerRef.current ? 1.5 : 1;
        const innerScale = isPointerRef.current ? 0.5 : 1;
        outerRef.current.style.transform = `translate3d(${positionRef.current.x}px, ${positionRef.current.y}px, 0) translate(-50%, -50%) scale(${scale})`;
        innerRef.current.style.transform = `translate3d(${positionRef.current.x}px, ${positionRef.current.y}px, 0) translate(-50%, -50%) scale(${innerScale})`;
      }

      rafId = requestAnimationFrame(tick);
    };

    const onMouseMove = (e) => {
      targetRef.current = { x: e.clientX, y: e.clientY };
      const target = e.target;
      if (target && target instanceof HTMLElement) {
        const tag = target.tagName;
        const isInput = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
        isPointerRef.current =
          !isInput &&
          (window.getComputedStyle(target).cursor === "pointer" ||
            tag === "BUTTON" ||
            tag === "A");
      }
    };

    window.addEventListener("mousemove", onMouseMove, { passive: true });
    rafId = requestAnimationFrame(tick);

    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      cancelAnimationFrame(rafId);
    };
  }, []);

  if (!enabled) return null;

  return (
    <>
      <div
        ref={outerRef}
        aria-hidden="true"
        className="pointer-events-none fixed top-0 left-0 z-50 mix-blend-difference will-change-transform"
      >
        <div className="h-4 w-4 rounded-full border-2 border-white" />
      </div>
      <div
        ref={innerRef}
        aria-hidden="true"
        className="pointer-events-none fixed top-0 left-0 z-50 mix-blend-difference will-change-transform"
      >
        <div className="h-2 w-2 rounded-full bg-white" />
      </div>
    </>
  );
}
