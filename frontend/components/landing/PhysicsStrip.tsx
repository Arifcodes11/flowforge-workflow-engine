"use client";

import { useEffect, useRef } from "react";
import Matter from "matter-js";

// Body-count cap: a fixed set of 10 chips, never user-generated bodies.
const MAX_BODIES = 10;
const LABELS = ["webhook", "http", "delay 2d", "if / else", "email", "ai summarize", "retry", "log", "set var", "publish"];

/**
 * Matter.js physics strip: workflow-node chips fall, stack and collide.
 * Drag and throw them with mouse or touch. Static layout for
 * prefers-reduced-motion.
 */
export default function PhysicsStrip() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const width = wrap.clientWidth;
    const height = 260;
    canvas.width = width;
    canvas.height = height;

    const engine = Matter.Engine.create();
    const world = engine.world;
    const wallOpts: Matter.IBodyDefinition = { isStatic: true, render: { visible: false } };
    Matter.World.add(world, [
      Matter.Bodies.rectangle(width / 2, height + 25, width + 100, 50, wallOpts),
      Matter.Bodies.rectangle(-25, height / 2, 50, height * 2, wallOpts),
      Matter.Bodies.rectangle(width + 25, height / 2, 50, height * 2, wallOpts),
    ]);

    const chips = LABELS.slice(0, MAX_BODIES).map((label, i) => {
      const w = Math.max(92, label.length * 9 + 28);
      const body = Matter.Bodies.rectangle(
        70 + (i % 5) * ((width - 120) / 4),
        30 + Math.floor(i / 5) * 70,
        w, 40,
        { chamfer: { radius: 20 }, restitution: 0.45, friction: 0.35, label },
      );
      Matter.Body.setAngle(body, (i % 3 - 1) * 0.12);
      return body;
    });
    Matter.World.add(world, chips);

    const mouse = Matter.Mouse.create(canvas);
    const mouseConstraint = Matter.MouseConstraint.create(engine, {
      mouse,
      constraint: { stiffness: 0.2, render: { visible: false } },
    });
    Matter.World.add(world, mouseConstraint);
    // Let the page scroll on touch outside a drag.
    mouse.element.removeEventListener("mousewheel", (mouse as unknown as { mousewheel: EventListener }).mousewheel);
    mouse.element.removeEventListener("DOMMouseScroll", (mouse as unknown as { mousewheel: EventListener }).mousewheel);

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      ctx.font = "600 13px ui-monospace, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const chip of chips) {
        const { x, y } = chip.position;
        const w = (chip.bounds.max.x - chip.bounds.min.x);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(chip.angle);
        const chipW = Math.max(92, chip.label.length * 9 + 28);
        ctx.beginPath();
        ctx.roundRect(-chipW / 2, -20, chipW, 40, 20);
        ctx.fillStyle = "#171717";
        ctx.fill();
        ctx.strokeStyle = "#d4d4d4";
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = "#f5f5f5";
        ctx.fillText(chip.label, 0, 1);
        ctx.restore();
        void w;
      }
    };

    if (reduced) {
      for (let i = 0; i < 90; i++) Matter.Engine.update(engine, 1000 / 60);
      draw();
    } else {
      const loop = () => {
        if (!document.hidden) {
          Matter.Engine.update(engine, 1000 / 60);
          draw();
        }
        raf = requestAnimationFrame(loop);
      };
      loop();
    }

    return () => {
      cancelAnimationFrame(raf);
      Matter.World.clear(world, false);
      Matter.Engine.clear(engine);
    };
  }, []);

  return (
    <div className="physics-wrap" ref={wrapRef}>
      <canvas ref={canvasRef} aria-label="Interactive physics playground of workflow node chips - drag and throw them" />
    </div>
  );
}
