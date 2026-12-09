// Live Beavis & Butt-Head Ringside Commentary Engine
// Uses Chatterbox TTS zero-shot voice-cloned Beavis & Butt-Head audio clips
// cloned from 5.1 center-channel Mike Judge references and spliced with real laugh bursts + BGM auto-ducking!

import { sfx } from './audio.js';

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

const CLIP_BASE = '/audio/bnb/';

const LINES = {
  round_boing_start: [
    { id: 'boing_bv1', speaker: 'BEAVIS', text: 'Heh heh! BOING!! Round {round} FIGHT! Smash those LEGO bricks!!' },
    { id: 'boing_bv2', speaker: 'BEAVIS', text: 'Heh heh! BOIOIOING!! Round {round} START! Let’s kick some brick-butt!!' },
  ],

  round_boing_end: [
    { id: 'boing_bv2', speaker: 'BEAVIS', text: 'Heh heh! BOIOIOING!! Round {round} OVER! That ruled, heh heh!!' },
    { id: 'boing_bv1', speaker: 'BEAVIS', text: 'Heh heh! BOING!! Time’s up on Round {round}! Brick-tastic!!' },
  ],

  match_start: [
    [
      { id: 'start_bh1', speaker: 'BUTT-HEAD', text: 'Uh huh huh huh... hey Beavis, check it out. Mud-catching chicks!' },
      { id: 'start_bv1', speaker: 'BEAVIS', text: 'Heh heh! Yeah! Yeah! {p1} vs {p2}! This is gonna be COOL! Heh heh!' },
    ],
    [
      { id: 'start_bv2', speaker: 'BEAVIS', text: 'Heh heh! Ring the bell already! Hit her with mud! MUD! MUD!' },
      { id: 'start_bh2', speaker: 'BUTT-HEAD', text: 'Settle down, Beavis. {p1} is totally gonna wreck {p2}... uh huh huh.' },
    ],
    [
      { id: 'start_bh3', speaker: 'BUTT-HEAD', text: 'Uh huh huh... whoa, look at all that glossy mud, Beavis.' },
      { id: 'start_bv3', speaker: 'BEAVIS', text: 'Yeah! Kick her butt, {p1}! KICK HER BUTT! Heh heh heh!' },
    ],
  ],

  mud_splat: [
    [
      { id: 'splat_bv1', speaker: 'BEAVIS', text: 'HEH HEH HEH! RIGHT IN THE FACE! {target} got totally mud-blasted!' },
      { id: 'splat_bh1', speaker: 'BUTT-HEAD', text: 'She looks like a chocolate donut, Beavis. Cool... uh huh huh.' },
    ],
    [
      { id: 'splat_bh2', speaker: 'BUTT-HEAD', text: 'Uh huh huh... whoa! Huge glob of mud right on {target}!' },
      { id: 'splat_bv2', speaker: 'BEAVIS', text: 'Yeah! SPLAT! Do it again! Throw more mud! Heh heh!' },
    ],
    [
      { id: 'splat_bv3', speaker: 'BEAVIS', text: 'Heh heh! Look at {target}, she can’t even see!' },
      { id: 'splat_bh3', speaker: 'BUTT-HEAD', text: 'That’s what happens when you don’t catch the mud, dumbass. Uh huh huh.' },
    ],
  ],

  mud_catch: [
    [
      { id: 'catch_bh1', speaker: 'BUTT-HEAD', text: 'Uh huh huh! WHOA! Did you see that, Beavis? {actor} caught the mud out of mid-air!' },
      { id: 'catch_bv1', speaker: 'BEAVIS', text: 'Heh heh! YEAH!! MUD-CATCH COUNTER!! That was badass! Heh heh!' },
    ],
    [
      { id: 'catch_bv2', speaker: 'BEAVIS', text: 'Heh heh! SNATCHED IT! {actor} threw it right back! FIRE!' },
      { id: 'catch_bh2', speaker: 'BUTT-HEAD', text: 'That’s why they call it mud-catching, Beavis. Cool... uh huh huh.' },
    ],
  ],

  slam: [
    [
      { id: 'slam_bv1', speaker: 'BEAVIS', text: 'Heh heh! WHOA!! BODY SLAM!! {actor} just flattened {target} in the mud!' },
      { id: 'slam_bh1', speaker: 'BUTT-HEAD', text: 'That made a huge splash. Cool... uh huh huh huh.' },
    ],
    [
      { id: 'slam_bh2', speaker: 'BUTT-HEAD', text: 'Uh huh huh... {actor} picked her up like a sack of nachos and slammed her!' },
      { id: 'slam_bv2', speaker: 'BEAVIS', text: 'Yeah! NACHOS AND MUD! Slam her again! Heh heh heh!' },
    ],
  ],

  suplex: [
    [
      { id: 'suplex_bh1', speaker: 'BUTT-HEAD', text: 'Uh huh huh! WHOA!! GERMAN SUPLEX!! {actor} folded {target} in half!' },
      { id: 'suplex_bv1', speaker: 'BEAVIS', text: 'Over the top! BOOM! That rules! Heh heh heh!' },
    ],
  ],

  dunk: [
    [
      { id: 'dunk_bv1', speaker: 'BEAVIS', text: 'HEH HEH HEH! FACE-FIRST MUD DUNK! {target} is eating mud!!' },
      { id: 'dunk_bh1', speaker: 'BUTT-HEAD', text: 'She’s gonna be spitting mud for a week, Beavis... uh huh huh.' },
    ],
  ],

  trick: [
    [
      { id: 'trick_bv1', speaker: 'BEAVIS', text: 'Heh heh! WHOA!! {move}!! Did you see her spin?! Kick! Flip! Spin!' },
      { id: 'trick_bh1', speaker: 'BUTT-HEAD', text: 'Yeah... flying chicks in mud totally rule, Beavis. Uh huh huh.' },
    ],
    [
      { id: 'trick_bh2', speaker: 'BUTT-HEAD', text: 'Uh huh huh... whoa, {actor} just pulled off a {move}. Pretty cool.' },
      { id: 'trick_bv2', speaker: 'BEAVIS', text: 'YEAH!! Do it again! More tricks! More mud! Heh heh!' },
    ],
  ],

  parry: [
    [
      { id: 'parry_bh1', speaker: 'BUTT-HEAD', text: 'Uh huh huh! WHOA! Denied! {actor} totally reversed that!' },
      { id: 'parry_bv1', speaker: 'BEAVIS', text: 'Nope! Not today! Hit her back! Heh heh heh!' },
    ],
  ],

  taunt: [
    [
      { id: 'taunt_bh1', speaker: 'BUTT-HEAD', text: 'Uh huh huh huh... hey Beavis, {actor} is flexing right at us!' },
      { id: 'taunt_bv1', speaker: 'BEAVIS', text: 'Heh heh! BOIOIOING!! Yeah! Flex harder! Heh heh!' },
    ],
  ],

  rope_bounce: [
    { id: 'rope_bv1', speaker: 'BEAVIS', text: 'Heh heh! BOING!! Off the ropes! Dropkick her with [J]!' },
  ],

  grapple_start: [
    { id: 'grapple_bh1', speaker: 'BUTT-HEAD', text: 'Uh huh huh... they’re locked up in the mud, Beavis! Mash [K]/[J]/[L]!' },
  ],

  pin_start: [
    [
      { id: 'pin_bh1', speaker: 'BUTT-HEAD', text: 'Uh huh huh... {actor} is going for the pin! Count it, ref!' },
      { id: 'pin_bv1', speaker: 'BEAVIS', text: 'ONE! TWO! THREE! Pin her in the mud! Heh heh heh!' },
    ],
  ],

  pin_kickout: [
    [
      { id: 'kickout_bv1', speaker: 'BEAVIS', text: 'Heh heh! WHOA!! {target} kicked out of the mud! Keep fighting!' },
      { id: 'kickout_bh1', speaker: 'BUTT-HEAD', text: 'That was close, Beavis. Better slam her again... uh huh huh.' },
    ],
  ],

  finisher: [
    [
      { id: 'finisher_bv1', speaker: 'BEAVIS', text: 'HEH HEH! OH YEAH!! MUD-CATCH MEGA SLAM!! FIRE! FIRE!!' },
      { id: 'finisher_bh1', speaker: 'BUTT-HEAD', text: 'WHOA!! That shook the whole arena, Beavis! Cool... uh huh huh!' },
    ],
  ],

  bunghole: [
    [
      { id: 'bunghole_bv1', speaker: 'BEAVIS', text: 'I AM THE GREAT CORNHOLIO!! {actor} JUST UNLEASHED THE BUNGHOLE!! TP FOR MY BUNGHOLE!! Heh heh!' },
      { id: 'bunghole_bh1', speaker: 'BUTT-HEAD', text: 'Whoa, Beavis... that bunghole slam totally wrecked {target}. Cool... uh huh huh!' },
    ],
  ],

  victory: [
    [
      { id: 'win_bh1', speaker: 'BUTT-HEAD', text: 'Uh huh huh huh... {actor} totally won! That kicked ass, Beavis!' },
      { id: 'win_bv1', speaker: 'BEAVIS', text: 'YEAH!! 1-2-3!! {actor} is the mud-catching queen! Heh heh heh!' },
    ],
  ],

  vip_award: [
    [
      { id: 'vip_bh1', speaker: 'BUTT-HEAD', text: 'Uh huh huh... wait a minute, Beavis. Who’s that guy with the bow tie and rose?' },
      { id: 'vip_bv1', speaker: 'BEAVIS', text: 'That’s Mr. Golden Rose! He’s the VIP tournament prize! Look at him dance! Heh heh!' },
    ],
  ],

  banter: [
    [
      { id: 'banter_bh1', speaker: 'BUTT-HEAD', text: 'Uh huh huh... hey Beavis, this mud-catching show is way better than music videos.' },
      { id: 'banter_bv1', speaker: 'BEAVIS', text: 'Yeah! Needs more mud splashes though! Throw mud! Heh heh!' },
    ],
    [
      { id: 'banter_bv2', speaker: 'BEAVIS', text: 'Heh heh! Hey Butt-Head, think we should jump in the mud pit?' },
      { id: 'banter_bh2', speaker: 'BUTT-HEAD', text: 'Shut up, Beavis. They’d totally body-slam you into next week. Uh huh huh.' },
    ],
    [
      { id: 'banter_bh3', speaker: 'BUTT-HEAD', text: 'Uh huh huh... remember Beavis, press [E] to pin her once she falls in the mud.' },
      { id: 'banter_bv3', speaker: 'BEAVIS', text: 'Yeah! Pin her! ONE, TWO, THREE! Heh heh heh!' },
    ],
  ],
};

