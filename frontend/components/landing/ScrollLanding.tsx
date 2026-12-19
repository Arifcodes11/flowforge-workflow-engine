"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import Matter from "matter-js";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import dynamic from "next/dynamic";

const Hero3D = dynamic(() => import("@/components/landing/Hero3D"), { ssr: false });

type Kind = "trigger" | "action" | "control";
type Pill = { id: string; label: string; kind: Kind; dag: [number, number]; hero?: [number, number, number] };

const PILLS: Pill[] = [
  { id: "webhook", label: "webhook", kind: "trigger", dag: [10, 52], hero: [18, 72, -14] },
  { id: "http", label: "http.request", kind: "action", dag: [26, 52], hero: [34, 82, 8] },
  { id: "setvar", label: "set var", kind: "action", dag: [41, 52] },
  { id: "ifelse", label: "if / else", kind: "control", dag: [55, 52] },
  { id: "summarize", label: "ai.summarize", kind: "action", dag: [70, 34], hero: [66, 76, 12] },
  { id: "email", label: "send.email", kind: "action", dag: [83, 34], hero: [82, 68, -10] },
  { id: "publish", label: "publish", kind: "action", dag: [94, 34] },
  { id: "delay", label: "delay 2d", kind: "control", dag: [70, 70] },
  { id: "retry", label: "retry x3", kind: "control", dag: [83, 70], hero: [86, 84, -8] },
  { id: "log", label: "log", kind: "action", dag: [94, 70] },
];
const EDGES: [string, string, boolean][] = [
  ["webhook", "http", false], ["http", "setvar", false], ["setvar", "ifelse", false],
  ["ifelse", "summarize", true], ["summarize", "email", false], ["email", "publish", false],
  ["ifelse", "delay", true], ["delay", "retry", true], ["retry", "log", true],
];
const HERO_PILLS = PILLS.filter((p) => p.hero);

function PillEl({ p, className = "", style }: { p: Pill; className?: string; style?: React.CSSProperties }) {
  return <span className={`lp-pill lp-pill-${p.kind} ${className}`} style={style} data-pill={p.id}>{p.label}</span>;
}

