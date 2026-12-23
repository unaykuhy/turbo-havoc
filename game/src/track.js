// Three original circuits built from closed spline centerlines. The road,
// kerbs, barriers and dressing are generated per theme so each arena has its
// own light, palette and landmarks while sharing one racing surface model.
import * as THREE from 'three';
import { paint } from './kart.js';

export const ROAD_HALF = 11;
export const SAMPLES = 720;

export const TRACKS = [
  {
    id: 'neon-coast', name: 'NEON COAST', tag: 'Starter Circuit',
    desc: 'Sunlit harbour straights, palm hairpins and a tunnel shortcut feel.',
    sky: [0x2e9be6, 0xbfe9ff], fog: 0xa8dcf2, sun: 0xfff2d8, sunPos: [120, 160, 60],
    ground: 0x3fae6a, shoulder: 0xe8d9a8, road: 0x2c313d, kerbA: 0xe8322a, kerbB: 0xf6f7fb,
    accent: 0x12b5e5, banner: 0xe8322a, theme: 'coast',
    points: [[0, -150], [70, -138], [118, -92], [104, -34], [138, 18], [112, 78], [52, 104], [8, 66], [-38, 92], [-96, 84], [-132, 30], [-104, -28], [-128, -86], [-70, -128]],
  },
  {
    id: 'magma-run', name: 'MAGMA RUN', tag: 'Volcano Circuit',
    desc: 'Narrow ledges over lava fields with sharp, punishing corners.',
    sky: [0x3a1626, 0xd95f33], fog: 0x8a4636, sun: 0xffc9a0, sunPos: [-140, 110, -80],
    ground: 0x33262b, shoulder: 0x57404a, road: 0x241e26, kerbA: 0xff7a1a, kerbB: 0x2b2b33,
    accent: 0xff7a1a, banner: 0xff7a1a, theme: 'magma',
    points: [[0, -142], [58, -128], [92, -70], [58, -18], [96, 34], [70, 96], [10, 82], [-26, 122], [-88, 96], [-118, 34], [-76, -6], [-112, -66], [-64, -118]],
  },
  {
    id: 'cyber-grid', name: 'CYBER GRID', tag: 'Skyline Circuit',
    desc: 'Elevated neon avenues and high-speed sweepers above the city.',
    sky: [0x0b1030, 0x3b2a7a], fog: 0x2a2560, sun: 0xbfd4ff, sunPos: [80, 150, -120],
    ground: 0x141a33, shoulder: 0x232c52, road: 0x1a1f33, kerbA: 0xff2e88, kerbB: 0x18e0ff,
    accent: 0x18e0ff, banner: 0xff2e88, theme: 'cyber',
    points: [[0, -156], [82, -140], [132, -84], [96, -22], [142, 40], [104, 108], [34, 92], [-6, 138], [-78, 116], [-136, 58], [-102, -8], [-140, -78], [-78, -134]],
  },
];

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function asphaltTexture(base) {
  return canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      const v = 18 + Math.random() * 46;
      g.fillStyle = `rgba(${v + 30},${v + 34},${v + 44},${0.25 + Math.random() * 0.4})`;
      g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    g.fillStyle = 'rgba(255,255,255,0.05)';
    for (let i = 0; i < 8; i++) g.fillRect(0, i * 32, w, 1);
  });
}

function bannerTexture(text, sub, bg, fg) {
  return canvasTexture(1024, 192, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.16)';
    for (let x = -h; x < w; x += 90) {
      g.beginPath(); g.moveTo(x, h); g.lineTo(x + 42, 0); g.lineTo(x + 84, 0); g.lineTo(x + 42, h); g.fill();
    }
    g.textAlign = 'center';
    g.fillStyle = fg;
    g.font = '900 92px Arial, sans-serif';
    g.fillText(text, w / 2, 104);
    g.font = '700 40px Arial, sans-serif';
    g.fillText(sub, w / 2, 162);
  });
}

function windowsTexture(base, lit) {
  return canvasTexture(128, 256, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let y = 12; y < h - 12; y += 22) {
      for (let x = 10; x < w - 12; x += 20) {
        g.fillStyle = Math.random() < 0.62 ? lit : 'rgba(10,14,24,0.85)';
        g.fillRect(x, y, 12, 14);
      }
    }
  });
}

