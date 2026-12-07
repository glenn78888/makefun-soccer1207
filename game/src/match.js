// Complete Pitchline match state machine: kickoff, playing, goal celebration, halftime,
// fulltime, collisions, saves, live stats, and deterministic screenshot staging.

import { CLUBS, DIFFICULTIES, MATCH_LENGTHS, PHYSICS, PITCH } from './constants.js';
import { Ball } from './ball.js';
import { createTeamRoster } from './players.js';
import { findBestPassTarget, updateTeamAI } from './ai.js';
import { PitchRenderer } from './pitch.js';
import { HudRenderer } from './hud.js';
import { ResultScreen } from './result-screen.js';

export class MatchEngine {
  constructor({ rng, sound, input, onStatus }) {
    this.rng = rng;
    this.sound = sound;
    this.input = input;
    this.onStatus = onStatus ?? (() => {});

    this.homeClubIdx = 0; // Solaris City
    this.awayClubIdx = 1; // Harbor Athletic
    this.difficultyIdx = 1; // Derby
    this.lengthIdx = 1; // 2m Match (120 real seconds -> 90 game minutes)

    this.pitch = new PitchRenderer(rng);
    this.hud = new HudRenderer();
    this.resultScreen = new ResultScreen();
    this.ball = new Ball();

    this.phase = 'menu'; // menu | playing | goal | halftime | fulltime | paused
    this.half = 1;
    this.matchClockSec = 0; // 0..5400 (00:00 to 90:00)
    this.score = { home: 0, away: 0 };
    this.stats = this._emptyStats();
    this.homeAttackDir = 1;

    this.homePlayers = [];
    this.awayPlayers = [];
    this.controlledPlayer = null;
    this.passTarget = null;
    this.pendingPassReceiver = null;

    this.phaseTimer = 0;
    this.goalEvent = null;
    this.callout = null;
    this.shakeTime = 0;
    this.shakeMag = 0;
    this.time = 0;

    this._rebuildTeams('home');
  }

  _emptyStats() {
    return {
      possession: { home: 0, away: 0 },
      shots: { home: 0, away: 0 },
      onTarget: { home: 0, away: 0 },
      passes: { home: 0, away: 0 },
      passesCompleted: { home: 0, away: 0 },
      tackles: { home: 0, away: 0 },
      saves: { home: 0, away: 0 },
      goalLog: [],
    };
  }

  get homeClub() {
    return CLUBS[this.homeClubIdx];
  }

  get awayClub() {
    return CLUBS[this.awayClubIdx];
  }

  get difficulty() {
    return DIFFICULTIES[this.difficultyIdx];
  }

  get matchLength() {
    return MATCH_LENGTHS[this.lengthIdx];
  }

  get allPlayers() {
    return [...this.homePlayers, ...this.awayPlayers];
  }

  _rebuildTeams(kickoffTeam = 'home') {
    this.homePlayers = createTeamRoster('home', this.homeClub, this.homeAttackDir);
    this.awayPlayers = createTeamRoster('away', this.awayClub, -this.homeAttackDir);
    this._resetKickoffPositions(kickoffTeam);
  }

  _resetKickoffPositions(kickoffTeam = 'home') {
    this.ball.reset(PITCH.cx, PITCH.cy);
    for (const p of this.homePlayers) {
      p.attackDir = this.homeAttackDir;
      p.placeAtKickoff(kickoffTeam === 'home');
    }
    for (const p of this.awayPlayers) {
      p.attackDir = -this.homeAttackDir;
      p.placeAtKickoff(kickoffTeam === 'away');
    }
    this.controlledPlayer = this.homePlayers[4]; // Striker starts active
    this.pendingPassReceiver = null;
  }

  startMatch() {
    this.sound.unlock();
    this.score = { home: 0, away: 0 };
    this.stats = this._emptyStats();
    this.half = 1;
    this.matchClockSec = 0;
    this.homeAttackDir = 1;
    this.goalEvent = null;
    this.phase = 'playing';
    this._rebuildTeams('home');
    this.sound.playWhistle('kickoff');
    this._showCallout('KICK OFF!', '#4ade80', 1.5);
    this.onStatus(`Match started: ${this.homeClub.name} vs ${this.awayClub.name}`);
  }

  returnToMenu() {
    this.phase = 'menu';
    this.half = 1;
    this.matchClockSec = 0;
    this.score = { home: 0, away: 0 };
    this.stats = this._emptyStats();
    this.homeAttackDir = 1;
    this.goalEvent = null;
    this._rebuildTeams('home');
    this.onStatus('Pre-match menu');
  }

