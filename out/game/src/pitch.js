// Stadium & pitch renderer: illustrated turf, chalk markings, 3D goals with rippling nets,
// animated north/south crowd terraces, Mexican wave, camera flashes, and goal confetti.

import { PITCH, VIEW } from './constants.js';
import { getAsset } from './assets.js';

export class PitchRenderer {
  constructor(rng) {
    this.rng = rng;
    this.turfPattern = null;
    this.time = 0;
    this.waveTimer = 0;
    this.waveOriginX = PITCH.cx;
    this.crowdEnergy = 0.25;
    this.netRippleLeft = 0;
    this.netRippleRight = 0;
    this.netImpactLeftY = PITCH.cy;
    this.netImpactRightY = PITCH.cy;
    this.flashes = [];
    this.confetti = [];
    this.dust = [];
  }

  triggerGoalCelebration(side, club, impactY = PITCH.cy) {
    this.waveTimer = 3.6;
    this.waveOriginX = side === 'left' ? PITCH.left : PITCH.right;
    this.crowdEnergy = 1.0;
    if (side === 'left') {
      this.netRippleLeft = 1.0;
      this.netImpactLeftY = impactY;
    } else {
      this.netRippleRight = 1.0;
      this.netImpactRightY = impactY;
    }
    // Camera flashes across stands
    for (let i = 0; i < 24; i++) {
      const topStand = this.rng() < 0.55;
      this.flashes.push({
        x: 40 + this.rng() * (VIEW.width - 80),
        y: topStand ? 12 + this.rng() * 72 : PITCH.bottom + 24 + this.rng() * 74,
        life: 0.16 + this.rng() * 0.28,
        delay: this.rng() * 1.4,
        maxR: 12 + this.rng() * 16,
      });
    }
    // Team-colored confetti burst from both terraces
    const colors = [club.primary, club.trim, '#ffffff', '#facc15'];
    for (let i = 0; i < 72; i++) {
      const fromTop = i % 2 === 0;
      this.confetti.push({
        x: 70 + this.rng() * (VIEW.width - 140),
        y: fromTop ? 82 : VIEW.height - 82,
        vx: (this.rng() - 0.5) * 140,
        vy: fromTop ? 40 + this.rng() * 130 : -(40 + this.rng() * 130),
        rot: this.rng() * Math.PI * 2,
        vrot: (this.rng() - 0.5) * 9,
        size: 4 + this.rng() * 4,
        color: colors[i % colors.length],
        life: 2.0 + this.rng() * 1.4,
      });
    }
  }

