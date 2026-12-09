// Persistent Career, Tournament & Awards Save System for Mud-Catching Championship

const SAVE_KEY = 'mud_catching_championship_save_v1';

export const AWARD_CATALOG = [
  {
    id: 'vip_gentleman',
    icon: '🌹',
    badge: 'TOURNAMENT GRAND PRIZE',
    title: 'MR. GOLDEN ROSE — VIP GENTLEMAN AWARD',
    subtitle: 'Classy Tuxedo Bow-Tie, Cuffs & A Dozen Golden Roses',
    desc: 'Awarded exclusively to the Undisputed 8-Fighter Mud-Catching Tournament Champion! Unlocks the live 3D VIP Gentleman Celebration Dance in the arena.',
    featured: true,
  },
  {
    id: 'first_win',
    icon: '🥇',
    badge: 'CAREER MILESTONE',
    title: 'FIRST BLOOD IN THE MUD',
    subtitle: 'Win Your First Mud-Catching Bout',
    desc: 'Score your very first victory in the glossy mud-catching pit.',
  },
  {
    id: 'mud_catcher_pro',
    icon: '🧤',
    badge: 'SKILL TROPHY',
    title: 'GOLDEN GLOVES MUD CATCHER',
    subtitle: 'Catch 3 Flying Mud Globs Mid-Air',
    desc: 'Master the [L] mid-air mud-catch counter across your career.',
  },
  {
    id: 'slam_queen',
    icon: '💥',
    badge: 'POWER TROPHY',
    title: 'MUD-SLAM SUPERSTAR',
    subtitle: 'Land 5 Total Mud Body Slams',
    desc: 'Dominate grapple lockups and hoist rivals straight into the mud.',
  },
  {
    id: 'multi_champ',
    icon: '👑',
    badge: 'HALL OF FAME',
    title: 'DYNASTY CHAMPION',
    subtitle: 'Win 2 Tournament Cups',
    desc: 'Prove your Mud-Catching reign is no fluke with back-to-back titles!',
  },
  {
    id: 'fatality_master',
    icon: '☠️',
    badge: 'BRUTALITY TROPHY',
    title: 'MUD-PIT EXECUTIONER',
    subtitle: 'Perform a Meteor Mud Fatality',
    desc: 'Trigger FINISH HER and crush your rival with a devastating Meteor Mud Fatality.',
  },
  {
    id: 'parry_pro',
    icon: '🛡️',
    badge: 'DEFENSE MASTER',
    title: 'UNTOUCHABLE PARRY PRO',
    subtitle: 'Land 3 Perfect Parry Reversals',
    desc: 'Time your Guard [Q / L2] right at impact to stun attackers and steal momentum.',
  },
  {
    id: 'bunghole_legend',
    icon: '🧻',
    badge: 'SPECIAL TROPHY',
    title: 'THE GREAT CORNHOLIO',
    subtitle: 'Land 5 Bunghole Specials',
    desc: 'Unleash the unstoppable Cornholio Atomic Hip-Drop [B / R3] five times in career play.',
  },
  {
    id: 'survival_gauntlet_5',
    icon: '🔥',
    badge: 'ENDURANCE TROPHY',
    title: 'MUD GAUNTLET SURVIVOR',
    subtitle: 'Clear 5 Waves in Survival Gauntlet',
    desc: 'Defeat 5 straight challengers in Survival Gauntlet without getting eliminated.',
  },
  {
    id: 'hazard_chaos_win',
    icon: '🌋',
    badge: 'ARENA CHAOS TROPHY',
    title: 'DISASTER PIT QUEEN',
    subtitle: 'Win a Match with Arena Hazards ON',
    desc: 'Conquer pyro blasts, toxic geysers, or blood embers and stand tall in the mud pit.',
  },
];

export function createDefaultSave() {
  return {
    version: 2,
    updatedAt: null,
    selectedPlayerIdx: 0,
    selectedRivalIdx: 1,
    musicMuted: false,
    muted: false,
    bgmVolume: 0.72,
    voiceVolume: 0.96,
    arenaTheme: 'midnight',
    arenaHazards: true,
    cameraMode: 'broadcast',
    difficulty: 'pro',
    graphicsQuality: 'auto',
    showFps: false,
    gamepadPreset: 'default',
    gamepadBindings: null,
    career: {
      cupsWon: 0,
      matchesWon: 0,
      matchesPlayed: 0,
      totalSlams: 0,
      totalMudCatches: 0,
      totalFatalities: 0,
      totalParries: 0,
      totalBungholes: 0,
      hazardWins: 0,
      bestSurvivalWave: 0,
      winStreak: 0,
      bestStreak: 0,
      champsByFighter: {},
    },
    awards: [], // array of award IDs unlocked
    activeTournament: null, // serialized bracket state for mid-tournament resume
  };
}

export function loadProgress() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return createDefaultSave();
    const parsed = JSON.parse(raw);
    const def = createDefaultSave();
    return {
      ...def,
      ...parsed,
      career: { ...def.career, ...(parsed.career || {}) },
      awards: Array.isArray(parsed.awards) ? parsed.awards : [],
    };
  } catch {
    return createDefaultSave();
  }
}

export function saveProgress(data) {
  try {
    const payload = {
      ...data,
      version: 1,
      updatedAt: new Date().toISOString(),
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function clearProgress() {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // ignore
  }
  return createDefaultSave();
}

export function serializeTournament(t) {
  if (!t) return null;
  const idOf = (f) => (f ? f.id : null);
  const serMatch = (m) => ({ a: idOf(m.a), b: idOf(m.b), winner: idOf(m.winner) });
  return {
    playerId: t.playerId,
    round: t.round,
    qf: t.qf.map(serMatch),
    sf: t.sf.map(serMatch),
    final: serMatch(t.final),
    champion: idOf(t.champion),
    wins: t.wins,
  };
}

export function deserializeTournament(raw, roster) {
  if (!raw || !raw.playerId) return null;
  const byId = (id) => (id ? roster.find((f) => f.id === id) || null : null);
  const desMatch = (m) => ({ a: byId(m.a), b: byId(m.b), winner: byId(m.winner) });
  return {
    playerId: raw.playerId,
    round: raw.round ?? 0,
    qf: (raw.qf || []).map(desMatch),
    sf: (raw.sf || []).map(desMatch),
    final: desMatch(raw.final || {}),
    champion: byId(raw.champion),
    wins: raw.wins ?? 0,
  };
}

export function evaluateAwards(save) {
  const newlyUnlocked = [];
  const unlock = (id) => {
    if (!save.awards.includes(id)) {
      save.awards.push(id);
      const info = AWARD_CATALOG.find((a) => a.id === id);
      if (info) newlyUnlocked.push(info);
    }
  };

  if (save.career.cupsWon >= 1) unlock('vip_gentleman');
  if (save.career.matchesWon >= 1) unlock('first_win');
  if (save.career.totalMudCatches >= 3) unlock('mud_catcher_pro');
  if (save.career.totalSlams >= 5) unlock('slam_queen');
  if (save.career.cupsWon >= 2) unlock('multi_champ');
  if ((save.career.totalFatalities || 0) >= 1) unlock('fatality_master');
  if ((save.career.totalParries || 0) >= 3) unlock('parry_pro');
  if ((save.career.totalBungholes || 0) >= 5) unlock('bunghole_legend');
  if ((save.career.bestSurvivalWave || 0) >= 5) unlock('survival_gauntlet_5');
  if ((save.career.hazardWins || 0) >= 1) unlock('hazard_chaos_win');

  return newlyUnlocked;
}
