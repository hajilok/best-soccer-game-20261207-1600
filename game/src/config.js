// Core match constants, pitch geometry, 4 original clubs, formations, tactics, and stadium lighting themes.
export const VIEWPORT = { width: 1280, height: 720 };

export const PITCH_DIMENSIONS = {
  halfLength: 52.5, halfWidth: 34.0, penaltyLength: 16.5, penaltyHalfWidth: 16.8,
  goalAreaLength: 5.5, goalAreaHalfWidth: 8.8, goalHalfWidth: 5.4, goalHeight: 2.95,
  goalDepth: 3.1, centerCircleRadius: 9.15, penaltySpotOffset: 11.0,
};

export const BALL_PHYSICS = {
  radius: 0.44, gravity: 18.6, turfDrag: 1.52, airDrag: 0.24, bounceRestitution: 0.62,
  magnusFactor: 0.34, passMinSpeed: 15.5, passMaxSpeed: 29.0, throughMaxSpeed: 31.0,
  crossMinSpeed: 17.5, crossMaxSpeed: 26.5, crossMinVz: 8.4, crossMaxVz: 12.6,
  shotMinSpeed: 22.5, shotMaxSpeed: 40.5, shotMinVz: 3.6, shotMaxVz: 9.2, trailMaxPoints: 24,
};

export const PLAYER_PHYSICS = {
  radius: 1.08, baseSpeed: 10.6, sprintMultiplier: 1.44, dribbleSpeedFactor: 0.90,
  acceleration: 31.0, friction: 9.2, controlRadius: 2.15, tackleRadius: 3.35,
  slideSpeed: 17.8, slideDuration: 0.44, slideRecovery: 0.52, slideRadius: 3.9,
  tackleCooldown: 0.72, gkSpeed: 8.9,
};

export const STAMINA_RULES = {
  max: 100, sprintDrainPerSec: 17.5, pressDrainPerSec: 8.2, tackleCost: 9.5, slideCost: 15.5,
  jogRegenPerSec: 5.4, idleRegenPerSec: 12.8, exhaustedThreshold: 12,
  lowStaminaSpeedFloor: 0.66, lowStaminaAccuracyFloor: 0.70,
};

export const MATCH_CLOCK = {
  fixedStep: 1 / 60, matchMinutesPerRealSecond: 0.75, halfMatchMinutes: 45,
  fullMatchMinutes: 90, goalCelebrationSeconds: 2.2, replayDurationSeconds: 2.4,
  halftimeBannerSeconds: 2.1, setPieceDelaySeconds: 0.9, setPieceMaxWait: 4.8,
};

export const STADIUM_THEMES = {
  twilight: { id: 'twilight', label: 'TWILIGHT FLOODLIGHTS', skyZenith: 0x061026, skyMid: 0x132a54, skyHorizon: 0x5c384b, fogColor: 0x0b162a, fogDensity: 0.0021, sunColor: 0xfff5e4, sunIntensity: 2.35, sunPos: [26, 62, 28], rimColor: 0xb7d8ff, rimIntensity: 0.85, rimPos: [-38, 40, -34], hemiSky: 0x9fc6ff, hemiGround: 0x163820, hemiIntensity: 0.9, beamOpacity: 0.14, exposure: 1.18 },
  dusk: { id: 'dusk', label: 'GOLDEN DUSK', skyZenith: 0x1b2b5c, skyMid: 0x6e4466, skyHorizon: 0xe88b4f, fogColor: 0x261d34, fogDensity: 0.0018, sunColor: 0xffd296, sunIntensity: 2.65, sunPos: [48, 36, -24], rimColor: 0x9ec5ff, rimIntensity: 0.78, rimPos: [-42, 46, 36], hemiSky: 0xffd7b0, hemiGround: 0x1d3b1e, hemiIntensity: 0.96, beamOpacity: 0.10, exposure: 1.22 },
};

const mkRoster = (rows) => rows.map(([number, name, role, pace, skin, hair, hairStyle]) => ({ number, name, role, pace, skin, hair, hairStyle }));
export const CLUB_ORDER = ['solaris', 'borealis', 'verdant', 'aurelia'];

