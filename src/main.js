import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import {
  ensureGeometryUVs,
  createWetMudPBR,
  createRingCanvasPBR,
  createArenaFloorPBR,
  createRingsideMatPBR,
  createApronBannerTexture,
  createRopeNormalMap,
  createMudSplatterDecalTexture,
  buildStadiumCrowdAndBarricades,
  BroadcastGradeShader,
} from './graphicsUpgrade.js';
import { Wrestler } from './wrestler.js';
import { EffectsManager } from './effects.js';
import { sfx } from './audio.js';
import { commentary } from './commentary.js';
import { VipGentlemanAward } from './vipAward.js';
import { OnlineMultiplayer, normalizeRoomCode } from './multiplayer.js';
import {
  ControllerManager,
  GAMEPAD_ACTIONS,
  GAMEPAD_PRESETS,
  GAMEPAD_BUTTON_NAMES,
} from './gamepad.js';
import {
  AWARD_CATALOG,
  clearProgress,
  deserializeTournament,
  evaluateAwards,
  loadProgress,
  saveProgress,
  serializeTournament,
} from './storage.js';

// 8-Fighter Mud-Catching Roster with rich signature graphic styles & custom palettes
const ROSTER = [
  {
    id: 'roxy',
    name: 'ROXY BLAZE',
    portrait: '/art/portraits/roxy.jpg',
    style: 'Wildfire Brawler',
    aiAggression: 0.62,
    aiGrapplePower: 0.52,
    aiMudRate: 0.44,
    maxHp: 105,
    dot: '#ef4444',
    swatch: 'linear-gradient(90deg, #dc2626, #facc15)',
    detailStyle: { headgear: 'flame', pattern: 'flames' },
    palette: {
      skin: 0xdca482,
      gear1: 0xc81e32,
      gear2: 0xf5c542,
      boot: 0x1c1917,
      hair: 0xe6ad38,
      eye: 0x926028,
      lips: 0xd96b78,
    },
  },
  {
    id: 'vixen',
    name: 'VIXEN VIPER',
    portrait: '/art/portraits/vixen.jpg',
    style: 'Venom Striker',
    aiAggression: 0.58,
    aiGrapplePower: 0.45,
    aiMudRate: 0.42,
    maxHp: 100,
    dot: '#a855f7',
    swatch: 'linear-gradient(90deg, #6b14b8, #33eb61)',
    detailStyle: { headgear: 'cat', pattern: 'venom' },
    palette: {
      skin: 0xdba587,
      gear1: 0x582388,
      gear2: 0x76e835,
      boot: 0x15121c,
      hair: 0x14131c,
      eye: 0x64748b,
      lips: 0xc06c84,
    },
  },
  {
    id: 'valkyrie',
    name: 'STORM VALKYRIE',
    portrait: '/art/portraits/valkyrie.jpg',
    style: 'Power Grappler',
    aiAggression: 0.72,
    aiGrapplePower: 0.62,
    aiMudRate: 0.46,
    maxHp: 115,
    dot: '#3b82f6',
    swatch: 'linear-gradient(90deg, #1d4ed8, #e2e8f0)',
    detailStyle: { headgear: 'tiara', pattern: 'lightning' },
    palette: {
      skin: 0xe0a988,
      gear1: 0x1d4ed8,
      gear2: 0xe2e8f0,
      boot: 0x0f172a,
      hair: 0xf1f5f9,
      eye: 0x64748b,
      lips: 0xd47872,
    },
  },
  {
    id: 'queen',
    name: 'THE MUD QUEEN',
    portrait: '/art/portraits/queen.jpg',
    style: 'Reigning Mud Champ',
    aiAggression: 0.88,
    aiGrapplePower: 0.74,
    aiMudRate: 0.58,
    maxHp: 128,
    dot: '#f59e0b',
    swatch: 'linear-gradient(90deg, #18141c, #f59e0b)',
    detailStyle: { headgear: 'crown', pattern: 'royal' },
    palette: {
      skin: 0xd69a7c,
      gear1: 0x16141a,
      gear2: 0xeab308,
      boot: 0x1f170e,
      hair: 0x8f1526,
      eye: 0x64748b,
      lips: 0xb86b6e,
    },
  },
  {
    id: 'scarlet',
    name: 'SCARLET FURY',
    portrait: '/art/portraits/scarlet.jpg',
    style: 'High-Fly Mud Catcher',
    aiAggression: 0.68,
    aiGrapplePower: 0.48,
    aiMudRate: 0.64,
    maxHp: 100,
    dot: '#ec4899',
    swatch: 'linear-gradient(90deg, #db2777, #111827)',
    detailStyle: { headgear: 'ribbons', pattern: 'stripes' },
    palette: {
      skin: 0xe4ad8e,
      gear1: 0xdb2777,
      gear2: 0xf472b6,
      boot: 0x1f1620,
      hair: 0x7c3018,
      eye: 0x92400e,
      lips: 0xd96b82,
    },
  },
  {
    id: 'jade',
    name: 'JADE CRUSHER',
    portrait: '/art/portraits/jade.jpg',
    style: 'Catch Submission Pro',
    aiAggression: 0.76,
    aiGrapplePower: 0.70,
    aiMudRate: 0.40,
    maxHp: 118,
    dot: '#10b981',
    swatch: 'linear-gradient(90deg, #059669, #f8fafc)',
    detailStyle: { headgear: 'jade_band', pattern: 'venom' },
    palette: {
      skin: 0xc99672,
      gear1: 0x059669,
      gear2: 0xf8fafc,
      boot: 0x064e3b,
      hair: 0x09090b,
      eye: 0x10b981,
      lips: 0xbe123c,
    },
  },
  {
    id: 'nova',
    name: 'NOVA THUNDER',
    portrait: '/art/portraits/nova.jpg',
    style: 'Electric Luchadora',
    aiAggression: 0.78,
    aiGrapplePower: 0.54,
    aiMudRate: 0.66,
    maxHp: 106,
    dot: '#06b6d4',
    swatch: 'linear-gradient(90deg, #06b6d4, #e879f9)',
    detailStyle: { headgear: 'visor', pattern: 'lightning' },
    palette: {
      skin: 0xd69a74,
      gear1: 0x0891b2,
      gear2: 0xe879f9,
      boot: 0x164e63,
      hair: 0x38bdf8,
      eye: 0x22d3ee,
      lips: 0xd946ef,
    },
  },
  {
    id: 'amber',
    name: 'AMBER TITAN',
    portrait: '/art/portraits/amber.jpg',
    style: 'Heavyweight Slammer',
    aiAggression: 0.70,
    aiGrapplePower: 0.80,
    aiMudRate: 0.36,
    maxHp: 124,
    dot: '#f97316',
    swatch: 'linear-gradient(90deg, #ea580c, #fde68a)',
    detailStyle: { headgear: 'spikes', pattern: 'flames' },
    palette: {
      skin: 0xd8a07e,
      gear1: 0xa83810,
      gear2: 0xc8964e,
      boot: 0x3b1708,
      hair: 0xb83c12,
      eye: 0x451a03,
      lips: 0xb4625a,
    },
  },
  {
    id: 'merkel',
    name: 'ANGELA MERKEL',
    portrait: '/art/portraits/merkel.jpg',
    style: 'Chancellor Slammer',
    aiAggression: 0.74,
    aiGrapplePower: 0.78,
    aiMudRate: 0.52,
    maxHp: 122,
    dot: '#ef4444',
    swatch: 'linear-gradient(90deg, #111827, #dc2626, #facc15)',
    detailStyle: { headgear: 'chancellor', pattern: 'royal' },
    palette: {
      skin: 0xe6baa0,
      gear1: 0xb91c1c,
      gear2: 0xfacc15,
      boot: 0x111827,
      hair: 0xc99c62,
      eye: 0x2563eb,
      lips: 0xbe485c,
    },
  },
  {
    id: 'thatcher',
    name: 'MARGARET THATCHER',
    portrait: '/art/portraits/thatcher.jpg',
    style: 'The Iron Lady',
    aiAggression: 0.84,
    aiGrapplePower: 0.82,
    aiMudRate: 0.56,
    maxHp: 126,
    dot: '#2563eb',
    swatch: 'linear-gradient(90deg, #1e3a8a, #cbd5e1)',
    detailStyle: { headgear: 'iron_lady', pattern: 'royal' },
    palette: {
      skin: 0xe8c1a8,
      gear1: 0x253e98,
      gear2: 0x94a3b8,
      boot: 0x0f172a,
      hair: 0xd9b372,
      eye: 0x78350f,
      lips: 0xc83e5b,
    },
  },
  {
    id: 'streisand',
    name: 'BARBRA STREISAND',
    portrait: '/art/portraits/streisand.jpg',
    style: 'Broadway Diva Slammer',
    aiAggression: 0.72,
    aiGrapplePower: 0.68,
    aiMudRate: 0.62,
    maxHp: 116,
    dot: '#9333ea',
    swatch: 'linear-gradient(90deg, #6d28d9, #fde047)',
    detailStyle: { headgear: 'diva', pattern: 'royal' },
    palette: {
      skin: 0xe5b79c,
      gear1: 0x6d28d9,
      gear2: 0xfde047,
      boot: 0x2e1065,
      hair: 0xc68e53,
      eye: 0x2563eb,
      lips: 0xd94668,
    },
  },
  {
    id: 'jolie',
    name: 'ANGELINA JOLIE',
    portrait: '/art/portraits/jolie.jpg',
    style: 'Action Heroine Brawler',
    aiAggression: 0.86,
    aiGrapplePower: 0.76,
    aiMudRate: 0.58,
    maxHp: 120,
    dot: '#14b8a6',
    swatch: 'linear-gradient(90deg, #18181b, #38bdf8)',
    detailStyle: { headgear: 'raider', pattern: 'stripes' },
    palette: {
      skin: 0xdfb195,
      gear1: 0x18181b,
      gear2: 0x94a3b8,
      boot: 0x09090b,
      hair: 0x2a1b14,
      eye: 0x10b981,
      lips: 0xc95a6e,
    },
  },
  {
    id: 'elton',
    name: 'ELTON JOHN',
    portrait: '/art/portraits/elton.jpg',
    style: 'Rocketman Slammer',
    aiAggression: 0.78,
    aiGrapplePower: 0.74,
    aiMudRate: 0.64,
    maxHp: 124,
    dot: '#ec4899',
    swatch: 'linear-gradient(90deg, #f8fafc, #ec4899, #facc15)',
    detailStyle: { headgear: 'rocketman', pattern: 'royal' },
    palette: {
      skin: 0xe5b99e,
      gear1: 0xf8fafc,
      gear2: 0xec4899,
      boot: 0xfacc15,
      hair: 0xa67446,
      eye: 0x2563eb,
      lips: 0xd9757e,
    },
  },
  {
    id: 'pope',
    name: 'THE POPE',
    portrait: '/art/portraits/pope.jpg',
    style: 'Pontiff Powerhouse',
    aiAggression: 0.76,
    aiGrapplePower: 0.80,
    aiMudRate: 0.60,
    maxHp: 128,
    dot: '#facc15',
    swatch: 'linear-gradient(90deg, #f8fafc, #facc15, #dc2626)',
    detailStyle: { headgear: 'pontiff', pattern: 'royal' },
    palette: {
      skin: 0xe8c4aa,
      gear1: 0xf8fafc,
      gear2: 0xfacc15,
      boot: 0xb91c1c,
      hair: 0xe2e8f0,
      eye: 0x475569,
      lips: 0xc97b7b,
    },
  },
  {
    id: 'freddie',
    name: 'FREDDIE MERCURY',
    portrait: '/art/portraits/freddie.jpg',
    style: 'Champion of the Mud',
    aiAggression: 0.85,
    aiGrapplePower: 0.78,
    aiMudRate: 0.62,
    maxHp: 126,
    dot: '#facc15',
    swatch: 'linear-gradient(90deg, #facc15, #f8fafc, #dc2626)',
    detailStyle: { headgear: 'freddie', pattern: 'stripes' },
    palette: {
      skin: 0xd9a482,
      gear1: 0xfacc15,
      gear2: 0xf8fafc,
      boot: 0x18181b,
      hair: 0x14131a,
      eye: 0x3b2314,
      lips: 0xb56666,
    },
  },
  {
    id: 'derek',
    name: 'DEREK',
    portrait: '/art/portraits/derek.jpg',
    style: 'Two Bros Spark Powerhouse',
    aiAggression: 0.84,
    aiGrapplePower: 0.84,
    aiMudRate: 0.64,
    maxHp: 130,
    dot: '#38bdf8',
    swatch: 'linear-gradient(90deg, #1e3a8a, #38bdf8, #e2e8f0)',
    detailStyle: { headgear: 'derek_bun', pattern: 'lightning' },
    palette: {
      skin: 0xe2b394,
      gear1: 0x1e3a8a,
      gear2: 0x38bdf8,
      boot: 0x1e1b24,
      hair: 0xd9b36c,
      eye: 0x38bdf8,
      lips: 0xc97b74,
    },
  },
  {
    id: 'carlo',
    name: 'CARLO',
    portrait: '/art/portraits/carlo.jpg',
    style: 'Two Bros Guitar Brawler',
    aiAggression: 0.86,
    aiGrapplePower: 0.82,
    aiMudRate: 0.66,
    maxHp: 130,
    dot: '#f59e0b',
    swatch: 'linear-gradient(90deg, #18181b, #f59e0b, #dc2626)',
    detailStyle: { headgear: 'carlo_rock', pattern: 'flames' },
    palette: {
      skin: 0xdba584,
      gear1: 0x18181b,
      gear2: 0xf59e0b,
      boot: 0x111114,
      hair: 0xb98d52,
      eye: 0x78492a,
      lips: 0xc27670,
    },
  },
  {
    id: 'yourmom',
    name: 'YOUR MOM',
    portrait: '/art/portraits/yourmom.jpg',
    style: 'Chancla & Apron Powerhouse',
    aiAggression: 0.88,
    aiGrapplePower: 0.86,
    aiMudRate: 0.68,
    maxHp: 132,
    dot: '#ec4899',
    swatch: 'linear-gradient(90deg, #ec4899, #facc15, #f8fafc)',
    detailStyle: { headgear: 'mom_boss', pattern: 'royal' },
    palette: {
      skin: 0xe3b496,
      gear1: 0xec4899,
      gear2: 0xfacc15,
      boot: 0x831843,
      hair: 0x6b3220,
      eye: 0x5c361e,
      lips: 0xd9467a,
    },
  },
  {
    id: 'littlesis',
    name: 'YOUR LITTLE SIS',
    portrait: '/art/portraits/littlesis.jpg',
    style: 'Chaotic Punk Speedster',
    aiAggression: 0.90,
    aiGrapplePower: 0.72,
    aiMudRate: 0.76,
    maxHp: 118,
    dot: '#14b8a6',
    swatch: 'linear-gradient(90deg, #14b8a6, #f43f5e, #18181b)',
    detailStyle: { headgear: 'sis_punk', pattern: 'lightning' },
    palette: {
      skin: 0xe5baa0,
      gear1: 0x14b8a6,
      gear2: 0xf43f5e,
      boot: 0x18181b,
      hair: 0x181b24,
      eye: 0x14b8a6,
      lips: 0xe14d74,
    },
  },
  {
    id: 'gayson',
    name: 'YOUR GAY SON',
    portrait: '/art/portraits/gayson.jpg',
    style: 'Prismatic Ring Champion',
    aiAggression: 0.85,
    aiGrapplePower: 0.84,
    aiMudRate: 0.65,
    maxHp: 128,
    dot: '#a855f7',
    swatch: 'linear-gradient(90deg, #ef4444, #f59e0b, #22c55e, #38bdf8, #a855f7)',
    detailStyle: { headgear: 'son_pride', pattern: 'stripes' },
    palette: {
      skin: 0xe0b090,
      gear1: 0x6d28d9,
      gear2: 0xe2e8f0,
      boot: 0x1e1b4b,
      hair: 0x3b2618,
      eye: 0x5c361e,
      lips: 0xc27670,
    },
  },
  {
    id: 'lesbiandaughter',
    name: 'YOUR LESBIAN DAUGHTER',
    portrait: '/art/portraits/lesbiandaughter.jpg',
    style: 'Powerhouse Brawler Champion',
    aiAggression: 0.88,
    aiGrapplePower: 0.86,
    aiMudRate: 0.66,
    maxHp: 130,
    dot: '#f97316',
    swatch: 'linear-gradient(90deg, #f97316, #f8fafc, #c026d3, #581c87)',
    detailStyle: { headgear: 'daughter_pride', pattern: 'flames' },
    palette: {
      skin: 0xe3b698,
      gear1: 0xea580c,
      gear2: 0x581c87,
      boot: 0x18181b,
      hair: 0x5b2416,
      eye: 0x65a30d,
      lips: 0xc9736b,
    },
  },
  {
    id: 'natalia',
    name: 'NATALIA',
    portrait: '/art/portraits/natalia.jpg',
    style: 'Crimson Velvet Striker',
    aiAggression: 0.87,
    aiGrapplePower: 0.83,
    aiMudRate: 0.67,
    maxHp: 126,
    dot: '#e11d48',
    swatch: 'linear-gradient(90deg, #be123c, #18181b, #facc15)',
    detailStyle: { headgear: 'natalia_queen', pattern: 'royal' },
    palette: {
      skin: 0xe8bfa3,
      gear1: 0xbe123c,
      gear2: 0xfacc15,
      boot: 0x18181b,
      hair: 0x261712,
      eye: 0x10b981,
      lips: 0xbe123c,
    },
  },
  {
    id: 'dylan',
    name: 'DYLAN MULVANEY',
    portrait: '/art/portraits/dylan.jpg',
    style: 'Broadway Glam Twirler',
    aiAggression: 0.80,
    aiGrapplePower: 0.72,
    aiMudRate: 0.74,
    maxHp: 118,
    dot: '#f472b6',
    swatch: 'linear-gradient(90deg, #f472b6, #f8fafc, #fde047)',
    detailStyle: { headgear: 'dylan_glam', pattern: 'royal' },
    palette: {
      skin: 0xe8bfa5,
      gear1: 0xf472b6,
      gear2: 0xfef08a,
      boot: 0xf8fafc,
      hair: 0x4a2e1f,
      eye: 0x6b4423,
      lips: 0xe11d48,
    },
  },
  {
    id: 'garrison',
    name: 'MR. GARRISON',
    portrait: '/art/portraits/garrison.jpg',
    style: '4th Grade Classroom Brawler',
    aiAggression: 0.89,
    aiGrapplePower: 0.80,
    aiMudRate: 0.68,
    maxHp: 124,
    dot: '#22c55e',
    swatch: 'linear-gradient(90deg, #166534, #22c55e, #d6b98c)',
    detailStyle: { headgear: 'garrison_teach', pattern: 'stripes' },
    palette: {
      skin: 0xe8bfa2,
      gear1: 0x2e7d32,
      gear2: 0xd6b98c,
      boot: 0x3b2618,
      hair: 0xcbd5e1,
      eye: 0x334155,
      lips: 0xc47b74,
    },
  },
  {
    id: 'hillary',
    name: 'HILLARY CLINTON',
    portrait: '/art/portraits/hillary.jpg',
    style: 'Pantsuit Power Slammer',
    aiAggression: 0.85,
    aiGrapplePower: 0.82,
    aiMudRate: 0.62,
    maxHp: 124,
    dot: '#2563eb',
    swatch: 'linear-gradient(90deg, #1d4ed8, #dc2626, #facc15)',
    detailStyle: { headgear: 'hillary_suit', pattern: 'royal' },
    palette: {
      skin: 0xe8c1a8,
      gear1: 0x1d4ed8,
      gear2: 0xfacc15,
      boot: 0x1e293b,
      hair: 0xe7c873,
      eye: 0x2563eb,
      lips: 0xc94a64,
    },
  },
  {
    id: 'teresa',
    name: 'MOTHER TERESA',
    portrait: '/art/portraits/teresa.jpg',
    style: 'Saintly Mud Miracle',
    aiAggression: 0.78,
    aiGrapplePower: 0.86,
    aiMudRate: 0.74,
    maxHp: 130,
    dot: '#38bdf8',
    swatch: 'linear-gradient(90deg, #f8fafc, #1d4ed8, #94a3b8)',
    detailStyle: { headgear: 'teresa_habit', pattern: 'stripes' },
    palette: {
      skin: 0xd9ae91,
      gear1: 0xf1f5f9,
      gear2: 0x1d4ed8,
      boot: 0x3b2618,
      hair: 0xe2e8f0,
      eye: 0x3b2416,
      lips: 0xb8746e,
    },
  },
  {
    id: 'mia',
    name: 'MIA KHALIFA',
    portrait: '/art/portraits/mia.jpg',
    style: 'Showstopper Mud Striker',
    aiAggression: 0.84,
    aiGrapplePower: 0.76,
    aiMudRate: 0.72,
    maxHp: 120,
    dot: '#e11d48',
    swatch: 'linear-gradient(90deg, #be123c, #18181b, #facc15)',
    detailStyle: { headgear: 'mia_specs', pattern: 'venom' },
    palette: {
      skin: 0xc99170,
      gear1: 0xbe123c,
      gear2: 0xfacc15,
      boot: 0x141418,
      hair: 0x160f0d,
      eye: 0x3b2314,
      lips: 0xb8485c,
    },
  },
];

const VIP_PORTRAIT_URL = '/art/vip_mr_golden_rose.jpg';

const ROUND_LABELS = ['QUARTERFINAL', 'SEMIFINAL', 'GRAND FINAL'];
const RING_Y = 1.04;
const PIT_LIMIT = 3.05;

const ARENA_THEMES = {
  midnight: {
    id: 'midnight',
    label: '🌃 PPV MIDNIGHT',
    bg: 0x04020a,
    fog: 0x060410,
    hemiSky: 0xa5b4fc,
    hemiGround: 0x241007,
    keyColor: 0xfff8f0,
    keyIntensity: 48,
    rimL: 0xff2452,
    rimR: 0x00d8ff,
    crowdL: 0xc02648,
    crowdR: 0x0284c7,
    mudBounce: 0x6b3214,
    mudTint: 0xffffff,
    mudClearcoat: 0.95,
    ledFront: 0xeab308,
    ledL: 0xef2346,
    ledR: 0x06d6f5,
    beamL: 0xff2244,
    beamR: 0x06d6f5,
    beamAccent: 0xfbbf24,
  },
  bayou: {
    id: 'bayou',
    label: '🧪 TOXIC BAYOU',
    bg: 0x030e09,
    fog: 0x04150d,
    hemiSky: 0x6ee7b7,
    hemiGround: 0x102514,
    keyColor: 0xe8fff1,
    keyIntensity: 45,
    rimL: 0x22c55e,
    rimR: 0xa855f7,
    crowdL: 0x15803d,
    crowdR: 0x7e22ce,
    mudBounce: 0x1f6b32,
    mudTint: 0x99d999,
    mudClearcoat: 1.0,
    ledFront: 0x22c55e,
    ledL: 0x4ade80,
    ledR: 0xc084fc,
    beamL: 0x22c55e,
    beamR: 0xa855f7,
    beamAccent: 0x84cc16,
  },
  blood_moon: {
    id: 'blood_moon',
    label: '🩸 BLOOD MOON',
    bg: 0x120205,
    fog: 0x1a0308,
    hemiSky: 0xfca5a5,
    hemiGround: 0x2b0a07,
    keyColor: 0xffe4d6,
    keyIntensity: 50,
    rimL: 0xff1e3c,
    rimR: 0xf97316,
    crowdL: 0xb91c1c,
    crowdR: 0xc2410c,
    mudBounce: 0x8a1c0c,
    mudTint: 0xd99b8c,
    mudClearcoat: 0.92,
    ledFront: 0xef4444,
    ledL: 0xff1e3c,
    ledR: 0xf97316,
    beamL: 0xff1e3c,
    beamR: 0xf97316,
    beamAccent: 0xfacc15,
  },
  royal_gold: {
    id: 'royal_gold',
    label: '👑 ROYAL VIP',
    bg: 0x0b0714,
    fog: 0x120b1e,
    hemiSky: 0xfde68a,
    hemiGround: 0x2a1808,
    keyColor: 0xfff4d6,
    keyIntensity: 52,
    rimL: 0xfacc15,
    rimR: 0xec4899,
    crowdL: 0xd97706,
    crowdR: 0x9d174d,
    mudBounce: 0x8a5a18,
    mudTint: 0xf2d9b3,
    mudClearcoat: 1.0,
    ledFront: 0xfde047,
    ledL: 0xf59e0b,
    ledR: 0xf472b6,
    beamL: 0xfacc15,
    beamR: 0xec4899,
    beamAccent: 0xfef08a,
    moteColA: 0xfde047,
    moteColB: 0xf472b6,
  },
  cyber_neon: {
    id: 'cyber_neon',
    label: '⚡ CYBER NEON',
    bg: 0x050214,
    fog: 0x08041d,
    hemiSky: 0x67e8f9,
    hemiGround: 0x260830,
    keyColor: 0xf5f3ff,
    keyIntensity: 49,
    rimL: 0xe879f9,
    rimR: 0x22d3ee,
    crowdL: 0xa21caf,
    crowdR: 0x0891b2,
    mudBounce: 0x581c87,
    mudTint: 0xc4b5fd,
    mudClearcoat: 1.0,
    ledFront: 0x22d3ee,
    ledL: 0xe879f9,
    ledR: 0x38bdf8,
    beamL: 0xe879f9,
    beamR: 0x22d3ee,
    beamAccent: 0x818cf8,
    moteColA: 0x22d3ee,
    moteColB: 0xe879f9,
  },
  inferno_cage: {
    id: 'inferno_cage',
    label: '🔥 INFERNO PIT',
    bg: 0x140402,
    fog: 0x1e0703,
    hemiSky: 0xfdba74,
    hemiGround: 0x380d04,
    keyColor: 0xffedd5,
    keyIntensity: 53,
    rimL: 0xf97316,
    rimR: 0xef4444,
    crowdL: 0xc2410c,
    crowdR: 0x991b1b,
    mudBounce: 0x9a3412,
    mudTint: 0xd69e7e,
    mudClearcoat: 0.94,
    ledFront: 0xf97316,
    ledL: 0xef4444,
    ledR: 0xfacc15,
    beamL: 0xf97316,
    beamR: 0xef4444,
    beamAccent: 0xfde047,
    moteColA: 0xf97316,
    moteColB: 0xfacc15,
  },
};

const ARENA_THEME_ORDER = ['midnight', 'bayou', 'blood_moon', 'royal_gold', 'cyber_neon', 'inferno_cage'];
const CAMERA_MODES = [
  { id: 'broadcast', label: 'BROADCAST' },
  { id: 'ringside', label: 'RINGSIDE' },
  { id: 'tactical', label: 'TACTICAL' },
];
const DOJO_MODES = [
  { id: 'standing', label: '🤖 DUMMY: STANDING' },
  { id: 'mud_throw', label: '🧤 DUMMY: THROW MUD' },
  { id: 'attack', label: '🛡 DUMMY: ATTACK (PARRY)' },
  { id: 'spar', label: '🥊 DUMMY: LIVE SPAR' },
];

const DIFFICULTY_PROFILES = {
  rookie: {
    id: 'rookie',
    label: 'ROOKIE',
    thinkMin: 0.62,
    thinkSpan: 0.65,
    aggroMult: 0.72,
    blockChance: 0.14,
    catchChance: 0.12,
    trickChance: 0.16,
    grappleMult: 0.72,
    moveSpeedMult: 0.88,
  },
  pro: {
    id: 'pro',
    label: 'PRO',
    thinkMin: 0.40,
    thinkSpan: 0.48,
    aggroMult: 1.0,
    blockChance: 0.34,
    catchChance: 0.36,
    trickChance: 0.34,
    grappleMult: 1.0,
    moveSpeedMult: 1.0,
  },
  brutal: {
    id: 'brutal',
    label: '☠️ BRUTAL',
    thinkMin: 0.24,
    thinkSpan: 0.32,
    aggroMult: 1.24,
    blockChance: 0.56,
    catchChance: 0.64,
    trickChance: 0.52,
    grappleMult: 1.28,
    moveSpeedMult: 1.12,
  },
};

const DIFFICULTY_ORDER = ['rookie', 'pro', 'brutal'];
const GFX_QUALITY_ORDER = ['auto', 'ultra', 'balanced', 'performance'];

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

class MudCatchingGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this._isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    if (this._isMobile) {
      document.documentElement.classList.add('is-mobile-touch');
    }
    this._maxDpr = this._isMobile ? 1.25 : 2;
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this._maxDpr));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this._frameCount = 0;
    this._baseFov = 40;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x04020a);
    this.scene.fog = new THREE.FogExp2(0x060410, 0.023);

    this.camera = new THREE.PerspectiveCamera(this._baseFov, window.innerWidth / window.innerHeight, 0.1, 100);
    this.camera.position.set(0, 4.6, 8.2);
    this.cameraLook = new THREE.Vector3(0, 1.6, 0);
    this.camera.lookAt(this.cameraLook);
    this.frontRopes = [];
    this.stadiumCrowd = null;

    this._setupArenaEnvironment();
    this._setupPostProcessing();

    this.effects = new EffectsManager(this.scene, RING_Y);
    this.vipAward = new VipGentlemanAward(this.scene, RING_Y);
    this.clock = new THREE.Clock();

    // Load persistent saved progress
    this.save = loadProgress();
    sfx.musicMuted = Boolean(this.save.musicMuted);
    sfx.muted = Boolean(this.save.muted);

    // Game state
    this.mode = 'loading'; // loading | menu | bracket | trophy | vip_stage | playing | grapple | pin | finish_her | fatality | finished
    this.gameMode = 'face_to_face'; // 'face_to_face' | 'tournament' | 'vs_death'
    this.twoPlayer = false;
    this.toTheDeath = false;
    this.finishHerState = null;
    this.fatalityState = null;
    this.introStartTime = performance.now();
    this.introFallbackStart = performance.now();
    this.introDismissed = false;
    this.introAudio = null;
    this.introAudioStarted = false;
    this.introAudioBlocked = false;
    this.introAudioFailed = false;
    this.introDismissTimer = null;
    this.introSyncRaf = null;
    this.introCueNodes = [];
    this.assetsReady = false;
    this.selectedPlayerIdx = Math.min(ROSTER.length - 1, Math.max(0, this.save.selectedPlayerIdx || 0));
    this.selectedRivalIdx = Math.min(ROSTER.length - 1, Math.max(0, this.save.selectedRivalIdx || 1));
    if (this.selectedRivalIdx === this.selectedPlayerIdx) {
      this.selectedRivalIdx = (this.selectedPlayerIdx + 1) % ROSTER.length;
    }
    this.currentOpponent = ROSTER[this.selectedRivalIdx];

    // Restore unfinished tournament bracket if saved
    this.tournament = deserializeTournament(this.save.activeTournament, ROSTER);

    this.matchTimer = 90;
    this.ROUND_DURATION = 90;
    this.boutRound = 1;
    this.roundWins = { p1: 0, p2: 0 };
    this.roundScore = { p1: 0, p2: 0 };
    this.totalScore = { p1: 0, p2: 0 };
    this.roundOverTimer = 0;
    this._boingFlashTimer = 0;
    this._baseRoundLabel = 'MUDSLAM 3';
    this.keys = new Set();
    this.projectiles = [];
    this.mudSurface = null;
    this.mudBaseY = null;
    this.beltObj = null;
    this.mudGlobTemplate = null;

    this.grappleMeter = 50;
    this.grappleTimer = 0;
    this.grappleThrowChoice = 'slam'; // 'slam' (K/G) | 'suplex' (J/F) | 'dunk' (L/H)
    this.grappleThrowChoiceP2 = 'slam';
    this.pinState = null;

    this.comboCount = 0;
    this.comboTimer = 0;
    this.lastMoveLabel = '';
    this.lastKeyTimes = {};
    this.lastKeyTimesP2 = {};
    this.prePauseMode = 'playing';

    this.stats = { slams: 0, mudCatches: 0, ropeHits: 0 };

    this.aiDecisionTimer = 0.6;
    this.aiGoal = 'approach';
    this.aiStrafeDir = 1;
    this.calloutTimer = 0;
    this.toastTimer = 0;

    // Real-time WebRTC P2P Online Multiplayer state
    this.remoteInput = { ix: 0, iz: 0, block: false };
    this._guestTargetP1 = null;
    this._guestTargetP2 = null;
    this._guestProjPool = [];
    this._netSendAccum = 0;
    this._guestInputAccum = 0;
    this._lastGuestInputSig = '';
    this._onlineGuestReady = false;
    this._pendingInviteRoom = normalizeRoomCode(new URLSearchParams(window.location.search).get('room') || '');
    this.net = new OnlineMultiplayer({
      onRoomReady: (code) => this._onOnlineRoomReady(code),
      onStatus: (kind, text) => this._setOnlineStatus(kind, text),
      onConnected: (role, code) => this._onOnlineConnected(role, code),
      onPing: (ms) => this._onOnlinePing(ms),
      onMessage: (msg) => this._handleOnlineMessage(msg),
      onError: (msg) => this._onOnlineError(msg),
      onDisconnected: (msg) => this._onOnlineDisconnected(msg),
    });

    // Hardware Gamepad API + Virtual On-Screen Arcade Controller
    this.controller = new ControllerManager({
      onConnectionChange: (pads, ev) => this._onControllerConnectionChange(pads, ev),
      onAction: (slot, action) => this._handleControllerAction(slot, action),
      onNav: (slot, dir) => this._handleControllerNav(slot, dir),
    });
    this.controller.virtualEnabled =
      this.save.virtualController !== undefined
        ? Boolean(this.save.virtualController)
        : Boolean(this._isMobile);
    this.controller.rumbleEnabled = this.save.controllerRumble !== false;
    this.controller.applySavedConfig(this.save.gamepadPreset, this.save.gamepadBindings);
    this._ctrlReturnMode = null;
    this._gpFocusEl = null;
    this._gpFighterSide = 0; // 0 = P1 grid, 1 = Rival/P2 grid, 2 = bottom action buttons
    this._gpActive = false;
    this._gpLastOverlay = null;

    // v2.3/v2.4/v2.5 Arena Theme, Hazards, Survival, Camera, Crowd Frenzy, Dojo & Audio state
    this.arenaTheme = ARENA_THEMES[this.save.arenaTheme] ? this.save.arenaTheme : 'midnight';
    this.arenaHazards = this.save.arenaHazards !== false;
    this.cameraMode = CAMERA_MODES.some((c) => c.id === this.save.cameraMode) ? this.save.cameraMode : 'broadcast';
    this.difficulty = DIFFICULTY_PROFILES[this.save.difficulty] ? this.save.difficulty : 'pro';
    this.graphicsQuality = GFX_QUALITY_ORDER.includes(this.save.graphicsQuality) ? this.save.graphicsQuality : 'auto';
    this.showFps = Boolean(this.save.showFps);
    sfx.setBgmVolume(typeof this.save.bgmVolume === 'number' ? this.save.bgmVolume : 0.72);
    sfx.setVoiceVolume(typeof this.save.voiceVolume === 'number' ? this.save.voiceVolume : 0.96);
    this.survivalWave = 0;
    this.survivalScore = 0;
    this._survivalUsedIds = [];
    this.isTraining = false;
    this.dojoDummyMode = 'standing';
    this._dojoTimer = 1.6;
    this._dojoIdleHeal = 0;
    this.crowdHype = 0;
    this.crowdFrenzyTimer = 0;
    this._introCountdown = 0;
    this._introLastNum = 0;
    this._slowMoTimer = 0;
    this._slowMoScale = 1;
    this._arenaHazard = null;
    this._hazardCooldown = 11;
    this._arenaPickup = null;
    this._pickupCooldown = 14;
    this._rageTimers = { p1: 0, p2: 0 };
    this._p1HpTrail = 100;
    this._p2HpTrail = 100;
    this._fpsFrames = 0;
    this._fpsLast = performance.now();
    this._dmgPopups = [];
    this._projVec = new THREE.Vector3();

    this._setupLights();
    this._bindUI();
    this._bindInput();
    this._applyGraphicsQuality(this.graphicsQuality, false);
    this._applyArenaTheme(this.arenaTheme, false);
    this._loadAssets();

    // Native macOS / desktop wrapper command bridge
    window.mudslamNative = (cmd, payload) => this._handleNativeCommand(cmd, payload);

    window.addEventListener('resize', () => this._onResize());
    window.addEventListener('orientationchange', () => setTimeout(() => this._onResize(), 150));
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', () => this._onResize());
    }
  }

  _setupArenaEnvironment() {
    // Bake a high-contrast dark PPV arena IBL cubemap with crisp studio light strips so wet mud & satin gleam without washing out!
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      pmrem.compileEquirectangularShader();
      const envScene = new THREE.Scene();
      envScene.background = new THREE.Color(0x05030b);

      const addPanel = (pos, rot, w, h, color, intensity = 1.8) => {
        const mat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(color).multiplyScalar(intensity),
          side: THREE.DoubleSide,
        });
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
        m.position.set(...pos);
        m.rotation.set(...rot);
        envScene.add(m);
      };

      // Tight overhead studio truss light strips (sharp specular glints on wet mud & chrome, not milky diffuse glare)
      addPanel([0, 10.5, -2.2], [Math.PI / 2, 0, 0], 6.5, 1.4, 0xfff3de, 2.2);
      addPanel([0, 10.5, 2.6], [Math.PI / 2, 0, 0], 6.5, 1.2, 0xffe8c2, 1.6);
      // Iconic crimson-red left & electric-cyan right arena accent strips
      addPanel([-11.5, 4.5, -3], [0, Math.PI / 2, 0], 9.5, 2.8, 0xff2244, 2.1);
      addPanel([11.5, 4.5, -3], [0, -Math.PI / 2, 0], 9.5, 2.8, 0x06d6f5, 2.1);
      // Warm gold Titantron accent behind ring + subtle dark cool front fill
      addPanel([0, 4.8, -11.5], [0, 0, 0], 9.0, 3.6, 0xfbbf24, 1.45);
      addPanel([0, 4.2, 11.5], [0, Math.PI, 0], 7.0, 2.5, 0x3b4860, 0.55);
      // Deep warm mud bounce floor
      addPanel([0, -4.5, 0], [-Math.PI / 2, 0, 0], 18, 18, 0x261206, 0.65);

      const envRT = pmrem.fromScene(envScene, 0.035);
      this.scene.environment = envRT.texture;
      this.scene.environmentIntensity = 0.56;
      pmrem.dispose();
    } catch (err) {
      console.warn('Arena IBL skipped:', err);
    }
  }

  _setupPostProcessing() {
    this.composer = null;
    this.bloomPass = null;
    this.gradePass = null;
    // On mobile GPUs (e.g. Galaxy A16 Mali-G57), direct ACESFilmic WebGL rendering avoids
    // heavy HalfFloat MSAA + multi-pass bloom overhead and keeps frame rates smooth.
    if (this._isMobile) return;
    try {
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      const dpr = Math.min(window.devicePixelRatio || 1, this._maxDpr);
      const isWebGL2 = this.renderer.capabilities.isWebGL2;
      const msaaSamples = isWebGL2 ? Math.min(4, this.renderer.capabilities.maxSamples || 0) : 0;
      const rt = new THREE.WebGLRenderTarget(Math.round(w * dpr), Math.round(h * dpr), {
        type: THREE.HalfFloatType,
        samples: msaaSamples,
      });
      this.composer = new EffectComposer(this.renderer, rt);
      this.composer.setPixelRatio(dpr);
      this.composer.setSize(w, h);

      const renderPass = new RenderPass(this.scene, this.camera);
      // Threshold 1.08 ensures ONLY HDR emissive neon/sparks/flashes bloom — never fighters, ropes, or mud!
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.22, 0.44, 1.08);
      const outputPass = new OutputPass();
      this.gradePass = new ShaderPass(BroadcastGradeShader);

      this.composer.addPass(renderPass);
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(outputPass);
      this.composer.addPass(this.gradePass);
    } catch (err) {
      console.warn('Post-processing fallback to direct render:', err);
      this.composer = null;
    }
  }

  _setupLights() {
    this.hemiLight = new THREE.HemisphereLight(0xa5b4fc, 0x241007, 0.36);
    this.scene.add(this.hemiLight);

    // Sculpted overhead PPV ring key spotlight — clean neutral studio white so mud stays rich chocolate & skin looks natural!
    const key = new THREE.SpotLight(0xfff8f0, 48, 28, Math.PI / 3.3, 0.65, 1.32);
    key.position.set(0, 9.2, 1.6);
    key.target.position.set(0, 1.0, 0);
    key.castShadow = true;
    const shadowRes = this._isMobile ? 1024 : 2048;
    key.shadow.mapSize.set(shadowRes, shadowRes);
    key.shadow.bias = -0.00025;
    key.shadow.normalBias = 0.022;
    key.shadow.radius = 3.0;
    this.keyLight = key;
    this.scene.add(key, key.target);

    // Silky crimson left & electric cyan right rim lights carving crisp silhouettes without blowing out mud corners
    const rimRed = new THREE.SpotLight(0xff2452, 26, 26, Math.PI / 2.7, 0.72, 1.38);
    rimRed.position.set(-7.6, 6.8, -5.0);
    rimRed.target.position.set(0, 1.5, 0);
    this.rimRed = rimRed;
    this.scene.add(rimRed, rimRed.target);

    const rimCyan = new THREE.SpotLight(0x00d8ff, 26, 26, Math.PI / 2.7, 0.72, 1.38);
    rimCyan.position.set(7.6, 6.8, -5.0);
    rimCyan.target.position.set(0, 1.5, 0);
    this.rimCyan = rimCyan;
    this.scene.add(rimCyan, rimCyan.target);

    // Subtle colored stadium audience washes so the packed cheering crowd silhouettes pop cleanly in the dark arena
    const crowdWashL = new THREE.PointLight(0xc02648, 12, 18, 1.6);
    crowdWashL.position.set(-10.2, 5.2, -1.5);
    const crowdWashR = new THREE.PointLight(0x0284c7, 12, 18, 1.6);
    crowdWashR.position.set(10.2, 5.2, -1.5);
    this.crowdWashL = crowdWashL;
    this.crowdWashR = crowdWashR;
    this.scene.add(crowdWashL, crowdWashR);

    // Balanced broadcast front fill so fighter faces & outfits stay readable and vibrant
    const fill = new THREE.DirectionalLight(0xfff1e0, 0.44);
    fill.position.set(1.4, 4.4, 9.0);
    this.scene.add(fill);

    // Subtle warm mud-pit bounce light
    this.mudBounceLight = new THREE.PointLight(0x6b3214, 1.8, 10, 1.8);
    this.mudBounceLight.position.set(0, RING_Y + 0.5, 0.4);
    this.scene.add(this.mudBounceLight);
  }

  _applyArenaTheme(themeId, persist = true) {
    const t = ARENA_THEMES[themeId] || ARENA_THEMES.midnight;
    this.arenaTheme = t.id;
    this.scene.background.setHex(t.bg);
    if (this.scene.fog) this.scene.fog.color.setHex(t.fog);
    if (this.hemiLight) {
      this.hemiLight.color.setHex(t.hemiSky);
      this.hemiLight.groundColor.setHex(t.hemiGround);
    }
    if (this.keyLight) {
      this.keyLight.color.setHex(t.keyColor);
      this.keyLight.intensity = t.keyIntensity;
    }
    if (this.rimRed) this.rimRed.color.setHex(t.rimL);
    if (this.rimCyan) this.rimCyan.color.setHex(t.rimR);
    if (this.crowdWashL) this.crowdWashL.color.setHex(t.crowdL);
    if (this.crowdWashR) this.crowdWashR.color.setHex(t.crowdR);
    if (this.mudBounceLight) this.mudBounceLight.color.setHex(t.mudBounce);
    if (this.mudSurface?.material) {
      this.mudSurface.material.color.setHex(t.mudTint);
      if ('clearcoat' in this.mudSurface.material) {
        this.mudSurface.material.clearcoat = t.mudClearcoat;
      }
      this.mudSurface.material.needsUpdate = true;
    }
    if (this.arenaLedMats && this.arenaLedMats.length >= 4) {
      this.arenaLedMats[0].baseColor.setHex(t.ledFront);
      this.arenaLedMats[1].baseColor.setHex(t.ledFront);
      this.arenaLedMats[2].baseColor.setHex(t.ledL);
      this.arenaLedMats[3].baseColor.setHex(t.ledR);
    }
    if (this.volBeams && this.volBeams.length >= 4) {
      this.volBeams[0].mesh.material.uniforms.uColor.value.setHex(t.beamL);
      this.volBeams[1].mesh.material.uniforms.uColor.value.setHex(t.beamR);
      this.volBeams[2].mesh.material.uniforms.uColor.value.setHex(t.beamAccent);
      this.volBeams[3].mesh.material.uniforms.uColor.value.setHex(t.beamAccent);
    }
    if (this.arenaMotes?.geometry?.attributes?.color) {
      const colAttr = this.arenaMotes.geometry.attributes.color;
      const cA = new THREE.Color(t.moteColA ?? t.beamAccent ?? 0xfde047);
      const cB = new THREE.Color(t.moteColB ?? t.beamL ?? 0xff2244);
      const tmp = new THREE.Color();
      for (let i = 0; i < colAttr.count; i++) {
        tmp.copy(i % 2 === 0 ? cA : cB);
        colAttr.setXYZ(i, tmp.r, tmp.g, tmp.b);
      }
      colAttr.needsUpdate = true;
    }
    document.querySelectorAll('[data-arena]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.arena === t.id);
    });
    if (this.elPauseArenaBtn) {
      this.elPauseArenaBtn.textContent = `🏟 ARENA: ${t.label}`;
    }
    if (persist) this._persist(false);
  }

  _applyDifficulty(diffId, persist = true) {
    const d = DIFFICULTY_PROFILES[diffId] || DIFFICULTY_PROFILES.pro;
    this.difficulty = d.id;
    document.querySelectorAll('[data-diff]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.diff === d.id);
    });
    if (this.elPauseDiffBtn) {
      this.elPauseDiffBtn.textContent = `🔥 CPU AI: ${d.label}`;
    }
    if (persist) this._persist(false);
  }

  _applyGraphicsQuality(quality = 'auto', persist = true) {
    const q = GFX_QUALITY_ORDER.includes(quality) ? quality : 'auto';
    this.graphicsQuality = q;
    const eff = q === 'auto' ? (this._isMobile ? 'balanced' : 'ultra') : q;

    if (eff === 'ultra') {
      this._maxDpr = this._isMobile ? 1.5 : 2.0;
      this.renderer.shadowMap.enabled = true;
      if (!this.composer && !this._isMobile) {
        this._setupPostProcessing();
      }
      if (this.bloomPass) this.bloomPass.enabled = true;
    } else if (eff === 'balanced') {
      this._maxDpr = this._isMobile ? 1.25 : 1.5;
      this.renderer.shadowMap.enabled = true;
      if (this.bloomPass) this.bloomPass.enabled = false;
    } else {
      this._maxDpr = 1.0;
      this.renderer.shadowMap.enabled = false;
      this.composer = null;
      this.bloomPass = null;
      this.gradePass = null;
    }
    this._onResize();

    if (this.elPauseGfxBtn) {
      this.elPauseGfxBtn.textContent = `✨ GRAPHICS: ${q.toUpperCase()}`;
    }
    if (persist) this._persist(false);
  }

  _syncFpsUI() {
    if (this.elFpsBadge) {
      this.elFpsBadge.classList.toggle('hidden', !this.showFps);
    }
    if (this.elPauseFpsBtn) {
      this.elPauseFpsBtn.classList.toggle('active', this.showFps);
      this.elPauseFpsBtn.textContent = this.showFps ? '📊 FPS COUNTER: ON' : '📊 FPS COUNTER: OFF';
    }
  }

  _handleNativeCommand(cmd) {
    if (cmd === 'togglePause') {
      if (['playing', 'grapple', 'pin', 'finish_her', 'pause'].includes(this.mode)) {
        this._togglePauseMenu();
      }
    } else if (cmd === 'toggleMoves') {
      if (['playing', 'grapple', 'pin', 'moves_pause'].includes(this.mode)) {
        this._toggleMovesOverlay();
      }
    } else if (cmd === 'toggleMusic') {
      document.getElementById('music-btn')?.click();
    } else if (cmd === 'toggleVoice') {
      document.getElementById('voice-btn')?.click();
    } else if (cmd === 'toggleMute') {
      document.getElementById('mute-btn')?.click();
    } else if (cmd === 'cycleArena') {
      const idx = (ARENA_THEME_ORDER.indexOf(this.arenaTheme) + 1) % ARENA_THEME_ORDER.length;
      const next = ARENA_THEME_ORDER[idx];
      this._applyArenaTheme(next, true);
      this._showToast(`🏟 ARENA: ${ARENA_THEMES[next].label}`);
    } else if (cmd === 'toggleHazards') {
      this.arenaHazards = !this.arenaHazards;
      if (!this.arenaHazards) this._clearArenaHazardsAndPickups();
      if (this._syncHazardsUI) this._syncHazardsUI();
      this._persist(false);
      this._showToast(this.arenaHazards ? '🌋 ARENA HAZARDS & DROPS: ON' : '🛡 ARENA HAZARDS & DROPS: OFF');
    } else if (cmd === 'cycleCamera') {
      this._cycleCameraMode();
    } else if (cmd === 'openDojo') {
      sfx.init();
      sfx.startMusic();
      this._startPracticeDojo();
    } else if (cmd === 'openController') {
      this._openControllerModal();
    } else if (cmd === 'autoPause') {
      if (['playing', 'grapple', 'pin', 'finish_her'].includes(this.mode) && !this.net?.isActive()) {
        this._togglePauseMenu();
      }
    }
  }

  _persist(showToast = false, toastMsg = '💾 PROGRESS SAVED!') {
    this.save.selectedPlayerIdx = this.selectedPlayerIdx;
    this.save.selectedRivalIdx = this.selectedRivalIdx;
    this.save.musicMuted = sfx.musicMuted;
    this.save.muted = sfx.muted;
    this.save.bgmVolume = sfx.bgmVolume;
    this.save.voiceVolume = sfx.voiceVolume;
    this.save.arenaTheme = this.arenaTheme;
    this.save.arenaHazards = this.arenaHazards;
    this.save.cameraMode = this.cameraMode;
    this.save.difficulty = this.difficulty;
    this.save.graphicsQuality = this.graphicsQuality;
    this.save.showFps = this.showFps;
    this.save.virtualController = Boolean(this.controller?.virtualEnabled);
    this.save.controllerRumble = this.controller ? Boolean(this.controller.rumbleEnabled) : true;
    this.save.gamepadPreset = this.controller?.presetId || 'default';
    this.save.gamepadBindings = this.controller ? { ...this.controller.bindings } : null;
    this.save.activeTournament =
      this.tournament && !this.tournament.champion
        ? serializeTournament(this.tournament)
        : null;
    saveProgress(this.save);
    this._updateCareerUI();
    if (showToast) this._showToast(toastMsg);
  }

  _showToast(msg) {
    if (!this.elSaveToast) return;
    this.elSaveToast.textContent = msg;
    this.elSaveToast.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.elSaveToast.classList.remove('show');
    }, 2200);
  }

  _updateCareerUI() {
    if (this.elCareerCups) this.elCareerCups.textContent = String(this.save.career.cupsWon || 0);
    if (this.elCareerWins) this.elCareerWins.textContent = String(this.save.career.matchesWon || 0);
    if (this.elCareerStreak) this.elCareerStreak.textContent = String(this.save.career.winStreak || 0);
    if (this.elCareerSurvival) this.elCareerSurvival.textContent = String(this.save.career.bestSurvivalWave || 0);
    if (this.elCareerCatches) this.elCareerCatches.textContent = String(this.save.career.totalMudCatches || 0);
    if (this.elCareerAwards) {
      this.elCareerAwards.textContent = `${this.save.awards.length} / ${AWARD_CATALOG.length}`;
    }

    const hasResume = Boolean(this.tournament && !this.tournament.champion);
    for (const btn of [this.elResumeBtn, this.elPsResumeBtn]) {
      if (!btn) continue;
      btn.classList.toggle('hidden', !hasResume);
      if (hasResume) {
        const pf = ROSTER.find((f) => f.id === this.tournament.playerId);
        btn.textContent = `▶ RESUME ${ROUND_LABELS[this.tournament.round]} (${pf ? pf.name : 'SAVED'})`;
      }
    }
  }

  _bindUI() {
    this.elSaveToast = document.getElementById('save-toast');
    this.elHud = document.getElementById('hud');
    this.elPlayerSelect = document.getElementById('player-select-screen');
    this.elPsResumeBtn = document.getElementById('ps-resume-btn');
    this.elOnlineLobby = document.getElementById('online-lobby-screen');
    this.elOnlineStatus = document.getElementById('online-status-banner');
    this.elOnlineCodeBox = document.getElementById('online-code-box');
    this.elOnlineRoomCode = document.getElementById('online-room-code');
    this.elOnlineJoinInput = document.getElementById('online-join-input');
    this.elOnlineHudBadge = document.getElementById('online-hud-badge');
    this.elChooseBitchSplash = document.getElementById('choose-bitch-splash');
    this.elCbModeTag = document.getElementById('cb-mode-tag');
    this._cbTimers = [];
    if (this.elChooseBitchSplash) {
      this.elChooseBitchSplash.addEventListener('click', () => {
        if (this.elTitle) this.elTitle.classList.remove('hidden');
        this.elChooseBitchSplash.classList.remove('is-popping');
        this.elChooseBitchSplash.classList.add('is-fading');
      });
    }
    this.elTitle = document.getElementById('title-screen');
    this.elBracket = document.getElementById('bracket-screen');
    this.elBracketVisual = document.getElementById('bracket-visual');
    this.elBracketHeading = document.getElementById('bracket-heading');
    this.elBracketSub = document.getElementById('bracket-sub');
    this.elBracketPill = document.getElementById('bracket-pill');
    this.elBracketFightBtn = document.getElementById('bracket-fight-btn');
    this.elBracketVipBtn = document.getElementById('bracket-vip-btn');

    this.elTrophyScreen = document.getElementById('trophy-screen');
    this.elAwardsGrid = document.getElementById('awards-grid');
    this.elSaveTimestamp = document.getElementById('save-timestamp');

    this.elVipStageBar = document.getElementById('vip-stage-bar');
    this.elVipStageTitle = document.getElementById('vip-stage-title');
    this.elVipStageDesc = document.getElementById('vip-stage-desc');

    this.elResult = document.getElementById('result-screen');
    this.elResultPortrait = document.getElementById('result-portrait');
    this.elResultAwardBanner = document.getElementById('result-award-banner');
    this.elMovesScreen = document.getElementById('moves-screen');
    this.elComboBadge = document.getElementById('combo-badge');
    this.elComboCount = document.getElementById('combo-count');
    this.elComboMove = document.getElementById('combo-move');
    this.elCallout = document.getElementById('callout');
    this.elCommentaryBox = document.getElementById('commentary-box');
    this.elCommentarySpeaker = document.getElementById('commentary-speaker');
    this.elCommentary = document.getElementById('commentary-text');
    commentary.bind(this.elCommentarySpeaker, this.elCommentary, this.elCommentaryBox);
    this.elMashPrompt = document.getElementById('mash-prompt');
    this.elMashTitle = document.getElementById('mash-title');
    this.elMashBar = document.getElementById('mash-bar-fill');
    this.elMashHint = document.getElementById('mash-hint');
    this.elCatchAlert = document.getElementById('catch-alert');
    this.elHazardAlert = document.getElementById('hazard-alert');
    this.elDojoBar = document.getElementById('dojo-bar');
    this.elDojoDummyBtn = document.getElementById('dojo-dummy-btn');
    this.elDojoResetBtn = document.getElementById('dojo-reset-btn');
    this.elCrowdHypeWrap = document.getElementById('crowd-hype-wrap');
    this.elCrowdHypeFill = document.getElementById('crowd-hype-fill');
    this.elCrowdHypeLabel = document.getElementById('crowd-hype-label');
    this.elCamHudBtn = document.getElementById('cam-hud-btn');
    this.elPauseCamBtn = document.getElementById('pause-cam-btn');
    this.elPauseBgmVol = document.getElementById('pause-bgm-vol');
    this.elPauseBgmVal = document.getElementById('pause-bgm-val');
    this.elPauseVoiceVol = document.getElementById('pause-voice-vol');
    this.elPauseVoiceVal = document.getElementById('pause-voice-val');
    this.elResultGrade = document.getElementById('result-grade');
    this.elResultGradeLetter = document.getElementById('result-grade-letter');

    this.elCareerCups = document.getElementById('career-cups');
    this.elCareerWins = document.getElementById('career-wins');
    this.elCareerStreak = document.getElementById('career-streak');
    this.elCareerSurvival = document.getElementById('career-survival');
    this.elCareerCatches = document.getElementById('career-catches');
    this.elCareerAwards = document.getElementById('career-awards');
    this.elResumeBtn = document.getElementById('resume-btn');
    this.elScreenVignette = document.getElementById('screen-fx-vignette');
    this.elDmgLayer = document.getElementById('damage-popup-layer');
    this.elFpsBadge = document.getElementById('fps-badge');
    this.elPauseArenaBtn = document.getElementById('pause-arena-btn');
    this.elPauseDiffBtn = document.getElementById('pause-diff-btn');
    this.elPauseHazardsBtn = document.getElementById('pause-hazards-btn');
    this.elOptHazardsBtn = document.getElementById('opt-hazards-btn');
    this.elPauseGfxBtn = document.getElementById('pause-gfx-btn');
    this.elPauseFpsBtn = document.getElementById('pause-fps-btn');
    this.elCtrlMapGrid = document.getElementById('ctrl-map-grid');
    this.elCtrlRemapBanner = document.getElementById('ctrl-remap-banner');

    this.elP1Portrait = document.getElementById('p1-portrait');
    this.elP1Name = document.getElementById('p1-name');
    this.elP1Hp = document.getElementById('p1-health');
    this.elP1HpTrail = document.getElementById('p1-health-trail');
    this.elP1Hype = document.getElementById('p1-hype');
    this.elP1HypeLabel = document.getElementById('p1-hype-label');
    this.elP1Stam = document.getElementById('p1-stam');
    this.elP1Mud = document.getElementById('p1-mud-badge');
    this.elP1Score = document.getElementById('p1-score-badge');

    this.elPauseScreen = document.getElementById('pause-screen');
    this.elControllerScreen = document.getElementById('controller-screen');
    this.elVirtualGamepad = document.getElementById('virtual-gamepad');
    this.elCtrlSlot1 = document.getElementById('ctrl-slot-1');
    this.elCtrlSlot1Name = document.getElementById('ctrl-slot-1-name');
    this.elCtrlSlot2 = document.getElementById('ctrl-slot-2');
    this.elCtrlSlot2Name = document.getElementById('ctrl-slot-2-name');
    this.elCtrlVirtualBtn = document.getElementById('ctrl-toggle-virtual-btn');
    this.elCtrlRumbleBtn = document.getElementById('ctrl-toggle-rumble-btn');
    this.elCtrlHudBtn = document.getElementById('controller-hud-btn');
    this.elPlayerSection = document.getElementById('player-section');
    this.elGpNavHint = document.getElementById('gp-nav-hint');
    this.elGpNavHintText = document.getElementById('gp-nav-hint-text');
    window.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && this._gpFocusEl) {
        this._clearControllerFocus();
      }
    }, { passive: true });
    this.elIntroScreen = document.getElementById('intro-screen');
    this.elIntroProgress = document.getElementById('intro-progress-fill');
    this.elIntroStatus = document.getElementById('intro-status');
    this.elIntroAudioHint = document.getElementById('intro-audio-hint');
    this.elIntroSkip = document.getElementById('intro-skip');
    this.elFatalityBanner = document.getElementById('fatality-banner');
    this.elFatalityTitle = document.getElementById('fatality-title');
    this.elFatalitySub = document.getElementById('fatality-sub');

    // Exact sample-accurate phrase cues for mastered inspiring /audio/intro_voice.m4a (11.17s)
    const cueDefs = [
      { id: 'intro-logo-wrap', start: 0.0, end: 1.47 },
      { id: 'intro-presents', start: 1.49, end: 2.49 },
      { id: 'intro-divider', start: 1.52, end: 2.49 },
      { id: 'intro-s1', start: 2.79, end: 3.21 }, // WOMEN
      { id: 'intro-s2', start: 3.35, end: 3.77 }, // MUD
      { id: 'intro-s3', start: 3.93, end: 4.4 }, // CATCHING
      { id: 'intro-s4', start: 4.62, end: 5.44 }, // FIGHT TO THE DEATH
      { id: 'intro-s5', start: 5.76, end: 6.46 }, // THE GAME >>>>
      { id: 'intro-lol', start: 6.82, end: 8.69 }, // LOL,
      { id: 'intro-lol-main', start: 7.46, end: 8.69 }, // IT'S GIRLZ MUDSLAM
      { id: 'intro-enjoy', start: 9.03, end: 11.17 }, // RISE UP & ENJOY!
    ];
    this.introCueNodes = cueDefs
      .map((c) => ({ ...c, el: document.getElementById(c.id) }))
      .filter((c) => Boolean(c.el));
    this._startIntroSyncLoop();

    if (this.elIntroSkip) {
      this.elIntroSkip.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.assetsReady) this._dismissIntro();
      });
    }
    if (this.elIntroScreen) {
      this.elIntroScreen.addEventListener('click', () => {
        if (this.introAudioBlocked && !this.introAudioStarted) {
          this._playIntroVoiceFromGesture();
          return;
        }
        if (this.assetsReady) this._dismissIntro();
      });
    }
    this._startIntroVoice();

    this.elP2Portrait = document.getElementById('p2-portrait');
    this.elP2Name = document.getElementById('p2-name');
    this.elP2Tag = document.getElementById('p2-tag');
    this.elP2Hp = document.getElementById('p2-health');
    this.elP2HpTrail = document.getElementById('p2-health-trail');
    this.elP2Hype = document.getElementById('p2-hype');
    this.elP2HypeLabel = document.getElementById('p2-hype-label');
    this.elP2Stam = document.getElementById('p2-stam');
    this.elP2Mud = document.getElementById('p2-mud-badge');
    this.elP2Score = document.getElementById('p2-score-badge');
    this.elP1Pip1 = document.getElementById('p1-pip-1');
    this.elP1Pip2 = document.getElementById('p1-pip-2');
    this.elP2Pip1 = document.getElementById('p2-pip-1');
    this.elP2Pip2 = document.getElementById('p2-pip-2');
    this.elBoingFlash = document.getElementById('boing-flash');
    this.elBoingFlashWord = document.getElementById('boing-flash-word');
    this.elBoingFlashSub = document.getElementById('boing-flash-sub');
    this.elRoundIntermission = document.getElementById('round-intermission');
    this.elRiKicker = document.getElementById('ri-kicker');
    this.elRiWinner = document.getElementById('ri-winner');
    this.elRiReason = document.getElementById('ri-reason');
    this.elRiP1Name = document.getElementById('ri-p1-name');
    this.elRiP1Pts = document.getElementById('ri-p1-pts');
    this.elRiP1Wins = document.getElementById('ri-p1-wins');
    this.elRiP2Name = document.getElementById('ri-p2-name');
    this.elRiP2Pts = document.getElementById('ri-p2-pts');
    this.elRiP2Wins = document.getElementById('ri-p2-wins');
    this.elRiNext = document.getElementById('ri-next');

    this.elControls1P = document.getElementById('controls-keys-1p');
    this.elControls2P = document.getElementById('controls-keys-2p');
    this.elPreview1P = document.getElementById('controls-preview-1p');
    this.elPreview2P = document.getElementById('controls-preview-2p');
    this.elPlayerLabel = document.getElementById('player-roster-label');
    this.elRivalLabel = document.getElementById('rival-roster-label');
    this.elPlayersBar = document.getElementById('players-bar');

    this.elRound = document.getElementById('match-round');
    this.elTimer = document.getElementById('match-timer');
    this.elSubtitle = document.getElementById('match-subtitle');

    this.elPlayerGrid = document.getElementById('player-roster-grid');
    this.elRivalGrid = document.getElementById('rival-roster-grid');
    this.elPlayerSection = this.elPlayerGrid?.parentElement || null;
    this.elRivalSection = document.getElementById('rival-section');
    this.elStartBtn = document.getElementById('start-btn');

    const tabFace = document.getElementById('tab-face');
    const tabTournament = document.getElementById('tab-tournament');
    const tabDeath = document.getElementById('tab-death');
    const tabSurvival = document.getElementById('tab-survival');
    const btn1P = document.getElementById('players-1p-btn');
    const btn2P = document.getElementById('players-2p-btn');
    const psPick1P = document.getElementById('ps-pick-1p');
    const psPick2P = document.getElementById('ps-pick-2p');
    const psModeFace = document.getElementById('ps-mode-face');
    const psModeTournament = document.getElementById('ps-mode-tournament');
    const psModeDeath = document.getElementById('ps-mode-death');
    const psModeSurvival = document.getElementById('ps-mode-survival');
    const psModeOnline = document.getElementById('ps-mode-online');
    const psContinueBtn = document.getElementById('ps-continue-btn');
    const psTrophyBtn = document.getElementById('ps-trophy-btn');
    const backToPsBtn = document.getElementById('back-to-player-select-btn');
    const fighterModePill = document.getElementById('fighter-mode-pill');

    const onlineBackBtn = document.getElementById('online-back-btn');
    const onlineRuleFace = document.getElementById('online-rule-face');
    const onlineRuleDeath = document.getElementById('online-rule-death');
    const onlineHostBtn = document.getElementById('online-host-btn');
    const onlineJoinBtn = document.getElementById('online-join-btn');
    const onlineCopyCodeBtn = document.getElementById('online-copy-code-btn');
    const onlineCopyLinkBtn = document.getElementById('online-copy-link-btn');

    const syncModeUI = () => {
      const online = this.net.isActive();
      this.toTheDeath = this.gameMode === 'vs_death';
      tabFace.classList.toggle('active', this.gameMode === 'face_to_face');
      tabTournament.classList.toggle('active', this.gameMode === 'tournament');
      tabDeath.classList.toggle('active', this.gameMode === 'vs_death');
      if (tabSurvival) tabSurvival.classList.toggle('active', this.gameMode === 'survival');
      if (psModeFace) psModeFace.classList.toggle('active', !online && this.gameMode === 'face_to_face');
      if (psModeTournament) psModeTournament.classList.toggle('active', !online && this.gameMode === 'tournament');
      if (psModeDeath) psModeDeath.classList.toggle('active', !online && this.gameMode === 'vs_death');
      if (psModeSurvival) psModeSurvival.classList.toggle('active', !online && this.gameMode === 'survival');
      if (psModeOnline) psModeOnline.classList.toggle('active', online);
      if (onlineRuleFace) onlineRuleFace.classList.toggle('active', this.gameMode !== 'vs_death');
      if (onlineRuleDeath) onlineRuleDeath.classList.toggle('active', this.gameMode === 'vs_death');

      const showTwoPickers = online || this.gameMode === 'face_to_face' || this.gameMode === 'vs_death';
      this.elRivalSection.classList.toggle('hidden', !showTwoPickers);
      if (this.elPlayersBar) this.elPlayersBar.classList.toggle('hidden', online || !showTwoPickers);

      if (btn1P) btn1P.classList.toggle('active', !this.twoPlayer);
      if (btn2P) btn2P.classList.toggle('active', this.twoPlayer);
      if (psPick1P) psPick1P.classList.toggle('active', !this.twoPlayer || !showTwoPickers);
      if (psPick2P) psPick2P.classList.toggle('active', this.twoPlayer && showTwoPickers);

      if (this.elPlayerSection) this.elPlayerSection.classList.toggle('is-remote-locked', this.net.isGuest());
      if (this.elRivalSection) this.elRivalSection.classList.toggle('is-remote-locked', this.net.isHost());
      if (backToPsBtn) backToPsBtn.textContent = online ? '🔌 LEAVE ONLINE ROOM' : '← GAME MODE';

      const active2P = !online && showTwoPickers && this.twoPlayer;
      if (fighterModePill) {
        if (online) {
          const ruleTxt = this.gameMode === 'vs_death' ? '☠️ VS TO THE DEATH' : '🥊 FACE TO FACE';
          const roleTxt = this.net.isHost() ? 'YOU ARE P1 (HOST)' : 'YOU ARE P2 (GUEST)';
          const pingTxt = this.net.pingMs ? ` · ${this.net.pingMs}ms` : '';
          fighterModePill.textContent = `🌐 ROOM ${this.net.roomCode} · ${ruleTxt} · ${roleTxt}${pingTxt}`;
        } else if (this.gameMode === 'tournament') {
          fighterModePill.textContent = '🏆 8-FIGHTER TOURNAMENT MODE · 1P SOLO';
        } else if (this.gameMode === 'survival') {
          fighterModePill.textContent = `🔥 SURVIVAL GAUNTLET · BEST WAVE: ${this.save.career.bestSurvivalWave || 0}`;
        } else if (this.gameMode === 'vs_death') {
          fighterModePill.textContent = active2P ? '☠️ VS TO THE DEATH · 2P LOCAL VERSUS' : '☠️ VS TO THE DEATH · 1P VS CPU';
        } else {
          fighterModePill.textContent = active2P ? '🥊 FACE TO FACE · 2P LOCAL VERSUS' : '🥊 FACE TO FACE · 1P VS CPU';
        }
      }
      if (this.elPreview1P) this.elPreview1P.classList.toggle('hidden', active2P);
      if (this.elPreview2P) this.elPreview2P.classList.toggle('hidden', !active2P);

      if (online) {
        if (this.elPlayerLabel) {
          this.elPlayerLabel.textContent = this.net.isHost()
            ? 'PLAYER 1 — YOUR FIGHTER (HOST):'
            : 'PLAYER 1 — HOST FIGHTER (LIVE):';
        }
        if (this.elRivalLabel) {
          this.elRivalLabel.textContent = this.net.isGuest()
            ? 'PLAYER 2 — YOUR FIGHTER (GUEST):'
            : `PLAYER 2 — ONLINE OPPONENT${this._onlineGuestReady ? ' ✅ READY!' : ' (PICKING...)'}:`;
        }
        this.elStartBtn.textContent = this.net.isHost()
          ? (this.gameMode === 'vs_death' ? '☠️ START ONLINE DEATHMATCH!' : '🔔 START ONLINE MATCH!')
          : (this._onlineGuestReady ? '✅ READY! WAITING FOR HOST...' : '✋ LOCK IN READY FOR HOST!');
      } else if (this.gameMode === 'tournament') {
        if (this.elPlayerLabel) this.elPlayerLabel.textContent = 'CHOOSE YOUR TOURNAMENT FIGHTER:';
        this.elStartBtn.textContent = '🏆 ENTER TOURNAMENT BRACKET!';
      } else if (this.gameMode === 'survival') {
        if (this.elPlayerLabel) this.elPlayerLabel.textContent = 'CHOOSE YOUR SURVIVAL GAUNTLET FIGHTER:';
        this.elStartBtn.textContent = '🔥 START SURVIVAL GAUNTLET (WAVE 1)!';
      } else if (this.gameMode === 'vs_death') {
        if (this.elPlayerLabel) {
          this.elPlayerLabel.textContent = active2P
            ? 'PLAYER 1 FIGHTER (WASD + F/G/H/SPACE):'
            : 'CHOOSE YOUR FIGHTER (VS TO THE DEATH):';
        }
        if (this.elRivalLabel) {
          this.elRivalLabel.textContent = active2P
            ? 'PLAYER 2 FIGHTER (ARROWS + J/K/L/ENTER):'
            : 'CHOOSE OPPONENT TO OBLITERATE (CPU):';
        }
        this.elStartBtn.textContent = active2P
          ? '☠️ START 2P FIGHT TO THE DEATH!'
          : '☠️ FIGHT TO THE DEATH!';
      } else {
        if (this.elPlayerLabel) {
          this.elPlayerLabel.textContent = active2P
            ? 'PLAYER 1 FIGHTER (WASD + F/G/H/SPACE):'
            : 'CHOOSE PLAYER 1 FIGHTER:';
        }
        if (this.elRivalLabel) {
          this.elRivalLabel.textContent = active2P
            ? 'PLAYER 2 FIGHTER (ARROWS + J/K/L/ENTER):'
            : 'CHOOSE FACE-TO-FACE OPPONENT (CPU):';
        }
        this.elStartBtn.textContent = active2P
          ? '🥊 START 2P FACE TO FACE!'
          : '🥊 START FACE TO FACE MATCH!';
      }
    };

    tabFace.addEventListener('click', () => {
      this.gameMode = 'face_to_face';
      syncModeUI();
      this._renderRosterGrids();
    });

    tabTournament.addEventListener('click', () => {
      this.gameMode = 'tournament';
      syncModeUI();
    });

    tabDeath.addEventListener('click', () => {
      this.gameMode = 'vs_death';
      syncModeUI();
      this._renderRosterGrids();
    });

    if (btn1P) {
      btn1P.addEventListener('click', () => {
        this.twoPlayer = false;
        syncModeUI();
      });
    }
    if (btn2P) {
      btn2P.addEventListener('click', () => {
        this.twoPlayer = true;
        syncModeUI();
      });
    }

    const clearCbSplash = () => {
      for (const tid of this._cbTimers) clearTimeout(tid);
      this._cbTimers = [];
      if (this._cbVoiceAudio) {
        try {
          this._cbVoiceAudio.pause();
          this._cbVoiceAudio.currentTime = 0;
        } catch {}
        this._cbVoiceAudio = null;
      }
      sfx.duckMusic(false);
      ['cb-w1', 'cb-w2', 'cb-w3'].forEach((id) => {
        document.getElementById(id)?.classList.remove('is-in');
      });
      if (this.elChooseBitchSplash) {
        this.elChooseBitchSplash.classList.remove('is-popping', 'is-fading');
        this.elChooseBitchSplash.classList.add('hidden');
      }
    };
    this._clearChooseBitchSplash = clearCbSplash;

    const openFighterSelect = () => {
      sfx.init();
      sfx.startMusic();
      syncModeUI();
      this._renderRosterGrids();
      this._previewSelectedFighters();
      if (this.elPlayerSelect) this.elPlayerSelect.classList.add('hidden');
      this.mode = 'menu';

      if (this.elChooseBitchSplash) {
        clearCbSplash();
        if (this.elCbModeTag && fighterModePill) {
          this.elCbModeTag.textContent = fighterModePill.textContent;
        }
        // 1. Pop up Broadcast Journalist "CHOOSE YERRRR BITCH!" word-by-word synced with voice!
        this.elChooseBitchSplash.classList.remove('hidden', 'is-fading');
        void this.elChooseBitchSplash.offsetWidth;
        this.elChooseBitchSplash.classList.add('is-popping');
        sfx.playBell(1);

        // Play mastered Broadcast Journalist voice (exact word timestamps: 0.11s CHOOSE, 0.96s YERRRR, 1.71s BITCH!)
        if (!sfx.muted) {
          try {
            const voice = new Audio('/audio/choose_yer_bitch.m4a');
            voice.volume = Math.max(0.85, Math.min(1, sfx.voiceVolume ?? 0.98));
            this._cbVoiceAudio = voice;
            sfx.duckMusic(true);
            voice.onended = () => {
              sfx.duckMusic(false);
              if (this._cbVoiceAudio === voice) this._cbVoiceAudio = null;
            };
            const vp = voice.play();
            if (vp && typeof vp.catch === 'function') vp.catch(() => sfx.duckMusic(false));
          } catch {
            sfx.duckMusic(false);
          }
        }

        const w1 = document.getElementById('cb-w1');
        const w2 = document.getElementById('cb-w2');
        const w3 = document.getElementById('cb-w3');
        const tW1 = setTimeout(() => { w1?.classList.add('is-in'); }, 110);
        const tW2 = setTimeout(() => { w2?.classList.add('is-in'); }, 950);
        const tW3 = setTimeout(() => {
          w3?.classList.add('is-in');
          sfx.playCrowdRoar(0.85);
        }, 1700);

        // 2. Reveal Fighter Select underneath after "BITCH!" lands, then smoothly fade out!
        const tReveal = setTimeout(() => {
          if (this.elTitle) this.elTitle.classList.remove('hidden');
          if (this.elChooseBitchSplash) {
            this.elChooseBitchSplash.classList.remove('is-popping');
            this.elChooseBitchSplash.classList.add('is-fading');
          }
        }, 2650);
        const tHide = setTimeout(() => {
          sfx.duckMusic(false);
          if (this.elChooseBitchSplash) {
            this.elChooseBitchSplash.classList.remove('is-fading');
            this.elChooseBitchSplash.classList.add('hidden');
          }
        }, 3650);
        this._cbTimers.push(tW1, tW2, tW3, tReveal, tHide);
      } else {
        if (this.elTitle) this.elTitle.classList.remove('hidden');
      }
    };
    this._openFighterSelectScreen = openFighterSelect;
    this._syncModeUI = syncModeUI;

    if (psModeFace) {
      psModeFace.addEventListener('click', () => {
        this.gameMode = 'face_to_face';
        openFighterSelect();
      });
    }
    if (psModeTournament) {
      psModeTournament.addEventListener('click', () => {
        this.gameMode = 'tournament';
        this.twoPlayer = false;
        openFighterSelect();
      });
    }
    if (psModeDeath) {
      psModeDeath.addEventListener('click', () => {
        this.gameMode = 'vs_death';
        openFighterSelect();
      });
    }
    if (psModeSurvival) {
      psModeSurvival.addEventListener('click', () => {
        this.gameMode = 'survival';
        this.twoPlayer = false;
        openFighterSelect();
      });
    }
    if (tabSurvival) {
      tabSurvival.addEventListener('click', () => {
        this.gameMode = 'survival';
        this.twoPlayer = false;
        syncModeUI();
      });
    }
    if (psModeOnline) {
      psModeOnline.addEventListener('click', () => {
        this._openOnlineLobby();
      });
    }
    if (onlineRuleFace) {
      onlineRuleFace.addEventListener('click', () => {
        this.gameMode = 'face_to_face';
        syncModeUI();
      });
    }
    if (onlineRuleDeath) {
      onlineRuleDeath.addEventListener('click', () => {
        this.gameMode = 'vs_death';
        syncModeUI();
      });
    }
    if (onlineHostBtn) {
      onlineHostBtn.addEventListener('click', () => {
        sfx.init();
        if (this.gameMode === 'tournament') this.gameMode = 'face_to_face';
        this.twoPlayer = false;
        this._onlineGuestReady = false;
        this.net.hostRoom();
      });
    }
    if (onlineJoinBtn) {
      onlineJoinBtn.addEventListener('click', () => {
        sfx.init();
        const code = this.elOnlineJoinInput ? this.elOnlineJoinInput.value : '';
        this.net.joinRoom(code);
      });
    }
    if (this.elOnlineJoinInput) {
      this.elOnlineJoinInput.addEventListener('keydown', (e) => {
        if (e.code === 'Enter' || e.code === 'NumpadEnter') {
          e.preventDefault();
          sfx.init();
          this.net.joinRoom(this.elOnlineJoinInput.value);
        }
      });
    }
    if (onlineCopyCodeBtn) {
      onlineCopyCodeBtn.addEventListener('click', async () => {
        const code = this.net.roomCode;
        if (!code) return;
        try {
          await navigator.clipboard.writeText(code);
          this._showToast(`📋 ROOM CODE ${code} COPIED!`);
        } catch {
          this._showToast(`ROOM CODE: ${code}`);
        }
      });
    }
    if (onlineCopyLinkBtn) {
      onlineCopyLinkBtn.addEventListener('click', async () => {
        const code = this.net.roomCode;
        if (!code) return;
        // The Mac app runs on http://127.0.0.1 — invite links must point at the public web build instead.
        const publicUrl = String(import.meta.env.VITE_PUBLIC_URL || '').replace(/\/+$/, '');
        const isLocal = /^(localhost|127\.|192\.168\.|10\.)/.test(window.location.hostname);
        const base = publicUrl && isLocal ? `${publicUrl}/` : `${window.location.origin}${window.location.pathname}`;
        const url = `${base}?room=${code}`;
        try {
          await navigator.clipboard.writeText(url);
          this._showToast('🔗 INVITE LINK COPIED!');
        } catch {
          this._showToast(`INVITE CODE: ${code}`);
        }
      });
    }
    if (onlineBackBtn) {
      onlineBackBtn.addEventListener('click', () => {
        this.net.disconnect(true);
        if (this.elOnlineCodeBox) this.elOnlineCodeBox.classList.add('hidden');
        this._showPlayerSelectScreen();
      });
    }
    if (psPick1P) {
      psPick1P.addEventListener('click', () => {
        this.twoPlayer = false;
        syncModeUI();
      });
    }
    if (psPick2P) {
      psPick2P.addEventListener('click', () => {
        this.twoPlayer = true;
        if (this.gameMode === 'tournament') this.gameMode = 'face_to_face';
        syncModeUI();
      });
    }
    if (psContinueBtn) {
      psContinueBtn.addEventListener('click', () => openFighterSelect());
    }
    const psDojoBtn = document.getElementById('ps-dojo-btn');
    if (psDojoBtn) {
      psDojoBtn.addEventListener('click', () => {
        sfx.init();
        sfx.startMusic();
        this._startPracticeDojo();
      });
    }
    if (psTrophyBtn) {
      psTrophyBtn.addEventListener('click', () => this._openTrophyRoom());
    }
    if (backToPsBtn) {
      backToPsBtn.addEventListener('click', () => {
        if (this.net.isActive()) {
          this.net.disconnect(true);
          this._showToast('🔌 LEFT ONLINE ROOM');
        }
        this._showPlayerSelectScreen();
      });
    }
    if (this.elPsResumeBtn) {
      this.elPsResumeBtn.addEventListener('click', () => {
        if (!this.tournament || this.tournament.champion) return;
        sfx.init();
        sfx.startMusic();
        const idx = ROSTER.findIndex((f) => f.id === this.tournament.playerId);
        if (idx !== -1) this.selectedPlayerIdx = idx;
        this.gameMode = 'tournament';
        syncModeUI();
        if (this.elPlayerSelect) this.elPlayerSelect.classList.add('hidden');
        this.elTitle.classList.add('hidden');
        this._showBracketScreen();
      });
    }
    syncModeUI();

    this._renderRosterGrids();
    this._updateCareerUI();

    this.elResumeBtn.addEventListener('click', () => {
      if (!this.tournament || this.tournament.champion) return;
      sfx.init();
      sfx.startMusic();
      const idx = ROSTER.findIndex((f) => f.id === this.tournament.playerId);
      if (idx !== -1) this.selectedPlayerIdx = idx;
      this.gameMode = 'tournament';
      syncModeUI();
      this.elTitle.classList.add('hidden');
      this._showBracketScreen();
    });

    this.elStartBtn.addEventListener('click', () => {
      sfx.init();
      sfx.startMusic();
      if (this.net.isGuest()) {
        this._onlineGuestReady = !this._onlineGuestReady;
        this.net.send({ t: 'ready', ready: this._onlineGuestReady });
        syncModeUI();
        this._showToast(this._onlineGuestReady ? '✅ READY SENT TO HOST!' : '⏳ UNREADIED');
        return;
      }
      if (this.net.isHost()) {
        const label = this.gameMode === 'vs_death' ? '🌐 ONLINE VS TO THE DEATH' : '🌐 ONLINE FACE TO FACE';
        this.startMatch(ROSTER[this.selectedPlayerIdx], ROSTER[this.selectedRivalIdx], label);
        return;
      }
      if (this.gameMode === 'tournament') {
        this._startNewTournament();
      } else if (this.gameMode === 'survival') {
        this._startSurvivalGauntlet();
      } else if (this.gameMode === 'vs_death') {
        const label = this.is2P() ? '☠️ 2P VS TO THE DEATH' : '☠️ VS TO THE DEATH';
        this.startMatch(ROSTER[this.selectedPlayerIdx], ROSTER[this.selectedRivalIdx], label);
      } else {
        const label = this.is2P() ? '🥊 2P FACE TO FACE' : '🥊 FACE TO FACE';
        this.startMatch(ROSTER[this.selectedPlayerIdx], ROSTER[this.selectedRivalIdx], label);
      }
    });

    document.getElementById('trophy-btn').addEventListener('click', () => {
      this._openTrophyRoom();
    });

    document.getElementById('trophy-close-btn').addEventListener('click', () => {
      this.elTrophyScreen.classList.add('hidden');
      this.elTitle.classList.remove('hidden');
      this.mode = 'menu';
    });

    document.getElementById('save-now-btn').addEventListener('click', () => {
      this._persist(true, '💾 CAREER & TOURNAMENT SAVED!');
      this._renderTrophyRoom();
    });

    document.getElementById('export-save-btn').addEventListener('click', () => {
      this._persist(false);
      const jsonText = JSON.stringify(this.save, null, 2);
      if (window.webkit?.messageHandlers?.macOSBridge) {
        window.webkit.messageHandlers.macOSBridge.postMessage({
          action: 'exportSave',
          filename: 'mudslam2_save.json',
          json: jsonText,
        });
        this._showToast('📥 CHOOSE SAVE DESTINATION...');
        return;
      }
      const blob = new Blob([jsonText], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'mudslam2_save.json';
      a.click();
      URL.revokeObjectURL(url);
      this._showToast('📥 SAVE FILE EXPORTED!');
    });

    const importInput = document.getElementById('import-save-input');
    document.getElementById('import-save-btn').addEventListener('click', () => {
      importInput.value = '';
      importInput.click();
    });

    importInput.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        if (!parsed || typeof parsed !== 'object' || !parsed.career) {
          this._showToast('⚠️ INVALID SAVE FILE');
          return;
        }
        this.save = { ...loadProgress(), ...parsed };
        this.selectedPlayerIdx = Math.min(ROSTER.length - 1, Math.max(0, this.save.selectedPlayerIdx || 0));
        this.selectedRivalIdx = Math.min(ROSTER.length - 1, Math.max(0, this.save.selectedRivalIdx || 1));
        this.tournament = deserializeTournament(this.save.activeTournament, ROSTER);
        saveProgress(this.save);
        this._renderRosterGrids();
        this._previewSelectedFighters();
        this._updateCareerUI();
        this._renderTrophyRoom();
        this._showToast('📤 SAVE IMPORTED!');
      } catch {
        this._showToast('⚠️ COULD NOT READ SAVE FILE');
      }
    });

    document.getElementById('reset-save-btn').addEventListener('click', () => {
      if (!window.confirm('Reset all saved Mud-Catching career stats, tournament progress, and unlocked awards?')) {
        return;
      }
      this.save = clearProgress();
      this.tournament = null;
      this.selectedPlayerIdx = 0;
      this.selectedRivalIdx = 1;
      this._renderRosterGrids();
      this._previewSelectedFighters();
      this._updateCareerUI();
      this._renderTrophyRoom();
      this._showToast('🗑 PROGRESS RESET');
    });

    this.elBracketFightBtn.addEventListener('click', () => {
      sfx.init();
      sfx.startMusic();
      if (!this.tournament) return;
      if (this.tournament.champion) {
        this._startNewTournament();
        return;
      }
      this._launchCurrentTournamentBout();
    });

    document.getElementById('bracket-save-btn').addEventListener('click', () => {
      this._persist(true, '💾 TOURNAMENT PROGRESS SAVED!');
    });

    this.elBracketVipBtn.addEventListener('click', () => {
      this.elBracket.classList.add('hidden');
      const champ = this.tournament?.champion || ROSTER[this.selectedPlayerIdx];
      this._showVipStageCelebration(champ);
    });

    document.getElementById('bracket-menu-btn').addEventListener('click', () => {
      this._persist(false);
      this.elBracket.classList.add('hidden');
      this.elHud.classList.add('hidden');
      this._showPlayerSelectScreen();
    });

    document.getElementById('vip-bracket-btn').addEventListener('click', () => {
      this.vipAward.hide();
      this.elVipStageBar.classList.add('hidden');
      if (this.tournament) {
        this._showBracketScreen();
      } else {
        this._openTrophyRoom();
      }
    });

    document.getElementById('vip-trophy-btn').addEventListener('click', () => {
      this.vipAward.hide();
      this.elVipStageBar.classList.add('hidden');
      this._openTrophyRoom();
    });

    document.getElementById('vip-menu-btn').addEventListener('click', () => {
      this.vipAward.hide();
      this.elVipStageBar.classList.add('hidden');
      this._showPlayerSelectScreen();
    });

    document.getElementById('rematch-btn').addEventListener('click', () => {
      sfx.startMusic();
      if (this.net.isGuest()) {
        this.net.send({ t: 'rematch_req' });
        this._showToast('🔁 REMATCH REQUESTED — WAITING FOR HOST!');
        return;
      }
      if (this.net.isHost()) {
        const label = this.toTheDeath ? '🌐 ONLINE VS TO THE DEATH' : '🌐 ONLINE FACE TO FACE';
        this.startMatch(ROSTER[this.selectedPlayerIdx], ROSTER[this.selectedRivalIdx], label);
        return;
      }
      if (this.gameMode === 'survival') {
        this._startSurvivalGauntlet();
        return;
      }
      const roundLabel =
        this.gameMode === 'tournament' && this.tournament
          ? ROUND_LABELS[this.tournament.round]
          : this.gameMode === 'vs_death'
            ? (this.is2P() ? '☠️ 2P VS TO THE DEATH' : '☠️ VS TO THE DEATH')
            : (this.is2P() ? '🥊 2P FACE TO FACE' : '🥊 FACE TO FACE');
      this.startMatch(ROSTER[this.selectedPlayerIdx], this.currentOpponent, roundLabel);
    });

    document.getElementById('next-match-btn').addEventListener('click', () => {
      if (this.net.isActive()) {
        this.elResult.classList.add('hidden');
        this.elHud.classList.add('hidden');
        this._onlineGuestReady = false;
        this.net.send({ t: 'back_to_select' });
        if (this._syncModeUI) this._syncModeUI();
        this._renderRosterGrids();
        this.elTitle.classList.remove('hidden');
        this.mode = 'menu';
        return;
      }
      if (this.gameMode === 'tournament' && this.tournament) {
        this.elResult.classList.add('hidden');
        this.elHud.classList.add('hidden');
        if (this.tournament.champion) {
          this._showVipStageCelebration(this.tournament.champion);
        } else {
          this._showBracketScreen();
        }
      } else if (this.is2P()) {
        this.elResult.classList.add('hidden');
        this.elHud.classList.add('hidden');
        this.elTitle.classList.remove('hidden');
        this.mode = 'menu';
      } else {
        let nextIdx = (this.selectedRivalIdx + 1) % ROSTER.length;
        if (nextIdx === this.selectedPlayerIdx) nextIdx = (nextIdx + 1) % ROSTER.length;
        this.selectedRivalIdx = nextIdx;
        this._renderRosterGrids();
        const label = this.toTheDeath ? '☠️ VS TO THE DEATH' : '🥊 FACE TO FACE';
        this.startMatch(ROSTER[this.selectedPlayerIdx], ROSTER[nextIdx], label);
      }
    });

    document.getElementById('menu-btn').addEventListener('click', () => {
      this.vipAward.hide();
      if (this.net.isActive()) this.net.disconnect(true);
      this.elResult.classList.add('hidden');
      this.elBracket.classList.add('hidden');
      this.elHud.classList.add('hidden');
      this._showPlayerSelectScreen();
    });

    const musicBtn = document.getElementById('music-btn');
    const titleMusicBtn = document.getElementById('title-music-btn');
    const muteBtn = document.getElementById('mute-btn');
    const voiceBtn = document.getElementById('voice-btn');
    const movesBtn = document.getElementById('moves-btn');
    const movesCloseBtn = document.getElementById('moves-close-btn');
    const pauseBtn = document.getElementById('pause-btn');
    const pauseResumeBtn = document.getElementById('pause-resume-btn');
    const pauseRestartBtn = document.getElementById('pause-restart-btn');
    const pauseQuitBtn = document.getElementById('pause-quit-btn');

    movesBtn.addEventListener('click', () => this._toggleMovesOverlay());
    movesCloseBtn.addEventListener('click', () => this._toggleMovesOverlay());
    if (pauseBtn) pauseBtn.addEventListener('click', () => this._togglePauseMenu());
    if (pauseResumeBtn) pauseResumeBtn.addEventListener('click', () => this._togglePauseMenu());
    if (pauseRestartBtn) {
      pauseRestartBtn.addEventListener('click', () => {
        if (this.elPauseScreen) this.elPauseScreen.classList.add('hidden');
        if (this.gameMode === 'survival') {
          this._startSurvivalGauntlet();
          return;
        }
        const roundLabel =
          this.gameMode === 'tournament' && this.tournament
            ? ROUND_LABELS[this.tournament.round]
            : this.gameMode === 'vs_death'
              ? (this.is2P() ? '☠️ 2P VS TO THE DEATH' : '☠️ VS TO THE DEATH')
              : (this.is2P() ? '🥊 2P FACE TO FACE' : '🥊 FACE TO FACE');
        this.startMatch(ROSTER[this.selectedPlayerIdx], this.currentOpponent, roundLabel);
      });
    }
    if (pauseQuitBtn) pauseQuitBtn.addEventListener('click', () => this._quitToMenu());

    voiceBtn.addEventListener('click', () => {
      const enabled = commentary.toggleVoice();
      voiceBtn.textContent = enabled ? '🎙 B&B VOICE' : '🔇 B&B VOICE';
      voiceBtn.classList.toggle('active-audio', enabled);
    });

    const syncAudioButtons = () => {
      musicBtn.textContent = sfx.musicMuted ? '🔇 B&B MUSIC' : '🎵 B&B MUSIC';
      musicBtn.classList.toggle('active-audio', !sfx.musicMuted);
      titleMusicBtn.textContent = sfx.musicMuted ? '🔇 B&B MUSIC: OFF' : '🎵 B&B MUSIC: ON';
      muteBtn.textContent = sfx.muted ? '🔇 MUTE' : '🔊 SFX';
    };
    syncAudioButtons();

    musicBtn.addEventListener('click', () => {
      sfx.toggleMusic();
      syncAudioButtons();
      this._persist(false);
    });

    titleMusicBtn.addEventListener('click', () => {
      sfx.init();
      sfx.toggleMusic();
      syncAudioButtons();
      this._persist(false);
    });

    muteBtn.addEventListener('click', () => {
      const muted = sfx.toggleMute();
      if (muted) commentary.stopSpeech();
      syncAudioButtons();
      this._persist(false);
    });

    // Game Controller Settings Modal & On-Screen Virtual Gamepad Bindings
    const openCtrl = () => this._openControllerModal();
    for (const id of ['controller-hud-btn', 'ps-controller-btn', 'title-controller-btn', 'pause-controller-btn']) {
      const btn = document.getElementById(id);
      if (btn) btn.addEventListener('click', openCtrl);
    }
    const ctrlCloseBtn = document.getElementById('controller-close-btn');
    if (ctrlCloseBtn) ctrlCloseBtn.addEventListener('click', () => this._closeControllerModal());

    if (this.elCtrlVirtualBtn) {
      this.elCtrlVirtualBtn.addEventListener('click', () => {
        this.controller.virtualEnabled = !this.controller.virtualEnabled;
        this._syncControllerUI();
        this._persist(false);
        this._showToast(
          this.controller.virtualEnabled
            ? '🕹 ON-SCREEN GAME CONTROLLER ENABLED!'
            : '⌨️ ON-SCREEN CONTROLLER HIDDEN'
        );
      });
    }
    if (this.elCtrlRumbleBtn) {
      this.elCtrlRumbleBtn.addEventListener('click', () => {
        this.controller.rumbleEnabled = !this.controller.rumbleEnabled;
        this._syncControllerUI();
        this._persist(false);
        if (this.controller.rumbleEnabled) this.controller.rumble('all', 0.55, 0.4, 150);
      });
    }
    const ctrlTestRumbleBtn = document.getElementById('ctrl-test-rumble-btn');
    if (ctrlTestRumbleBtn) {
      ctrlTestRumbleBtn.addEventListener('click', () => {
        const pads = this.controller.getConnectedSummary();
        if (pads.length === 0) {
          this._showToast('🎮 PRESS A BUTTON ON YOUR CONTROLLER FIRST!');
          return;
        }
        this.controller.rumble('all', 0.85, 0.65, 260);
        this._showToast(`📳 VIBRATING ${pads[0].name}!`);
      });
    }

    this._bindVirtualGamepad();
    this._syncControllerUI();

    // Arena Theme & CPU Difficulty selectors (Mode Screen & Pause Menu)
    document.querySelectorAll('[data-arena]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this._applyArenaTheme(btn.dataset.arena, true);
        this._showToast(`🏟 ARENA: ${ARENA_THEMES[this.arenaTheme].label}`);
      });
    });
    document.querySelectorAll('[data-diff]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this._applyDifficulty(btn.dataset.diff, true);
        this._showToast(`🔥 CPU AI: ${DIFFICULTY_PROFILES[this.difficulty].label}`);
      });
    });
    if (this.elPauseArenaBtn) {
      this.elPauseArenaBtn.addEventListener('click', () => {
        const idx = (ARENA_THEME_ORDER.indexOf(this.arenaTheme) + 1) % ARENA_THEME_ORDER.length;
        this._applyArenaTheme(ARENA_THEME_ORDER[idx], true);
      });
    }
    if (this.elPauseDiffBtn) {
      this.elPauseDiffBtn.addEventListener('click', () => {
        const idx = (DIFFICULTY_ORDER.indexOf(this.difficulty) + 1) % DIFFICULTY_ORDER.length;
        this._applyDifficulty(DIFFICULTY_ORDER[idx], true);
      });
    }
    if (this.elPauseGfxBtn) {
      this.elPauseGfxBtn.addEventListener('click', () => {
        const idx = (GFX_QUALITY_ORDER.indexOf(this.graphicsQuality) + 1) % GFX_QUALITY_ORDER.length;
        this._applyGraphicsQuality(GFX_QUALITY_ORDER[idx], true);
        this._showToast(`✨ GRAPHICS: ${this.graphicsQuality.toUpperCase()}`);
      });
    }
    if (this.elPauseFpsBtn) {
      this.elPauseFpsBtn.addEventListener('click', () => {
        this.showFps = !this.showFps;
        this._syncFpsUI();
        this._persist(false);
      });
    }
    const syncHazardsUI = () => {
      const on = Boolean(this.arenaHazards);
      if (this.elOptHazardsBtn) {
        this.elOptHazardsBtn.textContent = on ? 'HAZARDS & DROPS: ON' : 'HAZARDS & DROPS: OFF';
        this.elOptHazardsBtn.classList.toggle('active', on);
      }
      if (this.elPauseHazardsBtn) {
        this.elPauseHazardsBtn.textContent = on ? '🌋 HAZARDS: ON' : '🌋 HAZARDS: OFF';
        this.elPauseHazardsBtn.classList.toggle('active', on);
      }
    };
    this._syncHazardsUI = syncHazardsUI;
    const toggleHazards = () => {
      this.arenaHazards = !this.arenaHazards;
      if (!this.arenaHazards) this._clearArenaHazardsAndPickups();
      syncHazardsUI();
      this._persist(false);
      this._showToast(this.arenaHazards ? '🌋 ARENA HAZARDS & DROPS: ON' : '🛡 ARENA HAZARDS & DROPS: OFF');
    };
    if (this.elOptHazardsBtn) this.elOptHazardsBtn.addEventListener('click', toggleHazards);
    if (this.elPauseHazardsBtn) this.elPauseHazardsBtn.addEventListener('click', toggleHazards);
    syncHazardsUI();

    if (this.elCamHudBtn) this.elCamHudBtn.addEventListener('click', () => this._cycleCameraMode());
    if (this.elPauseCamBtn) this.elPauseCamBtn.addEventListener('click', () => this._cycleCameraMode());
    this._applyCameraMode(this.cameraMode, false);

    if (this.elDojoDummyBtn) {
      this.elDojoDummyBtn.addEventListener('click', () => {
        const idx = (DOJO_MODES.findIndex((m) => m.id === this.dojoDummyMode) + 1) % DOJO_MODES.length;
        this.dojoDummyMode = DOJO_MODES[idx].id;
        this.elDojoDummyBtn.textContent = DOJO_MODES[idx].label;
        this._dojoTimer = 0.8;
        this._showToast(DOJO_MODES[idx].label);
      });
    }
    if (this.elDojoResetBtn) {
      this.elDojoResetBtn.addEventListener('click', () => {
        if (!this.player || !this.rival) return;
        this.player.reset(new THREE.Vector3(-1.5, RING_Y, 0.2), Math.PI / 2);
        this.rival.reset(new THREE.Vector3(1.5, RING_Y, -0.2), -Math.PI / 2);
        this.player.hp = this.player.maxHp;
        this.rival.hp = this.rival.maxHp;
        this.player.hype = 100;
        this._showToast('↺ DOJO POSITIONS RESET');
      });
    }

    const syncMixerUI = () => {
      const bgmPct = Math.round((sfx.bgmVolume ?? 0.72) * 100);
      const voicePct = Math.round((sfx.voiceVolume ?? 0.96) * 100);
      if (this.elPauseBgmVol) this.elPauseBgmVol.value = String(bgmPct);
      if (this.elPauseBgmVal) this.elPauseBgmVal.textContent = `${bgmPct}%`;
      if (this.elPauseVoiceVol) this.elPauseVoiceVol.value = String(voicePct);
      if (this.elPauseVoiceVal) this.elPauseVoiceVal.textContent = `${voicePct}%`;
    };
    syncMixerUI();
    if (this.elPauseBgmVol) {
      this.elPauseBgmVol.addEventListener('input', () => {
        const val = Number(this.elPauseBgmVol.value) / 100;
        sfx.setBgmVolume(val);
        if (this.elPauseBgmVal) this.elPauseBgmVal.textContent = `${Math.round(val * 100)}%`;
      });
      this.elPauseBgmVol.addEventListener('change', () => this._persist(false));
    }
    if (this.elPauseVoiceVol) {
      this.elPauseVoiceVol.addEventListener('input', () => {
        const val = Number(this.elPauseVoiceVol.value) / 100;
        sfx.setVoiceVolume(val);
        if (this.elPauseVoiceVal) this.elPauseVoiceVal.textContent = `${Math.round(val * 100)}%`;
      });
      this.elPauseVoiceVol.addEventListener('change', () => this._persist(false));
    }

    this._syncFpsUI();
    this._applyDifficulty(this.difficulty, false);

    // Random Fighter buttons on Fighter Select
    const pickRandomIdx = (exclude = -1) => {
      let idx = Math.floor(Math.random() * ROSTER.length);
      if (idx === exclude) idx = (idx + 1) % ROSTER.length;
      return idx;
    };
    const randP1 = document.getElementById('rand-p1-btn');
    const randP2 = document.getElementById('rand-p2-btn');
    const randBoth = document.getElementById('rand-both-btn');
    if (randP1) {
      randP1.addEventListener('click', () => {
        if (this.net.isGuest()) return;
        this.selectedPlayerIdx = pickRandomIdx(this.selectedRivalIdx);
        this._renderRosterGrids();
        this._previewSelectedFighters();
        this._persist(false);
        if (this.net.isHost()) this._sendOnlineLobbyState();
      });
    }
    if (randP2) {
      randP2.addEventListener('click', () => {
        if (this.net.isHost()) return;
        this.selectedRivalIdx = pickRandomIdx(this.selectedPlayerIdx);
        this._renderRosterGrids();
        this._previewSelectedFighters();
        this._persist(false);
        if (this.net.isGuest()) this.net.send({ t: 'pick', p2Idx: this.selectedRivalIdx });
      });
    }
    if (randBoth) {
      randBoth.addEventListener('click', () => {
        if (this.net.isActive()) return;
        this.selectedPlayerIdx = pickRandomIdx(-1);
        this.selectedRivalIdx = pickRandomIdx(this.selectedPlayerIdx);
        this._renderRosterGrids();
        this._previewSelectedFighters();
        this._persist(false);
        this._showToast(`🎲 ${ROSTER[this.selectedPlayerIdx].name} VS ${ROSTER[this.selectedRivalIdx].name}!`);
      });
    }

    // Controller Presets & Reset Mapping
    document.querySelectorAll('[data-gp-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.controller.setPreset(btn.dataset.gpPreset);
        this._syncControllerUI();
        this._persist(false);
        this._showToast(`🎮 PRESET: ${GAMEPAD_PRESETS[btn.dataset.gpPreset]?.label || 'UPDATED'}`);
      });
    });
    const resetMapBtn = document.getElementById('ctrl-reset-map-btn');
    if (resetMapBtn) {
      resetMapBtn.addEventListener('click', () => {
        this.controller.setPreset('default');
        this._syncControllerUI();
        this._persist(false);
        this._showToast('↺ GAMEPAD RESET TO ARCADE DEFAULT');
      });
    }
  }

  _showPlayerSelectScreen() {
    if (this._clearChooseBitchSplash) this._clearChooseBitchSplash();
    if (this._syncModeUI) this._syncModeUI();
    this._updateCareerUI();
    if (this.elOnlineLobby) this.elOnlineLobby.classList.add('hidden');
    if (this.elTitle) this.elTitle.classList.add('hidden');
    if (this.elBracket) this.elBracket.classList.add('hidden');
    if (this.elTrophyScreen) this.elTrophyScreen.classList.add('hidden');
    if (this.elResult) this.elResult.classList.add('hidden');
    if (this.elHud) this.elHud.classList.add('hidden');
    if (this.elPlayerSelect) this.elPlayerSelect.classList.remove('hidden');
    this.mode = 'menu';
  }

  _openTrophyRoom() {
    if (this.elPlayerSelect) this.elPlayerSelect.classList.add('hidden');
    this.elTitle.classList.add('hidden');
    this.elBracket.classList.add('hidden');
    this.elResult.classList.add('hidden');
    this.elHud.classList.add('hidden');
    this.mode = 'trophy';
    this._renderTrophyRoom();
    this.elTrophyScreen.classList.remove('hidden');
  }

  _renderTrophyRoom() {
    if (this.save.updatedAt) {
      const dt = new Date(this.save.updatedAt);
      this.elSaveTimestamp.textContent = `Last saved: ${dt.toLocaleString()} · Cups Won: ${this.save.career.cupsWon} · Wins: ${this.save.career.matchesWon} · Mud Slams: ${this.save.career.totalSlams}`;
    } else {
      this.elSaveTimestamp.textContent = 'Progress auto-saves automatically after every bout & round.';
    }

    this.elAwardsGrid.innerHTML = '';
    for (const award of AWARD_CATALOG) {
      const unlocked = this.save.awards.includes(award.id);
      const card = document.createElement('div');
      card.className = `award-card${award.featured ? ' featured' : ''}${unlocked ? '' : ' locked'}`;
      const visualHtml =
        award.id === 'vip_gentleman'
          ? `<img class="award-portrait" src="${VIP_PORTRAIT_URL}" alt="Mr. Golden Rose" />`
          : `<div class="award-icon">${unlocked ? award.icon : '🔒'}</div>`;
      card.innerHTML = `
        ${visualHtml}
        <div class="award-body">
          <div class="award-badge">${award.badge} · ${unlocked ? 'UNLOCKED ✓' : 'LOCKED'}</div>
          <div class="award-title">${award.title}</div>
          <div class="award-sub">${award.subtitle}</div>
          <div class="award-desc">${award.desc}</div>
          ${
            award.id === 'vip_gentleman' && unlocked
              ? `<div class="award-actions"><button class="award-replay-btn" id="replay-vip-btn">🌹 LAUNCH 3D VIP CELEBRATION STAGE!</button></div>`
              : ''
          }
        </div>
      `;
      this.elAwardsGrid.appendChild(card);
    }

    const replayBtn = document.getElementById('replay-vip-btn');
    if (replayBtn) {
      replayBtn.addEventListener('click', () => {
        sfx.init();
        sfx.startMusic();
        this.elTrophyScreen.classList.add('hidden');
        this._showVipStageCelebration(ROSTER[this.selectedPlayerIdx]);
      });
    }
  }

  _showVipStageCelebration(championFighter) {
    this.mode = 'vip_stage';
    if (this.elPlayerSelect) this.elPlayerSelect.classList.add('hidden');
    this.elTitle.classList.add('hidden');
    this.elBracket.classList.add('hidden');
    this.elResult.classList.add('hidden');
    this.elTrophyScreen.classList.add('hidden');
    this.elHud.classList.add('hidden');

    // Stage Champion flexing on the left & Mr. Golden Rose dancing with rose on the right!
    if (this.player) {
      this.player.name = championFighter.name;
      this.player.applyPalette(championFighter.palette, championFighter.detailStyle);
      this.player.reset(new THREE.Vector3(-0.9, RING_Y, 0.2), 0.28);
      this.player.setState('victory', 999);
    }
    if (this.rival) {
      // Tuck defeated rival off to back corner
      this.rival.reset(new THREE.Vector3(-2.6, RING_Y, -2.6), 0);
      this.rival.setState('knockdown', 999);
    }
    if (this.beltObj) {
      this.beltObj.position.set(0, RING_Y + 2.45, 0.15);
      this.beltObj.scale.setScalar(1.65);
    }

    this.vipAward.showAt(0.95, 0.2, -0.35);
    this._updateTitantron(
      { name: championFighter.name, portrait: championFighter.portrait },
      { name: 'MR. GOLDEN ROSE', portrait: VIP_PORTRAIT_URL },
      '🏆 TOURNAMENT CHAMPION VIP AWARD 🏆'
    );

    this.elVipStageTitle.textContent = `MR. GOLDEN ROSE SALUTES ${championFighter.name}!`;
    this.elVipStageDesc.textContent =
      'Classy tuxedo bow-tie, crisp white cuffs, golden shades & a glowing rose — your Tournament Champion VIP Award!';
    this.elVipStageBar.classList.remove('hidden');

    sfx.playVictoryFanfare();
    sfx.playLaughStinger(0.55);
    commentary.say('vip_award', { actor: championFighter.name }, true);
    this.effects.spawnHitSparks(new THREE.Vector3(0, RING_Y + 1.9, 0.2), 0xfde047, 28);
  }

  _renderRosterGrids() {
    if (this.selectedRivalIdx === this.selectedPlayerIdx) {
      this.selectedRivalIdx = (this.selectedPlayerIdx + 1) % ROSTER.length;
    }

    const buildCards = (container, selectedIdx, disabledIdx, onSelect) => {
      container.innerHTML = '';
      ROSTER.forEach((f, idx) => {
        const cups = this.save.career.champsByFighter?.[f.id] || 0;
        const btn = document.createElement('button');
        btn.className = 'fighter-pick';
        if (idx === selectedIdx) btn.classList.add('active');
        if (idx === disabledIdx) btn.classList.add('disabled');
        btn.innerHTML = `
          <div class="fighter-pick-img-wrap">
            <img class="fighter-pick-img" src="${f.portrait}" alt="${f.name}" loading="lazy" />
          </div>
          <div class="fighter-swatch" style="background: ${f.swatch};"></div>
          <div class="fighter-pick-body">
            <div class="fighter-pick-name">${f.name}${cups > 0 ? ' 🏆' : ''}</div>
            <div class="fighter-pick-style">${f.style}</div>
            <div class="fighter-pick-meta">
              <span>HP ${f.maxHp}</span>
              <span>MUD ${Math.round(f.aiMudRate * 100)}%</span>
            </div>
          </div>
        `;
        btn.addEventListener('click', () => onSelect(idx));
        container.appendChild(btn);
      });
    };

    buildCards(this.elPlayerGrid, this.selectedPlayerIdx, -1, (idx) => {
      if (this.net.isGuest()) return;
      this.selectedPlayerIdx = idx;
      if (this.selectedRivalIdx === idx) {
        this.selectedRivalIdx = (idx + 1) % ROSTER.length;
      }
      this._renderRosterGrids();
      this._previewSelectedFighters();
      this._persist(false);
      if (this.net.isHost()) this._sendOnlineLobbyState();
    });

    buildCards(this.elRivalGrid, this.selectedRivalIdx, this.selectedPlayerIdx, (idx) => {
      if (this.net.isHost()) return;
      this.selectedRivalIdx = idx;
      this._renderRosterGrids();
      this._previewSelectedFighters();
      this._persist(false);
      if (this.net.isGuest()) {
        this.net.send({ t: 'pick', p2Idx: idx });
      }
    });
  }

  _previewSelectedFighters() {
    const pf = ROSTER[this.selectedPlayerIdx];
    const rf = ROSTER[this.selectedRivalIdx];
    if (this.player && pf) {
      this.player.name = pf.name;
      this.player.applyPalette(pf.palette, pf.detailStyle);
    }
    if (this.rival && rf) {
      this.rival.name = rf.name;
      this.rival.applyPalette(rf.palette, rf.detailStyle);
    }
    if (pf && rf) {
      this._updateTitantron(pf, rf, 'MUD-CATCHING CHAMPIONSHIP');
      this._updateVsPreview(pf, rf);
    }
  }

  _updateVsPreview(pf, rf) {
    const set = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };
    const img1 = document.getElementById('vs-p1-img');
    const img2 = document.getElementById('vs-p2-img');
    if (img1 && pf) img1.src = pf.portrait;
    if (img2 && rf) img2.src = rf.portrait;
    if (pf) {
      set('vs-p1-name', pf.name);
      set('vs-p1-style', pf.style);
      set('vs-p1-hp', String(pf.maxHp));
      set('vs-p1-pwr', String(Math.round((pf.aiAggression * 0.5 + pf.aiGrapplePower * 0.5) * 100)));
      set('vs-p1-mud', `${Math.round(pf.aiMudRate * 100)}%`);
    }
    if (rf) {
      set('vs-p2-name', rf.name);
      set('vs-p2-style', rf.style);
      set('vs-p2-hp', String(rf.maxHp));
      set('vs-p2-pwr', String(Math.round((rf.aiAggression * 0.5 + rf.aiGrapplePower * 0.5) * 100)));
      set('vs-p2-mud', `${Math.round(rf.aiMudRate * 100)}%`);
    }
  }

  // ===== 8-FIGHTER SINGLE-ELIMINATION TOURNAMENT ENGINE =====

  _startNewTournament() {
    this.vipAward.hide();
    const playerFighter = ROSTER[this.selectedPlayerIdx];
    const others = ROSTER.filter((_, idx) => idx !== this.selectedPlayerIdx);

    const queenIdx = others.findIndex((f) => f.id === 'queen');
    let pool = others;
    let finalBoss = null;
    if (queenIdx !== -1) {
      finalBoss = others[queenIdx];
      pool = others.filter((_, i) => i !== queenIdx);
    }
    const shuffled = shuffle(pool).slice(0, finalBoss ? 6 : 7);
    if (finalBoss) shuffled.push(finalBoss);

    this.tournament = {
      playerId: playerFighter.id,
      round: 0,
      qf: [
        { a: playerFighter, b: shuffled[0], winner: null },
        { a: shuffled[1], b: shuffled[2], winner: null },
        { a: shuffled[3], b: shuffled[4], winner: null },
        { a: shuffled[5], b: shuffled[6], winner: null },
      ],
      sf: [
        { a: null, b: null, winner: null },
        { a: null, b: null, winner: null },
      ],
      final: { a: null, b: null, winner: null },
      champion: null,
      wins: 0,
    };

    this._persist(false);
    this.elTitle.classList.add('hidden');
    this.elResult.classList.add('hidden');
    this.elHud.classList.add('hidden');
    this._showBracketScreen();
  }

  _simCpuMatch(match) {
    if (!match || !match.a || !match.b || match.winner) return;
    const scoreA = match.a.maxHp * 0.45 + match.a.aiAggression * 35 + match.a.aiGrapplePower * 25 + Math.random() * 28;
    const scoreB = match.b.maxHp * 0.45 + match.b.aiAggression * 35 + match.b.aiGrapplePower * 25 + Math.random() * 28;
    match.winner = scoreA >= scoreB ? match.a : match.b;
  }

  _advanceTournamentAfterPlayerWin() {
    const t = this.tournament;
    if (!t) return;
    const pFighter = ROSTER[this.selectedPlayerIdx];

    if (t.round === 0) {
      t.qf[0].winner = pFighter;
      this._simCpuMatch(t.qf[1]);
      this._simCpuMatch(t.qf[2]);
      this._simCpuMatch(t.qf[3]);

      t.sf[0].a = t.qf[0].winner;
      t.sf[0].b = t.qf[1].winner;
      t.sf[1].a = t.qf[2].winner;
      t.sf[1].b = t.qf[3].winner;
      t.round = 1;
      t.wins = 1;
    } else if (t.round === 1) {
      t.sf[0].winner = pFighter;
      this._simCpuMatch(t.sf[1]);

      t.final.a = t.sf[0].winner;
      t.final.b = t.sf[1].winner;
      t.round = 2;
      t.wins = 2;
    } else if (t.round === 2) {
      t.final.winner = pFighter;
      t.champion = pFighter;
      t.wins = 3;
      this.save.career.cupsWon = (this.save.career.cupsWon || 0) + 1;
      this.save.career.champsByFighter = this.save.career.champsByFighter || {};
      this.save.career.champsByFighter[pFighter.id] = (this.save.career.champsByFighter[pFighter.id] || 0) + 1;
    }
  }

  _getCurrentTournamentOpponent() {
    const t = this.tournament;
    if (!t) return ROSTER[1];
    if (t.round === 0) return t.qf[0].b;
    if (t.round === 1) return t.sf[0].b;
    return t.final.b;
  }

  _launchCurrentTournamentBout() {
    const t = this.tournament;
    if (!t || t.champion) return;
    const opp = this._getCurrentTournamentOpponent();
    this.elBracket.classList.add('hidden');
    this.startMatch(ROSTER[this.selectedPlayerIdx], opp, ROUND_LABELS[t.round]);
  }

  _showBracketScreen() {
    const t = this.tournament;
    if (!t) return;
    this.mode = 'bracket';

    const slotHtml = (fighter, match) => {
      if (!fighter) {
        return `<div class="bracket-slot is-tbd"><span class="bracket-slot-name">TBD</span></div>`;
      }
      const isPlayer = fighter.id === t.playerId;
      const isWinner = match.winner && match.winner.id === fighter.id;
      const isElim = match.winner && match.winner.id !== fighter.id;
      const classes = ['bracket-slot'];
      if (isPlayer) classes.push('is-player');
      if (isWinner) classes.push('is-winner');
      if (isElim) classes.push('is-eliminated');
      const badge = isWinner ? 'WIN' : isPlayer ? 'YOU' : '';
      return `
        <div class="${classes.join(' ')}">
          <img class="bracket-avatar" src="${fighter.portrait}" alt="${fighter.name}" />
          <span class="bracket-slot-name">${fighter.name}</span>
          ${badge ? `<span class="bracket-badge">${badge}</span>` : ''}
        </div>
      `;
    };

    const matchHtml = (m, isPlayerCurrent) => `
      <div class="bracket-match ${isPlayerCurrent ? 'player-match' : ''}">
        ${slotHtml(m.a, m)}
        ${slotHtml(m.b, m)}
      </div>
    `;

    this.elBracketVisual.innerHTML = `
      <div class="bracket-col">
        <div class="bracket-col-title">QUARTERFINALS</div>
        ${t.qf.map((m, i) => matchHtml(m, t.round === 0 && i === 0 && !t.champion)).join('')}
      </div>
      <div class="bracket-col">
        <div class="bracket-col-title">SEMIFINALS</div>
        ${t.sf.map((m, i) => matchHtml(m, t.round === 1 && i === 0 && !t.champion)).join('')}
      </div>
      <div class="bracket-col">
        <div class="bracket-col-title">GRAND FINAL</div>
        ${matchHtml(t.final, t.round === 2 && !t.champion)}
      </div>
      <div class="bracket-col">
        <div class="bracket-col-title">GOLD BELT</div>
        <div class="champion-box">
          ${
            t.champion
              ? `<img class="champion-avatar" src="${t.champion.portrait}" alt="${t.champion.name}" />`
              : `<div class="champion-trophy">🏆</div>`
          }
          <div class="champion-label">MUD-CATCHING CHAMP</div>
          <div class="champion-name">${t.champion ? t.champion.name : '???'}</div>
        </div>
      </div>
    `;

    if (t.champion) {
      this.elBracketPill.textContent = '🏆 TOURNAMENT COMPLETE — VIP AWARD WON! 🏆';
      this.elBracketHeading.textContent = `${t.champion.name} WINS THE MUD-CATCHING CUP!`;
      this.elBracketSub.textContent = 'Grand Prize unlocked: Mr. Golden Rose VIP Gentleman Celebration & Gold Belt!';
      this.elBracketFightBtn.textContent = '🏆 START NEW TOURNAMENT';
      this.elBracketVipBtn.classList.remove('hidden');
    } else {
      const opp = this._getCurrentTournamentOpponent();
      this.elBracketPill.textContent = `ROUND ${t.round + 1} OF 3 — ${ROUND_LABELS[t.round]}`;
      this.elBracketHeading.textContent = `${ROSTER[this.selectedPlayerIdx].name} VS ${opp.name}`;
      this.elBracketSub.textContent = `Next opponent: ${opp.name} (${opp.style} · ${opp.maxHp} HP). Win the Cup to unlock Mr. Golden Rose!`;
      this.elBracketFightBtn.textContent = `🔔 FIGHT ${ROUND_LABELS[t.round]}!`;
      this.elBracketVipBtn.classList.add('hidden');
    }

    this.elBracket.classList.remove('hidden');
  }

  is2P() {
    if (this.net && this.net.isActive()) return false;
    return (this.gameMode === 'face_to_face' || this.gameMode === 'vs_death') && this.twoPlayer;
  }

  isHumanP2() {
    return this.is2P() || Boolean(this.net && this.net.isActive());
  }

  // ===== REAL-TIME WEBRTC P2P ONLINE MULTIPLAYER =====

  _openOnlineLobby() {
    if (this.elPlayerSelect) this.elPlayerSelect.classList.add('hidden');
    if (this.elTitle) this.elTitle.classList.add('hidden');
    if (this.elOnlineLobby) this.elOnlineLobby.classList.remove('hidden');
    if (this.gameMode === 'tournament') this.gameMode = 'face_to_face';
    if (this._syncModeUI) this._syncModeUI();
    if (this._pendingInviteRoom && this.elOnlineJoinInput) {
      this.elOnlineJoinInput.value = this._pendingInviteRoom;
      this._setOnlineStatus('warn', `Invite Room Code ${this._pendingInviteRoom} loaded — click JOIN ONLINE ROOM!`);
      this._pendingInviteRoom = '';
    }
    this.mode = 'menu';
  }

  _setOnlineStatus(kind, text) {
    if (!this.elOnlineStatus) return;
    this.elOnlineStatus.textContent = text;
    this.elOnlineStatus.classList.remove('is-ok', 'is-warn', 'is-err');
    if (kind === 'ok') this.elOnlineStatus.classList.add('is-ok');
    else if (kind === 'warn' || kind === 'waiting' || kind === 'connecting') this.elOnlineStatus.classList.add('is-warn');
    else if (kind === 'err') this.elOnlineStatus.classList.add('is-err');
  }

  _onOnlineRoomReady(code) {
    if (this.elOnlineCodeBox) this.elOnlineCodeBox.classList.remove('hidden');
    if (this.elOnlineRoomCode) this.elOnlineRoomCode.textContent = code;
  }

  _onOnlineConnected(role, code) {
    this._onlineGuestReady = false;
    this.remoteInput = { ix: 0, iz: 0, block: false };
    this._setOnlineStatus('ok', `Connected to Room ${code} as ${role === 'host' ? 'Player 1 (Host)' : 'Player 2 (Guest)'}!`);
    if (this.elOnlineLobby) this.elOnlineLobby.classList.add('hidden');
    if (this.elOnlineCodeBox) this.elOnlineCodeBox.classList.add('hidden');
    if (this.gameMode === 'tournament') this.gameMode = 'face_to_face';
    this._showToast(`🌐 CONNECTED TO ROOM ${code}!`);
    if (this._openFighterSelectScreen) this._openFighterSelectScreen();
    if (role === 'host') {
      this._sendOnlineLobbyState();
    }
  }

  _onOnlinePing(ms) {
    if (this.elOnlineHudBadge && this.net.isActive()) {
      this.elOnlineHudBadge.textContent = `🌐 ONLINE · ${ms}ms`;
    }
    if (this.mode === 'menu' && this._syncModeUI && this.net.isActive()) {
      this._syncModeUI();
    }
  }

  _onOnlineError(msg) {
    this._setOnlineStatus('err', `⚠️ ${msg}`);
    this._showToast(`⚠️ ${msg}`);
  }

  _onOnlineDisconnected(msg) {
    this.remoteInput = { ix: 0, iz: 0, block: false };
    this._guestTargetP1 = null;
    this._guestTargetP2 = null;
    this._clearGuestProjectiles();
    if (this.elOnlineHudBadge) this.elOnlineHudBadge.classList.add('hidden');
    this._showToast(`🔌 ${msg}`);
    if (this.mode !== 'menu') {
      this._quitToMenu();
    } else if (this.elTitle && !this.elTitle.classList.contains('hidden')) {
      this._showPlayerSelectScreen();
    } else {
      this._setOnlineStatus('warn', msg);
    }
  }

  _sendOnlineLobbyState() {
    if (!this.net.isHost()) return;
    this.net.send({
      t: 'lobby',
      gameMode: this.gameMode,
      p1Idx: this.selectedPlayerIdx,
      p2Idx: this.selectedRivalIdx,
      guestReady: this._onlineGuestReady,
    });
  }

  _handleOnlineMessage(msg) {
    switch (msg.t) {
      case 'lobby': {
        if (!this.net.isGuest()) return;
        this.gameMode = msg.gameMode === 'vs_death' ? 'vs_death' : 'face_to_face';
        if (typeof msg.p1Idx === 'number') this.selectedPlayerIdx = msg.p1Idx;
        if (typeof msg.p2Idx === 'number') this.selectedRivalIdx = msg.p2Idx;
        this._onlineGuestReady = Boolean(msg.guestReady);
        if (this._syncModeUI) this._syncModeUI();
        this._renderRosterGrids();
        this._previewSelectedFighters();
        break;
      }
      case 'pick': {
        if (!this.net.isHost()) return;
        if (typeof msg.p2Idx === 'number' && msg.p2Idx !== this.selectedPlayerIdx) {
          this.selectedRivalIdx = msg.p2Idx;
          this._renderRosterGrids();
          this._previewSelectedFighters();
          this._sendOnlineLobbyState();
        }
        break;
      }
      case 'ready': {
        if (!this.net.isHost()) return;
        this._onlineGuestReady = Boolean(msg.ready);
        if (this._syncModeUI) this._syncModeUI();
        this._showToast(this._onlineGuestReady ? '✅ PLAYER 2 IS READY!' : '⏳ PLAYER 2 PICKING...');
        this._sendOnlineLobbyState();
        break;
      }
      case 'start': {
        if (!this.net.isGuest()) return;
        this.gameMode = msg.gameMode === 'vs_death' ? 'vs_death' : 'face_to_face';
        this.toTheDeath = Boolean(msg.toTheDeath);
        this.selectedPlayerIdx = msg.p1Idx ?? 0;
        this.selectedRivalIdx = msg.p2Idx ?? 1;
        this._startGuestOnlineMatch(ROSTER[this.selectedPlayerIdx], ROSTER[this.selectedRivalIdx], msg.roundLabel || '🌐 ONLINE MATCH');
        break;
      }
      case 'input': {
        if (!this.net.isHost()) return;
        this.remoteInput.ix = Number(msg.ix) || 0;
        this.remoteInput.iz = Number(msg.iz) || 0;
        this.remoteInput.block = Boolean(msg.block);
        break;
      }
      case 'action': {
        if (!this.net.isHost()) return;
        this._handleRemoteGuestAction(msg.action);
        break;
      }
      case 'state': {
        if (!this.net.isGuest()) return;
        this._applyGuestStateSnapshot(msg);
        break;
      }
      case 'boing': {
        if (!this.net.isGuest()) return;
        if (typeof msg.br === 'number') this.boutRound = msg.br;
        this._triggerBoingGong(msg.word || '🔔 BOING!! 🔔', Boolean(msg.isEnd), true);
        break;
      }
      case 'round_over': {
        if (!this.net.isGuest()) return;
        this._applyGuestRoundOver(msg);
        break;
      }
      case 'round_start': {
        if (!this.net.isGuest() || !this.player || !this.rival) return;
        this.boutRound = msg.br || Math.min(3, this.boutRound + 1);
        this._startBoutRound();
        break;
      }
      case 'callout': {
        if (!this.net.isGuest()) return;
        this.showCallout(msg.text, msg.dur || 1.2);
        break;
      }
      case 'finish': {
        if (!this.net.isGuest()) return;
        const winner = msg.winnerIsP1 ? this.player : this.rival;
        const loser = msg.winnerIsP1 ? this.rival : this.player;
        this.stats.slams = msg.slams || 0;
        this.stats.mudCatches = msg.mudCatches || 0;
        this._finishMatch(winner, loser, msg.reason || 'Online match concluded!', Boolean(msg.wasFatality));
        break;
      }
      case 'rematch_req': {
        if (!this.net.isHost()) return;
        this._showToast('🔁 PLAYER 2 WANTS A REMATCH!');
        break;
      }
      case 'back_to_select': {
        this.elResult.classList.add('hidden');
        this.elHud.classList.add('hidden');
        this._onlineGuestReady = false;
        if (this._syncModeUI) this._syncModeUI();
        this._renderRosterGrids();
        if (this.elTitle) this.elTitle.classList.remove('hidden');
        this.mode = 'menu';
        break;
      }
    }
  }

  _handleRemoteGuestAction(action) {
    if (!action) return;
    if (this.mode === 'grapple') {
      if (action === 'grapple') {
        this.grappleThrowChoiceP2 = 'slam';
        this.grappleMeter = Math.max(0, this.grappleMeter - 9.5);
        sfx.playHit(false);
        this.effects.addShake(0.07, 0.07);
      } else if (action === 'strike') {
        this.grappleThrowChoiceP2 = 'suplex';
        this.grappleMeter = Math.max(0, this.grappleMeter - 9.5);
        sfx.playHit(false);
        this.effects.addShake(0.07, 0.07);
      } else if (action === 'mud') {
        this.grappleThrowChoiceP2 = 'dunk';
        this.grappleMeter = Math.max(0, this.grappleMeter - 9.5);
        sfx.playMudSplash(0.45);
        this.effects.addShake(0.07, 0.07);
      } else if (action === 'dash') {
        this.grappleMeter = Math.max(0, this.grappleMeter - 8.5);
        sfx.playHit(false);
      }
      return;
    }
    if (this.mode === 'pin' && this.pinState && this.pinState.defender === this.rival) {
      if (['dash', 'strike', 'grapple'].includes(action)) {
        this.pinState.escapeMeter += 13;
        sfx.playMudSplash(0.4);
      }
      return;
    }
    if (this.mode === 'finish_her' && this.finishHerState && this.finishHerState.winner === this.rival) {
      if (['pinfin', 'strike', 'grapple', 'dash'].includes(action)) {
        this._executeFatality(this.finishHerState.winner, this.finishHerState.loser);
      }
      return;
    }
    if (this.mode === 'playing') {
      this._handleFighterAction(this.rival, this.player, action, this.lastKeyTimesP2);
    }
  }

  _updateRemotePlayer2Input(dt) {
    if (!this.rival.canAct()) return;
    if (this.remoteInput.block) {
      this._faceTarget(this.rival, this.player);
      this.rival.state = 'block';
      return;
    } else if (this.rival.state === 'block') {
      this.rival.state = 'idle';
    }
    let ix = this.remoteInput.ix;
    let iz = this.remoteInput.iz;
    if (ix !== 0 || iz !== 0) {
      const len = Math.hypot(ix, iz);
      ix /= len;
      iz /= len;
      const mudDrag = 1 - (this.rival.muddy / 100) * 0.14;
      const accel = (this.rival.ropeBoostTimer > 0 ? 28 : 19) * mudDrag;
      this.rival.vel.x += ix * accel * dt;
      this.rival.vel.z += iz * accel * dt;
      this.rival.facing = Math.atan2(ix, iz);
      this.rival.state = 'move';
    } else if (this.rival.state === 'move') {
      this.rival.state = 'idle';
    }
  }

  _startGuestOnlineMatch(playerFighter, oppFighter, roundLabel) {
    this.startMatch(playerFighter, oppFighter, roundLabel, true);
  }

  _sendOnlineStateSnapshot() {
    if (!this.net.isHost() || !this.player || !this.rival) return;
    const pack = (w) => ({
      x: Math.round(w.pos.x * 1000) / 1000,
      z: Math.round(w.pos.z * 1000) / 1000,
      h: Math.round(w.heightOffset * 1000) / 1000,
      f: Math.round(w.facing * 1000) / 1000,
      vx: Math.round(w.vel.x * 100) / 100,
      vz: Math.round(w.vel.z * 100) / 100,
      hp: Math.round(w.hp * 10) / 10,
      mhp: w.maxHp,
      st: Math.round(w.stamina),
      hy: Math.round(w.hype),
      mud: Math.round(w.muddy),
      s: w.state,
      sd: Math.round((w.stateDuration || 0) * 100) / 100,
      cs: w.comboStep || 0,
      mb: w.mudBlindTimer > 0 ? 1 : 0,
    });
    const proj = this.projectiles.map((p) => [
      Math.round(p.mesh.position.x * 100) / 100,
      Math.round(p.mesh.position.y * 100) / 100,
      Math.round(p.mesh.position.z * 100) / 100,
    ]);
    this.net.send({
      t: 'state',
      m: this.mode,
      tm: Math.round(this.matchTimer * 10) / 10,
      gm: Math.round(this.grappleMeter),
      mashVis: !this.elMashPrompt.classList.contains('hidden'),
      mashTitle: this.elMashTitle?.textContent || '',
      mashHint: this.elMashHint?.textContent || '',
      mashPct: this.elMashBar?.style.width || '50%',
      catchVis: !this.elCatchAlert.classList.contains('hidden'),
      fatVis: Boolean(this.elFatalityBanner && !this.elFatalityBanner.classList.contains('hidden')),
      fatTitle: this.elFatalityTitle?.textContent || '',
      fatSub: this.elFatalitySub?.textContent || '',
      fhWin: this.finishHerState ? (this.finishHerState.winner === this.player ? 1 : 2) : 0,
      ftWin: this.fatalityState ? (this.fatalityState.winner === this.player ? 1 : 2) : 0,
      ftP: this.fatalityState ? Math.round((this.fatalityState.timer / Math.max(0.01, this.fatalityState.duration)) * 100) / 100 : 0,
      p1: pack(this.player),
      p2: pack(this.rival),
      pr: proj,
      br: this.boutRound,
      rw: [this.roundWins.p1, this.roundWins.p2],
      rs: [this.roundScore.p1, this.roundScore.p2],
      tsc: [this.totalScore.p1, this.totalScore.p2],
    });
  }

  _applyGuestStateSnapshot(snap) {
    if (!this.player || !this.rival || this.mode === 'finished') return;
    if (snap.m && snap.m !== 'finished') {
      if (snap.m === 'finish_her' && this.mode !== 'finish_her') {
        this.scene.background.setHex(0x1f050c);
        if (this.scene.fog) this.scene.fog.color.setHex(0x1f050c);
        sfx.playBell(2);
      } else if (snap.m === 'playing' && this.mode === 'finish_her') {
        this.scene.background.setHex(0x04020a);
        if (this.scene.fog) this.scene.fog.color.setHex(0x060410);
      }
      this.mode = snap.m;
    }
    this.matchTimer = snap.tm ?? this.matchTimer;
    this.grappleMeter = snap.gm ?? this.grappleMeter;
    // MudSlam 3 BOING round state (Host authoritative)
    if (typeof snap.br === 'number') this.boutRound = snap.br;
    if (Array.isArray(snap.rw)) this.roundWins = { p1: snap.rw[0] || 0, p2: snap.rw[1] || 0 };
    if (Array.isArray(snap.rs)) this.roundScore = { p1: snap.rs[0] || 0, p2: snap.rs[1] || 0 };
    if (Array.isArray(snap.tsc)) this.totalScore = { p1: snap.tsc[0] || 0, p2: snap.tsc[1] || 0 };

    // Sync finish_her / fatality camera helper states
    if (snap.fhWin) {
      const w = snap.fhWin === 1 ? this.player : this.rival;
      const l = snap.fhWin === 1 ? this.rival : this.player;
      this.finishHerState = { winner: w, loser: l, timer: 4 };
    } else {
      this.finishHerState = null;
    }
    if (snap.ftWin) {
      const w = snap.ftWin === 1 ? this.player : this.rival;
      const l = snap.ftWin === 1 ? this.rival : this.player;
      this.fatalityState = { winner: w, loser: l, timer: (snap.ftP || 0) * 2.5, duration: 2.5 };
    } else {
      this.fatalityState = null;
    }

    // Sync HUD mash / catch / fatality prompts
    this.elMashPrompt.classList.toggle('hidden', !snap.mashVis);
    if (snap.mashVis) {
      if (this.elMashTitle) this.elMashTitle.textContent = snap.mashTitle;
      if (this.elMashHint) this.elMashHint.textContent = snap.mashHint;
      if (this.elMashBar) this.elMashBar.style.width = snap.mashPct;
    }
    this.elCatchAlert.classList.toggle('hidden', !snap.catchVis);
    if (this.elFatalityBanner) {
      this.elFatalityBanner.classList.toggle('hidden', !snap.fatVis);
      if (snap.fatVis) {
        if (this.elFatalityTitle) this.elFatalityTitle.textContent = snap.fatTitle;
        if (this.elFatalitySub) this.elFatalitySub.textContent = snap.fatSub;
      }
    }

    const syncW = (w, data, prevTarget) => {
      if (!data) return prevTarget;
      const hpDrop = (prevTarget?.hp ?? w.hp) - data.hp;
      const mudGain = data.mud - (prevTarget?.mud ?? w.muddy);
      if (hpDrop >= 2) {
        const heavy = hpDrop >= 12;
        sfx.playHit(heavy);
        this.effects.spawnHitSparks(w.pos.clone().add(new THREE.Vector3(0, 1.25, 0)), heavy ? 0xf97316 : 0xfde047, heavy ? 16 : 9);
        this.effects.addShake(heavy ? 0.34 : 0.14, heavy ? 0.24 : 0.12);
      }
      if (mudGain >= 5) {
        sfx.playMudSplash(mudGain >= 14 ? 1.2 : 0.75);
        this.effects.spawnMudSplash(w.pos, mudGain >= 14 ? 22 : 12, mudGain >= 14 ? 1.25 : 0.85);
      }
      w.hp = data.hp;
      w.maxHp = data.mhp || w.maxHp;
      w.stamina = data.st;
      w.hype = data.hy;
      if (w.muddy !== data.mud) {
        w.muddy = data.mud;
        w.updateMudVisuals();
      }
      w.vel.set(data.vx || 0, 0, data.vz || 0);
      w.comboStep = data.cs || 0;
      w.mudBlindTimer = data.mb ? 0.5 : 0;
      if (w.state !== data.s) {
        w.setState(data.s, data.sd || 0);
        if (data.s === 'knockdown' || data.s === 'slam_victim') {
          sfx.playSlam();
          this.effects.spawnMudSplash(w.pos, 20, 1.15);
        }
      }
      return data;
    };

    this._guestTargetP1 = syncW(this.player, snap.p1, this._guestTargetP1);
    this._guestTargetP2 = syncW(this.rival, snap.p2, this._guestTargetP2);
    this._syncGuestProjectiles(snap.pr || []);
  }

  _interpolateGuest(dt) {
    const k = Math.min(1, dt * 18);
    const applyLerp = (w, tgt) => {
      if (!w || !tgt) return;
      w.pos.x = THREE.MathUtils.lerp(w.pos.x, tgt.x, k);
      w.pos.z = THREE.MathUtils.lerp(w.pos.z, tgt.z, k);
      w.heightOffset = THREE.MathUtils.lerp(w.heightOffset, tgt.h || 0, k);
      let df = tgt.f - w.facing;
      while (df > Math.PI) df -= Math.PI * 2;
      while (df < -Math.PI) df += Math.PI * 2;
      w.facing += df * k;
      w.syncTransform();
    };
    applyLerp(this.player, this._guestTargetP1);
    applyLerp(this.rival, this._guestTargetP2);
  }

  _syncGuestProjectiles(coords) {
    while (this._guestProjPool.length < coords.length) {
      const m = this.mudGlobTemplate
        ? this.mudGlobTemplate.clone(true)
        : new THREE.Mesh(
            new THREE.IcosahedronGeometry(0.16, 1),
            new THREE.MeshPhysicalMaterial({ color: 0x261206, roughness: 0.1, clearcoat: 1 })
          );
      m.scale.setScalar(1.1);
      m.visible = false;
      this.scene.add(m);
      this._guestProjPool.push(m);
    }
    for (let i = 0; i < this._guestProjPool.length; i++) {
      const m = this._guestProjPool[i];
      if (i < coords.length) {
        const [x, y, z] = coords[i];
        m.position.set(x, y, z);
        m.rotation.x += 0.2;
        m.rotation.y += 0.25;
        m.visible = true;
      } else {
        m.visible = false;
      }
    }
  }

  _clearGuestProjectiles() {
    for (const m of this._guestProjPool) {
      this.scene.remove(m);
    }
    this._guestProjPool = [];
  }

  _sendGuestLiveInput(dt) {
    this._sendGuestLiveInput_impl(dt);
  }

  _sendGuestLiveInput_impl(dt) {
    if (!this.net.isGuest()) return;
    let ix = 0;
    let iz = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iz += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;
    if (this.controller && (Math.abs(this.controller.p1.ix) > 0.05 || Math.abs(this.controller.p1.iz) > 0.05)) {
      ix = this.controller.p1.ix;
      iz = this.controller.p1.iz;
    }
    const block =
      this.keys.has('KeyQ') ||
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight') ||
      Boolean(this.controller?.p1.block);
    const sig = `${Math.round(ix * 20)},${Math.round(iz * 20)},${block ? 1 : 0}`;
    this._guestInputAccum += dt;
    if (sig !== this._lastGuestInputSig || this._guestInputAccum >= 0.05) {
      this._lastGuestInputSig = sig;
      this._guestInputAccum = 0;
      this.net.send({ t: 'input', ix, iz, block });
    }
  }

  // ===== GAME CONTROLLER & VIRTUAL GAMEPAD INTERFACE =====

  _bindVirtualGamepad() {
    const stickBase = document.getElementById('vpad-stick-base');
    const stickKnob = document.getElementById('vpad-stick-knob');
    const blockBtn = document.getElementById('vpad-block-btn');

    if (stickBase && stickKnob) {
      let activePtr = null;
      const maxR = 44;
      const updateStick = (clientX, clientY) => {
        const rect = stickBase.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        let dx = clientX - cx;
        let dy = clientY - cy;
        const dist = Math.hypot(dx, dy);
        if (dist > maxR) {
          dx = (dx / dist) * maxR;
          dy = (dy / dist) * maxR;
        }
        stickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
        this.controller.setVirtualAxes(dx / maxR, dy / maxR);
      };
      const resetStick = () => {
        activePtr = null;
        stickKnob.style.transform = 'translate(0px, 0px)';
        this.controller.setVirtualAxes(0, 0);
      };

      stickBase.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        activePtr = e.pointerId;
        try { stickBase.setPointerCapture(e.pointerId); } catch {}
        updateStick(e.clientX, e.clientY);
      });
      stickBase.addEventListener('pointermove', (e) => {
        if (activePtr !== e.pointerId) return;
        e.preventDefault();
        updateStick(e.clientX, e.clientY);
      });
      stickBase.addEventListener('pointerup', (e) => {
        if (activePtr === e.pointerId) resetStick();
      });
      stickBase.addEventListener('pointercancel', (e) => {
        if (activePtr === e.pointerId) resetStick();
      });
    }

    if (blockBtn) {
      const releaseBlock = () => {
        blockBtn.classList.remove('is-held');
        this.controller.setVirtualBlock(false);
      };
      blockBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        blockBtn.classList.add('is-held');
        this.controller.setVirtualBlock(true);
        this.controller.triggerVirtualAction('block');
      });
      blockBtn.addEventListener('pointerup', releaseBlock);
      blockBtn.addEventListener('pointercancel', releaseBlock);
      blockBtn.addEventListener('pointerleave', releaseBlock);
    }

    document.querySelectorAll('#virtual-gamepad [data-vaction]').forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        const act = btn.getAttribute('data-vaction');
        if (act) this.controller.triggerVirtualAction(act);
      });
    });
  }

  _openControllerModal() {
    if (!this.elControllerScreen) return;
    if (['playing', 'grapple', 'pin', 'finish_her'].includes(this.mode)) {
      this._ctrlReturnMode = this.mode;
      this.mode = 'pause';
    } else if (this.mode === 'pause') {
      this._ctrlReturnMode = 'pause';
      if (this.elPauseScreen) this.elPauseScreen.classList.add('hidden');
    } else {
      this._ctrlReturnMode = null;
    }
    this._syncControllerUI();
    this.elControllerScreen.classList.remove('hidden');
  }

  _closeControllerModal() {
    if (!this.elControllerScreen) return;
    this.controller?.cancelCapture();
    if (this.elCtrlRemapBanner) this.elCtrlRemapBanner.classList.add('hidden');
    this.elControllerScreen.classList.add('hidden');
    if (this._ctrlReturnMode === 'pause') {
      if (this.elPauseScreen) this.elPauseScreen.classList.remove('hidden');
      this.mode = 'pause';
    } else if (this._ctrlReturnMode) {
      this.mode = this._ctrlReturnMode;
    }
    this._ctrlReturnMode = null;
    this._syncControllerUI();
  }

  _renderControllerMapGrid() {
    if (!this.elCtrlMapGrid || !this.controller) return;
    this.elCtrlMapGrid.innerHTML = '';

    const navRow = document.createElement('div');
    navRow.className = 'ctrl-map-row';
    navRow.innerHTML = `<span class="ctrl-btn-chip chip-blue">L-STICK / D-PAD</span><span>360° Move / Menu &amp; Roster Nav</span>`;
    this.elCtrlMapGrid.appendChild(navRow);

    for (const item of GAMEPAD_ACTIONS) {
      const btnLabel = this.controller.getButtonLabel(item.action);
      const isCap = this.controller._captureAction === item.action;
      const row = document.createElement('button');
      row.type = 'button';
      row.className = `ctrl-map-row ctrl-remap-row${isCap ? ' is-capturing' : ''}`;
      row.innerHTML = `<span class="ctrl-btn-chip ${item.chipClass}">${isCap ? 'PRESS BTN...' : btnLabel}</span><span><strong>${item.title}</strong> · ${item.desc}</span>`;
      row.addEventListener('click', () => {
        if (!this.controller.hasHardwarePad()) {
          this._showToast('🎮 CONNECT A CONTROLLER & PRESS A BUTTON FIRST!');
        }
        this.controller.startCapture(item.action, (act, btnIdx) => {
          if (this.elCtrlRemapBanner) this.elCtrlRemapBanner.classList.add('hidden');
          this._syncControllerUI();
          this._persist(false);
          this._showToast(`🎮 BOUND ${item.title.toUpperCase()} → ${GAMEPAD_BUTTON_NAMES[btnIdx] || 'BTN ' + btnIdx}`);
        });
        if (this.elCtrlRemapBanner) {
          this.elCtrlRemapBanner.textContent = `🎯 PRESS ANY BUTTON ON YOUR GAMEPAD FOR "${item.title.toUpperCase()}" (ESC TO CANCEL)`;
          this.elCtrlRemapBanner.classList.remove('hidden');
        }
        this._renderControllerMapGrid();
      });
      this.elCtrlMapGrid.appendChild(row);
    }
  }

  _syncControllerUI() {
    const pads = this.controller ? this.controller.getConnectedSummary() : [];
    const p1 = pads[0] || null;
    const p2 = pads[1] || null;

    if (this.elCtrlSlot1) this.elCtrlSlot1.classList.toggle('is-connected', Boolean(p1));
    if (this.elCtrlSlot1Name) {
      this.elCtrlSlot1Name.textContent = p1
        ? `✅ CONNECTED: ${p1.name}`
        : 'Not connected — press any button on pad';
    }
    if (this.elCtrlSlot2) this.elCtrlSlot2.classList.toggle('is-connected', Boolean(p2));
    if (this.elCtrlSlot2Name) {
      this.elCtrlSlot2Name.textContent = p2
        ? `✅ CONNECTED: ${p2.name}`
        : 'Optional — connect 2nd pad for 2P Local';
    }
    if (this.elCtrlVirtualBtn) {
      const vOn = Boolean(this.controller?.virtualEnabled);
      this.elCtrlVirtualBtn.classList.toggle('active', vOn);
      this.elCtrlVirtualBtn.textContent = vOn ? '🕹 ON-SCREEN CONTROLLER: ON' : '🕹 ON-SCREEN CONTROLLER: OFF';
    }
    if (this.elCtrlRumbleBtn) {
      const rOn = Boolean(this.controller?.rumbleEnabled);
      this.elCtrlRumbleBtn.classList.toggle('active', rOn);
      this.elCtrlRumbleBtn.textContent = rOn ? '📳 RUMBLE HAPTICS: ON' : '📳 RUMBLE HAPTICS: OFF';
    }
    document.querySelectorAll('[data-gp-preset]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.gpPreset === this.controller?.presetId);
    });
    this._renderControllerMapGrid();
    if (this.elCtrlHudBtn) {
      const active = Boolean(p1 || this.controller?.virtualEnabled);
      this.elCtrlHudBtn.classList.toggle('active-audio', active);
      this.elCtrlHudBtn.textContent = p1
        ? `🎮 PAD (${pads.length})`
        : this.controller?.virtualEnabled
          ? '🕹 PAD: ON'
          : '🎮 CONTROLLER';
    }
  }

  _onControllerConnectionChange(pads, ev) {
    this._syncControllerUI();
    if (this.controller.hasHardwarePad() || this._gpActive) {
      this._syncFighterGridHighlight();
      this._updateControllerHint();
    }
    if (ev) {
      this._showToast(
        ev.connected
          ? `🎮 CONTROLLER CONNECTED: ${ev.id}`
          : `🎮 CONTROLLER DISCONNECTED: ${ev.id}`
      );
      if (ev.connected) {
        this._gpActive = true;
        this.controller.rumble(0, 0.45, 0.35, 130);
        this._ensureOverlayFocus();
      }
    }
  }

  _getActiveMenuOverlay() {
    if (!this.introDismissed) return 'intro';
    if (this.elChooseBitchSplash && !this.elChooseBitchSplash.classList.contains('hidden') && this.elChooseBitchSplash.classList.contains('is-popping')) {
      return 'choose_splash';
    }
    if (this.elControllerScreen && !this.elControllerScreen.classList.contains('hidden')) return 'controller';
    if (this.elMovesScreen && !this.elMovesScreen.classList.contains('hidden')) return 'moves';
    if (this.elPauseScreen && !this.elPauseScreen.classList.contains('hidden')) return 'pause';
    if (this.elResult && !this.elResult.classList.contains('hidden')) return 'result';
    if (this.elOnlineLobby && !this.elOnlineLobby.classList.contains('hidden')) return 'online';
    if (this.elTrophyScreen && !this.elTrophyScreen.classList.contains('hidden')) return 'trophy';
    if (this.elBracket && !this.elBracket.classList.contains('hidden')) return 'bracket';
    if (this.elTitle && !this.elTitle.classList.contains('hidden')) return 'fighter_select';
    if (this.elPlayerSelect && !this.elPlayerSelect.classList.contains('hidden')) return 'mode_select';
    if (this.elVipStageBar && !this.elVipStageBar.classList.contains('hidden')) return 'vip';
    return null;
  }

  _getOverlayRoot(overlayId) {
    switch (overlayId) {
      case 'controller': return this.elControllerScreen;
      case 'moves': return this.elMovesScreen;
      case 'pause': return this.elPauseScreen;
      case 'result': return this.elResult;
      case 'online': return this.elOnlineLobby;
      case 'trophy': return this.elTrophyScreen;
      case 'bracket': return this.elBracket;
      case 'fighter_select': return this.elTitle;
      case 'mode_select': return this.elPlayerSelect;
      case 'vip': return this.elVipStageBar;
      default: return null;
    }
  }

  _isElementNavigable(el) {
    if (!el || el.disabled) return false;
    if (el.classList.contains('hidden') || el.classList.contains('disabled')) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  _getOverlayNavTargets(overlayId) {
    const root = this._getOverlayRoot(overlayId);
    if (!root) return [];
    let selector = 'button, input[type="text"]';
    if (overlayId === 'fighter_select') {
      // On Fighter Select, bottom action bar + top controls (roster cards use dedicated 2D grid nav)
      selector = '.title-actions button, #players-bar button, #back-to-player-select-btn';
    }
    const nodes = Array.from(root.querySelectorAll(selector));
    return nodes.filter((el) => this._isElementNavigable(el));
  }

  _getDefaultOverlayFocus(overlayId) {
    const preferredIds = {
      mode_select: ['ps-mode-face', 'ps-continue-btn'],
      online: ['online-host-btn', 'online-join-btn', 'online-back-btn'],
      bracket: ['bracket-fight-btn', 'bracket-menu-btn'],
      trophy: ['trophy-close-btn', 'save-now-btn'],
      vip: ['vip-bracket-btn', 'vip-trophy-btn', 'vip-menu-btn'],
      controller: ['ctrl-toggle-virtual-btn', 'controller-close-btn'],
      moves: ['moves-close-btn'],
      pause: ['pause-resume-btn'],
      result: ['next-match-btn', 'rematch-btn', 'menu-btn'],
      fighter_select: ['start-btn', 'resume-btn', 'title-controller-btn'],
    }[overlayId] || [];

    for (const id of preferredIds) {
      const el = document.getElementById(id);
      if (this._isElementNavigable(el)) return el;
    }
    const targets = this._getOverlayNavTargets(overlayId);
    return targets[0] || null;
  }

  _clearControllerFocus() {
    if (this._gpFocusEl) {
      this._gpFocusEl.classList.remove('gp-focus');
      this._gpFocusEl = null;
    }
    if (this.elPlayerSection) this.elPlayerSection.classList.remove('gp-active-grid');
    if (this.elRivalSection) this.elRivalSection.classList.remove('gp-active-grid');
  }

  _setControllerFocus(el) {
    if (this._gpFocusEl && this._gpFocusEl !== el) {
      this._gpFocusEl.classList.remove('gp-focus');
    }
    this._gpFocusEl = el || null;
    if (el) {
      el.classList.add('gp-focus');
      try {
        el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
      } catch {
        // ignore
      }
    }
  }

  _getAvailableFighterSections() {
    const rivalVisible = Boolean(this.elRivalSection && !this.elRivalSection.classList.contains('hidden'));
    if (this.net?.isHost()) return [0, 2];
    if (this.net?.isGuest()) return rivalVisible ? [1, 2] : [2];
    if (!rivalVisible) return [0, 2];
    return [0, 1, 2];
  }

  _syncFighterGridHighlight() {
    const overlay = this._getActiveMenuOverlay();
    const showGridHighlight = overlay === 'fighter_select' && (this._gpActive || this.controller?.hasHardwarePad());
    if (!showGridHighlight) {
      if (this.elPlayerSection) this.elPlayerSection.classList.remove('gp-active-grid');
      if (this.elRivalSection) this.elRivalSection.classList.remove('gp-active-grid');
      return;
    }
    const sections = this._getAvailableFighterSections();
    if (!sections.includes(this._gpFighterSide)) {
      this._gpFighterSide = sections[0];
    }
    const twoPadsLocal = this.is2P() && (this.controller?.connectedPads?.length || 0) >= 2;
    if (this.elPlayerSection) {
      this.elPlayerSection.classList.toggle('gp-active-grid', this._gpFighterSide === 0 || twoPadsLocal);
    }
    if (this.elRivalSection) {
      this.elRivalSection.classList.toggle('gp-active-grid', this._gpFighterSide === 1 || twoPadsLocal);
    }
    if (this._gpFighterSide !== 2 && this._gpFocusEl) {
      this._gpFocusEl.classList.remove('gp-focus');
      this._gpFocusEl = null;
    } else if (this._gpFighterSide === 2) {
      const targets = this._getOverlayNavTargets('fighter_select');
      if (!this._gpFocusEl || !targets.includes(this._gpFocusEl)) {
        this._setControllerFocus(this._getDefaultOverlayFocus('fighter_select'));
      }
    }
  }

  _ensureOverlayFocus() {
    const overlay = this._getActiveMenuOverlay();
    if (!overlay || overlay === 'intro' || overlay === 'choose_splash') {
      this._clearControllerFocus();
      return;
    }
    if (overlay === 'fighter_select') {
      this._syncFighterGridHighlight();
      return;
    }
    if (this.elPlayerSection) this.elPlayerSection.classList.remove('gp-active-grid');
    if (this.elRivalSection) this.elRivalSection.classList.remove('gp-active-grid');
    const targets = this._getOverlayNavTargets(overlay);
    if (!this._gpFocusEl || !targets.includes(this._gpFocusEl)) {
      this._setControllerFocus(this._getDefaultOverlayFocus(overlay));
    }
  }

  _updateControllerHint() {
    if (!this.elGpNavHint || !this.elGpNavHintText) return;
    const hasPad = Boolean(this.controller?.hasHardwarePad() || this._gpActive);
    const overlay = this._getActiveMenuOverlay();
    if (!hasPad || !overlay || overlay === 'intro' || overlay === 'choose_splash') {
      this.elGpNavHint.classList.add('hidden');
      this._gpLastOverlay = overlay;
      return;
    }

    if (overlay !== this._gpLastOverlay) {
      this._gpLastOverlay = overlay;
      if (overlay === 'fighter_select') {
        this._gpFighterSide = this.net?.isGuest() ? 1 : 0;
      }
      this._ensureOverlayFocus();
    } else if (overlay === 'fighter_select') {
      this._syncFighterGridHighlight();
    }

    const hintMap = {
      mode_select: 'D-PAD/STICK Navigate · A/✕ Select · Y/△ 1P/2P · SELECT Controller · START Continue',
      fighter_select: 'D-PAD/STICK Pick Fighter · LB/RB Switch Grid/Buttons · A/✕ Confirm · Y/△ 1P/2P · B/○ Back · START Fight!',
      online: 'D-PAD/STICK Navigate · A/✕ Select · B/○ Back · START Host Room',
      bracket: 'D-PAD/STICK Navigate · A/✕ Select · B/○ Menu · START Next Bout!',
      trophy: 'D-PAD/STICK Navigate · A/✕ Select · B/○ Close',
      vip: 'D-PAD/STICK Navigate · A/✕ Select · B/○ Title Menu',
      controller: 'D-PAD/STICK Navigate · A/✕ Toggle · B/○ or START Done',
      moves: 'A/✕, B/○, SELECT or START Resume Match',
      pause: 'D-PAD/STICK Navigate · A/✕ Select · B/○ or START Resume',
      result: 'D-PAD/STICK Navigate · A/✕ Select · B/○ Menu · START Continue',
    };
    this.elGpNavHintText.textContent = hintMap[overlay] || 'D-PAD/STICK Navigate · A/✕ Select · B/○ Back';
    this.elGpNavHint.classList.remove('hidden');
  }

  _moveOverlayFocus(overlayId, dir, slot = 0) {
    const targets = this._getOverlayNavTargets(overlayId);
    if (!targets.length) return;

    let current = this._gpFocusEl;
    if (!current || !targets.includes(current)) {
      this._setControllerFocus(this._getDefaultOverlayFocus(overlayId) || targets[0]);
      this.controller?.rumble(slot, 0.04, 0.12, 22);
      return;
    }

    if (targets.length === 1) {
      this._setControllerFocus(targets[0]);
      return;
    }

    const curRect = current.getBoundingClientRect();
    const cx = curRect.left + curRect.width * 0.5;
    const cy = curRect.top + curRect.height * 0.5;

    let best = null;
    let bestScore = Infinity;

    for (const el of targets) {
      if (el === current) continue;
      const r = el.getBoundingClientRect();
      const ex = r.left + r.width * 0.5;
      const ey = r.top + r.height * 0.5;
      const dx = ex - cx;
      const dy = ey - cy;

      let primary = 0;
      let ortho = 0;
      if (dir === 'right') {
        if (dx <= 8) continue;
        primary = dx;
        ortho = Math.abs(dy);
      } else if (dir === 'left') {
        if (dx >= -8) continue;
        primary = -dx;
        ortho = Math.abs(dy);
      } else if (dir === 'down') {
        if (dy <= 8) continue;
        primary = dy;
        ortho = Math.abs(dx);
      } else if (dir === 'up') {
        if (dy >= -8) continue;
        primary = -dy;
        ortho = Math.abs(dx);
      }

      const score = primary + ortho * 2.4;
      if (score < bestScore) {
        bestScore = score;
        best = el;
      }
    }

    // Wrap around sequentially so D-Pad navigation never gets stuck at edges
    if (!best) {
      const idx = targets.indexOf(current);
      const step = (dir === 'right' || dir === 'down') ? 1 : -1;
      best = targets[(idx + step + targets.length) % targets.length];
    }

    this._setControllerFocus(best);
    this.controller?.rumble(slot, 0.04, 0.12, 22);
  }

  _getGridColumnCount(container) {
    if (!container) return 3;
    const cards = container.querySelectorAll('.fighter-pick');
    if (cards.length < 2) return 3;
    const top0 = cards[0].getBoundingClientRect().top;
    let cols = 1;
    for (let i = 1; i < Math.min(cards.length, 8); i++) {
      if (Math.abs(cards[i].getBoundingClientRect().top - top0) < 12) cols++;
      else break;
    }
    return Math.max(1, cols);
  }

  _moveRosterGridSelection(isRival, dir, slot = 0) {
    const container = isRival ? this.elRivalGrid : this.elPlayerGrid;
    const cols = this._getGridColumnCount(container);
    const total = ROSTER.length;
    const cur = isRival ? this.selectedRivalIdx : this.selectedPlayerIdx;

    let delta = 0;
    if (dir === 'left') delta = -1;
    else if (dir === 'right') delta = 1;
    else if (dir === 'up') delta = -cols;
    else if (dir === 'down') delta = cols;

    let next = cur + delta;
    if (next < 0) next = Math.max(0, total - 1 - ((cols - 1 - (cur % cols)) % cols));
    if (next >= total) next = cur % cols;

    if (isRival && next === this.selectedPlayerIdx) {
      const nudge = delta >= 0 ? 1 : -1;
      next = (next + nudge + total) % total;
    }

    if (isRival) {
      if (this.net?.isHost()) return;
      this.selectedRivalIdx = next;
    } else {
      if (this.net?.isGuest()) return;
      this.selectedPlayerIdx = next;
      if (this.selectedRivalIdx === next) {
        this.selectedRivalIdx = (next + 1) % total;
      }
    }

    this._renderRosterGrids();
    this._previewSelectedFighters();
    this._persist(false);
    if (this.net?.isHost() && !isRival) this._sendOnlineLobbyState();
    if (this.net?.isGuest() && isRival) this.net.send({ t: 'pick', p2Idx: this.selectedRivalIdx });

    const activeCard = container?.querySelector('.fighter-pick.active');
    if (activeCard) {
      try {
        activeCard.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
      } catch {
        // ignore
      }
    }
    this._syncFighterGridHighlight();
    this.controller?.rumble(slot, 0.05, 0.14, 24);
  }

  _handleControllerNav(slot, dir) {
    this._gpActive = true;
    const overlay = this._getActiveMenuOverlay();
    if (!overlay || overlay === 'intro' || overlay === 'choose_splash') return;

    if (overlay === 'fighter_select') {
      const rivalVisible = Boolean(this.elRivalSection && !this.elRivalSection.classList.contains('hidden'));
      // In 2P Local Versus, Controller 2 directly moves P2 fighter grid!
      if (slot === 1 && this.is2P() && rivalVisible && !this.net?.isOnline()) {
        this._moveRosterGridSelection(true, dir, slot);
        return;
      }
      const sections = this._getAvailableFighterSections();
      if (!sections.includes(this._gpFighterSide)) this._gpFighterSide = sections[0];
      if (this._gpFighterSide === 0) {
        this._moveRosterGridSelection(false, dir, slot);
      } else if (this._gpFighterSide === 1 && rivalVisible) {
        this._moveRosterGridSelection(true, dir, slot);
      } else {
        this._moveOverlayFocus('fighter_select', dir, slot);
      }
      return;
    }

    this._moveOverlayFocus(overlay, dir, slot);
  }

  _triggerFocusedOrDefault(overlayId, slot = 0) {
    const targets = this._getOverlayNavTargets(overlayId);
    let el = this._gpFocusEl;
    if (!el || !targets.includes(el)) {
      el = this._getDefaultOverlayFocus(overlayId);
      if (el) this._setControllerFocus(el);
    }
    if (!el) return false;
    this.controller?.rumble(slot, 0.14, 0.22, 42);
    if (el.tagName === 'INPUT') {
      el.focus();
      el.select?.();
      this._showToast('⌨️ TYPE ROOM CODE ON KEYBOARD & PRESS ENTER');
    } else {
      el.click();
    }
    return true;
  }

  _handleControllerAction(slot, action) {
    this._gpActive = true;
    const overlay = this._getActiveMenuOverlay();

    // 1. Intro Screen — any face/start button starts voiceover or skips into Mode Select
    if (overlay === 'intro') {
      if (['dash', 'strike', 'grapple', 'mud', 'pause'].includes(action)) {
        if (this.introAudioBlocked && !this.introAudioStarted) {
          this._playIntroVoiceFromGesture();
        } else if (this.assetsReady) {
          this._dismissIntro();
        }
      }
      return;
    }

    // 2. "CHOOSE YER BITCH!" pop-up — any face/start button immediately fades into Fighter Select
    if (overlay === 'choose_splash') {
      if (['dash', 'strike', 'grapple', 'mud', 'pause'].includes(action)) {
        this.elChooseBitchSplash?.click();
      }
      return;
    }

    // 3. Controller Settings Modal
    if (overlay === 'controller') {
      if (action === 'dash') {
        this._triggerFocusedOrDefault('controller', slot);
      } else if (action === 'mud' || action === 'pause' || action === 'moves') {
        this._closeControllerModal();
      }
      return;
    }

    // 4. Move List Overlay
    if (overlay === 'moves') {
      if (['dash', 'mud', 'pause', 'moves'].includes(action)) {
        this._toggleMovesOverlay(false);
      }
      return;
    }

    // 5. Pause Menu Overlay
    if (overlay === 'pause') {
      if (action === 'dash') {
        this._triggerFocusedOrDefault('pause', slot);
      } else if (action === 'mud' || action === 'pause') {
        this._togglePauseMenu(false);
      } else if (action === 'moves') {
        this._openControllerModal();
      }
      return;
    }

    // 6. Victory / Defeat Result Screen
    if (overlay === 'result') {
      if (action === 'dash') {
        this._triggerFocusedOrDefault('result', slot);
      } else if (action === 'pause') {
        const nextBtn = document.getElementById('next-match-btn');
        const rematchBtn = document.getElementById('rematch-btn');
        const menuBtn = document.getElementById('menu-btn');
        if (this._isElementNavigable(nextBtn)) nextBtn.click();
        else if (this._isElementNavigable(rematchBtn)) rematchBtn.click();
        else menuBtn?.click();
      } else if (action === 'mud') {
        document.getElementById('menu-btn')?.click();
      }
      return;
    }

    // 7. Online Multiplayer Lobby
    if (overlay === 'online') {
      if (action === 'dash') {
        this._triggerFocusedOrDefault('online', slot);
      } else if (action === 'mud') {
        document.getElementById('online-back-btn')?.click();
      } else if (action === 'pause') {
        this._triggerFocusedOrDefault('online', slot);
      }
      return;
    }

    // 8. Trophy Room & Save Manager
    if (overlay === 'trophy') {
      if (action === 'dash') {
        this._triggerFocusedOrDefault('trophy', slot);
      } else if (action === 'mud' || action === 'pause') {
        document.getElementById('trophy-close-btn')?.click();
      }
      return;
    }

    // 9. Tournament Bracket Screen
    if (overlay === 'bracket') {
      if (action === 'dash') {
        this._triggerFocusedOrDefault('bracket', slot);
      } else if (action === 'pause') {
        this.elBracketFightBtn?.click();
      } else if (action === 'mud') {
        document.getElementById('bracket-menu-btn')?.click();
      }
      return;
    }

    // 10. VIP Gentleman Award Live Celebration Bar
    if (overlay === 'vip') {
      if (action === 'dash') {
        this._triggerFocusedOrDefault('vip', slot);
      } else if (action === 'pause') {
        document.getElementById('vip-bracket-btn')?.click();
      } else if (action === 'mud') {
        document.getElementById('vip-menu-btn')?.click();
      }
      return;
    }

    // 11. Game Mode Select Screen
    if (overlay === 'mode_select') {
      if (action === 'dash') {
        this._triggerFocusedOrDefault('mode_select', slot);
      } else if (action === 'pause') {
        document.getElementById('ps-continue-btn')?.click();
      } else if (action === 'grapple') {
        const nextBtn = this.twoPlayer ? document.getElementById('ps-pick-1p') : document.getElementById('ps-pick-2p');
        nextBtn?.click();
        this.controller?.rumble(slot, 0.1, 0.2, 40);
      } else if (action === 'moves') {
        this._openControllerModal();
      }
      return;
    }

    // 12. Fighter Select Screen ("CHOOSE YER BITCH")
    if (overlay === 'fighter_select') {
      const sections = this._getAvailableFighterSections();
      if (!sections.includes(this._gpFighterSide)) this._gpFighterSide = sections[0];

      if (action === 'spinkick' || action === 'rana') {
        const idx = sections.indexOf(this._gpFighterSide);
        const step = action === 'rana' ? 1 : -1;
        this._gpFighterSide = sections[(idx + step + sections.length) % sections.length];
        this._syncFighterGridHighlight();
        this.controller?.rumble(slot, 0.08, 0.16, 35);
        return;
      }
      if (action === 'grapple') {
        const playersBar = document.getElementById('players-bar');
        if (playersBar && !playersBar.classList.contains('hidden')) {
          const nextBtn = this.twoPlayer ? document.getElementById('players-1p-btn') : document.getElementById('players-2p-btn');
          nextBtn?.click();
          this.controller?.rumble(slot, 0.1, 0.2, 40);
        }
        return;
      }
      if (action === 'moves') {
        this._openControllerModal();
        return;
      }
      if (action === 'pause') {
        this.elStartBtn?.click();
        return;
      }
      if (action === 'mud') {
        if (this._gpFighterSide === 2) {
          this._gpFighterSide = sections[0];
          this._syncFighterGridHighlight();
        } else {
          document.getElementById('back-to-player-select-btn')?.click();
        }
        return;
      }
      if (action === 'dash') {
        if (this._gpFighterSide === 2) {
          this._triggerFocusedOrDefault('fighter_select', slot);
          return;
        }
        const rivalVisible = Boolean(this.elRivalSection && !this.elRivalSection.classList.contains('hidden'));
        const twoPadsLocal = this.is2P() && (this.controller?.connectedPads?.length || 0) >= 2;
        if (this._gpFighterSide === 0 && rivalVisible && !this.net?.isOnline() && !twoPadsLocal) {
          this._gpFighterSide = 1;
          this._syncFighterGridHighlight();
          const rivalActive = this.elRivalGrid?.querySelector('.fighter-pick.active');
          rivalActive?.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
          this.controller?.rumble(slot, 0.15, 0.25, 50);
        } else {
          this.elStartBtn?.click();
        }
      }
      return;
    }

    // 13. Active Combat Controls (Playing / Grapple / Pin / Finish Her / Fatality)
    if (action === 'pause') {
      this._togglePauseMenu();
      return;
    }
    if (action === 'moves') {
      if (this.mode !== 'pause') this._toggleMovesOverlay();
      return;
    }

    // Online Guest forwards controller actions straight to authoritative Host!
    if (this.net && this.net.isGuest()) {
      if (['playing', 'grapple', 'pin', 'finish_her'].includes(this.mode)) {
        this.net.send({ t: 'action', action });
      }
      return;
    }

    const isP2Slot = slot === 1 && this.is2P();
    const actor = isP2Slot ? this.rival : this.player;
    const target = isP2Slot ? this.player : this.rival;
    const keyTimes = isP2Slot ? this.lastKeyTimesP2 : this.lastKeyTimes;

    if (this.mode === 'grapple') {
      const delta = isP2Slot ? -9.5 : 10.0;
      if (action === 'grapple') {
        if (isP2Slot) this.grappleThrowChoiceP2 = 'slam';
        else this.grappleThrowChoice = 'slam';
        this.grappleMeter = THREE.MathUtils.clamp(this.grappleMeter + delta, 0, 100);
        sfx.playHit(false);
        this.effects.addShake(0.08, 0.08);
      } else if (action === 'strike') {
        if (isP2Slot) this.grappleThrowChoiceP2 = 'suplex';
        else this.grappleThrowChoice = 'suplex';
        this.grappleMeter = THREE.MathUtils.clamp(this.grappleMeter + delta, 0, 100);
        sfx.playHit(false);
        this.effects.addShake(0.08, 0.08);
      } else if (action === 'mud') {
        if (isP2Slot) this.grappleThrowChoiceP2 = 'dunk';
        else this.grappleThrowChoice = 'dunk';
        this.grappleMeter = THREE.MathUtils.clamp(this.grappleMeter + delta, 0, 100);
        sfx.playMudSplash(0.45);
        this.effects.addShake(0.08, 0.08);
      } else if (action === 'dash') {
        this.grappleMeter = THREE.MathUtils.clamp(this.grappleMeter + (isP2Slot ? -8.5 : 9.0), 0, 100);
        sfx.playHit(false);
      }
      return;
    }

    if (this.mode === 'pin' && this.pinState) {
      if (this.pinState.defender === actor && ['dash', 'strike', 'grapple'].includes(action)) {
        this.pinState.escapeMeter += 13;
        sfx.playMudSplash(0.4);
      }
      return;
    }

    if (this.mode === 'finish_her' && this.finishHerState) {
      if (this.finishHerState.winner === actor && ['pinfin', 'dash', 'strike', 'grapple'].includes(action)) {
        this._executeFatality(this.finishHerState.winner, this.finishHerState.loser);
      }
      return;
    }

    if (this.mode === 'playing') {
      this._handleFighterAction(actor, target, action, keyTimes);
    }
  }

  _startIntroSyncLoop() {
    if (this.introSyncRaf) cancelAnimationFrame(this.introSyncRaf);
    const tick = () => {
      if (this.introDismissed) {
        this.introSyncRaf = null;
        return;
      }
      if (!this.assetsReady && this.controller) {
        this.controller.poll();
      }
      this._applyIntroSync();
      this.introSyncRaf = requestAnimationFrame(tick);
    };
    this.introSyncRaf = requestAnimationFrame(tick);
  }

  _applyIntroSync() {
    if (!this.elIntroScreen || !this.introCueNodes.length) return;

    let t = 0.02;
    let active = false;

    if (this.introAudioStarted && this.introAudio) {
      // Locked directly to hardware audio playback position!
      t = this.introAudio.ended ? 11.2 : (this.introAudio.currentTime || 0);
      active = true;
    } else if (this.introAudioBlocked) {
      // Hold cleanly on the Two Brothers logo until user clicks to start voiceover
      t = 0.02;
      active = false;
    } else if (sfx.muted || this.introAudioFailed) {
      // Wall-clock fallback only when muted or audio failed
      t = Math.max(0, (performance.now() - this.introFallbackStart) / 1000);
      active = true;
    } else {
      // Still negotiating autoplay promise — keep logo ready without racing text ahead of audio!
      t = 0.02;
      active = false;
    }

    for (const c of this.introCueNodes) {
      const shown = c.id === 'intro-logo-wrap' ? true : (active && t >= c.start);
      const speaking = active && t >= c.start && t <= c.end;
      c.el.classList.toggle('shown', shown);
      c.el.classList.toggle('speaking', speaking);
    }

    // Screen-level lighting & shake beats locked to the inspiring announcer voice!
    this.elIntroScreen.classList.toggle('beat-death', active && t >= 4.62 && t < 6.82);
    this.elIntroScreen.classList.toggle('beat-party', active && t >= 6.82 && t < 9.03);
    this.elIntroScreen.classList.toggle('beat-enjoy', active && t >= 9.03);
  }

  _startIntroVoice() {
    if (this.introDismissed) return;
    if (sfx.muted) {
      this.introFallbackStart = performance.now();
      return;
    }
    try {
      const audio = new Audio('/audio/intro_voice.m4a');
      audio.volume = 0.98;
      audio.preload = 'auto';
      this.introAudio = audio;
      audio.addEventListener('ended', () => {
        this._applyIntroSync();
        if (!this.introDismissed && this.assetsReady) {
          this._scheduleIntroDismiss(650);
        }
      });
      audio.addEventListener('error', () => {
        this.introAudioFailed = true;
        this.introFallbackStart = performance.now();
      });
      const p = audio.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          this.introAudioStarted = true;
          this.introAudioBlocked = false;
          if (this.elIntroAudioHint) this.elIntroAudioHint.classList.add('hidden');
          this._applyIntroSync();
        }).catch(() => {
          this.introAudioBlocked = true;
          if (!this.introDismissed && this.elIntroAudioHint) {
            this.elIntroAudioHint.classList.remove('hidden');
          }
          if (this.elIntroSkip) {
            this.elIntroSkip.textContent = 'PRESS ESC OR CLICK HERE TO SKIP';
          }
        });
      } else {
        this.introAudioStarted = true;
      }
    } catch {
      this.introAudioFailed = true;
      this.introFallbackStart = performance.now();
    }
  }

  _playIntroVoiceFromGesture() {
    if (this.introDismissed) return;
    this.introAudioBlocked = false;
    if (this.elIntroAudioHint) this.elIntroAudioHint.classList.add('hidden');
    if (this.elIntroSkip) this.elIntroSkip.textContent = 'CLICK OR PRESS ANY KEY TO SKIP';
    if (!this.introAudio) {
      this._startIntroVoice();
      return;
    }
    try {
      this.introAudio.currentTime = 0;
      const p = this.introAudio.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          this.introAudioStarted = true;
          this._applyIntroSync();
          // Safety fallback in case ended event does not fire
          this._scheduleIntroDismiss(12400);
        }).catch(() => {
          this.introAudioFailed = true;
          this.introFallbackStart = performance.now();
          this._scheduleIntroDismiss(12000);
        });
      } else {
        this.introAudioStarted = true;
        this._scheduleIntroDismiss(12400);
      }
    } catch {
      this.introAudioFailed = true;
      this.introFallbackStart = performance.now();
      this._scheduleIntroDismiss(12000);
    }
  }

  _scheduleIntroDismiss(delayMs) {
    if (this.introDismissTimer) {
      clearTimeout(this.introDismissTimer);
      this.introDismissTimer = null;
    }
    this.introDismissTimer = setTimeout(() => this._dismissIntro(), Math.max(300, delayMs));
  }

  _dismissIntro() {
    if (this.introDismissed) return;
    this.introDismissed = true;
    if (this.introSyncRaf) {
      cancelAnimationFrame(this.introSyncRaf);
      this.introSyncRaf = null;
    }
    if (this.introDismissTimer) {
      clearTimeout(this.introDismissTimer);
      this.introDismissTimer = null;
    }
    if (this.introAudio) {
      try {
        this.introAudio.pause();
        this.introAudio.currentTime = 0;
      } catch {
        // ignore
      }
    }
    if (this.elIntroScreen) {
      this.elIntroScreen.classList.add('fade-out');
      setTimeout(() => {
        if (this.elIntroScreen) this.elIntroScreen.classList.add('hidden');
      }, 680);
    }
    if (this._pendingInviteRoom) {
      this._openOnlineLobby();
    } else {
      this._showPlayerSelectScreen();
    }
  }

  _bindInput() {
    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (!this.introDismissed) {
        if (code === 'Escape' && this.assetsReady) {
          this._dismissIntro();
          return;
        }
        if (this.introAudioBlocked && !this.introAudioStarted) {
          this._playIntroVoiceFromGesture();
          return;
        }
        if (this.assetsReady) {
          this._dismissIntro();
          return;
        }
      }
      if (this.elPlayerSelect && !this.elPlayerSelect.classList.contains('hidden')) {
        if (code === 'Enter' || code === 'NumpadEnter' || code === 'Space') {
          e.preventDefault();
          if (this._openFighterSelectScreen) this._openFighterSelectScreen();
          return;
        }
      }
      const inActiveMatch = ['playing', 'grapple', 'pin', 'finish_her'].includes(this.mode);
      if (
        ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(code) ||
        (inActiveMatch && this.is2P() && (code === 'Enter' || code === 'NumpadEnter'))
      ) {
        e.preventDefault();
      }
      if (!this.keys.has(code)) {
        this._onKeyPress(code);
      }
      this.keys.add(code);
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
  }

  _toggleMovesOverlay() {
    if (this.mode === 'moves_pause') {
      this.elMovesScreen.classList.add('hidden');
      this.mode = this.prePauseMode || 'playing';
      return;
    }
    if (['playing', 'grapple', 'pin'].includes(this.mode)) {
      this.prePauseMode = this.mode;
      this.mode = 'moves_pause';
      this.elMovesScreen.classList.remove('hidden');
    }
  }

  _togglePauseMenu() {
    if (this.mode === 'pause') {
      if (this.elPauseScreen) this.elPauseScreen.classList.add('hidden');
      this.mode = this.prePauseMode || 'playing';
      return;
    }
    if (['playing', 'grapple', 'pin', 'finish_her'].includes(this.mode)) {
      this.prePauseMode = this.mode;
      this.mode = 'pause';
      this.keys.clear();
      if (this.elPauseScreen) this.elPauseScreen.classList.remove('hidden');
    }
  }

  _quitToMenu() {
    commentary.stopSpeech();
    this.vipAward.hide();
    if (this.net.isActive()) this.net.disconnect(true);
    this._clearGuestProjectiles();
    this._clearArenaHazardsAndPickups();
    this.isTraining = false;
    this._introCountdown = 0;
    this.crowdHype = 0;
    this.crowdFrenzyTimer = 0;
    if (this.elDojoBar) this.elDojoBar.classList.add('hidden');
    this._slowMoTimer = 0;
    this._slowMoScale = 1;
    this._rageTimers = { p1: 0, p2: 0 };
    this.keys.clear();
    this.pinState = null;
    this.finishHerState = null;
    this.fatalityState = null;
    this.scene.background.setHex(0x090710);
    if (this.scene.fog) this.scene.fog.color.setHex(0x060410);

    if (this.elPauseScreen) this.elPauseScreen.classList.add('hidden');
    if (this.elControllerScreen) this.elControllerScreen.classList.add('hidden');
    if (this.elVirtualGamepad) this.elVirtualGamepad.classList.add('hidden');
    if (this.elMovesScreen) this.elMovesScreen.classList.add('hidden');
    if (this.elFatalityBanner) this.elFatalityBanner.classList.add('hidden');
    this.elMashPrompt.classList.add('hidden');
    this.elCatchAlert.classList.add('hidden');
    this.elComboBadge.classList.add('hidden');
    this.elResult.classList.add('hidden');
    this.elBracket.classList.add('hidden');
    this.elTrophyScreen.classList.add('hidden');
    this.elVipStageBar.classList.add('hidden');
    this.elHud.classList.add('hidden');
    this._showPlayerSelectScreen();

    if (this.player && this.rival) {
      this.player.reset(new THREE.Vector3(-1.4, RING_Y, 0.1), Math.PI / 2);
      this.rival.reset(new THREE.Vector3(1.4, RING_Y, -0.1), -Math.PI / 2);
      this._previewSelectedFighters();
    }
    this.mode = 'menu';
  }

  _registerPlayerCombo(moveName) {
    this.comboCount += 1;
    this.comboTimer = 2.6;
    this.lastMoveLabel = moveName;
    if (this.stats) {
      this.stats.maxCombo = Math.max(this.stats.maxCombo || 0, this.comboCount);
    }
    this._addCrowdHype(this.comboCount >= 3 ? 11 : 6);
    if (this.comboCount >= 2) {
      this.player.hype = Math.min(100, this.player.hype + 4);
      this.elComboCount.textContent = `${this.comboCount} HIT COMBO!`;
      this.elComboMove.textContent = moveName.toUpperCase();
      this.elComboBadge.classList.remove('hidden');
      // Retrigger pop animation
      this.elComboBadge.style.animation = 'none';
      void this.elComboBadge.offsetWidth;
      this.elComboBadge.style.animation = '';
    }
  }

  async _loadAssets() {
    const loader = new GLTFLoader();
    const totalAssets = 5;
    let loadedCount = 0;
    const setIntroProgress = (pct, status) => {
      if (this.elIntroProgress) this.elIntroProgress.style.width = `${Math.round(pct)}%`;
      if (this.elIntroStatus && status) this.elIntroStatus.textContent = status;
    };
    const load = (url, label) =>
      new Promise((resolve, reject) =>
        loader.load(
          url,
          (res) => {
            loadedCount += 1;
            setIntroProgress(12 + (loadedCount / totalAssets) * 82, `LOADED ${label}...`);
            resolve(res);
          },
          undefined,
          reject
        )
      );

    try {
      setIntroProgress(10, 'LOADING 3D ARENA & FIGHTERS...');
      const [arenaGltf, roxyGltf, vixenGltf, beltGltf, globGltf] = await Promise.all([
        load('/models/arena.glb', 'MUD ARENA'),
        load('/models/wrestler_roxy.glb', 'FIGHTER RIG A'),
        load('/models/wrestler_vixen.glb', 'FIGHTER RIG B'),
        load('/models/championship_belt.glb', 'CHAMPIONSHIP BELT'),
        load('/models/mud_glob.glb', 'MUD PHYSICS'),
      ]);

      const arena = arenaGltf.scene;
      const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      const floorPBR = createArenaFloorPBR(maxAniso);
      const matPBR = createRingsideMatPBR(maxAniso);
      const canvasPBR = createRingCanvasPBR(maxAniso);
      const ropeNormal = createRopeNormalMap(maxAniso);

      const floorMat = new THREE.MeshStandardMaterial({
        map: floorPBR.map,
        normalMap: floorPBR.normalMap,
        normalScale: new THREE.Vector2(0.7, 0.7),
        roughness: 0.72,
        metalness: 0.12,
        envMapIntensity: 0.65,
      });
      const ringsideMat = new THREE.MeshStandardMaterial({
        map: matPBR.map,
        normalMap: matPBR.normalMap,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughness: 0.76,
        metalness: 0.06,
        envMapIntensity: 0.55,
      });
      const ringRimMat = new THREE.MeshStandardMaterial({
        map: canvasPBR.map,
        normalMap: canvasPBR.normalMap,
        normalScale: new THREE.Vector2(0.95, 0.95),
        roughness: 0.82,
        metalness: 0.02,
        envMapIntensity: 0.5,
      });
      const pitLinerMat = new THREE.MeshPhysicalMaterial({
        color: 0x1a0c04,
        roughness: 0.22,
        metalness: 0.06,
        clearcoat: 0.85,
        clearcoatRoughness: 0.14,
        envMapIntensity: 0.9,
      });
      const bleacherMat = new THREE.MeshStandardMaterial({
        color: 0x0e111a,
        roughness: 0.88,
        metalness: 0.08,
        envMapIntensity: 0.35,
      });
      const postSteelMat = new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        roughness: 0.24,
        metalness: 0.9,
        envMapIntensity: 1.25,
      });
      const spotLensMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(0xfff1d0).multiplyScalar(1.55),
        toneMapped: false,
      });

      this.frontRopes = [];
      arena.traverse((obj) => {
        if (!obj.isMesh) return;
        const nm = obj.name || '';

        // Hide primitive pastel Lego crowd blocks, pebble mud mounds, old apron stripes & duplicate low-poly Titantron frame
        if (nm.startsWith('CrowdBodies') || nm.startsWith('CrowdHeads') || nm.startsWith('MudMound') || nm.startsWith('ApronStripe') || nm.startsWith('Titantron')) {
          obj.visible = false;
          return;
        }

        // Generate clean UVs for GLB meshes exported without TEXCOORD_0
        if (nm === 'ArenaFloor' || nm === 'RingsideMat' || nm.startsWith('RingRim')) {
          ensureGeometryUVs(obj.geometry, 'planarXZ', 1.0);
        } else if (nm.startsWith('Rope') || nm.startsWith('RingPost') || nm.startsWith('TBHook') || nm.startsWith('SpotCan')) {
          ensureGeometryUVs(obj.geometry, 'cylindricalAuto', 1.0);
        } else {
          ensureGeometryUVs(obj.geometry, 'box', 0.45);
        }

        obj.receiveShadow = true;
        if (!nm.startsWith('ArenaFloor') && !nm.startsWith('MudPit') && !nm.startsWith('Bleacher')) {
          obj.castShadow = true;
        }

        if (nm === 'ArenaFloor') {
          obj.material = floorMat;
        } else if (nm === 'RingsideMat') {
          obj.material = ringsideMat;
        } else if (nm.startsWith('RingRim')) {
          obj.material = ringRimMat;
        } else if (nm.startsWith('PitLiner')) {
          obj.material = pitLinerMat;
        } else if (nm.startsWith('Bleacher')) {
          obj.material = bleacherMat;
        } else if (nm.startsWith('RingPost') && !nm.startsWith('RingPostCap')) {
          obj.material = postSteelMat;
        } else if (nm.startsWith('SpotLens')) {
          obj.material = spotLensMat;
        } else if (nm.startsWith('Rope_')) {
          const isTop = nm.startsWith('Rope_2');
          const isMid = nm.startsWith('Rope_1');
          const isFront = nm.endsWith('_0');
          const ropeCol = isTop ? 0xb91c1c : isMid ? 0xb8bec8 : 0xca8a04;
          const rMat = new THREE.MeshStandardMaterial({
            color: ropeCol,
            normalMap: ropeNormal,
            normalScale: new THREE.Vector2(0.8, 0.8),
            roughness: 0.56,
            metalness: isTop || isMid ? 0.08 : 0.24,
            envMapIntensity: 0.7,
            transparent: isFront,
            opacity: isFront ? 0.34 : 1.0,
          });
          obj.material = rMat;
          if (isFront) {
            obj.castShadow = false;
            this.frontRopes.push(rMat);
          }
        } else if (nm.startsWith('TurnbucklePad')) {
          const srcCol = obj.material?.color ? obj.material.color.clone().multiplyScalar(0.85) : new THREE.Color(0x991b1b);
          obj.material = new THREE.MeshPhysicalMaterial({
            color: srcCol,
            roughness: 0.42,
            metalness: 0.06,
            clearcoat: 0.35,
            clearcoatRoughness: 0.3,
            envMapIntensity: 0.75,
          });
        } else if (nm === 'MudPitSurface') {
          // Upgrade MudPitSurface to a silky 72x72 tessellated high-res plane with clean planar UVs!
          const hiGeo = new THREE.PlaneGeometry(6.76, 6.76, 72, 72);
          hiGeo.rotateX(-Math.PI / 2);
          const posAttr = hiGeo.attributes.position;
          this.mudBaseY = new Float32Array(posAttr.count);
          for (let i = 0; i < posAttr.count; i++) {
            const vx = posAttr.getX(i);
            const vz = posAttr.getZ(i);
            // Subtle natural bowl mounding near edges + gentle organic undulation
            const edgeDist = Math.max(Math.abs(vx), Math.abs(vz)) / 3.38;
            const bankLift = Math.pow(Math.max(0, edgeDist - 0.72) / 0.28, 2) * 0.095;
            const baseY = 1.035 + bankLift + Math.sin(vx * 1.4) * Math.cos(vz * 1.5) * 0.015;
            posAttr.setY(i, baseY);
            this.mudBaseY[i] = baseY;
          }
          hiGeo.computeVertexNormals();
          obj.geometry.dispose();
          obj.geometry = hiGeo;
          this.mudSurface = obj;
        } else if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (m.map) m.map.anisotropy = maxAniso;
            if ('envMapIntensity' in m) {
              m.envMapIntensity = nm.toLowerCase().includes('truss') ? 1.1 : 0.75;
            }
          }
        }
      });
      this.scene.add(arena);

      this.beltObj = beltGltf.scene;
      this.beltObj.scale.setScalar(2.4);
      this.beltObj.position.set(0, 4.4, -7.8);
      this.scene.add(this.beltObj);

      this.mudGlobTemplate = globGltf.scene;

      const pFighter = ROSTER[this.selectedPlayerIdx];
      const rFighter = ROSTER[this.selectedRivalIdx];

      this.player = new Wrestler(roxyGltf.scene, {
        id: 'p1',
        name: pFighter.name,
        isPlayer: true,
        ringY: RING_Y,
        startPos: new THREE.Vector3(-1.4, RING_Y, 0.1),
        startFacing: Math.PI / 2,
        palette: pFighter.palette,
        detailStyle: pFighter.detailStyle,
      });
      this.scene.add(this.player.group);

      this.rival = new Wrestler(vixenGltf.scene, {
        id: 'p2',
        name: rFighter.name,
        isPlayer: false,
        ringY: RING_Y,
        startPos: new THREE.Vector3(1.4, RING_Y, -0.1),
        startFacing: -Math.PI / 2,
        palette: rFighter.palette,
        detailStyle: rFighter.detailStyle,
      });
      this.scene.add(this.rival.group);

      this._upgradeArenaGraphics();
      this._updateTitantron(pFighter, rFighter, 'MUD-CATCHING CHAMPIONSHIP');

      this.assetsReady = true;
      setIntroProgress(100, 'READY — WELCOME TO THE MUD PIT!');
      if (this.elIntroSkip) this.elIntroSkip.classList.remove('hidden');

      this.mode = 'menu';
      this.animate();

      // Sync intro dismiss with the actual voiceover playback so text & audio finish together cleanly
      if (this.introAudioStarted && this.introAudio) {
        if (this.introAudio.ended) {
          this._scheduleIntroDismiss(650);
        } else {
          const remainingMs = Math.max(800, (11.9 - (this.introAudio.currentTime || 0)) * 1000);
          this._scheduleIntroDismiss(remainingMs);
        }
      } else if (sfx.muted || this.introAudioFailed) {
        const elapsedIntro = performance.now() - this.introFallbackStart;
        const remaining = Math.max(800, 11800 - elapsedIntro);
        this._scheduleIntroDismiss(remaining);
      }
      // If autoplay was blocked, stay cleanly on the Two Brothers logo until the player clicks to play the synced intro or skips!
    } catch (err) {
      console.error('Failed to load Blender GLB models:', err);
      this.setCommentary('ERROR LOADING 3D MODELS — CHECK CONSOLE');
    }
  }

  startMatch(playerFighter, oppFighter, roundLabel = 'MUD-CATCH BOUT', fromOnlineGuest = false) {
    if (this._clearChooseBitchSplash) this._clearChooseBitchSplash();
    this.vipAward.hide();
    this.elVipStageBar.classList.add('hidden');
    if (this.elOnlineLobby) this.elOnlineLobby.classList.add('hidden');
    this.currentOpponent = oppFighter;
    this.isTraining = roundLabel === '🥋 PRACTICE DOJO';
    this.toTheDeath = this.gameMode === 'vs_death' && !this.isTraining;
    this.crowdHype = 0;
    this.crowdFrenzyTimer = 0;
    this._introCountdown = !fromOnlineGuest && !this.isTraining ? 1.85 : 0;
    this._introLastNum = 4;
    if (this.elDojoBar) {
      this.elDojoBar.classList.toggle('hidden', !this.isTraining);
      if (this.isTraining && this.elDojoDummyBtn) {
        const dm = DOJO_MODES.find((m) => m.id === this.dojoDummyMode) || DOJO_MODES[0];
        this.elDojoDummyBtn.textContent = dm.label;
      }
    }
    this.remoteInput = { ix: 0, iz: 0, block: false };
    this._guestTargetP1 = null;
    this._guestTargetP2 = null;
    this._clearGuestProjectiles();

    if (this.net.isHost() && !fromOnlineGuest) {
      this.net.send({
        t: 'start',
        gameMode: this.gameMode,
        toTheDeath: this.toTheDeath,
        p1Idx: this.selectedPlayerIdx,
        p2Idx: this.selectedRivalIdx,
        roundLabel,
      });
    }

    for (const p of this.projectiles) this.scene.remove(p.mesh);
    this.projectiles = [];

    this.player.name = playerFighter.name;
    this.player.applyPalette(playerFighter.palette, playerFighter.detailStyle);
    this.player.reset(new THREE.Vector3(-1.5, RING_Y, 0.2), Math.PI / 2);
    this.player.maxHp = playerFighter.maxHp;
    this.player.hp = playerFighter.maxHp;

    this.rival.name = oppFighter.name;
    this.rival.applyPalette(oppFighter.palette, oppFighter.detailStyle);
    this.rival.reset(new THREE.Vector3(1.5, RING_Y, -0.2), -Math.PI / 2);
    this.rival.maxHp = oppFighter.maxHp;
    this.rival.hp = oppFighter.maxHp;

    this.matchTimer = this.ROUND_DURATION;
    this.boutRound = 1;
    this.roundWins = { p1: 0, p2: 0 };
    this.roundScore = { p1: 0, p2: 0 };
    this.totalScore = { p1: 0, p2: 0 };
    this.roundOverTimer = 0;
    this._baseRoundLabel = roundLabel || 'MUDSLAM 3';
    this._introCountdown = 0; // Instant Round 1 BOING gong start!
    if (this.elRoundIntermission) this.elRoundIntermission.classList.add('hidden');
    this.pinState = null;
    this.finishHerState = null;
    this.fatalityState = null;
    this._p1HpTrail = 100;
    this._p2HpTrail = 100;
    this._slowMoTimer = 0;
    this._slowMoScale = 1;
    this._rageTimers = { p1: 0, p2: 0 };
    this._clearArenaHazardsAndPickups();
    this._hazardCooldown = 10 + Math.random() * 4;
    this._pickupCooldown = 13 + Math.random() * 5;
    this._clearDamagePopups();
    this._applyArenaTheme(this.arenaTheme, false);
    if (this.elFatalityBanner) {
      this.elFatalityBanner.classList.add('hidden');
      this.elFatalityBanner.classList.remove('is-executed');
    }
    this.grappleMeter = 50;
    this.grappleThrowChoice = 'slam';
    this.comboCount = 0;
    this.comboTimer = 0;
    this.stats = {
      slams: 0,
      mudCatches: 0,
      ropeHits: 0,
      parries: 0,
      bungholes: 0,
      damageDealt: 0,
      maxCombo: 0,
      hazardsTriggered: 0,
      pickupsCollected: 0,
    };

    if (this.beltObj) {
      this.beltObj.position.set(0, 4.4, -7.8);
      this.beltObj.scale.setScalar(2.4);
    }

    if (this.elPlayerSelect) this.elPlayerSelect.classList.add('hidden');
    this.elTitle.classList.add('hidden');
    this.elBracket.classList.add('hidden');
    this.elTrophyScreen.classList.add('hidden');
    this.elMovesScreen.classList.add('hidden');
    if (this.elPauseScreen) this.elPauseScreen.classList.add('hidden');
    this.elResult.classList.add('hidden');
    this.elMashPrompt.classList.add('hidden');
    this.elCatchAlert.classList.add('hidden');
    this.elComboBadge.classList.add('hidden');
    this.elHud.classList.remove('hidden');

    if (this.elP1Portrait) this.elP1Portrait.src = playerFighter.portrait;
    if (this.elP2Portrait) this.elP2Portrait.src = oppFighter.portrait;
    this.elP1Name.textContent = playerFighter.name;
    this.elP2Name.textContent = oppFighter.name;
    if (this.elP2Tag) {
      if (this.net.isActive()) {
        this.elP2Tag.textContent = this.net.isGuest() ? 'P2 YOU' : 'ONLINE';
        this.elP2Tag.classList.add('is-p2');
      } else {
        this.elP2Tag.textContent = this.is2P() ? 'P2' : 'CPU';
        this.elP2Tag.classList.toggle('is-p2', this.is2P());
      }
    }
    if (this.elOnlineHudBadge) {
      const online = this.net.isActive();
      this.elOnlineHudBadge.classList.toggle('hidden', !online);
      if (online) {
        this.elOnlineHudBadge.textContent = `🌐 ONLINE · ${this.net.pingMs || '--'}ms`;
      }
    }
    if (this.elControls1P) this.elControls1P.classList.toggle('hidden', this.is2P());
    if (this.elControls2P) this.elControls2P.classList.toggle('hidden', !this.is2P());

    this.elRound.textContent = this.toTheDeath && !roundLabel.includes('DEATH')
      ? `☠️ ${roundLabel} · DEATH`
      : this.isTraining
        ? roundLabel
        : `ROUND ${this.boutRound} / 3 · ${this._baseRoundLabel}`;
    this.elRound.classList.toggle('death-mode', this.toTheDeath);
    this.elSubtitle.textContent = this.toTheDeath
      ? '☠️ NO TIMER · NO PINS · FIGHT TO THE DEATH!'
      : this.is2P()
        ? '🎮 2P VERSUS · BEST OF 3 (SCORE OR K.O.) · LEGO'
        : '🧱 BEST OF 3 · WIN BY SCORING OR BRICK K.O.';
    this._updateTitantron(playerFighter, oppFighter, this.elRound.textContent);

    this.mode = 'playing';
    sfx.startMusic();
    sfx.playCrowdRoar(1.4);
    this._triggerBoingGong(
      this.toTheDeath ? '☠️ BOING!! FIGHT TO THE DEATH!! ☠️' : `🔔 BOING!! ROUND ${this.boutRound} 🔔`,
      false
    );
    this._updateHud();
  }

  // ===== MudSlam 3: The BOING — Scoring, BOING Gong + Beavis VO, & Best-of-3 Rounds =====
  _addRoundScore(actor, pts, spawnStuds = true) {
    if (!actor || !pts) return;
    if (actor.isPlayer) {
      this.roundScore.p1 += pts;
      this.totalScore.p1 += pts;
    } else {
      this.roundScore.p2 += pts;
      this.totalScore.p2 += pts;
    }
    if (spawnStuds && this.effects) {
      this.effects.spawnLegoStuds(
        actor.pos.clone().add(new THREE.Vector3(0, 1.35, 0)),
        pts >= 250 ? 10 : pts >= 120 ? 6 : 3
      );
      if (pts >= 120) sfx.playLegoStud(Math.min(6, Math.floor(pts / 80)));
    }
  }

  _triggerBoingGong(bannerWord = '🔔 BOING!! 🔔', isEnd = false, fromNet = false) {
    // Online: the Host is authoritative for BOING gongs; the Guest only plays the ones the Host sends.
    if (this.net?.isGuest() && !fromNet) return;
    if (this.net?.isHost()) {
      this.net.send({ t: 'boing', word: bannerWord, isEnd, br: this.boutRound });
    }
    sfx.playBoingGong();
    commentary.say(
      isEnd ? 'round_boing_end' : 'round_boing_start',
      { round: this.boutRound, p1: this.player?.name, p2: this.rival?.name },
      true
    );
    if (this.effects) {
      this.effects.spawnLegoStuds(new THREE.Vector3(0, RING_Y + 1.6, 0), 14);
      this.effects.addShake(0.22, 0.24);
    }
    if (this.elBoingFlash && this.elBoingFlashWord && this.elBoingFlashSub) {
      this.elBoingFlashWord.textContent = bannerWord;
      this.elBoingFlashSub.textContent = isEnd
        ? `BEAVIS: "HEH HEH! BOIOIOING!! ROUND ${this.boutRound} OVER!"`
        : `BEAVIS: "HEH HEH! BOING!! ROUND ${this.boutRound} FIGHT!"`;
      this.elBoingFlash.classList.remove('hidden', 'show');
      void this.elBoingFlash.offsetWidth;
      this.elBoingFlash.classList.add('show');
      this._boingFlashTimer = 1.75;
    }
    this.showCallout(bannerWord, 1.35);
  }

  _startBoutRound() {
    for (const p of this.projectiles) this.scene.remove(p.mesh);
    this.projectiles = [];
    this.pinState = null;
    this.finishHerState = null;
    this.fatalityState = null;
    this._clearArenaHazardsAndPickups();
    if (this.elRoundIntermission) this.elRoundIntermission.classList.add('hidden');
    if (this.elFatalityBanner) this.elFatalityBanner.classList.add('hidden');
    this.elMashPrompt.classList.add('hidden');
    this.elCatchAlert.classList.add('hidden');

    const p1Max = this.player.maxHp;
    const p2Max = this.rival.maxHp;
    this.player.reset(new THREE.Vector3(-1.5, RING_Y, 0.2), Math.PI / 2);
    this.player.maxHp = p1Max;
    this.player.hp = p1Max;
    this.rival.reset(new THREE.Vector3(1.5, RING_Y, -0.2), -Math.PI / 2);
    this.rival.maxHp = p2Max;
    this.rival.hp = p2Max;

    this._p1HpTrail = 100;
    this._p2HpTrail = 100;
    this.matchTimer = this.ROUND_DURATION;
    this.roundScore = { p1: 0, p2: 0 };
    this._introCountdown = 0;
    this._applyArenaTheme(this.arenaTheme, false);

    this.elRound.textContent = `ROUND ${this.boutRound} / 3 · ${this._baseRoundLabel}`;
    this._updateTitantron(
      ROSTER[this.selectedPlayerIdx],
      this.currentOpponent || ROSTER[this.selectedRivalIdx],
      this.elRound.textContent
    );

    this.mode = 'playing';
    this._guestTargetP1 = null;
    this._guestTargetP2 = null;
    if (this.net?.isHost()) this.net.send({ t: 'round_start', br: this.boutRound });
    this._triggerBoingGong(`🔔 BOING!! ROUND ${this.boutRound} 🔔`, false);
    this._updateHud();
  }

  _endBoutRound(winner, loser, reason, wasKO = false) {
    if (this.mode === 'round_over' || this.mode === 'finished') return;
    this.pinState = null;
    this.finishHerState = null;
    this.elMashPrompt.classList.add('hidden');
    this.elCatchAlert.classList.add('hidden');

    if (wasKO) {
      this._addRoundScore(winner, 500, false);
      loser.setLegoScattered(true);
      sfx.playBrickBurst();
      this.effects.spawnLegoBrickBurst(loser.pos, loser.currentPalette);
      this.effects.spawnMudSplash(loser.pos, 32, 1.5);
      this.effects.addShake(0.48, 0.42);
    }

    if (winner.isPlayer) this.roundWins.p1 += 1;
    else this.roundWins.p2 += 1;

    this._triggerBoingGong(`🔔 BOING!! ROUND ${this.boutRound} OVER 🔔`, true);

    const matchDecided =
      this.toTheDeath ||
      this.isTraining ||
      this.roundWins.p1 >= 2 ||
      this.roundWins.p2 >= 2 ||
      this.boutRound >= 3;

    if (matchDecided) {
      const p1WinsMatch =
        this.roundWins.p1 !== this.roundWins.p2
          ? this.roundWins.p1 > this.roundWins.p2
          : this.totalScore.p1 >= this.totalScore.p2;
      const matchWinner = p1WinsMatch ? this.player : this.rival;
      const matchLoser = p1WinsMatch ? this.rival : this.player;
      const finalReason = `${matchWinner.name} wins ${this.roundWins.p1}-${this.roundWins.p2} (${reason} · Total Score ${this.totalScore.p1} vs ${this.totalScore.p2} PTS)!`;
      this._finishMatch(matchWinner, matchLoser, finalReason, false);
      return;
    }

    // Show Round Intermission Scoreboard before advancing to next round!
    this.mode = 'round_over';
    this.roundOverTimer = 3.0;
    winner.vel.set(0, 0, 0);
    loser.vel.set(0, 0, 0);
    winner.setState('victory', 3.2);
    if (!wasKO) loser.setState('knockdown', 3.2);

    if (this.net?.isHost()) {
      this.net.send({
        t: 'round_over',
        br: this.boutRound,
        winnerIsP1: winner === this.player,
        reason,
        wasKO,
        rw: [this.roundWins.p1, this.roundWins.p2],
        rs: [this.roundScore.p1, this.roundScore.p2],
        tsc: [this.totalScore.p1, this.totalScore.p2],
      });
    }
    this._showRoundIntermission(winner, reason, wasKO);
    this._updateHud();
  }

  _showRoundIntermission(winner, reason, wasKO) {
    if (this.elRoundIntermission) {
      this.elRoundIntermission.classList.remove('hidden');
      if (this.elRiKicker) this.elRiKicker.textContent = `ROUND ${this.boutRound} OF 3 COMPLETE`;
      if (this.elRiWinner) this.elRiWinner.textContent = `${winner.name} TAKES ROUND ${this.boutRound}!`;
      if (this.elRiReason) this.elRiReason.textContent = wasKO ? `🧱 ${reason}` : `🏆 ${reason}`;
      if (this.elRiP1Name) this.elRiP1Name.textContent = this.player.name;
      if (this.elRiP1Pts) this.elRiP1Pts.textContent = `${this.roundScore.p1} PTS`;
      if (this.elRiP1Wins) this.elRiP1Wins.textContent = `ROUNDS WON: ${this.roundWins.p1} / 2`;
      if (this.elRiP2Name) this.elRiP2Name.textContent = this.rival.name;
      if (this.elRiP2Pts) this.elRiP2Pts.textContent = `${this.roundScore.p2} PTS`;
      if (this.elRiP2Wins) this.elRiP2Wins.textContent = `ROUNDS WON: ${this.roundWins.p2} / 2`;
      if (this.elRiNext) this.elRiNext.textContent = `GET READY FOR ROUND ${this.boutRound + 1} / 3...`;
    }
  }

  // Guest mirror of the Host's _endBoutRound (visuals + intermission only; Host stays authoritative).
  _applyGuestRoundOver(msg) {
    if (!this.player || !this.rival) return;
    const winner = msg.winnerIsP1 ? this.player : this.rival;
    const loser = msg.winnerIsP1 ? this.rival : this.player;
    this.boutRound = msg.br || this.boutRound;
    if (Array.isArray(msg.rw)) this.roundWins = { p1: msg.rw[0] || 0, p2: msg.rw[1] || 0 };
    if (Array.isArray(msg.rs)) this.roundScore = { p1: msg.rs[0] || 0, p2: msg.rs[1] || 0 };
    if (Array.isArray(msg.tsc)) this.totalScore = { p1: msg.tsc[0] || 0, p2: msg.tsc[1] || 0 };
    this.pinState = null;
    this.finishHerState = null;
    this.elMashPrompt.classList.add('hidden');
    this.elCatchAlert.classList.add('hidden');
    if (msg.wasKO) {
      loser.setLegoScattered(true);
      sfx.playBrickBurst();
      this.effects.spawnLegoBrickBurst(loser.pos, loser.currentPalette);
      this.effects.spawnMudSplash(loser.pos, 32, 1.5);
      this.effects.addShake(0.48, 0.42);
    }
    this.mode = 'round_over';
    this.roundOverTimer = 3.0;
    winner.vel.set(0, 0, 0);
    loser.vel.set(0, 0, 0);
    winner.setState('victory', 3.2);
    if (!msg.wasKO) loser.setState('knockdown', 3.2);
    this._showRoundIntermission(winner, msg.reason || '', Boolean(msg.wasKO));
    this._updateHud();
  }

  showCallout(text, duration = 1.25) {
    this.elCallout.textContent = text;
    this.elCallout.classList.add('show');
    this.calloutTimer = duration;
    if (this.net && this.net.isHost() && ['playing', 'grapple', 'pin', 'finish_her', 'fatality'].includes(this.mode)) {
      this.net.send({ t: 'callout', text, dur: duration });
    }
  }

  setCommentary(text) {
    this.elCommentary.textContent = text;
  }

  _onKeyPress(code) {
    if (code === 'F2') {
      if (['playing', 'grapple', 'pin', 'finish_her', 'fatality'].includes(this.mode)) {
        this._cycleCameraMode();
      }
      return;
    }
    if (this._introCountdown > 0 && ['Space', 'Enter', 'KeyJ'].includes(code)) {
      this._introCountdown = 0;
      this.showCallout('🔔 MUD-SLAM!!', 0.9);
      sfx.playBell(1);
      return;
    }
    if (code === 'Tab') {
      if (this.mode === 'pause') return;
      this._toggleMovesOverlay();
      return;
    }
    if (code === 'Escape') {
      if (this.controller?.isCapturing()) {
        this.controller.cancelCapture();
        if (this.elCtrlRemapBanner) this.elCtrlRemapBanner.classList.add('hidden');
        this._renderControllerMapGrid();
        return;
      }
      if (this.elControllerScreen && !this.elControllerScreen.classList.contains('hidden')) {
        this._closeControllerModal();
      } else if (this.mode === 'moves_pause') {
        this._toggleMovesOverlay();
      } else if (this.mode === 'pause' || ['playing', 'grapple', 'pin', 'finish_her'].includes(this.mode)) {
        this._togglePauseMenu();
      } else if (this.mode === 'trophy' || this.mode === 'bracket') {
        this._quitToMenu();
      }
      return;
    }

    // Online Guest sends discrete solo action keys directly to the authoritative Host!
    if (this.net && this.net.isGuest()) {
      if (['playing', 'grapple', 'pin', 'finish_her'].includes(this.mode)) {
        const guestMap = {
          KeyJ: 'strike', KeyZ: 'strike',
          KeyK: 'grapple', KeyX: 'grapple',
          KeyL: 'mud', KeyC: 'mud',
          Space: 'dash',
          KeyU: 'spinkick',
          KeyI: 'rana',
          KeyQ: 'block', ShiftLeft: 'block', ShiftRight: 'block',
          KeyT: 'taunt', KeyF: 'taunt',
          KeyB: 'bunghole', KeyY: 'bunghole',
          KeyE: 'pinfin', KeyP: 'pinfin',
        };
        if (guestMap[code]) {
          this.net.send({ t: 'action', action: guestMap[code] });
        }
      }
      return;
    }

    const twoPlayer = this.is2P();

    if (this.mode === 'grapple') {
      if (twoPlayer) {
        // P1 pushes bar UP toward 100% (F/G/H/Space), P2 pushes bar DOWN toward 0% (J/K/L/Enter)
        if (code === 'KeyG' || code === 'KeyX') {
          this.grappleThrowChoice = 'slam';
          this.grappleMeter = Math.min(100, this.grappleMeter + 9.5);
          sfx.playHit(false);
          this.effects.addShake(0.07, 0.07);
        } else if (code === 'KeyF' || code === 'KeyZ') {
          this.grappleThrowChoice = 'suplex';
          this.grappleMeter = Math.min(100, this.grappleMeter + 9.5);
          sfx.playHit(false);
          this.effects.addShake(0.07, 0.07);
        } else if (code === 'KeyH' || code === 'KeyC') {
          this.grappleThrowChoice = 'dunk';
          this.grappleMeter = Math.min(100, this.grappleMeter + 9.5);
          sfx.playMudSplash(0.45);
          this.effects.addShake(0.07, 0.07);
        } else if (code === 'Space') {
          this.grappleMeter = Math.min(100, this.grappleMeter + 8.5);
          sfx.playHit(false);
        } else if (code === 'KeyK' || code === 'Numpad2') {
          this.grappleThrowChoiceP2 = 'slam';
          this.grappleMeter = Math.max(0, this.grappleMeter - 9.5);
          sfx.playHit(false);
          this.effects.addShake(0.07, 0.07);
        } else if (code === 'KeyJ' || code === 'Numpad1') {
          this.grappleThrowChoiceP2 = 'suplex';
          this.grappleMeter = Math.max(0, this.grappleMeter - 9.5);
          sfx.playHit(false);
          this.effects.addShake(0.07, 0.07);
        } else if (code === 'KeyL' || code === 'Numpad3') {
          this.grappleThrowChoiceP2 = 'dunk';
          this.grappleMeter = Math.max(0, this.grappleMeter - 9.5);
          sfx.playMudSplash(0.45);
          this.effects.addShake(0.07, 0.07);
        } else if (code === 'Enter' || code === 'NumpadEnter' || code === 'Numpad0') {
          this.grappleMeter = Math.max(0, this.grappleMeter - 8.5);
          sfx.playHit(false);
        }
        return;
      }

      if (code === 'KeyK' || code === 'KeyX') {
        this.grappleThrowChoice = 'slam';
        this.grappleMeter = Math.min(100, this.grappleMeter + 10.5);
        this.elMashHint.textContent = 'LOCKED: [K] MUD BODY SLAM!  ([J] Suplex · [L] Mud Dunk)';
        sfx.playHit(false);
        this.effects.addShake(0.08, 0.08);
      } else if (code === 'KeyJ' || code === 'KeyZ') {
        this.grappleThrowChoice = 'suplex';
        this.grappleMeter = Math.min(100, this.grappleMeter + 10.5);
        this.elMashHint.textContent = 'LOCKED: [J] GERMAN SUPLEX!  ([K] Slam · [L] Mud Dunk)';
        sfx.playHit(false);
        this.effects.addShake(0.08, 0.08);
      } else if (code === 'KeyL' || code === 'KeyC') {
        this.grappleThrowChoice = 'dunk';
        this.grappleMeter = Math.min(100, this.grappleMeter + 10.5);
        this.elMashHint.textContent = 'LOCKED: [L] FACE-FIRST MUD DUNK!  ([K] Slam · [J] Suplex)';
        sfx.playMudSplash(0.45);
        this.effects.addShake(0.08, 0.08);
      } else if (code === 'Space') {
        this.grappleMeter = Math.min(100, this.grappleMeter + 9);
        sfx.playHit(false);
      }
      return;
    }

    if (this.mode === 'pin' && this.pinState) {
      if (this.pinState.defender === this.player) {
        const p1Kick = twoPlayer
          ? ['Space', 'KeyF', 'KeyG', 'KeyZ', 'KeyX'].includes(code)
          : ['Space', 'KeyK', 'KeyJ'].includes(code);
        if (p1Kick) {
          this.pinState.escapeMeter += 13;
          sfx.playMudSplash(0.4);
        }
      } else if (twoPlayer && this.pinState.defender === this.rival) {
        if (['Enter', 'NumpadEnter', 'Numpad0', 'KeyJ', 'KeyK', 'Numpad1', 'Numpad2'].includes(code)) {
          this.pinState.escapeMeter += 13;
          sfx.playMudSplash(0.4);
        }
      }
      return;
    }

    if (this.mode === 'finish_her' && this.finishHerState) {
      const { winner } = this.finishHerState;
      const p1Trigger = twoPlayer
        ? ['KeyE', 'KeyF', 'KeyG', 'KeyR', 'Space'].includes(code)
        : ['KeyE', 'KeyP', 'KeyJ', 'KeyK', 'Space'].includes(code);
      const p2Trigger = ['KeyP', 'Quote', 'KeyJ', 'KeyK', 'KeyU', 'Enter', 'NumpadEnter'].includes(code);
      if ((winner === this.player && p1Trigger) || (twoPlayer && winner === this.rival && p2Trigger)) {
        this._executeFatality(this.finishHerState.winner, this.finishHerState.loser);
      }
      return;
    }

    if (this.mode === 'fatality') return;

    if (this.mode !== 'playing') return;

    if (twoPlayer) {
      const p1Map = {
        KeyF: 'strike', KeyZ: 'strike',
        KeyG: 'grapple', KeyX: 'grapple',
        KeyH: 'mud', KeyC: 'mud',
        Space: 'dash',
        KeyR: 'spinkick',
        KeyV: 'rana',
        KeyQ: 'block', ShiftLeft: 'block',
        KeyT: 'taunt',
        KeyB: 'bunghole',
        KeyE: 'pinfin',
      };
      const p2Map = {
        KeyJ: 'strike', Numpad1: 'strike',
        KeyK: 'grapple', Numpad2: 'grapple',
        KeyL: 'mud', Numpad3: 'mud',
        Enter: 'dash', NumpadEnter: 'dash', Numpad0: 'dash',
        KeyU: 'spinkick', Numpad4: 'spinkick',
        KeyI: 'rana', Numpad5: 'rana',
        ShiftRight: 'block', Semicolon: 'block',
        KeyO: 'taunt', Numpad6: 'taunt',
        KeyM: 'bunghole', Numpad7: 'bunghole',
        KeyP: 'pinfin', Quote: 'pinfin',
      };
      if (p1Map[code]) {
        this._handleFighterAction(this.player, this.rival, p1Map[code], this.lastKeyTimes);
      } else if (p2Map[code]) {
        this._handleFighterAction(this.rival, this.player, p2Map[code], this.lastKeyTimesP2);
      }
      return;
    }

    const soloMap = {
      KeyJ: 'strike', KeyZ: 'strike',
      KeyK: 'grapple', KeyX: 'grapple',
      KeyL: 'mud', KeyC: 'mud',
      Space: 'dash',
      KeyU: 'spinkick',
      KeyI: 'rana',
      KeyQ: 'block', ShiftLeft: 'block', ShiftRight: 'block',
      KeyT: 'taunt', KeyF: 'taunt',
      KeyB: 'bunghole', KeyY: 'bunghole',
      KeyE: 'pinfin', KeyP: 'pinfin',
    };
    if (soloMap[code]) {
      this._handleFighterAction(this.player, this.rival, soloMap[code], this.lastKeyTimes);
    }
  }

  _handleFighterAction(actor, target, action, keyTimes) {
    const now = performance.now();
    keyTimes[action] = now;

    if (actor.state === 'knockdown') {
      if (action === 'dash') {
        actor.stateTime += 0.35;
      }
      return;
    }

    // DASH FOLLOW-UP TRICKS (cancel straight out of a dash!)
    if (actor.state === 'dash') {
      if (action === 'strike') {
        this._doDropkick(actor, target);
        return;
      }
      if (action === 'grapple') {
        this._doMudSweep(actor, target);
        return;
      }
      if (action === 'mud') {
        this._doHurricanrana(actor, target);
        return;
      }
    }

    // STRIKE -> MUD CANCEL COMBO = TRIPLE MUD VOLLEY!
    if (actor.state === 'strike' && actor.stateTime > 0.14 && action === 'mud') {
      this._doTripleMudVolley(actor, target);
      return;
    }

    // Chain next strike smoothly
    if (actor.state === 'strike' && actor.stateTime > 0.20 && action === 'strike') {
      this._doStrike(actor, target);
      return;
    }

    if (!actor.canAct()) return;

    // Simultaneous Strike + Grapple -> 360° TORNADO SPIN KICK!
    const strikeRecent = now - (keyTimes.strike || 0) < 110;
    const grappleRecent = now - (keyTimes.grapple || 0) < 110;
    if ((action === 'strike' && grappleRecent) || (action === 'grapple' && strikeRecent) || action === 'spinkick') {
      this._doSpinKick(actor, target);
      return;
    }

    if (action === 'rana') {
      this._doHurricanrana(actor, target);
    } else if (action === 'block') {
      actor.parryWindow = 0.26;
      actor.setState('block', 0);
    } else if (action === 'taunt') {
      this._doTaunt(actor);
    } else if (action === 'strike') {
      this._doStrike(actor, target);
    } else if (action === 'grapple') {
      this._tryGrapple(actor, target);
    } else if (action === 'mud') {
      this._doMudAction(actor, target);
    } else if (action === 'dash') {
      this._doDash(actor);
    } else if (action === 'bunghole') {
      this._doBunghole(actor, target);
    } else if (action === 'pinfin') {
      this._doPinOrFinisher(actor, target);
    }
  }

  _faceTarget(actor, target) {
    const dx = target.pos.x - actor.pos.x;
    const dz = target.pos.z - actor.pos.z;
    if (dx * dx + dz * dz > 0.001) {
      actor.facing = Math.atan2(dx, dz);
    }
  }

  _doBunghole(actor, target) {
    if (actor.hype < 30) {
      if (actor.isPlayer || this.is2P()) {
        this.setCommentary('🧻 NEED AT LEAST 30% HYPE TO UNLEASH THE BUNGHOLE!');
      }
      return;
    }
    if (actor.stamina < 24) return;
    actor.hype = Math.max(0, actor.hype - 30);
    actor.stamina = Math.max(0, actor.stamina - 24);
    this._faceTarget(actor, target);
    actor.setState('bunghole_move', 0.78);
    actor.vel.set(Math.sin(actor.facing) * 7.4, 0, Math.cos(actor.facing) * 7.4);

    sfx.playTrickWhoosh();
    sfx.playLaughStinger(0.85);
    sfx.playCrowdRoar(1.4);
    this.effects.spawnHitSparks(actor.pos.clone().add(new THREE.Vector3(0, 1.5, 0)), 0xfef08a, 18);
    this.effects.spawnMudSplash(actor.pos, 16, 1.0);
    this.effects.addShake(0.18, 0.2);
    if (actor.isPlayer) this.stats.bungholes = (this.stats.bungholes || 0) + 1;
    this._spawnDamagePopup(actor.pos, '🧻 BUNGHOLE!!', 'special');
    this._triggerSlowMo(0.26, 0.42);
    this.showCallout('🧻 THE BUNGHOLE!! 🧻', 1.45);
    commentary.say('bunghole', { actor: actor.name, target: target.name }, true);
  }

  _doDropkick(actor, target) {
    if (actor.stamina < 12) return;
    actor.stamina = Math.max(0, actor.stamina - 12);
    this._faceTarget(actor, target);
    actor.setState('dropkick', 0.52);
    const boost = actor.ropeBoostTimer > 0 ? 8.2 : 6.4;
    actor.vel.set(Math.sin(actor.facing) * boost, 0, Math.cos(actor.facing) * boost);
    sfx.playTrickWhoosh();
    sfx.playMudSplash(0.8);
    if (actor.ropeBoostTimer > 0) {
      this.showCallout('SPRINGBOARD DROPKICK!', 1.0);
      if (actor.isPlayer) this.stats.ropeHits++;
    } else if (actor.isPlayer) {
      this.showCallout('FLYING DROPKICK!', 0.85);
    }
  }

  _doSpinKick(actor, target) {
    if (actor.stamina < 18) return;
    actor.stamina = Math.max(0, actor.stamina - 18);
    this._faceTarget(actor, target);
    actor.setState('spin_kick', 0.48);
    actor.vel.set(Math.sin(actor.facing) * 4.4, 0, Math.cos(actor.facing) * 4.4);
    sfx.playTrickWhoosh();
    sfx.playMudSplash(0.95);
    this.effects.spawnMudSplash(actor.pos, 16, 1.05);
    if (actor.isPlayer) {
      this.showCallout('TORNADO SPIN KICK!', 0.95);
      commentary.say('trick', { actor: actor.name, move: 'Tornado Spin Kick' });
    }
  }

  _doMudSweep(actor, target) {
    if (actor.stamina < 14) return;
    actor.stamina = Math.max(0, actor.stamina - 14);
    this._faceTarget(actor, target);
    actor.setState('mud_sweep', 0.46);
    actor.vel.set(Math.sin(actor.facing) * 7.2, 0, Math.cos(actor.facing) * 7.2);
    sfx.playTrickWhoosh();
    sfx.playMudSplash(1.1);
    this.effects.spawnMudSplash(actor.pos, 18, 1.1);
    if (actor.isPlayer) {
      this.showCallout('SLIDING MUD SWEEP!', 0.95);
      commentary.say('trick', { actor: actor.name, move: 'Sliding Mud Sweep' });
    }
  }

  _doHurricanrana(actor, target) {
    if (actor.stamina < 22) return;
    actor.stamina = Math.max(0, actor.stamina - 22);
    this._faceTarget(actor, target);
    actor.setState('hurricanrana', 0.56);
    actor.invulnTimer = 0.25;
    actor.vel.set(Math.sin(actor.facing) * 6.8, 0, Math.cos(actor.facing) * 6.8);
    sfx.playTrickWhoosh();
    if (actor.isPlayer) {
      this.showCallout('MUD HURRICANRANA!', 1.05);
      commentary.say('trick', { actor: actor.name, move: 'Mud Hurricanrana' });
    }
  }

  _doTripleMudVolley(actor, target) {
    if (actor.stamina < 18) return;
    actor.stamina = Math.max(0, actor.stamina - 18);
    this._faceTarget(actor, target);
    actor.setState('mud_scoop', 0.36);
    actor.hitApplied = true; // We fire the 3-way spread immediately!
    sfx.playMudSplash(1.15);
    this.effects.spawnMudSplash(actor.pos, 18, 1.0);
    for (const angleOffset of [-0.28, 0, 0.28]) {
      this._spawnMudGlob(actor, target, 9.2, false, angleOffset);
    }
    if (actor.isPlayer) {
      this.showCallout('TRIPLE MUD VOLLEY!', 1.0);
      commentary.say('trick', { actor: actor.name, move: 'Triple Mud Volley' });
    }
  }

  _doTaunt(actor) {
    actor.vel.set(0, 0, 0);
    actor.setState('taunt', 0.82);
    actor.hype = Math.min(100, actor.hype + 22);
    sfx.playCrowdRoar(1.2);
    sfx.playLaughStinger(0.5);
    this.effects.spawnHitSparks(actor.pos.clone().add(new THREE.Vector3(0, 1.65, 0)), 0xfde047, 14);
    if (actor.isPlayer) {
      this.showCallout('CROWD POP! +22 HYPE', 1.05);
      commentary.say('taunt', { actor: actor.name }, true);
    }
  }

  _doStrike(actor, target) {
    if (actor.stamina < 10) return;
    actor.stamina = Math.max(0, actor.stamina - 10);
    this._faceTarget(actor, target);

    const speed = Math.hypot(actor.vel.x, actor.vel.z);
    if (speed > 3.2 || actor.ropeBoostTimer > 0) {
      this._doDropkick(actor, target);
    } else {
      // 3-Hit Combo Chain: 1 (Jab) -> 2 (Forearm Smash) -> 3 (360° Whirlwind Clothesline!)
      actor.comboStep = (actor.comboStep % 3) + 1;
      actor.comboResetTimer = 0.72;
      const isFinisherHit = actor.comboStep === 3;
      actor.setState('strike', isFinisherHit ? 0.44 : 0.30);
      actor.vel.x += Math.sin(actor.facing) * (isFinisherHit ? 3.8 : 2.3);
      actor.vel.z += Math.cos(actor.facing) * (isFinisherHit ? 3.8 : 2.3);
      if (isFinisherHit) {
        sfx.playTrickWhoosh();
        if (actor.isPlayer) this.showCallout('WHIRLWIND CLOTHESLINE!', 0.95);
      }
    }
  }

  _tryGrapple(actor, target) {
    if (actor.stamina < 16) return;
    const dist = actor.pos.distanceTo(target.pos);
    if (dist > 1.75 || target.isDown() || !target.canAct()) {
      actor.stamina = Math.max(0, actor.stamina - 8);
      this._faceTarget(actor, target);
      actor.setState('strike', 0.28);
      return;
    }

    actor.stamina = Math.max(0, actor.stamina - 16);
    this._faceTarget(actor, target);
    this._faceTarget(target, actor);

    const mid = actor.pos.clone().add(target.pos).multiplyScalar(0.5);
    const dir = target.pos.clone().sub(actor.pos).normalize();
    actor.pos.copy(mid).addScaledVector(dir, -0.46);
    target.pos.copy(mid).addScaledVector(dir, 0.46);
    actor.vel.set(0, 0, 0);
    target.vel.set(0, 0, 0);

    actor.setState('grapple', 3.0);
    target.setState('grapple', 3.0);

    this.mode = 'grapple';
    this.grappleMeter = this.is2P() ? 50 : (actor.isPlayer ? 56 : 42);
    this.grappleTimer = 2.6;
    this.grappleThrowChoice = 'slam';
    this.grappleThrowChoiceP2 = 'slam';

    this.elMashTitle.textContent = this.is2P() ? '2P MUD-CATCHING TUG-OF-WAR!' : 'MUD-CATCHING LOCKUP!';
    this.elMashHint.textContent = this.is2P()
      ? 'P1 MASH [F/G/H/SPACE]  ◀══ VS ══▶  P2 MASH [J/K/L/ENTER]!'
      : 'MASH [K] BODY SLAM · [J] GERMAN SUPLEX · [L] MUD DUNK!';
    this.elMashPrompt.classList.remove('hidden');
    this.showCallout('LOCKED UP!', 0.8);
    commentary.say('grapple_start', { p1: this.player.name, p2: this.rival.name });
    sfx.playMudSplash(0.7);
  }

  _resolveGrapple(winner, loser) {
    this.mode = 'playing';
    this.elMashPrompt.classList.add('hidden');

    const choice = winner.isPlayer
      ? this.grappleThrowChoice
      : this.is2P()
        ? this.grappleThrowChoiceP2
        : ['slam', 'suplex', 'dunk'][Math.floor(Math.random() * 3)];

    this._faceTarget(winner, loser);
    if (winner.isPlayer) this.stats.slams++;

    if (choice === 'suplex') {
      winner.setState('suplex_attacker', 0.92);
      loser.setState('slam_victim', 0.92);
      this.showCallout(winner.isPlayer ? 'GERMAN SUPLEX!!' : 'SUPLEXED INTO THE MUD!', 1.35);
      commentary.say('suplex', { actor: winner.name, target: loser.name }, true);
    } else if (choice === 'dunk') {
      winner.setState('mud_dunk_attacker', 0.82);
      loser.setState('slam_victim', 0.82);
      this.showCallout(winner.isPlayer ? 'FACE-FIRST MUD DUNK!!' : 'DUNKED IN THE MUD!', 1.35);
      commentary.say('dunk', { actor: winner.name, target: loser.name }, true);
    } else {
      winner.setState('slam_attacker', 0.92);
      loser.setState('slam_victim', 0.92);
      this.showCallout(winner.isPlayer ? 'MUD-CATCH SLAM!!' : 'SLAMMED INTO THE MUD!', 1.3);
      commentary.say('slam', { actor: winner.name, target: loser.name }, true);
    }

    sfx.playCrowdRoar(1.1);
    sfx.playLaughStinger(0.5);
  }

  _doMudAction(actor, target) {
    const catchable = this.projectiles.find(
      (p) => p.owner !== actor && p.pos.distanceTo(actor.pos) < 2.65
    );
    if (catchable) {
      this.scene.remove(catchable.mesh);
      this.projectiles = this.projectiles.filter((p) => p !== catchable);

      this._faceTarget(actor, target);
      actor.setState('mud_catch', 0.28);
      actor.hype = Math.min(100, actor.hype + 30);
      actor.stamina = Math.min(100, actor.stamina + 28);

      if (actor.isPlayer) {
        this.stats.mudCatches++;
        this._registerPlayerCombo('MUD-CATCH COUNTER');
        this.elCatchAlert.classList.add('hidden');
      }
      this._addRoundScore(actor, 300, true);

      sfx.playCatchCounter();
      sfx.playCrowdRoar(0.9);
      sfx.playLaughStinger(0.55);
      this.effects.spawnHitSparks(actor.pos.clone().add(new THREE.Vector3(0, 1.2, 0)), 0xfde047, 16);
      this._spawnDamagePopup(actor.pos, '🧤 MUD CATCH! +30 HYPE', 'catch');
      this.showCallout('MUD-CATCH COUNTER!!', 1.25);
      commentary.say('mud_catch', { actor: actor.name, target: target.name }, true);

      this._spawnMudGlob(actor, target, 12.8, true);
      return;
    }

    if (actor.stamina < 14) return;
    actor.stamina = Math.max(0, actor.stamina - 14);
    this._faceTarget(actor, target);
    actor.setState('mud_scoop', 0.46);
    sfx.playMudSplash(0.65);
    this.effects.spawnMudSplash(actor.pos, 10, 0.7);
  }

  _spawnMudGlob(owner, target, speed = 8.4, superCharged = false, angleOffset = 0) {
    const mesh = this.mudGlobTemplate
      ? this.mudGlobTemplate.clone()
      : new THREE.Mesh(
          new THREE.IcosahedronGeometry(0.18, 1),
          new THREE.MeshStandardMaterial({ color: 0x2e1708, roughness: 0.14 })
        );

    if (superCharged) mesh.scale.setScalar(1.38);

    const start = owner.pos.clone().add(new THREE.Vector3(
      Math.sin(owner.facing) * 0.55,
      1.15,
      Math.cos(owner.facing) * 0.55
    ));
    mesh.position.copy(start);
    this.scene.add(mesh);

    const aim = target.pos.clone().add(new THREE.Vector3(0, 1.05, 0)).sub(start).normalize();
    if (angleOffset !== 0) {
      aim.applyAxisAngle(new THREE.Vector3(0, 1, 0), angleOffset);
    }
    const vel = aim.multiplyScalar(speed);
    vel.y += 1.25;

    this.projectiles.push({
      mesh,
      owner,
      target,
      pos: start,
      vel,
      superCharged,
      life: 1.6,
    });
  }

  _doDash(actor) {
    if (actor.stamina < 18) return;
    actor.stamina = Math.max(0, actor.stamina - 18);
    actor.setState('dash', 0.30);
    actor.invulnTimer = 0.22;
    const spd = 7.4;
    actor.vel.set(Math.sin(actor.facing) * spd, 0, Math.cos(actor.facing) * spd);
    sfx.playMudSplash(0.8);
    this.effects.spawnMudSplash(actor.pos, 10, 0.75);
  }

  _doPinOrFinisher(actor, target) {
    const dist = actor.pos.distanceTo(target.pos);

    if (!this.toTheDeath && target.state === 'knockdown' && dist < 1.85) {
      this._startPin(actor, target);
      return;
    }

    if (actor.hype >= 100 && dist < 2.6 && !target.isDown()) {
      actor.hype = 0;
      this._faceTarget(actor, target);
      this._faceTarget(target, actor);
      actor.setState('finisher_attacker', 1.15);
      target.setState('slam_victim', 1.15);
      if (actor.isPlayer) this.stats.slams++;

      sfx.playCrowdRoar(1.8);
      sfx.playLaughStinger(0.6);
      this.effects.addShake(0.32, 0.35);
      this.showCallout('🔥 MUD-CATCH MEGA SLAM!! 🔥', 1.6);
      commentary.say('finisher', { actor: actor.name, target: target.name }, true);
      return;
    }

    if (this.toTheDeath && actor.hype < 100) {
      this.setCommentary('☠️ TO THE DEATH! NO PINFALLS ALLOWED — DRAIN HER HP TO 0 OR HIT 100% HYPE FOR MEGA SLAM!');
    } else if ((actor.isPlayer || this.is2P()) && actor.hype < 100 && !target.isDown()) {
      this.setCommentary('KNOCK YOUR RIVAL DOWN TO PIN, OR FILL HYPE TO 100% FOR YOUR MUD-CATCH FINISHER!');
    }
  }

  _startPin(attacker, defender) {
    this.mode = 'pin';
    this._faceTarget(attacker, defender);
    attacker.pos.copy(defender.pos).add(new THREE.Vector3(-Math.sin(attacker.facing) * 0.45, 0, -Math.cos(attacker.facing) * 0.45));
    attacker.vel.set(0, 0, 0);
    defender.vel.set(0, 0, 0);
    attacker.setState('pin_attacker', 5.0);
    defender.setState('pinned', 5.0);

    const hpRatio = defender.hp / defender.maxHp;
    const mudPenalty = defender.muddy * 0.25;
    const escapeThreshold = Math.max(25, 100 - hpRatio * 55 + mudPenalty);

    this.pinState = {
      attacker,
      defender,
      count: 0,
      timer: 0.55,
      escapeMeter: 0,
      escapeThreshold,
    };

    if (defender.isPlayer) {
      this.elMashTitle.textContent = this.is2P() ? 'P1 IS BEING PINNED!' : 'YOU ARE BEING PINNED!';
      this.elMashHint.textContent = this.is2P() ? 'P1 MASH [SPACE / F / G] TO KICK OUT!' : 'MASH [SPACE] TO KICK OUT!';
    } else if (this.is2P()) {
      this.elMashTitle.textContent = 'P2 IS BEING PINNED!';
      this.elMashHint.textContent = 'P2 MASH [ENTER / J / K] TO KICK OUT!';
    } else {
      this.elMashTitle.textContent = 'MUD-CATCH PINFALL!';
      this.elMashHint.textContent = 'HOLDING SHOULDERS IN THE MUD...';
    }
    this.elMashPrompt.classList.remove('hidden');

    this.showCallout('HOOK THE LEG!', 0.85);
    commentary.say('pin_start', { actor: attacker.name, target: defender.name }, true);
  }

  _triggerFinishHer(winner, loser, fallbackReason) {
    if (this.mode === 'finish_her' || this.mode === 'fatality' || this.mode === 'finished' || this.mode === 'round_over') return;
    // In 3-round Best-of-3 mode, non-match-point K.O.s trigger an instant Brick-Burst K.O. + BOING gong & intermission!
    const winnerWinsNow = winner.isPlayer ? this.roundWins.p1 : this.roundWins.p2;
    if (!this.toTheDeath && !this.isTraining && winnerWinsNow + 1 < 2 && this.boutRound < 3) {
      this._endBoutRound(winner, loser, 'BRICK-BURST K.O.!!', true);
      return;
    }
    // Match-point K.O.: award final round pip & sound BOING gong before FINISH HER / Fatality!
    if (!this.toTheDeath && !this.isTraining) {
      this._addRoundScore(winner, 500, true);
      if (winner.isPlayer) this.roundWins.p1 = Math.min(2, this.roundWins.p1 + 1);
      else this.roundWins.p2 = Math.min(2, this.roundWins.p2 + 1);
      this._triggerBoingGong(`🔔 BOING!! MATCH POINT K.O. 🔔`, true);
    }
    this.mode = 'finish_her';
    this.pinState = null;
    this.elMashPrompt.classList.add('hidden');
    this.elCatchAlert.classList.add('hidden');

    winner.vel.set(0, 0, 0);
    loser.vel.set(0, 0, 0);
    this._faceTarget(winner, loser);
    this._faceTarget(loser, winner);
    winner.setState('idle', 0);
    loser.setState('dizzy', 99);

    // Shift arena atmosphere to dark blood-crimson spotlight!
    this.scene.background.setHex(0x1b040a);
    if (this.scene.fog) this.scene.fog.color.setHex(0x1f050c);

    const cpuWins = !winner.isPlayer && !this.isHumanP2();
    this.finishHerState = {
      winner,
      loser,
      fallbackReason,
      timer: cpuWins ? 1.15 : 4.5,
      cpuAutoFatality: cpuWins && (this.toTheDeath || Math.random() < 0.65),
    };

    if (this.elFatalityBanner && this.elFatalityTitle && this.elFatalitySub) {
      this.elFatalityBanner.classList.remove('hidden', 'is-executed');
      this.elFatalityTitle.textContent = '☠️ FINISH HER!! ☠️';
      if (cpuWins) {
        this.elFatalitySub.textContent = `${winner.name} PREPARES A FATALITY...`;
      } else if (this.net && this.net.isActive()) {
        this.elFatalitySub.textContent = `${winner.name}: PRESS [E] OR [SPACE] FOR MUD-PIT FATALITY!!`;
      } else if (this.is2P()) {
        this.elFatalitySub.textContent =
          winner === this.player
            ? 'P1: PRESS [E] OR [SPACE] FOR MUD-PIT FATALITY!!'
            : 'P2: PRESS [P] OR [ENTER] FOR MUD-PIT FATALITY!!';
      } else {
        this.elFatalitySub.textContent = 'PRESS [E] OR [SPACE] FOR MUD-PIT FATALITY!!';
      }
    }

    sfx.playBell(1);
    sfx.playCrowdRoar(1.6);
    this.effects.addShake(0.24, 0.25);
    this._triggerSlowMo(0.62, 0.28);
  }

  _executeFatality(winner, loser) {
    if (this.mode === 'fatality' || this.mode === 'finished') return;
    this.mode = 'fatality';
    this.finishHerState = null;
    this._triggerSlowMo(0.55, 0.34);

    // Position winner cleanly in front of dizzy victim for the cinematic leap-and-bury!
    this._faceTarget(winner, loser);
    this._faceTarget(loser, winner);
    const dir = loser.pos.clone().sub(winner.pos);
    if (dir.lengthSq() < 0.001) dir.set(1, 0, 0);
    dir.normalize();
    winner.pos.copy(loser.pos).addScaledVector(dir, -1.15);
    winner.vel.set(0, 0, 0);
    loser.vel.set(0, 0, 0);
    this._faceTarget(winner, loser);
    this._faceTarget(loser, winner);

    const duration = 3.25;
    winner.setState('fatality_attacker', duration);
    loser.setState('fatality_victim', duration);

    this.fatalityState = {
      winner,
      loser,
      timer: 0,
      duration,
      startPos: winner.pos.clone(),
      impacted: false,
    };

    if (this.elFatalityBanner && this.elFatalityTitle && this.elFatalitySub) {
      this.elFatalityBanner.classList.remove('hidden');
      this.elFatalityBanner.classList.add('is-executed');
      this.elFatalityTitle.textContent = '🔥 METEOR MUD FATALITY!! 🔥';
      this.elFatalitySub.textContent = `${winner.name} UNLEASHES TOTAL OBLITERATION!`;
    }

    sfx.playCrowdRoar(2.0);
    sfx.playTrickWhoosh();
    this.effects.spawnHitSparks(winner.pos.clone().add(new THREE.Vector3(0, 1.3, 0)), 0xef4444, 24);
    this.effects.addShake(0.28, 0.35);
    commentary.say('finisher', { actor: winner.name, target: loser.name }, true);
  }

  _updateFinishHer(dt) {
    const fs = this.finishHerState;
    if (!fs) return;
    fs.timer -= dt;
    if (fs.timer <= 0) {
      if (fs.cpuAutoFatality) {
        this._executeFatality(fs.winner, fs.loser);
      } else {
        if (this.elFatalityBanner) this.elFatalityBanner.classList.add('hidden');
        this._finishMatch(fs.winner, fs.loser, fs.fallbackReason);
      }
    }
  }

  _updateFatality(dt) {
    const f = this.fatalityState;
    if (!f) return;
    f.timer += dt;
    const p = Math.min(1, f.timer / f.duration);

    // Move winner smoothly through the air onto the victim's coordinates during the meteor dive
    if (p >= 0.20 && p <= 0.54) {
      const airT = (p - 0.20) / 0.34;
      f.winner.pos.lerpVectors(f.startPos, f.loser.pos, airT);
      f.winner.syncTransform();
    }

    // MASSIVE IMPACT AT 52% OF THE SEQUENCE!
    if (!f.impacted && p >= 0.52) {
      f.impacted = true;
      f.loser.addMud(100);
      f.winner.addMud(25);
      if (f.winner.isPlayer) this.stats.slams += 1;

      sfx.playSlam();
      sfx.playMudSplash(2.2);
      sfx.playCrowdRoar(2.4);
      sfx.playLaughStinger(0.8);

      this.effects.spawnMudSplash(f.loser.pos, 72, 2.0);
      f.loser.setLegoScattered(true);
      sfx.playBrickBurst();
      this.effects.spawnLegoBrickBurst(f.loser.pos, f.loser.currentPalette);
      this.effects.spawnRipple(f.loser.pos.x, f.loser.pos.z, 2.8, 0xef4444);
      this.effects.spawnRipple(f.loser.pos.x, f.loser.pos.z, 2.1, 0xfacc15);
      this.effects.spawnHitSparks(f.loser.pos.clone().add(new THREE.Vector3(0, 0.8, 0)), 0xef4444, 34);
      this.effects.spawnHitSparks(f.loser.pos.clone().add(new THREE.Vector3(0, 1.2, 0)), 0xfde047, 24);
      this.effects.addShake(0.72, 0.58);

      if (this.elFatalityTitle && this.elFatalitySub) {
        this.elFatalityTitle.textContent = '☠️ FATALITY!! ☠️';
        this.elFatalitySub.textContent = `${f.winner.name} BURIED ${f.loser.name} IN THE MUD PIT!`;
      }
    }

    // Step winner cleanly just beside the mud crater during final triumph pose
    if (p > 0.68 && p < 0.82) {
      const back = new THREE.Vector3(-Math.sin(f.winner.facing), 0, -Math.cos(f.winner.facing));
      f.winner.pos.addScaledVector(back, 1.3 * dt);
      f.winner.syncTransform();
    }

    if (f.timer >= f.duration) {
      const { winner, loser } = f;
      this.fatalityState = null;
      if (this.elFatalityBanner) this.elFatalityBanner.classList.add('hidden');
      this._finishMatch(
        winner,
        loser,
        `☠️ FATALITY!! ${winner.name} obliterated ${loser.name} straight into the mud pit!`,
        true
      );
    }
  }

  _finishMatch(winner, loser, reason, wasFatality = false) {
    if (this.mode === 'finished') return;
    if (this.net && this.net.isHost()) {
      this.net.send({
        t: 'finish',
        winnerIsP1: winner === this.player,
        reason,
        wasFatality,
        slams: this.stats.slams,
        mudCatches: this.stats.mudCatches,
      });
    }
    this.mode = 'finished';
    this.finishHerState = null;
    this.fatalityState = null;
    this._clearArenaHazardsAndPickups();
    this.elMashPrompt.classList.add('hidden');
    this.elCatchAlert.classList.add('hidden');
    if (this.elFatalityBanner) this.elFatalityBanner.classList.add('hidden');
    if (this.elRoundIntermission) this.elRoundIntermission.classList.add('hidden');
    this.effects.spawnLegoStuds(winner.pos.clone().add(new THREE.Vector3(0, 1.8, 0)), 18);

    winner.setState('victory', 999);
    if (!wasFatality) {
      loser.setState('knockdown', 999);
    }

    if (this.beltObj) {
      this.beltObj.position.set(winner.pos.x, RING_Y + 2.35, winner.pos.z);
      this.beltObj.scale.setScalar(1.55);
    }

    sfx.playVictoryFanfare();
    sfx.playLaughStinger(0.6);
    this.effects.spawnHitSparks(winner.pos.clone().add(new THREE.Vector3(0, 1.8, 0)), this.toTheDeath ? 0xef4444 : 0xfde047, this.toTheDeath ? 36 : 24);
    if (this.toTheDeath) {
      this.effects.spawnMudSplash(loser.pos, 42, 1.7);
      this.effects.addShake(0.5, 0.45);
    }
    const calloutMsg = wasFatality
      ? `☠️ FATALITY!! ${winner.name} WINS!! ☠️`
      : this.toTheDeath
        ? `☠️ ${winner.name} — FATAL MUD KO!! ☠️`
        : this.is2P()
          ? `${winner.isPlayer ? 'P1' : 'P2'} WINS!! ${winner.name}!`
          : (winner.isPlayer ? '1 - 2 - 3! WINNER!!' : 'KNOCKED OUT!');
    this.showCallout(calloutMsg, 2.3);
    commentary.say('victory', { actor: winner.name, target: loser.name }, true);

    const playerWon = winner.isPlayer;
    let wonTournament = false;

    // Update persistent career stats
    this.save.career.matchesPlayed = (this.save.career.matchesPlayed || 0) + 1;
    this.save.career.totalSlams = (this.save.career.totalSlams || 0) + this.stats.slams;
    this.save.career.totalMudCatches = (this.save.career.totalMudCatches || 0) + this.stats.mudCatches;
    this.save.career.totalParries = (this.save.career.totalParries || 0) + (this.stats.parries || 0);
    this.save.career.totalBungholes = (this.save.career.totalBungholes || 0) + (this.stats.bungholes || 0);
    if (playerWon) {
      this.save.career.matchesWon = (this.save.career.matchesWon || 0) + 1;
      this.save.career.winStreak = (this.save.career.winStreak || 0) + 1;
      this.save.career.bestStreak = Math.max(this.save.career.bestStreak || 0, this.save.career.winStreak);
      if (this.arenaHazards && !this.net?.isActive()) {
        this.save.career.hazardWins = (this.save.career.hazardWins || 0) + 1;
      }
      if (wasFatality) {
        this.save.career.totalFatalities = (this.save.career.totalFatalities || 0) + 1;
      }
    } else {
      this.save.career.winStreak = 0;
    }

    // Survival Gauntlet wave progression on player victory!
    if (this.gameMode === 'survival' && playerWon) {
      this.survivalWave += 1;
      this.survivalScore +=
        1000 +
        this.survivalWave * 250 +
        Math.round(this.player.hp * 6) +
        (wasFatality ? 600 : 0) +
        (this.stats.slams || 0) * 120 +
        (this.stats.mudCatches || 0) * 180;
      const isNewRecord = this.survivalWave > (this.save.career.bestSurvivalWave || 0);
      if (isNewRecord) {
        this.save.career.bestSurvivalWave = this.survivalWave;
      }
      const waveAwards = evaluateAwards(this.save);
      this._persist(
        true,
        waveAwards.length > 0
          ? `${waveAwards[0].icon} UNLOCKED: ${waveAwards[0].title}!`
          : isNewRecord
            ? `🔥 NEW SURVIVAL RECORD: WAVE ${this.survivalWave} CLEARED!`
            : `🔥 WAVE ${this.survivalWave} CLEARED! NEXT CHALLENGER INCOMING!`
      );
      this._renderRosterGrids();
      this.showCallout(`🔥 WAVE ${this.survivalWave} CLEARED!! +35% HP & +25% HYPE!`, 2.2);
      setTimeout(() => {
        if (this.mode !== 'finished' || this.gameMode !== 'survival') return;
        this._advanceSurvivalWave();
      }, 2100);
      return;
    }

    if (this.gameMode === 'tournament' && this.tournament && playerWon) {
      this._advanceTournamentAfterPlayerWin();
      wonTournament = Boolean(this.tournament.champion);
    }

    const newAwards = evaluateAwards(this.save);
    this._persist(true, wonTournament ? '🏆 CUP & VIP AWARD SAVED!' : '💾 PROGRESS AUTO-SAVED!');
    this._renderRosterGrids();

    // If the player just won the entire 8-Fighter Tournament, summon Mr. Golden Rose right away!
    if (wonTournament) {
      const champFighter = this.tournament.champion;
      this.vipAward.showAt(winner.pos.x + 1.15, winner.pos.z + 0.15, -0.35);
      setTimeout(() => {
        if (this.mode !== 'finished') return;
        this._showVipStageCelebration(champFighter);
      }, 1700);
      return;
    }

    setTimeout(() => {
      if (this.mode !== 'finished') return;

      const nextBtn = document.getElementById('next-match-btn');
      const rematchBtn = document.getElementById('rematch-btn');

      if (this.gameMode === 'tournament' && this.tournament) {
        if (playerWon) {
          document.getElementById('result-pill').textContent = 'TOURNAMENT VICTORY — ADVANCING!';
          document.getElementById('result-heading').textContent = `${loser.name} ELIMINATED!`;
          nextBtn.textContent = 'VIEW BRACKET ▶';
          nextBtn.classList.remove('hidden');
          rematchBtn.classList.remove('hidden');
        } else {
          document.getElementById('result-pill').textContent = 'ELIMINATED IN THE MUD PIT';
          document.getElementById('result-heading').textContent = `${winner.name} TAKES THE BOUT!`;
          nextBtn.classList.add('hidden');
          rematchBtn.textContent = 'RETRY ROUND';
          rematchBtn.classList.remove('hidden');
        }
      } else if (this.net && this.net.isActive()) {
        const localWon = (this.net.isHost() && winner.isPlayer) || (this.net.isGuest() && !winner.isPlayer);
        document.getElementById('result-pill').textContent = wasFatality
          ? `🌐 ONLINE FATALITY — ${localWon ? 'YOU WIN!' : 'OBLITERATED!'}`
          : (localWon ? '🌐 ONLINE VICTORY!!' : '🌐 ONLINE DEFEAT');
        document.getElementById('result-heading').textContent = `${winner.name} WINS!`;
        nextBtn.textContent = 'CHANGE FIGHTERS';
        nextBtn.classList.remove('hidden');
        rematchBtn.textContent = this.net.isHost() ? 'REMATCH ONLINE' : 'REQUEST REMATCH';
        rematchBtn.classList.remove('hidden');
      } else if (this.is2P()) {
        const tag = winner.isPlayer ? 'PLAYER 1' : 'PLAYER 2';
        document.getElementById('result-pill').textContent = wasFatality
          ? `☠️ 2P FATALITY — ${tag} OBLITERATION!`
          : this.toTheDeath
            ? `☠️ 2P VS TO THE DEATH — ${tag} SURVIVES!`
            : `🥊 2P FACE TO FACE — ${tag} VICTORY!`;
        document.getElementById('result-heading').textContent = `${winner.name} WINS!`;
        nextBtn.textContent = 'CHANGE FIGHTERS';
        nextBtn.classList.remove('hidden');
        rematchBtn.textContent = 'REMATCH';
        rematchBtn.classList.remove('hidden');
      } else if (this.gameMode === 'survival') {
        document.getElementById('result-pill').textContent = `🔥 SURVIVAL GAUNTLET ENDED · WAVE ${this.survivalWave + 1}`;
        document.getElementById('result-heading').textContent = `${this.survivalWave} WAVE${this.survivalWave === 1 ? '' : 'S'} CLEARED!`;
        nextBtn.classList.add('hidden');
        rematchBtn.textContent = '🔥 RETRY GAUNTLET (WAVE 1)';
        rematchBtn.classList.remove('hidden');
      } else {
        document.getElementById('result-pill').textContent = wasFatality
          ? '☠️ MUD-PIT FATALITY!!'
          : this.toTheDeath
            ? (playerWon ? '☠️ DEATHMATCH VICTORY!' : '☠️ DEFEATED TO THE DEATH')
            : (playerWon ? '🥊 FACE TO FACE VICTORY!' : 'DEFEAT IN THE MUD PIT');
        document.getElementById('result-heading').textContent = playerWon
          ? `${winner.name} WINS!`
          : `${winner.name} TAKES THE WIN!`;
        nextBtn.textContent = 'NEXT CHALLENGER ▶';
        nextBtn.classList.remove('hidden');
        rematchBtn.textContent = 'REMATCH';
        rematchBtn.classList.remove('hidden');
      }

      if (newAwards.length > 0) {
        const a = newAwards[0];
        this.elResultAwardBanner.innerHTML = `<strong>${a.icon} AWARD UNLOCKED: ${a.title}</strong>${a.subtitle}`;
        this.elResultAwardBanner.classList.remove('hidden');
      } else {
        this.elResultAwardBanner.classList.add('hidden');
      }

      const grade = this._computeMatchGrade(playerWon, wasFatality);
      if (this.elResultGrade && this.elResultGradeLetter) {
        this.elResultGrade.className = `result-grade ${grade.cls}`;
        this.elResultGradeLetter.textContent = grade.letter;
      }

      document.getElementById('result-desc').textContent =
        this.gameMode === 'survival'
          ? `${reason} Best Gauntlet Record: ${this.save.career.bestSurvivalWave || 0} wave(s) · Score: ${this.survivalScore.toLocaleString()}.`
          : reason;
      if (this.elResultPortrait) {
        const winFighter = playerWon ? ROSTER[this.selectedPlayerIdx] : this.currentOpponent;
        this.elResultPortrait.src = winFighter.portrait;
      }
      const survivalTile =
        this.gameMode === 'survival'
          ? `<div class="stat-tile"><div class="stat-val">${this.survivalWave}</div><div class="stat-lbl">Waves Cleared</div></div>`
          : `<div class="stat-tile"><div class="stat-val">${Math.round(this.rival.muddy)}%</div><div class="stat-lbl">Rival Muddy</div></div>`;
      document.getElementById('result-stats').innerHTML = `
        <div class="stat-tile"><div class="stat-val">${Math.round(this.stats.damageDealt || 0)}</div><div class="stat-lbl">Damage Dealt</div></div>
        <div class="stat-tile"><div class="stat-val">${this.stats.maxCombo || 0}x</div><div class="stat-lbl">Max Combo</div></div>
        <div class="stat-tile"><div class="stat-val">${this.stats.slams}</div><div class="stat-lbl">Mud Slams</div></div>
        <div class="stat-tile"><div class="stat-val">${this.stats.mudCatches}</div><div class="stat-lbl">Mud Catches</div></div>
        <div class="stat-tile"><div class="stat-val">${this.stats.parries || 0}</div><div class="stat-lbl">Parries</div></div>
        ${survivalTile}
      `;

      this.elResult.classList.remove('hidden');
    }, 1500);
  }

  _updatePlayerInput(dt) {
    if (!this.player.canAct()) return;

    const twoPlayer = this.is2P();
    // Hold Q or Left Shift (or Right Shift in 1P) or Controller L2 to maintain Guard Block
    const holdingBlock =
      (twoPlayer
        ? (this.keys.has('KeyQ') || this.keys.has('ShiftLeft'))
        : (this.keys.has('KeyQ') || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'))) ||
      Boolean(this.controller?.p1.block);
    if (holdingBlock) {
      this._faceTarget(this.player, this.rival);
      this.player.state = 'block';
      return;
    } else if (this.player.state === 'block') {
      this.player.state = 'idle';
    }

    let ix = 0;
    let iz = 0;
    if (this.keys.has('KeyW') || (!twoPlayer && this.keys.has('ArrowUp'))) iz -= 1;
    if (this.keys.has('KeyS') || (!twoPlayer && this.keys.has('ArrowDown'))) iz += 1;
    if (this.keys.has('KeyA') || (!twoPlayer && this.keys.has('ArrowLeft'))) ix -= 1;
    if (this.keys.has('KeyD') || (!twoPlayer && this.keys.has('ArrowRight'))) ix += 1;
    if (ix === 0 && iz === 0 && this.controller && (Math.abs(this.controller.p1.ix) > 0.05 || Math.abs(this.controller.p1.iz) > 0.05)) {
      ix = this.controller.p1.ix;
      iz = this.controller.p1.iz;
    }

    if (ix !== 0 || iz !== 0) {
      const len = Math.hypot(ix, iz);
      ix /= len;
      iz /= len;
      const mudDrag = 1 - (this.player.muddy / 100) * 0.14;
      const frenzySpeed = this.crowdFrenzyTimer > 0 ? 1.18 : 1.0;
      const accel = (this.player.ropeBoostTimer > 0 ? 28 : 19) * mudDrag * frenzySpeed;
      this.player.vel.x += ix * accel * dt;
      this.player.vel.z += iz * accel * dt;
      this.player.facing = Math.atan2(ix, iz);
      this.player.state = 'move';
    } else if (this.player.state === 'move') {
      this.player.state = 'idle';
    }
  }

  _updatePlayer2Input(dt) {
    if (!this.rival.canAct()) return;

    const holdingBlock =
      this.keys.has('ShiftRight') ||
      this.keys.has('Semicolon') ||
      Boolean(this.controller?.p2.block);
    if (holdingBlock) {
      this._faceTarget(this.rival, this.player);
      this.rival.state = 'block';
      return;
    } else if (this.rival.state === 'block') {
      this.rival.state = 'idle';
    }

    let ix = 0;
    let iz = 0;
    if (this.keys.has('ArrowUp')) iz -= 1;
    if (this.keys.has('ArrowDown')) iz += 1;
    if (this.keys.has('ArrowLeft')) ix -= 1;
    if (this.keys.has('ArrowRight')) ix += 1;
    if (ix === 0 && iz === 0 && this.controller && (Math.abs(this.controller.p2.ix) > 0.05 || Math.abs(this.controller.p2.iz) > 0.05)) {
      ix = this.controller.p2.ix;
      iz = this.controller.p2.iz;
    }

    if (ix !== 0 || iz !== 0) {
      const len = Math.hypot(ix, iz);
      ix /= len;
      iz /= len;
      const mudDrag = 1 - (this.rival.muddy / 100) * 0.14;
      const accel = (this.rival.ropeBoostTimer > 0 ? 28 : 19) * mudDrag;
      this.rival.vel.x += ix * accel * dt;
      this.rival.vel.z += iz * accel * dt;
      this.rival.facing = Math.atan2(ix, iz);
      this.rival.state = 'move';
    } else if (this.rival.state === 'move') {
      this.rival.state = 'idle';
    }
  }

  _updateAI(dt) {
    const opp = this.currentOpponent;
    const ai = this.rival;
    const pl = this.player;
    const diff = DIFFICULTY_PROFILES[this.difficulty] || DIFFICULTY_PROFILES.pro;

    if (ai.state === 'knockdown') return;
    if (!ai.canAct()) return;

    const toPlayer = pl.pos.clone().sub(ai.pos);
    const dist = toPlayer.length();
    this._faceTarget(ai, pl);

    // Release temporary AI guard block after brief window
    if (ai.state === 'block' && ai.stateTime > 0.38) {
      ai.setState('idle', 0);
    }

    // 1. Smart mid-air mud-catch counter reaction!
    const incomingMud = this.projectiles.find(
      (p) => p.owner !== ai && p.pos.distanceTo(ai.pos) < 2.45
    );
    if (incomingMud && !incomingMud._aiChecked) {
      incomingMud._aiChecked = true;
      if (Math.random() < diff.catchChance) {
        this._doMudAction(ai, pl);
        return;
      }
    }

    // 2. Reactive Guard Block / Perfect Parry when player swings close
    const plAttacking = ['strike', 'spin_kick', 'dropkick', 'hurricanrana', 'bunghole_move', 'mud_sweep'].includes(pl.state);
    if (plAttacking && dist < 2.2 && ai.state !== 'block' && this.aiDecisionTimer <= 0.12) {
      if (Math.random() < diff.blockChance) {
        ai.parryWindow = this.difficulty === 'brutal' ? 0.16 : 0.09;
        ai.setState('block', 0.42);
        this.aiDecisionTimer = 0.28;
        return;
      }
    }

    if (!this.toTheDeath && pl.state === 'knockdown' && pl.hp < 55) {
      if (dist < 1.55) {
        this._startPin(ai, pl);
      } else {
        toPlayer.normalize();
        ai.vel.x += toPlayer.x * 16 * diff.moveSpeedMult * dt;
        ai.vel.z += toPlayer.z * 16 * diff.moveSpeedMult * dt;
        ai.state = 'move';
      }
      return;
    }

    if (ai.hype >= 100 && dist < 2.3 && !pl.isDown()) {
      this._doPinOrFinisher(ai, pl);
      return;
    }

    this.aiDecisionTimer -= dt;
    if (this.aiDecisionTimer <= 0) {
      this.aiDecisionTimer = diff.thinkMin + Math.random() * diff.thinkSpan;
      const roll = Math.random();
      const agg = Math.min(1.0, opp.aiAggression * diff.aggroMult);

      if (dist > 2.85 && roll < opp.aiMudRate * diff.aggroMult) {
        this._doMudAction(ai, pl);
        return;
      }
      if (dist < 2.4 && ai.hype >= 35 && roll < diff.trickChance * 0.32 && !pl.isDown()) {
        this._doBunghole(ai, pl);
        return;
      }
      if (dist < 1.48) {
        if (roll < 0.34 * agg) {
          this._tryGrapple(ai, pl);
          return;
        } else if (roll < 0.50 * agg) {
          this._doSpinKick(ai, pl);
          return;
        } else if (roll < 0.86 * agg) {
          this._doStrike(ai, pl);
          return;
        } else {
          this.aiGoal = 'strafe';
          this.aiStrafeDir = Math.random() < 0.5 ? -1 : 1;
        }
      } else if (dist < 2.75 && roll < diff.trickChance * 0.55) {
        if (Math.random() < 0.45) this._doHurricanrana(ai, pl);
        else this._doMudSweep(ai, pl);
        return;
      } else if (dist < 2.9 && roll < 0.45 * agg) {
        this._doDash(ai);
        this.aiGoal = 'approach';
        return;
      } else {
        this.aiGoal = roll < 0.74 ? 'approach' : 'strafe';
        this.aiStrafeDir = Math.random() < 0.5 ? -1 : 1;
      }
    }

    if (dist > 0.01 && ai.state !== 'block') {
      const dir = toPlayer.normalize();
      if (this.aiGoal === 'approach' && dist > 1.15) {
        ai.vel.x += dir.x * 14.5 * diff.moveSpeedMult * dt;
        ai.vel.z += dir.z * 14.5 * diff.moveSpeedMult * dt;
        ai.state = 'move';
      } else if (this.aiGoal === 'strafe') {
        const sx = -dir.z * this.aiStrafeDir;
        const sz = dir.x * this.aiStrafeDir;
        ai.vel.x += sx * 12 * diff.moveSpeedMult * dt;
        ai.vel.z += sz * 12 * diff.moveSpeedMult * dt;
        ai.state = 'move';
      } else {
        ai.state = 'idle';
      }
    }
  }

  _updateFighterPhysics(w, other, dt) {
    if (w.canAct()) {
      w.stamina = Math.min(100, w.stamina + 20 * dt);
    }

    const friction = Math.pow(0.018 + (w.muddy / 100) * 0.035, dt);
    w.vel.x *= friction;
    w.vel.z *= friction;

    const maxSpd = w.state === 'dash' || w.state === 'dropkick' ? 8.2 : w.ropeBoostTimer > 0 ? 5.8 : 4.2;
    const curSpd = Math.hypot(w.vel.x, w.vel.z);
    if (curSpd > maxSpd) {
      w.vel.x = (w.vel.x / curSpd) * maxSpd;
      w.vel.z = (w.vel.z / curSpd) * maxSpd;
    }

    w.pos.x += w.vel.x * dt;
    w.pos.z += w.vel.z * dt;

    if (curSpd > 1.4 && (w.state === 'move' || w.state === 'dash')) {
      w.stepSplashTimer -= dt;
      if (w.stepSplashTimer <= 0) {
        w.stepSplashTimer = 0.24;
        this.effects.spawnRipple(w.pos.x, w.pos.z, 0.65);
        if (curSpd > 4.2) {
          this.effects.spawnMudSplash(w.pos, 4, 0.45);
        }
      }
    }

    let bounced = false;
    if (w.pos.x > PIT_LIMIT) {
      w.pos.x = PIT_LIMIT;
      w.vel.x = -Math.abs(w.vel.x) * 1.15 - (w.state === 'dash' ? 3.5 : 0);
      bounced = true;
    } else if (w.pos.x < -PIT_LIMIT) {
      w.pos.x = -PIT_LIMIT;
      w.vel.x = Math.abs(w.vel.x) * 1.15 + (w.state === 'dash' ? 3.5 : 0);
      bounced = true;
    }
    if (w.pos.z > PIT_LIMIT) {
      w.pos.z = PIT_LIMIT;
      w.vel.z = -Math.abs(w.vel.z) * 1.15 - (w.state === 'dash' ? 3.5 : 0);
      bounced = true;
    } else if (w.pos.z < -PIT_LIMIT) {
      w.pos.z = -PIT_LIMIT;
      w.vel.z = Math.abs(w.vel.z) * 1.15 + (w.state === 'dash' ? 3.5 : 0);
      bounced = true;
    }

    if (bounced && (w.state === 'dash' || curSpd > 3.6)) {
      w.ropeBoostTimer = 1.1;
      w.facing = Math.atan2(w.vel.x, w.vel.z);
      sfx.playRopeBounce();
      this.effects.addShake(0.12, 0.12);
      if (w.isPlayer) {
        commentary.say('rope_bounce', { actor: w.name });
      }
    }

    const ignoreSep = ['grapple', 'slam_attacker', 'slam_victim', 'suplex_attacker', 'mud_dunk_attacker', 'finisher_attacker', 'hurricanrana', 'pin_attacker', 'pinned'];
    if (!ignoreSep.includes(w.state) && !ignoreSep.includes(other.state)) {
      const dx = w.pos.x - other.pos.x;
      const dz = w.pos.z - other.pos.z;
      const dist = Math.hypot(dx, dz);
      const minDist = 0.86;
      if (dist > 0.001 && dist < minDist) {
        const push = (minDist - dist) * 0.5;
        w.pos.x += (dx / dist) * push;
        w.pos.z += (dz / dist) * push;
        other.pos.x -= (dx / dist) * push;
        other.pos.z -= (dz / dist) * push;
      }
    }

    this._updateFighterStateEvents(w, other);
  }

  _updateFighterStateEvents(w, other) {
    const meleeStates = ['strike', 'dropkick', 'spin_kick', 'mud_sweep', 'hurricanrana', 'bunghole_move'];
    const minHitTime = w.state === 'bunghole_move' ? 0.34 : 0.11;
    if (meleeStates.includes(w.state) && !w.hitApplied && w.stateTime > minHitTime) {
      const dist = w.pos.distanceTo(other.pos);
      const reach =
        w.state === 'bunghole_move'
          ? 2.25
          : w.state === 'hurricanrana' || w.state === 'dropkick'
            ? 1.95
            : w.state === 'spin_kick' || w.state === 'mud_sweep'
              ? 1.80
              : w.comboStep === 3
                ? 1.72
                : 1.50;
      if (dist < reach && !other.isDown() && other.invulnTimer <= 0) {
        w.hitApplied = true;
        if (w.state === 'bunghole_move') {
          other.addMud(32);
          other.mudBlindTimer = 2.2;
          sfx.playSlam();
          sfx.playMudSplash(1.8);
          this.effects.spawnMudSplash(other.pos, 42, 1.65);
          this.effects.spawnRipple(other.pos.x, other.pos.z, 2.2, 0xfacc15);
          this.effects.spawnHitSparks(other.pos.clone().add(new THREE.Vector3(0, 1.0, 0)), 0xfef9c3, 24);
          this.effects.addShake(0.42, 0.35);
          this._applyDamage(w, other, 24, true, true, '🧻 THE BUNGHOLE');
        } else if (w.state === 'spin_kick') {
          this._applyDamage(w, other, 13, true, true, 'TORNADO SPIN KICK');
        } else if (w.state === 'mud_sweep') {
          other.addMud(16);
          this._applyDamage(w, other, 11, true, true, 'SLIDING MUD SWEEP');
        } else if (w.state === 'hurricanrana') {
          other.addMud(18);
          w.hype = Math.min(100, w.hype + 16);
          sfx.playLaughStinger(0.5);
          this._applyDamage(w, other, 16, true, true, 'MUD HURRICANRANA');
        } else if (w.state === 'dropkick') {
          const isSpring = w.ropeBoostTimer > 0;
          this._applyDamage(w, other, isSpring ? 20 : 13, true, true, isSpring ? 'SPRINGBOARD DROPKICK' : 'FLYING DROPKICK');
        } else {
          const isFinisherHit = w.comboStep === 3;
          const heavy = w.comboStep >= 2;
          const dmg = isFinisherHit ? 14 : w.comboStep === 2 ? 9 : 6;
          const label = isFinisherHit ? 'WHIRLWIND CLOTHESLINE' : w.comboStep === 2 ? 'FOREARM SMASH' : 'MUD JAB';
          this._applyDamage(w, other, dmg, heavy, isFinisherHit, label);
        }
      }
    }

    if (w.state === 'mud_scoop' && !w.hitApplied && w.stateTime > 0.22) {
      w.hitApplied = true;
      this._spawnMudGlob(w, other, 8.2, false);
    }

    const throwStates = ['slam_attacker', 'suplex_attacker', 'mud_dunk_attacker', 'finisher_attacker'];
    if (throwStates.includes(w.state) && !w.hitApplied) {
      const impactTime =
        w.state === 'finisher_attacker'
          ? 0.78
          : w.state === 'mud_dunk_attacker'
            ? 0.52
            : 0.62;
      other.pos.x = w.pos.x + Math.sin(w.facing) * 0.62;
      other.pos.z = w.pos.z + Math.cos(w.facing) * 0.62;

      if (w.stateTime >= impactTime) {
        w.hitApplied = true;
        const isFinisher = w.state === 'finisher_attacker';
        const isSuplex = w.state === 'suplex_attacker';
        const isDunk = w.state === 'mud_dunk_attacker';

        const dmg = isFinisher ? 32 : isSuplex ? 20 : isDunk ? 12 : 18;
        other.hp = Math.max(0, other.hp - dmg);
        this._addRoundScore(w, isFinisher ? 450 : isSuplex ? 260 : isDunk ? 200 : 220, true);
        other.addMud(isFinisher ? 34 : isDunk ? 38 : 22);
        if (isDunk) other.mudBlindTimer = 3.0;
        w.addMud(6);
        w.hype = Math.min(100, w.hype + (isFinisher ? 0 : isSuplex ? 25 : 20));

        if (w.isPlayer) {
          this._registerPlayerCombo(
            isFinisher ? 'MUD-CATCH MEGA SLAM' : isSuplex ? 'GERMAN SUPLEX' : isDunk ? 'FACE-FIRST MUD DUNK' : 'MUD BODY SLAM'
          );
        }

        sfx.playSlam();
        this.effects.spawnMudSplash(other.pos, isFinisher || isDunk ? 38 : 26, isFinisher ? 1.65 : 1.35);
        this.effects.spawnHitSparks(other.pos.clone().add(new THREE.Vector3(0, 0.5, 0)), 0xfacc15, 16);
        this.effects.addShake(isFinisher ? 0.52 : 0.34, isFinisher ? 0.42 : 0.3);

        if (other.hp <= 0) {
          this._triggerFinishHer(w, other, `${w.name} finished ${other.name} with a devastating mud-catching slam!`);
          return;
        }
        other.setState('knockdown', isFinisher ? 3.5 : isDunk ? 2.6 : 2.3);
      }
    }

    if (w.stateDuration > 0 && w.stateTime >= w.stateDuration) {
      if (w.state === 'knockdown') {
        w.invulnTimer = 0.7;
        sfx.playMudSplash(0.5);
        this.effects.spawnRipple(w.pos.x, w.pos.z, 0.9);
      }
      if (!['grapple', 'pin_attacker', 'pinned', 'victory'].includes(w.state)) {
        w.setState('idle', 0);
      }
    }
  }

  _applyDamage(attacker, target, dmg, heavy, knockdown, moveName = 'STRIKE') {
    // 1. PERFECT PARRY REVERSAL!
    if (target.parryWindow > 0) {
      target.parryWindow = 0;
      target.invulnTimer = 0.45;
      target.stamina = Math.min(100, target.stamina + 25);
      target.hype = Math.min(100, target.hype + 20);
      attacker.setState('hitstun', 0.85);
      const push = attacker.pos.clone().sub(target.pos).normalize();
      attacker.vel.set(push.x * 5.0, 0, push.z * 5.0);

      sfx.playParry(true);
      sfx.playCrowdRoar(0.8);
      this.effects.spawnHitSparks(target.pos.clone().add(new THREE.Vector3(0, 1.25, 0)), 0x38bdf8, 18);
      this.effects.addShake(0.18, 0.16);
      this._spawnDamagePopup(target.pos, '🛡 PARRY!', 'parry');
      this._addRoundScore(target, 250, true);
      this._triggerSlowMo(0.28, 0.38);
      this._addCrowdHype(16);
      if (target.isPlayer) {
        this.stats.parries = (this.stats.parries || 0) + 1;
        this._registerPlayerCombo('PERFECT PARRY REVERSAL');
        this.showCallout('PERFECT PARRY!!', 1.15);
        commentary.say('parry', { actor: target.name, target: attacker.name }, true);
      }
      return;
    }

    const rageMult =
      (attacker.isPlayer ? this._rageTimers.p1 : this._rageTimers.p2) > 0 ? 1.35 : 1.0;
    const effectiveDmg = Math.round(dmg * (this.toTheDeath ? 1.2 : 1.0) * rageMult);

    // 2. GUARD BLOCK (reduces damage by 70%, stops knockdown!)
    if (target.state === 'block') {
      const chip = Math.max(1, Math.round(effectiveDmg * 0.3));
      target.hp = this.toTheDeath ? Math.max(0, target.hp - chip) : Math.max(1, target.hp - chip);
      target.stamina = Math.max(0, target.stamina - 8);
      const knockDir = target.pos.clone().sub(attacker.pos).normalize();
      target.vel.x = knockDir.x * 2.2;
      target.vel.z = knockDir.z * 2.2;
      sfx.playParry(false);
      this.effects.spawnHitSparks(target.pos.clone().add(new THREE.Vector3(0, 1.15, 0)), 0x93c5fd, 8);
      this._spawnDamagePopup(target.pos, `🛡 -${chip}`, 'block');
      if (this.toTheDeath && target.hp <= 0) {
        this._triggerFinishHer(
          attacker,
          target,
          `☠️ ${attacker.name} shattered ${target.name}'s guard to the death!`
        );
        return;
      }
      if (target.isPlayer || this.is2P()) {
        this.showCallout('BLOCKED!', 0.65);
      }
      return;
    }

    target.hp = Math.max(0, target.hp - effectiveDmg);
    this._addRoundScore(attacker, effectiveDmg * 12 + (heavy ? 80 : 0), true);
    if (attacker.isPlayer && this.stats) {
      this.stats.damageDealt = (this.stats.damageDealt || 0) + effectiveDmg;
    }
    if (this.controller) {
      const rumbleSlot = this.is2P() ? (target.isPlayer ? 0 : 1) : 0;
      this.controller.rumble(rumbleSlot, heavy ? 0.85 : 0.35, heavy ? 0.65 : 0.25, heavy ? 210 : 95);
    }
    const hypeBonus = this.toTheDeath ? 4 : 0;
    const frenzyHypeMult = this.crowdFrenzyTimer > 0 ? 2.0 : 1.0;
    attacker.hype = Math.min(100, attacker.hype + ((heavy ? 14 : 8) + hypeBonus) * frenzyHypeMult);
    target.hype = Math.min(100, target.hype + (6 + (this.toTheDeath ? 2 : 0)) * frenzyHypeMult);
    target.addMud(heavy ? 10 : 4);
    this._addCrowdHype(heavy ? 10 : 5);

    if (attacker.isPlayer) {
      this._registerPlayerCombo(moveName);
    } else {
      // Rival hit breaks player's active combo
      this.comboCount = 0;
      this.comboTimer = 0;
      this.elComboBadge.classList.add('hidden');
    }

    const knockDir = target.pos.clone().sub(attacker.pos).normalize();
    target.vel.x = knockDir.x * (heavy ? 5.2 : 2.8);
    target.vel.z = knockDir.z * (heavy ? 5.2 : 2.8);

    sfx.playHit(heavy);
    const hitPos = target.pos.clone().add(new THREE.Vector3(0, 1.15, 0));
    this.effects.spawnHitSparks(hitPos, heavy ? 0xfacc15 : 0xffffff, heavy ? 12 : 6);
    this._spawnDamagePopup(
      target.pos,
      heavy ? `💥 -${effectiveDmg}` : `-${effectiveDmg}`,
      heavy ? 'heavy' : 'hit'
    );
    if (heavy) {
      sfx.playMudSplash(0.9);
      this.effects.spawnMudSplash(target.pos, 14, 0.9);
      this.effects.addShake(0.22, 0.2);
    }

    if (target.hp <= 0) {
      if (this.isTraining) {
        target.hp = target.maxHp;
        this._spawnDamagePopup(target.pos, '🥋 DOJO HP REFILL!', 'catch');
        target.setState('knockdown', 1.2);
        return;
      }
      this._triggerFinishHer(
        attacker,
        target,
        this.toTheDeath
          ? `☠️ ${attacker.name} defeated ${target.name} TO THE DEATH in the mud pit!`
          : `${attacker.name} knocked ${target.name} out cold in the mud-catching pit!`
      );
      return;
    }

    if (knockdown || (heavy && target.hp < 40 && Math.random() < 0.45)) {
      target.setState('knockdown', 2.0);
      this.effects.spawnMudSplash(target.pos, 18, 1.1);
      if (attacker.isPlayer && !this.toTheDeath) {
        this.setCommentary(`${target.name} SPLASHES FACE-FIRST INTO THE MUD! RUSH IN & PRESS [E] TO PIN!`);
      }
    } else {
      target.setState('hitstun', heavy ? 0.38 : 0.24);
    }
  }

  _updateProjectiles(dt) {
    let showCatchHint = false;

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.vel.y -= 7.5 * dt;
      p.pos.addScaledVector(p.vel, dt);
      p.mesh.position.copy(p.pos);
      p.mesh.rotation.x += 9 * dt;
      p.mesh.rotation.y += 11 * dt;

      if (p.owner !== this.player && this.player.canAct()) {
        if (p.pos.distanceTo(this.player.pos) < 3.0) {
          showCatchHint = true;
          this.elCatchAlert.textContent = this.is2P() ? 'P1: PRESS [H] TO CATCH MUD!' : 'PRESS [L] TO CATCH MUD!';
        }
      } else if (this.is2P() && p.owner !== this.rival && this.rival.canAct()) {
        if (p.pos.distanceTo(this.rival.pos) < 3.0) {
          showCatchHint = true;
          this.elCatchAlert.textContent = 'P2: PRESS [L] TO CATCH MUD!';
        }
      }

      const targetCenter = p.target.pos.clone().add(new THREE.Vector3(0, 1.05, 0));
      if (p.pos.distanceTo(targetCenter) < 0.72 && p.target.invulnTimer <= 0 && !p.target.isDown()) {
        const dmg = p.superCharged ? 16 : 8;
        p.target.hp = Math.max(0, p.target.hp - dmg);
        this._addRoundScore(p.owner, p.superCharged ? 220 : 120, true);
        p.target.addMud(p.superCharged ? 26 : 16);
        p.target.mudBlindTimer = p.superCharged ? 2.4 : 1.5;
        p.owner.hype = Math.min(100, p.owner.hype + 10);

        sfx.playMudSplash(1.3);
        sfx.playLaughStinger(0.5);
        this.effects.spawnMudSplash(targetCenter, 24, 1.2);
        this.effects.addShake(0.2, 0.18);

        if (p.target.hp <= 0) {
          this.scene.remove(p.mesh);
          this.projectiles.splice(i, 1);
          this._triggerFinishHer(p.owner, p.target, `${p.owner.name} buried ${p.target.name} with a mud-catching KO!`);
          return;
        }

        p.target.setState(p.superCharged ? 'knockdown' : 'hitstun', p.superCharged ? 1.8 : 0.45);
        this.showCallout(p.superCharged ? 'SUPER MUD SPLAT!!' : 'MUD SPLAT!', 0.9);
        commentary.say('mud_splat', { actor: p.owner.name, target: p.target.name }, true);

        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
        continue;
      }

      if (p.pos.y <= RING_Y + 0.08 || p.life <= 0) {
        sfx.playMudSplash(0.5);
        this.effects.spawnMudSplash(p.pos, 10, 0.65);
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }

    this.elCatchAlert.classList.toggle('hidden', !(showCatchHint && this.mode === 'playing'));
  }

  _updateGrapple(dt) {
    if (!this.isHumanP2()) {
      const opp = this.currentOpponent;
      const diff = DIFFICULTY_PROFILES[this.difficulty] || DIFFICULTY_PROFILES.pro;
      this.grappleMeter -= (24 + opp.aiGrapplePower * 22) * diff.grappleMult * dt;
    }
    this.grappleTimer -= dt;

    this.elMashBar.style.width = `${THREE.MathUtils.clamp(this.grappleMeter, 0, 100)}%`;

    if (this.grappleMeter >= 100) {
      this._resolveGrapple(this.player, this.rival);
    } else if (this.grappleMeter <= 0) {
      this._resolveGrapple(this.rival, this.player);
    } else if (this.grappleTimer <= 0) {
      if (this.grappleMeter >= 50) this._resolveGrapple(this.player, this.rival);
      else this._resolveGrapple(this.rival, this.player);
    }
  }

  _updatePin(dt) {
    const ps = this.pinState;
    if (!ps) return;

    if (!ps.defender.isPlayer && !this.isHumanP2()) {
      const opp = this.currentOpponent;
      const diff = DIFFICULTY_PROFILES[this.difficulty] || DIFFICULTY_PROFILES.pro;
      const kickRate = (ps.defender.hp / ps.defender.maxHp) * (36 + opp.aiGrapplePower * 26) * diff.grappleMult;
      ps.escapeMeter += kickRate * dt;
    }

    const pct = Math.min(100, (ps.escapeMeter / ps.escapeThreshold) * 100);
    this.elMashBar.style.width = `${pct}%`;

    if (ps.escapeMeter >= ps.escapeThreshold) {
      this.mode = 'playing';
      this.pinState = null;
      this.elMashPrompt.classList.add('hidden');

      ps.defender.setState('idle', 0);
      ps.defender.invulnTimer = 0.9;
      ps.attacker.setState('hitstun', 0.45);
      const push = ps.attacker.pos.clone().sub(ps.defender.pos).normalize();
      ps.attacker.vel.set(push.x * 4.2, 0, push.z * 4.2);

      sfx.playMudSplash(1.1);
      sfx.playCrowdRoar(0.8);
      this.effects.spawnMudSplash(ps.defender.pos, 18, 1.0);
      this.showCallout(`KICK OUT AT ${Math.max(1, ps.count)}!!`, 1.15);
      commentary.say('pin_kickout', { actor: ps.attacker.name, target: ps.defender.name }, true);
      return;
    }

    ps.timer -= dt;
    if (ps.timer <= 0) {
      ps.count += 1;
      ps.timer = 0.92;
      sfx.playCountSlap(ps.count);
      this.effects.addShake(0.18, 0.14);
      this.effects.spawnRipple(ps.defender.pos.x, ps.defender.pos.z, 1.25);

      if (ps.count === 1) {
        this.showCallout('ONE!!', 0.85);
        this.setCommentary('REFEREE COUNTS ONE!!');
      } else if (ps.count === 2) {
        this.showCallout('TWO!!', 0.85);
        this.setCommentary('TWO!! SHE ALMOST HAD HER!!');
      } else if (ps.count >= 3) {
        this.pinState = null;
        this._endBoutRound(
          ps.attacker,
          ps.defender,
          '1-2-3 PINFALL VICTORY!',
          true
        );
      }
    }
  }

  _upgradeArenaGraphics() {
    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

    // 1. Upgrade MudPitSurface with rich dark wet chocolate-mud 1024x1024 PBR maps (now properly UV-mapped!)
    if (this.mudSurface) {
      const mudPBR = createWetMudPBR(maxAniso);
      this.mudNormalTex = mudPBR.normalMap;

      this.mudSurface.material = new THREE.MeshPhysicalMaterial({
        map: mudPBR.map,
        normalMap: mudPBR.normalMap,
        normalScale: new THREE.Vector2(1.45, 1.45),
        roughnessMap: mudPBR.roughnessMap,
        roughness: 1.0,
        metalness: 0.04,
        clearcoat: 0.95,
        clearcoatRoughness: 0.11,
        envMapIntensity: 1.05,
      });
    }

    // 1a. Crisp PPV Championship Ring Apron Skirt Banners on all 4 outer sides of the ring
    const apronTex = createApronBannerTexture(maxAniso);
    const apronMat = new THREE.MeshStandardMaterial({
      map: apronTex,
      roughness: 0.52,
      metalness: 0.14,
      envMapIntensity: 0.65,
    });
    const apronSideGeo = new THREE.PlaneGeometry(8.44, 0.94);
    const apronSides = [
      { pos: [0, 0.50, 4.225], rotY: 0 },
      { pos: [0, 0.50, -4.225], rotY: Math.PI },
      { pos: [4.225, 0.50, 0], rotY: Math.PI / 2 },
      { pos: [-4.225, 0.50, 0], rotY: -Math.PI / 2 },
    ];
    for (const s of apronSides) {
      const m = new THREE.Mesh(apronSideGeo, apronMat);
      m.position.set(...s.pos);
      m.rotation.y = s.rotY;
      m.receiveShadow = true;
      this.scene.add(m);
    }

    // 1a2. Organic wet mud splatter decals along the ring canvas rim so the pit blends naturally!
    const splatTex = createMudSplatterDecalTexture(maxAniso);
    const splatMat = new THREE.MeshPhysicalMaterial({
      map: splatTex,
      transparent: true,
      opacity: 0.88,
      roughness: 0.14,
      metalness: 0.04,
      clearcoat: 0.95,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const splatPositions = [
      [-3.55, 3.65, 1.05], [2.4, 3.62, 0.85], [-1.1, 3.68, 0.72], [3.55, 3.55, 1.1],
      [-3.62, -2.1, 0.92], [-3.65, 1.2, 0.88], [3.62, -1.6, 0.96], [3.65, 1.5, 0.82],
      [-2.2, -3.65, 0.95], [1.4, -3.62, 0.9], [3.4, -3.6, 1.05], [-3.4, -3.55, 1.0],
    ];
    const splatGeo = new THREE.PlaneGeometry(0.95, 0.95);
    splatGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < splatPositions.length; i++) {
      const [sx, sz, sc] = splatPositions[i];
      const sp = new THREE.Mesh(splatGeo, splatMat);
      sp.position.set(sx, 1.164, sz);
      sp.rotation.y = i * 1.17;
      sp.scale.setScalar(sc);
      this.scene.add(sp);
    }

    // 1b. Sleek Recessed PPV Neon Ring Apron Accent Rails (tucked on outer edge at y=0.98 — crisp glow, ZERO white-out!)
    this.arenaLedMats = [];
    const railSpan = 8.48;
    const railY = 0.985;
    const ledConfigs = [
      { pos: [0, railY, 4.24], size: [railSpan, 0.034, 0.036], color: 0xeab308 },
      { pos: [0, railY, -4.24], size: [railSpan, 0.034, 0.036], color: 0xeab308 },
      { pos: [-4.24, railY, 0], size: [0.036, 0.034, railSpan], color: 0xef2346 },
      { pos: [4.24, railY, 0], size: [0.036, 0.034, railSpan], color: 0x06d6f5 },
    ];
    for (const lc of ledConfigs) {
      const ledMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(lc.color).multiplyScalar(1.22),
        toneMapped: false,
      });
      const bar = new THREE.Mesh(new THREE.BoxGeometry(...lc.size), ledMat);
      bar.position.set(...lc.pos);
      this.scene.add(bar);
      this.arenaLedMats.push({ mat: ledMat, baseColor: new THREE.Color(lc.color) });
    }

    const cornerCoords = [
      [-3.92, -3.92, 0xef2346],
      [3.92, -3.92, 0x06d6f5],
      [-3.92, 3.92, 0xeab308],
      [3.92, 3.92, 0xeab308],
    ];
    for (const [cx, cz, col] of cornerCoords) {
      const capMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(col).multiplyScalar(1.38),
        toneMapped: false,
      });
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.125, 0.075, 18), capMat);
      cap.position.set(cx, 2.755, cz);
      this.scene.add(cap);
      this.arenaLedMats.push({ mat: capMat, baseColor: new THREE.Color(col) });
    }

    // 1b2. Phase 2 LEGO Style: Glossy 3D Brick-Built Studded Mud-Pit Perimeter & Corner Brick Towers!
    {
      const legoColors = [0xe11d48, 0xfacc15, 0x2563eb, 0x16a34a, 0xf97316];
      const legoMats = legoColors.map(
        (hex) =>
          new THREE.MeshPhysicalMaterial({
            color: hex,
            roughness: 0.14,
            metalness: 0.06,
            clearcoat: 1.0,
            clearcoatRoughness: 0.05,
            envMapIntensity: 1.35,
          })
      );
      const brickGeoX = new THREE.BoxGeometry(0.76, 0.22, 0.34);
      const brickGeoZ = new THREE.BoxGeometry(0.34, 0.22, 0.76);
      const studGeo = new THREE.CylinderGeometry(0.088, 0.088, 0.065, 14);
      const legoGroup = new THREE.Group();

      // Interlocked glossy LEGO bricks along all 4 sides of the ring rim (y=1.18)
      for (let i = 0; i < 10; i++) {
        const offset = -3.6 + i * 0.80;
        // Front & Back edges (along X)
        for (const [zPos, colShift] of [[4.06, 0], [-4.06, 2]]) {
          const mat = legoMats[(i + colShift) % legoMats.length];
          const b = new THREE.Mesh(brickGeoX, mat);
          b.position.set(offset, 1.18, zPos);
          b.castShadow = true;
          b.receiveShadow = true;
          legoGroup.add(b);
          for (const sx of [-0.19, 0.19]) {
            const st = new THREE.Mesh(studGeo, mat);
            st.position.set(offset + sx, 1.32, zPos);
            legoGroup.add(st);
          }
        }
        // Left & Right edges (along Z)
        for (const [xPos, colShift] of [[-4.06, 1], [4.06, 3]]) {
          const mat = legoMats[(i + colShift) % legoMats.length];
          const b = new THREE.Mesh(brickGeoZ, mat);
          b.position.set(xPos, 1.18, offset);
          b.castShadow = true;
          b.receiveShadow = true;
          legoGroup.add(b);
          for (const sz of [-0.19, 0.19]) {
            const st = new THREE.Mesh(studGeo, mat);
            st.position.set(xPos, 1.32, offset + sz);
            legoGroup.add(st);
          }
        }
      }

      // Stacked LEGO 2x2 Brick Corner Turnbuckle Towers wrapping all 4 corner posts!
      const towerBlockGeo = new THREE.BoxGeometry(0.46, 0.24, 0.46);
      const bigStudGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.08, 16);
      const towerCorners = [
        [-3.94, -3.94, 0],
        [3.94, -3.94, 2],
        [-3.94, 3.94, 1],
        [3.94, 3.94, 3],
      ];
      for (const [cx, cz, cIdx] of towerCorners) {
        for (let row = 0; row < 6; row++) {
          const mat = legoMats[(cIdx + row) % legoMats.length];
          const blk = new THREE.Mesh(towerBlockGeo, mat);
          blk.position.set(cx, 1.24 + row * 0.25, cz);
          blk.castShadow = true;
          legoGroup.add(blk);
        }
        // Top giant LEGO studs on each corner tower
        const capMat = legoMats[(cIdx + 1) % legoMats.length];
        for (const ox of [-0.11, 0.11]) {
          for (const oz of [-0.11, 0.11]) {
            const st = new THREE.Mesh(bigStudGeo, capMat);
            st.position.set(cx + ox, 2.65, cz + oz);
            legoGroup.add(st);
          }
        }
      }

      // Glossy brown LEGO baseplate studs peeking around the inner mud pit rim!
      const mudStudMat = new THREE.MeshPhysicalMaterial({
        color: 0x3b1f0d,
        roughness: 0.12,
        metalness: 0.04,
        clearcoat: 1.0,
      });
      const baseStudGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.04, 12);
      for (let i = -3; i <= 3; i++) {
        const pos = i * 0.95;
        for (const [sx, sz] of [[pos, 3.42], [pos, -3.42], [3.42, pos], [-3.42, pos]]) {
          const st = new THREE.Mesh(baseStudGeo, mudStudMat);
          st.position.set(sx, RING_Y + 0.025, sz);
          legoGroup.add(st);
        }
      }

      this.scene.add(legoGroup);
    }

    // 1c. Replace Lego blocks with packed, moody, animated 480-fan PPV Stadium Crowd & Steel Barricades!
    this.stadiumCrowd = buildStadiumCrowdAndBarricades(this.scene, maxAniso);

    // 2. Massive Live 3D Arena Titantron Jumbotron showcasing Fighter Portraits!
    this.titantronCanvas = document.createElement('canvas');
    this.titantronCanvas.width = 1024;
    this.titantronCanvas.height = 512;
    this.titantronTex = new THREE.CanvasTexture(this.titantronCanvas);
    this.titantronTex.colorSpace = THREE.SRGBColorSpace;
    this.titantronTex.anisotropy = maxAniso;
    this._imageCache = new Map();

    const jumboGroup = new THREE.Group();
    jumboGroup.position.set(0, 4.55, -9.6);

    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(11.9, 5.6, 0.45),
      new THREE.MeshStandardMaterial({ color: 0x0e0e16, roughness: 0.34, metalness: 0.85 })
    );
    const goldBorder = new THREE.Mesh(
      new THREE.BoxGeometry(11.46, 5.16, 0.48),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0xd97706).multiplyScalar(1.18), toneMapped: false })
    );
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(11.1, 4.85),
      new THREE.MeshBasicMaterial({ map: this.titantronTex })
    );
    screen.position.z = 0.26;
    jumboGroup.add(frame, goldBorder, screen);
    this.scene.add(jumboGroup);

    // 3. Subtle Angled Fresnel Volumetric Arena Spotlight Beams (framed cleanly at corners — never washing out fighters!)
    this.volBeams = [];
    const beamVert = `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `;
    const beamFrag = `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vec3 viewDir = normalize(vViewPos);
        float edge = pow(abs(dot(normalize(vNormalView), viewDir)), 2.2);
        float verticalFade = smoothstep(0.0, 0.5, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
        float alpha = edge * verticalFade * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `;
    const beamConfigs = [
      { pos: [-7.8, 7.2, -6.4], target: [-2.8, 1.2, -1.6], color: 0xff2244, opacity: 0.085 },
      { pos: [7.8, 7.2, -6.4], target: [2.8, 1.2, -1.6], color: 0x06d6f5, opacity: 0.085 },
      { pos: [-5.5, 8.6, -7.8], target: [-1.4, 1.2, -3.2], color: 0xfbbf24, opacity: 0.055 },
      { pos: [5.5, 8.6, -7.8], target: [1.4, 1.2, -3.2], color: 0xfbbf24, opacity: 0.055 },
    ];
    for (const cfg of beamConfigs) {
      const coneGeo = new THREE.ConeGeometry(2.4, 10.6, 28, 1, true);
      coneGeo.translate(0, -5.3, 0);
      const coneMat = new THREE.ShaderMaterial({
        vertexShader: beamVert,
        fragmentShader: beamFrag,
        uniforms: {
          uColor: { value: new THREE.Color(cfg.color) },
          uOpacity: { value: cfg.opacity },
        },
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const beam = new THREE.Mesh(coneGeo, coneMat);
      beam.position.set(...cfg.pos);
      beam.lookAt(...cfg.target);
      beam.rotateX(-Math.PI / 2);
      this.scene.add(beam);
      this.volBeams.push({ mesh: beam, baseRotZ: beam.rotation.z, speed: 0.34 + Math.random() * 0.3 });
    }

    // 3b. Subtle Floating Arena Haze Motes
    const moteCount = 120;
    const motePositions = new Float32Array(moteCount * 3);
    const moteColors = new Float32Array(moteCount * 3);
    const paletteCols = [new THREE.Color(0xffe6b3), new THREE.Color(0xff4265), new THREE.Color(0x28dcff)];
    for (let i = 0; i < moteCount; i++) {
      motePositions[i * 3] = (Math.random() - 0.5) * 15.0;
      motePositions[i * 3 + 1] = RING_Y + 0.8 + Math.random() * 6.5;
      motePositions[i * 3 + 2] = (Math.random() - 0.5) * 13.0;
      const col = paletteCols[i % paletteCols.length];
      moteColors[i * 3] = col.r;
      moteColors[i * 3 + 1] = col.g;
      moteColors[i * 3 + 2] = col.b;
    }
    const moteCanvas = document.createElement('canvas');
    moteCanvas.width = 32;
    moteCanvas.height = 32;
    const mctx = moteCanvas.getContext('2d');
    const mg = mctx.createRadialGradient(16, 16, 1, 16, 16, 15);
    mg.addColorStop(0, 'rgba(255,255,255,0.9)');
    mg.addColorStop(0.45, 'rgba(255,255,255,0.35)');
    mg.addColorStop(1, 'rgba(255,255,255,0)');
    mctx.fillStyle = mg;
    mctx.fillRect(0, 0, 32, 32);
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
    moteGeo.setAttribute('color', new THREE.BufferAttribute(moteColors, 3));
    const moteMat = new THREE.PointsMaterial({
      size: 0.13,
      map: new THREE.CanvasTexture(moteCanvas),
      vertexColors: true,
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.arenaMotes = new THREE.Points(moteGeo, moteMat);
    this.scene.add(this.arenaMotes);

    // 4. Twinkling Stadium Crowd Camera Flashes (HDR bloom-boosted!)
    this.crowdFlashes = [];
    const flashGeo = new THREE.PlaneGeometry(0.32, 0.32);
    for (let i = 0; i < 42; i++) {
      const ang = (i / 42) * Math.PI * 1.65 - Math.PI * 0.825 + Math.PI;
      const dist = 11.2 + Math.random() * 4.8;
      const baseCol = i % 5 === 0 ? 0xfde047 : 0xffffff;
      const mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(baseCol).multiplyScalar(1.85),
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      });
      const mesh = new THREE.Mesh(flashGeo, mat);
      mesh.position.set(Math.sin(ang) * dist, 1.5 + Math.random() * 4.6, Math.cos(ang) * dist);
      mesh.lookAt(0, 2.0, 0);
      this.scene.add(mesh);
      this.crowdFlashes.push({
        mat,
        phase: Math.random() * 20,
        period: 2.2 + Math.random() * 4.5,
      });
    }

    // Apply persisted Arena Theme immediately to newly created mud surface, LEDs & beams
    this._applyArenaTheme(this.arenaTheme, false);
  }

  _loadImageCached(url) {
    if (!this._imageCache) this._imageCache = new Map();
    if (this._imageCache.has(url)) return this._imageCache.get(url);
    const p = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = url;
    });
    this._imageCache.set(url, p);
    return p;
  }

  async _updateTitantron(left, right, subtitle = 'MUD-CATCHING CHAMPIONSHIP') {
    if (!this.titantronCanvas || !this.titantronTex) return;
    const [imgL, imgR] = await Promise.all([
      left?.portrait ? this._loadImageCached(left.portrait) : Promise.resolve(null),
      right?.portrait ? this._loadImageCached(right.portrait) : Promise.resolve(null),
    ]);

    const ctx = this.titantronCanvas.getContext('2d');
    const W = 1024;
    const H = 512;

    // Dramatic dark Attitude-Era stage gradient
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#1f0716');
    bg.addColorStop(0.5, '#0b0816');
    bg.addColorStop(1, '#081a28');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle diagonal neon beam accents
    ctx.save();
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(360, 0); ctx.lineTo(180, H); ctx.lineTo(0, H);
    ctx.fill();
    ctx.fillStyle = '#22d3ee';
    ctx.beginPath();
    ctx.moveTo(W, 0); ctx.lineTo(W - 360, 0); ctx.lineTo(W - 180, H); ctx.lineTo(W, H);
    ctx.fill();
    ctx.restore();

    // Draw Left & Right Nano Banana Portraits in framed glowing cards
    const drawPortrait = (img, x, y, size, borderCol, label) => {
      ctx.save();
      ctx.shadowColor = borderCol;
      ctx.shadowBlur = 24;
      ctx.fillStyle = '#120a1c';
      ctx.fillRect(x, y, size, size);
      if (img) {
        ctx.drawImage(img, x, y, size, size);
      }
      ctx.lineWidth = 7;
      ctx.strokeStyle = borderCol;
      ctx.strokeRect(x, y, size, size);
      ctx.restore();

      // Nameplate bar
      ctx.fillStyle = 'rgba(10, 6, 18, 0.88)';
      ctx.fillRect(x, y + size - 46, size, 46);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 26px Impact, Arial Black, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label || '', x + size / 2, y + size - 13);
    };

    drawPortrait(imgL, 52, 86, 360, '#fde047', left?.name || 'P1');
    drawPortrait(imgR, W - 52 - 360, 86, 360, '#c084fc', right?.name || 'CPU');

    // Top Championship Banner
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 0, W, 62);
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 34px Impact, Arial Black, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(subtitle.toUpperCase(), W / 2, 44);

    // Giant Glowing Center VS
    ctx.save();
    ctx.shadowColor = '#f59e0b';
    ctx.shadowBlur = 28;
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 88px Impact, Arial Black, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('VS', W / 2, 298);
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#991b1b';
    ctx.strokeText('VS', W / 2, 298);
    ctx.restore();

    this.titantronTex.needsUpdate = true;
  }

  _updateMudSurface(elapsed) {
    if (!this.mudSurface || !this.mudBaseY) return;
    const pos = this.mudSurface.geometry.attributes.position;
    const p1 = this.player?.pos;
    const p2 = this.rival?.pos;
    const p1Spd = this.player ? Math.min(1.6, 0.35 + Math.hypot(this.player.vel.x, this.player.vel.z) * 0.32) : 0;
    const p2Spd = this.rival ? Math.min(1.6, 0.35 + Math.hypot(this.rival.vel.x, this.rival.vel.z) * 0.32) : 0;

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      let wave =
        Math.sin(x * 2.1 + elapsed * 2.3) * Math.cos(z * 1.9 - elapsed * 1.7) * 0.02 +
        Math.sin((x + z) * 3.1 - elapsed * 2.9) * 0.008;

      if (p1) {
        const d1 = Math.hypot(x - p1.x, z - p1.z);
        if (d1 < 2.2) {
          wave += Math.sin(d1 * 7.5 - elapsed * 9.5) * Math.exp(-d1 * 1.35) * 0.036 * p1Spd;
        }
      }
      if (p2) {
        const d2 = Math.hypot(x - p2.x, z - p2.z);
        if (d2 < 2.2) {
          wave += Math.sin(d2 * 7.5 - elapsed * 9.5) * Math.exp(-d2 * 1.35) * 0.036 * p2Spd;
        }
      }

      pos.setY(i, this.mudBaseY[i] + wave);
    }
    pos.needsUpdate = true;
    this.mudSurface.geometry.computeVertexNormals();
    if (this.mudNormalTex) {
      this.mudNormalTex.offset.set(elapsed * 0.012, -elapsed * 0.009);
    }
  }

  _updateCamera(dt, elapsed) {
    // Keep front camera-facing ropes sleekly semi-transparent during combat so fighters are never occluded
    if (this.frontRopes && this.frontRopes.length) {
      const targetRopeAlpha = ['playing', 'grapple', 'pin', 'finish_her', 'fatality'].includes(this.mode) ? 0.26 : 0.82;
      for (const rm of this.frontRopes) {
        rm.opacity = THREE.MathUtils.lerp(rm.opacity, targetRopeAlpha, Math.min(1, dt * 6));
      }
    }

    if (this.mode === 'menu' || this.mode === 'bracket' || this.mode === 'trophy') {
      const ang = elapsed * 0.24;
      this.camera.position.set(Math.sin(ang) * 8.6, 4.4 + Math.sin(elapsed * 0.5) * 0.3, Math.cos(ang) * 8.6);
      this.camera.lookAt(0, 1.75, 0);
      return;
    }

    if (this.mode === 'vip_stage') {
      // Smooth glamorous front-arc camera framing both Champion & Mr. Golden Rose!
      const sway = Math.sin(elapsed * 0.55) * 1.65;
      const targetPos = new THREE.Vector3(sway, 3.0, 4.9);
      const targetLook = new THREE.Vector3(0.05, 1.88, 0.2);
      const k = Math.min(1, dt * 4.5);
      this.camera.position.lerp(targetPos, k);
      this.cameraLook.lerp(targetLook, k);
      this.camera.lookAt(this.cameraLook);
      return;
    }

    const mid = this.player.pos.clone().add(this.rival.pos).multiplyScalar(0.5);
    const sep = this.player.pos.distanceTo(this.rival.pos);

    // Heroic WWE-broadcast tighter camera framing (supports Broadcast, Ringside, Tactical & 3-2-1 Intro swoop!)
    let targetPos = new THREE.Vector3(mid.x * 0.52, 3.55 + sep * 0.16, 6.55 + sep * 0.44);
    let targetLook = new THREE.Vector3(mid.x * 0.72, 1.62, mid.z * 0.55);

    if (this._introCountdown > 0 && this.mode === 'playing') {
      const p = Math.min(1, this._introCountdown / 1.85);
      const ang = p * 1.15;
      targetPos.set(Math.sin(ang) * (7.2 + p * 2.8), 4.6 + p * 2.2, Math.cos(ang) * (7.2 + p * 2.6));
      targetLook.set(mid.x * 0.5, 1.75, mid.z * 0.4);
    } else if (this.cameraMode === 'ringside') {
      targetPos.set(mid.x * 0.65, 2.38 + sep * 0.08, 5.15 + sep * 0.36);
      targetLook.set(mid.x * 0.82, 1.72, mid.z * 0.65);
    } else if (this.cameraMode === 'tactical') {
      targetPos.set(mid.x * 0.4, 5.45 + sep * 0.2, 8.2 + sep * 0.48);
      targetLook.set(mid.x * 0.6, 1.35, mid.z * 0.45);
    }

    if (this.mode === 'pin' || this.mode === 'grapple') {
      targetPos.set(mid.x * 0.75 + 1.55, 2.95, mid.z + 4.75);
      targetLook.set(mid.x, 1.52, mid.z);
    } else if (this.mode === 'finish_her' && this.finishHerState) {
      const vic = this.finishHerState.loser;
      const a = elapsed * 0.9;
      targetPos.set(vic.pos.x + Math.sin(a) * 3.5, 2.45, vic.pos.z + Math.cos(a) * 3.5);
      targetLook.set(mid.x, 1.65, mid.z);
    } else if (this.mode === 'fatality' && this.fatalityState) {
      const f = this.fatalityState;
      const p = Math.min(1, f.timer / f.duration);
      const a = p * 2.2;
      const camY = p < 0.52 ? 2.3 + Math.sin(p * Math.PI) * 1.5 : 2.75;
      targetPos.set(f.loser.pos.x + Math.sin(a) * 3.85, camY, f.loser.pos.z + Math.cos(a) * 3.85);
      targetLook.set(f.loser.pos.x, p < 0.52 ? 2.25 : 1.55, f.loser.pos.z);
    } else if (this.mode === 'finished') {
      const win = this.player.state === 'victory' ? this.player : this.rival;
      const a = elapsed * 0.7;
      targetPos.set(win.pos.x + Math.sin(a) * 3.9, 2.85, win.pos.z + Math.cos(a) * 3.9);
      targetLook.set(win.pos.x, 1.95, win.pos.z);
    }

    const k = Math.min(1, dt * 5.0);
    this.camera.position.lerp(targetPos, k);
    this.cameraLook.lerp(targetLook, k);

    const shake = this.effects.getShakeOffset();
    this.camera.position.add(shake);
    this.camera.lookAt(this.cameraLook);

    const desiredFov = this._baseFov - this.effects.getFovOffset();
    if (Math.abs(this.camera.fov - desiredFov) > 0.05) {
      this.camera.fov = desiredFov;
      this.camera.updateProjectionMatrix();
    }
  }

  _spawnDamagePopup(worldPos, text, kind = 'hit') {
    if (!this.elDmgLayer || !worldPos) return;
    const el = document.createElement('div');
    el.className = `dmg-popup dmg-${kind}`;
    el.textContent = text;
    this.elDmgLayer.appendChild(el);
    this._dmgPopups.push({
      el,
      pos: worldPos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.45, 1.85, 0)),
      life: 0,
      maxLife: kind === 'special' || kind === 'parry' || kind === 'catch' ? 1.05 : 0.78,
    });
    if (this._dmgPopups.length > 18) {
      const old = this._dmgPopups.shift();
      old?.el?.remove();
    }
  }

  _clearDamagePopups() {
    for (const p of this._dmgPopups) p.el.remove();
    this._dmgPopups = [];
    if (this.elScreenVignette) {
      this.elScreenVignette.style.opacity = '0';
      this.elScreenVignette.classList.remove('is-danger', 'is-muddy');
    }
  }

  _updateDamagePopups(dt) {
    if (!this._dmgPopups.length) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    for (let i = this._dmgPopups.length - 1; i >= 0; i--) {
      const p = this._dmgPopups[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.el.remove();
        this._dmgPopups.splice(i, 1);
        continue;
      }
      const prog = p.life / p.maxLife;
      this._projVec.copy(p.pos);
      this._projVec.y += prog * 1.15;
      this._projVec.project(this.camera);
      const sx = (this._projVec.x * 0.5 + 0.5) * w;
      const sy = (-this._projVec.y * 0.5 + 0.5) * h;
      const scale = prog < 0.16 ? 0.75 + (prog / 0.16) * 0.45 : 1.15 - prog * 0.25;
      const alpha = prog > 0.65 ? Math.max(0, 1 - (prog - 0.65) / 0.35) : 1;
      p.el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%) scale(${scale.toFixed(2)})`;
      p.el.style.opacity = alpha.toFixed(2);
    }
  }

  _updateHud(dt = 0.016) {
    if (!this.player || !this.rival) return;
    const p1Pct = Math.max(0, Math.min(100, (this.player.hp / this.player.maxHp) * 100));
    const p2Pct = Math.max(0, Math.min(100, (this.rival.hp / this.rival.maxHp) * 100));

    if (this._p1HpTrail > p1Pct) {
      this._p1HpTrail = Math.max(p1Pct, this._p1HpTrail - dt * 34);
    } else {
      this._p1HpTrail = p1Pct;
    }
    if (this._p2HpTrail > p2Pct) {
      this._p2HpTrail = Math.max(p2Pct, this._p2HpTrail - dt * 34);
    } else {
      this._p2HpTrail = p2Pct;
    }

    this.elP1Hp.style.width = `${p1Pct}%`;
    this.elP1Hp.classList.toggle('is-low-hp', p1Pct > 0 && p1Pct <= 25);
    if (this.elP1HpTrail) this.elP1HpTrail.style.width = `${this._p1HpTrail}%`;

    this.elP1Hype.style.width = `${this.player.hype}%`;
    this.elP1Hype.classList.toggle('ready', this.player.hype >= 100);
    this.elP1HypeLabel.textContent = this.player.hype >= 100 ? '🔥 PRESS [E] FINISHER!' : `HYPE ${Math.round(this.player.hype)}%`;
    this.elP1Stam.style.width = `${this.player.stamina}%`;
    this.elP1Mud.textContent = `MUD ${Math.round(this.player.muddy)}%`;
    if (this.elP1Score) this.elP1Score.textContent = `${this.roundScore.p1} PTS`;

    this.elP2Hp.style.width = `${p2Pct}%`;
    this.elP2Hp.classList.toggle('is-low-hp', p2Pct > 0 && p2Pct <= 25);
    if (this.elP2HpTrail) this.elP2HpTrail.style.width = `${this._p2HpTrail}%`;

    this.elP2Hype.style.width = `${this.rival.hype}%`;
    this.elP2Hype.classList.toggle('ready', this.rival.hype >= 100);
    this.elP2HypeLabel.textContent =
      this.rival.hype >= 100
        ? (this.net && this.net.isGuest() ? '🔥 PRESS [E] FINISHER!' : this.is2P() ? '🔥 PRESS [P] FINISHER!' : '🔥 FINISHER READY!')
        : `HYPE ${Math.round(this.rival.hype)}%`;
    this.elP2Stam.style.width = `${this.rival.stamina}%`;
    this.elP2Mud.textContent = `MUD ${Math.round(this.rival.muddy)}%`;
    if (this.elP2Score) this.elP2Score.textContent = `${this.roundScore.p2} PTS`;

    // Best-of-3 LEGO stud round-win pips
    if (this.elP1Pip1) this.elP1Pip1.classList.toggle('won', this.roundWins.p1 >= 1);
    if (this.elP1Pip2) this.elP1Pip2.classList.toggle('won', this.roundWins.p1 >= 2);
    if (this.elP2Pip1) this.elP2Pip1.classList.toggle('won', this.roundWins.p2 >= 1);
    if (this.elP2Pip2) this.elP2Pip2.classList.toggle('won', this.roundWins.p2 >= 2);

    // Critical low-HP pulse & heavy mud screen-edge vignette
    if (this.elScreenVignette) {
      const inFight = ['playing', 'grapple', 'pin', 'finish_her'].includes(this.mode);
      const localF = this.net?.isGuest() ? this.rival : this.player;
      const localHpPct = (localF.hp / localF.maxHp) * 100;
      const isDanger = inFight && localHpPct > 0 && localHpPct <= 24;
      const isMuddy = inFight && localF.muddy >= 58;
      this.elScreenVignette.classList.toggle('is-danger', isDanger);
      this.elScreenVignette.classList.toggle('is-muddy', !isDanger && isMuddy);
      this.elScreenVignette.style.opacity = isDanger
        ? '0.88'
        : isMuddy
          ? String(Math.min(0.68, (localF.muddy - 48) / 70))
          : '0';
    }

    if (this.elCrowdHypeFill && this.elCrowdHypeLabel && this.elCrowdHypeWrap) {
      const isFrenzy = this.crowdFrenzyTimer > 0;
      const pct = isFrenzy ? Math.round((this.crowdFrenzyTimer / 10) * 100) : Math.round(this.crowdHype);
      this.elCrowdHypeFill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
      this.elCrowdHypeLabel.textContent = isFrenzy
        ? `⚡ FRENZY ${Math.ceil(this.crowdFrenzyTimer)}s!`
        : `🔥 CROWD ${pct}%`;
      this.elCrowdHypeWrap.classList.toggle('is-frenzy', isFrenzy);
    }

    if (this.isTraining) {
      this.elTimer.textContent = '🥋 ∞';
    } else if (this.toTheDeath) {
      this.elTimer.textContent = '☠️ ∞';
    } else {
      const secs = Math.max(0, Math.ceil(this.matchTimer));
      const mm = String(Math.floor(secs / 60)).padStart(2, '0');
      const ss = String(secs % 60).padStart(2, '0');
      this.elTimer.textContent = `${mm}:${ss}`;
    }
  }

  _onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, this._maxDpr);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setPixelRatio(dpr);
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.setSize(w, h);
    }
  }

  // ===== v2.4 Survival Gauntlet, Dynamic Arena Hazards, Power-Ups, Slow-Mo & Grade =====

  _pickNextSurvivalOpponent() {
    const playerFighter = ROSTER[this.selectedPlayerIdx];
    let pool = ROSTER.filter(
      (f) => f.id !== playerFighter.id && !this._survivalUsedIds.includes(f.id)
    );
    if (pool.length === 0) {
      this._survivalUsedIds = [];
      pool = ROSTER.filter((f) => f.id !== playerFighter.id);
    }
    const chosen = pool[Math.floor(Math.random() * pool.length)] || ROSTER[(this.selectedPlayerIdx + 1) % ROSTER.length];
    this._survivalUsedIds.push(chosen.id);
    return chosen;
  }

  _startSurvivalGauntlet() {
    this.gameMode = 'survival';
    this.twoPlayer = false;
    this.survivalWave = 0;
    this.survivalScore = 0;
    this._survivalUsedIds = [];
    const opp = this._pickNextSurvivalOpponent();
    this.startMatch(ROSTER[this.selectedPlayerIdx], opp, '🔥 SURVIVAL WAVE 1');
  }

  _advanceSurvivalWave() {
    const prevHp = this.player ? this.player.hp : ROSTER[this.selectedPlayerIdx].maxHp;
    const prevMaxHp = this.player ? this.player.maxHp : ROSTER[this.selectedPlayerIdx].maxHp;
    const prevHype = this.player ? this.player.hype : 0;
    const prevMud = this.player ? this.player.muddy : 0;

    const opp = this._pickNextSurvivalOpponent();
    const waveNum = this.survivalWave + 1;
    const hpBoost = Math.min(1.5, 1 + this.survivalWave * 0.06);
    const scaledOpp = {
      ...opp,
      maxHp: Math.round(opp.maxHp * hpBoost),
    };

    this.startMatch(ROSTER[this.selectedPlayerIdx], scaledOpp, `🔥 SURVIVAL WAVE ${waveNum}`);
    // Carry over player HP (+35% recovery), +25% Hype, and partial mud rinse!
    this.player.hp = Math.min(prevMaxHp, Math.max(Math.round(prevMaxHp * 0.35), Math.round(prevHp + prevMaxHp * 0.35)));
    this.player.hype = Math.min(100, prevHype + 25);
    this.player.muddy = Math.max(0, prevMud - 35);
    this._p1HpTrail = (this.player.hp / this.player.maxHp) * 100;
    this.showCallout(`🔥 WAVE ${waveNum}: ${opp.name.toUpperCase()} ENTERS THE PIT!`, 2.0);
  }

  _triggerSlowMo(duration = 0.45, scale = 0.32) {
    if (this.net && this.net.isActive()) return;
    if (duration > this._slowMoTimer || scale < this._slowMoScale) {
      this._slowMoTimer = Math.max(this._slowMoTimer, duration);
      this._slowMoScale = Math.min(this._slowMoScale, scale);
    }
  }

  _computeMatchGrade(playerWon, wasFatality) {
    let score = playerWon ? 55 : 15;
    const hpRatio = this.player ? this.player.hp / Math.max(1, this.player.maxHp) : 0;
    score += Math.round(hpRatio * 22);
    score += Math.min(18, (this.stats?.maxCombo || 0) * 3);
    score += Math.min(15, (this.stats?.slams || 0) * 5);
    score += Math.min(15, (this.stats?.mudCatches || 0) * 6);
    score += Math.min(12, (this.stats?.parries || 0) * 6);
    if (wasFatality) score += 14;
    if (this.gameMode === 'survival') score += Math.min(25, this.survivalWave * 5);

    if (score >= 105) return { letter: 'S+', cls: 'grade-splus' };
    if (score >= 88) return { letter: 'S', cls: 'grade-s' };
    if (score >= 70) return { letter: 'A', cls: 'grade-a' };
    if (score >= 48) return { letter: 'B', cls: 'grade-b' };
    return { letter: 'C', cls: 'grade-c' };
  }

  _clearArenaHazardsAndPickups() {
    if (this._arenaHazard) {
      if (this._arenaHazard.group) this.scene.remove(this._arenaHazard.group);
      this._arenaHazard = null;
    }
    if (this._arenaPickup) {
      if (this._arenaPickup.group) this.scene.remove(this._arenaPickup.group);
      this._arenaPickup = null;
    }
    if (this.elHazardAlert) {
      this.elHazardAlert.classList.add('hidden');
      this.elHazardAlert.classList.remove('is-buff');
    }
  }

  _spawnArenaHazard() {
    const theme = this.arenaTheme || 'midnight';
    const angle = Math.random() * Math.PI * 2;
    const dist = 0.5 + Math.random() * (PIT_LIMIT * 0.56);
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;

    const specs = {
      midnight: {
        kind: 'pyro',
        label: '🎆 PYRO SPARK BLAST INCOMING!',
        color: 0xfacc15,
        isBuff: false,
        radius: 1.25,
      },
      bayou: {
        kind: 'geyser',
        label: '🧪 TOXIC MUD GEYSER BUBBLING!',
        color: 0x22c55e,
        isBuff: false,
        radius: 1.32,
      },
      blood_moon: {
        kind: 'meteor',
        label: '🩸 BLOOD EMBER METEOR INCOMING!',
        color: 0xff1e3c,
        isBuff: false,
        radius: 1.3,
      },
      royal_gold: {
        kind: 'spotlight',
        label: '👑 ROYAL GOLD HYPE SPOTLIGHT — STEP IN!',
        color: 0xfde047,
        isBuff: true,
        radius: 1.35,
      },
      cyber_neon: {
        kind: 'emp',
        label: '⚡ CYBER EMP SHOCKWAVE CHARGING!',
        color: 0x22d3ee,
        isBuff: false,
        radius: 1.32,
      },
      inferno_cage: {
        kind: 'lava',
        label: '🔥 MOLTEN LAVA ERUPTION INCOMING!',
        color: 0xf97316,
        isBuff: false,
        radius: 1.34,
      },
    };
    const spec = specs[theme] || specs.midnight;

    const group = new THREE.Group();
    group.position.set(x, RING_Y + 0.04, z);

    const ringGeo = new THREE.RingGeometry(spec.radius * 0.72, spec.radius, 32);
    const ringMat = new THREE.MeshBasicMaterial({
      color: spec.color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    group.add(ring);

    const innerGeo = new THREE.CircleGeometry(spec.radius * 0.72, 28);
    const innerMat = new THREE.MeshBasicMaterial({
      color: spec.color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const inner = new THREE.Mesh(innerGeo, innerMat);
    inner.rotation.x = -Math.PI / 2;
    group.add(inner);

    const pillarGeo = new THREE.CylinderGeometry(spec.radius * 0.22, spec.radius * 0.55, 2.6, 16, 1, true);
    const pillarMat = new THREE.MeshBasicMaterial({
      color: spec.color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const pillar = new THREE.Mesh(pillarGeo, pillarMat);
    pillar.position.y = 1.3;
    group.add(pillar);

    this.scene.add(group);
    this._arenaHazard = {
      ...spec,
      x,
      z,
      group,
      ring,
      inner,
      pillar,
      timer: 1.9,
      maxTimer: 1.9,
    };

    if (this.elHazardAlert) {
      this.elHazardAlert.textContent = spec.label;
      this.elHazardAlert.classList.toggle('is-buff', spec.isBuff);
      this.elHazardAlert.classList.remove('hidden');
    }
  }

  _spawnArenaPickup() {
    const roll = Math.random();
    const spec =
      roll < 0.38
        ? { kind: 'hype', label: '⚡ HYPE ORB +35%', color: 0x38bdf8, popup: '⚡ +35 HYPE!', popupKind: 'parry' }
        : roll < 0.72
          ? { kind: 'heal', label: '🌹 ROSE MEDKIT +22 HP', color: 0x4ade80, popup: '❤️ +22 HP!', popupKind: 'catch' }
          : { kind: 'rage', label: '🔥 RAGE BELT (+35% DMG!)', color: 0xfacc15, popup: '🔥 RAGE MODE 8s!', popupKind: 'special' };

    const angle = Math.random() * Math.PI * 2;
    const dist = 0.6 + Math.random() * (PIT_LIMIT * 0.58);
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;

    const group = new THREE.Group();
    group.position.set(x, RING_Y + 0.62, z);

    const orbGeo = new THREE.OctahedronGeometry(0.24, 0);
    const orbMat = new THREE.MeshStandardMaterial({
      color: spec.color,
      emissive: spec.color,
      emissiveIntensity: 1.25,
      roughness: 0.18,
      metalness: 0.6,
    });
    const orb = new THREE.Mesh(orbGeo, orbMat);
    group.add(orb);

    const haloGeo = new THREE.RingGeometry(0.32, 0.48, 24);
    const haloMat = new THREE.MeshBasicMaterial({
      color: spec.color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const halo = new THREE.Mesh(haloGeo, haloMat);
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = -0.56;
    group.add(halo);

    this.scene.add(group);
    this._arenaPickup = {
      ...spec,
      x,
      z,
      group,
      orb,
      halo,
      ttl: 11.5,
    };
  }

  _updateArenaHazardsAndPickups(dt, elapsed) {
    // Tick Rage Belt timers
    if (this._rageTimers.p1 > 0) this._rageTimers.p1 = Math.max(0, this._rageTimers.p1 - dt);
    if (this._rageTimers.p2 > 0) this._rageTimers.p2 = Math.max(0, this._rageTimers.p2 - dt);

    if (!this.arenaHazards || (this.net && this.net.isActive()) || this.mode !== 'playing') {
      return;
    }

    // 1. Arena Hazards
    if (!this._arenaHazard) {
      this._hazardCooldown -= dt;
      if (this._hazardCooldown <= 0) {
        this._spawnArenaHazard();
      }
    } else {
      const hz = this._arenaHazard;
      hz.timer -= dt;
      const pct = Math.max(0, 1 - hz.timer / hz.maxTimer);
      const pulse = 0.85 + Math.sin(elapsed * 22) * 0.15;
      hz.ring.scale.setScalar(0.95 + pct * 0.1);
      hz.ring.material.opacity = (0.55 + pct * 0.45) * pulse;
      hz.inner.scale.setScalar(0.15 + pct * 0.85);
      hz.pillar.rotation.y += dt * 3.5;

      if (hz.timer <= 0) {
        const origin = new THREE.Vector3(hz.x, RING_Y + 0.1, hz.z);
        this.effects.spawnHitSparks(origin.clone().add(new THREE.Vector3(0, 0.9, 0)), hz.color, 26);
        this.effects.spawnMudSplash(origin, hz.kind === 'geyser' ? 30 : 18, hz.kind === 'geyser' ? 1.45 : 1.0);
        this.effects.addShake(hz.isBuff ? 0.12 : 0.34, hz.isBuff ? 0.12 : 0.28);
        if (hz.isBuff) sfx.playCrowdRoar(0.7);
        else sfx.playHit(true);

        for (const f of [this.player, this.rival]) {
          if (!f) continue;
          const dist = Math.hypot(f.pos.x - hz.x, f.pos.z - hz.z);
          if (dist <= hz.radius + 0.35) {
            if (hz.isBuff) {
              f.hype = Math.min(100, f.hype + 35);
              f.hp = Math.min(f.maxHp, f.hp + 14);
              this._spawnDamagePopup(f.pos, '👑 +35 HYPE · +14 HP!', 'special');
              if (f.isPlayer) this.showCallout('👑 ROYAL VIP SPOTLIGHT BOOST!', 1.2);
            } else if (f.invulnTimer <= 0) {
              const dmg =
                hz.kind === 'meteor' ? 18 :
                hz.kind === 'lava' ? 17 :
                hz.kind === 'pyro' ? 14 :
                hz.kind === 'emp' ? 12 : 10;
              f.hp = this.toTheDeath ? Math.max(0, f.hp - dmg) : Math.max(1, f.hp - dmg);
              const awayX = f.pos.x - hz.x || (Math.random() - 0.5);
              const awayZ = f.pos.z - hz.z || (Math.random() - 0.5);
              const len = Math.hypot(awayX, awayZ) || 1;
              f.vel.x = (awayX / len) * 5.2;
              f.vel.z = (awayZ / len) * 5.2;
              if (hz.kind === 'geyser') {
                f.addMud(35);
                f.setState('hitstun', 0.7);
                this._spawnDamagePopup(f.pos, `🧪 TOXIC -${dmg}`, 'heavy');
              } else if (hz.kind === 'emp') {
                f.hype = Math.max(0, f.hype - 22);
                f.setState('hitstun', 0.85);
                this._spawnDamagePopup(f.pos, `⚡ EMP -${dmg}`, 'parry');
              } else if (hz.kind === 'lava') {
                f.setState('knockdown', 1.35);
                this._spawnDamagePopup(f.pos, `🔥 LAVA -${dmg}`, 'heavy');
              } else {
                f.setState('knockdown', 1.25);
                this._spawnDamagePopup(f.pos, `🌋 -${dmg}`, 'heavy');
              }
              if (this.toTheDeath && f.hp <= 0) {
                const other = f === this.player ? this.rival : this.player;
                this._triggerFinishHer(other, f, `🌋 ${f.name} was obliterated by the Arena Hazard!`);
              }
            }
          }
        }

        if (this.stats) this.stats.hazardsTriggered = (this.stats.hazardsTriggered || 0) + 1;
        this.scene.remove(hz.group);
        this._arenaHazard = null;
        this._hazardCooldown = 12.5 + Math.random() * 5.5;
        if (this.elHazardAlert) {
          this.elHazardAlert.classList.add('hidden');
          this.elHazardAlert.classList.remove('is-buff');
        }
      }
    }

    // 2. Glowing Power-Up Drops
    if (!this._arenaPickup) {
      this._pickupCooldown -= dt;
      if (this._pickupCooldown <= 0) {
        this._spawnArenaPickup();
      }
    } else {
      const pk = this._arenaPickup;
      pk.ttl -= dt;
      pk.orb.rotation.y += dt * 2.8;
      pk.orb.rotation.x += dt * 1.4;
      pk.orb.position.y = Math.sin(elapsed * 4.5) * 0.1;
      pk.halo.scale.setScalar(0.92 + Math.sin(elapsed * 6) * 0.1);

      let collectedBy = null;
      for (const f of [this.player, this.rival]) {
        if (!f) continue;
        if (Math.hypot(f.pos.x - pk.x, f.pos.z - pk.z) <= 0.85) {
          collectedBy = f;
          break;
        }
      }

      if (collectedBy) {
        if (pk.kind === 'hype') {
          collectedBy.hype = Math.min(100, collectedBy.hype + 35);
        } else if (pk.kind === 'heal') {
          collectedBy.hp = Math.min(collectedBy.maxHp, collectedBy.hp + 22);
        } else if (pk.kind === 'rage') {
          if (collectedBy.isPlayer) this._rageTimers.p1 = 8.0;
          else this._rageTimers.p2 = 8.0;
        }
        sfx.playParry(true);
        this.effects.spawnHitSparks(collectedBy.pos.clone().add(new THREE.Vector3(0, 1.3, 0)), pk.color, 18);
        this._spawnDamagePopup(collectedBy.pos, pk.popup, pk.popupKind);
        if (collectedBy.isPlayer) {
          if (this.stats) this.stats.pickupsCollected = (this.stats.pickupsCollected || 0) + 1;
          this.showCallout(pk.label, 1.25);
        }
        this.scene.remove(pk.group);
        this._arenaPickup = null;
        this._pickupCooldown = 15 + Math.random() * 6;
      } else if (pk.ttl <= 0) {
        this.scene.remove(pk.group);
        this._arenaPickup = null;
        this._pickupCooldown = 14 + Math.random() * 5;
      }
    }
  }

  _applyCameraMode(modeId, persist = true) {
    const found = CAMERA_MODES.find((c) => c.id === modeId) || CAMERA_MODES[0];
    this.cameraMode = found.id;
    if (this.elCamHudBtn) this.elCamHudBtn.textContent = `🎥 ${found.label}`;
    if (this.elPauseCamBtn) this.elPauseCamBtn.textContent = `🎥 CAM: ${found.label}`;
    if (persist) this._persist(false);
  }

  _cycleCameraMode() {
    const idx = (CAMERA_MODES.findIndex((c) => c.id === this.cameraMode) + 1) % CAMERA_MODES.length;
    this._applyCameraMode(CAMERA_MODES[idx].id, true);
    this._showToast(`🎥 CAMERA: ${CAMERA_MODES[idx].label}`);
  }

  _addCrowdHype(amount) {
    if (this.mode !== 'playing' || this.isTraining) return;
    if (this.crowdFrenzyTimer > 0) return;
    this.crowdHype = Math.min(100, this.crowdHype + amount);
    if (this.crowdHype >= 100) {
      this.crowdHype = 0;
      this.crowdFrenzyTimer = 10.0;
      sfx.playCrowdRoar(1.4);
      this.effects.addShake(0.24, 0.22);
      this.showCallout('⚡ CROWD FRENZY!! 2× HYPE & SPEED! ⚡', 1.8);
    }
  }

  _startPracticeDojo() {
    this.gameMode = 'face_to_face';
    this.twoPlayer = false;
    this.dojoDummyMode = 'standing';
    this._dojoTimer = 1.4;
    let oppIdx = this.selectedRivalIdx;
    if (oppIdx === this.selectedPlayerIdx) oppIdx = (this.selectedPlayerIdx + 1) % ROSTER.length;
    this.startMatch(ROSTER[this.selectedPlayerIdx], ROSTER[oppIdx], '🥋 PRACTICE DOJO');
    if (this.player) this.player.hype = 100;
    this.showCallout('🥋 PRACTICE DOJO — INFINITE HP & HYPE!', 2.0);
  }

  _updateDojoMode(dt) {
    if (!this.player || !this.rival) return;
    // Keep Player Hype full & auto-refill HP when dummy isn't mid-hitstun
    this.player.hype = 100;
    if (this.player.hp < this.player.maxHp) {
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + dt * 16);
    }
    if (this.rival.state === 'idle' || this.rival.state === 'move') {
      this._dojoIdleHeal += dt;
      if (this._dojoIdleHeal > 2.0 && this.rival.hp < this.rival.maxHp) {
        this.rival.hp = Math.min(this.rival.maxHp, this.rival.hp + dt * 35);
      }
    } else {
      this._dojoIdleHeal = 0;
    }

    if (this.dojoDummyMode === 'spar') {
      this._updateAI(dt);
      return;
    }
    if (!this.rival.canAct()) return;

    this._faceTarget(this.rival, this.player);
    if (this.dojoDummyMode === 'standing') {
      this.rival.state = 'idle';
      return;
    }

    this._dojoTimer -= dt;
    if (this.dojoDummyMode === 'mud_throw') {
      if (this._dojoTimer <= 0) {
        this._dojoTimer = 2.4;
        this._doMudAction(this.rival, this.player);
      }
    } else if (this.dojoDummyMode === 'attack') {
      const dist = this.rival.pos.distanceTo(this.player.pos);
      if (dist > 1.38) {
        const dir = this.player.pos.clone().sub(this.rival.pos).normalize();
        this.rival.vel.x += dir.x * 13 * dt;
        this.rival.vel.z += dir.z * 13 * dt;
        this.rival.state = 'move';
      } else if (this._dojoTimer <= 0) {
        this._dojoTimer = 1.65;
        this._doStrike(this.rival, this.player);
      }
    }
  }

  animate = () => {
    requestAnimationFrame(this.animate);
    if (document.hidden) {
      this.clock.getDelta();
      return;
    }
    this._frameCount += 1;
    const rawDt = Math.min(this.clock.getDelta(), 0.05);
    let dt = rawDt;
    if (this._slowMoTimer > 0) {
      this._slowMoTimer = Math.max(0, this._slowMoTimer - rawDt);
      dt = rawDt * this._slowMoScale;
      if (this._slowMoTimer === 0) this._slowMoScale = 1;
    }
    const elapsed = this.clock.elapsedTime;

    if (this.calloutTimer > 0) {
      this.calloutTimer -= dt;
      if (this.calloutTimer <= 0) {
        this.elCallout.classList.remove('show');
      }
    }

    if (this.beltObj) {
      this.beltObj.rotation.y = elapsed * 1.1;
      this.beltObj.position.y += Math.sin(elapsed * 2.5) * 0.0025;
    }

    if (this._frameCount % 2 === 0) {
      this._updateMudSurface(elapsed);
    }
    this.vipAward.update(dt);

    // Subtle volumetric arena beam sway, drifting haze motes, pulsing ring LEDs & camera flashes
    if (this.volBeams) {
      for (const b of this.volBeams) {
        b.mesh.rotation.z = b.baseRotZ + Math.sin(elapsed * b.speed) * 0.065;
      }
    }
    if (this.arenaMotes) {
      const speedMult = this.arenaTheme === 'inferno_cage' || this.arenaTheme === 'blood_moon' ? 2.2 : 1.0;
      this.arenaMotes.rotation.y = elapsed * 0.03 * speedMult;
      this.arenaMotes.position.y = Math.sin(elapsed * 0.6 * speedMult) * 0.32;
    }
    if (this.arenaLedMats) {
      const isBlood = this.mode === 'finish_her' || this.mode === 'fatality';
      const isFrenzy = this.crowdFrenzyTimer > 0;
      const pulse = 1.25 + Math.sin(elapsed * (isBlood ? 10 : isFrenzy ? 9 : 3.2)) * 0.28;
      for (let i = 0; i < this.arenaLedMats.length; i++) {
        const entry = this.arenaLedMats[i];
        if (isBlood) {
          entry.mat.color.setHex(0xff1e3c).multiplyScalar(pulse * 1.4);
        } else if (isFrenzy) {
          const hue = (elapsed * 0.55 + i * 0.25) % 1;
          entry.mat.color.setHSL(hue, 0.95, 0.56).multiplyScalar(pulse * 1.35);
        } else {
          entry.mat.color.copy(entry.baseColor).multiplyScalar(pulse);
        }
      }
    }
    if (this.stadiumCrowd) {
      const maxHype = this.player && this.rival ? Math.max(this.player.hype, this.rival.hype) / 100 : 0;
      const excite = Math.min(1, maxHype * 0.7 + (this.comboCount >= 2 ? 0.35 : 0) + this.effects.getHitFlash() * 0.5);
      this.stadiumCrowd.update(elapsed, excite);
    }
    if (this.crowdFlashes) {
      const flashMult = this.crowdFrenzyTimer > 0 ? 2.4 : 1.0;
      for (const f of this.crowdFlashes) {
        const cycle = (elapsed * flashMult + f.phase) % f.period;
        f.mat.opacity = cycle < 0.12 ? (1 - cycle / 0.12) * 0.95 : 0;
      }
    }

    if (this._boingFlashTimer > 0) {
      this._boingFlashTimer = Math.max(0, this._boingFlashTimer - rawDt);
      if (this._boingFlashTimer === 0 && this.elBoingFlash) {
        this.elBoingFlash.classList.remove('show');
        this.elBoingFlash.classList.add('hidden');
      }
    }

    const inCombat = ['playing', 'grapple', 'pin', 'finish_her', 'fatality'].includes(this.mode);
    if (this.controller) {
      this.controller.poll();
      this._updateControllerHint();
      if (this.elVirtualGamepad) {
        const showVpad = Boolean(
          this.controller.virtualEnabled &&
          inCombat &&
          !(this._isMobile && this.controller.hasHardwarePad())
        );
        this.elVirtualGamepad.classList.toggle('hidden', !showVpad);
      }
    }
    const hitStopped = inCombat && this.effects.consumeHitStop(dt);

    if (this.net && this.net.isGuest() && this.mode === 'round_over') {
      // Guest waits for the Host's 'round_start' instead of advancing rounds locally
      this._interpolateGuest(dt);
    } else if (this.net && this.net.isGuest() && inCombat) {
      // Guest streams local WASD/Block inputs to Host and smoothly interpolates authoritative state!
      this._sendGuestLiveInput(dt);
      this._interpolateGuest(dt);
    } else if (!hitStopped) {
      if (this.mode === 'playing') {
        if (this._introCountdown > 0) {
          this._introCountdown = Math.max(0, this._introCountdown - rawDt);
          const num = Math.ceil((this._introCountdown / 1.85) * 3);
          if (num > 0 && num !== this._introLastNum) {
            this._introLastNum = num;
            this.showCallout(num === 3 ? '🔥 3...' : num === 2 ? '🔥 2...' : '🔥 1...', 0.55);
          }
          if (this._introCountdown === 0) {
            sfx.playBell(1);
            this.showCallout('🔔 MUD-SLAM!!', 0.95);
          }
        } else {
          if (this.crowdFrenzyTimer > 0) {
            this.crowdFrenzyTimer = Math.max(0, this.crowdFrenzyTimer - dt);
          } else if (this.crowdHype > 0) {
            this.crowdHype = Math.max(0, this.crowdHype - dt * 1.4);
          }
          if (this.comboTimer > 0) {
            this.comboTimer = Math.max(0, this.comboTimer - dt);
            if (this.comboTimer === 0) {
              this.comboCount = 0;
              this.elComboBadge.classList.add('hidden');
            }
          }
          if (!this.toTheDeath && !this.isTraining) {
            this.matchTimer = Math.max(0, this.matchTimer - dt);
            if (this.matchTimer <= 0) {
              const p1WinsRound =
                this.roundScore.p1 !== this.roundScore.p2
                  ? this.roundScore.p1 > this.roundScore.p2
                  : this.player.hp / this.player.maxHp >= this.rival.hp / this.rival.maxHp;
              const winner = p1WinsRound ? this.player : this.rival;
              const loser = winner === this.player ? this.rival : this.player;
              this._endBoutRound(
                winner,
                loser,
                `SCORING DECISION (${this.roundScore.p1} - ${this.roundScore.p2} PTS)`,
                false
              );
            }
          }
          this._updatePlayerInput(dt);
          if (this.isTraining) {
            this._updateDojoMode(dt);
          } else if (this.net && this.net.isHost()) {
            this._updateRemotePlayer2Input(dt);
          } else if (this.is2P()) {
            this._updatePlayer2Input(dt);
          } else {
            this._updateAI(dt);
          }
          this._updateFighterPhysics(this.player, this.rival, dt);
          this._updateFighterPhysics(this.rival, this.player, dt);
          this._updateProjectiles(dt);
          this._updateArenaHazardsAndPickups(dt, elapsed);
          commentary.update(dt, true, { p1: this.player.name, p2: this.rival.name });
        }
      } else if (this.mode === 'grapple') {
        this._updateGrapple(dt);
      } else if (this.mode === 'pin') {
        this._updatePin(dt);
      } else if (this.mode === 'finish_her') {
        this._updateFinishHer(dt);
      } else if (this.mode === 'fatality') {
        this._updateFatality(dt);
      } else if (this.mode === 'round_over') {
        this.roundOverTimer -= rawDt;
        if (this.roundOverTimer <= 0) {
          this.boutRound = Math.min(3, this.boutRound + 1);
          this._startBoutRound();
        }
      }
    }

    if (this.net && this.net.isHost() && inCombat) {
      this._netSendAccum += dt;
      if (this._netSendAccum >= 1 / 30) {
        this._netSendAccum = 0;
        this._sendOnlineStateSnapshot();
      }
    }

    const isPaused = this.mode === 'moves_pause' || this.mode === 'pause';
    if (this.player && this.rival && !isPaused) {
      if (!hitStopped) {
        this.player.updateAnimation(dt);
        this.rival.updateAnimation(dt);
      }
      if (!['menu', 'bracket', 'trophy', 'vip_stage'].includes(this.mode)) {
        this._updateHud(dt);
      }
    }

    if (!isPaused) {
      this.effects.update(dt, this.camera);
      this._updateDamagePopups(dt);
    }
    if (this.showFps && this.elFpsBadge) {
      this._fpsFrames += 1;
      const nowMs = performance.now();
      if (nowMs - this._fpsLast >= 450) {
        const fps = Math.round((this._fpsFrames * 1000) / (nowMs - this._fpsLast));
        this.elFpsBadge.textContent = `${fps} FPS`;
        this._fpsFrames = 0;
        this._fpsLast = nowMs;
      }
    }
    if (this.gradePass) {
      this.gradePass.uniforms.uHitFlash.value = this.effects.getHitFlash();
    }
    this._updateCamera(dt, elapsed);
    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  };
}

new MudCatchingGame();