  spawnTurfDust(x, y, count = 6, color = 'rgba(235, 224, 188, 0.72)') {
    for (let i = 0; i < count; i++) {
      const a = this.rng() * Math.PI * 2;
      const spd = 25 + this.rng() * 75;
      this.dust.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        r: 2.5 + this.rng() * 3.5,
        life: 0.26 + this.rng() * 0.22,
        maxLife: 0.48,
        color,
      });
    }
  }

  update(dt) {
    this.time += dt;
    this.waveTimer = Math.max(0, this.waveTimer - dt);
    this.crowdEnergy = Math.max(0.22, this.crowdEnergy - dt * 0.28);
    this.netRippleLeft = Math.max(0, this.netRippleLeft - dt * 0.9);
    this.netRippleRight = Math.max(0, this.netRippleRight - dt * 0.9);

    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i];
      if (f.delay > 0) {
        f.delay -= dt;
      } else {
        f.life -= dt;
        if (f.life <= 0) this.flashes.splice(i, 1);
      }
    }
    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const c = this.confetti[i];
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.vx *= 0.97;
      c.vy *= 0.97;
      c.rot += c.vrot * dt;
      c.life -= dt;
      if (c.life <= 0) this.confetti.splice(i, 1);
    }
    for (let i = this.dust.length - 1; i >= 0; i--) {
      const d = this.dust[i];
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vx *= 0.92;
      d.vy *= 0.92;
      d.life -= dt;
      if (d.life <= 0) this.dust.splice(i, 1);
    }
  }

  drawBase(ctx, homeClub, awayClub) {
    // Stadium concrete surround
    ctx.fillStyle = '#1b2638';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);

    // North & South animated crowd stands
    this._drawCrowdStand(ctx, 0, 92, false);
    this._drawCrowdStand(ctx, VIEW.height - 92, 92, true);

    // Side technical aprons behind goals
    ctx.fillStyle = '#254a36';
    ctx.fillRect(0, 92, VIEW.width, VIEW.height - 184);

    // Advertising hoardings along north and south touchlines
    this._drawHoardings(ctx, 92, homeClub, awayClub);
    this._drawHoardings(ctx, VIEW.height - 106, awayClub, homeClub);

    // Textured lush pitch surface
    this._drawTurf(ctx);

    // Crisp chalk pitch markings
    this._drawMarkings(ctx);

    // Corner flags
    this._drawCornerFlags(ctx);

    // Turf dust particles
    for (const d of this.dust) {
      const alpha = Math.max(0, d.life / d.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Goal interiors & net back walls (drawn before players/ball)
    this._drawGoalBack(ctx, 'left', this.netRippleLeft, this.netImpactLeftY);
    this._drawGoalBack(ctx, 'right', this.netRippleRight, this.netImpactRightY);
  }

  drawForeground(ctx) {
    // Goal roof meshes, posts & crossbars drawn OVER ball/players inside goal
    this._drawGoalFrame(ctx, 'left', this.netRippleLeft);
    this._drawGoalFrame(ctx, 'right', this.netRippleRight);

    // Stadium camera flashes
    for (const f of this.flashes) {
      if (f.delay > 0) continue;
      const t = Math.min(1, f.life / 0.2);
      const r = f.maxR * (1.2 - t * 0.4);
      const grad = ctx.createRadialGradient(f.x, f.y, 1, f.x, f.y, r);
      grad.addColorStop(0, `rgba(255, 253, 232, ${0.92 * t})`);
      grad.addColorStop(0.4, `rgba(255, 240, 170, ${0.45 * t})`);
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(f.x, f.y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Confetti particles
    for (const c of this.confetti) {
      const alpha = Math.min(1, c.life * 1.1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.size * 0.5, -c.size * 0.3, c.size, c.size * 0.6);
      ctx.restore();
    }
  }

  _drawCrowdStand(ctx, y, height, flipped) {
    const img = getAsset('crowd-stand');
    const segments = 16;
    const segW = VIEW.width / segments;
    const waveActive = this.waveTimer > 0;

    for (let i = 0; i < segments; i++) {
      const sx = i * segW;
      const centerX = sx + segW * 0.5;
      let bob = Math.sin(this.time * 4.5 + i * 0.9) * (1.0 + this.crowdEnergy * 2.2);
      if (waveActive) {
        const dist = Math.abs(centerX - this.waveOriginX);
        const waveFront = (3.6 - this.waveTimer) * 560;
        const delta = Math.abs(dist - (waveFront % 1400));
        if (delta < 130) {
          bob -= Math.cos((delta / 130) * Math.PI * 0.5) * 9.5;
        }
      }
      ctx.save();
      ctx.beginPath();
      ctx.rect(sx, y, segW + 1, height);
      ctx.clip();

      if (img) {
        const srcX = ((i % 8) / 8) * img.width;
        const srcW = img.width / 8;
        if (flipped) {
          ctx.translate(sx + segW * 0.5, y + height * 0.5 - bob * 0.6);
          ctx.scale(1, -1);
          ctx.drawImage(img, srcX, 0, srcW, img.height, -segW * 0.5, -height * 0.5 - 4, segW + 1, height + 8);
        } else {
          ctx.drawImage(img, srcX, 0, srcW, img.height, sx, y - 4 + bob * 0.6, segW + 1, height + 8);
        }
      } else {
        ctx.fillStyle = '#243044';
        ctx.fillRect(sx, y, segW + 1, height);
      }

      // Highlight Mexican wave crest softly
      if (waveActive && bob < -4) {
        ctx.fillStyle = 'rgba(255, 245, 200, 0.12)';
        ctx.fillRect(sx, y, segW + 1, height);
      }
      ctx.restore();
    }

    // Subtle terrace shadow cast onto stand edge
    const grad = flipped
      ? ctx.createLinearGradient(0, y, 0, y + 18)
      : ctx.createLinearGradient(0, y + height - 18, 0, y + height);
    grad.addColorStop(0, flipped ? 'rgba(10, 15, 26, 0.42)' : 'rgba(10, 15, 26, 0)');
    grad.addColorStop(1, flipped ? 'rgba(10, 15, 26, 0)' : 'rgba(10, 15, 26, 0.42)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, flipped ? y : y + height - 18, VIEW.width, 18);
  }

  _drawHoardings(ctx, y, clubA, clubB) {
    const h = 14;
    const panels = [
      { bg: '#152033', fg: '#f8fafc', text: 'PITCHLINE STADIUM' },
      { bg: clubA.primary, fg: clubA.trim, text: clubA.name.toUpperCase() },
      { bg: '#1a273d', fg: '#f4c44e', text: '5V5 TACTICAL CUP' },
      { bg: clubB.primary, fg: clubB.trim, text: clubB.name.toUpperCase() },
      { bg: '#152033', fg: '#94a3b8', text: 'FAIR PLAY · LIVE' },
      { bg: clubA.primary, fg: '#ffffff', text: clubA.code + ' vs ' + clubB.code },
    ];
    const pw = (VIEW.width - 120) / panels.length;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(60, y, VIEW.width - 120, h);
    ctx.font = '700 9px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < panels.length; i++) {
      const px = 60 + i * pw;
      const p = panels[i];
      ctx.fillStyle = p.bg;
      ctx.fillRect(px + 1, y + 1, pw - 2, h - 2);
      ctx.fillStyle = p.fg;
      ctx.fillText(p.text, px + pw * 0.5, y + h * 0.5 + 0.5);
    }
  }

  _drawTurf(ctx) {
    const padX = 48;
    const padY = 4;
    const fx = PITCH.left - padX;
    const fy = PITCH.top - padY;
    const fw = PITCH.width + padX * 2;
    const fh = PITCH.height + padY * 2;

    const tile = getAsset('turf-tile');
    if (tile) {
      if (!this.turfPattern) this.turfPattern = ctx.createPattern(tile, 'repeat');
      ctx.fillStyle = this.turfPattern;
      ctx.fillRect(fx, fy, fw, fh);
    } else {
      ctx.fillStyle = '#388e47';
      ctx.fillRect(fx, fy, fw, fh);
    }

    // Classic stadium mowed grass stripes (12 alternating bands across pitch)
    const stripes = 12;
    const sw = PITCH.width / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.055)' : 'rgba(10, 42, 18, 0.075)';
      ctx.fillRect(PITCH.left + i * sw, PITCH.top, sw, PITCH.height);
    }

    // Subtle golden-hour sunlit stadium spotlight radial glow
    const sun = ctx.createRadialGradient(PITCH.cx, PITCH.cy - 40, 80, PITCH.cx, PITCH.cy, 720);
    sun.addColorStop(0, 'rgba(255, 248, 210, 0.08)');
    sun.addColorStop(0.65, 'rgba(255, 248, 210, 0)');
    sun.addColorStop(1, 'rgba(8, 20, 14, 0.24)');
    ctx.fillStyle = sun;
    ctx.fillRect(fx, fy, fw, fh);
  }

  _drawMarkings(ctx) {
    ctx.save();
    ctx.strokeStyle = 'rgba(248, 251, 246, 0.90)';
    ctx.fillStyle = 'rgba(248, 251, 246, 0.92)';
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Outer boundary
    ctx.strokeRect(PITCH.left, PITCH.top, PITCH.width, PITCH.height);

    // Halfway line
    ctx.beginPath();
    ctx.moveTo(PITCH.cx, PITCH.top);
    ctx.lineTo(PITCH.cx, PITCH.bottom);
    ctx.stroke();

    // Center circle & spot
    ctx.beginPath();
    ctx.arc(PITCH.cx, PITCH.cy, PITCH.centerRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.cx, PITCH.cy, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Left penalty area & 6-yard box
    const penTop = PITCH.cy - PITCH.penaltyHeight * 0.5;
    const sixTop = PITCH.cy - PITCH.sixYardHeight * 0.5;
    ctx.strokeRect(PITCH.left, penTop, PITCH.penaltyWidth, PITCH.penaltyHeight);
    ctx.strokeRect(PITCH.left, sixTop, PITCH.sixYardWidth, PITCH.sixYardHeight);

    // Right penalty area & 6-yard box
    ctx.strokeRect(PITCH.right - PITCH.penaltyWidth, penTop, PITCH.penaltyWidth, PITCH.penaltyHeight);
    ctx.strokeRect(PITCH.right - PITCH.sixYardWidth, sixTop, PITCH.sixYardWidth, PITCH.sixYardHeight);

    // Penalty spots
    const leftSpotX = PITCH.left + PITCH.penaltySpotOffset;
    const rightSpotX = PITCH.right - PITCH.penaltySpotOffset;
    ctx.beginPath();
    ctx.arc(leftSpotX, PITCH.cy, 3.8, 0, Math.PI * 2);
    ctx.arc(rightSpotX, PITCH.cy, 3.8, 0, Math.PI * 2);
    ctx.fill();

    // Penalty arcs (D)
    const dRadius = 64;
    const arcAngle = Math.acos((PITCH.penaltyWidth - PITCH.penaltySpotOffset) / dRadius);
    ctx.beginPath();
    ctx.arc(leftSpotX, PITCH.cy, dRadius, -arcAngle, arcAngle);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(rightSpotX, PITCH.cy, dRadius, Math.PI - arcAngle, Math.PI + arcAngle);
    ctx.stroke();

    // Four corner arcs
    const cr = PITCH.cornerRadius;
    ctx.beginPath();
    ctx.arc(PITCH.left, PITCH.top, cr, 0, Math.PI * 0.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.right, PITCH.top, cr, Math.PI * 0.5, Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.right, PITCH.bottom, cr, Math.PI, Math.PI * 1.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.left, PITCH.bottom, cr, Math.PI * 1.5, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  _drawCornerFlags(ctx) {
    const corners = [
      [PITCH.left, PITCH.top],
      [PITCH.right, PITCH.top],
      [PITCH.left, PITCH.bottom],
      [PITCH.right, PITCH.bottom],
    ];
    const flutter = Math.sin(this.time * 6.5) * 3;
    for (const [cx, cy] of corners) {
      ctx.save();
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx, cy - 14);
      ctx.stroke();
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 14);
      ctx.lineTo(cx + 11, cy - 11 + flutter * 0.5);
      ctx.lineTo(cx, cy - 7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  _drawGoalBack(ctx, side, ripple, impactY) {
    const isLeft = side === 'left';
    const xLine = isLeft ? PITCH.left : PITCH.right;
    const xBack = isLeft ? PITCH.left - PITCH.goalDepth : PITCH.right + PITCH.goalDepth;
    const y0 = PITCH.goalTop;
    const y1 = PITCH.goalBottom;

    ctx.save();
    // Goal floor shadow
    ctx.fillStyle = 'rgba(10, 28, 16, 0.34)';
    ctx.fillRect(Math.min(xLine, xBack), y0, PITCH.goalDepth, PITCH.goalMouth);

    // Animated back net mesh
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.44)';
    ctx.lineWidth = 1.2;
    const waveAmp = ripple * 9 * Math.sin(this.time * 28);

    // Vertical net cords
    const cols = 4;
    for (let c = 1; c <= cols; c++) {
      const t = c / cols;
      const nx = xLine + (xBack - xLine) * t;
      ctx.beginPath();
      for (let y = y0; y <= y1; y += 12) {
        const dist = Math.abs(y - impactY) / 90;
        const bulge = Math.exp(-dist * dist) * waveAmp * t * (isLeft ? -1 : 1);
        if (y === y0) ctx.moveTo(nx + bulge, y);
        else ctx.lineTo(nx + bulge, y);
      }
      ctx.stroke();
    }
    // Horizontal net cords
    for (let y = y0 + 12; y < y1; y += 14) {
      const dist = Math.abs(y - impactY) / 90;
      const bulge = Math.exp(-dist * dist) * waveAmp * (isLeft ? -1 : 1);
      ctx.beginPath();
      ctx.moveTo(xLine, y);
      ctx.quadraticCurveTo((xLine + xBack) * 0.5 + bulge * 0.7, y, xBack + bulge, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawGoalFrame(ctx, side, ripple) {
    const isLeft = side === 'left';
    const xLine = isLeft ? PITCH.left : PITCH.right;
    const xBack = isLeft ? PITCH.left - PITCH.goalDepth : PITCH.right + PITCH.goalDepth;
    const y0 = PITCH.goalTop;
    const y1 = PITCH.goalBottom;
    const bulge = ripple * 6 * Math.sin(this.time * 28) * (isLeft ? -1 : 1);

    ctx.save();
    // Side stanchions & back frame
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(xLine, y0);
    ctx.lineTo(xBack + bulge * 0.3, y0 + 4);
    ctx.lineTo(xBack + bulge * 0.5, y1 - 4);
    ctx.lineTo(xLine, y1);
    ctx.stroke();

    // Crossbar & goal-line posts (bright metallic white with crisp dark ink casing)
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 8.5;
    ctx.beginPath();
    ctx.moveTo(xLine, y0);
    ctx.lineTo(xLine, y1);
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(xLine, y0);
    ctx.lineTo(xLine, y1);
    ctx.stroke();

    // Circular goalposts
    for (const py of [y0, y1]) {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(xLine, py, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
}
