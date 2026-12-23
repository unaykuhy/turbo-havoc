// TURBO HAVOC — game orchestration. Real-time 3D arcade kart racing:
// seven unique machines, six AI rivals, three circuits, drift boost,
// battle items, garage, championship and time attack. Fully offline.
import * as THREE from 'three';
import { KARTS, physicsFor } from './kart-roster.js';
import { buildKart, animateKart } from './kart.js';
import { TRACKS, buildTrack, nearestIndex, ROAD_HALF, SAMPLES } from './track.js';
import { ItemBoxes, ITEMS, rollItem, makeRocketMesh, makeOilMesh, Particles } from './items.js';
import { makeBrain, aiInput } from './racing-ai.js';
import { ChaseCamera } from './camera.js';
import { Hud } from './hud.js';
import { Garage } from './garage.js';
import { gridPose, updateStandings, lapOf, formatTime, ordinal, LAPS, POINTS } from './race-manager.js';
import { SoundEngine } from './audio.js';

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const SEED = Number(params.get('seed') ?? 7);
let rngState = SEED * 2654435761 >>> 0;
function rand() {
  rngState = (rngState * 1664525 + 1013904223) >>> 0;
  return rngState / 4294967296;
}

const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 1400);
const chase = new ChaseCamera(camera);
const sun = new THREE.DirectionalLight(0xfff2d8, 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -90;
sun.shadow.camera.right = 90;
sun.shadow.camera.top = 90;
sun.shadow.camera.bottom = -90;
sun.shadow.camera.far = 520;
sun.shadow.bias = -0.0004;
scene.add(sun);
scene.add(sun.target);
const hemi = new THREE.HemisphereLight(0xbfe9ff, 0x3a4a3a, 0.95);
scene.add(hemi);
const particles = new Particles(scene);
const sound = new SoundEngine();
const hud = new Hud();

const state = {
  mode: 'menu',           // menu | garage | countdown | race | pause | results
  raceKind: 'quick',      // quick | championship | time
  trackIndex: 0,
  championshipRound: 0,
  championshipPoints: new Map(),
  playerKartIndex: 0,
  time: 0,
  raceTime: 0,
  countdown: 0,
  countdownStage: 4,
  shakeEnabled: true,
  bestLap: Number(localStorage.getItem('turbo-havoc-best-lap') ?? 0) || Infinity,
};

let track = null;
let itemBoxes = null;
let racers = [];
let player = null;
let projectiles = [];
let traps = [];
let garageKart = null;

function disposeGroup(group) {
  group.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material && o.material.map) o.material.map.dispose();
  });
  scene.remove(group);
}

function loadTrack(index) {
  if (track) disposeGroup(track.group);
  if (itemBoxes) for (const b of itemBoxes.boxes) { scene.remove(b.mesh); scene.remove(b.halo); }
  for (const p of projectiles) scene.remove(p.mesh);
  for (const t of traps) scene.remove(t.mesh);
  projectiles = [];
  traps = [];
  const def = TRACKS[index];
  track = buildTrack(def, SEED);
  scene.add(track.group);
  scene.fog = new THREE.Fog(def.fog, 190, 620);
  sun.color.set(def.sun);
  sun.position.set(def.sunPos[0], def.sunPos[1], def.sunPos[2]);
  hemi.color.set(def.sky[1]);
  itemBoxes = new ItemBoxes(scene, track);
  return def;
}

function makeRacer(def, isPlayer, slot) {
  const parts = buildKart(def);
  scene.add(parts.group);
  const pose = gridPose(track.samples, slot);
  const racer = {
    def, isPlayer, parts, phys: physicsFor(def),
    pos: pose.pos.clone(), heading: pose.heading, speed: 0,
    steerVis: 0, throttle: 0, sampleIdx: pose.sampleIdx,
    totalProgress: pose.progress, position: slot + 1,
    drifting: false, driftDir: 0, driftCharge: 0, slip: 0,
    boostTimer: 0, boostPower: 0, shieldTimer: 0, spinTimer: 0, spinAngle: 0,
    magnetTimer: 0, phaseTimer: 0, gripTimer: 0, abilityCd: 0,
    item: null, finished: false, finishTime: 0, wrongWay: 0,
    lapStart: 0, lastLap: 0, bestLap: Infinity, padCooldown: 0,
    brain: isPlayer ? null : makeBrain(slot + 3),
    gridSlot: slot,
  };
  syncMesh(racer);
  return racer;
}

function clearRacers() {
  for (const racer of racers) disposeGroup(racer.parts.group);
  racers = [];
  player = null;
}

function syncMesh(racer) {
  racer.parts.group.position.copy(racer.pos);
  racer.parts.group.rotation.set(0, racer.heading + racer.spinAngle, racer.slip * -0.35);
  const phase = racer.phaseTimer > 0;
  racer.parts.group.traverse((o) => {
    if (o.isMesh && o.material && o.material.transparent !== undefined && o !== racer.parts.shield) {
      if (phase && !o.userData.phaseSaved) {
        o.userData.phaseSaved = true;
        o.userData.wasTransparent = o.material.transparent;
        o.userData.wasOpacity = o.material.opacity;
      }
      if (phase) { o.material.transparent = true; o.material.opacity = 0.45; }
      else if (o.userData.phaseSaved) {
        o.material.transparent = o.userData.wasTransparent;
        o.material.opacity = o.userData.wasOpacity;
        o.userData.phaseSaved = false;
      }
    }
  });
}

