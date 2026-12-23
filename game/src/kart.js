// Procedural kart models. Each machine is assembled from shaped bodywork,
// a driver, suspension arms, detailed wheels and signature parts so the
// seven silhouettes read apart at racing distance and in the garage.
import * as THREE from 'three';

const matCache = new Map();
export function paint(color, rough = 0.38, metal = 0.25) {
  const key = `${color}|${rough}|${metal}`;
  if (!matCache.has(key)) {
    matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }));
  }
  return matCache.get(key);
}

function box(w, h, d, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function rounded(w, h, d, material, x = 0, y = 0, z = 0) {
  // A scaled sphere reads as sculpted bodywork where a box reads as a crate.
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 14), material);
  mesh.scale.set(w, h, d);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function cylinder(rTop, rBottom, h, material, x = 0, y = 0, z = 0, seg = 16) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, h, seg), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  return mesh;
}

function buildWheel(radius, accent) {
  const wheel = new THREE.Group();
  const tire = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, radius * 0.72, 24),
    paint(0x15171d, 0.92, 0.02),
  );
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  wheel.add(tire);
  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, radius * 0.76, 18),
    paint(0xd8dee9, 0.3, 0.85),
  );
  rim.rotation.z = Math.PI / 2;
  wheel.add(rim);
  for (let i = 0; i < 5; i++) {
    const spoke = box(radius * 0.8, radius * 0.2, radius * 0.16, paint(accent, 0.35, 0.6));
    spoke.rotation.x = (i / 5) * Math.PI * 2;
    spoke.position.x = radius * 0.4;
    wheel.add(spoke);
    const spoke2 = spoke.clone();
    spoke2.position.x = -radius * 0.4;
    wheel.add(spoke2);
  }
  const hub = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.22, 12, 10), paint(accent, 0.3, 0.7));
  wheel.add(hub);
  return wheel;
}

function buildDriver(def) {
  const driver = new THREE.Group();
  const suit = paint(def.suit, 0.75, 0.05);
  const torso = rounded(0.72, 0.95, 0.62, suit, 0, 0.55, 0.1);
  torso.rotation.x = -0.16;
  driver.add(torso);
  const chestStripe = box(0.5, 0.16, 0.06, paint(def.accent, 0.5, 0.2), 0, 0.72, -0.24);
  chestStripe.rotation.x = -0.16;
  driver.add(chestStripe);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.34, 22, 16), paint(def.helmet, 0.22, 0.35));
  helmet.position.set(0, 1.22, -0.02);
  helmet.castShadow = true;
  driver.add(helmet);
  const visor = rounded(0.52, 0.26, 0.3, paint(0x0b1020, 0.12, 0.8), 0, 1.24, -0.24);
  driver.add(visor);
  const helmetStripe = box(0.14, 0.1, 0.62, paint(def.accent, 0.4, 0.3), 0, 1.52, 0.02);
  driver.add(helmetStripe);
  for (const side of [-1, 1]) {
    const arm = cylinder(0.11, 0.13, 0.72, suit, side * 0.42, 0.72, -0.28);
    arm.rotation.x = 1.05;
    arm.rotation.z = side * -0.35;
    driver.add(arm);
    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), paint(def.accent, 0.6, 0.1));
    glove.position.set(side * 0.3, 0.52, -0.62);
    driver.add(glove);
    const leg = cylinder(0.13, 0.15, 0.8, suit, side * 0.26, 0.12, -0.42);
    leg.rotation.x = 1.35;
    driver.add(leg);
  }
  return driver;
}

