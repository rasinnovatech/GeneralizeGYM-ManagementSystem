'use client';

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/**
 * Decorative 3D background for the landing page: a dumbbell, a kettlebell and a weight plate,
 * built from simple shapes (no model files). Each one appears beside its page section, spins,
 * and turns as the page scrolls. It sits behind the content, ignores the pointer, and does nothing
 * for people who prefer reduced motion or devices without WebGL.
 */

const steel = (color = 0xa9bbdd) => new THREE.MeshStandardMaterial({ color, metalness: 0.92, roughness: 0.26 });
const blueMetal = () => new THREE.MeshStandardMaterial({ color: 0x2563eb, metalness: 0.65, roughness: 0.28, emissive: 0x1d4ed8, emissiveIntensity: 0.35 });

function dumbbell(): THREE.Group {
  const g = new THREE.Group();
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 3.3, 32), steel());
  bar.rotation.z = Math.PI / 2;
  g.add(bar);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const radius = 0.66 - i * 0.1;
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.22, 56), i === 0 ? blueMetal() : steel(0x7f95c4));
      disc.rotation.z = Math.PI / 2;
      disc.position.x = side * (1.0 + i * 0.25);
      g.add(disc);
    }
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.14, 24, 16), steel(0xdbe5f7));
    cap.position.x = side * 1.82;
    g.add(cap);
  }
  return g;
}

function kettlebell(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.85, 48, 32), blueMetal());
  body.position.y = -0.2;
  g.add(body);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.58, 0.16, 40), steel(0x8aa0cf));
  base.position.y = -1.0;
  g.add(base);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.11, 20, 48, Math.PI * 1.15), steel(0xc7d5f0));
  handle.position.y = 0.45;
  handle.rotation.z = Math.PI * -0.075;
  g.add(handle);
  return g;
}

function plate(): THREE.Group {
  const g = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 0.26, 72), steel(0x8196c4));
  disc.rotation.x = Math.PI / 2;
  g.add(disc);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.07, 16, 72), blueMetal());
  g.add(rim);
  const inner = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.05, 16, 56), steel(0xdbe5f7));
  g.add(inner);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.34, 32), steel(0x0f1830));
  hub.rotation.x = Math.PI / 2;
  g.add(hub);
  return g;
}

/** reach: how far toward the screen edge the object sits (0 = centre, 1 = on the edge). */
type Slot = { selector: string; group: THREE.Group; side: 1 | -1; scale: number; reach: number };

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (v: number) => v * v * (3 - 2 * v);

export default function GymScene() {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || (navigator.hardwareConcurrency ?? 8) <= 2) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    } catch {
      return; // no WebGL: the page looks fine without the scene
    }
    // Software-only graphics (no GPU) would make the whole page lag, so skip the scene there.
    // `?scene=on` forces it, for testing.
    const forced = new URLSearchParams(window.location.search).get('scene') === 'on';
    const gl = renderer.getContext();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const gpuName = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
    if (!forced && /swiftshader|llvmpipe|software|basic render/i.test(gpuName)) {
      renderer.dispose();
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTexture;

    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 50);
    camera.position.set(0, 0, 9);

    const key = new THREE.DirectionalLight(0x93c5fd, 2.2);
    key.position.set(4, 5, 6);
    scene.add(key);
    const rimLight = new THREE.PointLight(0x6366f1, 40, 20);
    rimLight.position.set(-5, -2, 3);
    scene.add(rimLight);

    const slots: Slot[] = [
      // The hero has empty space on the right. Further down, the objects peek in from the screen edge
      // so they never sit behind card text.
      { selector: '#home', group: dumbbell(), side: 1, scale: 1.0, reach: 0.55 },
      { selector: '#features', group: kettlebell(), side: -1, scale: 0.85, reach: 1.0 },
      { selector: '#how-it-works', group: plate(), side: 1, scale: 0.85, reach: 1.0 },
    ];
    slots.forEach((s) => scene.add(s.group));

    const pointer = { x: 0, y: 0 };
    const onPointer = (e: PointerEvent) => {
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener('pointermove', onPointer, { passive: true });

    let width = 0;
    let height = 0;
    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      renderer.setSize(width, height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    resize();
    window.addEventListener('resize', resize);

    let last = performance.now();
    let elapsed = 0;
    let frame = 0;
    let running = true;

    const render = () => {
      if (!running) return;
      frame = requestAnimationFrame(render);
      const now = performance.now();
      elapsed += (now - last) / 1000;
      last = now;
      const t = elapsed;
      const narrow = width < 768;
      const halfH = Math.tan((camera.fov * Math.PI) / 360) * camera.position.z;
      const halfW = halfH * camera.aspect;

      for (const slot of slots) {
        const el = document.querySelector(slot.selector);
        if (!el) { slot.group.visible = false; continue; }
        const r = el.getBoundingClientRect();
        // 0 when the section is centred on screen, ±1 when it is a full screen away
        const ny = ((r.top + r.height / 2) - height / 2) / height;
        const presence = smooth(clamp01(1.15 - Math.abs(ny) * 1.15));
        slot.group.visible = presence > 0.02;
        if (!slot.group.visible) continue;

        const x = narrow ? slot.side * halfW * 0.9 : slot.side * halfW * slot.reach;
        const y = -ny * halfH * 1.4 + (narrow ? halfH * 0.55 : 0);
        const scale = slot.scale * (narrow ? 0.55 : 0.9) * (0.55 + 0.45 * presence);
        slot.group.position.set(x + pointer.x * 0.25, y - pointer.y * 0.15, 0);
        slot.group.scale.setScalar(scale);
        // spins on its own, and turns further as the page scrolls past
        slot.group.rotation.y = t * 0.35 + ny * 2.4 * slot.side + pointer.x * 0.35;
        slot.group.rotation.x = 0.35 + Math.sin(t * 0.5) * 0.08 + ny * 0.8;
        slot.group.rotation.z = slot.side * 0.18 + ny * 0.4;
      }
      renderer.domElement.style.opacity = narrow ? '0.5' : '1';
      renderer.render(scene, camera);
    };
    frame = requestAnimationFrame(render);

    const onVisibility = () => {
      if (document.hidden) { running = false; cancelAnimationFrame(frame); }
      else if (!running) { running = true; last = performance.now(); frame = requestAnimationFrame(render); }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      running = false;
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointer);
      document.removeEventListener('visibilitychange', onVisibility);
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else mat?.dispose();
      });
      envTexture.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return <div ref={mountRef} aria-hidden="true" className="pointer-events-none fixed inset-0 z-0" />;
}
