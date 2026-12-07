// 2.5D Match Ball physics (x, y, z height, spin/curve, lofted arcs, trail, goal & post detection).

import { PHYSICS, PITCH } from './constants.js';
import { getAsset } from './assets.js';

export class Ball {
  constructor() {
    this.reset(PITCH.cx, PITCH.cy);
  }

  reset(x = PITCH.cx, y = PITCH.cy) {
    this.x = x;
    this.y = y;
    this.z = 0;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.spin = 0;
    this.rot = 0;
    this.owner = null;
    this.lastKicker = null;
    this.lastTeam = null;
    this.lastKickType = 'pass';
    this.kickGrace = 0;
    this.trail = [];
    this.inGoal = null; // 'left' | 'right' | null
  }

  kick(player, vx, vy, vz = 0, spin = 0, kind = 'pass') {
    this.owner = null;
    this.lastKicker = player;
    this.lastTeam = player ? player.team : null;
    this.lastKickType = kind;
    this.vx = vx;
    this.vy = vy;
    this.vz = vz;
    this.spin = spin;
    this.kickGrace = 0.14;
    if (this.z < 1 && vz > 20) this.z = 1;
  }

  speed2D() {
    return Math.hypot(this.vx, this.vy);
  }

  update(dt, callbacks = {}) {
    if (this.kickGrace > 0) this.kickGrace = Math.max(0, this.kickGrace - dt);

    // Follow ball carrier smoothly when dribbled
    if (this.owner) {
      const p = this.owner;
      const offset = PHYSICS.playerRadius + PHYSICS.ballRadius + 2;
      const targetX = p.x + Math.cos(p.facing) * offset;
      const targetY = p.y + Math.sin(p.facing) * offset;
      this.x += (targetX - this.x) * Math.min(1, dt * 26);
      this.y += (targetY - this.y) * Math.min(1, dt * 26);
      this.z = Math.max(0, this.z - dt * 120);
      this.vx = p.vx;
      this.vy = p.vy;
      this.vz = 0;
      this.spin *= 0.85;
      this.rot += Math.hypot(p.vx, p.vy) * dt * 0.08;
      this._pushTrail(false);
      return;
    }

    // Magnus curve spin while airborne or fast
    const spd = this.speed2D();
    if (Math.abs(this.spin) > 0.02 && spd > 90) {
      const nx = -this.vy / spd;
      const ny = this.vx / spd;
      this.vx += nx * this.spin * PHYSICS.spinCurve * dt;
      this.vy += ny * this.spin * PHYSICS.spinCurve * dt;
      this.spin *= Math.pow(0.45, dt);
    }

    // Integrate 3D position
    const prevX = this.x;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.z += this.vz * dt;

    // Gravity & turf bounce
    if (this.z > 0 || this.vz > 0) {
      this.vz -= PHYSICS.gravity * dt;
      if (this.z <= 0) {
        this.z = 0;
        if (Math.abs(this.vz) > 48) {
          this.vz = -this.vz * PHYSICS.bounceRestitution;
          this.vx *= 0.92;
          this.vy *= 0.92;
          if (callbacks.onBounce) callbacks.onBounce(this.x, this.y, Math.abs(this.vz));
        } else {
          this.vz = 0;
        }
      }
    }

    // Drag (turf rolling friction vs air drag)
    const drag = this.z > 2 ? PHYSICS.airDrag : PHYSICS.groundFriction;
    const factor = Math.pow(drag, dt * 60);
    this.vx *= factor;
    this.vy *= factor;
    if (this.speed2D() < 4 && this.z === 0) {
      this.vx = 0;
      this.vy = 0;
    }
    this.rot += this.speed2D() * dt * 0.075;

    // Goal-mouth & pitch boundary handling
    this._resolveBoundaries(prevX, callbacks);
    this._pushTrail(spd > 280 || this.z > 14);
  }

