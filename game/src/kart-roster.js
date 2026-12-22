// The seven machines of TURBO HAVOC. Every kart owns a distinct silhouette,
// paint scheme, handling character and signature ability. Stats are 1..10 and
// feed the arcade physics directly: speed caps the top end, acceleration
// shapes the launch, handling turns the nose, drift charges the boost.
export const KARTS = [
  {
    id: 'falcon-x', name: 'FALCON X', role: 'Balanced All-Rounder', driver: 'KAIRO',
    stats: { speed: 8, accel: 8, handling: 8, drift: 7 },
    ability: 'Turbo Boost', abilityText: 'A clean surge of speed on demand.',
    body: 0xe8322a, accent: 0xffd23f, trim: 0x1b1e2e, suit: 0xf4f6ff, helmet: 0xe8322a,
    shape: { length: 3.4, width: 1.9, nose: 1.15, wing: 1.0, fin: 0.35, wheels: 0.52, stance: 0.42 },
  },
  {
    id: 'volt-rush', name: 'VOLT RUSH', role: 'Acceleration Specialist', driver: 'NIXIE',
    stats: { speed: 7, accel: 10, handling: 8, drift: 7 },
    ability: 'Electric Surge', abilityText: 'Explosive launch out of every corner.',
    body: 0x12b5e5, accent: 0xf7e731, trim: 0x10233d, suit: 0x0e2a4a, helmet: 0xf7e731,
    shape: { length: 3.1, width: 1.8, nose: 0.8, wing: 0.7, fin: 0.8, wheels: 0.48, stance: 0.38 },
  },
  {
    id: 'iron-beast', name: 'IRON BEAST', role: 'Heavyweight', driver: 'BRAM',
    stats: { speed: 7, accel: 6, handling: 6, drift: 5 },
    ability: 'Heavy Impact', abilityText: 'Shrugs off hits and bullies through traffic.',
    body: 0x3d4454, accent: 0xff7a1a, trim: 0x14161c, suit: 0x2a2e38, helmet: 0xff7a1a,
    shape: { length: 3.7, width: 2.25, nose: 0.65, wing: 0.45, fin: 0.15, wheels: 0.66, stance: 0.55 },
  },
  {
    id: 'shadow-drift', name: 'SHADOW DRIFT', role: 'Drift Specialist', driver: 'YUNA',
    stats: { speed: 8, accel: 7, handling: 10, drift: 10 },
    ability: 'Drift Charge', abilityText: 'Long slides bank a bigger turbo.',
    body: 0x5b2ee5, accent: 0x2ee6a8, trim: 0x120e2a, suit: 0x1a1440, helmet: 0x2ee6a8,
    shape: { length: 3.35, width: 2.0, nose: 1.0, wing: 1.25, fin: 0.55, wheels: 0.5, stance: 0.36 },
  },
  {
    id: 'wild-tracker', name: 'WILD TRACKER', role: 'Off-Road Specialist', driver: 'DUMA',
    stats: { speed: 7, accel: 8, handling: 7, drift: 8 },
    ability: 'Terrain Grip', abilityText: 'Barely slows on rough ground and shortcuts.',
    body: 0x2e9e4f, accent: 0xf2c14e, trim: 0x1d2b1a, suit: 0x3a2c18, helmet: 0xf2c14e,
    shape: { length: 3.45, width: 2.1, nose: 0.75, wing: 0.55, fin: 0.25, wheels: 0.72, stance: 0.66 },
  },
  {
    id: 'nitro-phantom', name: 'NITRO PHANTOM', role: 'Speed Specialist', driver: 'VESK',
    stats: { speed: 10, accel: 9, handling: 5, drift: 6 },
    ability: 'Nitro Overdrive', abilityText: 'A short, violent top-speed burst.',
    body: 0xf2f4f8, accent: 0x18e0ff, trim: 0x232838, suit: 0xe8ecf4, helmet: 0x18e0ff,
    shape: { length: 3.8, width: 1.75, nose: 1.5, wing: 0.85, fin: 0.95, wheels: 0.5, stance: 0.34 },
  },
  {
    id: 'apex-zero', name: 'APEX ZERO', role: 'Technical Specialist', driver: 'SOLENNE',
    stats: { speed: 9, accel: 8, handling: 9, drift: 8 },
    ability: 'Phase Shift', abilityText: 'Briefly slips through traps and rivals.',
    body: 0x10131f, accent: 0xff2e88, trim: 0xff2e88, suit: 0x141824, helmet: 0xff2e88,
    shape: { length: 3.5, width: 1.9, nose: 1.25, wing: 1.1, fin: 0.65, wheels: 0.52, stance: 0.4 },
  },
];

export function kartById(id) {
  return KARTS.find((k) => k.id === id) ?? KARTS[0];
}

// Physics numbers derived from the 1..10 stat sheet, one place only.
export function physicsFor(def) {
  const s = def.stats;
  return {
    topSpeed: 34 + s.speed * 2.6,          // 52..60 units/s before boost
    accel: 13 + s.accel * 1.9,
    brake: 34,
    reverseTop: 11,
    turnRate: 1.35 + s.handling * 0.11,    // radians per second at speed
    driftTurn: 1.9 + s.drift * 0.12,
    driftChargeRate: 0.55 + s.drift * 0.09,
    grip: 0.82 + s.handling * 0.016,
    mass: def.id === 'iron-beast' ? 1.7 : def.id === 'wild-tracker' ? 1.25 : 1.0,
    offroadFactor: def.id === 'wild-tracker' ? 0.88 : 0.55,
  };
}