export class BnBCommentary {
  constructor() {
    this.elSpeaker = null;
    this.elText = null;
    this.elBox = null;
    this.voiceEnabled = true;
    this.currentAudio = null;
    this.followupTimer = null;
    this.audioCache = new Map();
    this.lastEventTime = 0;
    this.ambientTimer = 8.5;
    this.playSeq = 0;
  }

  bind(elSpeaker, elText, elBox) {
    this.elSpeaker = elSpeaker;
    this.elText = elText;
    this.elBox = elBox;
  }

  toggleVoice() {
    this.voiceEnabled = !this.voiceEnabled;
    if (!this.voiceEnabled) this.stopSpeech();
    return this.voiceEnabled;
  }

  stopSpeech() {
    this.playSeq += 1;
    if (this.followupTimer) {
      clearTimeout(this.followupTimer);
      this.followupTimer = null;
    }
    if (this.currentAudio) {
      try {
        this.currentAudio.onended = null;
        this.currentAudio.pause();
        this.currentAudio.currentTime = 0;
      } catch {
        // ignore
      }
      this.currentAudio = null;
    }
    sfx.duckMusic(false);
  }

  _format(str, ctx = {}) {
    return str
      .replace(/\{p1\}/g, ctx.p1 || 'P1')
      .replace(/\{p2\}/g, ctx.p2 || 'CPU')
      .replace(/\{actor\}/g, ctx.actor || ctx.p1 || 'SHE')
      .replace(/\{target\}/g, ctx.target || ctx.p2 || 'HER RIVAL')
      .replace(/\{move\}/g, ctx.move || 'TRICK')
      .replace(/\{round\}/g, String(ctx.round || 1));
  }

