// 3D ball kinematics: traveling ground passes, leading through-balls, rising curved shots,
// Magnus spin, turf bounce, woodwork ricochets, net deformation, and goal-line detection.
import { BALL_PHYSICS, PITCH_DIMENSIONS, clamp } from './config.js';
import { injectNetImpulse } from './crowd.js';

export function createBall() {
  return {
    x: 0, y: 0, z: BALL_PHYSICS.radius,
    vx: 0, vy: 0, vz: 0,
    spin: 0, rotX: 0, rotY: 0,
    ownerId: null, lastTouchTeam: null, lastTouchPlayerId: null, lastTouchName: '',
    kind: 'idle', passTargetId: null, shotOrigin: null,
    airPeakZ: 0, pickupCooldown: 0, trail: [],
  };
}

export function resetBallAt(ball, x, y) {
  ball.x = x; ball.y = y; ball.z = BALL_PHYSICS.radius;
  ball.vx = 0; ball.vy = 0; ball.vz = 0; ball.spin = 0;
  ball.ownerId = null; ball.passTargetId = null; ball.shotOrigin = null;
  ball.kind = 'idle'; ball.airPeakZ = BALL_PHYSICS.radius; ball.pickupCooldown = 0.08;
  ball.trail.length = 0;
}

export function kickGroundPass(ball, passer, targetX, targetY, power = 0.55, accuracy = 1.0, receiverId = null, rng = null) {
  const dx = targetX - ball.x;
  const dy = targetY - ball.y;
  const dist = Math.hypot(dx, dy) || 1;
  let angle = Math.atan2(dy, dx);
  if (rng && accuracy < 1) angle += rng.range(-1, 1) * (1 - accuracy) * 0.14;
  const speed = clamp(dist * 1.18 + power * 7.2, BALL_PHYSICS.passMinSpeed, BALL_PHYSICS.passMaxSpeed);
  ball.vx = Math.cos(angle) * speed;
  ball.vy = Math.sin(angle) * speed;
  ball.vz = 0.52 + power * 0.95;
  ball.spin = 0;
  assignKickMeta(ball, passer, 'pass', receiverId);
}

export function kickThroughBall(ball, passer, targetX, targetY, power = 0.65, accuracy = 1.0, receiverId = null, rng = null) {
  const dx = targetX - ball.x;
  const dy = targetY - ball.y;
  const dist = Math.hypot(dx, dy) || 1;
  let angle = Math.atan2(dy, dx);
  if (rng && accuracy < 1) angle += rng.range(-1, 1) * (1 - accuracy) * 0.16;
  const speed = clamp(dist * 1.06 + power * 6.5, 18.5, BALL_PHYSICS.passMaxSpeed + 2.0);
  ball.vx = Math.cos(angle) * speed;
  ball.vy = Math.sin(angle) * speed;
  ball.vz = 2.05 + Math.min(2.4, dist * 0.055);
  ball.spin = (dy > 0 ? -1 : 1) * 1.45;
  assignKickMeta(ball, passer, 'through', receiverId);
}

export function kickRisingShot(ball, shooter, dirX, dirY, charge = 0.68, curl = 0, accuracy = 1.0, rng = null) {
  const c = clamp(charge, 0.15, 1.0);
  const mag = Math.hypot(dirX, dirY) || 1;
  let angle = Math.atan2(dirY / mag, dirX / mag);
  if (rng) {
    const spread = (1 - accuracy) * 0.19 + Math.max(0, c - 0.88) * 0.22;
    angle += rng.range(-spread, spread);
  }
  const speed = (BALL_PHYSICS.shotMinSpeed + (BALL_PHYSICS.shotMaxSpeed - BALL_PHYSICS.shotMinSpeed) * c) * (0.92 + 0.08 * (shooter.shot ?? 1));
  const loft = BALL_PHYSICS.shotMinVz + (BALL_PHYSICS.shotMaxVz - BALL_PHYSICS.shotMinVz) * Math.pow(c, 0.92);
  ball.vx = Math.cos(angle) * speed;
  ball.vy = Math.sin(angle) * speed;
  ball.vz = loft;
  ball.spin = clamp(curl * 4.4, -5.5, 5.5);
  assignKickMeta(ball, shooter, 'shot', null);
}

export function detectGoalLineCrossing(prevX, ball) {
  const { halfLength, goalHalfWidth, goalHeight } = PITCH_DIMENSIONS;
  if (Math.abs(ball.y) >= goalHalfWidth - BALL_PHYSICS.radius * 0.35 || ball.z >= goalHeight - BALL_PHYSICS.radius * 0.25) {
    return null;
  }
  if (prevX <= halfLength && ball.x > halfLength) {
    return { scoringTeam: 'home', goalSide: 'east', impactY: ball.y, impactZ: ball.z };
  }
  if (prevX >= -halfLength && ball.x < -halfLength) {
    return { scoringTeam: 'away', goalSide: 'west', impactY: ball.y, impactZ: ball.z };
  }
  return null;
}