export function buildSamples(def) {
  const pts = def.points.map(([x, z]) => new THREE.Vector3(x, 0, z));
  const curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.55);
  const samples = [];
  let length = 0;
  let prev = curve.getPointAt(0);
  for (let i = 0; i < SAMPLES; i++) {
    const u = i / SAMPLES;
    const pos = curve.getPointAt(u);
    const tangent = curve.getTangentAt(u).setY(0).normalize();
    const normal = new THREE.Vector3(-tangent.z, 0, tangent.x);
    if (i > 0) length += pos.distanceTo(prev);
    prev = pos;
    samples.push({ pos, tangent, normal, u });
  }
  length += samples[0].pos.distanceTo(prev);
  // Curvature per sample drives AI braking and drift decisions.
  for (let i = 0; i < SAMPLES; i++) {
    const a = samples[(i - 6 + SAMPLES) % SAMPLES].tangent;
    const b = samples[(i + 6) % SAMPLES].tangent;
    samples[i].curve = a.angleTo(b);
  }
  return { samples, length };
}

function ribbon(samples, inner, outer, y, material, uvScale = 1) {
  const n = samples.length;
  const positions = new Float32Array(n * 2 * 3);
  const uvs = new Float32Array(n * 2 * 2);
  const indices = [];
  for (let i = 0; i < n; i++) {
    const s = samples[i];
    const a = s.pos.clone().addScaledVector(s.normal, inner);
    const b = s.pos.clone().addScaledVector(s.normal, outer);
    positions.set([a.x, y, a.z, b.x, y, b.z], i * 6);
    uvs.set([0, i * uvScale, 1, i * uvScale], i * 4);
    const j = (i + 1) % n;
    indices.push(i * 2, j * 2, i * 2 + 1, i * 2 + 1, j * 2, j * 2 + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  material.side = THREE.DoubleSide;
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  return mesh;
}

function kerbRibbon(samples, side, def) {
  const n = samples.length;
  const positions = [];
  const colors = [];
  const indices = [];
  const colA = new THREE.Color(def.kerbA);
  const colB = new THREE.Color(def.kerbB);
  for (let i = 0; i < n; i++) {
    const s = samples[i];
    const a = s.pos.clone().addScaledVector(s.normal, side * ROAD_HALF);
    const b = s.pos.clone().addScaledVector(s.normal, side * (ROAD_HALF + 1.5));
    positions.push(a.x, 0.045, a.z, b.x, 0.045, b.z);
    const c = Math.floor(i / 5) % 2 === 0 ? colA : colB;
    colors.push(c.r, c.g, c.b, c.r, c.g, c.b);
    const j = (i + 1) % n;
    indices.push(i * 2, j * 2, i * 2 + 1, i * 2 + 1, j * 2, j * 2 + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }));
  mesh.receiveShadow = true;
  return mesh;
}

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function addBuilding(group, rand, def, x, z, scale) {
  const h = (14 + rand() * 34) * scale;
  const w = (10 + rand() * 12) * scale;
  const base = def.theme === 'cyber' ? '#161d3d' : def.theme === 'magma' ? '#2c2126' : '#e8eef4';
  const lit = def.theme === 'cyber' ? '#7df3ff' : def.theme === 'magma' ? '#ffb37a' : '#ffe9a8';
  const tex = windowsTexture(base, lit);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.5, 2.5);
  const building = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, w),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }),
  );
  building.position.set(x, h / 2, z);
  building.rotation.y = rand() * Math.PI;
  building.castShadow = true;
  group.add(building);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(w * 1.04, 0.8, w * 1.04), paint(def.accent, 0.5, 0.3));
  roof.position.set(x, h + 0.4, z);
  roof.rotation.y = building.rotation.y;
  group.add(roof);
  if (def.theme === 'cyber') {
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.7, 2.2, 0.3),
      new THREE.MeshStandardMaterial({ color: def.banner, emissive: def.banner, emissiveIntensity: 1.4 }),
    );
    sign.position.set(x, h * 0.72, z + w * 0.52);
    group.add(sign);
  }
}

