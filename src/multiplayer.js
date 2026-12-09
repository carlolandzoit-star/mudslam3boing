import { Peer } from 'peerjs';

const ROOM_PREFIX = 'gmsc-v2-room-';
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const ICE_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

export function generateRoomCode(len = 5) {
  let out = '';
  for (let i = 0; i < len; i++) {
    out += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return out;
}

export function normalizeRoomCode(raw) {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
}

/**
 * Zero-backend WebRTC P2P multiplayer manager powered by PeerJS.
 * Host is authoritative (P1); Guest sends live controls & renders interpolated 3D state + FX (P2).
 */
export class OnlineMultiplayer {
  constructor(handlers = {}) {
    this.handlers = handlers;
    this.peer = null;
    this.conn = null;
    this.role = null; // 'host' | 'guest' | null
    this.roomCode = '';
    this.connected = false;
    this.pingMs = 0;
    this._pingTimer = null;
    this._destroyed = false;
  }

  isActive() {
    return this.connected && (this.role === 'host' || this.role === 'guest');
  }

  isHost() {
    return this.connected && this.role === 'host';
  }

  isGuest() {
    return this.connected && this.role === 'guest';
  }

  _emit(name, ...args) {
    const fn = this.handlers[name];
    if (typeof fn === 'function') fn(...args);
  }

  disconnect(silent = false) {
    const wasActive = Boolean(this.peer || this.conn || this.role);
    if (this._pingTimer) {
      clearInterval(this._pingTimer);
      this._pingTimer = null;
    }
    if (this.conn) {
      try {
        this.conn.close();
      } catch {
        // ignore
      }
      this.conn = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
    this.connected = false;
    this.role = null;
    this.roomCode = '';
    this.pingMs = 0;
    if (!silent && wasActive) {
      this._emit('onDisconnected', 'Disconnected from online room.');
    }
  }

  hostRoom(preferredCode = '') {
    this.disconnect(true);
    const code = normalizeRoomCode(preferredCode) || generateRoomCode(5);
    this.role = 'host';
    this.roomCode = code;
    this._emit('onStatus', 'connecting', `Creating online room ${code}...`);

    const peerId = `${ROOM_PREFIX}${code}`;
    const peer = new Peer(peerId, {
      debug: 0,
      config: ICE_CONFIG,
    });
    this.peer = peer;

    peer.on('open', () => {
      if (this.peer !== peer) return;
      this._emit('onRoomReady', code);
      this._emit('onStatus', 'waiting', `Room ${code} live — waiting for Player 2 to join...`);
    });

    peer.on('connection', (conn) => {
      if (this.peer !== peer) return;
      // Only allow 1 opponent at a time
      if (this.conn && this.connected) {
        try {
          conn.on('open', () => {
            conn.send({ t: 'full' });
            setTimeout(() => conn.close(), 120);
          });
        } catch {
          // ignore
        }
        return;
      }
      this._attachConnection(conn);
    });

    peer.on('error', (err) => {
      if (this.peer !== peer) return;
      if (err?.type === 'unavailable-id') {
        // Retry with a fresh random code if collision occurred
        this.hostRoom(generateRoomCode(5));
        return;
      }
      this._emit('onError', err?.message || `Online error (${err?.type || 'network'})`);
    });

    peer.on('disconnected', () => {
      if (this.peer !== peer || this.connected) return;
      try {
        peer.reconnect();
      } catch {
        // ignore
      }
    });

    return code;
  }

  joinRoom(rawCode) {
    const code = normalizeRoomCode(rawCode);
    if (code.length < 4) {
      this._emit('onError', 'Enter a valid 5-character Room Code (e.g. MUD42).');
      return;
    }
    this.disconnect(true);
    this.role = 'guest';
    this.roomCode = code;
    this._emit('onStatus', 'connecting', `Connecting to room ${code}...`);

    const peer = new Peer({
      debug: 0,
      config: ICE_CONFIG,
    });
    this.peer = peer;

    const connectTimeout = setTimeout(() => {
      if (!this.connected && this.peer === peer) {
        this.disconnect(true);
        this._emit('onError', `Could not find Room ${code}. Check the code and make sure the Host has it open!`);
      }
    }, 12000);

    peer.on('open', () => {
      if (this.peer !== peer) return;
      const targetId = `${ROOM_PREFIX}${code}`;
      const conn = peer.connect(targetId, { reliable: true, serialization: 'json' });
      conn.on('open', () => clearTimeout(connectTimeout));
      this._attachConnection(conn);
    });

    peer.on('error', (err) => {
      if (this.peer !== peer) return;
      clearTimeout(connectTimeout);
      const msg = err?.type === 'peer-unavailable'
        ? `Room ${code} not found — make sure Host created it first!`
        : (err?.message || `Connection failed (${err?.type || 'network'})`);
      this.disconnect(true);
      this._emit('onError', msg);
    });
  }

  _attachConnection(conn) {
    this.conn = conn;

    conn.on('open', () => {
      if (this.conn !== conn) return;
      this.connected = true;
      this._startPingLoop();
      this._emit('onConnected', this.role, this.roomCode);
    });

    conn.on('data', (msg) => {
      if (!msg || typeof msg !== 'object') return;
      if (msg.t === 'ping') {
        this.send({ t: 'pong', ts: msg.ts });
        return;
      }
      if (msg.t === 'pong') {
        this.pingMs = Math.max(1, Math.round(performance.now() - (msg.ts || performance.now())));
        this._emit('onPing', this.pingMs);
        return;
      }
      if (msg.t === 'full') {
        this.disconnect(true);
        this._emit('onError', 'That room already has 2 players!');
        return;
      }
      this._emit('onMessage', msg);
    });

    conn.on('close', () => {
      if (this.conn !== conn) return;
      this.disconnect(true);
      this._emit('onDisconnected', 'Opponent disconnected from the mud pit.');
    });

    conn.on('error', (err) => {
      if (this.conn !== conn) return;
      this.disconnect(true);
      this._emit('onError', err?.message || 'Peer connection dropped.');
    });
  }

  _startPingLoop() {
    if (this._pingTimer) clearInterval(this._pingTimer);
    this._pingTimer = setInterval(() => {
      if (this.connected) {
        this.send({ t: 'ping', ts: performance.now() });
      }
    }, 2000);
  }

  send(payload) {
    if (!this.connected || !this.conn || !this.conn.open) return false;
    try {
      this.conn.send(payload);
      return true;
    } catch {
      return false;
    }
  }
}