export function stepBallPhysics(ball, dt, nets, allowGoalCapture = true) {
  const events = { bounced: false, postHit: false, netHit: false, goal: null, outOfBounds: null };
  if (ball.pickupCooldown > 0) ball.pickupCooldown = Math.max(0, ball.pickupCooldown - dt);
  const prevX = ball.x;

  if (ball.ownerId !== null) {
    ball.z = BALL_PHYSICS.radius;
    ball.vz = 0;
    ball.rotX += ball.vx * dt * 2.1;
    ball.rotY += ball.vy * dt * 2.1;
    if (ball.trail.length > 8) ball.trail.shift();
    pushBallTrail(ball);
    return events;
  }

  // Magnus curve when spinning through air or skimming grass.
  const hSpeed = Math.hypot(ball.vx, ball.vy);
  if (hSpeed > 1.5 && Math.abs(ball.spin) > 0.05) {
    const airFactor = ball.z > BALL_PHYSICS.radius + 0.12 ? 1.0 : 0.35;
    const curveAccel = ball.spin * BALL_PHYSICS.magnusStrength * airFactor * Math.min(28, hSpeed) * 0.25;
    ball.vx += (-ball.vy / hSpeed) * curveAccel * dt;
    ball.vy += (ball.vx / hSpeed) * curveAccel * dt;
    ball.spin *= Math.pow(0.86, dt);
  }

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;

  if (ball.z > BALL_PHYSICS.radius) {
    ball.vz -= BALL_PHYSICS.gravity * dt; const dr = Math.pow(BALL_PHYSICS.airDrag, dt * 60);
    ball.vx *= dr; ball.vy *= dr; if (ball.z > ball.airPeakZ) ball.airPeakZ = ball.z;
  } else {
    ball.z = BALL_PHYSICS.radius;
    if (ball.vz < -2.1) { ball.vz = -ball.vz * BALL_PHYSICS.bounceRestitution; events.bounced = true; } else ball.vz = 0;
    const fr = Math.pow(BALL_PHYSICS.groundFriction, dt * 60); ball.vx *= fr; ball.vy *= fr;
    if (Math.hypot(ball.vx, ball.vy) < 0.28) { ball.vx = 0; ball.vy = 0; if (ball.kind !== 'idle') ball.kind = 'loose'; }
  }

  ball.rotX += ball.vx * dt * 2.3;
  ball.rotY += ball.vy * dt * 2.3;

  resolveWoodworkCollisions(ball, events);
  if (allowGoalCapture) events.goal = detectGoalLineCrossing(prevX, ball);
  resolveGoalNetContainment(ball, nets, events);
  if (allowGoalCapture) resolveOutOfBounds(ball, events);

  pushBallTrail(ball);
  return events;
}

function assignKickMeta(ball, kicker, kind, receiverId) {
  ball.ownerId = null;
  ball.lastTouchTeam = kicker.team;
  ball.lastTouchPlayerId = kicker.id;
  ball.lastTouchName = kicker.name;
  ball.kind = kind;
  ball.passTargetId = receiverId;
  ball.shotOrigin = { x: kicker.x, y: kicker.y, z: 0.22 };
  ball.airPeakZ = ball.z;
  ball.pickupCooldown = kind === 'pass' ? 0.14 : 0.16;
  ball.trail.length = 0;
  ball.trail.push({ x: kicker.x, y: kicker.y, z: 0.22, kind, speed: Math.hypot(ball.vx, ball.vy) });
  pushBallTrail(ball);
}

function pushBallTrail(ball) {
  // Keep longer trail (up to 64 frames) on rising shots so full boot-to-net parabolic curve stays connected!
  const limit = ball.kind === 'shot' ? 64 : BALL_PHYSICS.trailLength;
  ball.trail.push({ x: ball.x, y: ball.y, z: ball.z, kind: ball.kind, speed: Math.hypot(ball.vx, ball.vy, ball.vz) });
  if (ball.trail.length > limit) ball.trail.shift();
}

