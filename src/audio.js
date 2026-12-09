// Procedural Web Audio API sound effects + Beavis & Butt-Head Laughing Music for Mud-Catching Championship

const BGM_URL = '/audio/beavis_butthead_laughing.m4a';

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.musicMuted = false;
    this.bgm = null;
    this.lastLaughAt = 0;
    this.bgmVolume = 0.72;
    this.voiceVolume = 0.96;
    this.boingGongAudio = null;
  }

  setBgmVolume(v) {
    this.bgmVolume = Math.max(0, Math.min(1, Number(v) || 0));
    if (this.bgm && !this.musicMuted && !this.muted) {
      this.bgm.volume = (this._ducked ? 0.14 : 0.42) * this.bgmVolume;
    }
  }

  setVoiceVolume(v) {
    this.voiceVolume = Math.max(0, Math.min(1, Number(v) || 0));
  }

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    if (!this.bgm) {
      this.bgm = new Audio(BGM_URL);
      this.bgm.loop = true;
      this.bgm.volume = 0.42;
      this.bgm.preload = 'auto';
    }
  }

  startMusic() {
    this.init();
    if (!this.bgm) return;
    if (this.musicMuted || this.muted) {
      this.bgm.pause();
      return;
    }
    this.bgm.volume = (this._ducked ? 0.14 : 0.42) * this.bgmVolume;
    const p = this.bgm.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {});
    }
  }

  duckMusic(ducked) {
    this._ducked = Boolean(ducked);
    if (this.bgm && !this.musicMuted && !this.muted) {
      this.bgm.volume = (this._ducked ? 0.14 : 0.42) * this.bgmVolume;
    }
  }

  stopMusic() {
    if (this.bgm) {
      this.bgm.pause();
    }
  }

  toggleMusic() {
    this.musicMuted = !this.musicMuted;
    if (this.musicMuted) {
      this.stopMusic();
    } else if (!this.muted) {
      this.startMusic();
    }
    return this.musicMuted;
  }

  // Punchy overlapping Beavis & Butt-Head laugh burst on big mud-catching moments
  playLaughStinger(volume = 0.55) {
    if (this.muted || this.musicMuted) return;
    const now = performance.now();
    if (now - this.lastLaughAt < 3800) return;
    this.lastLaughAt = now;
    try {
      const clip = new Audio(BGM_URL);
      clip.volume = Math.min(1, volume);
      clip.currentTime = Math.random() * 4.5;
      const p = clip.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
      setTimeout(() => {
        clip.pause();
      }, 2400);
    } catch {
      // ignore autoplay blocks
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted) {
      this.stopMusic();
    } else if (!this.musicMuted) {
      this.startMusic();
    }
    return this.muted;
  }

  _ready() {
    if (this.muted) return false;
    this.init();
    return Boolean(this.ctx);
  }

  // Classic brass WWF ring bell (single strike or triple DING-DING-DING)
  playBell(count = 3) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < count; i++) {
      const t = now + i * 0.24;
      const freqs = [980, 1480, 2120, 2940];
      freqs.forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = idx === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(f, t);
        const amp = 0.22 / (idx + 1);
        gain.gain.setValueAtTime(amp, t);
        gain.gain.exponentialRampToValueAtTime(0.0008, t + 1.1);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 1.15);
      });
    }
  }

  // Wet mud splash & squelch
  playMudSplash(intensity = 1.0) {
    if (!this._ready()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const dur = 0.28 + intensity * 0.14;

    // Bandpass noise burst for wet splatter
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(420 + intensity * 260, now);
    filter.frequency.exponentialRampToValueAtTime(160, now + dur);
    filter.Q.value = 1.8;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.32 * Math.min(intensity, 1.4), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);

    // Bubbly low squelch pitch drop
    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240 + intensity * 90, now);
    osc.frequency.exponentialRampToValueAtTime(65, now + 0.18);
    og.gain.setValueAtTime(0.18 * Math.min(intensity, 1.3), now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(og);
    og.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  // Meaty wrestling strike / clothesline smack
  playHit(heavy = false) {
    if (!this._ready()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(heavy ? 185 : 260, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + (heavy ? 0.22 : 0.12));
    gain.gain.setValueAtTime(heavy ? 0.45 : 0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.25 : 0.14));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.26);

    // Slap snap noise
    const dur = 0.08;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 900;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(heavy ? 0.3 : 0.18, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(hp);
    hp.connect(ng);
    ng.connect(ctx.destination);
    src.start(now);
  }

  // Huge body slam / mud pit thud
  playSlam() {
    if (!this._ready()) return;
    this.playHit(true);
    this.playMudSplash(1.5);
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.42);
    g.gain.setValueAtTime(0.55, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.46);
  }

  // Crisp arcade chime for mid-air Mud Catch counter!
  playCatchCounter() {
    if (!this._ready()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.055);
      g.gain.setValueAtTime(0.22, now + i * 0.055);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.24);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.26);
    });
  }

  // Sharp metallic ring-guard block / Perfect Parry chime
  playParry(perfect = false) {
    if (!this._ready()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const freqs = perfect ? [880, 1318.5, 1760] : [320, 480];
    freqs.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = perfect ? 'triangle' : 'square';
      osc.frequency.setValueAtTime(freq, now + i * 0.03);
      g.gain.setValueAtTime(perfect ? 0.24 : 0.14, now + i * 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.03 + (perfect ? 0.28 : 0.12));
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + i * 0.03);
      osc.stop(now + i * 0.03 + 0.3);
    });
  }

  // Dramatic whoosh for spinning kicks, hurricanrana flips & slides
  playTrickWhoosh() {
    if (!this._ready()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.22);
    g.gain.setValueAtTime(0.2, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  // Referee mat slap for 1... 2... 3!
  playCountSlap(num) {
    if (!this._ready()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    this.playMudSplash(0.75);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(280 + num * 110, now);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  // Rope twang bounce
  playRopeBounce() {
    if (!this._ready()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.09);
    osc.frequency.exponentialRampToValueAtTime(85, now + 0.24);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  // Crowd roar wave
  playCrowdRoar(duration = 1.2) {
    if (!this._ready()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * duration);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.sin((i / len) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(650, now);
    bp.frequency.linearRampToValueAtTime(1100, now + duration * 0.4);
    bp.frequency.linearRampToValueAtTime(520, now + duration);
    bp.Q.value = 0.8;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(bp);
    bp.connect(g);
    g.connect(ctx.destination);
    src.start(now);
  }

  // Signature MudSlam 3: The BOING!! metallic gong + cartoon spring twang!
  playBoingGong() {
    if (this.muted) return;
    this.init();
    // Play pre-rendered gong+boing m4a if available
    try {
      if (!this.boingGongAudio) {
        this.boingGongAudio = new Audio('/audio/boing_gong.m4a');
        this.boingGongAudio.preload = 'auto';
      }
      const clip = this.boingGongAudio.cloneNode();
      clip.volume = Math.min(1, (this.voiceVolume ?? 0.96) * 0.92);
      const p = clip.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {
      // fallback handled by Web Audio synth below
    }
    if (!this.ctx) return;
    // Layer crisp real-time metallic gong shimmer + spring boing resonance so latency is 0ms
    const ctx = this.ctx;
    const now = ctx.currentTime;
    // Gong harmonics
    [138, 224, 342, 518].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.96, now + 1.15);
      g.gain.setValueAtTime(0.16 / (idx + 1), now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 1.2);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 1.25);
    });
    // Cartoon spring BOIOIOING pitch sweep with rapid wobble
    const boingOsc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const bg = ctx.createGain();
    boingOsc.type = 'sawtooth';
    boingOsc.frequency.setValueAtTime(115, now + 0.04);
    boingOsc.frequency.exponentialRampToValueAtTime(420, now + 0.30);
    boingOsc.frequency.exponentialRampToValueAtTime(215, now + 0.85);
    lfo.frequency.setValueAtTime(16, now + 0.04);
    lfoGain.gain.setValueAtTime(52, now + 0.04);
    lfoGain.gain.exponentialRampToValueAtTime(6, now + 0.95);
    lfo.connect(lfoGain);
    lfoGain.connect(boingOsc.frequency);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1950, now + 0.04);
    bg.gain.setValueAtTime(0.001, now);
    bg.gain.linearRampToValueAtTime(0.22, now + 0.08);
    bg.gain.exponentialRampToValueAtTime(0.0008, now + 0.95);
    boingOsc.connect(lp);
    lp.connect(bg);
    bg.connect(ctx.destination);
    boingOsc.start(now + 0.04);
    lfo.start(now + 0.04);
    boingOsc.stop(now + 1.0);
    lfo.stop(now + 1.0);
  }

  // Glossy LEGO stud clink chime on scoring & stud pops
  playLegoStud(pitchBoost = 0) {
    if (!this._ready()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const base = 1320 + Math.min(700, pitchBoost * 85);
    [base, base * 1.498].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.04);
      g.gain.setValueAtTime(0.11, now + i * 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.04 + 0.14);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + i * 0.04);
      osc.stop(now + i * 0.04 + 0.16);
    });
  }

  // Plastic LEGO brick scatter clatter on Brick-Burst K.O.!
  playBrickBurst() {
    if (!this._ready()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    for (let i = 0; i < 9; i++) {
      const t = now + i * 0.032 + Math.random() * 0.025;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(620 + Math.random() * 1150, t);
      osc.frequency.exponentialRampToValueAtTime(240 + Math.random() * 200, t + 0.06);
      g.gain.setValueAtTime(0.15, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.08);
    }
  }

  // Victory fanfare
  playVictoryFanfare() {
    if (!this._ready()) return;
    this.playBell(3);
    this.playCrowdRoar(2.2);
    const ctx = this.ctx;
    const now = ctx.currentTime + 0.25;
    const notes = [392.0, 523.25, 659.25, 783.99, 659.25, 1046.5];
    const times = [0, 0.14, 0.28, 0.42, 0.58, 0.72];
    notes.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2200;
      osc.frequency.setValueAtTime(f, now + times[i]);
      g.gain.setValueAtTime(0.14, now + times[i]);
      g.gain.exponentialRampToValueAtTime(0.001, now + times[i] + (i === notes.length - 1 ? 0.75 : 0.2));
      osc.connect(lp);
      lp.connect(g);
      g.connect(ctx.destination);
      osc.start(now + times[i]);
      osc.stop(now + times[i] + 0.8);
    });
  }
}

export const sfx = new SoundEngine();
