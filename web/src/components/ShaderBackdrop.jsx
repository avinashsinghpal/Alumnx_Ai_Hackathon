"use client";

import { useEffect, useState } from "react";
import { ChromaFlow, Shader, Swirl } from "shaders/react";

function canUseWebGL() {
  if (typeof window === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext("webgl2") || canvas.getContext("webgl"))
    );
  } catch {
    return false;
  }
}

export function ShaderBackdrop() {
  const [useShader, setUseShader] = useState(false);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!reduced && canUseWebGL()) {
      setUseShader(true);
    }
  }, []);

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0"
      style={{
        background:
          "radial-gradient(circle at 20% 20%, rgba(18,117,216,0.45), transparent 55%), radial-gradient(circle at 80% 75%, rgba(225,145,54,0.38), transparent 55%), linear-gradient(135deg, #07101f 0%, #090b10 50%, #140d07 100%)",
      }}
    >
      {useShader ? (
        <Shader className="h-full w-full">
          <Swirl
            colorA="#1275d8"
            colorB="#e19136"
            speed={0.65}
            detail={0.8}
            blend={50}
            coarseX={40}
            coarseY={40}
            mediumX={40}
            mediumY={40}
            fineX={40}
            fineY={40}
          />
          <ChromaFlow
            baseColor="#0066ff"
            upColor="#0066ff"
            downColor="#1275d8"
            leftColor="#e19136"
            rightColor="#e19136"
            intensity={0.85}
            radius={1.8}
            momentum={24}
            maskType="alpha"
            opacity={0.92}
          />
        </Shader>
      ) : null}
      <div className="absolute inset-0 bg-black/35" />
    </div>
  );
}
