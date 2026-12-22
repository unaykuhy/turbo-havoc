// Battle items: glowing pickup boxes on the racing line and the five
// effects they grant. Each item has its own colour, icon letter, sound hook
// and on-track visual so a screenshot reads the chaos instantly.
import * as THREE from 'three';
import { ROAD_HALF } from './track.js';

export const ITEMS = {
  rocket: { name: 'ROCKET', icon: 'R', color: 0xe8322a, css: '#e8322a' },
  turbo: { name: 'TURBO', icon: 'T', color: 0xffa02e, css: '#ffa02e' },
  shield: { name: 'SHIELD', icon: 'S', color: 0x54d8ff, css: '#54d8ff' },
  oil: { name: 'OIL TRAP', icon: 'O', color: 0x8a5cff, css: '#8a5cff' },
  magnet: { name: 'MAGNET', icon: 'M', color: 0x2ee6a8, css: '#2ee6a8' },
};

// Comeback weighting: leaders draw defence, trailers draw rockets.
export function rollItem(position, fieldSize, rand = Math.random) {
  const behind = fieldSize > 1 ? (position - 1) / (fieldSize - 1) : 0;
  const weights = {
    rocket: 0.12 + behind * 0.3,
    turbo: 0.26,
    shield: 0.3 - behind * 0.16,
    oil: 0.2 - behind * 0.06,
    magnet: 0.12 + behind * 0.1,
  };
  let roll = rand();
  for (const [id, w] of Object.entries(weights)) {
    roll -= w;
    if (roll <= 0) return id;
  }
  return 'turbo';
}

function boxTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 128, 128);
  grad.addColorStop(0, '#ffe259');
  grad.addColorStop(0.55, '#ff7518');
  grad.addColorStop(1, '#ff2e88');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = 'rgba(255,255,255,0.9)';
  g.lineWidth = 7;
  g.strokeRect(7, 7, 114, 114);
  g.fillStyle = '#ffffff';
  g.font = '900 76px Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('?', 64, 68);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class ItemBoxes {
  constructor(scene, track) {
    this.boxes = [];
    const tex = boxTexture();
    const geo = new THREE.BoxGeometry(1.7, 1.7, 1.7);
    const mat = new THREE.MeshStandardMaterial({
      map: tex, emissive: 0xff7518, emissiveIntensity: 0.55, roughness: 0.35,
      transparent: true, opacity: 0.96,
    });
    for (const rowIdx of track.itemRows) {
      const s = track.samples[rowIdx];
      for (const lane of [-0.62, -0.21, 0.21, 0.62]) {
        const mesh = new THREE.Mesh(geo, mat);
        const p = s.pos.clone().addScaledVector(s.normal, lane * ROAD_HALF);
        mesh.position.set(p.x, 1.55, p.z);
        mesh.castShadow = true;
        scene.add(mesh);
        const halo = new THREE.Mesh(
          new THREE.TorusGeometry(1.45, 0.07, 8, 28),
          new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.8 }),
        );
        halo.rotation.x = Math.PI / 2;
        halo.position.copy(mesh.position).setY(0.35);
        scene.add(halo);
        this.boxes.push({ mesh, halo, home: mesh.position.clone(), active: true, timer: 0, pull: null });
      }
    }
  }

  update(dt, time) {
    for (const box of this.boxes) {
      if (!box.active) {
        box.timer -= dt;
        if (box.timer <= 0) {
          box.active = true;
          box.mesh.visible = true;
          box.halo.visible = true;
          box.mesh.position.copy(box.home);
        }
        continue;
      }
      box.mesh.rotation.y += dt * 2.4;
      box.mesh.rotation.x = Math.sin(time * 2.2 + box.home.x) * 0.28;
      if (!box.pull) box.mesh.position.y = 1.55 + Math.sin(time * 3 + box.home.z) * 0.28;
      box.halo.rotation.z += dt * 1.4;
      const pulse = 1 + Math.sin(time * 4 + box.home.x) * 0.12;
      box.halo.scale.setScalar(pulse);
    }
  }

  collect(box) {
    box.active = false;
    box.timer = 6;
    box.pull = null;
    box.mesh.visible = false;
    box.halo.visible = false;
  }

  reset() {
    for (const box of this.boxes) {
      box.active = true;
      box.timer = 0;
      box.pull = null;
      box.mesh.visible = true;
      box.halo.visible = true;
      box.mesh.position.copy(box.home);
    }
  }
}

