import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Toolpath, Vec3 } from '@toolbox/cnc-core';

interface Props {
  path: Toolpath;
  /** Segments already machined (drawn in the accent colour). */
  done: number;
  /** Tool tip, work coordinates; hidden when null. */
  tool: Vec3 | null;
  /** Real machine position (work coordinates), drawn as a ghost tool; hidden when null. */
  machine?: Vec3 | null;
  toolDiameter: number;
  className?: string;
}

const css = (el: Element, name: string, fallback: string): string => getComputedStyle(el).getPropertyValue(name).trim() || fallback;

/** Colour as three takes it (hex, rgb or hsl strings; anything else falls back). */
function color(value: string, fallback: string): THREE.Color {
  const c = new THREE.Color(fallback);
  try {
    if (/^(#|rgb|hsl)/i.test(value)) c.setStyle(value);
  } catch {}
  return c;
}

const ORTHO_KEY = 'cnc.viewer.ortho';

function loadOrtho(): boolean {
  try {
    return localStorage.getItem(ORTHO_KEY) !== '0';
  } catch {
    return true;
  }
}

function canWebGl(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') ?? c.getContext('webgl'));
  } catch {
    return false;
  }
}

interface Scene {
  renderer: THREE.WebGLRenderer;
  setOrtho: (on: boolean) => void;
  controls: OrbitControls;
  scene: THREE.Scene;
  colors: THREE.BufferAttribute;
  palette: { feed: THREE.Color; rapid: THREE.Color; done: THREE.Color };
  tool: THREE.Mesh;
  machine: THREE.Mesh;
  shown: number;
  fit: (view: 'iso' | 'top') => void;
  render: () => void;
}

/** 3D toolpath (Z up, work coordinates): rapids dim, cuts bright, machined part in the accent colour, tool as a cylinder. */
export function Toolpath3D({ path, done, tool, machine, toolDiameter, className }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const sc = useRef<Scene | null>(null);
  const [gl] = useState(canWebGl);
  const [ortho, setOrtho] = useState(loadOrtho);
  const orthoRef = useRef(ortho);
  orthoRef.current = ortho;

  useEffect(() => {
    const host = box.current;
    if (!gl || !host) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    host.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    const scene = new THREE.Scene();
    scene.background = color(css(host, '--c-screen', '#0e1011'), '#0e1011');
    const palette = {
      feed: color(css(host, '--c-screen-fg', '#e4e7ea'), '#e4e7ea'),
      rapid: new THREE.Color('#5b6470'),
      done: color(css(host, '--c-accent', '#e8890c'), '#e8890c'),
    };

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(path.seg, 3));
    const colors = new THREE.BufferAttribute(new Float32Array(path.count * 6), 3);
    for (let i = 0; i < path.count; i++) {
      const c = path.kind[i] ? palette.feed : palette.rapid;
      colors.setXYZ(2 * i, c.r, c.g, c.b);
      colors.setXYZ(2 * i + 1, c.r, c.g, c.b);
    }
    geo.setAttribute('color', colors);
    geo.computeBoundingBox();
    scene.add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ vertexColors: true })));

    const bb = geo.boundingBox ?? new THREE.Box3(new THREE.Vector3(), new THREE.Vector3(1, 1, 1));
    const size = bb.getSize(new THREE.Vector3());
    const span = Math.max(size.x, size.y, size.z, 10);
    const step = span > 300 ? 50 : 10;
    const gx = Math.ceil(Math.max(Math.abs(bb.min.x), Math.abs(bb.max.x), Math.abs(bb.min.y), Math.abs(bb.max.y)) / step + 1) * step;
    const grid = new THREE.GridHelper(gx * 2, (gx * 2) / step, 0x3a4048, 0x23272c);
    grid.rotation.x = Math.PI / 2;
    scene.add(grid);
    scene.add(new THREE.AxesHelper(Math.max(20, span / 8)));

    const toolH = Math.max(20, size.z * 1.5);
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(toolDiameter / 2, toolDiameter / 2, toolH, 24),
      new THREE.MeshBasicMaterial({ color: color(css(host, '--c-run', '#2f7de1'), '#2f7de1'), transparent: true, opacity: 0.8 }),
    );
    mesh.rotation.x = Math.PI / 2;
    mesh.visible = false;
    scene.add(mesh);
    const ghost = new THREE.Mesh(
      mesh.geometry,
      new THREE.MeshBasicMaterial({ color: new THREE.Color('#3fb950'), wireframe: true, transparent: true, opacity: 0.7 }),
    );
    ghost.rotation.x = Math.PI / 2;
    ghost.visible = false;
    scene.add(ghost);

    const persp = new THREE.PerspectiveCamera(40, 1, 0.1, span * 50);
    persp.up.set(0, 0, 1);
    const frustum = span * 1.2;
    const orthoCam = new THREE.OrthographicCamera(-frustum / 2, frustum / 2, frustum / 2, -frustum / 2, -span * 50, span * 50);
    orthoCam.up.set(0, 0, 1);
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(persp.fov / 2));
    let camera: THREE.PerspectiveCamera | THREE.OrthographicCamera = orthoRef.current ? orthoCam : persp;
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = false;
    const render = () => renderer.render(scene, camera);
    controls.addEventListener('change', render);
    const center = bb.getCenter(new THREE.Vector3());
    const fit = (view: 'iso' | 'top') => {
      const d = span * 1.05;
      camera.position.copy(center).add(view === 'top' ? new THREE.Vector3(0, -0.001, d) : new THREE.Vector3(-0.6 * d, -0.9 * d, 0.7 * d));
      orthoCam.zoom = frustum / (2 * d * tanHalf);
      orthoCam.updateProjectionMatrix();
      controls.target.copy(center);
      controls.update();
      render();
    };
    // Same apparent scale across the switch: the ortho frustum height matches the perspective view height at the target.
    const switchCam = (on: boolean) => {
      const next = on ? orthoCam : persp;
      if (next === camera) return;
      const dir = camera.position.clone().sub(controls.target);
      if (on) {
        orthoCam.zoom = frustum / (2 * dir.length() * tanHalf);
        orthoCam.position.copy(camera.position);
      } else {
        const dist = frustum / orthoCam.zoom / (2 * tanHalf);
        persp.position.copy(controls.target).add(dir.normalize().multiplyScalar(dist));
      }
      orthoCam.updateProjectionMatrix();
      camera = next;
      controls.object = camera;
      controls.update();
      render();
    };
    const resize = () => {
      const w = host.clientWidth || 300;
      const h = host.clientHeight || 300;
      renderer.setSize(w, h);
      persp.aspect = w / h;
      persp.updateProjectionMatrix();
      orthoCam.left = (-frustum * w) / h / 2;
      orthoCam.right = (frustum * w) / h / 2;
      orthoCam.updateProjectionMatrix();
      render();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();
    fit('iso');
    sc.current = { renderer, setOrtho: switchCam, controls, scene, colors, palette, tool: mesh, machine: ghost, shown: 0, fit, render };
    return () => {
      ro.disconnect();
      controls.dispose();
      geo.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      sc.current = null;
    };
  }, [gl, path, toolDiameter]);

  useEffect(() => {
    const s = sc.current;
    if (!s) return;
    const target = Math.max(0, Math.min(done, path.count));
    const [a, b] = target > s.shown ? [s.shown, target] : [target, s.shown];
    for (let i = a; i < b; i++) {
      const c = i < target && path.kind[i] ? s.palette.done : path.kind[i] ? s.palette.feed : s.palette.rapid;
      s.colors.setXYZ(2 * i, c.r, c.g, c.b);
      s.colors.setXYZ(2 * i + 1, c.r, c.g, c.b);
    }
    s.shown = target;
    s.colors.needsUpdate = true;
    if (tool) {
      const h = (s.tool.geometry as THREE.CylinderGeometry).parameters.height;
      s.tool.position.set(tool.x, tool.y, tool.z + h / 2);
    }
    s.tool.visible = !!tool;
    if (machine) {
      const h = (s.machine.geometry as THREE.CylinderGeometry).parameters.height;
      s.machine.position.set(machine.x, machine.y, machine.z + h / 2);
    }
    s.machine.visible = !!machine;
    s.render();
  }, [done, tool, machine, path]);

  useEffect(() => {
    sc.current?.setOrtho(ortho);
    try {
      localStorage.setItem(ORTHO_KEY, ortho ? '1' : '0');
    } catch {}
  }, [ortho]);

  if (!gl) return <p className="text-sm text-c-muted">Vue 3D indisponible : WebGL n’est pas actif sur cet appareil.</p>;
  return (
    <div className={`relative ${className ?? 'h-[28rem]'}`}>
      <div ref={box} className="absolute inset-0 overflow-hidden border border-c-line" data-testid="toolpath-3d" />
      <div className="absolute right-1 top-1 flex gap-1">
        <button className="tbtn" aria-pressed={ortho} title="Vue orthographique ou en perspective" onClick={() => setOrtho((o) => !o)}>
          {ortho ? 'Ortho' : 'Perspective'}
        </button>
        <button className="tbtn" onClick={() => sc.current?.fit('top')}>
          Dessus
        </button>
        <button className="tbtn" onClick={() => sc.current?.fit('iso')}>
          3D
        </button>
      </div>
    </div>
  );
}

/** Tool tip at the end of segment `k` (start of the path for 0). */
export function toolAt(path: Toolpath, k: number): Vec3 | null {
  if (path.count === 0) return null;
  if (k <= 0) return { x: path.seg[0]!, y: path.seg[1]!, z: path.seg[2]! };
  const i = (Math.min(k, path.count) - 1) * 6;
  return { x: path.seg[i + 3]!, y: path.seg[i + 4]!, z: path.seg[i + 5]! };
}