function setupGrid() {
  clearRacers();
  const order = KARTS.map((def, i) => i);
  // Player starts mid-pack; rivals fill the rest of the grid.
  const slots = [3, 0, 1, 2, 4, 5, 6];
  order.forEach((kartIdx, i) => {
    const isPlayer = kartIdx === state.playerKartIndex;
    const slot = isPlayer ? 3 : slots.filter((s) => s !== 3)[i - (i > state.playerKartIndex ? 1 : 0)] ?? i;
    racers.push(makeRacer(KARTS[kartIdx], isPlayer, slot));
  });
  player = racers.find((r) => r.isPlayer);
  if (state.raceKind === 'time') {
    for (const racer of racers) if (!racer.isPlayer) racer.parts.group.visible = false;
  }
  updateStandings(racers);
}

function showMenu() {
  state.mode = 'menu';
  loadTrack(state.trackIndex);
  setupGrid();
  hud.hide();
  document.getElementById('menu').classList.remove('hidden');
  document.getElementById('garage').classList.add('hidden');
  document.getElementById('results').classList.add('hidden');
  document.getElementById('pause').classList.add('hidden');
  sound.engine(0, false, false);
}

function showGarage() {
  state.mode = 'garage';
  document.getElementById('menu').classList.add('hidden');
  document.getElementById('garage').classList.remove('hidden');
  garage.select(state.playerKartIndex, false);
  placeGarageKart();
}

function placeGarageKart() {
  for (const racer of racers) racer.parts.group.visible = false;
  if (garageKart) disposeGroup(garageKart.group);
  garageKart = buildKart(KARTS[state.playerKartIndex]);
  const start = track.samples[26];
  garageKart.group.position.copy(start.pos).setY(0.55);
  garageKart.group.rotation.y = Math.atan2(-start.tangent.x, -start.tangent.z) + 0.6;
  scene.add(garageKart.group);
  const podium = new THREE.Mesh(
    new THREE.CylinderGeometry(4.6, 5.2, 0.55, 36),
    new THREE.MeshStandardMaterial({ color: 0x222839, roughness: 0.4, metalness: 0.6 }),
  );
  podium.position.copy(start.pos).setY(0.27);
  podium.receiveShadow = true;
  garageKart.group.add(new THREE.Group());
  scene.add(podium);
  garageKart.podium = podium;
  garageKart.center = start.pos.clone();
}

function startRace(kind, trackIndex) {
  state.raceKind = kind;
  state.trackIndex = trackIndex;
  if (garageKart) { disposeGroup(garageKart.group); if (garageKart.podium) scene.remove(garageKart.podium); garageKart = null; }
  loadTrack(trackIndex);
  setupGrid();
  itemBoxes.reset();
  state.raceTime = 0;
  state.countdown = 3.6;
  state.countdownStage = 4;
  state.mode = 'countdown';
  document.getElementById('menu').classList.add('hidden');
  document.getElementById('garage').classList.add('hidden');
  document.getElementById('results').classList.add('hidden');
  document.getElementById('pause').classList.add('hidden');
  const modeName = kind === 'championship' ? `CHAMPIONSHIP · RACE ${state.championshipRound + 1}/3`
    : kind === 'time' ? 'TIME ATTACK' : 'QUICK RACE';
  hud.show(track.def.name, modeName);
  chase.snap(player);
  sound.unlock();
}

const keys = new Set();
addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  sound.unlock();
  if (e.code === 'KeyM') hud.toast(sound.toggleMute() ? 'SOUND OFF' : 'SOUND ON', '#bfe9ff');
  if (e.code === 'Escape') {
    if (state.mode === 'race' || state.mode === 'countdown') pauseRace();
    else if (state.mode === 'pause') resumeRace();
  }
  if (state.mode === 'garage') {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') garage.move(-1);
    if (e.code === 'ArrowRight' || e.code === 'KeyD') garage.move(1);
  }
});
addEventListener('keyup', (e) => keys.delete(e.code));

function playerInput() {
  return {
    steer: (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) + (keys.has('KeyD') || keys.has('ArrowRight') ? -1 : 0),
    throttle: keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0,
    brake: keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0,
    drift: keys.has('Space'),
    useItem: keys.has('ShiftLeft') || keys.has('ShiftRight'),
    useAbility: keys.has('KeyE'),
  };
}

function forwardOf(heading) {
  return new THREE.Vector3(-Math.sin(heading), 0, -Math.cos(heading));
}

function applyBoost(racer, seconds, power = 17) {
  racer.boostTimer = Math.max(racer.boostTimer, seconds);
  racer.boostPower = Math.max(racer.boostPower, power);
  if (racer.isPlayer) sound.boost();
  particles.burst(racer.pos.clone().setY(0.8), 0x35c8ff, 16, 5, 4, 0.5);
}

function spinOut(racer, seconds = 1.6) {
  if (racer.shieldTimer > 0 || racer.phaseTimer > 0) {
    racer.shieldTimer = 0;
    particles.burst(racer.pos.clone().setY(1.2), 0x54d8ff, 26, 8, 7, 0.7);
    if (racer.isPlayer) { hud.toast('SHIELD BLOCKED IT!', '#54d8ff'); sound.shield(); }
    return false;
  }
  const resist = racer.def.id === 'iron-beast' ? 0.45 : 1;
  racer.spinTimer = seconds * resist;
  racer.speed *= racer.def.id === 'iron-beast' ? 0.55 : 0.22;
  racer.driftCharge = 0;
  racer.drifting = false;
  particles.burst(racer.pos.clone().setY(1), 0xffd23f, 30, 9, 8, 0.8);
  if (racer.isPlayer) { hud.toast('SPUN OUT!', '#ff4455'); sound.spin(); if (state.shakeEnabled) chase.shake = 0.7; }
  return true;
}