export default function ScrollLanding() {
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const sphereScrollRef = useRef(0);
  const [mode, setMode] = useState<"throw" | "dag">("throw");
  const apiRef = useRef<{ setMode: (m: "throw" | "dag") => void } | null>(null);

  useEffect(() => {
    const root = rootRef.current!;
    const stage = stageRef.current!;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const mobile = window.innerWidth < 640;
    gsap.registerPlugin(ScrollTrigger);
    gsap.defaults({ force3D: true });
    gsap.ticker.lagSmoothing(0);
    ScrollTrigger.config({ ignoreMobileResize: true });

    /* ---------- Lenis + global chrome ---------- */
    let lenis: Lenis | null = null;
    const progress = root.querySelector<HTMLElement>(".lp-progress")!;
    const dots = root.querySelector<HTMLElement>(".lp-dots")!;
    const nav = document.querySelector<HTMLElement>(".nav");
    const setProgress = gsap.quickSetter(progress, "scaleX");
    const setDots = gsap.quickSetter(dots, "y", "px");
    const navTo = nav ? gsap.quickTo(nav, "yPercent", { duration: 0.45, ease: "power3.out" }) : null;
    let lastY = window.scrollY;
    let scrollVel = 0;
    let maxScroll = 1;
    const measureScroll = () => { maxScroll = Math.max(1, document.documentElement.scrollHeight - innerHeight); };
    measureScroll();
    const onScrollChrome = (y: number, vel: number) => {
      scrollVel = vel;
      setProgress(gsap.utils.clamp(0, 1, y / maxScroll));
      // Transform-only 0.3x parallax; modulo the 26px grid avoids repainting a huge fixed layer.
      setDots(-((y * 0.3) % 26));
      if (navTo) navTo(y > 140 && y > lastY + 4 ? -110 : 0);
      if (Math.abs(y - lastY) > 4) lastY = y;
    };
    const tickerFns: ((time: number, deltaTime: number) => void)[] = [];
    if (!reduced) {
      lenis = new Lenis({ lerp: 0.1, wheelMultiplier: 1, smoothWheel: true, syncTouch: false });
      lenis.on("scroll", (e: { scroll: number; velocity: number }) => {
        ScrollTrigger.update();
        onScrollChrome(e.scroll, e.velocity);
      });
      // One clock for Lenis, GSAP/ScrollTrigger, Matter and (via gsap.ticker) Three.js.
      const lenisTick = (time: number) => lenis?.raf(time * 1000);
      tickerFns.push(lenisTick);
      gsap.ticker.add(lenisTick);
    } else {
      const h = () => onScrollChrome(window.scrollY, 0);
      addEventListener("scroll", h, { passive: true });
      (root as unknown as { _h?: () => void })._h = h;
    }

    /* ---------- Playground physics ---------- */
    const pillEls = new Map<string, HTMLElement>();
    stage.querySelectorAll<HTMLElement>("[data-pill]").forEach((el) => pillEls.set(el.dataset.pill!, el));
    const activePills = mobile ? PILLS.slice(0, 6) : PILLS;
    if (mobile) PILLS.slice(6).forEach((p) => { const el = pillEls.get(p.id); if (el) el.style.opacity = "0"; });

    const engine = Matter.Engine.create();
    engine.gravity.y = 1;
    const W = () => stage.clientWidth, H = () => stage.clientHeight;
    const walls = [
      Matter.Bodies.rectangle(W() / 2, H() - 42, W() * 2, 60, { isStatic: true }), // floor above stage footer
      Matter.Bodies.rectangle(-30, H() / 2, 60, H() * 3, { isStatic: true }),
      Matter.Bodies.rectangle(W() + 30, H() / 2, 60, H() * 3, { isStatic: true }),
    ];
    Matter.Composite.add(engine.world, walls);
    const bodies = new Map<string, Matter.Body>();
    const pillSize = new Map<string, { w: number; h: number }>();
    PILLS.forEach((p) => {
      const el = pillEls.get(p.id)!;
      pillSize.set(p.id, { w: el.offsetWidth || 110, h: el.offsetHeight || 38 });
    });
    activePills.forEach((p, i) => {
      const { w, h } = pillSize.get(p.id)!;
      const body = Matter.Bodies.rectangle(
        (0.12 + (i % 5) * 0.19) * W(), -80 - Math.floor(i / 5) * 90 - (i % 3) * 40, w, h,
        { chamfer: { radius: h / 2 }, restitution: 0.35, friction: 0.6, frictionAir: 0.012, angle: (i % 2 ? -1 : 1) * 0.18 },
      );
      bodies.set(p.id, body);
      Matter.Composite.add(engine.world, body);
    });

    let physicsOn = true;
    let stageVisible = false;
    let dropped = reduced;
    if (reduced) {
      // static pile along the floor
      activePills.forEach((p, i) => {
        const b = bodies.get(p.id)!;
        Matter.Body.setPosition(b, { x: (0.14 + (i % 5) * 0.18) * W(), y: H() - 46 - Math.floor(i / 5) * 44 });
        Matter.Body.setAngle(b, (i % 2 ? -1 : 1) * 0.1);
      });
    }
    const gauge = root.querySelector<HTMLElement>(".lp-gauge-fill")!;
    const gaugeText = root.querySelector<HTMLElement>(".lp-gauge-text")!;
    const trailShown = new Map<string, number>();
    const renderPills = (alpha = 1) => {
      bodies.forEach((b, id) => {
        const el = pillEls.get(id)!;
        const { w, h } = pillSize.get(id)!;
        const prev = (b as Matter.Body & { _prev?: { x: number; y: number; a: number } })._prev;
        const x = prev ? prev.x + (b.position.x - prev.x) * alpha : b.position.x;
        const y = prev ? prev.y + (b.position.y - prev.y) * alpha : b.position.y;
        const a = prev ? prev.a + (b.angle - prev.a) * alpha : b.angle;
        el.style.transform = `translate3d(${x - w / 2}px, ${y - h / 2}px, 0) rotate(${a}rad)`;
        const trail = Math.round(Math.min(1, Math.abs(b.velocity.y) / 14) * 20) / 20;
        if (trailShown.get(id) !== trail) { trailShown.set(id, trail); el.style.setProperty("--trail", String(trail)); }
      });
    };
    renderPills();
    // Fixed-timestep physics with render interpolation: identical motion at 60/120Hz, no dt judder.
    const STEP = 1000 / 60;
    let accumulator = 0;
    let gaugeShown = "";
    const physTick = (_time: number, deltaTime: number) => {
      if (!physicsOn || !stageVisible || !dropped || document.hidden) { accumulator = 0; return; }
      const target = scrollVel < -0.5 ? -0.35 : gsap.utils.clamp(0.6, 3.2, 1 + Math.abs(scrollVel) * 0.14);
      engine.gravity.y += (target - engine.gravity.y) * 0.06;
      gauge.style.transform = `scaleX(${gsap.utils.clamp(0.05, 1, engine.gravity.y / 3.2)})`;
      const label = `gravity.y = ${engine.gravity.y.toFixed(1)}`;
      if (label !== gaugeShown) { gaugeShown = label; gaugeText.textContent = label; }
      accumulator += Math.min(deltaTime, 100);
      let steps = 0;
      while (accumulator >= STEP && steps < 4) {
        bodies.forEach((b) => {
          (b as Matter.Body & { _prev?: { x: number; y: number; a: number } })._prev =
            { x: b.position.x, y: b.position.y, a: b.angle };
        });
        Matter.Engine.update(engine, STEP);
        accumulator -= STEP;
        steps++;
      }
      if (steps === 4) accumulator = 0; // drop backlog instead of spiral-of-death catch-up
      renderPills(gsap.utils.clamp(0, 1, accumulator / STEP));
    };
    tickerFns.push(physTick);
    gsap.ticker.add(physTick);
    const stageIO = new IntersectionObserver(([e]) => {
      stageVisible = e.isIntersecting;
      if (e.isIntersecting) dropped = true;
    }, { threshold: 0.15 });
    stageIO.observe(stage);

    /* drag + throw */
    let drag: { id: string; lastX: number; lastY: number; vx: number; vy: number } | null = null;
    const onDown = (e: PointerEvent) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>("[data-pill]");
      if (!el || !physicsOn) return;
      const b = bodies.get(el.dataset.pill!);
      if (!b) return;
      drag = { id: el.dataset.pill!, lastX: e.clientX, lastY: e.clientY, vx: 0, vy: 0 };
      Matter.Body.setStatic(b, true);
      el.setPointerCapture(e.pointerId);
      e.preventDefault();
    };
    const onMove = (e: PointerEvent) => {
      if (!drag) return;
      const b = bodies.get(drag.id)!;
      const r = stage.getBoundingClientRect();
      drag.vx = e.clientX - drag.lastX; drag.vy = e.clientY - drag.lastY;
      drag.lastX = e.clientX; drag.lastY = e.clientY;
      Matter.Body.setPosition(b, {
        x: gsap.utils.clamp(50, W() - 50, e.clientX - r.left),
        y: gsap.utils.clamp(30, H() - 24, e.clientY - r.top),
      });
      Matter.Body.setAngle(b, gsap.utils.clamp(-0.5, 0.5, drag.vx * 0.02));
      renderPills();
    };
    const onUp = () => {
      if (!drag) return;
      const b = bodies.get(drag.id)!;
      Matter.Body.setStatic(b, false);
      Matter.Body.setVelocity(b, { x: gsap.utils.clamp(-22, 22, drag.vx * 1.15), y: gsap.utils.clamp(-22, 22, drag.vy * 1.15) });
      Matter.Body.setAngularVelocity(b, drag.vx * 0.004);
      drag = null;
    };
    stage.addEventListener("pointerdown", onDown);
    stage.addEventListener("pointermove", onMove);
    stage.addEventListener("pointerup", onUp);
    stage.addEventListener("pointercancel", onUp);

    /* ---------- Snap to DAG ---------- */
    const edgeEls = Array.from(stage.querySelectorAll<SVGLineElement>(".lp-edge"));
    const labelEls = Array.from(stage.querySelectorAll<HTMLElement>(".lp-edge-label"));
    const caption = root.querySelector<HTMLElement>(".lp-caption")!;
    const sceneTag = root.querySelector<HTMLElement>(".lp-scene-tag")!;
    let stageW = W(), stageH = H();
    const dagCache = new Map<string, [number, number]>();
    const dagPos = (p: Pill): [number, number] => {
      const cached = dagCache.get(p.id);
      if (cached) return cached;
      const { w, h } = pillSize.get(p.id)!;
      const x = mobile ? 8 + (p.dag[0] - 8) * 0.92 : p.dag[0];
      const pos: [number, number] = [(x / 100) * stageW - w / 2, (p.dag[1] / 100) * stageH - h / 2];
      dagCache.set(p.id, pos);
      return pos;
    };
    const layoutEdges = () => {
      stageW = W(); stageH = H(); dagCache.clear();
      PILLS.forEach((p) => { const el = pillEls.get(p.id)!; pillSize.set(p.id, { w: el.offsetWidth || 110, h: el.offsetHeight || 38 }); });
      const svg = stage.querySelector<SVGSVGElement>(".lp-edges")!;
      svg.setAttribute("viewBox", `0 0 ${stageW} ${stageH}`);
      edgeEls.forEach((line, i) => {
        const [a, b] = EDGES[i];
        const pa = PILLS.find((p) => p.id === a)!, pb = PILLS.find((p) => p.id === b)!;
        const [ax, ay] = dagPos(pa), [bx, by] = dagPos(pb);
        const ea = pillSize.get(a)!, eb = pillSize.get(b)!;
        line.setAttribute("x1", String(ax + ea.w / 2));
        line.setAttribute("y1", String(ay + ea.h / 2));
        line.setAttribute("x2", String(bx + eb.w / 2));
        line.setAttribute("y2", String(by + eb.h / 2));
        const len = Math.hypot(bx - ax, by - ay);
        line.style.strokeDasharray = EDGES[i][2] ? "5 6" : String(len);
        line.dataset.len = String(len);
      });
      // true/false labels near if/else branches
      const ifEl = pillSize.get("ifelse")!;
      const [ix, iy] = dagPos(PILLS.find((p) => p.id === "ifelse")!);
      if (labelEls[0]) { labelEls[0].style.left = `${ix + ifEl.w + 14}px`; labelEls[0].style.top = `${iy - 26}px`; }
      if (labelEls[1]) { labelEls[1].style.left = `${ix + ifEl.w + 14}px`; labelEls[1].style.top = `${iy + ifEl.h + 8}px`; }
    };
    layoutEdges();

    let manualOverride = false;
    const snapEase = gsap.parseEase("back.out(1.35)");
    let captionState = "";
    let snapFrom: Map<string, { x: number; y: number; a: number }> | null = null;
    const applySnap = (t: number) => {
      if (t > 0 && !snapFrom) {
        snapFrom = new Map();
        PILLS.forEach((p) => {
          const b = bodies.get(p.id);
          const sz = pillSize.get(p.id)!;
          snapFrom!.set(p.id, b
            ? { x: b.position.x - sz.w / 2, y: b.position.y - sz.h / 2, a: b.angle }
            : { x: stageW / 2, y: stageH + 60, a: 0 });
        });
        physicsOn = false;
        if (mobile) PILLS.slice(6).forEach((p) => { pillEls.get(p.id)!.style.opacity = "1"; });
      }
      PILLS.forEach((p, i) => {
        const el = pillEls.get(p.id)!;
        const from = snapFrom?.get(p.id) ?? { x: 0, y: 0, a: 0 };
        const [tx, ty] = dagPos(p);
        const local = gsap.utils.clamp(0, 1, t * 1.45 - i * 0.045);
        const e = snapEase(local);
        el.style.transform = `translate3d(${from.x + (tx - from.x) * e}px, ${from.y + (ty - from.y) * e}px, 0) rotate(${from.a * (1 - e)}rad)`;
        if (trailShown.get(p.id) !== 0) { trailShown.set(p.id, 0); el.style.setProperty("--trail", "0"); }
      });
      const edgeT = gsap.utils.clamp(0, 1, (t - 0.45) / 0.55);
      edgeEls.forEach((line, i) => {
        const len = Number(line.dataset.len || 200);
        const lt = gsap.utils.clamp(0, 1, edgeT * 1.6 - i * 0.07);
        line.style.opacity = lt > 0 ? "1" : "0";
        if (!EDGES[i][2]) line.style.strokeDashoffset = String(len * (1 - lt));
      });
      labelEls.forEach((l) => { l.style.opacity = String(gsap.utils.clamp(0, 1, (t - 0.6) / 0.3)); });
      stage.style.setProperty("--grid-dot", t > 0.5 ? "#3a3a3a" : "#262626");
      const dag = t > 0.85;
      const nextCaption = dag ? "dag" : "throw";
      if (nextCaption !== captionState) {
        captionState = nextCaption;
        caption.textContent = dag ? "9 edges · 1 branch · 0 cycles" : "drag the pills · throw them";
        sceneTag.textContent = dag ? "● SCENE B · SNAPPED INTO A DAG" : "● SCENE A · GRAVITY LINKED TO SCROLL";
      }
      if (t === 0 && snapFrom) {
        snapFrom = null;
        physicsOn = true;
        bodies.forEach((b) => Matter.Body.setVelocity(b, { x: (Math.random() - 0.5) * 6, y: -2 }));
        if (mobile) PILLS.slice(6).forEach((p) => { pillEls.get(p.id)!.style.opacity = "0"; });
      }
    };
    const snapState = { t: 0 };
    apiRef.current = {
      setMode: (m) => {
        manualOverride = true;
        setMode(m);
        gsap.to(snapState, {
          t: m === "dag" ? 1 : 0, duration: reduced ? 0 : 1.25, ease: "power4.inOut", overwrite: "auto",
          onUpdate: () => applySnap(snapState.t),
        });
      },
    };

    /* ---------- Scroll choreography ---------- */
    const ctxGsap = gsap.context(() => {
      if (reduced) return;
      // heading line reveals
      gsap.utils.toArray<HTMLElement>(".lp-reveal").forEach((el) => {
        gsap.fromTo(el, { y: 40, opacity: 0 }, {
          y: 0, opacity: 1, duration: 0.85, ease: "power4.out",
          scrollTrigger: { trigger: el, start: "top 88%", once: true },
        });
      });
      // iris boundaries
      gsap.utils.toArray<HTMLElement>(".lp-iris").forEach((el) => {
        gsap.fromTo(el, { scale: 0.4, opacity: 0 }, {
          scale: 1.6, opacity: 0.5, ease: "none",
          scrollTrigger: { trigger: el, start: "top bottom", end: "top 30%", scrub: true, invalidateOnRefresh: true },
        });
      });
      // hero pin: sphere rotates, pills fall away
      const heroTl = gsap.timeline({
        scrollTrigger: {
          trigger: ".lp-hero", start: "top top", end: "+=150%", pin: true, scrub: true, anticipatePin: 1, invalidateOnRefresh: true,
          onUpdate: (self) => { sphereScrollRef.current = self.progress; },
        },
      });
      heroTl.to(".lp-hero-pill", {
        y: () => innerHeight * 0.95, rotation: (i) => (i % 2 ? 160 : -160),
        stagger: 0.06, ease: "power2.in", duration: 1,
      }, 0.15)
        .to(".lp-hero-copy", { y: -60, opacity: 0.25, duration: 1, ease: "none" }, 0)
        .to(".lp-scroll-hint", { opacity: 0, duration: 0.3 }, 0);

      const scrubFill = root.querySelector<HTMLElement>(".lp-scrub-fill");
      const setScrub = scrubFill ? gsap.quickSetter(scrubFill, "scaleX") : null;
      let modeShown: "throw" | "dag" = "throw";
      // playground pin + scrub snap (40% -> 70%)
      const playTl = gsap.timeline({
        scrollTrigger: {
          trigger: ".lp-playground", start: "top top", end: "+=160%", pin: true, scrub: true, anticipatePin: 1, invalidateOnRefresh: true,
          onUpdate: (self) => { setScrub?.(self.progress); },
        },
      });
      const scrubState = { t: 0 };
      playTl.to(scrubState, {
        t: 1, duration: 0.3, ease: "none",
        onUpdate: () => { if (!manualOverride) { snapState.t = scrubState.t; applySnap(scrubState.t); const m = scrubState.t > 0.85 ? "dag" : scrubState.t < 0.1 ? "throw" : modeShown; if (m !== modeShown) { modeShown = m; setMode(m); } } },
      }, 0.4)
        .to({}, { duration: 0.3 }, 0.7)
        .to(".lp-stage-wrap", { scale: 0.92, opacity: 0.55, duration: 0.18, ease: "none" }, 0.86);

      // durability beats
      const dur = gsap.timeline({
        scrollTrigger: { trigger: ".lp-durability", start: "top top", end: "+=180%", pin: true, scrub: true, anticipatePin: 1, invalidateOnRefresh: true },
      });
      dur.fromTo(".lp-beat1 .lp-step", { opacity: 0.25 }, { opacity: 1, stagger: 0.12, duration: 0.5 }, 0)
        .fromTo(".lp-beat2", { filter: "grayscale(0) brightness(1)" }, { filter: "grayscale(1) brightness(0.55)", duration: 0.25 }, 0.85)
        .fromTo(".lp-killed", { scale: 2.2, opacity: 0, rotation: -18 }, { scale: 1, opacity: 1, rotation: -8, duration: 0.18, ease: "power4.in" }, 0.95)
        .to(".lp-beat2", { x: -3, duration: 0.03, repeat: 5, yoyo: true }, 1.05)
        .fromTo(".lp-offline", { textContent: 0 }, {
          textContent: 2, duration: 0.4, snap: { textContent: 1 },
          onUpdate: function () { const el = root.querySelector(".lp-offline"); if (el) el.textContent = `${Math.round(Number((this.targets()[0] as HTMLElement).textContent))} days offline`; },
        }, 1.0)
        .fromTo(".lp-beat3", { filter: "brightness(0.45)" }, { filter: "brightness(1)", duration: 0.4 }, 1.55)
        .fromTo(".lp-beat3 .lp-step", { opacity: 0.25 }, { opacity: 1, stagger: 0.12, duration: 0.5 }, 1.6);
      const logEl = root.querySelector<HTMLElement>(".lp-log3");
      if (logEl) {
        const full = logEl.dataset.full || "";
        const logState = { n: 0 };
        dur.to(logState, {
          n: full.length, duration: 0.45, ease: "none",
          onUpdate: () => { logEl.textContent = full.slice(0, Math.round(logState.n)); },
        }, 1.75);
      }

      // features stagger
      gsap.fromTo(".lp-bento-card", { y: 56, opacity: 0 }, {
        y: 0, opacity: 1, stagger: 0.09, duration: 0.8, ease: "power4.out", clearProps: "transform",
        scrollTrigger: { trigger: ".lp-features", start: "top 74%", once: true },
      });
      // CTA headline scale + typing
      gsap.fromTo(".lp-cta h2", { scale: 0.88, opacity: 0 }, {
        scale: 1, opacity: 1, duration: 0.95, ease: "power4.out",
        scrollTrigger: { trigger: ".lp-cta", start: "top 72%", once: true },
      });
      const term = root.querySelector<HTMLElement>(".lp-term-text");
      if (term) {
        const full = term.dataset.full || "";
        ScrollTrigger.create({
          trigger: ".lp-cta", start: "top 65%", once: true,
          onEnter: () => {
            let i = 0;
            const iv = setInterval(() => { term.textContent = full.slice(0, ++i); if (i >= full.length) clearInterval(iv); }, 55);
          },
        });
      }
    }, root);

    /* bento tilt + spotlight, magnetic buttons */
    const cleanups: (() => void)[] = [];
    if (!reduced && matchMedia("(hover: hover)").matches) {
      root.querySelectorAll<HTMLElement>(".lp-bento-card").forEach((card) => {
        gsap.set(card, { transformPerspective: 900 });
        const rotX = gsap.quickTo(card, "rotationX", { duration: 0.55, ease: "power3.out" });
        const rotY = gsap.quickTo(card, "rotationY", { duration: 0.55, ease: "power3.out" });
        let spotQueued = false;
        const move = (e: MouseEvent) => {
          const r = card.getBoundingClientRect();
          const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
          rotX((0.5 - y) * 5); rotY((x - 0.5) * 5);
          if (!spotQueued) {
            spotQueued = true;
            requestAnimationFrame(() => {
              spotQueued = false;
              card.style.setProperty("--spot-x", `${x * 100}%`);
              card.style.setProperty("--spot-y", `${y * 100}%`);
            });
          }
        };
        const leave = () => { rotX(0); rotY(0); };
        card.addEventListener("mousemove", move); card.addEventListener("mouseleave", leave);
        cleanups.push(() => { card.removeEventListener("mousemove", move); card.removeEventListener("mouseleave", leave); });
      });
      root.querySelectorAll<HTMLElement>(".lp-magnetic").forEach((btn) => {
        const xTo = gsap.quickTo(btn, "x", { duration: 0.45, ease: "power3.out" });
        const yTo = gsap.quickTo(btn, "y", { duration: 0.45, ease: "power3.out" });
        const move = (e: MouseEvent) => {
          const r = btn.getBoundingClientRect();
          xTo((e.clientX - r.left - r.width / 2) * 0.28);
          yTo((e.clientY - r.top - r.height / 2) * 0.28);
        };
        const leave = () => { gsap.to(btn, { x: 0, y: 0, duration: 0.65, ease: "elastic.out(1,0.45)", overwrite: "auto" }); };
        btn.addEventListener("mousemove", move); btn.addEventListener("mouseleave", leave);
        cleanups.push(() => { btn.removeEventListener("mousemove", move); btn.removeEventListener("mouseleave", leave); });
      });
    }

    let resizeTimer = 0;
    const onResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        layoutEdges(); measureScroll();
        if (snapState.t > 0) applySnap(snapState.t);
        ScrollTrigger.refresh();
      }, 140);
    };
    addEventListener("resize", onResize);
    ScrollTrigger.refresh();
    document.fonts?.ready.then(() => { layoutEdges(); measureScroll(); ScrollTrigger.refresh(); }).catch(() => {});

    return () => {
      cleanups.forEach((f) => f());
      removeEventListener("resize", onResize);
      const h = (root as unknown as { _h?: () => void })._h;
      if (h) removeEventListener("scroll", h);
      stage.removeEventListener("pointerdown", onDown);
      stage.removeEventListener("pointermove", onMove);
      stage.removeEventListener("pointerup", onUp);
      stage.removeEventListener("pointercancel", onUp);
      stageIO.disconnect();
      tickerFns.forEach((f) => gsap.ticker.remove(f));
      window.clearTimeout(resizeTimer);
      lenis?.destroy();
      ctxGsap.revert();
      Matter.Engine.clear(engine);
      if (nav) nav.style.transform = "";
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const steps = ["webhook", "http.request", "ai.summarize", "delay 2d", "send.email", "log"];
  const beatSteps = (variant: 1 | 2 | 3) => (
    <ul className="lp-steps">
      {steps.map((s, i) => {
        let right = "pending";
        if (variant === 1) right = i < 3 ? "done" : s === "delay 2d" ? "sleeping" : "pending";
        if (variant === 2) right = i < 3 ? "journaled" : s === "delay 2d" ? "worker lost" : "pending";
        if (variant === 3) right = i < 3 ? "from journal" : s === "delay 2d" ? "done" : s === "send.email" ? "running" : "pending";
        const active = (variant === 1 && s === "delay 2d") || (variant === 3 && s === "send.email");
        return (
          <li key={s} className={`lp-step ${active ? "lp-step-active" : ""} ${i < 3 && variant !== 2 ? "lp-step-done" : ""}`}>
            <span className="lp-dot" /> {s} <span className="lp-step-right">{right}</span>
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="lp" ref={rootRef}>
      <div className="lp-progress" aria-hidden />
      <div className="lp-dots" aria-hidden />

      {/* HERO */}
      <section className="lp-hero">
        <Hero3D scrollRef={sphereScrollRef} />
        <div className="lp-hero-copy">
          <span className="lp-eyebrow">● DURABLE WORKFLOW ENGINE · JAVA 21</span>
          <h1>Workflows that survive<br /><span className="lp-hl">crashes.</span></h1>
          <p>Build visual automations that pause, crash, restart and pick up<br />exactly where they stopped. Even two days later.</p>
          <div className="lp-actions">
            <Link href="/register" className="lp-btn lp-btn-white">Start building</Link>
            <a href="#playground" className="lp-btn lp-btn-ghost">Watch it crash</a>
          </div>
        </div>
        {HERO_PILLS.map((p) => (
          <PillEl key={p.id} p={p} className="lp-hero-pill"
            style={{ left: `${p.hero![0]}%`, top: `${p.hero![1]}%`, transform: `rotate(${p.hero![2]}deg)` }} />
        ))}
        <div className="lp-scroll-hint">SCROLL · PILLS FALL INTO THE NEXT SCENE<span /></div>
      </section>

      {/* PLAYGROUND */}
      <section className="lp-section lp-playground" id="playground">
        <div className="lp-iris" aria-hidden />
        <div className="lp-head">
          <div>
            <span className="lp-kicker">01 / PLAYGROUND</span>
            <h2 className="lp-reveal">Drop the nodes. Feel the<br />engine.</h2>
          </div>
          <p className="lp-head-note">Scroll to drop real workflow nodes. Drag and throw them. Then scroll once more and watch the pile snap into a DAG.</p>
        </div>
        <div className="lp-stage-wrap">
          <div className="lp-stage" ref={stageRef}>
            <span className="lp-scene-tag">● SCENE A · GRAVITY LINKED TO SCROLL</span>
            <div className="lp-gauge">
              <span>SCROLL VELOCITY</span>
              <div className="lp-gauge-bar"><div className="lp-gauge-fill" /></div>
              <span className="lp-gauge-text">gravity.y = 1.0</span>
            </div>
            <svg className="lp-edges" aria-hidden>
              {EDGES.map(([a, b, dashed]) => (
                <line key={`${a}-${b}`} className="lp-edge" stroke={dashed ? "#8a8a8a" : "#d4d4d4"} strokeWidth="1.5" style={{ opacity: 0 }} />
              ))}
            </svg>
            <span className="lp-edge-label" style={{ opacity: 0 }}>true</span>
            <span className="lp-edge-label" style={{ opacity: 0 }}>false</span>
            {PILLS.map((p) => <PillEl key={p.id} p={p} className="lp-stage-pill" />)}
            <div className="lp-floor-glow" aria-hidden />
            <div className="lp-stage-foot">
              <div className="lp-toggle" role="group" aria-label="Playground mode">
                <button className={mode === "throw" ? "on" : ""} onClick={() => apiRef.current?.setMode("throw")}>Throw</button>
                <button className={mode === "dag" ? "on" : ""} onClick={() => apiRef.current?.setMode("dag")}>Snap to DAG</button>
              </div>
              <span className="lp-caption">drag the pills · throw them</span>
              <span className="lp-legend">● trigger&nbsp;&nbsp;○ action&nbsp;&nbsp;◇ control</span>
            </div>
          </div>
          <div className="lp-scrub"><span>SCROLL 40 → 70%</span><div className="lp-scrub-bar"><div className="lp-scrub-fill" /></div><span>PILLS SPRING INTO PLACE · EDGES DRAW IN · GRID BRIGHTENS</span></div>
        </div>
      </section>

      {/* DURABILITY */}
      <section className="lp-section lp-durability" id="durability">
        <div className="lp-iris" aria-hidden />
        <div className="lp-head">
          <div>
            <span className="lp-kicker">02 / DURABILITY</span>
            <h2 className="lp-reveal">Pull the plug. Lose nothing.</h2>
          </div>
          <p className="lp-head-note">Three beats, scrubbed by scroll. The run ticks forward, the server dies, and the replay picks up on the exact step it stopped at.</p>
        </div>
        <div className="lp-beats">
          <article className="lp-beat lp-beat1">
            <header><span>BEAT 1 · RUNNING</span><span className="lp-chip">● run #2841</span></header>
            {beatSteps(1)}
            <pre className="lp-log">engine.log{"\n"}step 3 ok · committed to journal{"\n"}<b>step 4 · timer armed for +2d</b></pre>
          </article>
          <article className="lp-beat lp-beat2">
            <header><span>BEAT 2 · KILL -9</span><span className="lp-chip lp-offline">0 days offline</span></header>
            <span className="lp-killed">PROCESS KILLED</span>
            {beatSteps(2)}
            <pre className="lp-log">engine.log{"\n"}SIGKILL · worker-1 lost{"\n"}journal intact · state preserved</pre>
          </article>
          <article className="lp-beat lp-beat3">
            <header><span>BEAT 3 · REPLAY</span><span className="lp-chip lp-chip-white">resumed</span></header>
            {beatSteps(3)}
            <pre className="lp-log lp-log3" data-full={"engine.log\nresume #2841 from step 4\n0 duplicate side effects"}>engine.log</pre>
          </article>
        </div>
      </section>

      {/* FEATURES */}
      <section className="lp-section lp-features" id="features">
        <div className="lp-iris" aria-hidden />
        <span className="lp-kicker">03 / WHY IT STANDS OUT</span>
        <h2 className="lp-reveal">Built like an engine. Not a<br />toy.</h2>
        <div className="lp-bento">
          <article className="lp-bento-card lp-bento-wide">
            <span className="lp-bento-tag">● journal.append(step 4)</span>
            <h3>Durable execution</h3>
            <p>Every step is journaled before it moves on. Crash mid-run and the engine replays from the journal, never from zero.</p>
          </article>
          <article className="lp-bento-card lp-bento-white">
            <span className="lp-bento-tag">retry x3 · idempotent</span>
            <h3>Retries + idempotent effects</h3>
            <p>Retry with backoff and never send the same email twice.</p>
          </article>
          <article className="lp-bento-card">
            <span className="lp-bento-tag">DAG · 9 edges</span>
            <h3>Visual DAG builder</h3>
            <p>Drag nodes, wire branches, ship the graph as the source of truth.</p>
          </article>
          <article className="lp-bento-card">
            <span className="lp-bento-tag">http · ai · email · delay</span>
            <h3>Real node types</h3>
            <p>Triggers, actions and control flow that run for real, not stubs.</p>
          </article>
          <article className="lp-bento-card">
            <span className="lp-bento-tag">spring boot 3 · postgres</span>
            <h3>Java 21 engine</h3>
            <p>Virtual threads keep thousands of sleeping runs cheap.</p>
          </article>
          <article className="lp-bento-card lp-bento-strip">
            <h3>Honest MVP scope</h3>
            <p>Clear about what ships today and what comes next.</p>
            <span className="lp-bento-tag">NO VAPORWARE</span>
          </article>
        </div>
      </section>

      {/* CTA */}
      <section className="lp-cta">
        <div className="lp-iris" aria-hidden />
        {["publish", "retry x3", "log", "webhook"].map((label, i) => (
          <span key={label} className={`lp-pill ${i === 3 ? "lp-pill-trigger" : i === 1 ? "lp-pill-control" : "lp-pill-action"} lp-rain`}
            style={{ left: `${[10, 84, 78, 14][i]}%`, animationDelay: `${i * 1.7}s`, top: `${[16, 22, 74, 82][i]}%` }}>{label}</span>
        ))}
        <span className="lp-term">$ <span className="lp-term-text" data-full="./gradlew bootRun" /><span className="lp-caret" /></span>
        <h2>Build a workflow that<br />outlives your server.</h2>
        <div className="lp-actions">
          <Link href="/register" className="lp-btn lp-btn-white lp-magnetic">Start building</Link>
          <a href="https://github.com/Arifcodes11/flowforge-workflow-engine" target="_blank" rel="noreferrer" className="lp-btn lp-btn-ghost lp-magnetic">View on GitHub</a>
        </div>
      </section>
    </div>
  );
}
