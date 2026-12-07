// Responsive desktop keyboard + mouse input manager for Pitchline.

import { VIEW } from './constants.js';

export class InputManager {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.mouse = { x: VIEW.width * 0.5, y: VIEW.height * 0.5, active: false };
    this.mouseDownLeft = false;
    this.mouseDownRight = false;

    this.chargingShot = false;
    this.shotCharge = 0;
    this.pendingActions = [];
    this.clicks = [];

    this._onKeyDown = (e) => this._handleKeyDown(e);
    this._onKeyUp = (e) => this._handleKeyUp(e);
    this._onMouseMove = (e) => this._handleMouseMove(e);
    this._onMouseDown = (e) => this._handleMouseDown(e);
    this._onMouseUp = (e) => this._handleMouseUp(e);
    this._onContextMenu = (e) => e.preventDefault();

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    canvas.addEventListener('mousemove', this._onMouseMove);
    canvas.addEventListener('mousedown', this._onMouseDown);
    window.addEventListener('mouseup', this._onMouseUp);
    canvas.addEventListener('contextmenu', this._onContextMenu);
  }

  _canvasPoint(e) {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = VIEW.width / Math.max(1, rect.width);
    const scaleY = VIEW.height / Math.max(1, rect.height);
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  }

  _handleKeyDown(e) {
    const code = e.code;
    if (
      [
        'ArrowUp',
        'ArrowDown',
        'ArrowLeft',
        'ArrowRight',
        'Space',
        'Tab',
      ].includes(code)
    ) {
      e.preventDefault();
    }
    const repeat = this.keys.has(code);
    this.keys.add(code);
    if (repeat) return;

    if (code === 'KeyJ') this.pendingActions.push({ type: 'passOrSwitch' });
    if (code === 'KeyE') this.pendingActions.push({ type: 'lob' });
    if (code === 'KeyQ' || code === 'Tab') this.pendingActions.push({ type: 'switch' });
    if (code === 'Space') this.pendingActions.push({ type: 'lobOrTackle' });
    if (code === 'KeyK') {
      this.chargingShot = true;
      this.shotCharge = 0.08;
      this.pendingActions.push({ type: 'shootStartOrTackle' });
    }
    if (code === 'KeyP' || code === 'Escape') this.pendingActions.push({ type: 'pause' });
    if (code === 'KeyM') this.pendingActions.push({ type: 'mute' });
    if (code === 'Enter') this.pendingActions.push({ type: 'confirm' });
  }

  _handleKeyUp(e) {
    const code = e.code;
    this.keys.delete(code);
    if (code === 'KeyK' && this.chargingShot) {
      this.pendingActions.push({ type: 'shootRelease', charge: this.shotCharge });
      this.chargingShot = false;
      this.shotCharge = 0;
    }
  }

  _handleMouseMove(e) {
    const pt = this._canvasPoint(e);
    this.mouse.x = pt.x;
    this.mouse.y = pt.y;
    this.mouse.active = true;
  }

  _handleMouseDown(e) {
    const pt = this._canvasPoint(e);
    this.mouse.x = pt.x;
    this.mouse.y = pt.y;
    this.mouse.active = true;

    if (e.button === 0) {
      this.mouseDownLeft = true;
      this.clicks.push(pt);
      this.pendingActions.push({ type: 'passOrSwitch', fromMouse: true });
    } else if (e.button === 2) {
      this.mouseDownRight = true;
      this.chargingShot = true;
      this.shotCharge = 0.08;
      this.pendingActions.push({ type: 'shootStartOrTackle', fromMouse: true });
    }
  }

  _handleMouseUp(e) {
    if (e.button === 0) {
      this.mouseDownLeft = false;
    } else if (e.button === 2) {
      this.mouseDownRight = false;
      if (this.chargingShot) {
        this.pendingActions.push({ type: 'shootRelease', charge: this.shotCharge, fromMouse: true });
        this.chargingShot = false;
        this.shotCharge = 0;
      }
    }
  }

  update(dt, canChargeShot) {
    if (this.chargingShot) {
      if (canChargeShot) {
        this.shotCharge = Math.min(1, this.shotCharge + dt * 1.45);
      } else {
        this.chargingShot = false;
        this.shotCharge = 0;
      }
    }
  }

  getMoveVector() {
    let x = 0;
    let y = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y += 1;
    return { x, y };
  }

  isSprinting() {
    return (
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight') ||
      this.keys.has('KeyL')
    );
  }

  getAimAngle(player) {
    if (this.mouse.active) {
      return Math.atan2(this.mouse.y - player.y, this.mouse.x - player.x);
    }
    const mv = this.getMoveVector();
    if (mv.x !== 0 || mv.y !== 0) return Math.atan2(mv.y, mv.x);
    return player.facing;
  }

  consumeActions() {
    const out = this.pendingActions;
    this.pendingActions = [];
    return out;
  }

  consumeClicks() {
    const out = this.clicks;
    this.clicks = [];
    return out;
  }

  cancelCharge() {
    this.chargingShot = false;
    this.shotCharge = 0;
  }
}
