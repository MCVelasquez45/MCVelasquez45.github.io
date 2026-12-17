// "Systems that connect": a slowly rotating 3D network with four labeled hubs,
// glowing nodes, links, and data pulses travelling along the links.
import * as THREE from 'three';

const HUBS = ['Salesforce', 'GitLab', 'AI / MCP', 'People'];
const ACCENT = new THREE.Color('#5ce1ff');
const NODE = new THREE.Color('#cfe9ff');
const BG = 0x07080b;

function glowTexture() {
  const s = 128, c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.18, 'rgba(255,255,255,0.85)');
  grd.addColorStop(0.42, 'rgba(255,255,255,0.22)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, s, s);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Deterministic PRNG so the layout is the same on every visit.
function rng(seed) {
  return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
}

function layoutSphere(n, rand) {
  const hubs = [
    new THREE.Vector3(-2.1, 1.15, 0.6), new THREE.Vector3(2.0, 1.3, -0.4),
    new THREE.Vector3(1.6, -1.45, 0.9), new THREE.Vector3(-1.5, -1.3, -0.9),
  ];
  const pts = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const th = golden * i;
    const rad = 2.6 + (rand() - 0.5) * 1.1;
    pts.push(new THREE.Vector3(Math.cos(th) * r * rad, y * rad * 0.82, Math.sin(th) * r * rad));
  }
  return { hubs, pts };
}

function buildLinks(all, hubCount, rand) {
  const links = [];
  const seen = new Set();
  const add = (a, b) => {
    const k = a < b ? `${a}-${b}` : `${b}-${a}`;
    if (a === b || seen.has(k)) return;
    seen.add(k); links.push([a, b]);
  };
  for (let i = hubCount; i < all.length; i++) {
    const d = all.map((p, j) => [j, p.distanceToSquared(all[i])]).filter(([j]) => j !== i).sort((x, y) => x[1] - y[1]);
    add(i, d[0][0]); add(i, d[1][0]);
    // nearest hub, sometimes
    if (rand() < 0.45) {
      let best = 0, bd = Infinity;
      for (let h = 0; h < hubCount; h++) { const dd = all[h].distanceToSquared(all[i]); if (dd < bd) { bd = dd; best = h; } }
      add(i, best);
    }
  }
  for (let a = 0; a < hubCount; a++) for (let b = a + 1; b < hubCount; b++) add(a, b);
  return links;
}