function addPalm(group, rand, x, z) {
  const palm = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.45, 7.5, 8), paint(0x8a6844, 0.9, 0));
  trunk.position.y = 3.75;
  trunk.rotation.z = (rand() - 0.5) * 0.22;
  trunk.castShadow = true;
  palm.add(trunk);
  for (let i = 0; i < 7; i++) {
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.55, 4.6, 6), paint(0x1f9e57, 0.8, 0));
    const a = (i / 7) * Math.PI * 2;
    leaf.position.set(Math.cos(a) * 1.7, 7.9, Math.sin(a) * 1.7);
    leaf.rotation.set(Math.sin(a) * 1.15, 0, -Math.cos(a) * 1.15);
    leaf.castShadow = true;
    palm.add(leaf);
  }
  palm.position.set(x, 0, z);
  palm.scale.setScalar(0.85 + rand() * 0.6);
  group.add(palm);
}

function addRock(group, rand, x, z, lava) {
  const rock = new THREE.Mesh(
    new THREE.DodecahedronGeometry(2 + rand() * 4.5, 0),
    paint(lava ? 0x3a2a30 : 0x6b7280, 0.95, 0.02),
  );
  rock.position.set(x, 1 + rand() * 1.6, z);
  rock.rotation.set(rand() * 3, rand() * 3, rand() * 3);
  rock.castShadow = true;
  group.add(rock);
  if (lava && rand() < 0.6) {
    const pool = new THREE.Mesh(
      new THREE.CircleGeometry(3.5 + rand() * 5, 20),
      new THREE.MeshStandardMaterial({ color: 0xff5a00, emissive: 0xff4400, emissiveIntensity: 1.5, roughness: 0.4 }),
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(x + 6, 0.06, z + 4);
    group.add(pool);
  }
}

function addLamp(group, def, pos, normal, side) {
  const base = pos.clone().addScaledVector(normal, side * (ROAD_HALF + 3.2));
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 8.5, 8), paint(0x2b3040, 0.5, 0.7));
  pole.position.set(base.x, 4.25, base.z);
  pole.castShadow = true;
  group.add(pole);
  const armEnd = base.clone().addScaledVector(normal, -side * 2.4);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.6, 8), paint(0x2b3040, 0.5, 0.7));
  arm.position.set((base.x + armEnd.x) / 2, 8.4, (base.z + armEnd.z) / 2);
  arm.rotation.z = Math.PI / 2;
  arm.rotation.y = Math.atan2(normal.x, normal.z);
  group.add(arm);
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: def.accent, emissiveIntensity: 1.8 }),
  );
  bulb.position.set(armEnd.x, 8.25, armEnd.z);
  group.add(bulb);
}

