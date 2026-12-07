// Tactical 5v5 AI for both AI opponents and human's off-ball teammates:
// formation shape, passing triangles, space runs, pressing/cover, and goalkeeper saves.

import { PHYSICS, PITCH } from './constants.js';

export function findBestPassTarget(carrier, teammates, opponents, aimAngle, maxCone = 0.85) {
  let best = null;
  let bestScore = -Infinity;
  const ax = Math.cos(aimAngle);
  const ay = Math.sin(aimAngle);

  for (const mate of teammates) {
    if (mate === carrier) continue;
    const dx = mate.x - carrier.x;
    const dy = mate.y - carrier.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 42 || dist > 640) continue;

    const nx = dx / dist;
    const ny = dy / dist;
    const dot = nx * ax + ny * ay;
    const angleDiff = Math.acos(Math.max(-1, Math.min(1, dot)));
    if (angleDiff > maxCone) continue;

    // Penalize passes blocked by an opponent standing in the lane
    let laneClear = 1.0;
    for (const opp of opponents) {
      const ox = opp.x - carrier.x;
      const oy = opp.y - carrier.y;
      const proj = ox * nx + oy * ny;
      if (proj > 20 && proj < dist - 18) {
        const perp = Math.abs(ox * -ny + oy * nx);
        if (perp < 34) laneClear -= 0.55;
      }
    }

    const forwardGain = (dx * carrier.attackDir) / 360;
    const distSweet = 1 - Math.abs(dist - 220) / 480;
    const roleBonus = mate.role === 'GK' ? -0.45 : 0.15;
    const score = (1 - angleDiff / maxCone) * 1.6 + laneClear * 1.2 + forwardGain * 0.65 + distSweet * 0.5 + roleBonus;

    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

export function updateTeamAI({
  teamPlayers,
  opponents,
  ball,
  controlledPlayer,
  difficulty,
  dt,
  rng,
  actions,
}) {
  const team = teamPlayers[0].team;
  const teamHasBall = ball.owner && ball.owner.team === team;
  const oppHasBall = ball.owner && ball.owner.team !== team;

  // Identify primary presser (nearest outfield player to ball) and cover defender
  const outfield = teamPlayers.filter((p) => p.role !== 'GK' && p !== controlledPlayer);
  outfield.sort((a, b) => Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y));
  const presser = outfield[0] ?? null;
  const cover = outfield[1] ?? null;

  for (const player of teamPlayers) {
    if (player === controlledPlayer) continue;

    if (player.role === 'GK') {
      updateGoalkeeperAI(player, teamPlayers, opponents, ball, difficulty, dt, rng, actions);
      continue;
    }

    // If this AI player currently carries the ball
    if (ball.owner === player) {
      updateCarrierAI(player, teamPlayers, opponents, ball, difficulty, dt, rng, actions);
      continue;
    }

    // Off-ball movement: pressing, cover, or attacking support runs
    let target = player.getFormationAnchor(ball, teamHasBall);
    let wantSprint = false;

    if (!teamHasBall) {
      if (player === presser) {
        // Close down ball carrier or intercept loose ball
        const leadX = ball.x + ball.vx * 0.18;
        const leadY = ball.y + ball.vy * 0.18;
        target = { x: leadX, y: leadY };
        const dist = Math.hypot(leadX - player.x, leadY - player.y);
        wantSprint = dist > 55 && player.stamina > 30 && rng() < 0.7 * difficulty.aiPressRate;

        // Attempt a clean tackle when closing in on opponent carrier
        if (
          oppHasBall &&
          dist < 56 &&
          dist > 22 &&
          player.tackleCooldown <= 0 &&
          player.stamina > 26 &&
          rng() < dt * 2.2 * difficulty.aiPressRate
        ) {
          actions.attemptTackle(player, ball.owner.x - player.x, ball.owner.y - player.y);
        }
      } else if (player === cover && oppHasBall) {
        // Position between ball carrier and own goal to cut pass/shot lane
        const ownGoalX = player.attackDir > 0 ? PITCH.left : PITCH.right;
        target = {
          x: ball.x * 0.58 + ownGoalX * 0.42,
          y: ball.y * 0.65 + PITCH.cy * 0.35,
        };
        wantSprint = Math.hypot(target.x - player.x, target.y - player.y) > 120 && player.stamina > 40;
      } else {
        // Mark nearest opponent attacker loosely while holding tactical shape
        const anchor = target;
        let closestOpp = null;
        let minD = 190;
        for (const opp of opponents) {
          if (opp.role === 'GK' || opp === ball.owner) continue;
          const d = Math.hypot(opp.x - anchor.x, opp.y - anchor.y);
          if (d < minD) {
            minD = d;
            closestOpp = opp;
          }
        }
        if (closestOpp) {
          target = {
            x: anchor.x * 0.55 + closestOpp.x * 0.45,
            y: anchor.y * 0.55 + closestOpp.y * 0.45,
          };
        }
      }
    } else {
      // Attacking support runs into open channels to create passing triangles!
      const carrier = ball.owner;
      const distToCarrier = Math.hypot(player.x - carrier.x, player.y - carrier.y);
      if (player.role === 'FWD' || player.role === 'WNG') {
        const pushX = player.attackDir * (player.role === 'FWD' ? 170 : 120);
        const laneY = player.role === 'WNG'
          ? (carrier.y < PITCH.cy ? PITCH.bottom - 95 : PITCH.top + 95)
          : PITCH.cy + (carrier.y < PITCH.cy ? 64 : -64);
        target = {
          x: Math.max(PITCH.left + 80, Math.min(PITCH.right - 80, carrier.x + pushX)),
          y: laneY,
        };
        wantSprint = Math.hypot(target.x - player.x, target.y - player.y) > 95 && player.stamina > 36;
      } else if (distToCarrier < 90) {
        // Give the ball carrier breathing space
        const awayX = player.x - carrier.x;
        const awayY = player.y - carrier.y;
        target = { x: player.x + awayX * 1.4, y: player.y + awayY * 1.4 };
      }
    }

    // Soft separation so teammates never stack on top of each other
    for (const mate of teamPlayers) {
      if (mate === player) continue;
      const sx = player.x - mate.x;
      const sy = player.y - mate.y;
      const sd = Math.hypot(sx, sy);
      if (sd > 0.1 && sd < 44) {
        target.x += (sx / sd) * (44 - sd) * 1.2;
        target.y += (sy / sd) * (44 - sd) * 1.2;
      }
    }

    const dx = target.x - player.x;
    const dy = target.y - player.y;
    const dist = Math.hypot(dx, dy);
    const speedFactor = team === 'away' ? difficulty.aiSpeedFactor : 0.98;
    if (dist > 8) {
      player.applyMove(dx, dy, wantSprint, false, dt, speedFactor);
    } else {
      player.applyMove(0, 0, false, false, dt, speedFactor);
      // Face the ball when holding shape
      const look = Math.atan2(ball.y - player.y, ball.x - player.x);
      let diff = look - player.facing;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      player.facing += diff * Math.min(1, dt * 8);
    }
  }
}

