"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import gsap from "gsap";

/**
 * Three.js hero: a wireframe globe wrapped in a node topology - the visual
 * metaphor for a workflow graph running around the world. Pauses when the
 * tab is hidden, renders a single static frame for prefers-reduced-motion,
 * and uses fewer points on small screens.
 */
export default function Hero3D({ scrollRef }: { scrollRef?: React.RefObject<number> }) {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isMobile = window.innerWidth < 700;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, mount.clientWidth / mount.clientHeight, 0.1, 100);
    camera.position.z = 7;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile ? 1.25 : 1.5));
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    mount.appendChild(renderer.domElement);

    const group = new THREE.Group();
    group.position.x = 0; // centered behind hero copy, matching target frame
    scene.add(group);

    const globe = new THREE.LineSegments(
      new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(2.35, 1)),
      new THREE.LineBasicMaterial({ color: 0x8a8a8a, transparent: true, opacity: 0.32 }),
    );
    group.add(globe);

    // Workflow nodes scattered on a sphere, connected like a DAG.
    const nodeCount = isMobile ? 26 : 48;
    const positions: THREE.Vector3[] = [];
    for (let i = 0; i < nodeCount; i++) {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / nodeCount);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      positions.push(new THREE.Vector3(
        2.55 * Math.sin(phi) * Math.cos(theta),
        2.55 * Math.cos(phi),
        2.55 * Math.sin(phi) * Math.sin(theta),
      ));
    }
    const nodeGeo = new THREE.BufferGeometry().setFromPoints(positions);
    group.add(new THREE.Points(nodeGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.07 })));

    const edgePoints: THREE.Vector3[] = [];
    for (let i = 0; i < nodeCount; i++) {
      const next = positions[(i + 3) % nodeCount];
      if (positions[i].distanceTo(next) < 2.4) edgePoints.push(positions[i], next);
    }
    group.add(new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(edgePoints),
      new THREE.LineBasicMaterial({ color: 0xd4d4d4, transparent: true, opacity: 0.45 }),
    ));

    let mouseX = 0, mouseY = 0;
    const onMouse = (e: MouseEvent) => {
      mouseX = (e.clientX / window.innerWidth - 0.5) * 0.6;
      mouseY = (e.clientY / window.innerHeight - 0.5) * 0.4;
    };
    window.addEventListener("mousemove", onMouse);

    const onResize = () => {
      if (!mount.clientWidth || !mount.clientHeight) return;
      camera.aspect = mount.clientWidth / mount.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(mount.clientWidth, mount.clientHeight);
    };
    window.addEventListener("resize", onResize);

    // Pause rendering when the hero scrolls offscreen (saves GPU/battery).
    let onScreen = true;
    const observer = new IntersectionObserver(
      (entries) => { onScreen = entries[0]?.isIntersecting ?? true; },
      { threshold: 0.02 },
    );
    observer.observe(mount);

    let autoRot = 0;
    let smoothScroll = scrollRef?.current ?? 0;
    let smoothMouseX = 0, smoothMouseY = 0;
    const render = (deltaTime = 16.7) => {
      const dt = Math.min(deltaTime, 50) / 1000;
      autoRot += dt * 0.13;
      // Frame-rate independent damping so scroll/mouse rotation never steps.
      const k = 1 - Math.exp(-dt * 7);
      smoothScroll += ((scrollRef?.current ?? 0) - smoothScroll) * k;
      smoothMouseX += (mouseX - smoothMouseX) * k;
      smoothMouseY += (mouseY - smoothMouseY) * k;
      group.rotation.y = autoRot + smoothScroll * Math.PI * 1.8;
      group.rotation.x = smoothMouseY;
      group.rotation.z = smoothMouseX * 0.25;
      renderer.render(scene, camera);
    };
    // Shared GSAP clock with Lenis/ScrollTrigger/Matter — one rAF for the page.
    const tick = (_time: number, deltaTime: number) => {
      if (!document.hidden && onScreen) render(deltaTime);
    };
    if (reduced) {
      render(); // one static frame
    } else {
      gsap.ticker.add(tick);
    }

    return () => {
      gsap.ticker.remove(tick);
      observer.disconnect();
      window.removeEventListener("mousemove", onMouse);
      window.removeEventListener("resize", onResize);
      renderer.dispose();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments || obj instanceof THREE.Points) {
          obj.geometry.dispose();
          (obj.material as THREE.Material).dispose();
        }
      });
      mount.removeChild(renderer.domElement);
    };
  }, []);

  return <div ref={mountRef} className="lp-sphere" aria-hidden="true" />;
}