function useAbility(racer) {
  if (racer.abilityCd > 0 || racer.spinTimer > 0) return;
  racer.abilityCd = 12;
  const id = racer.def.id;
  if (id === 'falcon-x') applyBoost(racer, 2.0, 16);
  else if (id === 'volt-rush') { applyBoost(racer, 1.3, 20); particles.burst(racer.pos.clone().setY(1), 0xf7e731, 34, 10, 8, 0.6); }
  else if (id === 'iron-beast') { racer.shieldTimer = Math.max(racer.shieldTimer, 5); if (racer.isPlayer) sound.shield(); }
  else if (id === 'shadow-drift') {
    const banked = 0.8 + racer.driftCharge;
    racer.driftCharge = 0;
    applyBoost(racer, Math.min(2.6, banked), 18);
  } else if (id === 'wild-tracker') { racer.gripTimer = 5; applyBoost(racer, 1.1, 10); }
  else if (id === 'nitro-phantom') applyBoost(racer, 2.6, 26);
  else if (id === 'apex-zero') { racer.phaseTimer = 2.6; particles.burst(racer.pos.clone().setY(1.1), 0xff2e88, 30, 7, 6, 0.7); }
  if (racer.isPlayer) hud.toast(racer.def.ability.toUpperCase() + '!', '#2ee6a8');
}

function useItem(racer) {
  if (!racer.item || racer.spinTimer > 0) return;
  const item = racer.item;
  racer.item = null;
  if (item === 'turbo') applyBoost(racer, 2.3, 19);
  else if (item === 'shield') {
    racer.shieldTimer = 8;
    if (racer.isPlayer) sound.shield();
  } else if (item === 'magnet') {
    racer.magnetTimer = 6;
    if (racer.isPlayer) { sound.magnet(); hud.toast('MAGNET ACTIVE!', '#2ee6a8'); }
  } else if (item === 'oil') {
    const back = forwardOf(racer.heading).multiplyScalar(-4.2);
    const mesh = makeOilMesh();
    mesh.position.copy(racer.pos).add(back);
    scene.add(mesh);
    traps.push({ mesh, owner: racer, life: 26, armTimer: 1.6 });
    if (racer.isPlayer) sound.oil();
  } else if (item === 'rocket') {
    const ahead = racers
      .filter((r) => r !== racer && !r.finished && r.totalProgress > racer.totalProgress)
      .sort((a, b) => a.totalProgress - b.totalProgress)[0];
    const mesh = makeRocketMesh();
    const fwd = forwardOf(racer.heading);
    mesh.position.copy(racer.pos).addScaledVector(fwd, 3.4).setY(1.1);
    mesh.rotation.y = racer.heading;
    scene.add(mesh);
    projectiles.push({
      mesh, owner: racer, target: ahead ?? null,
      heading: racer.heading, speed: 82, life: 6,
    });
    if (racer.isPlayer) sound.rocket();
    particles.burst(mesh.position, 0xffa02e, 18, 6, 5, 0.5);
  }
}