function updateCarrierAI(player, teammates, opponents, ball, difficulty, dt, rng, actions) {
  const targetGoalX = player.attackDir > 0 ? PITCH.right : PITCH.left;
  const distToGoal = Math.hypot(targetGoalX - player.x, PITCH.cy - player.y);

  player.aiDecisionTimer -= dt;
  const pressure = opponents.reduce((minD, opp) => {
    const d = Math.hypot(opp.x - player.x, opp.y - player.y);
    return Math.min(minD, d);
  }, 999);

  if (player.aiDecisionTimer <= 0) {
    player.aiDecisionTimer = difficulty.aiReaction * (0.75 + rng() * 0.5);

    // 1. Shoot when in striking range with an opening
    if (distToGoal < 355 && (player.attackDir > 0 ? player.x > PITCH.cx + 75 : player.x < PITCH.cx - 75)) {
      const aimCornerY = PITCH.cy + (rng() < 0.5 ? -44 : 44) * (0.6 + rng() * 0.4);
      const spread = (1 - difficulty.aiPassAccuracy) * 0.22;
      const angle = Math.atan2(aimCornerY - player.y, targetGoalX - player.x) + (rng() - 0.5) * spread;
      const power = 0.62 + rng() * 0.34;
      actions.shoot(player, angle, power);
      return;
    }

    // 2. Pass when under pressure or when a forward teammate is wide open
    const forwardAngle = Math.atan2(PITCH.cy - player.y, targetGoalX - player.x);
    const openMate = findBestPassTarget(player, teammates, opponents, forwardAngle, 1.35);
    const shouldPass =
      openMate &&
      (pressure < 82 ||
        (openMate.x - player.x) * player.attackDir > 95 ||
        rng() < 0.32);

    if (shouldPass) {
      const leadX = openMate.x + openMate.vx * 0.24;
      const leadY = openMate.y + openMate.vy * 0.24;
      const spread = (1 - difficulty.aiPassAccuracy) * 0.16;
      const angle = Math.atan2(leadY - player.y, leadX - player.x) + (rng() - 0.5) * spread;
      const dist = Math.hypot(leadX - player.x, leadY - player.y);
      if (dist > 260 && rng() < 0.35) {
        actions.lobPass(player, angle);
      } else {
        actions.pass(player, angle, Math.min(1, dist / 360));
      }
      return;
    }
  }

  // 3. Dribble dynamically toward goal while sidestepping the nearest tackler
  let dx = targetGoalX - player.x;
  let dy = (PITCH.cy - player.y) * 0.45;
  for (const opp of opponents) {
    const ox = player.x - opp.x;
    const oy = player.y - opp.y;
    const od = Math.hypot(ox, oy);
    if (od > 1 && od < 105) {
      const repel = ((105 - od) / 105) * 180;
      dx += (ox / od) * repel * 0.5;
      dy += (oy / od) * repel;
    }
  }
  const wantSprint = pressure < 130 && player.stamina > 32;
  const speedFactor = player.team === 'away' ? difficulty.aiSpeedFactor : 0.98;
  player.applyMove(dx, dy, wantSprint, true, dt, speedFactor);
}

