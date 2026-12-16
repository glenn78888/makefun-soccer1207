// 5v5 Player entity: movement, stamina, tackling, dribbling, kicking, diving saves, and sprite rendering.

import { FORMATION, KICKOFF_POS, PHYSICS, PITCH } from './constants.js';
import { getAsset } from './assets.js';

export class Player {
  constructor({ id, team, club, spec, attackDir }) {
    this.id = id;
    this.team = team; // 'home' | 'away'
    this.club = club;
    this.number = spec.number;
    this.name = spec.name;
    this.role = spec.role;
    this.pace = spec.pace;
    this.passStat = spec.pass;
    this.shotStat = spec.shot;
    this.attackDir = attackDir; // +1 attacks right, -1 attacks left

    this.x = PITCH.cx;
    this.y = PITCH.cy;
    this.vx = 0;
    this.vy = 0;
    this.facing = attackDir > 0 ? 0 : Math.PI;
    this.stamina = 100;
    this.sprinting = false;

    this.stridePhase = 0;
    this.kickAnim = 0;
    this.tackleTimer = 0;
    this.tackleCooldown = 0;
    this.tackleDirX = 0;
    this.tackleDirY = 0;
    this.stunTimer = 0;
    this.diveTimer = 0;
    this.diveDirY = 0;
    this.celebratePhase = 0;
    this.aiDecisionTimer = 0;
  }

  getKickoffPos(hasKickoff) {
    const base = KICKOFF_POS[this.role];
    let rx = base.rx;
    if (this.role === 'FWD' && !hasKickoff) rx = 0.40;
    const x = this.attackDir > 0 ? PITCH.left + rx * PITCH.width : PITCH.right - rx * PITCH.width;
    const y = PITCH.top + base.ry * PITCH.height;
    return { x, y };
  }

  getFormationAnchor(ball, teamHasBall) {
    const base = FORMATION[this.role];
    const ballNormX = (ball.x - PITCH.left) / PITCH.width;
    const ballNormY = (ball.y - PITCH.top) / PITCH.height;

    if (this.role === 'GK') {
      const gx = this.attackDir > 0 ? PITCH.left + 32 : PITCH.right - 32;
      const clampedY = Math.max(PITCH.goalTop + 16, Math.min(PITCH.goalBottom - 16, PITCH.cy + (ball.y - PITCH.cy) * 0.42));
      return { x: gx, y: clampedY };
    }

    const push = teamHasBall ? 0.14 : -0.07;
    const ballShift = (this.attackDir > 0 ? ballNormX - 0.5 : 0.5 - ballNormX) * 0.36;
    const rx = Math.max(0.14, Math.min(0.88, base.rx + push + ballShift));
    const ry = Math.max(0.14, Math.min(0.86, base.ry + (ballNormY - 0.5) * 0.30));

    const x = this.attackDir > 0 ? PITCH.left + rx * PITCH.width : PITCH.right - rx * PITCH.width;
    const y = PITCH.top + ry * PITCH.height;
    return { x, y };
  }

  placeAtKickoff(hasKickoff) {
    const pos = this.getKickoffPos(hasKickoff);
    this.x = pos.x;
    this.y = pos.y;
    this.vx = 0;
    this.vy = 0;
    this.facing = this.attackDir > 0 ? 0 : Math.PI;
    this.tackleTimer = 0;
    this.stunTimer = 0;
    this.diveTimer = 0;
    this.kickAnim = 0;
  }

  startTackle(dirX, dirY) {
    if (this.tackleCooldown > 0 || this.tackleTimer > 0 || this.stunTimer > 0) return false;
    const mag = Math.hypot(dirX, dirY) || 1;
    this.tackleDirX = dirX / mag;
    this.tackleDirY = dirY / mag;
    this.facing = Math.atan2(this.tackleDirY, this.tackleDirX);
    this.tackleTimer = PHYSICS.tackleDuration;
    this.tackleCooldown = PHYSICS.tackleCooldown;
    this.stamina = Math.max(0, this.stamina - 10);
    return true;
  }

