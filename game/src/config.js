// Core pitch geometry, original club rosters, formations, ball physics, stamina rules, and shared helpers.

export function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export const VIEWPORT = { width: 1280, height: 720 };

export const PITCH_DIMENSIONS = {
  halfLength: 52.5, halfWidth: 34.0, penaltyLength: 16.5, penaltyHalfWidth: 19.2,
  sixYardLength: 5.5, sixYardHalfWidth: 9.0, penaltySpotDist: 11.0, centerCircleRadius: 9.15,
  penaltyArcRadius: 9.15, goalHalfWidth: 4.95, goalHeight: 2.95, goalDepth: 2.9, cornerArcRadius: 1.5,
};

export const MATCH_CLOCK = {
  fixedStep: 1 / 60, halfMatchMinutes: 45, fullMatchMinutes: 90, matchMinutesPerRealSecond: 0.72,
  goalCelebrationSeconds: 2.85, halftimeBannerSeconds: 1.8, setPieceDelaySeconds: 0.65,
};

export const BALL_PHYSICS = {
  radius: 0.44, gravity: 18.6, groundFriction: 0.986, airDrag: 0.9965, bounceRestitution: 0.56,
  magnusStrength: 0.44, maxSpeed: 39.0, passMinSpeed: 16.5, passMaxSpeed: 28.0, throughBallSpeed: 24.5,
  shotMinSpeed: 22.0, shotMaxSpeed: 37.0, shotMinVz: 2.8, shotMaxVz: 8.85, trailLength: 30,
};

export const STAMINA_RULES = {
  max: 100, sprintDrainPerSec: 19.0, pressDrainPerSec: 8.5, jogRegenPerSec: 6.4, walkRegenPerSec: 12.8,
  idleRegenPerSec: 17.5, lowThreshold: 28, exhaustedThreshold: 12, minSpeedFactor: 0.67, maxSprintMultiplier: 1.38, tackleCost: 7.5,
};

export const PLAYER_PHYSICS = {
  radius: 0.92, baseSpeed: 8.85, gkSpeed: 7.6, acceleration: 34.0, friction: 8.5,
  dribbleSpeedFactor: 0.93, controlRadius: 1.68, tackleRadius: 2.25, tackleCooldown: 0.62,
};

export const CLUBS = {
  home: {
    id: 'home', name: 'SOLARIS FC', shortName: 'SOL', stadium: 'ESTADIO SOLARIA',
    primary: '#F6B71D', secondary: '#C81D25', shorts: '#8E1118', socks: '#F6B71D',
    numberColor: '#1B1114', numberStroke: '#FFF7E2', gkPrimary: '#06D6A0', gkSecondary: '#073B4C', accent: '#FFD166',
    roster: [
      { number: 1, name: 'Sora', role: 'GK', pace: 0.95, pass: 0.88, shot: 0.65, hair: '#1E2430', skin: '#E9B990' },
      { number: 4, name: 'Marek', role: 'LCB', pace: 0.96, pass: 0.92, shot: 0.78, hair: '#4A3122', skin: '#F0C4A0' },
      { number: 5, name: 'Dante', role: 'RCB', pace: 0.95, pass: 0.90, shot: 0.80, hair: '#1A1A1D', skin: '#C98A5B' },
      { number: 6, name: 'Kaito', role: 'CDM', pace: 0.99, pass: 1.05, shot: 0.90, hair: '#161B26', skin: '#ECC09B' },
      { number: 7, name: 'Lina', role: 'LW', pace: 1.07, pass: 0.98, shot: 0.95, hair: '#5C2C1D', skin: '#DFAA84' },
      { number: 11, name: 'Taro', role: 'RW', pace: 1.06, pass: 0.99, shot: 0.93, hair: '#212529', skin: '#E7B992' },
      { number: 9, name: 'Vega', role: 'ST', pace: 1.04, pass: 0.95, shot: 1.08, hair: '#2C1E18', skin: '#D49A6E' },
    ],
  },
  away: {
    id: 'away', name: 'BOREALIS SC', shortName: 'BOR', stadium: 'ESTADIO SOLARIA',
    primary: '#F4F7FA', secondary: '#1D4ED8', shorts: '#1E3A8A', socks: '#E2E8F0',
    numberColor: '#0F2752', numberStroke: '#FFFFFF', gkPrimary: '#E11D74', gkSecondary: '#3B0724', accent: '#60A5FA',
    roster: [
      { number: 1, name: 'Oskar', role: 'GK', pace: 0.94, pass: 0.86, shot: 0.65, hair: '#C89E56', skin: '#F3CCB0' },
      { number: 2, name: 'Nils', role: 'LCB', pace: 0.95, pass: 0.90, shot: 0.76, hair: '#6A4F38', skin: '#F1C7A5' },
      { number: 3, name: 'Bram', role: 'RCB', pace: 0.94, pass: 0.89, shot: 0.78, hair: '#252B36', skin: '#B57B52' },
      { number: 8, name: 'Soren', role: 'CDM', pace: 0.98, pass: 1.02, shot: 0.88, hair: '#8D6E49', skin: '#EFC39E' },
      { number: 10, name: 'Freya', role: 'LW', pace: 1.04, pass: 0.97, shot: 0.94, hair: '#D2A65B', skin: '#F4CEB2' },
      { number: 14, name: 'Ivo', role: 'RW', pace: 1.03, pass: 0.96, shot: 0.92, hair: '#20242B', skin: '#D8A27A' },
      { number: 19, name: 'Cyrus', role: 'ST', pace: 1.02, pass: 0.93, shot: 1.03, hair: '#1B1D22', skin: '#A86E48' },
    ],
  },
};