function updateGoalkeeperAI(gk, teammates, opponents, ball, difficulty, dt, rng, actions) {
  const isLeftGoal = gk.attackDir > 0;
  const goalX = isLeftGoal ? PITCH.left : PITCH.right;

  // If goalkeeper caught/holds the ball, distribute swiftly to an open teammate!
  if (ball.owner === gk) {
    gk.aiDecisionTimer -= dt;
    if (gk.aiDecisionTimer <= 0) {
      gk.aiDecisionTimer = 0.45;
      const forwardAngle = isLeftGoal ? 0 : Math.PI;
      const target = findBestPassTarget(gk, teammates, opponents, forwardAngle, 1.45);
      const angle = target
        ? Math.atan2(target.y - gk.y, target.x - gk.x)
        : forwardAngle + (rng() - 0.5) * 0.5;
      actions.pass(gk, angle, 0.72);
    } else {
      gk.applyMove(0, 0, false, true, dt, 1);
    }
    return;
  }

  // Detect fast incoming shot toward goalkeeper's goal -> trigger diving save!
  const headingTowardGoal = isLeftGoal ? ball.vx < -220 : ball.vx > 220;
  const distX = Math.abs(ball.x - goalX);
  if (headingTowardGoal && distX < 250 && gk.diveTimer <= 0) {
    const tImpact = distX / Math.max(120, Math.abs(ball.vx));
    const predY = ball.y + ball.vy * tImpact;
    if (predY > PITCH.goalTop - 24 && predY < PITCH.goalBottom + 24) {
      const dy = predY - gk.y;
      if (Math.abs(dy) > 22 && Math.abs(dy) < 92 * difficulty.gkReach) {
        gk.startDive(dy);
        gk.applyMove(0, dy, true, false, dt, 1.15);
        return;
      }
    }
  }

  // Sweep loose ball sitting inside the penalty box
  const ballInBox = isLeftGoal
    ? ball.x < PITCH.left + PITCH.penaltyWidth * 0.78 && Math.abs(ball.y - PITCH.cy) < PITCH.penaltyHeight * 0.46
    : ball.x > PITCH.right - PITCH.penaltyWidth * 0.78 && Math.abs(ball.y - PITCH.cy) < PITCH.penaltyHeight * 0.46;

  let targetX = isLeftGoal ? PITCH.left + 32 : PITCH.right - 32;
  let targetY = Math.max(
    PITCH.goalTop + 18,
    Math.min(PITCH.goalBottom - 18, PITCH.cy + (ball.y - PITCH.cy) * 0.48),
  );

  if (!ball.owner && ballInBox && ball.speed2D() < 160) {
    targetX = ball.x;
    targetY = ball.y;
  } else if (ballInBox) {
    // Narrow the shooting angle slightly
    targetX = isLeftGoal ? PITCH.left + 46 : PITCH.right - 46;
  }

  const dx = targetX - gk.x;
  const dy = targetY - gk.y;
  const dist = Math.hypot(dx, dy);
  const gkSpeed = 1.05 * difficulty.gkReach;
  if (dist > 4) {
    gk.applyMove(dx, dy, dist > 38, false, dt, gkSpeed);
  } else {
    gk.applyMove(0, 0, false, false, dt, gkSpeed);
  }
  gk.facing = Math.atan2(ball.y - gk.y, ball.x - gk.x);
}
