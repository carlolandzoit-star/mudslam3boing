/**
 * Unified Hardware Gamepad API + Virtual On-Screen Arcade Controller manager.
 * Supports Xbox / PlayStation DualSense & DualShock / Switch Pro / generic USB & Bluetooth controllers
 * (up to 2 pads for 2P Local), full-game menu D-Pad/Stick navigation with console auto-repeat,
 * controller layout presets (Arcade Default, PS3 Wrestling Pro, Classic Brawler),
 * live click-to-remap button binding, dual-rumble haptics, and multi-touch virtual thumbstick.
 */

export const GAMEPAD_BUTTON_NAMES = {
  0: 'A / ✕',
  1: 'B / ○',
  2: 'X / □',
  3: 'Y / △',
  4: 'LB / L1',
  5: 'RB / R1',
  6: 'LT / L2',
  7: 'RT / R2',
  8: 'SELECT / ⧉',
  9: 'START / ☰',
  10: 'L3',
  11: 'R3',
  12: 'D-UP',
  13: 'D-DOWN',
  14: 'D-LEFT',
  15: 'D-RIGHT',
};

export const GAMEPAD_ACTIONS = [
  { action: 'strike', title: 'Strike / Suplex', desc: '3-Hit Strike Combo / Suplex', chipClass: 'chip-blue' },
  { action: 'grapple', title: 'Grapple / Slam', desc: 'Grapple Lockup / Mud Slam', chipClass: 'chip-amber' },
  { action: 'mud', title: 'Mud / Catch', desc: 'Mud Throw / Catch / Menu Back', chipClass: 'chip-red' },
  { action: 'dash', title: 'Dash / Confirm', desc: 'Sprint Dash / Kickout / Menu Confirm', chipClass: 'chip-green' },
  { action: 'spinkick', title: 'Spin Kick', desc: '360° Tornado Spin Kick / Prev Grid', chipClass: '' },
  { action: 'rana', title: 'Hurricanrana', desc: 'Mud Hurricanrana / Next Grid', chipClass: '' },
  { action: 'block', title: 'Block / Parry', desc: 'Hold Guard Block / Tap Perfect Parry', chipClass: '' },
  { action: 'pinfin', title: 'Pin / Finisher', desc: 'Pinfall / Finisher / Fatality', chipClass: 'chip-pink' },
  { action: 'bunghole', title: '🧻 Bunghole', desc: 'Cornholio Atomic Hip-Drop Special', chipClass: 'chip-amber' },
  { action: 'taunt', title: 'Crowd Taunt', desc: 'Crowd Taunt Flex (+Hype)', chipClass: '' },
  { action: 'pause', title: 'Pause / Start', desc: 'Pause Menu / Quick Start', chipClass: '' },
  { action: 'moves', title: 'Move List', desc: 'Move List & Combos Overlay', chipClass: '' },
];

export const GAMEPAD_PRESETS = {
  default: {
    id: 'default',
    label: 'ARCADE DEFAULT',
    bindings: {
      strike: 2,
      grapple: 3,
      mud: 1,
      dash: 0,
      spinkick: 4,
      rana: 5,
      block: 6,
      pinfin: 7,
      bunghole: 11,
      taunt: 10,
      pause: 9,
      moves: 8,
    },
  },
  ps3_pro: {
    id: 'ps3_pro',
    label: 'PS3 WRESTLING PRO',
    bindings: {
      strike: 2,   // □ / X
      grapple: 0,  // ✕ / A
      mud: 1,      // ○ / B
      pinfin: 3,   // △ / Y
      spinkick: 4, // L1 / LB
      rana: 5,     // R1 / RB
      block: 6,    // L2 / LT
      dash: 7,     // R2 / RT
      bunghole: 11,// R3
      taunt: 10,   // L3
      pause: 9,    // START
      moves: 8,    // SELECT
    },
  },
  brawler: {
    id: 'brawler',
    label: 'CLASSIC BRAWLER',
    bindings: {
      strike: 0,   // A / ✕
      grapple: 2,  // X / □
      mud: 3,      // Y / △
      dash: 1,     // B / ○
      spinkick: 4, // LB / L1
      rana: 5,     // RB / R1
      block: 6,    // LT / L2
      pinfin: 7,   // RT / R2
      bunghole: 11,// R3
      taunt: 10,   // L3
      pause: 9,    // START
      moves: 8,    // SELECT
    },
  },
};

