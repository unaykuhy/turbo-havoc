// Race bookkeeping: grid placement, live positions, laps, finish order and
// championship points. Progress is measured in centerline samples so the
// standings never depend on who the camera happens to see.
import { SAMPLES, ROAD_HALF } from './track.js';

export const LAPS = 3;
export const POINTS = [15, 11, 8, 6, 4, 2, 1];

export function gridPose(samples, slot) {
  // Two columns behind the line, pole position on the inside.
  const row = Math.floor(slot / 2);
  const col = slot % 2 === 0 ? -0.42 : 0.42;
  const idx = ((SAMPLES - 14 - row * 13) % SAMPLES + SAMPLES) % SAMPLES;
  const s = samples[idx];
  const pos = s.pos.clone().addScaledVector(s.normal, col * ROAD_HALF);
  pos.y = 0;
  const heading = Math.atan2(-s.tangent.x, -s.tangent.z);
  return { pos, heading, sampleIdx: idx, progress: idx - SAMPLES };
}

export function updateStandings(racers) {
  const ordered = [...racers].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });
  ordered.forEach((racer, i) => { racer.position = i + 1; });
  return ordered;
}

export function lapOf(racer) {
  return Math.max(1, Math.min(LAPS, Math.floor(racer.totalProgress / SAMPLES) + 1));
}

export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  const ms = Math.floor((seconds % 1) * 1000);
  return `${m}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

export function ordinal(n) {
  return ['1ST', '2ND', '3RD', '4TH', '5TH', '6TH', '7TH'][n - 1] ?? `${n}TH`;
}