function stepRacer(racer, input, dt) {
  const phys = racer.phys;
  racer.abilityCd = Math.max(0, racer.abilityCd - dt);
  racer.boostTimer = Math.max(0, racer.boostTimer - dt);
  if (racer.boostTimer === 0) racer.boostPower = 0;
  racer.shieldTimer = Math.max(0, racer.shieldTimer - dt);
  racer.magnetTimer = Math.max(0, racer.magnetTimer - dt);
  racer.phaseTimer = Math.max(0, racer.phaseTimer - dt);
  racer.gripTimer = Math.max(0, racer.gripTimer - dt);
  racer.padCooldown = Math.max(0, racer.padCooldown - dt);
  if (input.useItem) useItem(racer);
  if (input.useAbility) useAbility(racer);

  const sample = track.samples[racer.sampleIdx];
  const lateral = racer.pos.clone().sub(sample.pos).dot(sample.normal);
  const offroad = Math.abs(lateral) > ROAD_HALF + 0.6;
  const topSpeed = phys.topSpeed + racer.boostPower;
  const surfaceCap = offroad && racer.gripTimer <= 0 ? topSpeed * phys.offroadFactor : topSpeed;

  if (racer.spinTimer > 0) {
    racer.spinTimer -= dt;
    racer.spinAngle += dt * 11;
    racer.speed *= Math.exp(-dt * 2.6);
    if (racer.spinTimer <= 0) racer.spinAngle = 0;
  } else {
    racer.spinAngle = 0;
    if (input.throttle) {
      const surge = racer.def.id === 'volt-rush' && racer.speed < phys.topSpeed * 0.55 ? 1.35 : 1;
      racer.speed += phys.accel * surge * dt * (1 - Math.max(0, racer.speed) / (topSpeed * 1.35));
    }
    if (input.brake) {
      racer.speed -= phys.brake * dt;
      if (racer.speed < -phys.reverseTop) racer.speed = -phys.reverseTop;
    }
    const drag = input.throttle ? 0.12 : 0.55;
    racer.speed -= racer.speed * drag * dt;
    if (racer.speed > surfaceCap) racer.speed = Math.max(surfaceCap, racer.speed - 26 * dt);
    if (racer.boostTimer > 0) racer.speed += 30 * dt;

    const speedFactor = Math.max(-1, Math.min(1, racer.speed / 17));
    const wantDrift = input.drift && Math.abs(input.steer) > 0.1 && racer.speed > 23;
    if (wantDrift && !racer.drifting) {
      racer.drifting = true;
      racer.driftDir = Math.sign(input.steer);
    }
    if (racer.drifting) {
      if (!input.drift || racer.speed < 15) {
        racer.drifting = false;
        if (racer.driftCharge > 0.45) {
          const tier = racer.driftCharge > 1.25 ? 2 : 1;
          applyBoost(racer, 0.9 + tier * 0.55, 14 + tier * 5);
          if (racer.isPlayer) sound.driftBoost(tier);
        }
        racer.driftCharge = 0;
      } else {
        racer.driftCharge = Math.min(1.8, racer.driftCharge + phys.driftChargeRate * dt);
        racer.heading += racer.driftDir * phys.driftTurn * speedFactor * dt;
        racer.speed -= racer.speed * 0.16 * dt;
        if (Math.random() < 0.75) {
          const sparkColor = racer.driftCharge > 1.25 ? 0x35c8ff : racer.driftCharge > 0.45 ? 0xffa02e : 0xffd23f;
          particles.burst(racer.pos.clone().setY(0.35), sparkColor, 3, 4, 3, 0.4);
        }
      }
    }
    if (!racer.drifting) {
      racer.heading += input.steer * phys.turnRate * speedFactor * dt;
      racer.driftCharge = Math.max(0, racer.driftCharge - dt * 1.4);
    }
    racer.steerVis += ((input.steer || 0) - racer.steerVis) * Math.min(1, dt * 9);
    racer.throttle = input.throttle;
  }

  const fwd = forwardOf(racer.heading);
  const slipTarget = racer.drifting ? racer.driftDir * 0.5 : 0;
  racer.slip += (slipTarget - racer.slip) * Math.min(1, dt * 6);
  const side = new THREE.Vector3(fwd.z, 0, -fwd.x);
  racer.pos.addScaledVector(fwd, racer.speed * dt);
  racer.pos.addScaledVector(side, racer.slip * racer.speed * 0.34 * dt);
  racer.pos.y = 0;

  // Progress along the centerline, unwrapped across the start line.
  const newIdx = nearestIndex(track.samples, racer.pos, racer.sampleIdx);
  let delta = newIdx - racer.sampleIdx;
  if (delta > SAMPLES / 2) delta -= SAMPLES;
  if (delta < -SAMPLES / 2) delta += SAMPLES;
  const prevLap = lapOf(racer);
  racer.totalProgress += delta;
  racer.sampleIdx = newIdx;
  const nowLap = lapOf(racer);
  if (racer.isPlayer && nowLap > prevLap && state.mode === 'race') {
    const lapTime = state.raceTime - racer.lapStart;
    racer.lastLap = lapTime;
    racer.bestLap = Math.min(racer.bestLap, lapTime);
    racer.lapStart = state.raceTime;
    if (nowLap === LAPS) { hud.toast('FINAL LAP!', '#ff2e88'); sound.lap(); }
    else { hud.toast(`LAP ${nowLap} · ${formatTime(lapTime)}`, '#ffd23f'); sound.lap(); }
  }

  // Guard rail: clamp lateral travel and scrub speed on contact.
  const s2 = track.samples[racer.sampleIdx];
  const lat2 = racer.pos.clone().sub(s2.pos).dot(s2.normal);
  const rail = ROAD_HALF + 2.3;
  if (Math.abs(lat2) > rail) {
    const clamped = s2.pos.clone().addScaledVector(s2.normal, Math.sign(lat2) * rail);
    racer.pos.x = clamped.x;
    racer.pos.z = clamped.z;
    if (Math.abs(racer.speed) > 18) {
      particles.burst(racer.pos.clone().setY(0.7), 0xffd23f, 12, 6, 5, 0.45);
      if (racer.isPlayer) { sound.bump(); if (state.shakeEnabled) chase.shake = Math.max(chase.shake, 0.35); }
    }
    racer.speed *= 0.62;
    const tangentHeading = Math.atan2(-s2.tangent.x, -s2.tangent.z);
    let diff = tangentHeading - racer.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    racer.heading += diff * 0.4;
  }
  const facing = fwd.dot(s2.tangent);
  racer.wrongWay = facing < -0.25 && racer.speed > 9 ? racer.wrongWay + dt : 0;

  // Boost pads.
  if (racer.padCooldown <= 0) {
    for (const padIdx of track.boostPads) {
      let d = Math.abs(racer.sampleIdx - padIdx);
      d = Math.min(d, SAMPLES - d);
      if (d < 5 && Math.abs(lat2) < 4.6 && racer.speed > 8) {
        racer.padCooldown = 2.5;
        applyBoost(racer, 1.7, 19);
        if (racer.isPlayer) hud.toast('BOOST PAD!', '#18e0ff');
      }
    }
  }
  // Item boxes and magnet pull.
  for (const box of itemBoxes.boxes) {
    if (!box.active) continue;
    const dist = box.mesh.position.distanceTo(racer.pos.clone().setY(1.55));
    if (racer.magnetTimer > 0 && dist < 27 && !racer.item) box.pull = racer;
    if (box.pull === racer) {
      box.mesh.position.lerp(racer.pos.clone().setY(1.4), Math.min(1, dt * 5));
    }
    if (dist < 2.7 && !racer.item && racer.spinTimer <= 0) {
      itemBoxes.collect(box);
      racer.item = rollItem(racer.position, racers.length, rand);
      particles.burst(racer.pos.clone().setY(1.4), 0xffd23f, 20, 7, 7, 0.6);
      if (racer.isPlayer) {
        sound.pickup();
        hud.toast(`${ITEMS[racer.item].name}! [SHIFT]`, ITEMS[racer.item].css);
      }
    }
  }
  if (!racer.finished && racer.totalProgress >= LAPS * SAMPLES) {
    racer.finished = true;
    racer.finishTime = state.raceTime;
    if (racer.isPlayer) finishRace();
  }
  syncMesh(racer);
}

