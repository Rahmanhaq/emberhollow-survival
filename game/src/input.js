// Keyboard and mouse input: one class owns the listeners and hands the
// world one plain control state per frame, so the same shape can be built
// by hand in a test or by the screenshot autopilot.
import { KEYS } from './config.js';

const MOVE_KEYS = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

/** A blank control state, the shape stepWorld reads every frame. */
export function emptyInput() {
  return {
    moveX: 0, moveY: 0,
    swingHeld: false, swingPressed: false,
    pressed: new Set(),
    interactHeld: false,
    aimX: 0, aimY: 0, mouseActive: false,
  };
}

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set();
    this.mouseX = 0;
    this.mouseY = 0;
    this.mouseDown = false;
    this.mouseSeen = false;
    this._onKeyDown = (event) => {
      if (event.repeat) return;
      this.keys.add(event.code);
      this.pressed.add(event.code);
      if (MOVE_KEYS[event.code] || event.code === KEYS.swing || event.code === KEYS.start) event.preventDefault();
    };
    this._onKeyUp = (event) => { this.keys.delete(event.code); };
    this._onMouseMove = (event) => {
      const rect = this.canvas.getBoundingClientRect();
      this.mouseX = event.clientX - rect.left;
      this.mouseY = event.clientY - rect.top;
      this.mouseSeen = true;
    };
    this._onMouseDown = (event) => {
      if (event.button !== 0) return;
      this.mouseDown = true;
      this.mouseSeen = true;
      this.pressed.add('MouseClick');
      const rect = this.canvas.getBoundingClientRect();
      this.mouseX = event.clientX - rect.left;
      this.mouseY = event.clientY - rect.top;
    };
    this._onMouseUp = () => { this.mouseDown = false; };
    this._onBlur = () => { this.keys.clear(); this.mouseDown = false; };
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
    canvas.addEventListener('mousemove', this._onMouseMove);
    canvas.addEventListener('mousedown', this._onMouseDown);
    window.addEventListener('mouseup', this._onMouseUp);
  }

  /** The control state for this frame; `camera` converts mouse to world. */
  frameState(camera, viewW, viewH) {
    let moveX = 0;
    let moveY = 0;
    for (const code of this.keys) {
      const dir = MOVE_KEYS[code];
      if (dir) { moveX += dir[0]; moveY += dir[1]; }
    }
    const scaleX = viewW / this.canvas.clientWidth;
    const scaleY = viewH / this.canvas.clientHeight;
    return {
      moveX, moveY,
      swingHeld: this.mouseDown || this.keys.has(KEYS.swing),
      swingPressed: this.pressed.has('MouseClick') || this.pressed.has(KEYS.swing),
      pressed: this.pressed,
      interactHeld: this.keys.has(KEYS.interact),
      aimX: camera.x + this.mouseX * scaleX,
      aimY: camera.y + this.mouseY * scaleY,
      mouseActive: this.mouseSeen,
    };
  }

  /** Clear the edge-triggered presses after the world consumed them. */
  endFrame() {
    this.pressed.clear();
  }

  destroy() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onBlur);
    this.canvas.removeEventListener('mousemove', this._onMouseMove);
    this.canvas.removeEventListener('mousedown', this._onMouseDown);
    window.removeEventListener('mouseup', this._onMouseUp);
  }
}