  startDive(dirY) {
    if (this.diveTimer > 0) return;
    this.diveTimer = 0.42;
    this.diveDirY = dirY >= 0 ? 1 : -1;
  }

  applyMove(dirX, dirY, wantSprint, hasBall, dt, speedScale = 1) {
    if (this.tackleCooldown > 0) this.tackleCooldown = Math.max(0, this.tackleCooldown - dt);
    if (this.kickAnim > 0) this.kickAnim = Math.max(0, this.kickAnim - dt * 4.5);
    if (this.stunTimer > 0) {
      this.stunTimer = Math.max(0, this.stunTimer - dt);
      this.vx *= Math.pow(0.82, dt * 60);
      this.vy *= Math.pow(0.82, dt * 60);
      this._integrate(dt);
      return;
    }

    if (this.diveTimer > 0) {
      this.diveTimer = Math.max(0, this.diveTimer - dt);
      this.vx *= 0.85;
      this.vy = this.diveDirY * 260 * (this.diveTimer / 0.42);
      this._integrate(dt);
      return;
    }

    if (this.tackleTimer > 0) {
      this.tackleTimer = Math.max(0, this.tackleTimer - dt);
      const decay = 0.45 + 0.55 * (this.tackleTimer / PHYSICS.tackleDuration);
      this.vx = this.tackleDirX * PHYSICS.tackleSpeed * decay;
      this.vy = this.tackleDirY * PHYSICS.tackleSpeed * decay;
      this._integrate(dt);
      return;
    }

    const mag = Math.hypot(dirX, dirY);
    const moving = mag > 0.08;
    const canSprint = wantSprint && moving && this.stamina > 4;
    this.sprinting = canSprint;

    if (canSprint) {
      this.stamina = Math.max(0, this.stamina - PHYSICS.staminaDrainPerSec * dt);
    } else if (moving) {
      this.stamina = Math.min(100, this.stamina + PHYSICS.staminaRegenMove * dt);
    } else {
      this.stamina = Math.min(100, this.stamina + PHYSICS.staminaRegenIdle * dt);
    }

    const fatigueFactor = this.stamina < PHYSICS.lowStaminaThreshold ? 0.78 + (this.stamina / PHYSICS.lowStaminaThreshold) * 0.22 : 1.0;
    let topSpeed = PHYSICS.baseMoveSpeed * this.pace * speedScale * fatigueFactor;
    if (canSprint) topSpeed *= PHYSICS.sprintMultiplier;
    if (hasBall) topSpeed *= PHYSICS.dribbleSpeedFactor;

    const targetVx = moving ? (dirX / mag) * topSpeed : 0;
    const targetVy = moving ? (dirY / mag) * topSpeed : 0;
    const accel = moving ? 14 : 11;
    this.vx += (targetVx - this.vx) * Math.min(1, dt * accel);
    this.vy += (targetVy - this.vy) * Math.min(1, dt * accel);

    if (moving) {
      const targetAngle = Math.atan2(dirY, dirX);
      let diff = targetAngle - this.facing;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.facing += diff * Math.min(1, dt * 16);
      this.stridePhase += Math.hypot(this.vx, this.vy) * dt * 0.095;
    }

    this._integrate(dt);
  }

