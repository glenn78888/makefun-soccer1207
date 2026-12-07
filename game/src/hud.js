// Broadcast-grade canvas HUD: TV scoreboard + match clock, player stamina pill,
// interactive pre-match kickoff selector bar, goal celebration chyron, and play callouts.

import { CLUBS, DIFFICULTIES, MATCH_LENGTHS, VIEW } from './constants.js';
import { getAsset } from './assets.js';

export function formatMatchClock(matchSeconds) {
  const totalGameMinutes = Math.min(90, Math.floor(matchSeconds / 60));
  const totalGameSeconds = Math.min(59, Math.floor(matchSeconds % 60));
  const mm = String(totalGameMinutes).padStart(2, '0');
  const ss = String(totalGameSeconds).padStart(2, '0');
  return `${mm}:${ss}`;
}

export class HudRenderer {
  constructor() {
    this.hitRegions = [];
  }

  clearHits() {
    this.hitRegions = [];
  }

  _registerHit(id, x, y, w, h) {
    this.hitRegions.push({ id, x, y, w, h });
  }

  hitTest(x, y) {
    for (let i = this.hitRegions.length - 1; i >= 0; i--) {
      const r = this.hitRegions[i];
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
        return r.id;
      }
    }
    return null;
  }

  drawScoreboard(ctx, state) {
    const cx = VIEW.width * 0.5;
    const w = 492;
    const h = 52;
    const x = cx - w * 0.5;
    const y = 12;

    ctx.save();
    // Main broadcast capsule with dark navy glass finish & golden hairline border
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = 'rgba(13, 20, 34, 0.94)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 12);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.strokeStyle = 'rgba(244, 196, 78, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Home club color accent bar
    ctx.fillStyle = state.homeClub.primary;
    ctx.beginPath();
    ctx.roundRect(x + 4, y + 6, 7, h - 12, 3);
    ctx.fill();

    // Away club color accent bar
    ctx.fillStyle = state.awayClub.primary;
    ctx.beginPath();
    ctx.roundRect(x + w - 11, y + 6, 7, h - 12, 3);
    ctx.fill();

    // Club crests
    const homeCrest = getAsset(state.homeClub.crestKey);
    const awayCrest = getAsset(state.awayClub.crestKey);
    if (homeCrest) ctx.drawImage(homeCrest, x + 17, y + 8, 36, 36);
    if (awayCrest) ctx.drawImage(awayCrest, x + w - 53, y + 8, 36, 36);

    // Club codes
    ctx.font = '800 18px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'left';
    ctx.fillText(state.homeClub.code, x + 60, y + 22);
    ctx.textAlign = 'right';
    ctx.fillText(state.awayClub.code, x + w - 60, y + 22);

    // Subtle club names underneath codes
    ctx.font = '600 9.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.textAlign = 'left';
    ctx.fillText(state.homeClub.name.toUpperCase(), x + 60, y + 38);
    ctx.textAlign = 'right';
    ctx.fillText(state.awayClub.name.toUpperCase(), x + w - 60, y + 38);

    // Score boxes
    const scoreBoxW = 38;
    const homeScoreX = cx - 92;
    const awayScoreX = cx + 54;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
    ctx.beginPath();
    ctx.roundRect(homeScoreX, y + 7, scoreBoxW, h - 14, 7);
    ctx.roundRect(awayScoreX, y + 7, scoreBoxW, h - 14, 7);
    ctx.fill();

    ctx.font = '900 26px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(state.score.home), homeScoreX + scoreBoxW * 0.5, y + 27);
    ctx.fillText(String(state.score.away), awayScoreX + scoreBoxW * 0.5, y + 27);

    // Center clock module
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(cx - 48, y + 6, 96, h - 12, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();

    const periodLabel =
      state.phase === 'fulltime'
        ? 'FT'
        : state.phase === 'halftime'
          ? 'HT'
          : state.half === 1
            ? '1ST'
            : '2ND';

    ctx.font = '800 10px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillStyle = state.phase === 'playing' ? '#4ade80' : '#facc15';
    ctx.fillText(periodLabel, cx, y + 17);

    ctx.font = '800 17px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(formatMatchClock(state.matchClockSec), cx, y + 35);

    // Top-right mute & pause quick badges
    this._drawMiniButton(ctx, VIEW.width - 118, 18, 48, 28, state.muted ? 'MUTE' : 'SFX', 'toggle-mute', state.muted);
    if (state.phase === 'playing' || state.phase === 'paused') {
      this._drawMiniButton(ctx, VIEW.width - 62, 18, 48, 28, state.phase === 'paused' ? 'PLAY' : 'II', 'toggle-pause', state.phase === 'paused');
    }
    ctx.restore();
  }

  _drawMiniButton(ctx, x, y, w, h, label, id, active) {
    this._registerHit(id, x, y, w, h);
    ctx.fillStyle = active ? 'rgba(244, 196, 78, 0.92)' : 'rgba(15, 23, 42, 0.85)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 7);
    ctx.fill();
    ctx.stroke();
    ctx.font = '800 10.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = active ? '#0f172a' : '#e2e8f0';
    ctx.fillText(label, x + w * 0.5, y + h * 0.5 + 0.5);
  }

  drawMatchTelemetry(ctx, state) {
    const controlled = state.controlledPlayer;
    if (!controlled) return;

    ctx.save();
    // Bottom-left active player & stamina bar
    const px = 20;
    const py = VIEW.height - 62;
    const pw = 278;
    const ph = 46;
    ctx.fillStyle = 'rgba(13, 20, 34, 0.90)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, 10);
    ctx.fill();
    ctx.stroke();

    // Jersey number chip
    ctx.fillStyle = controlled.club.primary;
    ctx.beginPath();
    ctx.roundRect(px + 8, py + 8, 32, 30, 6);
    ctx.fill();
    ctx.font = '900 15px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(controlled.number), px + 24, py + 24);

    // Player name + role
    ctx.textAlign = 'left';
    ctx.font = '800 13px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(controlled.name, px + 48, py + 17);
    ctx.font = '700 10px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillStyle = '#facc15';
    ctx.fillText(controlled.role, px + 158, py + 17);

    // Stamina label & fill bar
    const stam = Math.max(0, Math.min(100, controlled.stamina));
    ctx.font = '700 9.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('STAMINA', px + 48, py + 33);

    const bx = px + 104;
    const by = py + 28;
    const bw = 160;
    const bh = 9;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 4);
    ctx.fill();
    ctx.fillStyle = stam > 40 ? '#4ade80' : stam > 22 ? '#facc15' : '#ef4444';
    ctx.beginPath();
    ctx.roundRect(bx, by, Math.max(4, bw * (stam / 100)), bh, 4);
    ctx.fill();

    // Bottom-right compact controls strip
    const cw = 486;
    const cx = VIEW.width - cw - 20;
    const cy = VIEW.height - 54;
    ctx.fillStyle = 'rgba(13, 20, 34, 0.88)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(cx, cy, cw, 38, 10);
    ctx.fill();
    ctx.stroke();

    ctx.font = '700 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(
      'WASD Move   ·   LMB / J Pass   ·   Hold RMB / K Shoot   ·   Space Lob / Tackle   ·   Shift Sprint   ·   Q Switch',
      cx + cw * 0.5,
      cy + 19.5,
    );
    ctx.restore();
  }

  drawKickoffMenu(ctx, state) {
    // Sleek compact pre-match setup console docked near the lower pitch edge so
    // BOTH goals, full pitch markings, BOTH 5v5 teams in formation, the center ball,
    // and the top scoreboard + clock remain unobstructed and immediately readable!
    const w = 740;
    const h = 152;
    const x = (VIEW.width - w) * 0.5;
    const y = VIEW.height - h - 22;

    ctx.save();
    // Subtle floating title crest badge at top-left above pitch
    ctx.fillStyle = 'rgba(13, 20, 34, 0.92)';
    ctx.strokeStyle = 'rgba(244, 196, 78, 0.65)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(22, 14, 244, 48, 10);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = '900 19px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillStyle = '#facc15';
    ctx.fillText('PITCHLINE', 36, 32);
    ctx.font = '700 10px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText('5V5 TACTICAL STADIUM FOOTBALL', 36, 49);

    // Main pre-match glass card
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = 'rgba(13, 20, 34, 0.93)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 16);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.strokeStyle = 'rgba(244, 196, 78, 0.65)';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Home club selector box
    this._drawClubCard(ctx, x + 16, y + 16, 206, 76, 'YOU (HOME)', state.homeClub, 'cycle-home');
    // Away club selector box
    this._drawClubCard(ctx, x + 232, y + 16, 206, 76, 'CPU (AWAY)', state.awayClub, 'cycle-away');

    // Difficulty & Match Length toggles
    const diff = DIFFICULTIES[state.difficultyIdx];
    const len = MATCH_LENGTHS[state.lengthIdx];
    this._drawOptionPill(ctx, x + 452, y + 16, 132, 34, 'DIFFICULTY', diff.label, 'cycle-difficulty');
    this._drawOptionPill(ctx, x + 452, y + 58, 132, 34, 'DURATION', len.label, 'cycle-length');

    // Big golden KICK OFF CTA button
    const kx = x + 596;
    const ky = y + 16;
    const kw = 128;
    const kh = 76;
    this._registerHit('start-match', kx, ky, kw, kh);
    const btnGrad = ctx.createLinearGradient(kx, ky, kx, ky + kh);
    btnGrad.addColorStop(0, '#fde047');
    btnGrad.addColorStop(1, '#eab308');
    ctx.fillStyle = btnGrad;
    ctx.beginPath();
    ctx.roundRect(kx, ky, kw, kh, 12);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 18px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillStyle = '#0f172a';
    ctx.fillText('KICK OFF', kx + kw * 0.5, ky + 32);
    ctx.font = '800 10.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillStyle = '#334155';
    ctx.fillText('PRESS ENTER', kx + kw * 0.5, ky + 54);

    // Bottom control hint ribbon inside pre-match console
    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.beginPath();
    ctx.roundRect(x + 16, y + 104, w - 32, 32, 8);
    ctx.fill();
    ctx.font = '700 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(
      'Click clubs to swap kits · WASD/Arrows Move · Mouse Aim · LMB/J Pass · Hold RMB/K Shoot · Shift Sprint · Space Tackle/Lob',
      x + w * 0.5,
      y + 120.5,
    );
    ctx.restore();
  }

  _drawClubCard(ctx, x, y, w, h, subtitle, club, hitId) {
    this._registerHit(hitId, x, y, w, h);
    ctx.fillStyle = 'rgba(30, 41, 59, 0.85)';
    ctx.strokeStyle = club.primary;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.stroke();

    const crest = getAsset(club.crestKey);
    if (crest) ctx.drawImage(crest, x + 10, y + 16, 44, 44);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = '800 9.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(subtitle + '  ▸', x + 62, y + 20);

    ctx.font = '800 15px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(club.name, x + 62, y + 40);

    ctx.font = '600 10px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(club.motto, x + 62, y + 58);
  }

  _drawOptionPill(ctx, x, y, w, h, label, value, hitId) {
    this._registerHit(hitId, x, y, w, h);
    ctx.fillStyle = 'rgba(30, 41, 59, 0.90)';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = '800 8.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(label, x + 10, y + 11);
    ctx.font = '800 12.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillStyle = '#facc15';
    ctx.fillText(value + ' ↻', x + 10, y + 24);
  }

  drawGoalBanner(ctx, goalEvent, timer) {
    if (!goalEvent) return;
    const club = goalEvent.club;
    const slide = Math.min(1, (3.4 - timer) / 0.32);
    const ease = 1 - Math.pow(1 - slide, 3);

    const w = 520;
    const h = 88;
    const x = (VIEW.width - w) * 0.5;
    const y = VIEW.height - 156 + (1 - ease) * 44;

    ctx.save();
    ctx.globalAlpha = Math.min(1, timer * 2.2);
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 24;
    ctx.fillStyle = 'rgba(13, 20, 34, 0.94)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 14);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Vibrant club stripe banner
    ctx.fillStyle = club.primary;
    ctx.beginPath();
    ctx.roundRect(x, y, 168, h, [14, 0, 0, 14]);
    ctx.fill();

    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 14);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 36px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('GOAL!', x + 84, y + 46);

    const crest = getAsset(club.crestKey);
    if (crest) ctx.drawImage(crest, x + 184, y + 18, 52, 52);

    ctx.textAlign = 'left';
    ctx.font = '900 22px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(`#${goalEvent.number} ${goalEvent.scorer}`, x + 248, y + 34);

    ctx.font = '700 13px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillStyle = '#facc15';
    ctx.fillText(`${club.name.toUpperCase()}  ·  ${goalEvent.minute}'`, x + 248, y + 58);
    ctx.restore();
  }

  drawPhaseNotice(ctx, title, subtitle) {
    const w = 390;
    const h = 72;
    const x = (VIEW.width - w) * 0.5;
    const y = (VIEW.height - h) * 0.5 - 12;
    ctx.save();
    ctx.fillStyle = 'rgba(13, 20, 34, 0.92)';
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 12);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 24px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillStyle = '#facc15';
    ctx.fillText(title, x + w * 0.5, y + 28);
    ctx.font = '700 12px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(subtitle, x + w * 0.5, y + 52);
    ctx.restore();
  }

  drawCallout(ctx, callout) {
    if (!callout || callout.timer <= 0) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, callout.timer * 2.5);
    ctx.font = '900 14px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    const tw = ctx.measureText(callout.text).width + 26;
    const x = (VIEW.width - tw) * 0.5;
    const y = 74;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.strokeStyle = callout.color ?? '#facc15';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(x, y, tw, 28, 14);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = callout.color ?? '#facc15';
    ctx.fillText(callout.text, VIEW.width * 0.5, y + 14.5);
    ctx.restore();
  }
}

export { CLUBS };
