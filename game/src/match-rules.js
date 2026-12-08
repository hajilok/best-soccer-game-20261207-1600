// Match rules, pitch dimensions, 4 original clubs, formations, pressing tactics, themes, and PRNG.
export const VIEWPORT = { width: 1280, height: 720 };
export const PITCH_DIMENSIONS = { halfLength: 52.5, halfWidth: 34, penaltyLength: 16.5, penaltyHalfWidth: 16.8, goalAreaLength: 5.5, goalAreaHalfWidth: 8.8, goalHalfWidth: 5.4, goalHeight: 2.95, goalDepth: 3.2, centerCircleRadius: 9.15, penaltySpotOffset: 11 };
export const BALL_PHYSICS = { radius: 0.44, gravity: 18.6, turfDrag: 1.52, airDrag: 0.24, bounceRestitution: 0.62, magnusFactor: 0.34, passMinSpeed: 15.5, passMaxSpeed: 29, throughMaxSpeed: 31, crossMinSpeed: 17.5, crossMaxSpeed: 26.5, crossMinVz: 8.4, crossMaxVz: 12.6, shotMinSpeed: 22.5, shotMaxSpeed: 40.5, shotMinVz: 3.6, shotMaxVz: 9.2, trailMaxPoints: 26 };
export const PLAYER_PHYSICS = { radius: 1.08, baseSpeed: 10.6, sprintMultiplier: 1.44, dribbleSpeedFactor: 0.9, acceleration: 31, friction: 9.2, controlRadius: 2.15, tackleRadius: 3.35, slideSpeed: 17.8, slideDuration: 0.44, slideRecovery: 0.52, slideRadius: 3.9, tackleCooldown: 0.72, gkSpeed: 8.9 };
export const STAMINA_RULES = { max: 100, sprintDrainPerSec: 17.5, pressDrainPerSec: 8.2, tackleCost: 9.5, slideCost: 15.5, jogRegenPerSec: 5.4, idleRegenPerSec: 12.8, exhaustedThreshold: 12, lowStaminaSpeedFloor: 0.66, lowStaminaAccuracyFloor: 0.7 };
export const MATCH_CLOCK = { fixedStep: 1 / 60, matchMinutesPerRealSecond: 0.75, halfMatchMinutes: 45, fullMatchMinutes: 90, goalCelebrationSeconds: 2.2, replayDurationSeconds: 2.4, halftimeBannerSeconds: 2.1, setPieceDelaySeconds: 0.9, setPieceMaxWait: 4.8 };

export const STADIUM_THEMES = {
  twilight: { id: 'twilight', label: 'TWILIGHT FLOODLIGHTS', skyZenith: 0x050e24, skyMid: 0x163166, skyHorizon: 0x7b4562, fogColor: 0x0c1932, fogDensity: 0.0017, sunColor: 0xfff4e0, sunIntensity: 2.45, sunPos: [28, 58, 30], rimColor: 0x99ccff, rimIntensity: 1.08, rimPos: [-36, 38, -32], hemiSky: 0xaad0ff, hemiGround: 0x163b22, hemiIntensity: 0.94, beamOpacity: 0.17, exposure: 1.18 },
  dusk: { id: 'dusk', label: 'GOLDEN DUSK', skyZenith: 0x1c285e, skyMid: 0x8a486e, skyHorizon: 0xff934d, fogColor: 0x2b1e36, fogDensity: 0.0015, sunColor: 0xffcf8b, sunIntensity: 2.75, sunPos: [48, 34, -22], rimColor: 0xa6ceff, rimIntensity: 0.92, rimPos: [-42, 44, 34], hemiSky: 0xffd7ad, hemiGround: 0x1e3c1f, hemiIntensity: 0.98, beamOpacity: 0.16, exposure: 1.21 },
};

export const CLUB_ORDER = ['solaris', 'borealis', 'verdant', 'aurelia'];