  _integrate(dt) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    const margin = PHYSICS.playerRadius - 2;
    this.x = Math.max(PITCH.left - 8, Math.min(PITCH.right + 8, this.x));
    this.y = Math.max(PITCH.top + margin, Math.min(PITCH.bottom - margin, this.y));
  }

  draw(ctx, opts = {}) {
    const {
      isControlled = false,
      isPassTarget = false,
      aimAngle = this.facing,
      shotCharge = 0,
      celebrating = false,
      time = 0,
    } = opts;

    const hop = celebrating ? Math.abs(Math.sin(time * 9 + this.number)) * 9 : 0;
    const r = PHYSICS.playerRadius;

    ctx.save();

    // Pass target diamond highlight under open teammate
    if (isPassTarget) {
      const pulse = 1 + Math.sin(time * 9) * 0.12;
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.92)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(this.x, this.y, (r + 7) * pulse, 0, Math.PI * 2);
      ctx.stroke();

      // Overhead pass-target chevron
      const cy = this.y - r - 16 - Math.sin(time * 8) * 2.5;
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(this.x, cy + 7);
      ctx.lineTo(this.x - 6, cy - 2);
      ctx.lineTo(this.x + 6, cy - 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Active human-controlled player telemetry ring, stamina arc & aim reticle
    if (isControlled) {
      // Base selection ring
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(this.x, this.y + 1, r + 6, 0, Math.PI * 2);
      ctx.stroke();

      // Live stamina arc around player's feet
      const stamFrac = Math.max(0, Math.min(1, this.stamina / 100));
      ctx.strokeStyle = stamFrac > 0.4 ? '#4ade80' : stamFrac > 0.22 ? '#facc15' : '#ef4444';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(this.x, this.y + 1, r + 6, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * stamFrac);
      ctx.stroke();

      // Aim direction arrow pointer
      const ax = this.x + Math.cos(aimAngle) * (r + 16);
      const ay = this.y + Math.sin(aimAngle) * (r + 16);
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(aimAngle);
      ctx.fillStyle = shotCharge > 0 ? '#facc15' : '#ffffff';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(7, 0);
      ctx.lineTo(-4, -5);
      ctx.lineTo(-4, 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Shot power charge gauge bar above player
      if (shotCharge > 0.02) {
        const bw = 42;
        const bh = 6;
        const bx = this.x - bw * 0.5;
        const by = this.y - r - 22;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
        const grad = ctx.createLinearGradient(bx, 0, bx + bw, 0);
        grad.addColorStop(0, '#4ade80');
        grad.addColorStop(0.6, '#facc15');
        grad.addColorStop(1, '#ef4444');
        ctx.fillStyle = grad;
        ctx.fillRect(bx, by, bw * Math.min(1, shotCharge), bh);
      }
    }

    // Ground drop shadow
    ctx.fillStyle = 'rgba(10, 24, 16, 0.36)';
    ctx.beginPath();
    ctx.ellipse(this.x + 2, this.y + 5, r * 0.92, r * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();

    // Player body transform
    ctx.translate(this.x, this.y - hop);
    const drawAngle = this.diveTimer > 0 ? (this.diveDirY > 0 ? Math.PI * 0.5 : -Math.PI * 0.5) : this.facing;
    ctx.rotate(drawAngle);
    if (this.tackleTimer > 0 || this.diveTimer > 0) {
      ctx.scale(1.22, 0.88);
    }

    // Animated running boots peeking out beneath torso
    const speed = Math.hypot(this.vx, this.vy);
    const stride = speed > 14 ? Math.sin(this.stridePhase) * 7 : 0;
    const kickExt = this.kickAnim * 11;
    ctx.fillStyle = '#111827';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.4;
    // Left boot
    ctx.beginPath();
    ctx.ellipse(stride, -8, 5.5, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
    // Right boot (extends forward on kick)
    ctx.beginPath();
    ctx.ellipse(-stride + kickExt, 8, 5.5, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Illustrated kit sprite
    const spriteKey = this.role === 'GK' ? 'player-gk' : this.club.spriteKey;
    const sprite = getAsset(spriteKey);
    const drawSize = r * 2.55;
    if (sprite) {
      ctx.drawImage(sprite, -drawSize * 0.5, -drawSize * 0.5, drawSize, drawSize);
    } else {
      ctx.fillStyle = this.role === 'GK' ? '#14b8a6' : this.club.primary;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();

    // Crisp jersey number badge beneath player for instant readability
    ctx.save();
    ctx.font = '800 10px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const ny = this.y + r + 9;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.beginPath();
    ctx.roundRect(this.x - 9, ny - 6, 18, 12, 4);
    ctx.fill();
    ctx.fillStyle = this.team === 'home' ? '#fef08a' : '#e0f2fe';
    ctx.fillText(String(this.number), this.x, ny + 0.5);
    ctx.restore();
  }
}

export function createTeamRoster(team, club, attackDir) {
  return club.roster.map(
    (spec, idx) =>
      new Player({
        id: `${team}-${idx}`,
        team,
        club,
        spec,
        attackDir,
      }),
  );
}