  _resolveBoundaries(prevX, callbacks) {
    const r = PHYSICS.ballRadius;

    // If ball is already inside a goal net, trap it softly inside the mesh
    if (this.inGoal) {
      const isLeft = this.inGoal === 'left';
      const minX = isLeft ? PITCH.left - PITCH.goalDepth + r : PITCH.right + r;
      const maxX = isLeft ? PITCH.left - r : PITCH.right + PITCH.goalDepth - r;
      if (this.x < minX) {
        this.x = minX;
        this.vx = Math.abs(this.vx) * 0.18;
      } else if (this.x > maxX) {
        this.x = maxX;
        this.vx = -Math.abs(this.vx) * 0.18;
      }
      if (this.y < PITCH.goalTop + r) {
        this.y = PITCH.goalTop + r;
        this.vy = Math.abs(this.vy) * 0.25;
      } else if (this.y > PITCH.goalBottom - r) {
        this.y = PITCH.goalBottom - r;
        this.vy = -Math.abs(this.vy) * 0.25;
      }
      this.vx *= 0.88;
      this.vy *= 0.88;
      return;
    }

    // Touchlines (top and bottom): brisk arcade cushion bounce keeps tempo lively
    if (this.y < PITCH.top + r) {
      this.y = PITCH.top + r;
      this.vy = Math.abs(this.vy) * 0.72;
    } else if (this.y > PITCH.bottom - r) {
      this.y = PITCH.bottom - r;
      this.vy = -Math.abs(this.vy) * 0.72;
    }

    // Check left and right goal mouths, posts, and crossbars
    const inMouthY = this.y > PITCH.goalTop + r * 0.55 && this.y < PITCH.goalBottom - r * 0.55;
    const nearPostY =
      Math.abs(this.y - PITCH.goalTop) < r + 6 || Math.abs(this.y - PITCH.goalBottom) < r + 6;

    // Left goal line
    if (this.x < PITCH.left + r) {
      if (inMouthY && this.z < PITCH.goalHeight) {
        if (prevX >= PITCH.left && this.x < PITCH.left - 4) {
          this.inGoal = 'left';
          if (callbacks.onGoal) callbacks.onGoal('left', this.y);
          return;
        }
      } else if (nearPostY && this.z <= PITCH.goalHeight + 6) {
        this.x = PITCH.left + r + 1;
        this.vx = Math.abs(this.vx) * 0.78;
        this.vy += (this.y < PITCH.cy ? -1 : 1) * 95;
        if (callbacks.onPost) callbacks.onPost(PITCH.left, this.y);
      } else if (inMouthY && this.z >= PITCH.goalHeight && this.z <= PITCH.goalHeight + 18) {
        this.x = PITCH.left + r + 1;
        this.vx = Math.abs(this.vx) * 0.65;
        this.vz = Math.abs(this.vz) * 0.6 + 60;
        if (callbacks.onPost) callbacks.onPost(PITCH.left, this.y);
      } else {
        this.x = PITCH.left + r;
        this.vx = Math.abs(this.vx) * 0.68;
      }
    }

    // Right goal line
    if (this.x > PITCH.right - r) {
      if (inMouthY && this.z < PITCH.goalHeight) {
        if (prevX <= PITCH.right && this.x > PITCH.right + 4) {
          this.inGoal = 'right';
          if (callbacks.onGoal) callbacks.onGoal('right', this.y);
          return;
        }
      } else if (nearPostY && this.z <= PITCH.goalHeight + 6) {
        this.x = PITCH.right - r - 1;
        this.vx = -Math.abs(this.vx) * 0.78;
        this.vy += (this.y < PITCH.cy ? -1 : 1) * 95;
        if (callbacks.onPost) callbacks.onPost(PITCH.right, this.y);
      } else if (inMouthY && this.z >= PITCH.goalHeight && this.z <= PITCH.goalHeight + 18) {
        this.x = PITCH.right - r - 1;
        this.vx = -Math.abs(this.vx) * 0.65;
        this.vz = Math.abs(this.vz) * 0.6 + 60;
        if (callbacks.onPost) callbacks.onPost(PITCH.right, this.y);
      } else {
        this.x = PITCH.right - r;
        this.vx = -Math.abs(this.vx) * 0.68;
      }
    }
  }

  _pushTrail(active) {
    if (active) {
      this.trail.push({ x: this.x, y: this.y, z: this.z, shot: this.lastKickType === 'shot' });
      if (this.trail.length > 18) this.trail.shift();
    } else if (this.trail.length > 0) {
      this.trail.shift();
    }
  }

  draw(ctx) {
    const r = PHYSICS.ballRadius;
    const heightLift = this.z * 0.62;
    const scale = 1 + Math.min(0.45, this.z * 0.0075);

    // Speed & flight-arc ribbon trail
    if (this.trail.length > 2) {
      ctx.save();
      for (let i = 1; i < this.trail.length; i++) {
        const a = this.trail[i - 1];
        const b = this.trail[i];
        const frac = i / this.trail.length;
        ctx.strokeStyle = b.shot
          ? `rgba(253, 224, 71, ${frac * 0.65})`
          : `rgba(241, 245, 249, ${frac * 0.45})`;
        ctx.lineWidth = Math.max(1.5, r * 1.45 * frac);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(a.x, a.y - a.z * 0.62);
        ctx.lineTo(b.x, b.y - b.z * 0.62);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Ground shadow (softens & offsets with height z so lofted passes/shots read in 3D!)
    const shadowAlpha = Math.max(0.14, 0.42 - this.z * 0.004);
    const shadowRx = r * (1.05 + this.z * 0.005);
    const shadowRy = r * (0.68 + this.z * 0.003);
    ctx.save();
    ctx.fillStyle = `rgba(10, 22, 16, ${shadowAlpha})`;
    ctx.beginPath();
    ctx.ellipse(this.x + 2 + this.z * 0.14, this.y + 4 + this.z * 0.1, shadowRx, shadowRy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Subtle ground target ring when ball is high in the air
    if (this.z > 20) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(this.x, this.y, r + 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Spinning illustrated match football sprite
    const drawY = this.y - heightLift;
    const size = r * 2.35 * scale;
    const img = getAsset('ball-sprite');
    ctx.save();
    ctx.translate(this.x, drawY);
    ctx.rotate(this.rot);
    if (img) {
      ctx.drawImage(img, -size * 0.5, -size * 0.5, size, size);
    } else {
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
}