export function buildKart(def) {
  const s = def.shape;
  const kart = new THREE.Group();
  const bodyMat = paint(def.body, 0.3, 0.35);
  const accentMat = paint(def.accent, 0.35, 0.4);
  const trimMat = paint(def.trim, 0.55, 0.3);
  const darkMetal = paint(0x232733, 0.45, 0.7);

  // Chassis floor and sculpted central body.
  kart.add(box(s.width * 0.92, 0.16, s.length * 0.94, trimMat, 0, s.stance, 0));
  const spine = rounded(s.width * 0.78, 0.62, s.length * 0.82, bodyMat, 0, s.stance + 0.3, 0.12);
  kart.add(spine);
  // Long tapered nose cone, the main silhouette cue from the chase camera.
  const nose = new THREE.Mesh(new THREE.ConeGeometry(s.width * 0.34, s.nose * 1.7, 18), bodyMat);
  nose.rotation.x = -Math.PI / 2;
  nose.scale.y = 1;
  nose.scale.x = 1.25;
  nose.position.set(0, s.stance + 0.34, -s.length * 0.5 - s.nose * 0.42);
  nose.castShadow = true;
  kart.add(nose);
  const noseStripe = box(0.22, 0.08, s.nose * 1.15, accentMat, 0, s.stance + 0.62, -s.length * 0.52);
  noseStripe.rotation.x = 0.1;
  kart.add(noseStripe);
  // Front wing with end plates.
  kart.add(box(s.width * 1.18, 0.09, 0.55, trimMat, 0, s.stance + 0.08, -s.length * 0.56));
  for (const side of [-1, 1]) {
    kart.add(box(0.08, 0.34, 0.6, accentMat, side * s.width * 0.58, s.stance + 0.2, -s.length * 0.56));
    // Side pods with intake mouths.
    const pod = rounded(0.55, 0.55, s.length * 0.52, bodyMat, side * s.width * 0.52, s.stance + 0.34, 0.28);
    kart.add(pod);
    kart.add(box(0.1, 0.3, 0.7, paint(0x0a0c12, 0.8, 0.2), side * s.width * 0.72, s.stance + 0.36, 0.05));
    kart.add(box(0.06, 0.12, s.length * 0.4, accentMat, side * s.width * 0.74, s.stance + 0.58, 0.3));
  }
  // Cockpit rim, seat back and headrest.
  kart.add(rounded(1.05, 0.4, 1.35, trimMat, 0, s.stance + 0.52, 0.42));
  const seat = box(0.95, 1.0, 0.22, trimMat, 0, s.stance + 0.95, 0.98);
  seat.rotation.x = 0.22;
  kart.add(seat);
  kart.add(box(0.6, 0.34, 0.18, accentMat, 0, s.stance + 1.42, 1.08));
  // Steering wheel on a column.
  const column = cylinder(0.05, 0.05, 0.6, darkMetal, 0, s.stance + 0.72, -0.28);
  column.rotation.x = 0.9;
  kart.add(column);
  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.055, 10, 24), trimMat);
  wheelRim.position.set(0, s.stance + 0.88, -0.42);
  wheelRim.rotation.x = -0.5;
  kart.add(wheelRim);
  // Engine block, exhaust stacks and rear wing on twin pylons.
  kart.add(box(1.0, 0.55, 0.8, darkMetal, 0, s.stance + 0.62, s.length * 0.4));
  kart.add(box(0.7, 0.18, 0.5, accentMat, 0, s.stance + 0.95, s.length * 0.4));
  const flames = [];
  for (const side of [-1, 1]) {
    const pipe = cylinder(0.11, 0.14, 0.55, paint(0xb9c2d4, 0.25, 0.9), side * 0.34, s.stance + 0.58, s.length * 0.56);
    pipe.rotation.x = Math.PI / 2;
    kart.add(pipe);
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.19, 1.15, 12),
      new THREE.MeshBasicMaterial({ color: 0xffa02e, transparent: true, opacity: 0.8 }),
    );
    flame.rotation.x = Math.PI / 2;
    flame.position.set(side * 0.34, s.stance + 0.58, s.length * 0.56 + 0.55);
    flame.visible = false;
    kart.add(flame);
    flames.push(flame);
    const pylon = box(0.09, 0.85, 0.3, trimMat, side * s.width * 0.3, s.stance + 1.05, s.length * 0.48);
    pylon.rotation.x = -0.18;
    kart.add(pylon);
  }
  const rearWing = box(s.width * (0.85 + s.wing * 0.45), 0.09, 0.62, bodyMat, 0, s.stance + 1.5, s.length * 0.52);
  rearWing.rotation.x = 0.16;
  kart.add(rearWing);
  kart.add(box(s.width * (0.85 + s.wing * 0.45), 0.05, 0.2, accentMat, 0, s.stance + 1.56, s.length * 0.56));
  for (const side of [-1, 1]) {
    kart.add(box(0.07, 0.42, 0.66, accentMat, side * s.width * (0.42 + s.wing * 0.22), s.stance + 1.42, s.length * 0.52));
  }
  // Shark fin and headlights, sized per machine.
  if (s.fin > 0.2) {
    const fin = box(0.07, s.fin, 1.1, accentMat, 0, s.stance + 1.05, s.length * 0.28);
    fin.rotation.x = -0.25;
    kart.add(fin);
  }
  for (const side of [-1, 1]) {
    const lamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xfff6c8, emissive: 0xffdf7a, emissiveIntensity: 1.6 }),
    );
    lamp.position.set(side * s.width * 0.3, s.stance + 0.5, -s.length * 0.55);
    kart.add(lamp);
    const tail = box(0.34, 0.11, 0.06, new THREE.MeshStandardMaterial({ color: 0xff2233, emissive: 0xcc1122, emissiveIntensity: 1.2 }), side * 0.42, s.stance + 0.72, s.length * 0.52);
    kart.add(tail);
  }
  // Signature extras keep the roster honest: bull bar, roof rack, hover skirt.
  if (def.id === 'iron-beast') {
    for (const side of [-1, 1]) kart.add(box(0.12, 0.7, 0.12, darkMetal, side * 0.7, s.stance + 0.45, -s.length * 0.62));
    kart.add(box(1.6, 0.14, 0.12, darkMetal, 0, s.stance + 0.78, -s.length * 0.62));
    kart.add(box(1.6, 0.14, 0.12, accentMat, 0, s.stance + 0.3, -s.length * 0.62));
  }
  if (def.id === 'wild-tracker') {
    kart.add(box(1.3, 0.1, 1.0, trimMat, 0, s.stance + 1.78, 0.7));
    for (const side of [-1, 1]) kart.add(box(0.09, 0.5, 0.09, darkMetal, side * 0.6, s.stance + 1.5, 0.7));
    kart.add(rounded(0.8, 0.4, 0.8, accentMat, 0, s.stance + 1.98, 0.7));
  }
  if (def.id === 'apex-zero' || def.id === 'nitro-phantom') {
    const skirt = new THREE.Mesh(
      new THREE.TorusGeometry(s.width * 0.62, 0.07, 8, 32),
      new THREE.MeshStandardMaterial({ color: def.accent, emissive: def.accent, emissiveIntensity: 1.1 }),
    );
    skirt.rotation.x = Math.PI / 2;
    skirt.scale.set(1, 1.7, 1);
    skirt.position.y = 0.16;
    kart.add(skirt);
  }
  // Underglow, mirrors and a pennant make speed and identity read at distance.
  const glow = new THREE.Mesh(
    new THREE.CircleGeometry(1.65, 24),
    new THREE.MeshBasicMaterial({ color: def.accent, transparent: true, opacity: 0.34, depthWrite: false }),
  );
  glow.rotation.x = -Math.PI / 2;
  glow.scale.set(1, 1.55, 1);
  glow.position.y = 0.06;
  kart.add(glow);
  for (const side of [-1, 1]) {
    const stalk = cylinder(0.035, 0.035, 0.55, darkMetal, side * 0.72, s.stance + 1.05, -0.18);
    stalk.rotation.z = side * 0.7;
    kart.add(stalk);
    kart.add(rounded(0.34, 0.22, 0.1, accentMat, side * 0.92, s.stance + 1.22, -0.18));
  }
  const antenna = cylinder(0.025, 0.025, 1.5, darkMetal, -s.width * 0.42, s.stance + 1.35, s.length * 0.5);
  kart.add(antenna);
  const pennant = box(0.62, 0.34, 0.04, accentMat, -s.width * 0.42 + 0.32, s.stance + 1.95, s.length * 0.5);
  kart.add(pennant);
  // Wheels with suspension arms; front pair steers.
  const wheels = [];
  const wheelPos = [
    [-s.width * 0.62, -s.length * 0.36, true], [s.width * 0.62, -s.length * 0.36, true],
    [-s.width * 0.64, s.length * 0.38, false], [s.width * 0.64, s.length * 0.38, false],
  ];
  for (const [x, z, front] of wheelPos) {
    const radius = front ? s.wheels * 0.92 : s.wheels * 1.08;
    const pivot = new THREE.Group();
    pivot.position.set(x, radius, z);
    const wheel = buildWheel(radius, def.accent);
    pivot.add(wheel);
    kart.add(pivot);
    const arm = box(Math.abs(x) * 0.9, 0.09, 0.12, darkMetal, x * 0.55, radius + 0.12, z);
    kart.add(arm);
    wheels.push({ pivot, wheel, front, radius });
  }
  const driver = buildDriver(def);
  driver.position.set(0, s.stance + 0.55, 0.42);
  kart.add(driver);
  // Shield bubble, hidden until the item is live.
  const shield = new THREE.Mesh(
    new THREE.SphereGeometry(2.15, 24, 16),
    new THREE.MeshStandardMaterial({
      color: 0x54d8ff, transparent: true, opacity: 0.28, roughness: 0.1, metalness: 0,
      emissive: 0x1a7fb8, emissiveIntensity: 0.7, depthWrite: false,
    }),
  );
  shield.scale.set(1, 0.78, 1.25);
  shield.position.y = 1.0;
  shield.visible = false;
  kart.add(shield);
  kart.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  kart.scale.setScalar(1.42);
  return { group: kart, wheels, flames, shield, driver };
}