export function mountNetwork(host) {
  const mobile = matchMedia('(max-width: 760px)').matches;
  const rand = rng(45);
  const N = mobile ? 26 : 64;
  const PULSES = mobile ? 10 : 26;

  const renderer = new THREE.WebGLRenderer({ antialias: !mobile, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  const canvas = renderer.domElement;
  canvas.className = 'net-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  host.prepend(canvas);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(BG, 0.075);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 60);
  camera.position.set(0, 0, 10);
  camera.lookAt(0, 0, 0);

  const group = new THREE.Group();
  scene.add(group);

  const { hubs, pts } = layoutSphere(N, rand);
  const all = [...hubs, ...pts];
  const links = buildLinks(all, hubs.length, rand);
  const tex = glowTexture();

  // Links
  const linkPos = new Float32Array(links.length * 6);
  const linkCol = new Float32Array(links.length * 6);
  links.forEach(([a, b], i) => {
    all[a].toArray(linkPos, i * 6); all[b].toArray(linkPos, i * 6 + 3);
    const hubLink = a < hubs.length && b < hubs.length;
    const c = hubLink ? ACCENT : ACCENT.clone().lerp(NODE, 0.5);
    const k = hubLink ? 0.55 : 0.22;
    for (let j = 0; j < 2; j++) { linkCol[i * 6 + j * 3] = c.r * k; linkCol[i * 6 + j * 3 + 1] = c.g * k; linkCol[i * 6 + j * 3 + 2] = c.b * k; }
  });
  const linkGeo = new THREE.BufferGeometry();
  linkGeo.setAttribute('position', new THREE.BufferAttribute(linkPos, 3));
  linkGeo.setAttribute('color', new THREE.BufferAttribute(linkCol, 3));
  group.add(new THREE.LineSegments(linkGeo, new THREE.LineBasicMaterial({
    vertexColors: true, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: true,
  })));

  const pointsMat = (size, color, opacity = 1) => new THREE.PointsMaterial({
    size, map: tex, color, transparent: true, opacity, depthWrite: false,
    blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: true,
  });

  // Nodes
  const nodeGeo = new THREE.BufferGeometry().setFromPoints(pts);
  group.add(new THREE.Points(nodeGeo, pointsMat(mobile ? 0.34 : 0.28, NODE, 0.85)));

  // Hubs (two layers: core + halo that breathes)
  const hubGeo = new THREE.BufferGeometry().setFromPoints(hubs);
  const hubCore = new THREE.Points(hubGeo, pointsMat(0.55, ACCENT));
  const hubHalo = new THREE.Points(hubGeo, pointsMat(1.6, ACCENT, 0.35));
  group.add(hubCore, hubHalo);

  // Pulses
  const pulseState = Array.from({ length: PULSES }, () => ({ link: Math.floor(rand() * links.length), t: rand(), speed: 0.18 + rand() * 0.35, dir: rand() < 0.5 ? 1 : -1 }));
  const pulsePos = new Float32Array(PULSES * 3);
  const pulseGeo = new THREE.BufferGeometry();
  pulseGeo.setAttribute('position', new THREE.BufferAttribute(pulsePos, 3));
  group.add(new THREE.Points(pulseGeo, pointsMat(0.32, ACCENT.clone().lerp(new THREE.Color('#ffffff'), 0.35))));

  // Hub labels (HTML, positioned from projected 3D positions)
  const labelHost = host.querySelector('.net-labels');
  const labels = HUBS.map((name) => {
    const el = document.createElement('span');
    el.className = 'net-label';
    el.textContent = name;
    labelHost?.appendChild(el);
    return el;
  });

  // Sizing
  let w = 0, h = 0;
  const resize = () => {
    w = host.clientWidth; h = host.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Push the network to the right on wide screens so it sits beside the copy.
    const band = matchMedia('(max-width: 62rem) and (orientation: portrait)').matches;
    const wide = !band && w / h > 1.15;
    camera.setViewOffset(w, h, wide ? -w * 0.24 : 0, 0, w, h);
    // Fit the network's width on portrait screens (radius ~4 incl. labels).
    const halfTan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    camera.position.z = wide ? 10.5 : Math.max(10, 3.9 / (halfTan * Math.min(camera.aspect, 1.3)));
    scene.fog.density = 0.78 / camera.position.z;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(host);
  resize();

  // Cursor parallax
  const target = { x: 0, y: 0 }, cur = { x: 0, y: 0 };
  addEventListener('pointermove', (e) => {
    target.x = (e.clientX / innerWidth - 0.5) * 0.5;
    target.y = (e.clientY / innerHeight - 0.5) * 0.35;
  }, { passive: true });

  // Run only when visible
  let inView = true, pageVisible = !document.hidden, raf = 0, last = performance.now();
  const shouldRun = () => inView && pageVisible;
  new IntersectionObserver(([en]) => { inView = en.isIntersecting; tick(); }, { threshold: 0 }).observe(host);
  document.addEventListener('visibilitychange', () => { pageVisible = !document.hidden; last = performance.now(); tick(); });

  const v = new THREE.Vector3();
  let elapsed = 0, frames = 0;
  window.__netStats = { frames: () => frames };

  function frame(now) {
    raf = 0;
    if (!shouldRun()) return;
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now; elapsed += dt; frames++;

    cur.x += (target.x - cur.x) * 0.04;
    cur.y += (target.y - cur.y) * 0.04;
    group.rotation.y += dt * 0.05;
    group.rotation.x = 0.12 + cur.y;
    group.position.x = cur.x * 0.6;
    group.rotation.z = -cur.x * 0.15;

    hubHalo.material.size = 1.45 + Math.sin(elapsed * 1.6) * 0.25;

    for (let i = 0; i < PULSES; i++) {
      const p = pulseState[i];
      p.t += dt * p.speed;
      if (p.t >= 1) { p.t = 0; p.link = Math.floor(Math.random() * links.length); p.dir = Math.random() < 0.5 ? 1 : -1; }
      const [a, b] = links[p.link];
      const t = p.dir > 0 ? p.t : 1 - p.t;
      v.copy(all[a]).lerp(all[b], t).toArray(pulsePos, i * 3);
    }
    pulseGeo.attributes.position.needsUpdate = true;

    renderer.render(scene, camera);

    // Labels follow their hubs; fade when the hub swings behind.
    group.updateMatrixWorld();
    hubs.forEach((hp, i) => {
      v.copy(hp).applyMatrix4(group.matrixWorld);
      const depth = v.z;
      v.project(camera);
      const x = (v.x * 0.5 + 0.5) * w, y = (-v.y * 0.5 + 0.5) * h;
      const el = labels[i];
      const lw = el.offsetWidth || 90;
      const lx = Math.min(Math.max(x + 12, 8), w - lw - 8);
      el.style.transform = `translate3d(${lx.toFixed(1)}px, ${(y - 12).toFixed(1)}px, 0)`;
      el.style.opacity = String(Math.max(0.25, Math.min(1, 0.65 + depth * 0.18)));
    });

    raf = requestAnimationFrame(frame);
  }
  function tick() { if (!raf && shouldRun()) { last = performance.now(); raf = requestAnimationFrame(frame); } }

  tick();
  requestAnimationFrame(() => host.classList.add('is-live'));
}