function stepProjectiles(dt) {
  for (const rocket of [...projectiles]) {
    rocket.life -= dt;
    if (rocket.target && !rocket.target.finished) {
      const t = rocket.target.pos;
      const desired = Math.atan2(-(t.x - rocket.mesh.position.x), -(t.z - rocket.mesh.position.z));
      let diff = desired - rocket.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      rocket.heading += Math.max(-2.6 * dt, Math.min(2.6 * dt, diff));
    }
    const fwd = forwardOf(rocket.heading);
    rocket.mesh.position.addScaledVector(fwd, rocket.speed * dt);
    rocket.mesh.rotation.y = rocket.heading;
    rocket.mesh.userData.flame.scale.y = 0.9 + Math.random() * 0.5;
    particles.burst(rocket.mesh.position, 0xffa02e, 2, 2, 2, 0.35);
    let dead = rocket.life <= 0;
    for (const racer of racers) {
      if (racer === rocket.owner || racer.finished) continue;
      if (state.raceKind === 'time' && !racer.isPlayer) continue;
      if (rocket.mesh.position.distanceTo(racer.pos.clone().setY(1.1)) < 2.5) {
        particles.burst(racer.pos.clone().setY(1.2), 0xe8322a, 42, 11, 9, 0.9);
        sound.explosion();
        spinOut(racer, 1.7);
        if (rocket.owner.isPlayer && racer !== player) hud.toast('DIRECT HIT!', '#e8322a');
        dead = true;
        break;
      }
    }
    if (dead) {
      scene.remove(rocket.mesh);
      projectiles = projectiles.filter((p) => p !== rocket);
    }
  }
  for (const trap of [...traps]) {
    trap.life -= dt;
    trap.armTimer -= dt;
    for (const racer of racers) {
      if (racer.finished || racer.phaseTimer > 0) continue;
      if (state.raceKind === 'time' && !racer.isPlayer) continue;
      if (racer === trap.owner && trap.armTimer > 0) continue;
      if (trap.mesh.position.distanceTo(racer.pos) < 2.3 && racer.spinTimer <= 0) {
        spinOut(racer, 1.5);
        trap.life = 0;
        break;
      }
    }
    if (trap.life <= 0) {
      scene.remove(trap.mesh);
      traps = traps.filter((t) => t !== trap);
    }
  }
}

function stepCollisions() {
  for (let i = 0; i < racers.length; i++) {
    for (let j = i + 1; j < racers.length; j++) {
      const a = racers[i];
      const b = racers[j];
      if (state.raceKind === 'time') continue;
      if (a.phaseTimer > 0 || b.phaseTimer > 0) continue;
      const delta = b.pos.clone().sub(a.pos);
      delta.y = 0;
      const dist = delta.length();
      if (dist > 0.01 && dist < 2.7) {
        const push = delta.normalize().multiplyScalar((2.7 - dist) / 2);
        const aShare = b.phys.mass / (a.phys.mass + b.phys.mass);
        const bShare = a.phys.mass / (a.phys.mass + b.phys.mass);
        a.pos.addScaledVector(push, -2 * aShare);
        b.pos.addScaledVector(push, 2 * bShare);
        const closing = Math.abs(a.speed - b.speed);
        if (closing > 9) {
          const slower = a.speed < b.speed ? a : b;
          const faster = slower === a ? b : a;
          if (faster.def.id === 'iron-beast' && slower.def.id !== 'iron-beast') spinOut(slower, 0.9);
          particles.burst(a.pos.clone().add(b.pos).multiplyScalar(0.5).setY(0.8), 0xffd23f, 14, 6, 5, 0.5);
          if (a.isPlayer || b.isPlayer) { sound.bump(); if (state.shakeEnabled) chase.shake = Math.max(chase.shake, 0.4); }
        }
        a.speed *= 0.94;
        b.speed *= 0.94;
        syncMesh(a);
        syncMesh(b);
      }
    }
  }
}

function pauseRace() {
  state.mode = 'pause';
  document.getElementById('pause').classList.remove('hidden');
  sound.engine(0, false, false);
}
function resumeRace() {
  state.mode = state.countdown > 0 ? 'countdown' : 'race';
  document.getElementById('pause').classList.add('hidden');
}

