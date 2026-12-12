import { Peer } from 'peerjs';

// MudSlam 3 uses its own room namespace so MudSlam 2 (gmsc-v2-room-) players can never join a BOING room.
const ROOM_PREFIX = 'mudslam3-boing-v1-room-';
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const STUN_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

// Optional TURN relay (needed behind CGNAT / mobile data / strict NAT). Configured at build time via .env.local:
//   VITE_TURN_CREDENTIALS_URL=https://<app>.metered.live/api/v1/turn/credentials?apiKey=<key>   (returns an iceServers array)
// or static credentials:
//   VITE_TURN_URLS=turn:host:3478,turns:host:5349   VITE_TURN_USERNAME=...   VITE_TURN_CREDENTIAL=...
const ENV = import.meta.env || {};
let _iceConfigPromise = null;

function staticTurnServers() {
  const urls = String(ENV.VITE_TURN_URLS || '')
    .split(',')
    .map((u) => u.trim())
    .filter(Boolean);
  if (!urls.length) return [];
  return [{ urls, username: ENV.VITE_TURN_USERNAME || '', credential: ENV.VITE_TURN_CREDENTIAL || '' }];
}

export function getIceConfig() {
  if (_iceConfigPromise) return _iceConfigPromise;
  _iceConfigPromise = (async () => {
    let turn = staticTurnServers();
    const url = ENV.VITE_TURN_CREDENTIALS_URL;
    if (url) {
      try {
        const ctrl = new AbortController();
        const to = setTimeout(() => ctrl.abort(), 4000);
        const res = await fetch(url, { signal: ctrl.signal });
        clearTimeout(to);
        if (res.ok) {
          const data = await res.json();
          const list = Array.isArray(data) ? data : data?.iceServers;
          if (Array.isArray(list) && list.length) turn = list;
        }
      } catch {
        // fall back to STUN-only / static TURN
      }
    }
    return { iceServers: [...STUN_SERVERS, ...turn] };
  })();
  // Allow a retry later if the fetch produced no TURN servers
  _iceConfigPromise.then((cfg) => {
    if (cfg.iceServers.length === STUN_SERVERS.length && ENV.VITE_TURN_CREDENTIALS_URL) _iceConfigPromise = null;
  });
  return _iceConfigPromise;
}

export function hasTurnConfigured() {
  return Boolean(ENV.VITE_TURN_CREDENTIALS_URL || ENV.VITE_TURN_URLS);
}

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
    const session = (this._session = (this._session || 0) + 1);
    getIceConfig().then((config) => {
      if (this._session !== session || this.role !== 'host') return;
      this._createHostPeer(code, config);
    });
    return code;
  }

  _createHostPeer(code, config) {
    const peerId = `${ROOM_PREFIX}${code}`;
    const peer = new Peer(peerId, {
      debug: 0,
      config,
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
    const session = (this._session = (this._session || 0) + 1);
    getIceConfig().then((config) => {
      if (this._session !== session || this.role !== 'guest') return;
      this._createGuestPeer(code, config);
    });
  }

  _createGuestPeer(code, config) {
    const peer = new Peer({
      debug: 0,
      config,
    });
    this.peer = peer;

    // Internet connections (ICE gathering + TURN relay negotiation) can take longer than LAN ones
    const connectTimeout = setTimeout(() => {
      if (!this.connected && this.peer === peer) {
        this.disconnect(true);
        this._emit(
          'onError',
          hasTurnConfigured()
            ? `Could not reach Room ${code}. Check the code and make sure the Host has it open!`
            : `Could not reach Room ${code}. Check the code — if it is correct, a strict firewall/mobile network may be blocking the direct connection.`
        );
      }
    }, 20000);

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
