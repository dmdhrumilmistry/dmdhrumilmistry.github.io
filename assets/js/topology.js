/*
 * Hero network: a slowly rotating sphere of linked nodes, drawn with Three.js.
 * A few nodes are marked red and pulse harder, like findings on a map of an
 * attack surface. The sphere tilts toward the pointer.
 *
 * Adapted from the "Topology Field" component of ThreeUI Community
 * (https://github.com/MengTo/threeui), MIT License, Copyright (c) 2026 Meng To.
 * Changes: sized to the hero instead of the window, recoloured, red "finding"
 * nodes, pointer tilt, and pausing when off screen or in a background tab.
 */
const THREE_URL = "https://cdn.jsdelivr.net/npm/three@0.165.0/build/three.module.min.js";

const hero = document.querySelector(".hero");
const canvas = hero && hero.querySelector(".hero-net");

async function start() {
  const THREE = await import(THREE_URL);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
  } catch (e) {
    return; /* no WebGL: the CSS glow and dot grid remain */
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);

  const FOV = 60;
  const CAM_Z = 650;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x0a0b10, CAM_Z - 200, CAM_Z + 420);
  const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 2000);
  camera.position.z = CAM_Z;

  const group = new THREE.Group();
  scene.add(group);

  /* Nodes on a Fibonacci sphere. */
  const COUNT = 140;
  const VIOLET = new THREE.Color(0xa898ff);
  const WHITE = new THREE.Color(0xffffff);
  const RED = new THREE.Color(0xff5c5c);
  const red = new Set([7, 23, 41, 58, 77, 96, 118, 131]);
  const nodeGeo = new THREE.SphereGeometry(1, 14, 14);
  const nodes = [];
  for (let i = 0; i < COUNT; i++) {
    const phi = Math.acos(-1 + (2 * i + 1) / COUNT);
    const theta = Math.sqrt(COUNT * Math.PI) * phi;
    const isRed = red.has(i);
    const color = isRed ? RED : i % 5 === 0 ? WHITE : VIOLET;
    const mesh = new THREE.Mesh(
      nodeGeo,
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false }),
    );
    mesh.position.set(Math.cos(theta) * Math.sin(phi), Math.sin(theta) * Math.sin(phi), Math.cos(phi));
    mesh.userData = {
      red: isRed,
      base: isRed ? 2.4 : Math.random() * 1.4 + 0.9,
      speed: isRed ? 0.045 : Math.random() * 0.02 + 0.012,
      offset: Math.random() * Math.PI * 2,
    };
    group.add(mesh);
    nodes.push(mesh);
  }

  /* Links between near neighbours, brighter when short; red where they touch a finding. */
  const pos = [];
  const col = [];
  const THRESHOLD = 0.42;
  for (let i = 0; i < COUNT; i++) {
    for (let j = i + 1; j < COUNT; j++) {
      const d = nodes[i].position.distanceTo(nodes[j].position);
      if (d >= THRESHOLD) continue;
      const a = (1 - d / THRESHOLD) * 0.85;
      const hot = nodes[i].userData.red || nodes[j].userData.red;
      const c = (hot ? RED : VIOLET).clone().multiplyScalar(a);
      pos.push(...nodes[i].position.toArray(), ...nodes[j].position.toArray());
      col.push(c.r, c.g, c.b, c.r, c.g, c.b);
    }
  }
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  lineGeo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  group.add(new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({
    vertexColors: true, transparent: true, opacity: 0.7,
    blending: THREE.AdditiveBlending, depthWrite: false,
  })));

  /* Place the sphere to the right of the text on wide screens, above it on narrow ones. */
  function resize() {
    const w = hero.clientWidth;
    const h = hero.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const unit = (2 * CAM_Z * Math.tan((FOV * Math.PI) / 360)) / h; /* world units per px */
    const wide = w > 900;
    const rPx = wide ? Math.min(h * 0.28, w * 0.16) : Math.min(w * 0.32, 140); /* near nodes project ~1.4x larger */
    const cx = wide ? w * 0.22 : w * 0.1;
    const cy = wide ? -h * 0.02 : h / 2 - rPx - 84;
    nodeScale = wide ? 1 : 0.7;
    group.scale.setScalar(rPx * unit);
    group.position.set(cx * unit, cy * unit, 0);
  }

  let nodeScale = 1;
  const tilt = { x: 0, y: 0, tx: 0, ty: 0 };
  hero.addEventListener("pointermove", (e) => {
    const r = hero.getBoundingClientRect();
    tilt.tx = ((e.clientY - r.top) / r.height - 0.5) * 0.5;
    tilt.ty = ((e.clientX - r.left) / r.width - 0.5) * 0.7;
  });
  hero.addEventListener("pointerleave", () => { tilt.tx = 0; tilt.ty = 0; });

  let t = 0;
  function frame() {
    t += 1;
    tilt.x += (tilt.tx - tilt.x) * 0.04;
    tilt.y += (tilt.ty - tilt.y) * 0.04;
    group.rotation.set(0.2 + tilt.x, t * 0.0018 + tilt.y, t * 0.0006);
    const s = group.scale.x;
    for (const m of nodes) {
      const u = m.userData;
      const pulse = (Math.sin(t * u.speed + u.offset) + 1) / 2;
      m.scale.setScalar(((u.base + pulse * (u.red ? 2.6 : 1.6)) * nodeScale) / s);
      m.material.opacity = u.red ? 0.55 + pulse * 0.45 : 0.35 + pulse * 0.6;
    }
    renderer.render(scene, camera);
  }

  let raf = 0;
  let visible = true;
  const loop = () => { frame(); raf = requestAnimationFrame(loop); };
  const play = () => { if (!raf && !reduce && visible && !document.hidden) raf = requestAnimationFrame(loop); };
  const pause = () => { cancelAnimationFrame(raf); raf = 0; };

  resize();
  frame();
  canvas.classList.add("is-live");

  if ("ResizeObserver" in window) new ResizeObserver(() => { resize(); if (!raf) frame(); }).observe(hero);
  new IntersectionObserver((entries) => {
    visible = entries[0].isIntersecting;
    visible ? play() : pause();
  }).observe(hero);
  document.addEventListener("visibilitychange", () => (document.hidden ? pause() : play()));
  play();
}

if (canvas) start().catch(() => { /* CDN unreachable: keep the static hero */ });