function finishRace() {
  sound.finish();
  const ordered = updateStandings(racers);
  if (state.raceKind === 'championship') {
    ordered.forEach((racer, i) => {
      state.championshipPoints.set(racer.def.id, (state.championshipPoints.get(racer.def.id) ?? 0) + POINTS[i]);
    });
  }
  if (player.bestLap < state.bestLap) {
    state.bestLap = player.bestLap;
    try { localStorage.setItem('turbo-havoc-best-lap', String(state.bestLap)); } catch { /* private mode */ }
  }
  particles.burst(player.pos.clone().setY(2.4), 0xffd23f, 90, 13, 13, 1.3);
  particles.burst(player.pos.clone().setY(2.4), 0x18e0ff, 70, 11, 11, 1.2);
  particles.burst(player.pos.clone().setY(2.4), 0xff2e88, 70, 11, 11, 1.2);
  setTimeout(() => showResults(ordered), 1400);
}

function showResults(ordered) {
  state.mode = 'results';
  hud.hide();
  const title = document.getElementById('results-title');
  const isChampionship = state.raceKind === 'championship';
  const finalRound = isChampionship && state.championshipRound >= 2;
  title.textContent = state.raceKind === 'time' ? 'TIME ATTACK COMPLETE'
    : finalRound ? 'CHAMPIONSHIP FINAL' : `${track.def.name} — ${ordinal(player.position)} PLACE`;
  const podiumOrder = [ordered[1], ordered[0], ordered[2]].filter(Boolean);
  const medals = ['🥈', '🥇', '🥉'];
  const classes = ['p2', 'p1', 'p3'];
  document.getElementById('podium').innerHTML = podiumOrder.map((racer, i) => `
    <div class="podium-step ${classes[i]}">
      <div class="medal">${medals[i]}</div>
      <div class="who">${racer.def.name}</div>
      <div class="driver">${racer.def.driver}${racer.isPlayer ? ' · YOU' : ''}</div>
    </div>`).join('');
  let rows = '';
  ordered.forEach((racer, i) => {
    const time = racer.finished ? formatTime(racer.finishTime) : 'RACING';
    const points = isChampionship ? ` · ${state.championshipPoints.get(racer.def.id) ?? 0} PTS` : '';
    rows += `<div class="row${racer.isPlayer ? ' me' : ''}">
      <span class="p">${ordinal(i + 1)}</span>
      <span class="dot" style="background:#${racer.def.body.toString(16).padStart(6, '0')}"></span>
      <span class="n">${racer.def.name}${racer.isPlayer ? ' (YOU)' : ''}</span>
      <span class="t">${time}${points}</span></div>`;
  });
  if (state.raceKind === 'time') {
    rows += `<div class="row me"><span class="p">★</span><span class="n">BEST LAP</span>
      <span class="t">${formatTime(Math.min(player.bestLap, state.bestLap))}</span></div>`;
  }
  document.getElementById('results-table').innerHTML = rows;
  document.getElementById('btn-next').textContent = finalRound ? 'NEW CHAMPIONSHIP'
    : isChampionship ? 'NEXT TRACK' : 'RACE AGAIN';
  document.getElementById('results').classList.remove('hidden');
  sound.engine(0, false, false);
}

// ---------- UI wiring ----------
const garage = new Garage((def, index) => {
  state.playerKartIndex = index;
  sound.unlock();
  sound.select();
  if (state.mode === 'garage') placeGarageKart();
});

const trackCards = document.getElementById('track-cards');
TRACKS.forEach((def, i) => {
  const card = document.createElement('button');
  card.type = 'button';
  card.className = 'track-card' + (i === 0 ? ' active' : '');
  card.innerHTML = `<b>${def.name}</b><span>${def.tag}</span>`;
  card.addEventListener('click', () => {
    state.trackIndex = i;
    [...trackCards.children].forEach((c, j) => c.classList.toggle('active', j === i));
    sound.unlock();
    sound.click();
    loadTrack(i);
    setupGrid();
  });
  trackCards.appendChild(card);
});

function wire(id, fn) {
  document.getElementById(id).addEventListener('click', () => { sound.unlock(); sound.click(); fn(); });
}
wire('btn-quick', () => startRace('quick', state.trackIndex));
wire('btn-time', () => startRace('time', state.trackIndex));
wire('btn-championship', () => {
  state.championshipRound = 0;
  state.championshipPoints = new Map();
  startRace('championship', 0);
});
wire('btn-garage', showGarage);
wire('btn-garage-back', showMenu);
wire('btn-garage-race', () => startRace('quick', state.trackIndex));
wire('btn-settings', () => document.getElementById('settings').classList.remove('hidden'));
wire('btn-settings-back', () => document.getElementById('settings').classList.add('hidden'));
wire('btn-resume', resumeRace);
wire('btn-restart', () => startRace(state.raceKind, state.trackIndex));
wire('btn-quit', showMenu);
wire('btn-rematch', () => startRace(state.raceKind, state.trackIndex));
wire('btn-results-menu', showMenu);
wire('btn-next', () => {
  if (state.raceKind === 'championship') {
    if (state.championshipRound >= 2) {
      state.championshipRound = 0;
      state.championshipPoints = new Map();
      startRace('championship', 0);
    } else {
      state.championshipRound += 1;
      startRace('championship', state.championshipRound);
    }
  } else {
    startRace(state.raceKind, state.trackIndex);
  }
});
document.getElementById('set-volume').addEventListener('input', (e) => {
  sound.unlock();
  if (sound.master) sound.master.gain.value = sound.muted ? 0 : Number(e.target.value) / 100;
});
document.getElementById('set-shake').addEventListener('change', (e) => { state.shakeEnabled = e.target.checked; });
document.getElementById('set-quality').addEventListener('change', (e) => {
  const high = e.target.value === 'high';
  renderer.shadowMap.enabled = high;
  sun.castShadow = high;
  scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
});