export const GAMEPAD_BUTTON_MAP = GAMEPAD_ACTIONS.map((a) => ({
  btn: GAMEPAD_PRESETS.default.bindings[a.action],
  action: a.action,
  label: GAMEPAD_BUTTON_NAMES[GAMEPAD_PRESETS.default.bindings[a.action]] || 'BTN',
  desc: a.desc,
}));

const DEADZONE = 0.2;
const NAV_THRESH = 0.55;
const NAV_INITIAL_DELAY_MS = 320;
const NAV_REPEAT_MS = 115;

export class ControllerManager {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;
    this.rumbleEnabled = true;
    this.virtualEnabled = false;
    this.presetId = 'default';
    this.bindings = { ...GAMEPAD_PRESETS.default.bindings };
    this._captureAction = null;
    this._captureCallback = null;

    // Live analog/hold state per player slot (0 = P1, 1 = P2)
    this.p1 = { ix: 0, iz: 0, block: false };
    this.p2 = { ix: 0, iz: 0, block: false };

    // Virtual on-screen controller state (drives P1 or online local fighter)
    this.virtual = { ix: 0, iz: 0, block: false };

    // Edge-detection previous pressed button masks & directional repeat timers per gamepad index
    this._prevButtons = new Map();
    this._navState = new Map();
    this.connectedPads = [];

    window.addEventListener('gamepadconnected', (e) => {
      this._refreshConnectedList();
      const gp = e.gamepad;
      this.callbacks.onConnectionChange?.(this.connectedPads, {
        connected: true,
        index: gp.index,
        id: this._shortName(gp.id),
      });
    });

    window.addEventListener('gamepaddisconnected', (e) => {
      this._prevButtons.delete(e.gamepad.index);
      this._navState.delete(e.gamepad.index);
      this._refreshConnectedList();
      this.callbacks.onConnectionChange?.(this.connectedPads, {
        connected: false,
        index: e.gamepad.index,
        id: this._shortName(e.gamepad.id),
      });
    });

