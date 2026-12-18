"use client";

import dynamic from "next/dynamic";

// Three.js and Matter.js are browser-only; load them client-side, code-split
// out of the initial bundle.
export const Hero3D = dynamic(() => import("@/components/Hero3D"), { ssr: false });
export const PhysicsStrip = dynamic(() => import("@/components/PhysicsStrip"), { ssr: false });