export function makeRocketMesh() {
  const rocket = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 1.9, 14),
    new THREE.MeshStandardMaterial({ color: 0xf2f4f8, roughness: 0.3, metalness: 0.4 }));
  body.rotation.x = Math.PI / 2;
  rocket.add(body);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.9, 14),
    new THREE.MeshStandardMaterial({ color: 0xe8322a, roughness: 0.35 }));
  tip.rotation.x = -Math.PI / 2;
  tip.position.z = -1.35;
  rocket.add(tip);
  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.72, 0.6),
      new THREE.MeshStandardMaterial({ color: 0xe8322a, roughness: 0.4 }));
    const a = (i / 4) * Math.PI * 2;
    fin.position.set(Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0.85);
    fin.rotation.z = a;
    rocket.add(fin);
  }
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.34, 1.5, 12),
    new THREE.MeshBasicMaterial({ color: 0xffa02e, transparent: true, opacity: 0.9 }));
  flame.rotation.x = Math.PI / 2;
  flame.position.z = 1.65;
  rocket.add(flame);
  rocket.userData.flame = flame;
  return rocket;
}

export function makeOilMesh() {
  const oil = new THREE.Group();
  const slick = new THREE.Mesh(new THREE.CircleGeometry(2.1, 22),
    new THREE.MeshStandardMaterial({ color: 0x14101f, roughness: 0.15, metalness: 0.65, transparent: true, opacity: 0.92 }));
  slick.rotation.x = -Math.PI / 2;
  slick.position.y = 0.09;
  oil.add(slick);
  const sheen = new THREE.Mesh(new THREE.CircleGeometry(1.25, 22),
    new THREE.MeshBasicMaterial({ color: 0x8a5cff, transparent: true, opacity: 0.4 }));
  sheen.rotation.x = -Math.PI / 2;
  sheen.position.set(0.4, 0.11, 0.3);
  oil.add(sheen);
  return oil;
}

export class Particles {
  constructor(scene, capacity = 900) {
    this.capacity = capacity;
    this.positions = new Float32Array(capacity * 3);
    this.colors = new Float32Array(capacity * 3);
    this.velocities = new Float32Array(capacity * 3);
    this.life = new Float32Array(capacity);
    this.cursor = 0;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    const mat = new THREE.PointsMaterial({ size: 0.55, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
    for (let i = 0; i < capacity; i++) this.positions[i * 3 + 1] = -50;
  }

  burst(pos, colorHex, count, speed = 9, up = 6, life = 0.7) {
    const color = new THREE.Color(colorHex);
    for (let n = 0; n < count; n++) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % this.capacity;
      this.positions.set([pos.x, pos.y, pos.z], i * 3);
      const a = Math.random() * Math.PI * 2;
      const r = (0.3 + Math.random() * 0.7) * speed;
      this.velocities.set([Math.cos(a) * r, Math.random() * up, Math.sin(a) * r], i * 3);
      const shade = 0.75 + Math.random() * 0.45;
      this.colors.set([color.r * shade, color.g * shade, color.b * shade], i * 3);
      this.life[i] = life * (0.6 + Math.random() * 0.7);
    }
  }

  update(dt) {
    for (let i = 0; i < this.capacity; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.positions[i * 3 + 1] = -50; continue; }
      this.velocities[i * 3 + 1] -= 13 * dt;
      this.positions[i * 3] += this.velocities[i * 3] * dt;
      this.positions[i * 3 + 1] += this.velocities[i * 3 + 1] * dt;
      this.positions[i * 3 + 2] += this.velocities[i * 3 + 2] * dt;
      if (this.positions[i * 3 + 1] < 0.12) this.positions[i * 3 + 1] = 0.12;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
  }
}
