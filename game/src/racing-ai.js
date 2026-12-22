// Rival drivers. Each AI aims at a point ahead on the centerline with its
// own lane habit, brakes for curvature, drifts the sharp stuff, grabs items
// and spends them. Rubber-banding is gentle and capped so skill still wins.
import { SAMPLES, ROAD_HALF } from './track.js';

export function makeBrain(seed) {
  return {
    lane: (seed % 5 - 2) * 0.24,
    lanePhase: seed * 1.37,
    aggression: 0.82 + ((seed * 29) % 10) / 55,
    itemTimer: 2 + (seed % 4),
    abilityTimer: 5 + (seed % 6),
    mistakeTimer: 0,
  };
}

function angleWrap(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function aiInput(racer, track, racers, dt, time) {
  const brain = racer.brain;
  const samples = track.samples;
  const lookahead = Math.floor(16 + Math.abs(racer.speed) * 0.55);
  const targetIdx = ((racer.sampleIdx + lookahead) % SAMPLES + SAMPLES) % SAMPLES;
  const target = samples[targetIdx];
  const laneWave = Math.sin(time * 0.22 + brain.lanePhase) * 0.3;
  const lane = Math.max(-0.78, Math.min(0.78, brain.lane + laneWave));
  const tx = target.pos.x + target.normal.x * lane * ROAD_HALF;
  const tz = target.pos.z + target.normal.z * lane * ROAD_HALF;
  const desired = Math.atan2(-(tx - racer.pos.x), -(tz - racer.pos.z));
  const diff = angleWrap(desired - racer.heading);
  const steer = Math.max(-1, Math.min(1, diff * 2.1));

  // Brake by the sharpest curvature in the next stretch of road.
  let sharpest = 0;
  for (let d = 8; d < 52; d += 6) {
    sharpest = Math.max(sharpest, samples[(racer.sampleIdx + d) % SAMPLES].curve);
  }
  const cornerSpeed = racer.phys.topSpeed * Math.max(0.42, 1.12 - sharpest * 1.55);
  // Gentle catch-up: trailers press, leaders ease a fraction.
  const leader = Math.max(...racers.map((r) => r.totalProgress));
  const gap = leader - racer.totalProgress;
  const rubber = Math.max(-0.035, Math.min(0.075, gap / 2600));
  const targetSpeed = Math.min(racer.phys.topSpeed * (brain.aggression + rubber), cornerSpeed * (0.94 + brain.aggression * 0.1));
  const throttle = racer.speed < targetSpeed ? 1 : 0;
  const brake = racer.speed > targetSpeed + 7 ? 1 : 0;
  const drift = sharpest > 0.34 && Math.abs(steer) > 0.45 && racer.speed > 26;

  brain.itemTimer -= dt;
  let useItem = false;
  if (racer.item && brain.itemTimer <= 0) {
    useItem = true;
    brain.itemTimer = 3.5 + Math.random() * 4;
  }
  brain.abilityTimer -= dt;
  let useAbility = false;
  if (brain.abilityTimer <= 0 && racer.abilityCd <= 0 && racer.speed > 24) {
    useAbility = true;
    brain.abilityTimer = 7 + Math.random() * 6;
  }
  return { steer, throttle, brake, drift, useItem, useAbility };
}