  _showCallout(text, color = '#facc15', duration = 1.4) {
    this.callout = { text, color, timer: duration };
  }

  _triggerShake(mag = 6, duration = 0.22) {
    this.shakeMag = Math.max(this.shakeMag, mag);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  handleUiHit(hitId) {
    if (!hitId) return false;
    this.sound.unlock();
    this.sound.playUiClick();

    if (hitId === 'toggle-mute') {
      this.sound.toggleMute();
      return true;
    }
    if (hitId === 'toggle-pause') {
      if (this.phase === 'playing') this.phase = 'paused';
      else if (this.phase === 'paused') this.phase = 'playing';
      return true;
    }
    if (hitId === 'cycle-home') {
      this.homeClubIdx = (this.homeClubIdx + 1) % CLUBS.length;
      if (this.homeClubIdx === this.awayClubIdx) {
        this.homeClubIdx = (this.homeClubIdx + 1) % CLUBS.length;
      }
      this._rebuildTeams('home');
      return true;
    }
    if (hitId === 'cycle-away') {
      this.awayClubIdx = (this.awayClubIdx + 1) % CLUBS.length;
      if (this.awayClubIdx === this.homeClubIdx) {
        this.awayClubIdx = (this.awayClubIdx + 1) % CLUBS.length;
      }
      this._rebuildTeams('home');
      return true;
    }
    if (hitId === 'cycle-difficulty') {
      this.difficultyIdx = (this.difficultyIdx + 1) % DIFFICULTIES.length;
      return true;
    }
    if (hitId === 'cycle-length') {
      this.lengthIdx = (this.lengthIdx + 1) % MATCH_LENGTHS.length;
      return true;
    }
    if (hitId === 'start-match' || hitId === 'rematch') {
      this.startMatch();
      return true;
    }
    if (hitId === 'back-menu') {
      this.returnToMenu();
      return true;
    }
    return false;
  }

  update(dt) {
    this.time += dt;
    this.pitch.update(dt);
    if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);
    if (this.callout && this.callout.timer > 0) this.callout.timer -= dt;

    // Handle pointer clicks on HUD or ResultScreen first
    const clicks = this.input.consumeClicks();
    let uiConsumedClick = false;
    for (const pt of clicks) {
      if (this.phase === 'fulltime') {
        const resHit = this.resultScreen.hitTest(pt.x, pt.y);
        if (this.handleUiHit(resHit)) {
          uiConsumedClick = true;
          continue;
        }
      }
      const hudHit = this.hud.hitTest(pt.x, pt.y);
      if (this.handleUiHit(hudHit)) {
        uiConsumedClick = true;
      }
    }

    const actions = this.input.consumeActions();
    for (const act of actions) {
      if (act.type === 'mute') this.sound.toggleMute();
      if (act.type === 'pause') {
        if (this.phase === 'playing') this.phase = 'paused';
        else if (this.phase === 'paused') this.phase = 'playing';
      }
      if (act.type === 'confirm' && (this.phase === 'menu' || this.phase === 'fulltime')) {
        this.startMatch();
        return;
      }
    }

    if (this.phase === 'menu' || this.phase === 'paused' || this.phase === 'fulltime') {
      this.input.cancelCharge();
      return;
    }

    if (this.phase === 'halftime') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this.half = 2;
        this.matchClockSec = 2700;
        this.homeAttackDir = -1;
        this._resetKickoffPositions('away');
        this.phase = 'playing';
        this.sound.playWhistle('kickoff');
        this._showCallout('SECOND HALF!', '#4ade80', 1.4);
      }
      return;
    }

    if (this.phase === 'goal') {
      // Brief slow-motion impact window right after goal, then full celebration speed
      const simDt = this.phaseTimer > 2.85 ? dt * 0.32 : dt;
      this.ball.update(simDt);
      for (const p of this.allPlayers) {
        if (this.goalEvent && p.team === this.goalEvent.team) {
          // Scoring squad runs jubilantly toward the center/touchline
          const tx = PITCH.cx + (p.number - 6) * 28;
          const ty = PITCH.top + 88;
          p.applyMove(tx - p.x, ty - p.y, false, false, dt, 0.72);
        } else {
          p.applyMove(0, 0, false, false, dt, 0.4);
        }
      }
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        const concedingTeam = this.goalEvent?.team === 'home' ? 'away' : 'home';
        this.goalEvent = null;
        this._resetKickoffPositions(concedingTeam);
        this.phase = 'playing';
        this.sound.playWhistle('kickoff');
      }
      return;
    }

    // Active playing phase
    this._updatePlaying(dt, actions, uiConsumedClick);
  }

  _updatePlaying(dt, actions, uiConsumedClick) {
    // Advance compressed match clock (5400 game seconds across matchLength.realSeconds)
    const clockScale = 5400 / this.matchLength.realSeconds;
    this.matchClockSec += dt * clockScale;

    if (this.half === 1 && this.matchClockSec >= 2700) {
      this.matchClockSec = 2700;
      this.phase = 'halftime';
      this.phaseTimer = 2.4;
      this.input.cancelCharge();
      this.sound.playWhistle('halftime');
      this.onStatus(`Half time: ${this.homeClub.code} ${this.score.home} - ${this.score.away} ${this.awayClub.code}`);
      return;
    }
    if (this.half === 2 && this.matchClockSec >= 5400) {
      this.matchClockSec = 5400;
      this.phase = 'fulltime';
      this.input.cancelCharge();
      this.ball.owner = null;
      this.sound.playWhistle('fulltime');
      this.onStatus(`Full time: ${this.homeClub.name} ${this.score.home} - ${this.score.away} ${this.awayClub.name}`);
      return;
    }

    // Track possession stats
    if (this.ball.owner) {
      this.stats.possession[this.ball.owner.team] += dt;
    }

    // Auto-switch to human player who has the ball
    if (this.ball.owner && this.ball.owner.team === 'home') {
      this.controlledPlayer = this.ball.owner;
    }

    const controlled = this.controlledPlayer;
    const controlsBall = this.ball.owner === controlled;
    this.input.update(dt, controlsBall);

    const aimAngle = this.input.getAimAngle(controlled);
    this.passTarget = controlsBall
      ? findBestPassTarget(controlled, this.homePlayers, this.awayPlayers, aimAngle, 0.95)
      : null;

    // Process human actions
    for (const act of actions) {
      if (act.fromMouse && uiConsumedClick) continue;

      if (act.type === 'switch') {
        this._switchToNearestHomeDefender();
      } else if (act.type === 'passOrSwitch') {
        if (controlsBall) {
          this._executeHumanPass(controlled, aimAngle, false);
        } else {
          this._switchToNearestHomeDefender();
        }
      } else if (act.type === 'lob') {
        if (controlsBall) {
          this._executeHumanPass(controlled, aimAngle, true);
        }
      } else if (act.type === 'lobOrTackle') {
        if (controlsBall) {
          this._executeHumanPass(controlled, aimAngle, true);
        } else {
          this._attemptTackle(controlled, Math.cos(aimAngle), Math.sin(aimAngle));
        }
      } else if (act.type === 'shootStartOrTackle') {
        if (!controlsBall) {
          this.input.cancelCharge();
          this._attemptTackle(controlled, Math.cos(aimAngle), Math.sin(aimAngle));
        }
      } else if (act.type === 'shootRelease') {
        if (controlsBall) {
          this._executeShoot(controlled, aimAngle, act.charge);
        }
      }
    }

    // Move human-controlled player
    const mv = this.input.getMoveVector();
    const sprinting = this.input.isSprinting();
    controlled.applyMove(mv.x, mv.y, sprinting, controlsBall, dt, 1.02);
    if (sprinting && (mv.x !== 0 || mv.y !== 0) && this.rng() < dt * 7) {
      this.pitch.spawnTurfDust(controlled.x, controlled.y + 8, 1, 'rgba(218, 224, 194, 0.55)');
    }

    // AI callbacks shared by both teams
    const aiActions = {
      pass: (p, ang, power) => this._executePass(p, ang, power, false),
      lobPass: (p, ang) => this._executePass(p, ang, 0.72, true),
      shoot: (p, ang, power) => this._executeShoot(p, ang, power),
      attemptTackle: (p, dx, dy) => this._attemptTackle(p, dx, dy),
    };

    // Update human's 4 AI teammates + all 5 CPU opponents
    updateTeamAI({
      teamPlayers: this.homePlayers,
      opponents: this.awayPlayers,
      ball: this.ball,
      controlledPlayer: this.controlledPlayer,
      difficulty: this.difficulty,
      dt,
      rng: this.rng,
      actions: aiActions,
    });
    updateTeamAI({
      teamPlayers: this.awayPlayers,
      opponents: this.homePlayers,
      ball: this.ball,
      controlledPlayer: null,
      difficulty: this.difficulty,
      dt,
      rng: this.rng,
      actions: aiActions,
    });

    // Separate overlapping players gently
    this._separatePlayers();

    // Update 2.5D ball physics
    this.ball.update(dt, {
      onGoal: (side, impactY) => this._onGoalScored(side, impactY),
      onPost: (px, py) => {
        this.sound.playPostClang();
        this._triggerShake(7, 0.2);
        this.pitch.spawnTurfDust(px, py, 10, 'rgba(255, 250, 210, 0.9)');
        this._showCallout('OFF THE WOODWORK!', '#f8fafc', 1.3);
      },
      onBounce: (bx, by, impactVz) => {
        if (impactVz > 120) this.pitch.spawnTurfDust(bx, by, 3);
      },
    });

    if (this.phase !== 'playing') return;

    // Resolve tackles, interceptions, goalkeeper saves, and loose-ball pickups
    this._resolveBallInteractions();

    // Modulate ambient stadium crowd intensity based on attacking danger
    const distLeft = Math.abs(this.ball.x - PITCH.left);
    const distRight = Math.abs(this.ball.x - PITCH.right);
    const danger = 1 - Math.min(distLeft, distRight) / (PITCH.width * 0.5);
    this.sound.setCrowdIntensity(0.2 + danger * 0.6);
  }

  _switchToNearestHomeDefender() {
    let best = null;
    let bestD = Infinity;
    for (const p of this.homePlayers) {
      if (p === this.controlledPlayer || p.role === 'GK') continue;
      const d = Math.hypot(p.x - this.ball.x, p.y - this.ball.y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    if (best) this.controlledPlayer = best;
  }

  _executeHumanPass(player, aimAngle, isLob) {
    let angle = aimAngle;
    let power = 0.55;
    const target = this.passTarget;
    if (target) {
      const leadX = target.x + target.vx * 0.22;
      const leadY = target.y + target.vy * 0.22;
      angle = Math.atan2(leadY - player.y, leadX - player.x);
      power = Math.max(0.38, Math.min(0.95, Math.hypot(leadX - player.x, leadY - player.y) / 360));
      this.pendingPassReceiver = target;
    }
    this._executePass(player, angle, power, isLob);
    if (target && target.role !== 'GK') {
      this.controlledPlayer = target;
    }
  }

  _executePass(player, angle, power = 0.55, isLob = false) {
    this.stats.passes[player.team]++;
    player.facing = angle;
    player.kickAnim = 1.0;

    const speed = isLob
      ? PHYSICS.lobSpeed * (0.85 + power * 0.25)
      : PHYSICS.passSpeedMin + (PHYSICS.passSpeedMax - PHYSICS.passSpeedMin) * power * player.passStat;
    const vz = isLob ? PHYSICS.lobVz : 28 + power * 42;
    this.ball.kick(player, Math.cos(angle) * speed, Math.sin(angle) * speed, vz, 0, isLob ? 'lob' : 'pass');
    this.sound.playKick(isLob ? 0.65 : 0.42);
    this.pitch.spawnTurfDust(this.ball.x, this.ball.y, 4);
  }

  _executeShoot(player, angle, charge = 0.7) {
    const p = Math.max(0.15, Math.min(1, charge));
    this.stats.shots[player.team]++;

    // Check if shot trajectory is heading on target toward opponent's goal mouth
    const targetGoalX = player.attackDir > 0 ? PITCH.right : PITCH.left;
    const cosA = Math.cos(angle);
    if (cosA * player.attackDir > 0.2) {
      const t = (targetGoalX - player.x) / cosA;
      const projY = player.y + Math.sin(angle) * t;
      if (projY >= PITCH.goalTop - 6 && projY <= PITCH.goalBottom + 6) {
        this.stats.onTarget[player.team]++;
      }
    }

    player.facing = angle;
    player.kickAnim = 1.0;
    const speed =
      (PHYSICS.shotSpeedMin + (PHYSICS.shotSpeedMax - PHYSICS.shotSpeedMin) * p) * player.shotStat;
    const vz = PHYSICS.shotVzMin + (PHYSICS.shotVzMax - PHYSICS.shotVzMin) * (p * 0.85);
    // Subtle natural outside-of-boot curl toward goal center
    const spin = (PITCH.cy - player.y) > 0 ? 0.35 * p : -0.35 * p;

    this.ball.kick(player, Math.cos(angle) * speed, Math.sin(angle) * speed, vz, spin, 'shot');
    this.sound.playKick(0.85 + p * 0.15);
    this.pitch.spawnTurfDust(this.ball.x, this.ball.y, 7);
    if (p > 0.72) this._triggerShake(4, 0.14);
  }

  _attemptTackle(player, dirX, dirY) {
    if (!player.startTackle(dirX, dirY)) return;
    this.sound.playTackle();
    this.pitch.spawnTurfDust(player.x, player.y + 6, 8);
  }

  _separatePlayers() {
    const players = this.allPlayers;
    const minDist = PHYSICS.playerRadius * 2.05;
    for (let i = 0; i < players.length; i++) {
      for (let j = i + 1; j < players.length; j++) {
        const a = players[i];
        const b = players[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d > 0.01 && d < minDist) {
          const push = (minDist - d) * 0.45;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
        }
      }
    }
  }

  _resolveBallInteractions() {
    const players = this.allPlayers;
    const ball = this.ball;

    // 1. Active tackling dispossession check
    if (ball.owner) {
      const carrier = ball.owner;
      for (const p of players) {
        if (p.team === carrier.team || p.stunTimer > 0) continue;
        const d = Math.hypot(p.x - carrier.x, p.y - carrier.y);
        const reach = p.tackleTimer > 0 ? PHYSICS.playerRadius * 2.25 : PHYSICS.playerRadius * 1.75;
        if (d < reach && (p.tackleTimer > 0 || (p.role === 'GK' && d < PHYSICS.playerRadius * 1.9))) {
          carrier.stunTimer = 0.48;
          ball.owner = p;
          this.stats.tackles[p.team]++;
          this.sound.playTackle();
          this.pitch.spawnTurfDust(carrier.x, carrier.y, 9);
          this._triggerShake(3.5, 0.12);
          if (p.team === 'home') {
            this.controlledPlayer = p;
            this._showCallout('CLEAN TACKLE!', '#4ade80', 1.0);
          }
          return;
        }
      }
      return;
    }

    // 2. Loose/airborne ball interception, reception, or goalkeeper save
    const maxPickupZ = 34;
    for (const p of players) {
      if (p.stunTimer > 0) continue;
      if (p === ball.lastKicker && ball.kickGrace > 0) continue;

      const isFriendlyPass = ball.lastTeam === p.team && ball.lastKickType !== 'shot';
      const reach = p.role === 'GK' && p.diveTimer > 0
        ? PHYSICS.playerRadius + PHYSICS.ballRadius + 16
        : PHYSICS.playerRadius + PHYSICS.ballRadius + (isFriendlyPass ? 9 : 5);
      const dist = Math.hypot(p.x - ball.x, p.y - ball.y);
      const heightLimit = p.role === 'GK' ? PITCH.goalHeight + 4 : maxPickupZ;

      if (dist <= reach && ball.z <= heightLimit) {
        // Goalkeeper shot save!
        if (p.role === 'GK' && ball.lastTeam && ball.lastTeam !== p.team && ball.speed2D() > 340) {
          this.stats.saves[p.team]++;
          this.sound.playSave();
          this._showCallout(`GREAT SAVE BY ${p.name.toUpperCase()}!`, '#38bdf8', 1.4);
          this._triggerShake(4, 0.14);
          if (ball.speed2D() > 680) {
            // Parry powerful rocket outward!
            const deflectDir = p.attackDir;
            const outAngle = (deflectDir > 0 ? 0 : Math.PI) + (p.y < ball.y ? 0.55 : -0.55);
            ball.kick(p, Math.cos(outAngle) * 320, Math.sin(outAngle) * 320, 95, 0, 'parry');
          } else {
            ball.owner = p;
            p.aiDecisionTimer = 0.55;
          }
          return;
        }

        // Complete a teammate pass cleanly
        if (ball.lastTeam === p.team && ball.lastKicker && ball.lastKicker !== p && ball.lastKickType !== 'shot') {
          this.stats.passesCompleted[p.team]++;
        }

        ball.owner = p;
        ball.z = 0;
        p.aiDecisionTimer = 0.25;
        if (p.team === 'home') {
          this.controlledPlayer = p;
        }
        return;
      }
    }
  }

  _onGoalScored(goalSide, impactY) {
    // Determine which team attacks into goalSide ('left' or 'right')
    const homeScores = (goalSide === 'right' && this.homeAttackDir > 0) || (goalSide === 'left' && this.homeAttackDir < 0);
    const scoringTeam = homeScores ? 'home' : 'away';
    const club = homeScores ? this.homeClub : this.awayClub;

    this.score[scoringTeam]++;
    const scorerPlayer =
      this.ball.lastKicker && this.ball.lastKicker.team === scoringTeam
        ? this.ball.lastKicker
        : (homeScores ? this.homePlayers[4] : this.awayPlayers[4]);

    const minute = Math.max(1, Math.min(90, Math.ceil(this.matchClockSec / 60)));
    const event = {
      team: scoringTeam,
      club,
      scorer: scorerPlayer.name,
      number: scorerPlayer.number,
      minute,
    };
    this.stats.goalLog.push(event);
    this.goalEvent = event;
    this.phase = 'goal';
    this.phaseTimer = 3.4;

    this.input.cancelCharge();
    this.pitch.triggerGoalCelebration(goalSide, club, impactY);
    this.sound.playGoalFanfare();
    this._triggerShake(10, 0.35);
    this.onStatus(`GOAL! ${scorerPlayer.name} (${minute}') — ${this.homeClub.code} ${this.score.home} - ${this.score.away} ${this.awayClub.code}`);
  }

  // Deterministic live-engine staging for ?shot=kickoff|play|goal|result&seed=N
  configureShot(shotName) {
    if (shotName === 'kickoff') {
      this.returnToMenu();
      return;
    }

    if (shotName === 'play') {
      this.startMatch();
      this.matchClockSec = 34 * 60 + 18;
      this.score = { home: 1, away: 1 };
      this.stats.possession = { home: 54, away: 46 };
      this.stats.shots = { home: 5, away: 4 };
      this.stats.onTarget = { home: 3, away: 2 };
      this.stats.passesCompleted = { home: 18, away: 15 };
      this.stats.tackles = { home: 4, away: 5 };

      // Position home (Solaris) attacking right in fluid passing triangle + shot flight
      const hp = this.homePlayers;
      hp[0].x = PITCH.left + 38; hp[0].y = PITCH.cy + 8; hp[0].facing = 0;
      hp[1].x = PITCH.cx - 125; hp[1].y = PITCH.cy + 44; hp[1].facing = -0.15;
      hp[2].x = PITCH.cx + 55; hp[2].y = PITCH.cy + 132; hp[2].facing = -0.35;
      hp[3].x = PITCH.cx + 215; hp[3].y = PITCH.cy - 128; hp[3].facing = 0.25;
      hp[4].x = PITCH.cx + 245; hp[4].y = PITCH.cy + 28; hp[4].facing = -0.22;
      hp[4].kickAnim = 0.9;
      hp[4].stamina = 68;
      this.controlledPlayer = hp[4];
      this.passTarget = hp[3];

      // Position away (Harbor) defending/pressing & GK diving toward lofted top-corner shot
      const ap = this.awayPlayers;
      ap[0].x = PITCH.right - 36; ap[0].y = PITCH.cy - 18; ap[0].facing = Math.PI;
      ap[0].diveTimer = 0.28; ap[0].diveDirY = -1;
      ap[1].x = PITCH.cx + 315; ap[1].y = PITCH.cy + 48; ap[1].facing = Math.PI - 0.3;
      ap[1].tackleTimer = 0.14; ap[1].tackleDirX = -0.9; ap[1].tackleDirY = -0.3;
      ap[2].x = PITCH.cx + 150; ap[2].y = PITCH.cy + 108; ap[2].facing = Math.PI * 0.85;
      ap[3].x = PITCH.cx + 145; ap[3].y = PITCH.cy - 98; ap[3].facing = 0.6;
      ap[4].x = PITCH.cx - 55; ap[4].y = PITCH.cy - 36; ap[4].facing = 0.1;

      // Ball soaring mid-air toward the top corner with luminous golden trail!
      this.ball.owner = null;
      this.ball.lastKickType = 'shot';
      this.ball.x = PITCH.right - 148;
      this.ball.y = PITCH.cy - 38;
      this.ball.z = 34;
      this.ball.vx = 680;
      this.ball.vy = -140;
      this.ball.trail = [];
      for (let i = 15; i >= 0; i--) {
        const frac = i / 15;
        this.ball.trail.push({
          x: this.ball.x - frac * 145,
          y: this.ball.y + frac * 62,
          z: Math.max(2, this.ball.z - frac * 26 + Math.sin(frac * Math.PI) * 10),
          shot: true,
        });
      }
      this.pitch.spawnTurfDust(hp[4].x, hp[4].y + 8, 7);
      this.input.mouse.active = true;
      this.input.mouse.x = PITCH.right - 40;
      this.input.mouse.y = PITCH.cy - 48;
      this.callout = { text: 'CURLED STRIKE!', color: '#facc15', timer: 1.2 };
      return;
    }

    if (shotName === 'goal') {
      this.startMatch();
      this.half = 2;
      this.matchClockSec = 67 * 60 + 42;
      this.homeAttackDir = 1;
      this.score = { home: 1, away: 1 };
      this._rebuildTeams('home');

      const hp = this.homePlayers;
      hp[0].x = PITCH.left + 44; hp[0].y = PITCH.cy; hp[0].facing = 0;
      hp[1].x = PITCH.cx - 80; hp[1].y = PITCH.cy + 30; hp[1].facing = 0;
      hp[2].x = PITCH.cx + 120; hp[2].y = PITCH.cy + 115; hp[2].facing = -0.4;
      hp[3].x = PITCH.cx + 260; hp[3].y = PITCH.cy - 105; hp[3].facing = 0.6;
      hp[4].x = PITCH.right - 175; hp[4].y = PITCH.cy - 44; hp[4].facing = -1.2;
      this.controlledPlayer = hp[4];

      const ap = this.awayPlayers;
      ap[0].x = PITCH.right - 26; ap[0].y = PITCH.cy + 32; ap[0].facing = -2.2;
      ap[1].x = PITCH.right - 110; ap[1].y = PITCH.cy + 65; ap[1].facing = 0.1;
      ap[2].x = PITCH.cx + 185; ap[2].y = PITCH.cy + 85; ap[2].facing = 0.0;
      ap[3].x = PITCH.cx + 150; ap[3].y = PITCH.cy - 72; ap[3].facing = 0.2;
      ap[4].x = PITCH.cx - 25; ap[4].y = PITCH.cy - 22; ap[4].facing = 0.0;

      // Ball nestled inside the right goal net with active net ripple & confetti!
      this.ball.owner = null;
      this.ball.lastKicker = hp[4];
      this.ball.lastTeam = 'home';
      this.ball.lastKickType = 'shot';
      this.ball.x = PITCH.right + 22;
      this.ball.y = PITCH.cy - 26;
      this.ball.z = 8;
      this.ball.inGoal = 'right';
      this.ball.trail = [];
      for (let i = 14; i >= 0; i--) {
        const f = i / 14;
        this.ball.trail.push({
          x: this.ball.x - f * 175,
          y: this.ball.y + f * 30,
          z: Math.max(4, 18 - f * 10),
          shot: true,
        });
      }
      this._onGoalScored('right', this.ball.y);
      this.phaseTimer = 2.6;
      this.pitch.update(0.38);
      this.time = 1.25;
      return;
    }

    if (shotName === 'result') {
      this.startMatch();
      this.half = 2;
      this.matchClockSec = 5400;
      this.score = { home: 3, away: 2 };
      this.stats = {
        possession: { home: 67, away: 53 },
        shots: { home: 11, away: 8 },
        onTarget: { home: 7, away: 5 },
        passes: { home: 48, away: 41 },
        passesCompleted: { home: 42, away: 35 },
        tackles: { home: 9, away: 11 },
        saves: { home: 3, away: 4 },
        goalLog: [
          { minute: 14, team: 'home', scorer: 'E. Lindholm', number: 9 },
          { minute: 29, team: 'away', scorer: 'C. Morales', number: 10 },
          { minute: 53, team: 'home', scorer: 'K. Sato', number: 7 },
          { minute: 71, team: 'away', scorer: 'N. Perera', number: 11 },
          { minute: 84, team: 'home', scorer: 'E. Lindholm', number: 9 },
        ],
      };
      this.phase = 'fulltime';
      // Spread both teams and the match ball cleanly outside the translucent result card
      const hp = this.homePlayers;
      hp[0].x = PITCH.left + 52; hp[0].y = PITCH.cy; hp[0].facing = 0;
      hp[1].x = PITCH.left + 138; hp[1].y = PITCH.cy - 122; hp[1].facing = 0.2;
      hp[2].x = PITCH.left + 148; hp[2].y = PITCH.cy + 128; hp[2].facing = -0.25;
      hp[3].x = PITCH.left + 206; hp[3].y = PITCH.cy - 54; hp[3].facing = 0.1;
      hp[4].x = PITCH.left + 204; hp[4].y = PITCH.cy + 48; hp[4].facing = -0.1;
      const ap = this.awayPlayers;
      ap[0].x = PITCH.right - 52; ap[0].y = PITCH.cy; ap[0].facing = Math.PI;
      ap[1].x = PITCH.right - 138; ap[1].y = PITCH.cy + 122; ap[1].facing = Math.PI - 0.2;
      ap[2].x = PITCH.right - 148; ap[2].y = PITCH.cy - 128; ap[2].facing = Math.PI + 0.25;
      ap[3].x = PITCH.right - 206; ap[3].y = PITCH.cy + 54; ap[3].facing = Math.PI - 0.1;
      ap[4].x = PITCH.right - 204; ap[4].y = PITCH.cy - 48; ap[4].facing = Math.PI + 0.1;
      this.ball.reset(PITCH.left + 236, PITCH.cy + 6);
      this.pitch.triggerGoalCelebration('right', this.homeClub, PITCH.cy);
      this.pitch.update(0.35);
    }
  }

  render(ctx) {
    this.hud.clearHits();

    ctx.save();
    if (this.shakeTime > 0) {
      const s = this.shakeMag * (this.shakeTime / 0.35);
      ctx.translate((this.rng() - 0.5) * s * 2, (this.rng() - 0.5) * s * 2);
    }

    // 1. Stadium stands, hoardings, illustrated turf, markings, goal back meshes
    this.pitch.drawBase(ctx, this.homeClub, this.awayClub);

    // 2. Depth-sorted players (by Y coordinate for clean 2.5D overlap)
    const players = this.allPlayers.sort((a, b) => a.y - b.y);
    const controlled = this.controlledPlayer;
    const aimAngle = controlled ? this.input.getAimAngle(controlled) : 0;

    for (const p of players) {
      const isCtrl = this.phase === 'playing' && p === controlled;
      const isTarget = this.phase === 'playing' && p === this.passTarget;
      const celebrating =
        (this.phase === 'goal' && this.goalEvent && p.team === this.goalEvent.team) ||
        (this.phase === 'fulltime' &&
          ((this.score.home > this.score.away && p.team === 'home') ||
            (this.score.away > this.score.home && p.team === 'away')));

      p.draw(ctx, {
        isControlled: isCtrl,
        isPassTarget: isTarget,
        aimAngle,
        shotCharge: isCtrl ? this.input.shotCharge : 0,
        celebrating,
        time: this.time,
      });
    }

    // 3. 2.5D Ball with flight trail & height-scaled shadow
    this.ball.draw(ctx);

    // 4. Goal frames, posts, crossbars, stadium flashes & confetti
    this.pitch.drawForeground(ctx);
    ctx.restore();

    // 5. Broadcast HUD overlays
    const hudState = {
      homeClub: this.homeClub,
      awayClub: this.awayClub,
      score: this.score,
      matchClockSec: this.matchClockSec,
      half: this.half,
      phase: this.phase,
      muted: this.sound.muted,
      controlledPlayer: this.controlledPlayer,
      difficultyIdx: this.difficultyIdx,
      lengthIdx: this.lengthIdx,
      stats: this.stats,
    };

    this.hud.drawScoreboard(ctx, hudState);

    if (this.phase === 'menu') {
      this.hud.drawKickoffMenu(ctx, hudState);
    } else if (this.phase === 'playing') {
      this.hud.drawMatchTelemetry(ctx, hudState);
      this.hud.drawCallout(ctx, this.callout);
    } else if (this.phase === 'goal') {
      this.hud.drawGoalBanner(ctx, this.goalEvent, this.phaseTimer);
    } else if (this.phase === 'halftime') {
      this.hud.drawPhaseNotice(ctx, 'HALF TIME', 'Switching ends · Second half coming up');
    } else if (this.phase === 'paused') {
      this.hud.drawMatchTelemetry(ctx, hudState);
      this.hud.drawPhaseNotice(ctx, 'MATCH PAUSED', 'Press P or Esc to resume');
    } else if (this.phase === 'fulltime') {
      this.resultScreen.draw(ctx, hudState);
    }
  }
}