    this._refreshConnectedList();
  }

  applySavedConfig(presetId = 'default', savedBindings = null) {
    if (presetId && GAMEPAD_PRESETS[presetId]) {
      this.presetId = presetId;
      this.bindings = { ...GAMEPAD_PRESETS[presetId].bindings };
    } else if (presetId === 'custom' && savedBindings && typeof savedBindings === 'object') {
      this.presetId = 'custom';
      this.bindings = { ...GAMEPAD_PRESETS.default.bindings };
      for (const a of GAMEPAD_ACTIONS) {
        const v = Number(savedBindings[a.action]);
        if (Number.isInteger(v) && v >= 0 && v <= 15) {
          this.bindings[a.action] = v;
        }
      }
    } else {
      this.presetId = 'default';
      this.bindings = { ...GAMEPAD_PRESETS.default.bindings };
    }
  }

  setPreset(presetId) {
    if (!GAMEPAD_PRESETS[presetId]) return false;
    this.presetId = presetId;
    this.bindings = { ...GAMEPAD_PRESETS[presetId].bindings };
    this.cancelCapture();
    return true;
  }

  setCustomBinding(action, btnIndex) {
    if (!(action in this.bindings)) return false;
    if (!Number.isInteger(btnIndex) || btnIndex < 0 || btnIndex > 15) return false;
    const prevBtn = this.bindings[action];
    // Swap if another action already uses this button so no action gets stranded
    for (const [k, v] of Object.entries(this.bindings)) {
      if (k !== action && v === btnIndex) {
        this.bindings[k] = prevBtn;
      }
    }
    this.bindings[action] = btnIndex;
    this.presetId = 'custom';
    return true;
  }

  startCapture(action, onCaptured) {
    this._captureAction = action;
    this._captureCallback = onCaptured;
  }

  cancelCapture() {
    this._captureAction = null;
    this._captureCallback = null;
  }

  isCapturing() {
    return Boolean(this._captureAction);
  }

  getButtonLabel(action) {
    const idx = this.bindings[action];
    return GAMEPAD_BUTTON_NAMES[idx] || `BTN ${idx}`;
  }

  _shortName(rawId = '') {
    const clean = String(rawId).replace(/\s*\(.*?\)\s*/g, ' ').trim();
    return clean.length > 34 ? `${clean.slice(0, 32)}…` : (clean || 'Game Controller');
  }

  _getRawPads() {
    if (!navigator.getGamepads) return [];
    const list = navigator.getGamepads() || [];
    const out = [];
    for (let i = 0; i < list.length; i++) {
      if (list[i] && list[i].connected) out.push(list[i]);
    }
    return out;
  }

  _refreshConnectedList() {
    this.connectedPads = this._getRawPads().map((gp, slot) => ({
      slot,
      index: gp.index,
      name: this._shortName(gp.id),
      hasRumble: Boolean(gp.vibrationActuator),
    }));
    return this.connectedPads;
  }

  getConnectedSummary() {
    return this._refreshConnectedList();
  }

  hasHardwarePad() {
    return this.connectedPads.length > 0;
  }

  setVirtualAxes(ix, iz) {
    this.virtual.ix = Math.max(-1, Math.min(1, ix));
    this.virtual.iz = Math.max(-1, Math.min(1, iz));
  }

  setVirtualBlock(held) {
    this.virtual.block = Boolean(held);
  }

  triggerVirtualAction(action) {
    this.callbacks.onAction?.(0, action);
  }

  _extractDpadFromAxes(axes) {
    let hx = 0;
    let hz = 0;
    if (axes && axes.length >= 10 && Math.abs(axes[9]) <= 1.05) {
      const v = axes[9];
      if (v >= -1.05 && v <= 1.05 && Math.abs(v - 3.2857) > 0.5) {
        if (Math.abs(v - -1.0) < 0.12) { hz = -1; }
        else if (Math.abs(v - -0.714) < 0.12) { hz = -1; hx = 1; }
        else if (Math.abs(v - -0.428) < 0.12) { hx = 1; }
        else if (Math.abs(v - -0.143) < 0.12) { hz = 1; hx = 1; }
        else if (Math.abs(v - 0.143) < 0.12) { hz = 1; }
        else if (Math.abs(v - 0.428) < 0.12) { hz = 1; hx = -1; }
        else if (Math.abs(v - 0.714) < 0.12) { hx = -1; }
        else if (Math.abs(v - 1.0) < 0.12) { hz = -1; hx = -1; }
      }
    }
    return { hx, hz };
  }

  _emitNavRepeat(gpIndex, slot, ax, az, now) {
    let dir = null;
    if (Math.abs(ax) >= Math.abs(az)) {
      if (ax <= -NAV_THRESH) dir = 'left';
      else if (ax >= NAV_THRESH) dir = 'right';
    } else {
      if (az <= -NAV_THRESH) dir = 'up';
      else if (az >= NAV_THRESH) dir = 'down';
    }

    let st = this._navState.get(gpIndex);
    if (!st) {
      st = { dir: null, nextAt: 0 };
      this._navState.set(gpIndex, st);
    }

    if (!dir) {
      st.dir = null;
      st.nextAt = 0;
      return;
    }

    if (dir !== st.dir) {
      st.dir = dir;
      st.nextAt = now + NAV_INITIAL_DELAY_MS;
      this.callbacks.onNav?.(slot, dir);
    } else if (now >= st.nextAt) {
      st.nextAt = now + NAV_REPEAT_MS;
      this.callbacks.onNav?.(slot, dir);
    }
  }

  poll() {
    const now = performance.now();
    const pads = this._getRawPads();
    if (pads.length !== this.connectedPads.length) {
      this._refreshConnectedList();
      this.callbacks.onConnectionChange?.(this.connectedPads, null);
    }

    this.p1.ix = 0;
    this.p1.iz = 0;
    this.p1.block = false;
    this.p2.ix = 0;
    this.p2.iz = 0;
    this.p2.block = false;

    const blockBtnIdx = this.bindings.block ?? 6;

    for (let slot = 0; slot < Math.min(2, pads.length); slot++) {
      const gp = pads[slot];
      const target = slot === 0 ? this.p1 : this.p2;
      const btns = gp.buttons || [];
      const axes = gp.axes || [];

      let prev = this._prevButtons.get(gp.index);
      if (!prev) {
        prev = new Uint8Array(24);
        this._prevButtons.set(gp.index, prev);
      }

      // Live button capture mode for interactive remapping
      if (this._captureAction) {
        for (let bIdx = 0; bIdx < Math.min(12, btns.length); bIdx++) {
          const b = btns[bIdx];
          const pressed = Boolean(b?.pressed || (b?.value || 0) > 0.55);
          if (pressed && !prev[bIdx]) {
            const action = this._captureAction;
            const cb = this._captureCallback;
            this.setCustomBinding(action, bIdx);
            this.cancelCapture();
            prev[bIdx] = 1;
            cb?.(action, bIdx);
            return;
          }
          prev[bIdx] = pressed ? 1 : 0;
        }
        continue;
      }

      // Left stick + standard D-Pad (12..15) + generic hat-switch fallback
      let ax = Math.abs(axes[0] || 0) > DEADZONE ? (axes[0] || 0) : 0;
      let az = Math.abs(axes[1] || 0) > DEADZONE ? (axes[1] || 0) : 0;
      if (btns[14]?.pressed) ax = -1;
      if (btns[15]?.pressed) ax = 1;
      if (btns[12]?.pressed) az = -1;
      if (btns[13]?.pressed) az = 1;
      if (ax === 0 && az === 0 && gp.mapping !== 'standard') {
        const hat = this._extractDpadFromAxes(axes);
        ax = hat.hx;
        az = hat.hz;
      }

      target.ix = Math.max(-1, Math.min(1, ax));
      target.iz = Math.max(-1, Math.min(1, az));

      // Emit smooth auto-repeating menu navigation events for D-Pad / Stick
      this._emitNavRepeat(gp.index, slot, target.ix, target.iz, now);

      // Hold bound block button (LT/L2 by default) for guard block
      const blockHeld = Boolean(btns[blockBtnIdx]?.pressed || (btns[blockBtnIdx]?.value || 0) > 0.35);
      target.block = blockHeld;

      for (const a of GAMEPAD_ACTIONS) {
        const btnIdx = this.bindings[a.action];
        const b = btns[btnIdx];
        const pressed = Boolean(b?.pressed || (b?.value || 0) > 0.55);
        if (pressed && !prev[btnIdx]) {
          this.callbacks.onAction?.(slot, a.action);
        }
        prev[btnIdx] = pressed ? 1 : 0;
      }
    }

    // Merge virtual on-screen controller into P1
    if (this.virtualEnabled) {
      if (Math.abs(this.virtual.ix) > 0.05 || Math.abs(this.virtual.iz) > 0.05) {
        this.p1.ix = this.virtual.ix;
        this.p1.iz = this.virtual.iz;
      }
      if (this.virtual.block) {
        this.p1.block = true;
      }
    }
  }

  rumble(slot = 0, strong = 0.5, weak = 0.35, durationMs = 140) {
    if (!this.rumbleEnabled) return;
    const pads = this._getRawPads();
    const targets = slot === 'all' ? pads : (pads[slot] ? [pads[slot]] : []);
    for (const gp of targets) {
      try {
        if (gp.vibrationActuator?.playEffect) {
          gp.vibrationActuator.playEffect('dual-rumble', {
            startDelay: 0,
            duration: durationMs,
            weakMagnitude: Math.min(1, Math.max(0, weak)),
            strongMagnitude: Math.min(1, Math.max(0, strong)),
          });
        }
      } catch {
        // ignore unsupported browser vibration implementations
      }
    }
  }
}
