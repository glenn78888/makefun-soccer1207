// Translucent broadcast post-match result screen overlaid cleanly over the live pitch,
// preserving visibility of the pitch, goals, teams, ball, stadium, and top scoreboard + clock.

import { VIEW } from './constants.js';
import { getAsset } from './assets.js';

export class ResultScreen {
  constructor() {
    this.hitRegions = [];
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

  draw(ctx, state) {
    this.hitRegions = [];
    const w = 560;
    const h = 448;
    const x = (VIEW.width - w) * 0.5;
    const y = (VIEW.height - h) * 0.5 + 16;

    const { homeClub, awayClub, score, stats } = state;
    const totalPoss = Math.max(0.01, stats.possession.home + stats.possession.away);
    const homePoss = Math.round((stats.possession.home / totalPoss) * 100);
    const awayPoss = 100 - homePoss;

    let headline = 'FULL TIME · DRAW';
    let accent = '#facc15';
    if (score.home > score.away) {
      headline = `${homeClub.name.toUpperCase()} WIN!`;
      accent = homeClub.primary;
    } else if (score.away > score.home) {
      headline = `${awayClub.name.toUpperCase()} WIN!`;
      accent = awayClub.primary;
    }

    ctx.save();
    // Subtle localized drop shadow — pitch, both goals, players, ball, stands remain clearly visible!
    ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = 'rgba(11, 18, 32, 0.88)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 18);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    ctx.strokeStyle = 'rgba(244, 196, 78, 0.72)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Header banner strip
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.roundRect(x + 14, y + 14, w - 28, 36, 10);
    ctx.fill();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 16px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`FULL TIME  ·  ${headline}`, x + w * 0.5, y + 32.5);

    // Crests + big final score row
    const homeCrest = getAsset(homeClub.crestKey);
    const awayCrest = getAsset(awayClub.crestKey);
    if (homeCrest) ctx.drawImage(homeCrest, x + 52, y + 66, 56, 56);
    if (awayCrest) ctx.drawImage(awayCrest, x + w - 108, y + 66, 56, 56);

    ctx.font = '800 14px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(homeClub.name, x + 80, y + 134);
    ctx.fillText(awayClub.name, x + w - 80, y + 134);

    ctx.font = '900 44px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${score.home}  –  ${score.away}`, x + w * 0.5, y + 98);

    // Goal scorers summary line
    const scorerSummary = this._formatScorers(stats.goalLog);
    ctx.font = '700 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillStyle = '#facc15';
    ctx.fillText(scorerSummary, x + w * 0.5, y + 156);

    // Divider
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 28, y + 172);
    ctx.lineTo(x + w - 28, y + 172);
    ctx.stroke();

    // Match statistics comparison bars
    const rows = [
      { label: 'POSSESSION', hVal: `${homePoss}%`, aVal: `${awayPoss}%`, hNum: homePoss, aNum: awayPoss },
      { label: 'SHOTS', hVal: String(stats.shots.home), aVal: String(stats.shots.away), hNum: stats.shots.home, aNum: stats.shots.away },
      { label: 'ON TARGET', hVal: String(stats.onTarget.home), aVal: String(stats.onTarget.away), hNum: stats.onTarget.home, aNum: stats.onTarget.away },
      { label: 'PASSES', hVal: String(stats.passesCompleted.home), aVal: String(stats.passesCompleted.away), hNum: stats.passesCompleted.home, aNum: stats.passesCompleted.away },
      { label: 'TACKLES', hVal: String(stats.tackles.home), aVal: String(stats.tackles.away), hNum: stats.tackles.home, aNum: stats.tackles.away },
      { label: 'SAVES', hVal: String(stats.saves.home), aVal: String(stats.saves.away), hNum: stats.saves.home, aNum: stats.saves.away },
    ];

    let ry = y + 190;
    for (const row of rows) {
      this._drawStatRow(ctx, x + 36, ry, w - 72, row, homeClub.primary, awayClub.primary);
      ry += 31;
    }

    // Action buttons: REMATCH + CHANGE TEAMS
    const btnY = y + h - 62;
    this._drawActionButton(ctx, x + 64, btnY, 206, 44, 'REMATCH', '#facc15', '#0f172a', 'rematch');
    this._drawActionButton(ctx, x + w - 270, btnY, 206, 44, 'CHANGE TEAMS', '#1e293b', '#f8fafc', 'back-menu');
    ctx.restore();
  }

  _formatScorers(goalLog) {
    if (!goalLog || goalLog.length === 0) return 'Goalless tactical battle · Clean sheets all around';
    const parts = goalLog.slice(0, 5).map((g) => `${g.scorer} ${g.minute}'`);
    return '⚽ ' + parts.join('   ·   ');
  }

  _drawStatRow(ctx, x, y, w, row, homeCol, awayCol) {
    ctx.font = '800 13px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(row.hVal, x, y);

    ctx.textAlign = 'right';
    ctx.fillText(row.aVal, x + w, y);

    ctx.textAlign = 'center';
    ctx.font = '700 10.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(row.label, x + w * 0.5, y);

    const total = Math.max(1, row.hNum + row.aNum);
    const barY = y + 11;
    const barH = 6;
    const halfW = (w - 16) * 0.5;
    const midX = x + w * 0.5;

    ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
    ctx.beginPath();
    ctx.roundRect(x, barY, w, barH, 3);
    ctx.fill();

    const hw = Math.max(4, (row.hNum / total) * (w - 4));
    const aw = Math.max(4, (row.aNum / total) * (w - 4));
    if (row.hNum > 0 || row.aNum > 0) {
      ctx.fillStyle = homeCol;
      ctx.beginPath();
      ctx.roundRect(x, barY, Math.min(w, hw), barH, [3, 0, 0, 3]);
      ctx.fill();

      ctx.fillStyle = awayCol;
      ctx.beginPath();
      ctx.roundRect(x + w - Math.min(w, aw), barY, Math.min(w, aw), barH, [0, 3, 3, 0]);
      ctx.fill();
    } else {
      ctx.fillStyle = homeCol;
      ctx.fillRect(midX - halfW * 0.5, barY, halfW * 0.5, barH);
      ctx.fillStyle = awayCol;
      ctx.fillRect(midX, barY, halfW * 0.5, barH);
    }
  }

  _drawActionButton(ctx, x, y, w, h, label, bg, fg, id) {
    this.hitRegions.push({ id, x, y, w, h });
    ctx.fillStyle = bg;
    ctx.strokeStyle = bg === '#facc15' ? '#ffffff' : 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.stroke();

    ctx.font = '900 14px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = fg;
    ctx.fillText(label, x + w * 0.5, y + h * 0.5 + 0.5);
  }
}