export function buildTrack(def, seed = 7) {
  const rand = seededRand(seed * 977 + def.id.length * 131);
  const { samples, length } = buildSamples(def);
  const group = new THREE.Group();

  // Sky dome with a vertical gradient and a soft sun glow sprite.
  const skyTex = canvasTexture(64, 512, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, `#${def.sky[0].toString(16).padStart(6, '0')}`);
    grad.addColorStop(1, `#${def.sky[1].toString(16).padStart(6, '0')}`);
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
  });
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(620, 24, 14),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false }),
  );
  group.add(sky);
  for (let i = 0; i < 26; i++) {
    const cloud = new THREE.Mesh(
      new THREE.SphereGeometry(9 + rand() * 16, 12, 8),
      new THREE.MeshBasicMaterial({
        color: def.theme === 'cyber' ? 0x39427a : def.theme === 'magma' ? 0x9a5a48 : 0xffffff,
        transparent: true, opacity: def.theme === 'magma' ? 0.4 : 0.85, fog: false,
      }),
    );
    const a = rand() * Math.PI * 2;
    const r = 260 + rand() * 220;
    cloud.position.set(Math.cos(a) * r, 85 + rand() * 70, Math.sin(a) * r);
    cloud.scale.y = 0.36;
    group.add(cloud);
  }

  // Ground, shoulder and the racing surface itself.
  const ground = new THREE.Mesh(new THREE.CircleGeometry(560, 48), paint(def.ground, 1, 0));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.12;
  ground.receiveShadow = true;
  group.add(ground);
  if (def.theme === 'coast') {
    const sea = new THREE.Mesh(
      new THREE.CircleGeometry(540, 48),
      new THREE.MeshStandardMaterial({ color: 0x1287c9, roughness: 0.25, metalness: 0.35 }),
    );
    sea.rotation.x = -Math.PI / 2;
    sea.scale.setScalar(0.78);
    sea.position.set(560, -0.05, 80);
    group.add(sea);
  }
  group.add(ribbon(samples, -ROAD_HALF - 4.5, ROAD_HALF + 4.5, 0.0, paint(def.shoulder, 1, 0)));
  const roadTex = asphaltTexture(`#${def.road.toString(16).padStart(6, '0')}`);
  roadTex.wrapS = roadTex.wrapT = THREE.RepeatWrapping;
  const road = ribbon(samples, -ROAD_HALF, ROAD_HALF, 0.03,
    new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.88 }), 0.16);
  group.add(road);
  group.add(kerbRibbon(samples, -1, def));
  group.add(kerbRibbon(samples, 1, def));
  // Lane dashes and edge lines.
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xf4f7ff });
  for (let i = 0; i < SAMPLES; i += 12) {
    const s = samples[i];
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 4.2), dashMat);
    dash.rotation.x = -Math.PI / 2;
    dash.rotation.z = Math.atan2(s.tangent.x, s.tangent.z);
    dash.position.set(s.pos.x, 0.055, s.pos.z);
    group.add(dash);
  }
  // Guard rails: posts plus a continuous glowing top rail ribbon.
  const postGeo = new THREE.BoxGeometry(0.32, 1.15, 0.32);
  const postMat = paint(0x39415a, 0.5, 0.7);
  const posts = new THREE.InstancedMesh(postGeo, postMat, Math.floor(SAMPLES / 9) * 2);
  const m4 = new THREE.Matrix4();
  let pi = 0;
  for (let i = 0; i < SAMPLES; i += 9) {
    for (const side of [-1, 1]) {
      const s = samples[i];
      const p = s.pos.clone().addScaledVector(s.normal, side * (ROAD_HALF + 2.6));
      m4.makeRotationY(Math.atan2(s.tangent.x, s.tangent.z));
      m4.setPosition(p.x, 0.58, p.z);
      posts.setMatrixAt(pi++, m4);
    }
  }
  posts.count = pi;
  posts.castShadow = true;
  group.add(posts);
  for (const side of [-1, 1]) {
    const rail = ribbon(samples, side * (ROAD_HALF + 2.45), side * (ROAD_HALF + 2.75), 1.12,
      new THREE.MeshStandardMaterial({ color: def.accent, emissive: def.accent, emissiveIntensity: 0.55, roughness: 0.4 }));
    group.add(rail);
  }
  // Start/finish chequer strip and gantry with the track banner.
  const start = samples[0];
  const chequer = canvasTexture(256, 64, (g, w, h) => {
    const cell = 32;
    for (let y = 0; y < h / cell; y++) for (let x = 0; x < w / cell; x++) {
      g.fillStyle = (x + y) % 2 ? '#11131a' : '#f6f7fb';
      g.fillRect(x * cell, y * cell, cell, cell);
    }
  });
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF * 2, 4.4),
    new THREE.MeshStandardMaterial({ map: chequer, roughness: 0.8 }));
  strip.rotation.x = -Math.PI / 2;
  strip.rotation.z = Math.atan2(start.tangent.x, start.tangent.z);
  strip.position.set(start.pos.x, 0.06, start.pos.z);
  strip.receiveShadow = true;
  group.add(strip);
  const gantry = new THREE.Group();
  for (const side of [-1, 1]) {
    const p = start.pos.clone().addScaledVector(start.normal, side * (ROAD_HALF + 2.2));
    const tower = new THREE.Mesh(new THREE.BoxGeometry(1.6, 13, 1.6), paint(0x222839, 0.5, 0.6));
    tower.position.set(p.x, 6.5, p.z);
    tower.castShadow = true;
    gantry.add(tower);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.7, 2.1), paint(def.accent, 0.4, 0.4));
    cap.position.set(p.x, 13.3, p.z);
    gantry.add(cap);
  }
  const bannerTex = bannerTexture('TURBO HAVOC', def.name,
    `#${def.banner.toString(16).padStart(6, '0')}`, '#ffffff');
  const beam = new THREE.Mesh(new THREE.BoxGeometry(ROAD_HALF * 2 + 6, 3.4, 0.7),
    new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.6 }));
  beam.position.copy(start.pos).setY(11.4);
  beam.rotation.y = Math.atan2(start.tangent.x, start.tangent.z);
  beam.castShadow = true;
  gantry.add(beam);
  // Countdown light pods hang under the beam.
  const lights = [];
  for (let i = 0; i < 3; i++) {
    const pod = new THREE.Mesh(new THREE.SphereGeometry(0.62, 14, 10),
      new THREE.MeshStandardMaterial({ color: 0x330d12, emissive: 0x220000, emissiveIntensity: 0.4 }));
    const off = (i - 1) * 3.4;
    pod.position.copy(start.pos).addScaledVector(start.normal, off).setY(9.2);
    gantry.add(pod);
    lights.push(pod);
  }
  group.add(gantry);
  // Grandstand near the start, packed with coloured crowd blocks.
  const standBase = start.pos.clone().addScaledVector(start.normal, -(ROAD_HALF + 17)).addScaledVector(start.tangent, -6);
  for (let row = 0; row < 5; row++) {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(46, 1.1, 2.4), paint(0x39415a, 0.8, 0.2));
    bench.position.copy(standBase).addScaledVector(start.normal, -row * 2.2).setY(1.4 + row * 1.5);
    bench.rotation.y = Math.atan2(start.tangent.x, start.tangent.z) + Math.PI / 2;
    group.add(bench);
    for (let i = 0; i < 34; i++) {
      const fan = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.15, 0.6),
        paint([0xe8322a, 0xffd23f, 0x12b5e5, 0x2ee6a8, 0xff2e88, 0xf6f7fb][Math.floor(rand() * 6)], 0.85, 0));
      fan.position.copy(standBase)
        .addScaledVector(start.tangent, -21 + i * 1.26)
        .addScaledVector(start.normal, -row * 2.2)
        .setY(2.5 + row * 1.5 + rand() * 0.18);
      fan.rotation.y = bench.rotation.y;
      group.add(fan);
    }
  }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(50, 0.5, 15), paint(def.banner, 0.6, 0.25));
  roof.position.copy(standBase).addScaledVector(start.normal, -6).setY(12.6);
  roof.rotation.y = Math.atan2(start.tangent.x, start.tangent.z) + Math.PI / 2;
  roof.castShadow = true;
  group.add(roof);
  // Dressing scattered away from the racing line.
  let placed = 0;
  let guard = 0;
  while (placed < 175 && guard++ < 1400) {
    const a = rand() * Math.PI * 2;
    const r = 40 + rand() * 300;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    let clear = true;
    for (let i = 0; i < SAMPLES; i += 18) {
      const s = samples[i].pos;
      if ((s.x - x) ** 2 + (s.z - z) ** 2 < 31 ** 2) { clear = false; break; }
    }
    if (!clear) continue;
    if (def.theme === 'coast') {
      if (rand() < 0.45) addPalm(group, rand, x, z);
      else addBuilding(group, rand, def, x, z, 0.8);
    } else if (def.theme === 'magma') {
      if (rand() < 0.72) addRock(group, rand, x, z, true);
      else addBuilding(group, rand, def, x, z, 0.55);
    } else {
      if (rand() < 0.8) addBuilding(group, rand, def, x, z, 1.25);
      else addRock(group, rand, x, z, false);
    }
    placed++;
  }
  if (def.theme === 'magma') {
    const volcano = new THREE.Mesh(new THREE.ConeGeometry(95, 105, 24), paint(0x453038, 1, 0));
    volcano.position.set(-330, 48, -260);
    group.add(volcano);
    const crater = new THREE.Mesh(new THREE.CircleGeometry(26, 20),
      new THREE.MeshStandardMaterial({ color: 0xff6a00, emissive: 0xff4400, emissiveIntensity: 2 }));
    crater.rotation.x = -Math.PI / 2;
    crater.position.set(-330, 99, -260);
    group.add(crater);
  }
  // Trackside lamps, billboards and checkpoint arches.
  for (let i = 30; i < SAMPLES; i += 40) {
    addLamp(group, def, samples[i].pos, samples[i].normal, i % 120 === 30 ? 1 : -1);
  }
  const boardTexts = ['TURBO', 'HAVOC', 'DRIFT!', 'BOOST', 'NO CLEAN RACES', 'TURBO', 'HAVOC', 'DRIFT!', 'BOOST', 'SEVEN MACHINES'];
  for (let k = 0; k < 10; k++) {
    const s = samples[Math.floor((k + 0.5) * SAMPLES / 10)];
    const p = s.pos.clone().addScaledVector(s.normal, (k % 2 ? 1 : -1) * (ROAD_HALF + 9));
    const tex = bannerTexture(boardTexts[k], def.name, '#141824', '#ffd23f');
    const board = new THREE.Mesh(new THREE.BoxGeometry(17, 3.6, 0.5),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }));
    board.position.set(p.x, 5.4, p.z);
    board.rotation.y = Math.atan2(s.tangent.x, s.tangent.z) + (k % 2 ? Math.PI : 0);
    board.castShadow = true;
    group.add(board);
    for (const off of [-6, 6]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 4.2, 8), paint(0x2b3040, 0.6, 0.6));
      const lp = p.clone().addScaledVector(s.tangent, off);
      leg.position.set(lp.x, 2.1, lp.z);
      group.add(leg);
    }
  }
  // Pennant flags along both rails and a distant mountain ring.
  for (let i = 0; i < SAMPLES; i += 36) {
    for (const side of [-1, 1]) {
      const s = samples[i];
      const p = s.pos.clone().addScaledVector(s.normal, side * (ROAD_HALF + 3.4));
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 6.4, 6), paint(0x2b3040, 0.5, 0.7));
      pole.position.set(p.x, 3.2, p.z);
      group.add(pole);
      const flag = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.05, 0.08),
        paint((i / 36 + (side > 0 ? 1 : 0)) % 2 ? def.accent : def.banner, 0.65, 0.1));
      const fp = p.clone().addScaledVector(s.tangent, 1.05);
      flag.position.set(fp.x, 5.8, fp.z);
      flag.rotation.y = Math.atan2(s.tangent.x, s.tangent.z) + Math.PI / 2;
      flag.castShadow = true;
      group.add(flag);
    }
  }
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + rand() * 0.2;
    const r = 400 + rand() * 90;
    const h = 55 + rand() * 75;
    const peak = new THREE.Mesh(new THREE.ConeGeometry(70 + rand() * 55, h, 7),
      paint(def.theme === 'cyber' ? 0x232c52 : def.theme === 'magma' ? 0x453038 : 0x5b8f7a, 1, 0));
    peak.position.set(Math.cos(a) * r, h / 2 - 4, Math.sin(a) * r);
    group.add(peak);
  }
  // Item box rows and boost pads at fixed progress marks.
  const itemRows = [0.14, 0.38, 0.62, 0.86].map((u) => Math.floor(u * SAMPLES));
  const boostPads = [0.26, 0.52, 0.76].map((u) => Math.floor(u * SAMPLES));
  for (const idx of boostPads) {
    const s = samples[idx];
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(7, 9),
      new THREE.MeshStandardMaterial({ color: 0x18e0ff, emissive: 0x0a7fb8, emissiveIntensity: 1.1, transparent: true, opacity: 0.85 }));
    pad.rotation.x = -Math.PI / 2;
    pad.rotation.z = Math.atan2(s.tangent.x, s.tangent.z);
    pad.position.set(s.pos.x, 0.07, s.pos.z);
    group.add(pad);
    const chev = new THREE.Mesh(new THREE.ConeGeometry(2.2, 4.4, 4),
      new THREE.MeshBasicMaterial({ color: 0xffffff }));
    chev.rotation.x = -Math.PI / 2;
    chev.rotation.z = Math.atan2(s.tangent.x, s.tangent.z);
    chev.scale.y = 1;
    chev.position.set(s.pos.x, 0.12, s.pos.z);
    group.add(chev);
  }
  return { group, samples, length, lights, itemRows, boostPads, def };
}

export function nearestIndex(samples, pos, hint) {
  let best = hint;
  let bestDist = Infinity;
  for (let d = -46; d <= 46; d++) {
    const i = ((hint + d) % SAMPLES + SAMPLES) % SAMPLES;
    const s = samples[i].pos;
    const dist = (s.x - pos.x) ** 2 + (s.z - pos.z) ** 2;
    if (dist < bestDist) { bestDist = dist; best = i; }
  }
  return best;
}