  _getAudio(clipId) {
    if (!this.audioCache.has(clipId)) {
      const a = new Audio(`${CLIP_BASE}${clipId}.m4a?v=bnb2`);
      a.preload = 'auto';
      this.audioCache.set(clipId, a);
    }
    return this.audioCache.get(clipId);
  }

  _displayLine(speaker, text) {
    if (this.elSpeaker) {
      this.elSpeaker.textContent = speaker;
      this.elSpeaker.classList.toggle('is-beavis', speaker === 'BEAVIS');
      this.elSpeaker.classList.toggle('is-butthead', speaker !== 'BEAVIS');
    }
    if (this.elText) {
      this.elText.textContent = text;
    }
    if (this.elBox) {
      this.elBox.classList.remove('pop-line');
      void this.elBox.offsetWidth;
      this.elBox.classList.add('pop-line');
    }
  }

  _playSequence(items, idx, seqId, ctx) {
    if (seqId !== this.playSeq || idx >= items.length) {
      sfx.duckMusic(false);
      return;
    }

    const item = items[idx];
    this._displayLine(item.speaker, this._format(item.text, ctx));

    const nextStep = () => {
      if (seqId !== this.playSeq) return;
      if (idx + 1 < items.length) {
        this.followupTimer = setTimeout(() => {
          this.followupTimer = null;
          this._playSequence(items, idx + 1, seqId, ctx);
        }, 260);
      } else {
        sfx.duckMusic(false);
      }
    };

    if (!this.voiceEnabled || sfx.muted || !item.id) {
      // Text-only timing when voices muted
      if (idx + 1 < items.length) {
        this.followupTimer = setTimeout(() => {
          this.followupTimer = null;
          this._playSequence(items, idx + 1, seqId, ctx);
        }, 2400);
      }
      return;
    }

    try {
      const audio = this._getAudio(item.id);
      this.currentAudio = audio;
      audio.currentTime = 0;
      audio.volume = Math.max(0, Math.min(1, sfx.voiceVolume ?? 0.96));
      sfx.duckMusic(true);

      audio.onended = () => {
        if (this.currentAudio === audio) this.currentAudio = null;
        nextStep();
      };
      audio.onerror = () => {
        if (this.currentAudio === audio) this.currentAudio = null;
        nextStep();
      };

      const p = audio.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          nextStep();
        });
      }
    } catch {
      nextStep();
    }
  }

  say(eventKey, ctx = {}, priority = false) {
    const bank = LINES[eventKey];
    if (!bank || bank.length === 0) return;

    const now = performance.now();
    if (!priority && now - this.lastEventTime < 3400) return;
    this.lastEventTime = now;
    this.ambientTimer = 9.0 + Math.random() * 4.5;

    this.stopSpeech();
    const seqId = this.playSeq;
    const entry = pick(bank);
    const list = Array.isArray(entry) ? entry : [entry];
    this._playSequence(list, 0, seqId, ctx);
  }

  update(dt, isPlaying, ctx = {}) {
    if (!isPlaying) return;
    this.ambientTimer -= dt;
    if (this.ambientTimer <= 0 && !this.currentAudio) {
      this.say('banter', ctx, false);
    }
  }
}

export const commentary = new BnBCommentary();