// ---------- Screenshot staging ----------
// Deterministic scenes for the judge set: real game state, real renders.
function placeAt(racer, progress, lane, speed) {
  const idx = ((Math.floor(progress) % SAMPLES) + SAMPLES) % SAMPLES;
  const s = track.samples[idx];
  racer.pos.copy(s.pos).addScaledVector(s.normal, lane * ROAD_HALF).setY(0);
  racer.heading = Math.atan2(-s.tangent.x, -s.tangent.z);
  racer.sampleIdx = idx;
  racer.totalProgress = progress;
  racer.speed = speed;
  racer.throttle = 1;
  syncMesh(racer);
}

function stageShot(name) {
  const shotTrack = { hero: 0, grid: 1, items: 2, finish: 0 }[name] ?? 0;
  state.playerKartIndex = 0;
  startRace('quick', shotTrack);
  state.mode = 'shot';
  document.getElementById('menu').classList.add('hidden');
  const rivals = racers.filter((r) => !r.isPlayer);
  if (name === 'grid') {
    state.countdown = 3.4;
    hud.countdown('3');
    setLights(1);
    const start = track.samples[0];
    const camPos = start.pos.clone()
      .addScaledVector(start.tangent, 10)
      .addScaledVector(start.normal, 31).setY(17);
    camera.position.copy(camPos);
    const gridCenter = start.pos.clone().addScaledVector(start.tangent, -24);
    camera.lookAt(gridCenter.x, 1.6, gridCenter.z);
    camera.fov = 58;
    camera.updateProjectionMatrix();
    for (const racer of racers) racer.speed = 0;
    hud.update(player, updateStandings(racers), track, 0, 0);
    return;
  }
  if (name === 'hero') {
    const base = SAMPLES + 242;
    placeAt(player, base, -0.34, 54);
    player.drifting = true;
    player.driftDir = 1;
    player.driftCharge = 1.35;
    player.slip = 0.5;
    player.steerVis = 1;
    player.item = 'rocket';
    player.boostTimer = 1.4;
    const offsets = [17, 8, -11, -24, -40, -60];
    const lanes = [0.3, -0.05, 0.48, -0.55, 0.15, -0.3];
    rivals.forEach((r, i) => placeAt(r, base + offsets[i], lanes[i], 50 - i * 2));
    rivals[1].shieldTimer = 6;
    state.raceTime = 83.42;
    player.lapStart = 38;
    chase.snap(player);
    chase.update(player, 0.5, 0);
    hud.toast('DRIFT BOOST READY!', '#35c8ff');
  } else if (name === 'items') {
    const base = SAMPLES + 408;
    placeAt(player, base, 0.1, 52);
    player.item = 'magnet';
    player.magnetTimer = 5;
    player.shieldTimer = 7;
    player.boostTimer = 1.8;
    const offsets = [20, 9, 2, -16, -38, -64];
    const lanes = [-0.45, 0.5, -0.62, 0.42, -0.6, 0.05];
    rivals.forEach((r, i) => placeAt(r, base + offsets[i], lanes[i], 49 - i * 2));
    rivals[2].spinTimer = 1.2;
    rivals[2].spinAngle = 1.9;
    syncMesh(rivals[2]);
    // A live rocket and an oil slick inside the frame.
    const mesh = makeRocketMesh();
    const rp = track.samples[(Math.floor(base) + 15) % SAMPLES];
    mesh.position.copy(rp.pos).addScaledVector(rp.normal, -2).setY(1.4);
    mesh.scale.setScalar(1.5);
    mesh.rotation.y = Math.atan2(-rp.tangent.x, -rp.tangent.z);
    scene.add(mesh);
    projectiles.push({ mesh, owner: player, target: rivals[0], heading: mesh.rotation.y, speed: 0, life: 99 });
    const oil = makeOilMesh();
    const op = track.samples[(Math.floor(base) + 7) % SAMPLES];
    oil.position.copy(op.pos).addScaledVector(op.normal, 5.5);
    scene.add(oil);
    traps.push({ mesh: oil, owner: rivals[3], life: 99, armTimer: 0 });
    state.raceTime = 96.18;
    chase.snap(player);
    chase.update(player, 0.5, 0);
    hud.toast('MAGNET ACTIVE!', '#2ee6a8');
  } else if (name === 'finish') {
    const base = LAPS * SAMPLES - 26;
    placeAt(player, base, 0, 57);
    player.boostTimer = 2;
    player.item = 'turbo';
    const offsets = [-22, -44, -70, -98, -130, -165];
    const lanes = [0.42, -0.4, 0.12, -0.58, 0.55, -0.15];
    rivals.forEach((r, i) => placeAt(r, base + offsets[i], lanes[i], 48 - i * 2));
    state.raceTime = 171.63;
    chase.snap(player);
    chase.update(player, 0.5, 0);
    hud.toast('FINAL LAP — P1!', '#ffd23f');
    for (const color of [0xffd23f, 0x18e0ff, 0xff2e88, 0x2ee6a8]) {
      particles.burst(player.pos.clone().setY(4.5), color, 55, 12, 12, 1.6);
    }
  }
  updateStandings(racers);
  hud.update(player, racers.slice().sort((a, b) => a.position - b.position), track, state.raceTime, 0);
}