export function animateKart(parts, state, dt, time) {
  for (const w of parts.wheels) {
    w.wheel.rotation.x += (state.speed / w.radius) * dt;
    if (w.front) w.pivot.rotation.y = state.steerVis * 0.42;
  }
  const boosting = state.boostTimer > 0;
  for (const flame of parts.flames) {
    flame.visible = boosting || state.throttle > 0.7;
    if (flame.visible) {
      const flicker = 0.85 + Math.sin(time * 47 + flame.position.x * 9) * 0.22;
      flame.scale.set(1, boosting ? flicker * 1.05 : flicker * 0.45, 1);
      flame.material.color.set(boosting ? 0x35c8ff : 0xffa02e);
    }
  }
  parts.shield.visible = state.shieldTimer > 0;
  if (parts.shield.visible) {
    parts.shield.rotation.y += dt * 1.6;
    parts.shield.material.opacity = 0.22 + Math.sin(time * 6) * 0.07;
  }
  parts.driver.rotation.z = -state.steerVis * 0.14;
  parts.driver.position.y = parts.driver.userData.baseY ?? parts.driver.position.y;
  parts.driver.userData.baseY = parts.driver.position.y;
  parts.driver.position.y += Math.sin(time * 23) * 0.008 * Math.min(1, Math.abs(state.speed) / 30);
}