function resolveWoodworkCollisions(ball, events) {
  const { halfLength, goalHalfWidth, goalHeight } = PITCH_DIMENSIONS;
  for (const sign of [-1, 1]) {
    const gx = sign * halfLength;
    if (Math.abs(ball.x - gx) >= BALL_PHYSICS.radius + 0.35) continue;
    for (const py of [-goalHalfWidth, goalHalfWidth]) {
      const d = Math.hypot(ball.x - gx, ball.y - py);
      if (d >= BALL_PHYSICS.radius + 0.24 || ball.z > goalHeight + 0.25) continue;
      const nx = (ball.x - gx) / (d || 1); const ny = (ball.y - py) / (d || 1);
      const dot = ball.vx * nx + ball.vy * ny;
      if (dot < 0) {
        ball.vx = (ball.vx - 2 * dot * nx) * 0.72; ball.vy = (ball.vy - 2 * dot * ny) * 0.72;
        ball.x = gx + nx * (BALL_PHYSICS.radius + 0.26); ball.y = py + ny * (BALL_PHYSICS.radius + 0.26);
        events.postHit = true;
      }
    }
    if (Math.abs(ball.y) <= goalHalfWidth + 0.15) {
      const d = Math.hypot(ball.x - gx, ball.z - goalHeight);
      if (d < BALL_PHYSICS.radius + 0.22) {
        const nx = (ball.x - gx) / (d || 1); const nz = (ball.z - goalHeight) / (d || 1);
        const dot = ball.vx * nx + ball.vz * nz;
        if (dot < 0) {
          ball.vx = (ball.vx - 2 * dot * nx) * 0.72; ball.vz = (ball.vz - 2 * dot * nz) * 0.72;
          ball.x = gx + nx * (BALL_PHYSICS.radius + 0.24); ball.z = goalHeight + nz * (BALL_PHYSICS.radius + 0.24);
          events.postHit = true;
        }
      }
    }
  }
}

function resolveGoalNetContainment(ball, nets, events) {
  const { halfLength, goalHalfWidth, goalHeight, goalDepth } = PITCH_DIMENSIONS;
  for (const side of ['west', 'east']) {
    const s = side === 'east' ? 1 : -1;
    if ((s > 0 ? ball.x <= halfLength : ball.x >= -halfLength) || Math.abs(ball.y) > goalHalfWidth + 0.35 || ball.z > goalHeight + 0.45) continue;
    const bkX = s * (halfLength + goalDepth - BALL_PHYSICS.radius);
    if (s > 0 ? ball.x >= bkX : ball.x <= bkX) {
      ball.x = bkX; const st = Math.min(1.85, Math.abs(ball.vx) * 0.055 + 0.5);
      ball.vx *= -0.2; ball.vy *= 0.48; ball.vz *= 0.42;
      if (nets?.[side]) injectNetImpulse(nets[side], ball.y, ball.z, st);
      events.netHit = true;
    }
    if (Math.abs(ball.y) > goalHalfWidth - BALL_PHYSICS.radius) {
      ball.y = Math.sign(ball.y) * (goalHalfWidth - BALL_PHYSICS.radius); ball.vy *= -0.25; ball.vx *= 0.65;
      if (nets?.[side]) injectNetImpulse(nets[side], ball.y, ball.z, 0.75); events.netHit = true;
    }
    if (ball.z > goalHeight - BALL_PHYSICS.radius) {
      ball.z = goalHeight - BALL_PHYSICS.radius; ball.vz = -Math.abs(ball.vz) * 0.25; ball.vx *= 0.65;
      if (nets?.[side]) injectNetImpulse(nets[side], ball.y, goalHeight - 0.15, 0.85); events.netHit = true;
    }
  }
}

function resolveOutOfBounds(ball, events) {
  const { halfLength, halfWidth, goalHalfWidth, goalHeight } = PITCH_DIMENSIONS;
  const inCage = Math.abs(ball.x) > halfLength && Math.abs(ball.y) < goalHalfWidth && ball.z < goalHeight + 0.25;
  if (inCage) return;
  if (Math.abs(ball.y) > halfWidth + 0.65) {
    events.outOfBounds = { kind: 'throw_in', x: clamp(ball.x, -halfLength + 3, halfLength - 3), y: Math.sign(ball.y) * (halfWidth - 0.6) };
  } else if (Math.abs(ball.x) > halfLength + 0.95) {
    const endSign = Math.sign(ball.x);
    const defending = endSign > 0 ? 'away' : 'home';
    const isCorner = ball.lastTouchTeam === defending;
    events.outOfBounds = {
      kind: isCorner ? 'corner' : 'goal_kick',
      team: isCorner ? (defending === 'away' ? 'home' : 'away') : defending,
      x: isCorner ? endSign * (halfLength - 1.2) : endSign * (halfLength - 6.0),
      y: isCorner ? (ball.y >= 0 ? halfWidth - 1.2 : -halfWidth + 1.2) : (ball.y >= 0 ? 4.5 : -4.5),
    };
  }
}