export const CLUB_CATALOG = {
  solaris: mkC('solaris','SOLARIS FC','SOL','#F6B71D','#C81D25','#B91C1C','#F6B71D','sash','#0FA388','#083344','#FDE047',['#F6B71D','#C81D25','#FEF08A','#F97316'],[[1,'Orlov','GK',.92,'#F1C29B','#2B1F19',0],[4,'Mendes','CB',.97,'#C68652','#1A1412',1],[5,'Kowalski','CB',.95,'#F4CEAE','#6A4A2E',0],[6,'Kaito','CDM',1.02,'#EAC098','#121216',2],[7,'Sora','LW',1.09,'#A66A43','#181412',3],[11,'Taro','RW',1.08,'#E9BD92','#1C1714',4],[9,'Vega','ST',1.06,'#D49A6A','#231914',2]]),
  borealis: mkC('borealis','BOREALIS SC','BOR','#F8FAFC','#1D4ED8','#1E3A8A','#F8FAFC','chevron','#D92672','#3B0764','#38BDF8',['#2563EB','#38BDF8','#E2E8F0','#1E40AF'],[[1,'Lind','GK',.92,'#F5D2B8','#C8A565',0],[2,'Nyman','CB',.96,'#E5B890','#3B281E',1],[3,'Bauer','CB',.95,'#8D5534','#161210',0],[8,'Ren','CDM',1.01,'#F0C7A2','#221C18',4],[10,'Freya','LW',1.06,'#F5D3BA','#D9B15F',3],[14,'Sami','RW',1.05,'#B5774B','#171310',1],[19,'Cyrus','ST',1.04,'#7D4A2B','#141110',2]]),
  verdant: mkC('verdant','VERDANT ATH','VER','#10B981','#F8FAFC','#064E3B','#10B981','stripes','#F59E0B','#78350F','#34D399',['#10B981','#F8FAFC','#059669','#A7F3D0'],[[1,'Cael','GK',.92,'#E8BC96','#30231A',0],[4,'Diaz','CB',.97,'#C98A56','#191412',1],[5,'Osei','CB',.96,'#7B482A','#151210',0],[6,'Milan','CDM',1.02,'#F2C9A4','#4A3424',2],[7,'Nadia','LW',1.08,'#D1976A','#1C1613',3],[11,'Luka','RW',1.07,'#F4CEAE','#9A7548',4],[9,'Rico','ST',1.06,'#A86E44','#171311',2]]),
  aurelia: mkC('aurelia','AURELIA CITY','AUR','#1E293B','#FACC15','#0F172A','#FACC15','band','#06B6D4','#164E63','#FDE047',['#FACC15','#1E293B','#E2E8F0','#F59E0B'],[[1,'Sato','GK',.92,'#EBC29A','#141418',0],[2,'Costa','CB',.97,'#C78854','#221A14',1],[3,'Jovic','CB',.95,'#F3CCA8','#523A28',0],[8,'Amara','CDM',1.03,'#7E4B2B','#151210',3],[10,'Theo','LW',1.08,'#E4B58D','#3A281E',2],[14,'Hana','RW',1.07,'#F0C8A2','#181414',3],[9,'Dante','ST',1.06,'#B87A4E','#1A1412',4]]),
};

export const FORMATIONS = {
  '2-3-1': { label: '2-3-1', slots: buildSlots([['GK', -0.93, 0], ['CB', -0.58, -0.34], ['CB', -0.58, 0.34], ['CDM', -0.14, 0], ['LW', 0.24, -0.66], ['RW', 0.24, 0.66], ['ST', 0.56, 0]]) },
  '3-2-1': { label: '3-2-1', slots: buildSlots([['GK', -0.93, 0], ['CB', -0.62, -0.50], ['CB', -0.66, 0], ['CDM', -0.62, 0.50], ['LW', 0.14, -0.44], ['RW', 0.14, 0.44], ['ST', 0.54, 0]]) },
  '2-2-2': { label: '2-2-2', slots: buildSlots([['GK', -0.93, 0], ['CB', -0.56, -0.36], ['CB', -0.56, 0.36], ['CDM', -0.06, -0.34], ['LW', -0.06, 0.34], ['RW', 0.48, -0.32], ['ST', 0.48, 0.32]]) },
};

export const TACTIC_MODES = {
  'low-block': { id: 'low-block', label: 'LOW BLOCK', pressLineShift: -12, pressRadius: 15, staminaFactor: 0.80, attackPush: 6, color: '#38BDF8' },
  balanced: { id: 'balanced', label: 'BALANCED', pressLineShift: 0, pressRadius: 21, staminaFactor: 1.0, attackPush: 14, color: '#34D399' },
  'high-press': { id: 'high-press', label: 'HIGH PRESS', pressLineShift: 13, pressRadius: 31, staminaFactor: 1.28, attackPush: 20, color: '#F59E0B' },
};

export function getClubSpec(clubKey) { return CLUB_CATALOG[clubKey] ?? CLUB_CATALOG.solaris; }

export function createSeededRng(seed = 20261208) {
  let s = (seed >>> 0) || 1;
  return {
    next() { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; },
    range(min, max) { return min + this.next() * (max - min); },
    int(min, max) { return Math.floor(this.range(min, max + 1)); },
  };
}

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

function mkC(key, name, short, primary, secondary, shorts, socks, pattern, gkPrimary, gkSecondary, accent, crowdBias, rows) { return { key, name, short, primary, secondary, shorts, socks, pattern, gkPrimary, gkSecondary, accent, crowdBias, roster: rows.map(([number, n, role, pace, skin, hair, hairStyle]) => ({ number, name: n, role, pace, skin, hair, hairStyle })) }; }
function buildSlots(rows) { return rows.map(([role, ax, ay]) => ({ role, ax, ay })); }