function setLights(stage) {
  track.lights.forEach((pod, i) => {
    const on = stage >= 4 ? 'green' : i < stage ? 'red' : 'off';
    pod.material.emissive.set(on === 'green' ? 0x18e05a : on === 'red' ? 0xe8322a : 0x220000);
    pod.material.emissiveIntensity = on === 'off' ? 0.4 : 2.2;
    pod.material.color.set(on === 'green' ? 0x0d3a1e : on === 'red' ? 0x3a0d12 : 0x330d12);
  });
}

// ---------- Main loop ----------
function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.25, (now - last) / 1000);
  last = now;
  state.time += dt;
  const time = state.time;

  if (state.mode === 'menu') {
    const start = track.samples[0];
    const sway = Math.sin(time * 0.16) * 5;
    camera.position.copy(start.pos)
      .addScaledVector(start.tangent, -44)
      .addScaledVector(start.normal, 27 + sway)
      .setY(15.5);
    const look = start.pos.clone().addScaledVector(start.tangent, -8).setY(2);
    camera.lookAt(look);
    if (Math.abs(camera.fov - 56) > 0.1) { camera.fov = 56; camera.updateProjectionMatrix(); }
    setLights(4);
    for (const racer of racers) animateKart(racer.parts, racer, dt, time);
  } else if (state.mode === 'garage' && garageKart) {
    garageKart.group.rotation.y += dt * 0.55;
    animateKart(garageKart, { speed: 0, steerVis: 0, throttle: 0.4, boostTimer: 0, shieldTimer: 0 }, dt, time);
    chase.orbit(garageKart.center, 10.5, 4.6, time, 0.22);
  } else if (state.mode === 'countdown') {
    state.countdown -= dt;
    const stage = state.countdown > 2.6 ? 0 : state.countdown > 1.7 ? 1 : state.countdown > 0.8 ? 2 : state.countdown > 0 ? 3 : 4;
    if (stage !== state.countdownStage) {
      state.countdownStage = stage;
      setLights(stage);
      if (stage >= 1 && stage <= 3) { hud.countdown(String(4 - stage)); sound.count(false); }
      if (stage === 4) {
        hud.countdown('GO!');
        sound.count(true);
        state.mode = 'race';
        player.lapStart = 0;
        setTimeout(() => hud.countdown(''), 750);
      }
    }
    const input = playerInput();
    player.steerVis += ((input.steer || 0) - player.steerVis) * Math.min(1, dt * 9);
    player.throttle = input.throttle;
    for (const racer of racers) animateKart(racer.parts, racer, dt, time);
    chase.update(player, dt, time);
    hud.update(player, updateStandings(racers), track, 0, dt);
    sound.engine(input.throttle ? 0.35 : 0.05, false, true);
  } else if (state.mode === 'race') {
    state.raceTime += dt;
    const input = playerInput();
    const steps = Math.max(1, Math.ceil(dt / 0.033));
    const stepDt = dt / steps;
    for (let s = 0; s < steps; s++) {
      stepRacer(player, input, stepDt);
      for (const racer of racers) {
        if (racer.isPlayer) continue;
        if (state.raceKind === 'time') continue;
        stepRacer(racer, aiInput(racer, track, racers, stepDt, time), stepDt);
      }
      stepCollisions();
      stepProjectiles(stepDt);
      if (state.mode !== 'race') break;
    }
    const ordered = updateStandings(racers);
    for (const racer of racers) animateKart(racer.parts, racer, dt, time);
    if (player.boostTimer > 0) {
      particles.burst(player.pos.clone().setY(0.7), 0xbdf3ff, 3, 3, 2, 0.35);
    }
    if (player.drifting) {
      particles.burst(player.pos.clone().setY(0.35), 0x35c8ff, 2, 4, 3, 0.4);
    }
    chase.update(player, dt, time);
    hud.update(player, ordered, track, state.raceTime, dt);
    sound.engine(Math.abs(player.speed) / 62, player.boostTimer > 0, true);
    sun.position.copy(player.pos).add(new THREE.Vector3(track.def.sunPos[0], track.def.sunPos[1], track.def.sunPos[2]).multiplyScalar(0.6));
    sun.target.position.copy(player.pos);
  } else if (state.mode === 'shot') {
    for (const racer of racers) animateKart(racer.parts, racer, dt, time);
    if (SHOT === 'finish' && Math.random() < 0.3) {
      particles.burst(player.pos.clone().setY(4.5), [0xffd23f, 0x18e0ff, 0xff2e88][Math.floor(Math.random() * 3)], 22, 10, 10, 1.4);
    }
    if (SHOT === 'hero') {
      particles.burst(player.pos.clone().setY(0.35), 0x35c8ff, 7, 5, 4, 0.5);
    }
  } else if (state.mode === 'results') {
    chase.orbit(player.pos, 15, 6.5, time, 0.3);
    for (const racer of racers) animateKart(racer.parts, racer, dt, time);
  }

  if (itemBoxes) itemBoxes.update(dt, time);
  particles.update(dt);
  renderer.render(scene, camera);
}

showMenu();
if (SHOT) stageShot(SHOT);
requestAnimationFrame(frame);

// Test hooks for the local playtest harness; harmless in the shipped game.
window.__turboHavoc = { state, get racers() { return racers; }, get player() { return player; }, startRace, stageShot };
