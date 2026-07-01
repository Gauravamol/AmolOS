"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

/**
 * SentinelOS cyber particle network background.
 * Lightweight: a few hundred points connected by lines, pointer-reactive.
 * Rendered on a fixed full-screen canvas behind all content.
 */
export function ThreeBackground({ density = 0.6 }: { density?: number }) {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    // Respect reduced-motion preference: render a static, lighter scene.
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 1, 1000);
    camera.position.z = 220;

    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setClearColor(0x000000, 0);
    mount.appendChild(renderer.domElement);

    // ---- Particles ----
    const isMobile = window.innerWidth < 768;
    const count = Math.floor((isMobile ? 90 : 160) * density * (prefersReduced ? 0.4 : 1));
    const spread = 600;

    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * spread * 1.4;
      positions[i * 3 + 1] = (Math.random() - 0.5) * spread;
      positions[i * 3 + 2] = (Math.random() - 0.5) * spread * 0.6;
      velocities[i * 3] = (Math.random() - 0.5) * 0.12;
      velocities[i * 3 + 1] = (Math.random() - 0.5) * 0.12;
      velocities[i * 3 + 2] = (Math.random() - 0.5) * 0.04;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));

    // Soft circular sprite for glowing dots
    const sprite = makeGlowSprite();
    const mat = new THREE.PointsMaterial({
      size: isMobile ? 2.4 : 2.8,
      map: sprite,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      color: new THREE.Color("#22e3ff"),
      opacity: 0.9,
    });
    const points = new THREE.Points(geo, mat);
    scene.add(points);

    // ---- Connection lines ----
    const lineMat = new THREE.LineBasicMaterial({
      color: new THREE.Color("#3a7bff"),
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
    });
    const lineGeo = new THREE.BufferGeometry();
    const maxLines = count * 8;
    const linePositions = new Float32Array(maxLines * 6);
    lineGeo.setAttribute("position", new THREE.BufferAttribute(linePositions, 3));
    const lines = new THREE.LineSegments(lineGeo, lineMat);
    scene.add(lines);

    const connectDist = isMobile ? 70 : 90;

    // ---- Pointer ----
    const pointer = new THREE.Vector2(-9999, -9999);
    const onMove = (e: PointerEvent) => {
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
    };
    window.addEventListener("pointermove", onMove);

    // ---- Resize ----
    const onResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener("resize", onResize);

    // ---- Animate ----
    let raf = 0;
    const tmp = new THREE.Vector3();
    const tmp2 = new THREE.Vector3();
    let frame = 0;

    const animate = () => {
      if (prefersReduced) {
        // Static frame only — no continuous redraw.
        renderer.render(scene, camera);
        return;
      }
      raf = requestAnimationFrame(animate);
      frame++;

      const pos = geo.attributes.position.array as Float32Array;

      for (let i = 0; i < count; i++) {
        pos[i * 3] += velocities[i * 3];
        pos[i * 3 + 1] += velocities[i * 3 + 1];
        pos[i * 3 + 2] += velocities[i * 3 + 2];

        // wrap
        if (pos[i * 3] > spread * 0.7) pos[i * 3] = -spread * 0.7;
        if (pos[i * 3] < -spread * 0.7) pos[i * 3] = spread * 0.7;
        if (pos[i * 3 + 1] > spread * 0.5) pos[i * 3 + 1] = -spread * 0.5;
        if (pos[i * 3 + 1] < -spread * 0.5) pos[i * 3 + 1] = spread * 0.5;
      }
      geo.attributes.position.needsUpdate = true;

      // pointer parallax
      points.rotation.y += (pointer.x * 0.15 - points.rotation.y) * 0.02;
      points.rotation.x += (-pointer.y * 0.1 - points.rotation.x) * 0.02;
      lines.rotation.copy(points.rotation);

      // build line segments between near points
      let li = 0;
      for (let i = 0; i < count; i++) {
        tmp.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
        for (let j = i + 1; j < count; j++) {
          tmp2.set(pos[j * 3], pos[j * 3 + 1], pos[j * 3 + 2]);
          const d = tmp.distanceTo(tmp2);
          if (d < connectDist && li < maxLines) {
            linePositions[li * 6] = pos[i * 3];
            linePositions[li * 6 + 1] = pos[i * 3 + 1];
            linePositions[li * 6 + 2] = pos[i * 3 + 2];
            linePositions[li * 6 + 3] = pos[j * 3];
            linePositions[li * 6 + 4] = pos[j * 3 + 1];
            linePositions[li * 6 + 5] = pos[j * 3 + 2];
            li++;
          }
        }
      }
      // zero out the rest so stale lines don't render
      for (let k = li; k < maxLines; k++) {
        linePositions[k * 6] = linePositions[k * 6 + 1] = linePositions[k * 6 + 2] = 0;
        linePositions[k * 6 + 3] = linePositions[k * 6 + 4] = linePositions[k * 6 + 5] = 0;
      }
      lineGeo.attributes.position.needsUpdate = true;
      lineGeo.setDrawRange(0, li * 2);

      // subtle color pulse
      const t = frame * 0.005;
      mat.color.setHSL(0.52 + Math.sin(t) * 0.04, 0.9, 0.6);

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("resize", onResize);
      mount.removeChild(renderer.domElement);
      geo.dispose();
      lineGeo.dispose();
      mat.dispose();
      lineMat.dispose();
      sprite.dispose();
      renderer.dispose();
    };
  }, [density]);

  return (
    <div
      ref={mountRef}
      aria-hidden
      className="fixed inset-0 -z-10 pointer-events-none"
    />
  );
}

function makeGlowSprite(): THREE.Texture {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.25, "rgba(120,220,255,0.9)");
  grad.addColorStop(0.55, "rgba(40,120,255,0.35)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}
