// input.js — keyboard and mouse steering for the courier plane.
// Arrows / WASD pitch and bank, Shift/Ctrl (or W/S held with arrows) throttle,
// Space drops the parcel, P pauses, M mutes, R restarts, Enter confirms.

export class PilotInput {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set();   // one-shot presses, consumed by the game loop
    this.mouseSteer = false;
    this.mouseX = 0;            // -1..1 from canvas centre
    this.mouseY = 0;
    this.anyInput = false;

    window.addEventListener('keydown', (event) => {
      const key = event.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
      if (!event.repeat) this.pressed.add(key);
      this.keys.add(key);
      this.anyInput = true;
    });
    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.key.toLowerCase());
    });
    window.addEventListener('blur', () => this.keys.clear());

    canvas.addEventListener('pointermove', (event) => {
      const rect = canvas.getBoundingClientRect();
      this.mouseX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      this.mouseY = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    });
    canvas.addEventListener('pointerdown', () => {
      this.mouseSteer = !this.mouseSteer;
      this.anyInput = true;
      this.pressed.add('pointer');
    });
  }

  down(...names) {
    return names.some((name) => this.keys.has(name));
  }

  // True once per physical press; the loop calls this for Space/Enter/R/P/M.
  consumePress(name) {
    if (this.pressed.has(name)) {
      this.pressed.delete(name);
      return true;
    }
    return false;
  }

  clearPresses() {
    this.pressed.clear();
  }

  // Flight controls for this frame: pitchIn/rollIn/throttleIn in -1..1.
  flightControls() {
    let pitchIn = 0;
    let rollIn = 0;
    let throttleIn = 0;
    if (this.down('arrowup', 'w')) pitchIn += 1;
    if (this.down('arrowdown', 's')) pitchIn -= 1;
    if (this.down('arrowleft', 'a')) rollIn -= 1;
    if (this.down('arrowright', 'd')) rollIn += 1;
    if (this.down('shift')) throttleIn += 1;
    if (this.down('control')) throttleIn -= 1;
    if (this.down('pageup')) throttleIn += 1;
    if (this.down('pagedown')) throttleIn -= 1;
    if (this.mouseSteer) {
      rollIn += clampInput(this.mouseX * 1.5);
      pitchIn += clampInput(-this.mouseY * 1.4);
    }
    return {
      pitchIn: clampInput(pitchIn),
      rollIn: clampInput(rollIn),
      throttleIn: clampInput(throttleIn),
    };
  }
}

function clampInput(value) {
  return Math.max(-1, Math.min(1, value));
}