export const CLUB_CATALOG = {
  solaris: {
    key: 'solaris', name: 'SOLARIS FC', short: 'SOL', primary: '#F6B71D', secondary: '#C81D25', shorts: '#B91C1C', socks: '#F6B71D', pattern: 'sash', gkPrimary: '#0FA388', gkSecondary: '#083344', accent: '#FDE047', crowdBias: ['#F6B71D', '#C81D25', '#FEF08A', '#F97316'],
    roster: mkRoster([[1, 'Orlov', 'GK', 0.92, '#F1C29B', '#2B1F19', 0], [4, 'Mendes', 'CB', 0.97, '#C68652', '#1A1412', 1], [5, 'Kowalski', 'CB', 0.95, '#F4CEAE', '#6A4A2E', 0], [6, 'Kaito', 'CDM', 1.02, '#EAC098', '#121216', 2], [7, 'Sora', 'LW', 1.09, '#A66A43', '#181412', 3], [11, 'Taro', 'RW', 1.08, '#E9BD92', '#1C1714', 1], [9, 'Vega', 'ST', 1.06, '#D49A6A', '#231914', 2]]),
  },
  borealis: {
    key: 'borealis', name: 'BOREALIS SC', short: 'BOR', primary: '#F8FAFC', secondary: '#1D4ED8', shorts: '#1E3A8A', socks: '#F8FAFC', pattern: 'chevron', gkPrimary: '#D92672', gkSecondary: '#3B0764', accent: '#38BDF8', crowdBias: ['#2563EB', '#38BDF8', '#E2E8F0', '#1E40AF'],
    roster: mkRoster([[1, 'Lind', 'GK', 0.92, '#F5D2B8', '#C8A565', 0], [2, 'Nyman', 'CB', 0.96, '#E5B890', '#3B281E', 1], [3, 'Bauer', 'CB', 0.95, '#8D5534', '#161210', 0], [8, 'Ren', 'CDM', 1.01, '#F0C7A2', '#221C18', 2], [10, 'Freya', 'LW', 1.06, '#F5D3BA', '#D9B15F', 3], [14, 'Sami', 'RW', 1.05, '#B5774B', '#171310', 1], [19, 'Cyrus', 'ST', 1.04, '#7D4A2B', '#141110', 2]]),
  },
  verdant: {
    key: 'verdant', name: 'VERDANT ATH', short: 'VER', primary: '#10B981', secondary: '#F8FAFC', shorts: '#064E3B', socks: '#10B981', pattern: 'stripes', gkPrimary: '#F59E0B', gkSecondary: '#78350F', accent: '#34D399', crowdBias: ['#10B981', '#F8FAFC', '#059669', '#A7F3D0'],
    roster: mkRoster([[1, 'Cael', 'GK', 0.92, '#E8BC96', '#30231A', 0], [4, 'Diaz', 'CB', 0.97, '#C98A56', '#191412', 1], [5, 'Osei', 'CB', 0.96, '#7B482A', '#151210', 0], [6, 'Milan', 'CDM', 1.02, '#F2C9A4', '#4A3424', 2], [7, 'Nadia', 'LW', 1.08, '#D1976A', '#1C1613', 3], [11, 'Luka', 'RW', 1.07, '#F4CEAE', '#9A7548', 1], [9, 'Rico', 'ST', 1.06, '#A86E44', '#171311', 2]]),
  },
  aurelia: {
    key: 'aurelia', name: 'AURELIA CITY', short: 'AUR', primary: '#1E293B', secondary: '#FACC15', shorts: '#0F172A', socks: '#FACC15', pattern: 'band', gkPrimary: '#06B6D4', gkSecondary: '#164E63', accent: '#FDE047', crowdBias: ['#FACC15', '#1E293B', '#E2E8F0', '#F59E0B'],
    roster: mkRoster([[1, 'Sato', 'GK', 0.92, '#EBC29A', '#141418', 0], [2, 'Costa', 'CB', 0.97, '#C78854', '#221A14', 1], [3, 'Jovic', 'CB', 0.95, '#F3CCA8', '#523A28', 0], [8, 'Amara', 'CDM', 1.03, '#7E4B2B', '#151210', 3], [10, 'Theo', 'LW', 1.08, '#E4B58D', '#3A281E', 2], [14, 'Hana', 'RW', 1.07, '#F0C8A2', '#181414', 3], [9, 'Dante', 'ST', 1.06, '#B87A4E', '#1A1412', 1]]),
  },
};

export function getClubSpec(clubKey) { return CLUB_CATALOG[clubKey] ?? CLUB_CATALOG.solaris; }
const mkSlots = (rows) => rows.map(([role, ax, ay]) => ({ role, ax, ay }));

export const FORMATIONS = {
  '2-3-1': { label: '2-3-1', slots: mkSlots([['GK', -0.93, 0], ['CB', -0.58, -0.34], ['CB', -0.58, 0.34], ['CDM', -0.14, 0], ['LW', 0.24, -0.66], ['RW', 0.24, 0.66], ['ST', 0.56, 0]]) },
  '3-2-1': { label: '3-2-1', slots: mkSlots([['GK', -0.93, 0], ['CB', -0.62, -0.50], ['CB', -0.66, 0], ['CDM', -0.62, 0.50], ['LW', 0.14, -0.44], ['RW', 0.14, 0.44], ['ST', 0.54, 0]]) },
  '2-2-2': { label: '2-2-2', slots: mkSlots([['GK', -0.93, 0], ['CB', -0.56, -0.36], ['CB', -0.56, 0.36], ['CDM', -0.06, -0.34], ['LW', -0.06, 0.34], ['RW', 0.48, -0.32], ['ST', 0.48, 0.32]]) },
};

export const TACTIC_MODES = {
  'low-block': { id: 'low-block', label: 'LOW BLOCK', pressLineShift: -12, pressRadius: 15, staminaFactor: 0.80, attackPush: 6, color: '#38BDF8' },
  balanced: { id: 'balanced', label: 'BALANCED', pressLineShift: 0, pressRadius: 21, staminaFactor: 1.0, attackPush: 14, color: '#34D399' },
  'high-press': { id: 'high-press', label: 'HIGH PRESS', pressLineShift: 13, pressRadius: 31, staminaFactor: 1.28, attackPush: 20, color: '#F59E0B' },
};

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