export const FORMATIONS = {
  '2-3-1': { label: '2-3-1 WING PLAY', slots: [{ role: 'GK', ax: -0.92, ay: 0 }, { role: 'LCB', ax: -0.56, ay: -0.34 }, { role: 'RCB', ax: -0.56, ay: 0.34 }, { role: 'CDM', ax: -0.18, ay: 0 }, { role: 'LW', ax: 0.14, ay: -0.62 }, { role: 'RW', ax: 0.14, ay: 0.62 }, { role: 'ST', ax: 0.44, ay: 0 }] },
  '3-2-1': { label: '3-2-1 COUNTER', slots: [{ role: 'GK', ax: -0.92, ay: 0 }, { role: 'LCB', ax: -0.60, ay: -0.52 }, { role: 'RCB', ax: -0.62, ay: 0 }, { role: 'CDM', ax: -0.60, ay: 0.52 }, { role: 'LW', ax: -0.05, ay: -0.38 }, { role: 'RW', ax: -0.05, ay: 0.38 }, { role: 'ST', ax: 0.48, ay: 0 }] },
  '2-2-2': { label: '2-2-2 HIGH PRESS', slots: [{ role: 'GK', ax: -0.92, ay: 0 }, { role: 'LCB', ax: -0.48, ay: -0.36 }, { role: 'RCB', ax: -0.48, ay: 0.36 }, { role: 'CDM', ax: -0.06, ay: -0.42 }, { role: 'LW', ax: -0.06, ay: 0.42 }, { role: 'RW', ax: 0.42, ay: -0.32 }, { role: 'ST', ax: 0.42, ay: 0.32 }] },
};

export const TACTIC_MODES = {
  'low-block': { key: 'low-block', label: 'LOW BLOCK', shortLabel: 'LOW BLOCK', pressLineShift: -10.5, attackPush: 6.0, pressRadius: 15.0, staminaFactor: 0.72, color: '#38BDF8' },
  balanced: { key: 'balanced', label: 'BALANCED', shortLabel: 'BALANCED', pressLineShift: 0.0, attackPush: 13.5, pressRadius: 21.0, staminaFactor: 1.0, color: '#34D399' },
  'high-press': { key: 'high-press', label: 'HIGH PRESS', shortLabel: 'HIGH TRAP', pressLineShift: 11.5, attackPush: 19.0, pressRadius: 29.0, staminaFactor: 1.28, color: '#F59E0B' },
};

export const PALETTE = {
  skyTop: '#071121', skyMid: '#13243E', skyHorizon: '#42353E', skyGlow: '#E8924F',
  turfDark: '#1E6E3B', turfLight: '#257F45', turfApron: '#144928',
  chalk: 'rgba(246, 251, 248, 0.92)', chalkSoft: 'rgba(246, 251, 248, 0.45)',
  hudBg: 'rgba(8, 16, 29, 0.86)', hudBorder: 'rgba(255, 255, 255, 0.16)',
  gold: '#F6B71D', crimson: '#E63946', cobalt: '#3B82F6', emerald: '#22C55E', amber: '#F59E0B', danger: '#EF4444',
  textPrimary: '#F8FAFC', textMuted: '#94A3B8',
};
