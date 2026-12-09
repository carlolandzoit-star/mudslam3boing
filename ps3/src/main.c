#include <SDL2/SDL.h>
#include <SDL2/SDL_mixer.h>
#include <io/pad.h>
#include <rsx/rsx.h>
#include <sysutil/sysutil.h>
#include <sysutil/video.h>

#include <malloc.h>
#include <math.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>

#include "font8x8.h"
#include "roster.h"

#define SCREEN_W 1280
#define SCREEN_H 720

#define ARENA_LEFT   145.0f
#define ARENA_RIGHT 1135.0f
#define ARENA_TOP    325.0f
#define ARENA_BOT    605.0f

#define ASSET_BASE "/dev_hdd0/game/MDSL00003/USRDIR/assets"
#define SAVE_PATH  "/dev_hdd0/game/MDSL00003/USRDIR/save.dat"

#define MAX_PARTICLES 280
#define ROUND_TIME_SECS 90.0f
#define MAX_GLOBS      14
#define MAX_POPUPS     18
#define MAX_RIPPLES    28
#define MAX_PROPS       2
#define MAX_GEYSERS     2

typedef enum {
    SCR_INTRO = 0,
    SCR_MODE,
    SCR_SELECT,
    SCR_BRACKET,
    SCR_COMBAT,
    SCR_PAUSE,
    SCR_RESULT,
    SCR_VIP,
    SCR_CONTROLS,
    SCR_MOVES,
    SCR_CAREER
} ScreenState;

typedef enum {
    BTN_ID_SQUARE = 0,
    BTN_ID_CROSS,
    BTN_ID_CIRCLE,
    BTN_ID_TRIANGLE,
    BTN_ID_L1,
    BTN_ID_R1,
    BTN_ID_L2,
    BTN_ID_R2,
    BTN_ID_L3,
    BTN_ID_R3,
    BTN_ID_SELECT,
    BTN_ID_COUNT
} PS3Btn;

typedef enum {
    BIND_STRIKE = 0,
    BIND_GRAPPLE,
    BIND_MUD,
    BIND_PINFIN,
    BIND_BLOCK,
    BIND_DASH,
    BIND_SPINKICK,
    BIND_RANA,
    BIND_BUNGHOLE,
    BIND_TAUNT,
    BIND_COUNT
} BindAct;

typedef enum {
    MODE_FACE = 0,
    MODE_TOURNEY = 1,
    MODE_DEATH = 2,
    MODE_SURVIVAL = 3,
    MODE_CAREER = 4
} GameMode;

#define CAREER_WEEKS 10

#define MOVE_METEOR_DIVE (1u << 0)
#define MOVE_MUD_SHIELD  (1u << 1)
#define MOVE_CYCLONE     (1u << 2)
#define MOVE_OVERDRIVE   (1u << 3)

typedef enum {
    PROP_NONE = 0,
    PROP_CHAIR = 1,
    PROP_BUCKET = 2,
    PROP_HYPE = 3
} PropKind;

typedef enum {
    ACT_IDLE = 0,
    ACT_STRIKE,
    ACT_SPINKICK,
    ACT_RANA,
    ACT_DASH,
    ACT_THROW,
    ACT_BUNGHOLE,
    ACT_TAUNT,
    ACT_HITSTUN,
    ACT_DOWN,
    ACT_GRAPPLE,
    ACT_FINISHER,
    ACT_SWEEP,
    ACT_METEOR_DIVE,
    ACT_MUD_SHIELD,
    ACT_CYCLONE,
    ACT_KO
} FighterAction;

typedef struct {
    bool up, down, left, right;
    bool cross, circle, square, triangle;
    bool l1, r1, l2, r2, l3, r3, start, select;
    float ax, ay;
} PadState;

typedef struct {
    int roster_idx;
    float x, y;
    float vx, vy;
    int facing; /* +1 right, -1 left */
    float hp, max_hp;
    float hp_trail;
    float hype;
    float stam;
    float mud;
    bool blocking;
    float block_timer;
    FighterAction action;
    float act_timer;
    float act_dur;
    bool act_hit_done;
    int combo_step;
    float combo_window;
    int combo_count;
    float invuln_timer;
    float flash_timer;
    float rope_boost_t;
    float overdrive_t;
    int held_prop; /* PROP_NONE, PROP_CHAIR, PROP_BUCKET */
    int buf_bind;  /* -1 or buffered BindAct */
    float buf_t;   /* input buffer countdown (160ms) */
    int smart_cycle; /* cycles specials on Easy 1-Btn */
    float anim_t;
    /* AI state */
    float ai_think;
    float ai_want_x, ai_want_y;
} Fighter;

typedef struct {
    bool active;
    int owner;
    float x, y, z;
    float vx, vy, vz;
    bool countered;
    bool mega;
} MudGlob;

typedef struct {
    bool active;
    PropKind kind;
    float x, y;
    float life;
} RingProp;

typedef struct {
    bool active;
    float x, y;
    float timer;
    float warn_dur;
    float erupt_vis;
    bool erupted;
} MudGeyser;

typedef struct {
    bool active;
    float x, y, vx, vy;
    float life, max_life;
    int size;
    int kind; /* 0=mud/spark, 1=LEGO stud, 2=LEGO 2x1 brick */
    uint8_t r, g, b;
} Particle;

typedef struct {
    bool active;
    float x, y;
    float r, max_r;
    float life, max_life;
    uint8_t cr, cg, cb;
} Ripple;

typedef struct {
    bool active;
    float x, y;
    float life;
    char text[48];
    uint8_t r, g, b;
    int scale;
} Popup;

typedef struct {
    int cups_won;
    int matches_won;
    int matches_played;
    int total_catches;
    int total_slams;
    int vip_unlocked;
    int best_survival;
} SaveData;

typedef struct {
    int slots[8];
    int round; /* 0=QF, 1=SF, 2=GF */
    int qf_winners[4];
    int sf_winners[2];
    int champion;
} Tournament;

typedef struct {
    int active;
    int fighter_idx;
    int season_num;
    int week; /* 0..9 */
    int level;
    int xp;
    int skill_pts;
    int st_pwr;
    int st_hp;
    int st_spd;
    int st_stam;
    int st_hype;
    uint32_t unlocked_moves;
    int season_wins;
    int season_losses;
    int titles_won;
    int schedule[CAREER_WEEKS];
} CareerData;

enum {
    VO_INTRO = 0, VO_LAUGH, VO_START1, VO_START2, VO_SPLAT1, VO_SPLAT2,
    VO_SLAM1, VO_SLAM2, VO_SUPLEX1, VO_BUNG1, VO_BUNG2, VO_TRICK1,
    VO_TAUNT1, VO_WIN1, VO_WIN2, VO_VIP1, VO_BOING1, VO_BOING2, VO_CHOOSE_BITCH, VO_COUNT
};

static volatile bool g_quit = false;

static void sysutil_callback(u64 status, u64 param, void *userdata) {
    (void)param;
    (void)userdata;
    if (status == SYSUTIL_EXIT_GAME) {
        g_quit = true;
    }
}

/* Global resources */
static SDL_Surface *g_fb = NULL;
static SDL_Renderer *g_ren = NULL;
static gcmContextData *g_rsx_ctx = NULL;
static void *g_rsx_host = NULL;
static u32 *g_rsx_buf[2] = { NULL, NULL };
static u32 g_rsx_off[2] = { 0, 0 };
static u32 g_disp_w = SCREEN_W;
static u32 g_disp_h = SCREEN_H;
static u32 g_disp_pitch = SCREEN_W * 4;
static u8 g_cur_fb = 0;
static bool g_first_flip = true;

static void ps3_log(const char *msg) {
    FILE *fp = fopen("/dev_hdd0/game/MDSL00003/USRDIR/debug.log", "a");
    if (fp) {
        fprintf(fp, "%s\n", msg);
        fclose(fp);
    }
}

static bool ps3_video_init(void) {
    remove("/dev_hdd0/game/MDSL00003/USRDIR/debug.log");
    ps3_log("1. ps3_video_init start");
    g_rsx_host = memalign(1024 * 1024, 2 * 1024 * 1024);
    if (!g_rsx_host) { ps3_log("ERR memalign"); return false; }
    if (rsxInit(&g_rsx_ctx, 0x100000, 2 * 1024 * 1024, g_rsx_host) != 0 || !g_rsx_ctx) {
        ps3_log("ERR rsxInit");
        return false;
    }

    videoState state;
    videoResolution res;
    memset(&state, 0, sizeof(state));
    memset(&res, 0, sizeof(res));
    videoGetState(0, 0, &state);

    u8 chosen_res = state.displayMode.resolution;
    if (videoGetResolutionAvailability(0, VIDEO_RESOLUTION_720, VIDEO_ASPECT_AUTO, 0) == 1) {
        chosen_res = VIDEO_RESOLUTION_720;
    }
    videoGetResolution(chosen_res, &res);
    g_disp_w = res.width ? res.width : SCREEN_W;
    g_disp_h = res.height ? res.height : SCREEN_H;
    g_disp_pitch = (g_disp_w * 4 + 63) & ~63U;

    char lbuf[128];
    snprintf(lbuf, sizeof(lbuf), "2. video res=%u %ux%u pitch=%u", chosen_res, g_disp_w, g_disp_h, g_disp_pitch);
    ps3_log(lbuf);

    videoConfiguration vconfig;
    memset(&vconfig, 0, sizeof(vconfig));
    vconfig.resolution = chosen_res;
    vconfig.format = VIDEO_BUFFER_FORMAT_XRGB;
    vconfig.aspect = VIDEO_ASPECT_AUTO;
    vconfig.pitch = g_disp_pitch;
    videoConfigure(0, &vconfig, NULL, 1);

    for (int tries = 0; tries < 200; tries++) {
        videoGetState(0, 0, &state);
        if (state.state == 0) break;
        usleep(10000);
    }

    gcmSetFlipMode(GCM_FLIP_VSYNC);
    for (int i = 0; i < 2; i++) {
        g_rsx_buf[i] = (u32 *)rsxMemalign(64, g_disp_pitch * g_disp_h);
        if (!g_rsx_buf[i]) { ps3_log("ERR rsxMemalign"); return false; }
        memset(g_rsx_buf[i], 0, g_disp_pitch * g_disp_h);
        gcmAddressToOffset(g_rsx_buf[i], &g_rsx_off[i]);
        gcmSetDisplayBuffer((u8)i, g_rsx_off[i], g_disp_pitch, g_disp_w, g_disp_h);
    }
    gcmResetFlipStatus();
    g_cur_fb = 0;
    g_first_flip = true;
    ps3_log("3. ps3_video_init OK");
    return true;
}

static void ps3_video_present(void) {
    if (!g_rsx_ctx || !g_fb || !g_rsx_buf[g_cur_fb]) return;

    if (!g_first_flip) {
        int wait_tries = 0;
        while (gcmGetFlipStatus() != 0 && wait_tries < 250) {
            sysUtilCheckCallback();
            if (g_quit) return;
            usleep(200);
            wait_tries++;
        }
        gcmResetFlipStatus();
    }

    const u32 *src = (const u32 *)g_fb->pixels;
    u8 *dst_bytes = (u8 *)g_rsx_buf[g_cur_fb];

    if (g_disp_w == SCREEN_W && g_disp_h == SCREEN_H && g_disp_pitch == SCREEN_W * 4) {
        memcpy(dst_bytes, src, SCREEN_W * SCREEN_H * 4);
    } else {
        for (u32 y = 0; y < g_disp_h; y++) {
            u32 sy = (y * SCREEN_H) / g_disp_h;
            const u32 *srow = src + sy * SCREEN_W;
            u32 *drow = (u32 *)(dst_bytes + y * g_disp_pitch);
            for (u32 x = 0; x < g_disp_w; x++) {
                drow[x] = srow[(x * SCREEN_W) / g_disp_w];
            }
        }
    }

    int flip_rc = gcmSetFlip(g_rsx_ctx, g_cur_fb);
    rsxFlushBuffer(g_rsx_ctx);
    gcmSetWaitFlip(g_rsx_ctx);
    if (g_first_flip) {
        char fbuf[64];
        snprintf(fbuf, sizeof(fbuf), "5. first flip rc=%d buf=%u", flip_rc, g_cur_fb);
        ps3_log(fbuf);
        g_first_flip = false;
    }
    g_cur_fb ^= 1;
}
static SDL_Texture *g_portraits[ROSTER_COUNT];
static SDL_Texture *g_heads[ROSTER_COUNT];
static SDL_Texture *g_logo_tex = NULL;
static SDL_Texture *g_vip_tex = NULL;
static int g_logo_w = 480, g_logo_h = 200;

static Mix_Chunk *g_vo[VO_COUNT];
static Mix_Chunk *g_sfx_hit = NULL;
static Mix_Chunk *g_sfx_heavy = NULL;
static Mix_Chunk *g_sfx_mud = NULL;
static Mix_Chunk *g_sfx_catch = NULL;
static Mix_Chunk *g_sfx_bell = NULL;
static Mix_Chunk *g_sfx_block = NULL;
static Mix_Chunk *g_sfx_menu = NULL;
static Mix_Chunk *g_sfx_ko = NULL;
static Mix_Chunk *g_sfx_chair = NULL;
static Mix_Chunk *g_sfx_geyser = NULL;
static Mix_Chunk *g_sfx_boing_gong = NULL;

static PadState g_pad[2], g_prev_pad[2];
static float g_rumble_t[2] = {0, 0};
static float g_nav_rep[2] = {0, 0};

static ScreenState g_screen = SCR_INTRO;
static float g_cb_splash_t = 0.0f;
static float g_cb_splash_dur = 3.2f;
static GameMode g_mode = MODE_FACE;
static bool g_two_player = false;
static int g_mode_cursor = 0;
static int g_p1_idx = 0;
static int g_p2_idx = 1;
static int g_select_side = 0; /* 0 = choosing P1, 1 = choosing Opponent in 1P */
static int g_arena_theme = 0; /* 0=PPV MIDNIGHT, 1=TOXIC BAYOU, 2=BLOOD MOON, 3=ROYAL VIP */
static int g_cpu_diff = 1;    /* 0=ROOKIE, 1=PRO, 2=BRUTAL */
static int g_voice_on = 1;    /* 1=B&B voice on, 0=off */
static int g_sfx_on = 1;      /* 1=SFX on, 0=off */
static int g_grapple_choice[2] = { 0, 0 }; /* 0=SLAM, 1=SUPLEX, 2=DUNK */
static int g_pause_cursor = 0;

static const char *ARENA_NAMES[4] = { "PPV MIDNIGHT", "TOXIC BAYOU", "BLOOD MOON", "ROYAL GOLD VIP" };
static const char *DIFF_NAMES[3]  = { "ROOKIE", "PRO", "BRUTAL" };
static int g_result_cursor = 0;
static int g_winner = 0; /* 0 = P1, 1 = P2 */
static char g_win_method[48] = "KNOCKOUT!";

/* PS3 DualShock 3 Remappable Control Bindings */
static int g_bind[BIND_COUNT] = {
    BTN_ID_SQUARE,   /* BIND_STRIKE   : SQUARE  */
    BTN_ID_CROSS,    /* BIND_GRAPPLE  : CROSS   */
    BTN_ID_CIRCLE,   /* BIND_MUD      : CIRCLE  */
    BTN_ID_TRIANGLE, /* BIND_PINFIN   : TRIANGLE */
    BTN_ID_L2,       /* BIND_BLOCK    : L2      */
    BTN_ID_R2,       /* BIND_DASH     : R2      */
    BTN_ID_L1,       /* BIND_SPINKICK : L1      */
    BTN_ID_R1,       /* BIND_RANA     : R1      */
    BTN_ID_R3,       /* BIND_BUNGHOLE : R3      */
    BTN_ID_L3        /* BIND_TAUNT    : L3      */
};
static int g_ctrl_preset = 0; /* 0 = EASY ARCADE, 1 = PS3 WRESTLING PRO, 2 = PS3 CLASSIC */
static int g_easy_assist = 1; /* 1 = Smart 1-Button Specials + Lunge Assist + Input Buffer */
static uint32_t *g_arena_cache = NULL;
static int g_arena_cached_theme = -1;
static ScreenState g_ctrl_return = SCR_SELECT;
static int g_ctrl_cursor = 0;
static bool g_ctrl_waiting_key = false;

static const char *BTN_NAMES[BTN_ID_COUNT] = {
    "SQUARE", "CROSS", "CIRCLE", "TRIANGLE",
    "L1", "R1", "L2", "R2", "L3", "R3", "SELECT"
};

static const char *BTN_SHORT[BTN_ID_COUNT] = {
    "SQ", "X", "CI", "TR",
    "L1", "R1", "L2", "R2", "L3", "R3", "SEL"
};

static const uint32_t BTN_COLORS[BTN_ID_COUNT] = {
    0xf472b6, /* SQUARE   - PlayStation Pink  */
    0x60a5fa, /* CROSS    - PlayStation Blue  */
    0xf87171, /* CIRCLE   - PlayStation Red   */
    0x34d399, /* TRIANGLE - PlayStation Green */
    0xcbd5e1, 0xcbd5e1, 0x38bdf8, 0xfacc15, 0xa78bfa, 0xf59e0b, 0x94a3b8
};

static const char *BIND_LABELS[BIND_COUNT] = {
    "STRIKE / 3-HIT COMBO",
    "GRAPPLE / MUD BODY SLAM",
    "MUD THROW / MID-AIR CATCH",
    "PINFALL / FINISHER / FATALITY",
    "BLOCK / PERFECT PARRY (HOLD)",
    "SPRINT DASH / PIN KICKOUT",
    "TORNADO SPIN KICK",
    "HURRICANRANA",
    "THE BUNGHOLE SPECIAL",
    "CROWD TAUNT (+22% HYPE)"
};

static void apply_ctrl_preset(int preset) {
    g_ctrl_preset = preset % 3;
    if (g_ctrl_preset == 0) {
        /* Easy Arcade (1-Button Specials + Smart Triangle) */
        g_easy_assist = 1;
        g_bind[BIND_STRIKE]   = BTN_ID_SQUARE;
        g_bind[BIND_GRAPPLE]  = BTN_ID_CROSS;
        g_bind[BIND_MUD]      = BTN_ID_CIRCLE;
        g_bind[BIND_PINFIN]   = BTN_ID_TRIANGLE;
        g_bind[BIND_BLOCK]    = BTN_ID_L2;
        g_bind[BIND_DASH]     = BTN_ID_R2;
        g_bind[BIND_SPINKICK] = BTN_ID_L1;
        g_bind[BIND_RANA]     = BTN_ID_R1;
        g_bind[BIND_BUNGHOLE] = BTN_ID_R3;
        g_bind[BIND_TAUNT]    = BTN_ID_L3;
    } else if (g_ctrl_preset == 1) {
        /* PS3 Wrestling / DualShock 3 Pro */
        g_easy_assist = 0;
        g_bind[BIND_STRIKE]   = BTN_ID_SQUARE;
        g_bind[BIND_GRAPPLE]  = BTN_ID_CROSS;
        g_bind[BIND_MUD]      = BTN_ID_CIRCLE;
        g_bind[BIND_PINFIN]   = BTN_ID_TRIANGLE;
        g_bind[BIND_BLOCK]    = BTN_ID_L2;
        g_bind[BIND_DASH]     = BTN_ID_R2;
        g_bind[BIND_SPINKICK] = BTN_ID_L1;
        g_bind[BIND_RANA]     = BTN_ID_R1;
        g_bind[BIND_BUNGHOLE] = BTN_ID_R3;
        g_bind[BIND_TAUNT]    = BTN_ID_L3;
    } else {
        /* PS3 Classic Arcade */
        g_easy_assist = 0;
        g_bind[BIND_STRIKE]   = BTN_ID_SQUARE;
        g_bind[BIND_GRAPPLE]  = BTN_ID_TRIANGLE;
        g_bind[BIND_MUD]      = BTN_ID_CIRCLE;
        g_bind[BIND_PINFIN]   = BTN_ID_R2;
        g_bind[BIND_BLOCK]    = BTN_ID_L2;
        g_bind[BIND_DASH]     = BTN_ID_CROSS;
        g_bind[BIND_SPINKICK] = BTN_ID_L1;
        g_bind[BIND_RANA]     = BTN_ID_R1;
        g_bind[BIND_BUNGHOLE] = BTN_ID_R3;
        g_bind[BIND_TAUNT]    = BTN_ID_L3;
    }
}

static bool pad_btn_down(const PadState *p, int btn_id) {
    switch (btn_id) {
        case BTN_ID_SQUARE:   return p->square;
        case BTN_ID_CROSS:    return p->cross;
        case BTN_ID_CIRCLE:   return p->circle;
        case BTN_ID_TRIANGLE: return p->triangle;
        case BTN_ID_L1:       return p->l1;
        case BTN_ID_R1:       return p->r1;
        case BTN_ID_L2:       return p->l2;
        case BTN_ID_R2:       return p->r2;
        case BTN_ID_L3:       return p->l3;
        case BTN_ID_R3:       return p->r3;
        case BTN_ID_SELECT:   return p->select;
        default:              return false;
    }
}

static inline bool bind_held(const PadState *p, BindAct act) {
    return pad_btn_down(p, g_bind[act]);
}

static inline bool bind_just_pressed(const PadState *p, const PadState *prev, BindAct act) {
    int b = g_bind[act];
    return pad_btn_down(p, b) && !pad_btn_down(prev, b);
}

static inline const char *bind_name(BindAct act) {
    int b = g_bind[act];
    return (b >= 0 && b < BTN_ID_COUNT) ? BTN_NAMES[b] : "?";
}

static inline const char *bind_short(BindAct act) {
    int b = g_bind[act];
    return (b >= 0 && b < BTN_ID_COUNT) ? BTN_SHORT[b] : "?";
}

static SaveData g_save = {0, 0, 0, 0, 0, 0, 0};
static Tournament g_tourney;

static Fighter g_f[2];
static MudGlob g_globs[MAX_GLOBS];
static Particle g_parts[MAX_PARTICLES];
static Ripple g_ripples[MAX_RIPPLES];
static Popup g_popups[MAX_POPUPS];
static RingProp g_props[MAX_PROPS];
static MudGeyser g_geysers[MAX_GEYSERS];

static float g_time = 0.0f;
static float g_intro_t = 0.0f;
static float g_match_timer = ROUND_TIME_SECS;
static int g_bout_round = 1;           /* 1..3 */
static int g_round_wins[2] = {0, 0};   /* First to 2 wins Best-of-3 */
static int g_round_score[2] = {0, 0};  /* Current round points */
static int g_total_score[2] = {0, 0};  /* Match total points */
static float g_round_over_t = 0.0f;    /* Intermission countdown between rounds */
static int g_round_over_winner = 0;
static char g_round_over_banner[72] = "";
static float g_boing_flash_t = 0.0f;   /* Visual BOING!! spring flash */
static int g_boing_toggle = 0;
static int g_bout_p1_r = 0;
static int g_bout_p2_r = 1;
static float g_hitstop = 0.0f;
static float g_slowmo_t = 0.0f;
static float g_shake = 0.0f;
static float g_callout_t = 0.0f;
static char g_callout[64] = "";

static bool g_ko_cinematic = false;
static float g_ko_t = 0.0f;
static int g_ko_winner = 0;
static char g_ko_method[48] = "KNOCKOUT!";

static float g_fin_banner_t = 0.0f;
static int g_fin_banner_slot = 0;
static char g_fin_banner_name[48] = "";

static float g_prop_spawn_t = 8.0f;
static float g_geyser_spawn_t = 9.0f;

/* Survival Gauntlet state */
static int g_survival_wave = 1;
static int g_survival_kills = 0;
static float g_survival_carry_hp = -1.0f;
static float g_survival_carry_hype = 15.0f;
static bool g_survival_used[ROSTER_COUNT];

/* Championship Career Season state */
static CareerData g_career;
static int g_career_cursor = 0; /* 0..4 = 5 abilities, 5 = START NEXT WEEK */
static int g_last_xp_gain = 0;
static int g_last_levels_gained = 0;
static char g_last_unlock_msg[96] = "";
static bool g_career_season_complete = false;
static int g_match_max_combo = 0;

static bool g_in_grapple = false;
static float g_grapple_meter = 50.0f;
static float g_grapple_timer = 0.0f;

static bool g_in_pin = false;
static int g_pin_attacker = 0;
static float g_pin_progress = 0.0f;
static float g_pin_escape = 0.0f;

static bool g_finish_her = false;
static float g_finish_her_t = 0.0f;
static bool g_fatality_anim = false;
static float g_fatality_t = 0.0f;

static char g_comm_speaker[16] = "BEAVIS";
static char g_comm_line[96] = "HEH HEH! BOING!! WELCOME TO MUDSLAM 3: THE BOING! LEGO MUD TIME!";
static float g_comm_t = 0.0f;
static int g_match_catches = 0;
static int g_match_slams = 0;

/* ----- Helpers ----- */

static inline uint8_t hex_r(uint32_t c) { return (uint8_t)((c >> 16) & 0xFF); }
static inline uint8_t hex_g(uint32_t c) { return (uint8_t)((c >> 8) & 0xFF); }
static inline uint8_t hex_b(uint32_t c) { return (uint8_t)(c & 0xFF); }

static float frand01(void) { return (float)rand() / (float)RAND_MAX; }
static float frand_range(float a, float b) { return a + (b - a) * frand01(); }
static float clampf(float v, float lo, float hi) { return v < lo ? lo : (v > hi ? hi : v); }

/* Fast direct 32-bit XRGB framebuffer primitives (eliminates Cell PPU SDL draw-call lag!) */
static inline void fb_hline(int x1, int x2, int y,
                            uint8_t cr, uint8_t cg, uint8_t cb, uint8_t ca) {
    if (!g_fb || !g_fb->pixels || y < 0 || y >= SCREEN_H || ca == 0) return;
    if (x1 > x2) { int t = x1; x1 = x2; x2 = t; }
    if (x2 < 0 || x1 >= SCREEN_W) return;
    if (x1 < 0) x1 = 0;
    if (x2 >= SCREEN_W) x2 = SCREEN_W - 1;
    uint32_t *row = (uint32_t *)g_fb->pixels + y * SCREEN_W;
    if (ca == 255) {
        uint32_t col = 0xFF000000u | ((uint32_t)cr << 16) | ((uint32_t)cg << 8) | (uint32_t)cb;
        for (int x = x1; x <= x2; x++) row[x] = col;
    } else {
        uint32_t a = (uint32_t)ca;
        uint32_t ia = 255u - a;
        uint32_t srb = (((uint32_t)cr << 16) | (uint32_t)cb) * a;
        uint32_t sg  = (uint32_t)cg * a;
        for (int x = x1; x <= x2; x++) {
            uint32_t d = row[x];
            uint32_t rb = (((d & 0x00FF00FFu) * ia + srb) >> 8) & 0x00FF00FFu;
            uint32_t g  = ((((d >> 8) & 0xFFu) * ia + sg) >> 8) & 0xFFu;
            row[x] = 0xFF000000u | rb | (g << 8);
        }
    }
}

static inline void fb_fill_rect(int x, int y, int w, int h,
                                uint8_t cr, uint8_t cg, uint8_t cb, uint8_t ca) {
    if (w <= 0 || h <= 0) return;
    int y0 = y < 0 ? 0 : y;
    int y1 = (y + h > SCREEN_H) ? SCREEN_H : (y + h);
    int x2 = x + w - 1;
    for (int py = y0; py < y1; py++) {
        fb_hline(x, x2, py, cr, cg, cb, ca);
    }
}

static void draw_filled_circle(SDL_Renderer *r, int cx, int cy, int rad,
                               uint8_t cr, uint8_t cg, uint8_t cb, uint8_t ca) {
    (void)r;
    if (rad <= 0) return;
    int r2 = rad * rad;
    for (int dy = -rad; dy <= rad; dy++) {
        int py = cy + dy;
        if (py < 0 || py >= SCREEN_H) continue;
        int dx = (int)sqrtf((float)(r2 - dy * dy));
        fb_hline(cx - dx, cx + dx, py, cr, cg, cb, ca);
    }
}

static void draw_filled_ellipse(SDL_Renderer *r, int cx, int cy, int rx, int ry,
                                uint8_t cr, uint8_t cg, uint8_t cb, uint8_t ca) {
    (void)r;
    if (rx <= 0 || ry <= 0) return;
    float inv_ry = 1.0f / (float)ry;
    for (int dy = -ry; dy <= ry; dy++) {
        int py = cy + dy;
        if (py < 0 || py >= SCREEN_H) continue;
        float ny = (float)dy * inv_ry;
        float k = 1.0f - ny * ny;
        int dx = (k > 0.0f) ? (int)((float)rx * sqrtf(k)) : 0;
        fb_hline(cx - dx, cx + dx, py, cr, cg, cb, ca);
    }
}

static void draw_rect_outline(SDL_Renderer *r, int x, int y, int w, int h, int thick,
                              uint8_t cr, uint8_t cg, uint8_t cb, uint8_t ca) {
    (void)r;
    if (w <= 0 || h <= 0 || thick <= 0) return;
    fb_fill_rect(x, y, w, thick, cr, cg, cb, ca);
    fb_fill_rect(x, y + h - thick, w, thick, cr, cg, cb, ca);
    fb_fill_rect(x, y + thick, thick, h - 2 * thick, cr, cg, cb, ca);
    fb_fill_rect(x + w - thick, y + thick, thick, h - 2 * thick, cr, cg, cb, ca);
}

static void draw_thick_line(SDL_Renderer *r, int x1, int y1, int x2, int y2, int thick,
                            uint8_t cr, uint8_t cg, uint8_t cb, uint8_t ca) {
    if (y1 == y2) {
        fb_fill_rect(x1 < x2 ? x1 : x2, y1 - thick / 2, abs(x2 - x1) + 1, thick, cr, cg, cb, ca);
        return;
    }
    if (x1 == x2) {
        fb_fill_rect(x1 - thick / 2, y1 < y2 ? y1 : y2, thick, abs(y2 - y1) + 1, cr, cg, cb, ca);
        return;
    }
    SDL_SetRenderDrawColor(r, cr, cg, cb, ca);
    for (int o = -thick / 2; o <= thick / 2; o++) {
        SDL_RenderDrawLine(r, x1, y1 + o, x2, y2 + o);
        SDL_RenderDrawLine(r, x1 + o, y1, x2 + o, y2);
    }
}

/* ----- Procedural Arcade SFX Synthesizer ----- */

static Mix_Chunk *make_sfx_chunk(float dur, float f0, float f1, float noise_mix, float vol) {
    int sr = 48000;
    int frames = (int)(dur * (float)sr);
    if (frames < 64) frames = 64;
    uint32_t bytes = (uint32_t)(frames * 2 * (int)sizeof(int16_t));
    int16_t *buf = (int16_t *)malloc(bytes);
    if (!buf) return NULL;
    float phase = 0.0f;
    for (int i = 0; i < frames; i++) {
        float t = (float)i / (float)frames;
        float env = (1.0f - t) * (1.0f - t);
        if (i < 120) env *= (float)i / 120.0f;
        float freq = f0 + (f1 - f0) * t;
        phase += 2.0f * 3.14159265f * freq / (float)sr;
        float tone = sinf(phase) * (1.0f - noise_mix);
        float nz = (frand01() * 2.0f - 1.0f) * noise_mix;
        float sample = clampf((tone + nz) * env * vol, -1.0f, 1.0f);
        int16_t s16 = (int16_t)(sample * 32000.0f);
        buf[i * 2] = s16;
        buf[i * 2 + 1] = s16;
    }
    Mix_Chunk *chunk = Mix_QuickLoad_RAW((Uint8 *)buf, bytes);
    if (chunk) chunk->allocated = 1;
    else free(buf);
    return chunk;
}

static void play_sfx(Mix_Chunk *c) {
    if (g_sfx_on && c) Mix_PlayChannel(-1, c, 0);
}

static void trigger_commentary(int vo_id, const char *speaker, const char *line) {
    snprintf(g_comm_speaker, sizeof(g_comm_speaker), "%s", speaker);
    snprintf(g_comm_line, sizeof(g_comm_line), "%s", line);
    g_comm_t = 4.2f;
    if (g_voice_on && vo_id >= 0 && vo_id < VO_COUNT && g_vo[vo_id]) {
        Mix_HaltChannel(0);
        Mix_PlayChannel(0, g_vo[vo_id], 0);
    }
}

static void trigger_rumble(int port, float dur, u8 small_m, u8 large_m) {
    if (port < 0 || port > 1) return;
    padActParam act;
    memset(&act, 0, sizeof(act));
    act.small_motor = small_m;
    act.large_motor = large_m;
    ioPadSetActDirect((u32)port, &act);
    g_rumble_t[port] = dur;
}

static void update_rumble(float dt) {
    for (int i = 0; i < 2; i++) {
        if (g_rumble_t[i] > 0.0f) {
            g_rumble_t[i] -= dt;
            if (g_rumble_t[i] <= 0.0f) {
                padActParam act;
                memset(&act, 0, sizeof(act));
                ioPadSetActDirect((u32)i, &act);
            }
        }
    }
}

/* ----- Save / Load ----- */

static void load_save(void) {
    FILE *fp = fopen(SAVE_PATH, "r");
    if (!fp) return;
    if (fscanf(fp, "%d %d %d %d %d %d",
               &g_save.cups_won, &g_save.matches_won, &g_save.matches_played,
               &g_save.total_catches, &g_save.total_slams, &g_save.vip_unlocked) != 6) {
        memset(&g_save, 0, sizeof(g_save));
    }
    int tmp[BIND_COUNT];
    int ok = 1;
    for (int i = 0; i < BIND_COUNT; i++) {
        if (fscanf(fp, "%d", &tmp[i]) != 1 || tmp[i] < 0 || tmp[i] >= BTN_ID_COUNT) {
            ok = 0;
            break;
        }
    }
    if (ok) {
        for (int i = 0; i < BIND_COUNT; i++) g_bind[i] = tmp[i];
    }
    int ar = 0, df = 1;
    if (fscanf(fp, "%d %d", &ar, &df) == 2) {
        if (ar >= 0 && ar < 4) g_arena_theme = ar;
        if (df >= 0 && df < 3) g_cpu_diff = df;
    }
    int vo = 1, sx = 1;
    if (fscanf(fp, "%d %d", &vo, &sx) == 2) {
        g_voice_on = vo ? 1 : 0;
        g_sfx_on = sx ? 1 : 0;
    }
    int bs = 0;
    if (fscanf(fp, "%d", &bs) == 1 && bs >= 0) {
        g_save.best_survival = bs;
    }
    int c_act = 0;
    if (fscanf(fp, "%d %d %d %d %d %d %d %d %d %d %d %d %u %d %d %d",
               &c_act, &g_career.fighter_idx, &g_career.season_num, &g_career.week,
               &g_career.level, &g_career.xp, &g_career.skill_pts,
               &g_career.st_pwr, &g_career.st_hp, &g_career.st_spd,
               &g_career.st_stam, &g_career.st_hype, &g_career.unlocked_moves,
               &g_career.season_wins, &g_career.season_losses, &g_career.titles_won) == 16) {
        g_career.active = c_act ? 1 : 0;
        if (g_career.fighter_idx < 0 || g_career.fighter_idx >= ROSTER_COUNT) g_career.fighter_idx = 0;
        if (g_career.season_num < 1) g_career.season_num = 1;
        if (g_career.week < 0 || g_career.week >= CAREER_WEEKS) g_career.week = 0;
        if (g_career.level < 1) g_career.level = 1;
        for (int i = 0; i < CAREER_WEEKS; i++) {
            int sc = (i + 1) % ROSTER_COUNT;
            if (fscanf(fp, "%d", &sc) == 1 && sc >= 0 && sc < ROSTER_COUNT) {
                g_career.schedule[i] = sc;
            } else {
                g_career.schedule[i] = (g_career.fighter_idx + i + 1) % ROSTER_COUNT;
            }
        }
    }
    int ea = 1, cp = 0;
    if (fscanf(fp, "%d %d", &ea, &cp) == 2) {
        g_easy_assist = ea ? 1 : 0;
        g_ctrl_preset = (cp >= 0 && cp < 3) ? cp : 0;
    }
    fclose(fp);
}

static void write_save(void) {
    FILE *fp = fopen(SAVE_PATH, "w");
    if (!fp) return;
    fprintf(fp, "%d %d %d %d %d %d\n",
            g_save.cups_won, g_save.matches_won, g_save.matches_played,
            g_save.total_catches, g_save.total_slams, g_save.vip_unlocked);
    for (int i = 0; i < BIND_COUNT; i++) {
        fprintf(fp, "%d%c", g_bind[i], (i + 1 == BIND_COUNT) ? '\n' : ' ');
    }
    fprintf(fp, "%d %d\n", g_arena_theme, g_cpu_diff);
    fprintf(fp, "%d %d\n", g_voice_on, g_sfx_on);
    fprintf(fp, "%d\n", g_save.best_survival);
    fprintf(fp, "%d %d %d %d %d %d %d %d %d %d %d %d %u %d %d %d\n",
            g_career.active, g_career.fighter_idx, g_career.season_num, g_career.week,
            g_career.level, g_career.xp, g_career.skill_pts,
            g_career.st_pwr, g_career.st_hp, g_career.st_spd,
            g_career.st_stam, g_career.st_hype, g_career.unlocked_moves,
            g_career.season_wins, g_career.season_losses, g_career.titles_won);
    for (int i = 0; i < CAREER_WEEKS; i++) {
        fprintf(fp, "%d%c", g_career.schedule[i], (i + 1 == CAREER_WEEKS) ? '\n' : ' ');
    }
    fprintf(fp, "%d %d\n", g_easy_assist, g_ctrl_preset);
    fclose(fp);
}

/* ----- Assets ----- */

static SDL_Texture *load_bmp_tex_keyed(const char *rel, bool color_key, int *out_w, int *out_h) {
    char path[256];
    snprintf(path, sizeof(path), "%s/%s", ASSET_BASE, rel);
    SDL_Surface *surf = SDL_LoadBMP(path);
    if (!surf) {
        snprintf(path, sizeof(path), "assets/%s", rel);
        surf = SDL_LoadBMP(path);
    }
    if (!surf) return NULL;
    if (out_w) *out_w = surf->w;
    if (out_h) *out_h = surf->h;
    if (color_key) {
        SDL_SetColorKey(surf, SDL_TRUE, SDL_MapRGB(surf->format, 255, 0, 255));
    }
    SDL_Texture *tex = SDL_CreateTextureFromSurface(g_ren, surf);
    if (tex && color_key) {
        SDL_SetTextureBlendMode(tex, SDL_BLENDMODE_BLEND);
    }
    SDL_FreeSurface(surf);
    return tex;
}

static SDL_Texture *load_bmp_tex(const char *rel, int *out_w, int *out_h) {
    return load_bmp_tex_keyed(rel, false, out_w, out_h);
}

static Mix_Chunk *load_wav_asset(const char *name) {
    char path[256];
    snprintf(path, sizeof(path), "%s/audio/%s.wav", ASSET_BASE, name);
    Mix_Chunk *c = Mix_LoadWAV(path);
    if (!c) {
        snprintf(path, sizeof(path), "assets/audio/%s.wav", name);
        c = Mix_LoadWAV(path);
    }
    return c;
}

static void load_all_assets(void) {
    char rel[128];
    for (int i = 0; i < ROSTER_COUNT; i++) {
        snprintf(rel, sizeof(rel), "portraits/%s.bmp", ROSTER[i].id);
        g_portraits[i] = load_bmp_tex(rel, NULL, NULL);
        snprintf(rel, sizeof(rel), "heads/%s.bmp", ROSTER[i].id);
        g_heads[i] = load_bmp_tex_keyed(rel, true, NULL, NULL);
    }
    g_logo_tex = load_bmp_tex("two_brothers_logo.bmp", &g_logo_w, &g_logo_h);
    g_vip_tex = load_bmp_tex("vip_rose.bmp", NULL, NULL);

    static const char *vo_names[VO_COUNT] = {
        "intro", "laugh", "start1", "start2", "splat1", "splat2",
        "slam1", "slam2", "suplex1", "bunghole1", "bunghole2", "trick1",
        "taunt1", "win1", "win2", "vip1", "boing_bv1", "boing_bv2", "choose_bitch"
    };
    for (int i = 0; i < VO_COUNT; i++) {
        g_vo[i] = load_wav_asset(vo_names[i]);
    }
    g_sfx_boing_gong = load_wav_asset("boing_gong");

    g_sfx_hit   = make_sfx_chunk(0.11f, 220.0f, 65.0f, 0.45f, 0.72f);
    g_sfx_heavy = make_sfx_chunk(0.24f, 150.0f, 38.0f, 0.55f, 0.88f);
    g_sfx_mud   = make_sfx_chunk(0.18f, 340.0f, 95.0f, 0.72f, 0.75f);
    g_sfx_catch = make_sfx_chunk(0.22f, 440.0f, 980.0f, 0.15f, 0.82f);
    g_sfx_bell  = make_sfx_chunk(0.55f, 880.0f, 860.0f, 0.05f, 0.65f);
    g_sfx_block = make_sfx_chunk(0.10f, 520.0f, 260.0f, 0.25f, 0.60f);
    g_sfx_menu   = make_sfx_chunk(0.06f, 520.0f, 760.0f, 0.05f, 0.42f);
    g_sfx_ko     = make_sfx_chunk(0.65f, 180.0f, 32.0f, 0.60f, 0.92f);
    g_sfx_chair  = make_sfx_chunk(0.32f, 920.0f, 310.0f, 0.35f, 0.90f);
    g_sfx_geyser = make_sfx_chunk(0.45f, 120.0f, 290.0f, 0.80f, 0.85f);
}

/* ----- DualShock 3 Input ----- */

static void poll_pads(void) {
    padInfo2 info;
    padData data;
    ioPadGetInfo2(&info);

    for (int i = 0; i < 2; i++) {
        g_prev_pad[i] = g_pad[i];
        memset(&g_pad[i], 0, sizeof(PadState));
        if ((info.port_status[i] & 1) && ioPadGetData((u32)i, &data) == 0 && data.len > 0) {
            PadState *p = &g_pad[i];
            p->up       = data.BTN_UP != 0;
            p->down     = data.BTN_DOWN != 0;
            p->left     = data.BTN_LEFT != 0;
            p->right    = data.BTN_RIGHT != 0;
            p->cross    = data.BTN_CROSS != 0;
            p->circle   = data.BTN_CIRCLE != 0;
            p->square   = data.BTN_SQUARE != 0;
            p->triangle = data.BTN_TRIANGLE != 0;
            p->l1       = data.BTN_L1 != 0;
            p->r1       = data.BTN_R1 != 0;
            p->l2       = data.BTN_L2 != 0;
            p->r2       = data.BTN_R2 != 0;
            p->l3       = data.BTN_L3 != 0;
            p->r3       = data.BTN_R3 != 0;
            p->start    = data.BTN_START != 0;
            p->select   = data.BTN_SELECT != 0;

            float lx = ((float)data.ANA_L_H - 128.0f) / 128.0f;
            float ly = ((float)data.ANA_L_V - 128.0f) / 128.0f;
            if (fabsf(lx) < 0.16f) lx = 0.0f;
            if (fabsf(ly) < 0.16f) ly = 0.0f;
            if (p->left) lx = -1.0f;
            if (p->right) lx = 1.0f;
            if (p->up) ly = -1.0f;
            if (p->down) ly = 1.0f;
            p->ax = clampf(lx, -1.0f, 1.0f);
            p->ay = clampf(ly, -1.0f, 1.0f);
            if (lx < -0.55f) p->left = true;
            if (lx >  0.55f) p->right = true;
            if (ly < -0.55f) p->up = true;
            if (ly >  0.55f) p->down = true;
        }
    }
}

#define JUST_PRESSED(i, btn) (g_pad[i].btn && !g_prev_pad[i].btn)

static bool any_button_just_pressed(int i) {
    return JUST_PRESSED(i, cross) || JUST_PRESSED(i, circle) ||
           JUST_PRESSED(i, square) || JUST_PRESSED(i, triangle) ||
           JUST_PRESSED(i, start);
}

/* ----- VFX Spawners ----- */

static void spawn_particles_ex(float x, float y, int count, uint8_t r, uint8_t g, uint8_t b, float spd, int kind) {
    for (int n = 0; n < count; n++) {
        for (int i = 0; i < MAX_PARTICLES; i++) {
            if (!g_parts[i].active) {
                float ang = frand_range(0.0f, 6.28318f);
                float sp = frand_range(spd * 0.35f, spd);
                g_parts[i].active = true;
                g_parts[i].x = x;
                g_parts[i].y = y;
                g_parts[i].vx = cosf(ang) * sp;
                g_parts[i].vy = sinf(ang) * sp - frand_range(60.0f, kind == 2 ? 240.0f : 160.0f);
                g_parts[i].max_life = (kind == 2) ? frand_range(0.75f, 1.45f) : ((kind == 1) ? frand_range(0.45f, 0.95f) : frand_range(0.28f, 0.70f));
                g_parts[i].life = g_parts[i].max_life;
                g_parts[i].size = (kind == 2) ? (12 + rand() % 8) : ((kind == 1) ? (6 + rand() % 4) : (4 + rand() % 7));
                g_parts[i].kind = kind;
                g_parts[i].r = r; g_parts[i].g = g; g_parts[i].b = b;
                break;
            }
        }
    }
}

static void spawn_particles(float x, float y, int count, uint8_t r, uint8_t g, uint8_t b, float spd) {
    spawn_particles_ex(x, y, count, r, g, b, spd, 0);
}

static void spawn_lego_studs(float x, float y, int count) {
    static const uint8_t SC[3][3] = { {250, 204, 21}, {56, 189, 248}, {226, 232, 240} };
    for (int n = 0; n < count; n++) {
        int c = rand() % 3;
        spawn_particles_ex(x + frand_range(-14.0f, 14.0f), y + frand_range(-14.0f, 14.0f),
                           1, SC[c][0], SC[c][1], SC[c][2], 290.0f, 1);
    }
}

static void spawn_lego_brick_burst(float x, float y, uint32_t gear1, uint32_t gear2, uint32_t skin, uint32_t hair) {
    spawn_particles_ex(x, y - 40.0f, 14, hex_r(gear1), hex_g(gear1), hex_b(gear1), 360.0f, 2);
    spawn_particles_ex(x, y - 55.0f, 10, hex_r(gear2), hex_g(gear2), hex_b(gear2), 340.0f, 2);
    spawn_particles_ex(x, y - 80.0f, 8,  hex_r(skin),  hex_g(skin),  hex_b(skin),  320.0f, 2);
    spawn_particles_ex(x, y - 95.0f, 6,  hex_r(hair),  hex_g(hair),  hex_b(hair),  310.0f, 2);
    spawn_lego_studs(x, y - 45.0f, 22);
}

static void add_round_score(int slot, int pts) {
    if (slot < 0 || slot > 1 || pts <= 0) return;
    g_round_score[slot] += pts;
    g_total_score[slot] += pts;
}

static void show_callout(const char *txt, float dur);

static void trigger_boing_gong(const char *banner, bool is_end) {
    if (g_sfx_boing_gong) {
        play_sfx(g_sfx_boing_gong);
    } else {
        play_sfx(g_sfx_bell);
    }
    int vo = (g_boing_toggle++ & 1) ? VO_BOING2 : VO_BOING1;
    if (is_end) {
        trigger_commentary(vo, "BEAVIS",
            vo == VO_BOING1
                ? "HEH HEH! BOING!! TIME FOR THE GONG! ROUND OVER! HEH HEH!"
                : "HEH HEH! BOIOIOING!! THAT ROUND RULED! BOING!!");
    } else {
        trigger_commentary(vo, "BEAVIS",
            vo == VO_BOING1
                ? "HEH HEH! BOING!! ROUND START! SMASH THOSE LEGO BRICKS!!"
                : "HEH HEH! BOIOIOING!! FIGHT!! SLAM HER IN THE MUD!!");
    }
    if (banner && *banner) show_callout(banner, 2.2f);
    g_boing_flash_t = 1.15f;
    g_shake = fmaxf(g_shake, 10.0f);
    trigger_rumble(0, 0.22f, 1, 180);
    trigger_rumble(1, 0.22f, 1, 180);
}

static void spawn_mud_splash(float x, float y, int count) {
    spawn_particles(x, y, count, 112, 66, 30, 260.0f);
    spawn_particles(x, y, count / 2, 74, 42, 18, 190.0f);
    for (int i = 0; i < MAX_RIPPLES; i++) {
        if (!g_ripples[i].active) {
            g_ripples[i].active = true;
            g_ripples[i].x = x;
            g_ripples[i].y = y;
            g_ripples[i].r = 12.0f;
            g_ripples[i].max_r = frand_range(65.0f, 115.0f);
            g_ripples[i].max_life = 0.55f;
            g_ripples[i].life = 0.55f;
            g_ripples[i].cr = 158; g_ripples[i].cg = 104; g_ripples[i].cb = 56;
            break;
        }
    }
}

static void spawn_popup(float x, float y, const char *txt, uint8_t r, uint8_t g, uint8_t b, int scale) {
    for (int i = 0; i < MAX_POPUPS; i++) {
        if (!g_popups[i].active) {
            g_popups[i].active = true;
            g_popups[i].x = x;
            g_popups[i].y = y;
            g_popups[i].life = 1.05f;
            snprintf(g_popups[i].text, sizeof(g_popups[i].text), "%s", txt);
            g_popups[i].r = r; g_popups[i].g = g; g_popups[i].b = b;
            g_popups[i].scale = scale;
            break;
        }
    }
}

static void show_callout(const char *txt, float dur) {
    snprintf(g_callout, sizeof(g_callout), "%s", txt);
    g_callout_t = dur;
}

/* ----- Match & Tournament Setup ----- */

/* ----- Championship Career Season Helpers ----- */

static int career_xp_for_next(int level) {
    return 100 + (level - 1) * 65;
}

static const char *career_rank_title(int level) {
    if (level >= 9) return "HALL OF FAME LEGEND";
    if (level >= 7) return "SUPERSTAR ICON";
    if (level >= 5) return "MAIN EVENTER";
    if (level >= 3) return "RISING STAR";
    return "ROOKIE CONTENDER";
}

static const char *career_week_tier(int week) {
    if (week >= 9) return "WORLD TITLE MATCH!!";
    if (week == 8) return "#1 CONTENDER SEMI-FINAL";
    if (week >= 6) return "MAIN EVENT PPV";
    if (week >= 3) return "CONTENDER CIRCUIT";
    return "ROOKIE CIRCUIT";
}

static bool career_can_use_move(int slot, uint32_t flag) {
    if (slot == 0) {
        return (g_career.unlocked_moves & flag) != 0;
    }
    if (g_mode == MODE_CAREER) {
        if (flag == MOVE_METEOR_DIVE) return g_career.week >= 2;
        if (flag == MOVE_MUD_SHIELD)  return g_career.week >= 5;
        if (flag == MOVE_CYCLONE)     return g_career.week >= 7;
        if (flag == MOVE_OVERDRIVE)   return g_career.week >= 9;
    }
    return false;
}

static void career_check_move_unlocks(char *out_msg, size_t out_sz) {
    if (out_msg && out_sz > 0) out_msg[0] = '\0';
    if (!(g_career.unlocked_moves & MOVE_METEOR_DIVE) && (g_career.level >= 2 || g_career.week >= 1)) {
        g_career.unlocked_moves |= MOVE_METEOR_DIVE;
        if (out_msg) snprintf(out_msg, out_sz, "UNLOCKED: METEOR MUD DIVE (DASH+MUD)!");
    }
    if (!(g_career.unlocked_moves & MOVE_MUD_SHIELD) && (g_career.level >= 4 || g_career.week >= 3)) {
        g_career.unlocked_moves |= MOVE_MUD_SHIELD;
        if (out_msg) snprintf(out_msg, out_sz, "UNLOCKED: MUD SHIELD COUNTER (BLK+MUD)!");
    }
    if (!(g_career.unlocked_moves & MOVE_CYCLONE) && (g_career.level >= 6 || g_career.week >= 5)) {
        g_career.unlocked_moves |= MOVE_CYCLONE;
        if (out_msg) snprintf(out_msg, out_sz, "UNLOCKED: LIGHTNING CYCLONE (L1+R1)!");
    }
    if (!(g_career.unlocked_moves & MOVE_OVERDRIVE) && (g_career.level >= 8 || g_career.week >= 7)) {
        g_career.unlocked_moves |= MOVE_OVERDRIVE;
        if (out_msg) snprintf(out_msg, out_sz, "UNLOCKED: CHAMPION OVERDRIVE (TAUNT@60%%+)!");
    }
}

static void career_generate_schedule(int fighter_idx) {
    static const int BOSSES[6] = { 3, 7, 13, 15, 16, 17 };
    bool used[ROSTER_COUNT] = { false };
    used[fighter_idx] = true;
    /* Week 10 (index 9): Reigning Champion Boss */
    int champ = BOSSES[rand() % 6];
    if (champ == fighter_idx) champ = BOSSES[(rand() % 5) + 1];
    if (champ == fighter_idx) champ = (fighter_idx + 1) % ROSTER_COUNT;
    g_career.schedule[CAREER_WEEKS - 1] = champ;
    used[champ] = true;
    /* Week 9 (index 8): Heavyweight Semi-Boss */
    int semi = -1;
    for (int tries = 0; tries < 20; tries++) {
        int b = BOSSES[rand() % 6];
        if (!used[b]) { semi = b; break; }
    }
    if (semi < 0) {
        do { semi = rand() % ROSTER_COUNT; } while (used[semi]);
    }
    g_career.schedule[CAREER_WEEKS - 2] = semi;
    used[semi] = true;
    /* Weeks 1..8: distinct challengers */
    for (int w = 0; w < CAREER_WEEKS - 2; w++) {
        int p;
        do { p = rand() % ROSTER_COUNT; } while (used[p]);
        used[p] = true;
        g_career.schedule[w] = p;
    }
}

static void start_new_career(int fighter_idx, bool keep_evolution) {
    if (!keep_evolution) {
        int prev_titles = g_career.titles_won;
        uint32_t prev_unlocks = g_career.unlocked_moves;
        memset(&g_career, 0, sizeof(g_career));
        g_career.active = 1;
        g_career.fighter_idx = fighter_idx;
        g_career.season_num = 1;
        g_career.week = 0;
        g_career.level = 1;
        g_career.xp = 0;
        g_career.skill_pts = 2; /* Starter upgrade points! */
        g_career.titles_won = prev_titles;
        g_career.unlocked_moves = prev_unlocks;
    } else {
        g_career.active = 1;
        g_career.season_num++;
        g_career.week = 0;
        g_career.season_wins = 0;
        g_career.season_losses = 0;
    }
    career_generate_schedule(g_career.fighter_idx);
    g_career_season_complete = false;
    g_career_cursor = 0;
    g_p1_idx = g_career.fighter_idx;
    g_p2_idx = g_career.schedule[g_career.week];
    write_save();
    g_screen = SCR_CAREER;
}

static void init_fighter(int slot, int roster_idx, float x, float y, int facing) {
    Fighter *f = &g_f[slot];
    memset(f, 0, sizeof(Fighter));
    f->roster_idx = roster_idx;
    f->x = x; f->y = y;
    f->facing = facing;
    f->max_hp = ROSTER[roster_idx].max_hp;
    if (g_mode == MODE_DEATH) f->max_hp *= 0.85f;
    if (g_mode == MODE_SURVIVAL && slot == 1) {
        float wscale = 1.0f + fminf(0.45f, (float)(g_survival_wave - 1) * 0.05f);
        if (g_survival_wave % 5 == 0) wscale += 0.15f;
        f->max_hp *= wscale;
    }
    if (g_mode == MODE_CAREER) {
        if (slot == 0) {
            f->max_hp += (float)g_career.st_hp * 10.0f;
        } else {
            float cscale = 1.0f + (float)g_career.week * 0.06f + (float)(g_career.season_num - 1) * 0.14f;
            if (g_career.week == CAREER_WEEKS - 1) cscale += 0.18f;
            f->max_hp *= cscale;
        }
    }
    f->hp = f->max_hp;
    f->hp_trail = f->max_hp;
    f->stam = 100.0f;
    f->hype = (g_mode == MODE_CAREER && slot == 0) ? fminf(50.0f, 15.0f + (float)g_career.st_hype * 2.5f) : 15.0f;
    f->held_prop = PROP_NONE;
    f->buf_bind = -1;
    f->buf_t = 0.0f;
    f->smart_cycle = 0;
    f->ai_want_x = x;
    f->ai_want_y = y;
}

static void start_bout_round(void) {
    memset(g_globs, 0, sizeof(g_globs));
    memset(g_parts, 0, sizeof(g_parts));
    memset(g_ripples, 0, sizeof(g_ripples));
    memset(g_popups, 0, sizeof(g_popups));
    memset(g_props, 0, sizeof(g_props));
    memset(g_geysers, 0, sizeof(g_geysers));

    init_fighter(0, g_bout_p1_r, 410.0f, 470.0f, +1);
    init_fighter(1, g_bout_p2_r, 870.0f, 470.0f, -1);

    if (g_mode == MODE_SURVIVAL && g_bout_round == 1 && g_survival_wave > 1 && g_survival_carry_hp > 0.0f) {
        g_f[0].hp = clampf(g_survival_carry_hp, 15.0f, g_f[0].max_hp);
        g_f[0].hp_trail = g_f[0].hp;
        g_f[0].hype = clampf(g_survival_carry_hype, 0.0f, 100.0f);
    }

    g_match_timer = ROUND_TIME_SECS;
    g_round_score[0] = 0;
    g_round_score[1] = 0;
    g_round_over_t = 0.0f;
    g_hitstop = 0.0f;
    g_slowmo_t = 0.0f;
    g_shake = 0.0f;
    g_ko_cinematic = false;
    g_ko_t = 0.0f;
    g_fin_banner_t = 0.0f;
    g_prop_spawn_t = frand_range(7.0f, 11.0f);
    g_geyser_spawn_t = frand_range(8.5f, 12.5f);
    g_in_grapple = false;
    g_in_pin = false;
    g_finish_her = false;
    g_fatality_anim = false;
    g_screen = SCR_COMBAT;

    char rmsg[72];
    if (g_bout_round == 3) {
        snprintf(rmsg, sizeof(rmsg), "FINAL ROUND 3 - BOING!! FIGHT!!");
    } else if (g_mode == MODE_SURVIVAL && g_bout_round == 1) {
        snprintf(rmsg, sizeof(rmsg), "WAVE %d ROUND 1 - BOING!! FIGHT!!", g_survival_wave);
    } else {
        snprintf(rmsg, sizeof(rmsg), "ROUND %d OF 3 - BOING!! FIGHT!!", g_bout_round);
    }
    trigger_boing_gong(rmsg, false);
    spawn_lego_studs(640.0f, 340.0f, 16);
}

static void start_match(int p1_r, int p2_r) {
    g_bout_p1_r = p1_r;
    g_bout_p2_r = p2_r;
    g_bout_round = 1;
    g_round_wins[0] = 0;
    g_round_wins[1] = 0;
    g_total_score[0] = 0;
    g_total_score[1] = 0;
    g_match_catches = 0;
    g_match_slams = 0;
    g_match_max_combo = 0;
    start_bout_round();
}

static int pick_survival_opponent(int player_idx) {
    static const int BOSSES[6] = { 3, 7, 13, 15, 16, 17 };
    if (g_survival_wave % 5 == 0) {
        for (int tries = 0; tries < 12; tries++) {
            int b = BOSSES[rand() % 6];
            if (b != player_idx) return b;
        }
    }
    int avail = 0;
    for (int i = 0; i < ROSTER_COUNT; i++) {
        if (i != player_idx && !g_survival_used[i]) avail++;
    }
    if (avail == 0) {
        memset(g_survival_used, 0, sizeof(g_survival_used));
        g_survival_used[player_idx] = true;
    }
    int pick;
    do { pick = rand() % ROSTER_COUNT; } while (pick == player_idx || g_survival_used[pick]);
    g_survival_used[pick] = true;
    return pick;
}

static void start_survival(int player_idx) {
    memset(g_survival_used, 0, sizeof(g_survival_used));
    g_survival_used[player_idx] = true;
    g_survival_wave = 1;
    g_survival_kills = 0;
    g_survival_carry_hp = -1.0f;
    g_survival_carry_hype = 15.0f;
    g_two_player = false;
    g_p2_idx = pick_survival_opponent(player_idx);
    start_match(player_idx, g_p2_idx);
}

static void start_survival_next_wave(void) {
    g_survival_wave++;
    g_p2_idx = pick_survival_opponent(g_p1_idx);
    start_match(g_p1_idx, g_p2_idx);
}

static void start_tournament(int player_idx, int first_rival_idx) {
    memset(&g_tourney, 0, sizeof(g_tourney));
    g_tourney.slots[0] = player_idx;
    if (first_rival_idx == player_idx) first_rival_idx = (player_idx + 1) % ROSTER_COUNT;
    g_tourney.slots[1] = first_rival_idx;
    bool used[ROSTER_COUNT] = {false};
    used[player_idx] = true;
    used[first_rival_idx] = true;
    for (int i = 2; i < 8; i++) {
        int pick;
        do { pick = rand() % ROSTER_COUNT; } while (used[pick]);
        used[pick] = true;
        g_tourney.slots[i] = pick;
    }
    for (int i = 0; i < 4; i++) g_tourney.qf_winners[i] = -1;
    for (int i = 0; i < 2; i++) g_tourney.sf_winners[i] = -1;
    g_tourney.champion = -1;
    g_tourney.round = 0;
    g_screen = SCR_BRACKET;
}

static int get_tourney_opponent(void) {
    if (g_tourney.round == 0) return g_tourney.slots[1];
    if (g_tourney.round == 1) return g_tourney.qf_winners[1];
    return g_tourney.sf_winners[1];
}

static void finish_match(int winner, const char *method) {
    g_winner = winner;
    snprintf(g_win_method, sizeof(g_win_method), "%s", method);
    g_save.matches_played++;
    g_save.total_catches += g_match_catches;
    g_save.total_slams += g_match_slams;
    if (winner == 0) g_save.matches_won++;

    if (g_mode == MODE_TOURNEY && winner == 0) {
        if (g_tourney.round == 0) {
            g_tourney.qf_winners[0] = g_tourney.slots[0];
            g_tourney.qf_winners[1] = g_tourney.slots[(rand() & 1) ? 2 : 3];
            g_tourney.qf_winners[2] = g_tourney.slots[(rand() & 1) ? 4 : 5];
            g_tourney.qf_winners[3] = g_tourney.slots[(rand() & 1) ? 6 : 7];
            g_tourney.round = 1;
        } else if (g_tourney.round == 1) {
            g_tourney.sf_winners[0] = g_tourney.qf_winners[0];
            g_tourney.sf_winners[1] = g_tourney.qf_winners[(rand() & 1) ? 2 : 3];
            g_tourney.round = 2;
        } else {
            g_tourney.champion = g_tourney.sf_winners[0];
            g_save.cups_won++;
            g_save.vip_unlocked = 1;
            write_save();
            g_screen = SCR_VIP;
            trigger_commentary(VO_VIP1, "BUTT-HEAD", "WHOA! MR. GOLDEN ROSE! YOU ARE THE MUD CHAMPION!");
            play_sfx(g_sfx_bell);
            return;
        }
    }

    if (g_mode == MODE_SURVIVAL && winner == 0) {
        g_survival_kills++;
        if (g_survival_kills > g_save.best_survival) {
            g_save.best_survival = g_survival_kills;
        }
        g_survival_carry_hp = fminf(g_f[0].max_hp, g_f[0].hp + g_f[0].max_hp * 0.35f);
        g_survival_carry_hype = g_f[0].hype * 0.50f;
    }

    if (g_mode == MODE_CAREER) {
        g_last_levels_gained = 0;
        g_last_unlock_msg[0] = '\0';
        g_career_season_complete = false;
        int xp_gain = (winner == 0)
            ? (105 + g_career.week * 18 + g_match_catches * 18 + g_match_slams * 14 + g_match_max_combo * 8)
            : (45 + g_career.week * 8 + g_match_catches * 12 + g_match_slams * 10);
        g_last_xp_gain = xp_gain;
        g_career.xp += xp_gain;

        if (winner == 0) {
            g_career.season_wins++;
            if (g_career.week >= 6) g_career.skill_pts += 1; /* PPV bonus upgrade point */
            if (g_career.week == CAREER_WEEKS - 1) {
                g_career.titles_won++;
                g_save.cups_won++;
                g_save.vip_unlocked = 1;
                g_career.skill_pts += 3;
                g_career_season_complete = true;
            } else {
                g_career.week++;
            }
        } else {
            g_career.season_losses++;
        }

        while (g_career.xp >= career_xp_for_next(g_career.level)) {
            g_career.xp -= career_xp_for_next(g_career.level);
            g_career.level++;
            g_career.skill_pts += 2;
            g_last_levels_gained++;
        }
        career_check_move_unlocks(g_last_unlock_msg, sizeof(g_last_unlock_msg));
    }

    write_save();
    g_result_cursor = 0;
    g_screen = SCR_RESULT;
    play_sfx(g_sfx_ko);
    if (winner == 0) {
        trigger_commentary(VO_WIN1, "BUTT-HEAD", "UH HUH HUH... THAT WAS AWESOME! TOTAL MUD DOMINATION!");
    } else {
        trigger_commentary(VO_WIN2, "BEAVIS", "HEH HEH... YOU GOT SLAMMED INTO THE MUD! TRY AGAIN!");
    }
}

static void end_bout_round(int winner, const char *reason, bool was_ko) {
    if (winner < 0 || winner > 1) winner = 0;
    g_round_wins[winner]++;
    if (was_ko) add_round_score(winner, 500);

    char rbanner[72];
    snprintf(rbanner, sizeof(rbanner), "BOING!! R%d: %s (%s)",
             g_bout_round, ROSTER[g_f[winner].roster_idx].name, reason);
    trigger_boing_gong(rbanner, true);

    if (g_round_wins[winner] >= 2 || g_bout_round >= 3) {
        int match_winner = (g_round_wins[0] > g_round_wins[1]) ? 0
                         : ((g_round_wins[1] > g_round_wins[0]) ? 1 : winner);
        char final_method[48];
        snprintf(final_method, sizeof(final_method), "%s (%d-%d)",
                 reason, g_round_wins[0], g_round_wins[1]);
        finish_match(match_winner, final_method);
    } else {
        g_round_over_winner = winner;
        snprintf(g_round_over_banner, sizeof(g_round_over_banner),
                 "ROUND %d TO %s BY %s!", g_bout_round, ROSTER[g_f[winner].roster_idx].name, reason);
        g_round_over_t = 2.6f;
    }
}

static void trigger_ko_cinematic(int winner, const char *method) {
    if (g_ko_cinematic) return;
    g_ko_cinematic = true;
    g_ko_t = 1.25f;
    g_ko_winner = winner;
    snprintf(g_ko_method, sizeof(g_ko_method), "%s", method);
    Fighter *loser = &g_f[1 - winner];
    const FighterDef *ldef = &ROSTER[loser->roster_idx];
    loser->action = ACT_KO;
    g_shake = 20.0f;
    show_callout("BRICK-BURST K.O.!!", 1.25f);
    spawn_mud_splash(loser->x, loser->y - 10.0f, 24);
    spawn_lego_brick_burst(loser->x, loser->y, ldef->gear1, ldef->gear2, ldef->skin, ldef->hair);
    play_sfx(g_sfx_ko);
    trigger_rumble(0, 0.35f, 1, 240);
    trigger_rumble(1, 0.35f, 1, 240);
}

/* ----- Combat Actions & Damage ----- */

static void apply_hit(int attacker_i, int victim_i, float dmg, float kb_x, float mud_add,
                      float hype_gain, const char *label, bool heavy) {
    if (g_ko_cinematic) return;
    Fighter *att = &g_f[attacker_i];
    Fighter *vic = &g_f[victim_i];
    if (vic->invuln_timer > 0.0f) return;

    if (vic->blocking && vic->action == ACT_IDLE) {
        if (vic->block_timer < (g_easy_assist ? 0.24f : 0.16f)) {
            /* Perfect Parry! */
            att->action = ACT_HITSTUN;
            att->act_timer = 0.55f;
            att->act_dur = 0.55f;
            vic->hype = clampf(vic->hype + 22.0f, 0.0f, 100.0f);
            add_round_score(victim_i, 250);
            spawn_popup(vic->x, vic->y - 105, "PERFECT PARRY! +250", 56, 220, 255, 2);
            spawn_lego_studs(vic->x, vic->y - 45, 8);
            play_sfx(g_sfx_catch);
            trigger_rumble(victim_i, 0.14f, 1, 140);
            return;
        }
        dmg *= 0.25f;
        kb_x *= 0.35f;
        mud_add *= 0.3f;
        spawn_popup(vic->x, vic->y - 90, "BLOCKED", 148, 163, 184, 2);
        play_sfx(g_sfx_block);
    } else {
        att->combo_count++;
        if (attacker_i == 0 && att->combo_count > g_match_max_combo) {
            g_match_max_combo = att->combo_count;
        }
        att->combo_window = 1.6f;
        vic->action = heavy ? ACT_DOWN : ACT_HITSTUN;
        vic->act_timer = heavy ? 0.75f : 0.30f;
        vic->act_dur = vic->act_timer;
        vic->flash_timer = 0.16f;
        play_sfx(heavy ? g_sfx_heavy : g_sfx_hit);
        g_hitstop = heavy ? 0.08f : 0.035f;
        g_shake = heavy ? 12.0f : 5.0f;
        trigger_rumble(victim_i, heavy ? 0.22f : 0.10f, 1, heavy ? 220 : 120);
        trigger_rumble(attacker_i, 0.08f, 1, 80);
        if (label && *label) {
            spawn_popup(vic->x, vic->y - 105, label,
                        heavy ? 250 : 255, heavy ? 204 : 240, heavy ? 21 : 180, heavy ? 3 : 2);
        }
    }

    float mult = ROSTER[att->roster_idx].power * (g_mode == MODE_DEATH ? 1.25f : 1.0f);
    if (att->rope_boost_t > 0.0f) mult *= 1.35f;
    if (att->overdrive_t > 0.0f) mult *= 1.35f;
    if (g_mode == MODE_CAREER) {
        if (attacker_i == 0) {
            mult *= (1.0f + (float)g_career.st_pwr * 0.045f);
            mud_add *= (1.0f + (float)g_career.st_hype * 0.06f);
            hype_gain *= (1.0f + (float)g_career.st_hype * 0.10f);
        } else {
            mult *= (1.0f + (float)g_career.week * 0.03f + (float)(g_career.season_num - 1) * 0.08f);
        }
    }
    float final_dmg = dmg * mult;
    vic->hp = fmaxf(0.0f, vic->hp - final_dmg);
    vic->mud = clampf(vic->mud + mud_add, 0.0f, 100.0f);
    vic->vx = kb_x;
    att->hype = clampf(att->hype + hype_gain, 0.0f, 100.0f);
    vic->hype = clampf(vic->hype + hype_gain * 0.45f, 0.0f, 100.0f);
    {
        int pts = (int)roundf(final_dmg * (heavy ? 18.0f : 12.0f)) + (att->combo_count > 1 ? att->combo_count * 25 : 0);
        if (vic->blocking) pts /= 3;
        add_round_score(attacker_i, pts);
    }
    spawn_mud_splash(vic->x, vic->y - 20.0f, heavy ? 14 : 7);
    spawn_lego_studs(vic->x, vic->y - 55.0f, heavy ? 10 : 4);
    if (heavy) {
        const FighterDef *vdef = &ROSTER[vic->roster_idx];
        spawn_particles_ex(vic->x, vic->y - 60.0f, 5, hex_r(vdef->gear1), hex_g(vdef->gear1), hex_b(vdef->gear1), 240.0f, 2);
    }
    if (!vic->blocking && label && label[0]) {
        char dpop[48];
        snprintf(dpop, sizeof(dpop), "%s -%d", label, (int)roundf(final_dmg));
        spawn_popup(vic->x, vic->y - 110.0f, dpop, heavy ? 250 : 255, heavy ? 204 : 255, heavy ? 21 : 255, heavy ? 3 : 2);
    }

    if (vic->hp <= 0.0f) {
        if (g_mode == MODE_DEATH && !g_finish_her && !g_fatality_anim) {
            vic->hp = 1.0f;
            vic->action = ACT_HITSTUN;
            vic->act_timer = 4.5f;
            g_finish_her = true;
            g_finish_her_t = 4.5f;
            {
                char fmsg[64];
                snprintf(fmsg, sizeof(fmsg), "FINISH HER!! PRESS %s!!", bind_name(BIND_PINFIN));
                show_callout(fmsg, 4.5f);
            }
            trigger_commentary(VO_LAUGH, "BEAVIS", "HEH HEH! FINISH HER!! HIT FINISHER FOR MUD FATALITY!!");
        } else {
            trigger_ko_cinematic(attacker_i, heavy ? "MUD KNOCKOUT!" : "KNOCKOUT!");
        }
    }
}

static void launch_mud_glob_ex(int owner_i, float angle_off, bool mega) {
    Fighter *f = &g_f[owner_i];
    Fighter *op = &g_f[1 - owner_i];
    for (int i = 0; i < MAX_GLOBS; i++) {
        if (!g_globs[i].active) {
            float dx = op->x - f->x;
            float dy = op->y - f->y;
            float ang = atan2f(dy, dx) + angle_off;
            g_globs[i].active = true;
            g_globs[i].owner = owner_i;
            g_globs[i].x = f->x + f->facing * 36.0f;
            g_globs[i].y = f->y - 10.0f;
            g_globs[i].z = 42.0f;
            g_globs[i].vx = cosf(ang) * (mega ? 590.0f : 520.0f);
            g_globs[i].vy = sinf(ang) * (mega ? 320.0f : 280.0f);
            g_globs[i].vz = mega ? 155.0f : 140.0f;
            g_globs[i].countered = false;
            g_globs[i].mega = mega;
            break;
        }
    }
}

static void launch_mud_glob_offset(int owner_i, float angle_off) {
    launch_mud_glob_ex(owner_i, angle_off, false);
}

static void launch_mud_glob(int owner_i) {
    launch_mud_glob_ex(owner_i, 0.0f, false);
    play_sfx(g_sfx_mud);
}

static bool try_catch_mud(int slot) {
    Fighter *f = &g_f[slot];
    for (int i = 0; i < MAX_GLOBS; i++) {
        MudGlob *g = &g_globs[i];
        if (g->active && g->owner != slot) {
            float d = hypotf(g->x - f->x, g->y - f->y);
            if (d < (g_easy_assist ? 175.0f : 135.0f)) {
                /* Mid-air mud catch counter! */
                Fighter *op = &g_f[1 - slot];
                float dx = op->x - f->x;
                float dy = op->y - f->y;
                float dist = fmaxf(1.0f, sqrtf(dx * dx + dy * dy));
                g->owner = slot;
                g->countered = true;
                g->vx = (dx / dist) * 760.0f;
                g->vy = (dy / dist) * 400.0f;
                g->vz = 110.0f;
                f->hype = clampf(f->hype + 28.0f, 0.0f, 100.0f);
                add_round_score(slot, 300);
                if (slot == 0) g_match_catches++;
                g_hitstop = 0.07f;
                g_slowmo_t = 0.30f;
                spawn_popup(f->x, f->y - 115, "MUD CATCH! +300", 250, 204, 21, 3);
                spawn_lego_studs(f->x, f->y - 45, 12);
                play_sfx(g_sfx_catch);
                trigger_rumble(slot, 0.16f, 1, 180);
                trigger_commentary(VO_TRICK1, "BEAVIS", "WHOA! MID-AIR MUD CATCH COUNTER! HEH HEH!");
                return true;
            }
        }
    }
    return false;
}

static void start_action(int slot, FighterAction act, float dur) {
    Fighter *f = &g_f[slot];
    f->action = act;
    f->act_timer = dur;
    f->act_dur = dur;
    f->act_hit_done = false;
    f->blocking = false;
}

static void assist_align_fighter(Fighter *f, const Fighter *op, float max_lunge) {
    if (!g_easy_assist) return;
    float dx = op->x - f->x;
    float dy = op->y - f->y;
    f->facing = (dx >= 0.0f) ? +1 : -1;
    /* Gentle Y-axis alignment so strikes/specials don't whiff by a few pixels on the 2.5D plane */
    if (fabsf(dy) < 75.0f) {
        f->y = clampf(f->y + clampf(dy, -26.0f, 26.0f) * 0.55f, ARENA_TOP, ARENA_BOT);
    }
    /* Slight forward lunge when just outside melee range */
    if (fabsf(dx) > 78.0f && fabsf(dx) < max_lunge) {
        f->vx = (float)f->facing * 260.0f;
    }
}

static void handle_fighter_commands(int slot, const PadState *p, const PadState *prev) {
    Fighter *f = &g_f[slot];
    Fighter *op = &g_f[1 - slot];

    if (g_fatality_anim || g_ko_cinematic) return;

    /* Grapple mash mode: 3 throw choices (GRAPPLE=Slam, STRIKE=Suplex, MUD=Mud Dunk) */
    if (g_in_grapple) {
        bool m_slam   = bind_just_pressed(p, prev, BIND_GRAPPLE) || (p->cross && !prev->cross);
        bool m_suplex = bind_just_pressed(p, prev, BIND_STRIKE);
        bool m_dunk   = bind_just_pressed(p, prev, BIND_MUD);
        if (m_slam || m_suplex || m_dunk) {
            if (m_suplex) g_grapple_choice[slot] = 1;
            else if (m_dunk) g_grapple_choice[slot] = 2;
            else g_grapple_choice[slot] = 0;
            float mgain = g_easy_assist ? 12.0f : 8.0f;
            g_grapple_meter += (slot == 0 ? mgain : -mgain);
            g_shake = 3.0f;
            play_sfx(g_sfx_menu);
        }
        return;
    }

    /* Pinfall mash mode */
    if (g_in_pin) {
        if (slot != g_pin_attacker &&
            (bind_just_pressed(p, prev, BIND_DASH) ||
             bind_just_pressed(p, prev, BIND_STRIKE) ||
             (p->cross && !prev->cross))) {
            g_pin_escape += g_easy_assist ? 22.0f : 16.0f;
            play_sfx(g_sfx_menu);
        }
        return;
    }

    /* Finish Her Fatality */
    if (g_finish_her && f->hp > 1.5f &&
        (bind_just_pressed(p, prev, BIND_PINFIN) || (g_easy_assist && bind_just_pressed(p, prev, BIND_STRIKE)))) {
        g_finish_her = false;
        g_fatality_anim = true;
        g_fatality_t = 1.6f;
        g_winner = slot;
        show_callout("MUD-PIT METEOR FATALITY!!", 1.6f);
        g_shake = 20.0f;
        spawn_mud_splash(op->x, op->y, 45);
        spawn_particles(op->x, op->y - 40, 35, 239, 68, 68, 340.0f);
        play_sfx(g_sfx_ko);
        trigger_rumble(0, 0.45f, 1, 255);
        trigger_rumble(1, 0.45f, 1, 255);
        trigger_commentary(VO_SLAM2, "BUTT-HEAD", "WHOA! FATALITY! SHE GOT BURIED IN THE MUD!");
        return;
    }

    /* 160ms Input Buffer: capture slightly-early button presses during recovery instead of dropping them! */
    if (f->action != ACT_IDLE && f->action != ACT_DASH) {
        if (g_easy_assist) {
            static const BindAct BUF_LIST[6] = {
                BIND_PINFIN, BIND_STRIKE, BIND_GRAPPLE, BIND_MUD, BIND_SPINKICK, BIND_RANA
            };
            for (int k = 0; k < 6; k++) {
                if (bind_just_pressed(p, prev, BUF_LIST[k])) {
                    f->buf_bind = (int)BUF_LIST[k];
                    f->buf_t = 0.16f;
                    break;
                }
            }
        }
        return;
    }

    /* Consume buffered input on first free frame */
    bool trig_strike   = bind_just_pressed(p, prev, BIND_STRIKE);
    bool trig_grapple  = bind_just_pressed(p, prev, BIND_GRAPPLE);
    bool trig_mud      = bind_just_pressed(p, prev, BIND_MUD);
    bool trig_pinfin   = bind_just_pressed(p, prev, BIND_PINFIN);
    bool trig_spinkick = bind_just_pressed(p, prev, BIND_SPINKICK);
    bool trig_rana     = bind_just_pressed(p, prev, BIND_RANA);
    if (g_easy_assist && f->buf_t > 0.0f && f->buf_bind >= 0) {
        if (f->buf_bind == BIND_STRIKE)   trig_strike = true;
        if (f->buf_bind == BIND_GRAPPLE)  trig_grapple = true;
        if (f->buf_bind == BIND_MUD)      trig_mud = true;
        if (f->buf_bind == BIND_PINFIN)   trig_pinfin = true;
        if (f->buf_bind == BIND_SPINKICK) trig_spinkick = true;
        if (f->buf_bind == BIND_RANA)     trig_rana = true;
        f->buf_bind = -1;
        f->buf_t = 0.0f;
    }

    float stam_mult = (slot == 0 && g_mode == MODE_CAREER)
        ? fmaxf(0.55f, 1.0f - (float)g_career.st_stam * 0.04f)
        : 1.0f;

    /* Unlockable Move #2: COUNTER MUD SHIELD (BLOCK + MUD while guarding, or BLOCK + L1 in Easy Mode!) */
    if (bind_held(p, BIND_BLOCK) && f->action == ACT_IDLE) {
        if (career_can_use_move(slot, MOVE_MUD_SHIELD) &&
            (trig_mud || (g_easy_assist && trig_spinkick)) && f->stam >= 22.0f * stam_mult) {
            f->stam -= 22.0f * stam_mult;
            f->invuln_timer = 0.42f;
            start_action(slot, ACT_MUD_SHIELD, 0.44f);
            spawn_popup(f->x, f->y - 115, "MUD SHIELD COUNTER!!", 56, 220, 255, 3);
            spawn_particles(f->x, f->y - 45, 20, 56, 220, 255, 250.0f);
            play_sfx(g_sfx_catch);
            trigger_rumble(slot, 0.14f, 1, 150);
            return;
        }
        if (!f->blocking) f->block_timer = 0.0f;
        f->blocking = true;
        return;
    } else {
        f->blocking = false;
    }

    /* Unlockable Move #3: LIGHTNING MUD CYCLONE (L1 + R1 simultaneously!) */
    if (career_can_use_move(slot, MOVE_CYCLONE) && f->action == ACT_IDLE &&
        ((p->l1 && p->r1) && (!prev->l1 || !prev->r1)) && f->stam >= 30.0f * stam_mult) {
        f->stam -= 30.0f * stam_mult;
        assist_align_fighter(f, op, 220.0f);
        f->vx = (float)f->facing * 360.0f;
        start_action(slot, ACT_CYCLONE, 0.52f);
        g_slowmo_t = 0.28f;
        show_callout("LIGHTNING MUD CYCLONE!!", 1.3f);
        spawn_particles(f->x, f->y - 50, 24, 56, 220, 255, 290.0f);
        play_sfx(g_sfx_geyser);
        trigger_rumble(slot, 0.22f, 1, 200);
        return;
    }

    /* Sprint Dash */
    if (bind_just_pressed(p, prev, BIND_DASH) && f->action == ACT_IDLE && f->stam >= 16.0f * stam_mult) {
        f->stam -= 16.0f * stam_mult;
        float dx = (fabsf(p->ax) > 0.1f || fabsf(p->ay) > 0.1f) ? p->ax : (float)f->facing;
        float dy = p->ay;
        float len = fmaxf(0.01f, sqrtf(dx * dx + dy * dy));
        float dspd = (slot == 0 && g_mode == MODE_CAREER) ? (1.0f + (float)g_career.st_spd * 0.03f) : 1.0f;
        f->vx = (dx / len) * 650.0f * dspd;
        f->vy = (dy / len) * 380.0f * dspd;
        f->invuln_timer = 0.18f;
        start_action(slot, ACT_DASH, 0.22f);
        spawn_mud_splash(f->x, f->y, 6);
        return;
    }

    /* Strike / Dropkick */
    if (trig_strike) {
        assist_align_fighter(f, op, 165.0f);
        if (f->action == ACT_DASH) {
            start_action(slot, ACT_SPINKICK, 0.34f);
            spawn_popup(f->x, f->y - 95, "DROPKICK!", 56, 220, 255, 2);
            return;
        }
        f->combo_step = (f->combo_window > 0.0f) ? ((f->combo_step + 1) % 3) : 0;
        f->combo_window = 0.85f;
        start_action(slot, ACT_STRIKE, f->combo_step == 2 ? 0.32f : 0.22f);
        return;
    }

    /* Grapple Lockup (or Sliding Mud Sweep during Sprint Dash!) */
    if (trig_grapple) {
        if (f->action == ACT_DASH) {
            assist_align_fighter(f, op, 190.0f);
            start_action(slot, ACT_SWEEP, 0.34f);
            spawn_popup(f->x, f->y - 95, "MUD SWEEP!", 56, 220, 255, 2);
            play_sfx(g_sfx_mud);
            return;
        }
        if (f->action != ACT_IDLE) return;
        float dist = hypotf(op->x - f->x, op->y - f->y);
        if (dist < (g_easy_assist ? 155.0f : 130.0f) && op->action != ACT_DOWN && op->action != ACT_KO) {
            g_in_grapple = true;
            g_grapple_meter = 50.0f;
            g_grapple_timer = 2.6f;
            g_grapple_choice[0] = 0;
            g_grapple_choice[1] = 0;
            float mx = (f->x + op->x) * 0.5f;
            float my = (f->y + op->y) * 0.5f;
            f->x = mx - 28.0f * (slot == 0 ? 1 : -1);
            op->x = mx + 28.0f * (slot == 0 ? 1 : -1);
            f->y = op->y = my;
            f->action = ACT_GRAPPLE;
            op->action = ACT_GRAPPLE;
            {
                char gmsg[80];
                snprintf(gmsg, sizeof(gmsg), "GRAPPLE! %s:SLAM  %s:SUPLEX  %s:DUNK!",
                         bind_short(BIND_GRAPPLE), bind_short(BIND_STRIKE), bind_short(BIND_MUD));
                show_callout(gmsg, 1.8f);
            }
            play_sfx(g_sfx_mud);
            return;
        } else {
            assist_align_fighter(f, op, 165.0f);
            start_action(slot, ACT_STRIKE, 0.24f);
            return;
        }
    }

    /* Mud Throw / Mid-Air Catch Counter / Unlockable METEOR MUD DIVE (Dash + Mud) / Mega Bucket / Triple Volley */
    if (trig_mud) {
        if (f->action == ACT_DASH && career_can_use_move(slot, MOVE_METEOR_DIVE) && f->stam >= 20.0f * stam_mult) {
            f->stam -= 20.0f * stam_mult;
            assist_align_fighter(f, op, 260.0f);
            f->vx = (float)f->facing * 450.0f;
            start_action(slot, ACT_METEOR_DIVE, 0.48f);
            spawn_popup(f->x, f->y - 115, "METEOR MUD DIVE!!", 248, 113, 113, 3);
            play_sfx(g_sfx_heavy);
            return;
        }
        if (f->action != ACT_IDLE) return;
        if (try_catch_mud(slot)) return;
        if (f->held_prop == PROP_BUCKET) {
            f->held_prop = PROP_NONE;
            start_action(slot, ACT_THROW, 0.34f);
            launch_mud_glob_ex(slot, 0.0f, true);
            play_sfx(g_sfx_geyser);
            spawn_popup(f->x, f->y - 110, "TIDAL MUD DUMP!!", 250, 204, 21, 3);
            trigger_rumble(slot, 0.14f, 1, 160);
            return;
        }
        if (f->combo_window > 0.0f && f->stam >= 24.0f * stam_mult) {
            f->stam -= 24.0f * stam_mult;
            f->combo_window = 0.0f;
            start_action(slot, ACT_THROW, 0.34f);
            launch_mud_glob_offset(slot, -0.22f);
            launch_mud_glob_offset(slot,  0.00f);
            launch_mud_glob_offset(slot, +0.22f);
            play_sfx(g_sfx_mud);
            spawn_popup(f->x, f->y - 108, "TRIPLE MUD VOLLEY!", 250, 204, 21, 2);
            return;
        }
        if (f->stam >= 14.0f * stam_mult) {
            f->stam -= 14.0f * stam_mult;
            start_action(slot, ACT_THROW, 0.28f);
            launch_mud_glob(slot);
        }
        return;
    }

    /* Easy L1 Special: Meteor Dive if Dashing, else Spin Kick! */
    if (trig_spinkick && f->stam >= 20.0f * stam_mult) {
        if (g_easy_assist && f->action == ACT_DASH && career_can_use_move(slot, MOVE_METEOR_DIVE)) {
            f->stam -= 20.0f * stam_mult;
            assist_align_fighter(f, op, 260.0f);
            f->vx = (float)f->facing * 450.0f;
            start_action(slot, ACT_METEOR_DIVE, 0.48f);
            spawn_popup(f->x, f->y - 115, "METEOR MUD DIVE!!", 248, 113, 113, 3);
            play_sfx(g_sfx_heavy);
            return;
        }
        if (f->action == ACT_IDLE) {
            f->stam -= 20.0f * stam_mult;
            assist_align_fighter(f, op, 180.0f);
            start_action(slot, ACT_SPINKICK, 0.36f);
            return;
        }
    }

    /* Easy R1 Special: Lightning Cyclone (if unlocked & enough stam), else Hurricanrana! */
    if (trig_rana && f->action == ACT_IDLE) {
        if (g_easy_assist && career_can_use_move(slot, MOVE_CYCLONE) && f->stam >= 30.0f * stam_mult) {
            f->stam -= 30.0f * stam_mult;
            assist_align_fighter(f, op, 220.0f);
            f->vx = (float)f->facing * 360.0f;
            start_action(slot, ACT_CYCLONE, 0.52f);
            g_slowmo_t = 0.28f;
            show_callout("LIGHTNING MUD CYCLONE!!", 1.3f);
            spawn_particles(f->x, f->y - 50, 24, 56, 220, 255, 290.0f);
            play_sfx(g_sfx_geyser);
            trigger_rumble(slot, 0.22f, 1, 200);
            return;
        }
        if (f->stam >= 24.0f * stam_mult) {
            f->stam -= 24.0f * stam_mult;
            assist_align_fighter(f, op, 200.0f);
            f->vx = (float)f->facing * 420.0f;
            start_action(slot, ACT_RANA, 0.42f);
            return;
        }
    }

    /* The Bunghole Special */
    if (bind_just_pressed(p, prev, BIND_BUNGHOLE) && f->action == ACT_IDLE && f->stam >= 30.0f * stam_mult) {
        f->stam -= 30.0f * stam_mult;
        assist_align_fighter(f, op, 220.0f);
        start_action(slot, ACT_BUNGHOLE, 0.48f);
        show_callout("THE BUNGHOLE SPECIAL!!", 1.4f);
        trigger_commentary((rand() & 1) ? VO_BUNG1 : VO_BUNG2, "BEAVIS",
                           "I AM CORNHOLIO! I NEED TP FOR MY BUNGHOLE!!");
        return;
    }

    /* Crowd Taunt (or Unlockable Move #4: CHAMPION OVERDRIVE when HYPE >= 60%!) */
    if (bind_just_pressed(p, prev, BIND_TAUNT) && f->action == ACT_IDLE) {
        if (career_can_use_move(slot, MOVE_OVERDRIVE) && f->hype >= 60.0f && f->overdrive_t <= 0.0f) {
            f->overdrive_t = 8.0f;
            f->stam = 100.0f;
            start_action(slot, ACT_TAUNT, 0.36f);
            g_slowmo_t = 0.28f;
            show_callout("CHAMPION OVERDRIVE!! (+35% DMG & SPD!)", 1.7f);
            spawn_popup(f->x, f->y - 120, "CHAMPION OVERDRIVE!!", 250, 204, 21, 3);
            spawn_particles(f->x, f->y - 60, 30, 250, 204, 21, 310.0f);
            play_sfx(g_sfx_bell);
            trigger_rumble(slot, 0.25f, 1, 220);
            trigger_commentary(VO_VIP1, "BUTT-HEAD", "WHOA!! GOLDEN CHAMPION OVERDRIVE!! THIS IS INSANE!!");
            return;
        }
        start_action(slot, ACT_TAUNT, 0.45f);
        float th = 22.0f * ((slot == 0 && g_mode == MODE_CAREER) ? (1.0f + (float)g_career.st_hype * 0.08f) : 1.0f);
        f->hype = clampf(f->hype + th, 0.0f, 100.0f);
        spawn_popup(f->x, f->y - 105, "TAUNT +HYPE!", 250, 204, 21, 2);
        trigger_commentary(VO_TAUNT1, "BUTT-HEAD", "UH HUH HUH... CHECK OUT THAT TAUNT!");
        return;
    }

    /* Pinfall / Signature Finisher / SMART 1-BUTTON SPECIAL (Easy Assist!) */
    if (trig_pinfin && f->action == ACT_IDLE) {
        float dist = hypotf(op->x - f->x, op->y - f->y);
        if (f->hype >= 100.0f && dist < (g_easy_assist ? 290.0f : 230.0f)) {
            f->hype = 0.0f;
            assist_align_fighter(f, op, 290.0f);
            f->vx = (float)f->facing * 320.0f;
            start_action(slot, ACT_FINISHER, 0.62f);
            g_slowmo_t = 0.42f;
            g_fin_banner_t = 1.40f;
            g_fin_banner_slot = slot;
            snprintf(g_fin_banner_name, sizeof(g_fin_banner_name), "%s!!", ROSTER[f->roster_idx].finisher);
            show_callout(g_fin_banner_name, 1.5f);
            trigger_commentary(VO_SLAM1, "BUTT-HEAD", "WHOA! SIGNATURE MUD FINISHER!!");
            return;
        }
        if (g_mode != MODE_DEATH && op->action == ACT_DOWN && dist < (g_easy_assist ? 175.0f : 130.0f) && op->hp < op->max_hp * 0.45f) {
            g_in_pin = true;
            g_pin_attacker = slot;
            g_pin_progress = 0.0f;
            g_pin_escape = 0.0f;
            show_callout("PINFALL ATTEMPT!! 1... 2... 3!", 2.5f);
            play_sfx(g_sfx_bell);
            return;
        }
        /* Easy 1-Button Smart Special on TRIANGLE when Finisher/Pin isn't active! */
        if (g_easy_assist) {
            if (career_can_use_move(slot, MOVE_OVERDRIVE) && f->hype >= 60.0f && f->overdrive_t <= 0.0f) {
                f->overdrive_t = 8.0f;
                f->stam = 100.0f;
                start_action(slot, ACT_TAUNT, 0.36f);
                g_slowmo_t = 0.28f;
                show_callout("CHAMPION OVERDRIVE!! (+35% DMG & SPD!)", 1.7f);
                spawn_popup(f->x, f->y - 120, "CHAMPION OVERDRIVE!!", 250, 204, 21, 3);
                spawn_particles(f->x, f->y - 60, 30, 250, 204, 21, 310.0f);
                play_sfx(g_sfx_bell);
                trigger_rumble(slot, 0.25f, 1, 220);
                return;
            }
            assist_align_fighter(f, op, 220.0f);
            int cyc = (f->smart_cycle++) % 3;
            if (cyc == 0 && f->stam >= 28.0f * stam_mult) {
                f->stam -= 28.0f * stam_mult;
                if (career_can_use_move(slot, MOVE_CYCLONE)) {
                    f->vx = (float)f->facing * 360.0f;
                    start_action(slot, ACT_CYCLONE, 0.52f);
                    show_callout("LIGHTNING MUD CYCLONE!!", 1.2f);
                    play_sfx(g_sfx_geyser);
                } else {
                    start_action(slot, ACT_BUNGHOLE, 0.48f);
                    show_callout("THE BUNGHOLE SPECIAL!!", 1.2f);
                    trigger_commentary((rand() & 1) ? VO_BUNG1 : VO_BUNG2, "BEAVIS",
                                       "I AM CORNHOLIO! I NEED TP FOR MY BUNGHOLE!!");
                }
                return;
            } else if (cyc == 1 && f->stam >= 22.0f * stam_mult) {
                f->stam -= 22.0f * stam_mult;
                if (career_can_use_move(slot, MOVE_METEOR_DIVE)) {
                    f->vx = (float)f->facing * 450.0f;
                    start_action(slot, ACT_METEOR_DIVE, 0.48f);
                    spawn_popup(f->x, f->y - 115, "METEOR MUD DIVE!!", 248, 113, 113, 3);
                    play_sfx(g_sfx_heavy);
                } else {
                    f->vx = (float)f->facing * 420.0f;
                    start_action(slot, ACT_RANA, 0.42f);
                }
                return;
            } else if (f->stam >= 18.0f * stam_mult) {
                f->stam -= 18.0f * stam_mult;
                start_action(slot, ACT_SPINKICK, 0.36f);
                return;
            }
        }
    }
}

/* ----- CPU AI ----- */

static void update_cpu(float dt) {
    Fighter *cpu = &g_f[1];
    Fighter *p1  = &g_f[0];

    static const float DIFF_AGGRO[3]   = { 0.72f, 1.00f, 1.28f };
    static const float DIFF_CATCH[3]   = { 0.020f, 0.055f, 0.115f };
    static const float DIFF_GRAPPLE[3] = { 0.72f, 1.00f, 1.28f };
    static const float DIFF_SPEED[3]   = { 0.88f, 1.00f, 1.12f };
    int d_idx = (g_cpu_diff >= 0 && g_cpu_diff < 3) ? g_cpu_diff : 1;

    if (g_in_grapple) {
        float diff = ((g_mode == MODE_TOURNEY) ? (13.0f + g_tourney.round * 4.5f) : 16.0f) * DIFF_GRAPPLE[d_idx];
        g_grapple_meter -= diff * dt;
        return;
    }
    if (g_in_pin && g_pin_attacker == 0) {
        float chance = (cpu->hp / cpu->max_hp) * 26.0f * DIFF_GRAPPLE[d_idx];
        g_pin_escape += chance * dt;
        return;
    }
    if (g_finish_her || g_fatality_anim || g_ko_cinematic) return;
    if (cpu->action != ACT_IDLE) return;

    /* Try to catch incoming player mud glob */
    for (int i = 0; i < MAX_GLOBS; i++) {
        if (g_globs[i].active && g_globs[i].owner == 0) {
            if (hypotf(g_globs[i].x - cpu->x, g_globs[i].y - cpu->y) < 110.0f && frand01() < DIFF_CATCH[d_idx]) {
                try_catch_mud(1);
                return;
            }
        }
    }

    cpu->ai_think -= dt;
    float dx = p1->x - cpu->x;
    float dy = p1->y - cpu->y;
    float dist = hypotf(dx, dy);

    if (cpu->ai_think <= 0.0f) {
        float base_aggro = (g_mode == MODE_TOURNEY)
            ? (0.35f + 0.12f * g_tourney.round)
            : (g_mode == MODE_SURVIVAL
                ? fminf(0.75f, 0.36f + 0.045f * (float)(g_survival_wave - 1))
                : (g_mode == MODE_CAREER
                    ? fminf(0.80f, 0.34f + 0.045f * (float)g_career.week + 0.06f * (float)(g_career.season_num - 1))
                    : 0.42f));
        float aggro = base_aggro * DIFF_AGGRO[d_idx];
        cpu->ai_think = frand_range(d_idx == 2 ? 0.12f : 0.18f, d_idx == 0 ? 0.58f : (d_idx == 2 ? 0.30f : 0.45f));
        cpu->blocking = false;

        if (cpu->hype >= 100.0f && dist < 215.0f) {
            cpu->hype = 0.0f;
            start_action(1, ACT_FINISHER, 0.62f);
            g_slowmo_t = 0.40f;
            g_fin_banner_t = 1.35f;
            g_fin_banner_slot = 1;
            snprintf(g_fin_banner_name, sizeof(g_fin_banner_name), "%s!!", ROSTER[cpu->roster_idx].finisher);
            show_callout(g_fin_banner_name, 1.4f);
            return;
        }
        if (cpu->held_prop == PROP_BUCKET && dist > 150.0f && frand01() < 0.65f) {
            cpu->held_prop = PROP_NONE;
            start_action(1, ACT_THROW, 0.34f);
            launch_mud_glob_ex(1, 0.0f, true);
            play_sfx(g_sfx_geyser);
            spawn_popup(cpu->x, cpu->y - 110, "TIDAL MUD DUMP!!", 250, 204, 21, 3);
            return;
        }
        if (dist < (cpu->held_prop == PROP_CHAIR ? 148.0f : 115.0f)) {
            float roll = frand01();
            if (cpu->held_prop == PROP_CHAIR || roll < aggro * 0.65f) {
                start_action(1, ACT_STRIKE, 0.25f);
                return;
            } else if (roll < aggro * 0.95f && cpu->stam >= 20.0f) {
                cpu->stam -= 20.0f;
                start_action(1, ACT_SPINKICK, 0.36f);
                return;
            } else if (roll < aggro * 1.15f && p1->action == ACT_IDLE) {
                g_in_grapple = true;
                g_grapple_meter = 50.0f;
                g_grapple_timer = 2.6f;
                cpu->action = ACT_GRAPPLE;
                p1->action = ACT_GRAPPLE;
                char gmsg[64];
                snprintf(gmsg, sizeof(gmsg), "MUD GRAPPLE! MASH %s!!", bind_name(BIND_GRAPPLE));
                show_callout(gmsg, 1.8f);
                return;
            } else {
                cpu->blocking = true;
                cpu->block_timer = d_idx == 2 ? 0.14f : 0.25f;
                return;
            }
        } else if (dist > 250.0f && cpu->stam >= 18.0f && frand01() < 0.32f * DIFF_AGGRO[d_idx]) {
            cpu->stam -= 18.0f;
            start_action(1, ACT_THROW, 0.28f);
            launch_mud_glob(1);
            return;
        }
        /* Opportunistically grab nearby ringside prop */
        bool chasing_prop = false;
        if (cpu->held_prop == PROP_NONE) {
            for (int k = 0; k < MAX_PROPS; k++) {
                if (g_props[k].active && hypotf(g_props[k].x - cpu->x, g_props[k].y - cpu->y) < 190.0f) {
                    cpu->ai_want_x = g_props[k].x;
                    cpu->ai_want_y = g_props[k].y;
                    chasing_prop = true;
                    break;
                }
            }
        }
        if (!chasing_prop) {
            cpu->ai_want_x = clampf(p1->x + (dx > 0 ? -85.0f : 85.0f) + frand_range(-30, 30), ARENA_LEFT + 30, ARENA_RIGHT - 30);
            cpu->ai_want_y = clampf(p1->y + frand_range(-35, 35), ARENA_TOP + 20, ARENA_BOT - 20);
        }
    }

    if (!cpu->blocking) {
        float tx = cpu->ai_want_x - cpu->x;
        float ty = cpu->ai_want_y - cpu->y;
        float td = hypotf(tx, ty);
        if (td > 14.0f) {
            float spd = 225.0f * ROSTER[cpu->roster_idx].speed * DIFF_SPEED[d_idx];
            cpu->vx = (tx / td) * spd;
            cpu->vy = (ty / td) * spd * 0.72f;
        }
    }
}

/* ----- Combat Simulation Update ----- */

static void update_combat(float dt) {
    if (JUST_PRESSED(0, start) || (g_two_player && JUST_PRESSED(1, start))) {
        g_pause_cursor = 0;
        g_screen = SCR_PAUSE;
        play_sfx(g_sfx_menu);
        return;
    }

    if (g_callout_t > 0.0f) g_callout_t -= dt;
    if (g_comm_t > 0.0f) g_comm_t -= dt;
    if (g_fin_banner_t > 0.0f) g_fin_banner_t -= dt;
    if (g_boing_flash_t > 0.0f) g_boing_flash_t -= dt;
    if (g_shake > 0.0f) g_shake = fmaxf(0.0f, g_shake - 35.0f * dt);

    /* Intermission between rounds (after round-end BOING gong) */
    if (g_round_over_t > 0.0f) {
        g_round_over_t -= dt;
        for (int i = 0; i < MAX_PARTICLES; i++) {
            if (!g_parts[i].active) continue;
            g_parts[i].life -= dt;
            if (g_parts[i].life <= 0.0f) { g_parts[i].active = false; continue; }
            g_parts[i].x += g_parts[i].vx * dt;
            g_parts[i].y += g_parts[i].vy * dt;
            g_parts[i].vy += 540.0f * dt;
            if (g_parts[i].y > ARENA_BOT + 12.0f) {
                g_parts[i].y = ARENA_BOT + 12.0f;
                g_parts[i].vy *= -0.42f;
                g_parts[i].vx *= 0.72f;
            }
        }
        if (g_round_over_t <= 0.0f) {
            g_bout_round++;
            start_bout_round();
        }
        return;
    }

    if (g_hitstop > 0.0f) {
        g_hitstop -= dt;
        return;
    }

    /* Dramatic Slow-Motion KO Cinematic (0.22x speed before Results!) */
    if (g_ko_cinematic) {
        g_ko_t -= dt;
        float sdt = dt * 0.22f;
        for (int i = 0; i < 2; i++) {
            g_f[i].x = clampf(g_f[i].x + g_f[i].vx * sdt, ARENA_LEFT, ARENA_RIGHT);
            g_f[i].vx *= powf(0.18f, sdt);
            if (g_f[i].hp_trail > g_f[i].hp) {
                g_f[i].hp_trail = fmaxf(g_f[i].hp, g_f[i].hp_trail - 24.0f * dt);
            }
        }
        for (int i = 0; i < MAX_PARTICLES; i++) {
            if (!g_parts[i].active) continue;
            g_parts[i].life -= sdt;
            if (g_parts[i].life <= 0.0f) { g_parts[i].active = false; continue; }
            g_parts[i].x += g_parts[i].vx * sdt;
            g_parts[i].y += g_parts[i].vy * sdt;
            g_parts[i].vy += 520.0f * sdt;
        }
        for (int i = 0; i < MAX_RIPPLES; i++) {
            if (!g_ripples[i].active) continue;
            g_ripples[i].life -= sdt;
            if (g_ripples[i].life <= 0.0f) { g_ripples[i].active = false; continue; }
            float p = 1.0f - (g_ripples[i].life / g_ripples[i].max_life);
            g_ripples[i].r = 12.0f + p * g_ripples[i].max_r;
        }
        for (int i = 0; i < MAX_POPUPS; i++) {
            if (!g_popups[i].active) continue;
            g_popups[i].life -= sdt;
            g_popups[i].y -= 42.0f * sdt;
            if (g_popups[i].life <= 0.0f) g_popups[i].active = false;
        }
        if (g_ko_t <= 0.0f) {
            g_ko_cinematic = false;
            end_bout_round(g_ko_winner, g_ko_method, true);
        }
        return;
    }

    /* Brief slow-mo accent on Signature Finishers & Catch Counters */
    if (g_slowmo_t > 0.0f) {
        g_slowmo_t -= dt;
        dt *= 0.38f;
    }

    /* Fatality cinematic */
    if (g_fatality_anim) {
        g_fatality_t -= dt;
        if (frand01() < 0.45f) {
            Fighter *loser = &g_f[1 - g_winner];
            spawn_mud_splash(loser->x + frand_range(-40, 40), loser->y + frand_range(-20, 20), 6);
        }
        if (g_fatality_t <= 0.0f) {
            g_fatality_anim = false;
            g_round_wins[g_winner] = 2;
            finish_match(g_winner, "MUD-PIT FATALITY!!");
        }
        return;
    }

    /* Finish Her countdown */
    if (g_finish_her) {
        g_finish_her_t -= dt;
        if (g_finish_her_t <= 0.0f) {
            g_finish_her = false;
            int w = (g_f[0].hp > g_f[1].hp) ? 0 : 1;
            finish_match(w, "KNOCKOUT!");
            return;
        }
    }

    /* 90-second Round Timer: Time Up -> BOING Gong + Score Decision! */
    if (!g_finish_her) {
        g_match_timer -= dt;
        if (g_match_timer <= 0.0f) {
            g_match_timer = 0.0f;
            int w;
            if (g_round_score[0] != g_round_score[1]) {
                w = (g_round_score[0] > g_round_score[1]) ? 0 : 1;
            } else {
                w = (g_f[0].hp >= g_f[1].hp) ? 0 : 1;
            }
            end_bout_round(w, "SCORE DECISION", false);
            return;
        }
    }

    /* Process inputs */
    handle_fighter_commands(0, &g_pad[0], &g_prev_pad[0]);
    if (g_two_player) {
        handle_fighter_commands(1, &g_pad[1], &g_prev_pad[1]);
    } else {
        update_cpu(dt);
    }

    /* Grapple resolution: 0=MUD BODY SLAM, 1=GERMAN SUPLEX, 2=FACE-FIRST MUD DUNK */
    if (g_in_grapple) {
        g_grapple_timer -= dt;
        g_grapple_meter = clampf(g_grapple_meter, 0.0f, 100.0f);
        if (g_grapple_meter >= 100.0f || g_grapple_meter <= 0.0f || g_grapple_timer <= 0.0f) {
            int gw = (g_grapple_meter >= 50.0f) ? 0 : 1;
            int gl = 1 - gw;
            int gtype = (gw == 0 || g_two_player) ? g_grapple_choice[gw] : (rand() % 3);
            g_in_grapple = false;
            g_f[gw].action = ACT_IDLE;
            g_f[gl].action = ACT_IDLE;
            if (gw == 0) g_match_slams++;
            if (gtype == 1) {
                apply_hit(gw, gl, 22.0f, (float)g_f[gw].facing * 430.0f, 18.0f, 34.0f, "GERMAN SUPLEX!!", true);
                trigger_commentary(VO_SUPLEX1, "BUTT-HEAD", "WHOA!! HIGH-ARCHING GERMAN SUPLEX INTO THE MUD!!");
            } else if (gtype == 2) {
                apply_hit(gw, gl, 16.5f, (float)g_f[gw].facing * 260.0f, 38.0f, 24.0f, "FACE-FIRST MUD DUNK!", true);
                spawn_mud_splash(g_f[gl].x, g_f[gl].y - 10.0f, 28);
                trigger_commentary(VO_SPLAT2, "BEAVIS", "HEH HEH! FACE-FIRST MUD DUNK! SHE'S BLINDED!!");
            } else {
                apply_hit(gw, gl, 20.0f, (float)g_f[gw].facing * 360.0f, 24.0f, 26.0f, "MUD BODY SLAM!!", true);
                trigger_commentary(VO_SLAM1, "BUTT-HEAD", "WHOA!! MASSIVE MUD BODY SLAM!!");
            }
            return;
        }
    }

    /* Pinfall resolution */
    if (g_in_pin) {
        g_pin_progress += dt * 36.0f;
        if (g_pin_escape >= 100.0f) {
            g_in_pin = false;
            Fighter *def = &g_f[1 - g_pin_attacker];
            def->action = ACT_IDLE;
            def->invuln_timer = 0.6f;
            spawn_popup(def->x, def->y - 105, "KICKOUT!!", 56, 220, 255, 3);
            play_sfx(g_sfx_catch);
        } else if (g_pin_progress >= 100.0f) {
            g_in_pin = false;
            end_bout_round(g_pin_attacker, "1-2-3 PINFALL", true);
            return;
        }
    }

    /* Fighter movement, actions & hit checks */
    for (int i = 0; i < 2; i++) {
        Fighter *f = &g_f[i];
        Fighter *op = &g_f[1 - i];
        f->anim_t += dt;
        if (f->invuln_timer > 0.0f) f->invuln_timer -= dt;
        if (f->flash_timer > 0.0f) f->flash_timer -= dt;
        if (f->rope_boost_t > 0.0f) f->rope_boost_t -= dt;
        if (f->overdrive_t > 0.0f) f->overdrive_t -= dt;
        if (f->buf_t > 0.0f) {
            f->buf_t -= dt;
            if (f->buf_t <= 0.0f) f->buf_bind = -1;
        }
        if (f->combo_window > 0.0f) {
            f->combo_window -= dt;
            if (f->combo_window <= 0.0f) f->combo_count = 0;
        }
        if (f->blocking) f->block_timer += dt;
        if (f->action == ACT_IDLE && !f->blocking) {
            float sreg = 24.0f;
            if (i == 0 && g_mode == MODE_CAREER) sreg *= (1.0f + (float)g_career.st_stam * 0.10f);
            if (f->overdrive_t > 0.0f) sreg *= 2.2f;
            f->stam = clampf(f->stam + sreg * dt, 0.0f, 100.0f);
            f->facing = (op->x >= f->x) ? +1 : -1;
        }

        /* Player movement */
        if (f->action == ACT_IDLE && !f->blocking && (i == 0 || g_two_player)) {
            float spd = 275.0f * ROSTER[f->roster_idx].speed * (f->rope_boost_t > 0.0f ? 1.22f : 1.0f);
            if (i == 0 && g_mode == MODE_CAREER) spd *= (1.0f + (float)g_career.st_spd * 0.035f);
            if (f->overdrive_t > 0.0f) spd *= 1.25f;
            f->vx = g_pad[i].ax * spd;
            f->vy = g_pad[i].ay * spd * 0.72f;
        } else if (f->action != ACT_IDLE && f->action != ACT_DASH && f->action != ACT_RANA &&
                   f->action != ACT_SWEEP && f->action != ACT_METEOR_DIVE && f->action != ACT_CYCLONE) {
            f->vx *= powf(0.05f, dt);
            f->vy *= powf(0.05f, dt);
        } else if (f->blocking) {
            f->vx = 0.0f; f->vy = 0.0f;
        }

        float nx = f->x + f->vx * dt;
        /* Rope-bounce springboard boost when dashing into the left/right ring ropes! */
        if (f->action == ACT_DASH && (nx <= ARENA_LEFT + 6.0f || nx >= ARENA_RIGHT - 6.0f)) {
            f->vx = (nx <= ARENA_LEFT + 6.0f) ? 580.0f : -580.0f;
            f->facing = (f->vx >= 0.0f) ? +1 : -1;
            f->rope_boost_t = 1.8f;
            f->hype = clampf(f->hype + 10.0f, 0.0f, 100.0f);
            spawn_popup(f->x, f->y - 105.0f, "ROPE BOUNCE BOOST!", 250, 204, 21, 2);
            spawn_particles(f->x, f->y - 40.0f, 12, 250, 204, 21, 210.0f);
            play_sfx(g_sfx_catch);
            trigger_rumble(i, 0.12f, 1, 130);
        }
        f->x = clampf(nx, ARENA_LEFT, ARENA_RIGHT);
        f->y = clampf(f->y + f->vy * dt, ARENA_TOP, ARENA_BOT);

        /* Action timer & active hitboxes */
        if (f->action != ACT_IDLE && f->action != ACT_GRAPPLE && f->action != ACT_KO) {
            f->act_timer -= dt;
            float prog = 1.0f - (f->act_timer / fmaxf(0.01f, f->act_dur));
            if (!f->act_hit_done && prog >= 0.35f) {
                float dist = hypotf(op->x - f->x, (op->y - f->y) * 1.4f);
                if (f->action == ACT_STRIKE && dist < (f->held_prop == PROP_CHAIR ? 158.0f : 125.0f)) {
                    f->act_hit_done = true;
                    if (f->held_prop == PROP_CHAIR) {
                        f->held_prop = PROP_NONE;
                        play_sfx(g_sfx_chair);
                        spawn_particles(op->x, op->y - 60.0f, 22, 226, 232, 240, 300.0f);
                        apply_hit(i, 1 - i, 22.0f, (float)f->facing * 450.0f, 16.0f, 22.0f, "STEEL CHAIR SHOT!!", true);
                    } else {
                        bool fin3 = (f->combo_step == 2);
                        apply_hit(i, 1 - i, fin3 ? 11.5f : 6.5f, (float)f->facing * (fin3 ? 320.0f : 140.0f),
                                  fin3 ? 12.0f : 5.0f, fin3 ? 14.0f : 8.0f,
                                  fin3 ? "CLOTHESLINE!" : "SMACK!", fin3);
                    }
                } else if (f->action == ACT_SPINKICK && dist < 145.0f) {
                    f->act_hit_done = true;
                    apply_hit(i, 1 - i, 13.0f, (float)f->facing * 350.0f, 14.0f, 15.0f, "TORNADO KICK!", true);
                } else if (f->action == ACT_RANA && dist < 150.0f) {
                    f->act_hit_done = true;
                    apply_hit(i, 1 - i, 15.0f, (float)f->facing * 420.0f, 18.0f, 18.0f, "HURRICANRANA!", true);
                } else if (f->action == ACT_BUNGHOLE) {
                    f->act_hit_done = true;
                    spawn_mud_splash(f->x, f->y, 26);
                    g_shake = 14.0f;
                    if (dist < 220.0f) {
                        apply_hit(i, 1 - i, 17.5f, (float)f->facing * 460.0f, 26.0f, 20.0f, "BUNGHOLE BLAST!!", true);
                    }
                } else if (f->action == ACT_SWEEP && dist < 140.0f) {
                    f->act_hit_done = true;
                    apply_hit(i, 1 - i, 10.5f, (float)f->facing * 240.0f, 18.0f, 12.0f, "SLIDING MUD SWEEP!", true);
                } else if (f->action == ACT_METEOR_DIVE && prog >= 0.55f) {
                    f->act_hit_done = true;
                    g_shake = 15.0f;
                    spawn_mud_splash(f->x, f->y, 32);
                    spawn_particles(f->x, f->y - 25.0f, 24, 248, 113, 113, 300.0f);
                    play_sfx(g_sfx_geyser);
                    trigger_rumble(i, 0.18f, 1, 200);
                    if (dist < 195.0f) {
                        apply_hit(i, 1 - i, 19.0f, (float)f->facing * 430.0f, 28.0f, 20.0f, "METEOR MUD DIVE!!", true);
                    }
                } else if (f->action == ACT_MUD_SHIELD) {
                    f->act_hit_done = true;
                    /* Reflect any incoming mud globs automatically! */
                    for (int g = 0; g < MAX_GLOBS; g++) {
                        if (g_globs[g].active && g_globs[g].owner != i &&
                            hypotf(g_globs[g].x - f->x, g_globs[g].y - f->y) < 190.0f) {
                            g_globs[g].owner = i;
                            g_globs[g].countered = true;
                            g_globs[g].vx = -g_globs[g].vx * 1.4f;
                            g_globs[g].vy = -g_globs[g].vy * 1.4f;
                            if (i == 0) g_match_catches++;
                        }
                    }
                    spawn_mud_splash(f->x, f->y, 24);
                    if (dist < 165.0f) {
                        float pdir = (op->x >= f->x) ? 1.0f : -1.0f;
                        apply_hit(i, 1 - i, 14.0f, pdir * 420.0f, 20.0f, 18.0f, "MUD SHIELD BLAST!", true);
                    }
                } else if (f->action == ACT_CYCLONE) {
                    f->act_hit_done = true;
                    g_shake = 16.0f;
                    spawn_mud_splash(f->x, f->y, 34);
                    spawn_particles(f->x, f->y - 45.0f, 28, 56, 220, 255, 340.0f);
                    if (dist < 195.0f) {
                        apply_hit(i, 1 - i, 22.0f, (float)f->facing * 490.0f, 30.0f, 22.0f, "LIGHTNING CYCLONE!!", true);
                    }
                } else if (f->action == ACT_FINISHER && dist < 230.0f) {
                    f->act_hit_done = true;
                    uint32_t fc1 = ROSTER[f->roster_idx].gear1;
                    uint32_t fc2 = ROSTER[f->roster_idx].gear2;
                    spawn_particles(op->x, op->y - 50.0f, 26, hex_r(fc1), hex_g(fc1), hex_b(fc1), 320.0f);
                    spawn_particles(op->x, op->y - 50.0f, 22, hex_r(fc2), hex_g(fc2), hex_b(fc2), 280.0f);
                    float fdmg = (f->overdrive_t > 0.0f) ? 42.0f : 30.0f;
                    apply_hit(i, 1 - i, fdmg, (float)f->facing * 540.0f, 38.0f, 0.0f, ROSTER[f->roster_idx].finisher, true);
                }
            }
            if (f->act_timer <= 0.0f && g_screen == SCR_COMBAT) {
                f->action = ACT_IDLE;
            }
        }
    }

    /* Separate overlapping fighters */
    if (!g_in_grapple && !g_in_pin) {
        float dx = g_f[1].x - g_f[0].x;
        float dy = g_f[1].y - g_f[0].y;
        float dist = hypotf(dx, dy);
        if (dist < 62.0f && dist > 0.01f) {
            float push = (62.0f - dist) * 0.5f;
            g_f[0].x = clampf(g_f[0].x - (dx / dist) * push, ARENA_LEFT, ARENA_RIGHT);
            g_f[1].x = clampf(g_f[1].x + (dx / dist) * push, ARENA_LEFT, ARENA_RIGHT);
        }
    }

    /* Update flying mud globs */
    for (int i = 0; i < MAX_GLOBS; i++) {
        MudGlob *g = &g_globs[i];
        if (!g->active) continue;
        g->x += g->vx * dt;
        g->y += g->vy * dt;
        g->z += g->vz * dt;
        g->vz -= 420.0f * dt;

        Fighter *t = &g_f[1 - g->owner];
        if (hypotf(g->x - t->x, g->y - t->y) < (g->mega ? 78.0f : 58.0f)) {
            g->active = false;
            float dmg = g->mega ? 18.0f : (g->countered ? 16.0f : 9.0f);
            float madd = g->mega ? 42.0f : (g->countered ? 25.0f : 16.0f);
            const char *lbl = g->mega ? "TIDAL MUD DUMP!!" : (g->countered ? "COUNTER SPLAT!!" : "MUD SPLAT!");
            bool hvy = g->countered || g->mega;
            if (g->mega) spawn_mud_splash(t->x, t->y - 15.0f, 34);
            apply_hit(g->owner, 1 - g->owner, dmg, (g->vx >= 0 ? 1.0f : -1.0f) * (g->mega ? 380.0f : 260.0f),
                      madd, 14.0f, lbl, hvy);
            trigger_commentary((rand() & 1) ? VO_SPLAT1 : VO_SPLAT2,
                               (rand() & 1) ? "BUTT-HEAD" : "BEAVIS",
                               "UH HUH HUH... RIGHT IN THE FACE WITH MUD!!");
            continue;
        }
        if (g->z <= 0.0f || g->x < ARENA_LEFT - 60 || g->x > ARENA_RIGHT + 60) {
            g->active = false;
            spawn_mud_splash(clampf(g->x, ARENA_LEFT, ARENA_RIGHT), clampf(g->y, ARENA_TOP, ARENA_BOT), g->mega ? 22 : 8);
        }
    }

    /* Ringside Props (Steel Chair / Mega Mud Bucket / Golden Rose Hype Boost) */
    g_prop_spawn_t -= dt;
    if (g_prop_spawn_t <= 0.0f) {
        g_prop_spawn_t = frand_range(11.0f, 16.0f);
        for (int k = 0; k < MAX_PROPS; k++) {
            if (!g_props[k].active) {
                g_props[k].active = true;
                int rkind = rand() % 3;
                g_props[k].kind = (rkind == 0) ? PROP_CHAIR : ((rkind == 1) ? PROP_BUCKET : PROP_HYPE);
                g_props[k].x = frand_range(ARENA_LEFT + 110.0f, ARENA_RIGHT - 110.0f);
                g_props[k].y = frand_range(ARENA_TOP + 35.0f, ARENA_BOT - 35.0f);
                g_props[k].life = 18.0f;
                spawn_mud_splash(g_props[k].x, g_props[k].y, 10);
                break;
            }
        }
    }
    for (int k = 0; k < MAX_PROPS; k++) {
        RingProp *pr = &g_props[k];
        if (!pr->active) continue;
        pr->life -= dt;
        if (pr->life <= 0.0f) { pr->active = false; continue; }
        for (int i = 0; i < 2; i++) {
            Fighter *f = &g_f[i];
            if (f->action == ACT_DOWN || f->action == ACT_KO || f->action == ACT_GRAPPLE) continue;
            if (hypotf(f->x - pr->x, f->y - pr->y) < 58.0f) {
                if (pr->kind == PROP_CHAIR) {
                    f->held_prop = PROP_CHAIR;
                    play_sfx(g_sfx_chair);
                    spawn_popup(f->x, f->y - 115.0f, "STEEL CHAIR EQUIPPED!", 226, 232, 240, 2);
                    trigger_rumble(i, 0.12f, 1, 130);
                } else if (pr->kind == PROP_BUCKET) {
                    f->held_prop = PROP_BUCKET;
                    play_sfx(g_sfx_mud);
                    spawn_popup(f->x, f->y - 115.0f, "MEGA MUD BUCKET!", 250, 204, 21, 2);
                    trigger_rumble(i, 0.12f, 1, 120);
                } else if (pr->kind == PROP_HYPE) {
                    f->hype = clampf(f->hype + 35.0f, 0.0f, 100.0f);
                    f->hp = fminf(f->max_hp, f->hp + 15.0f);
                    f->hp_trail = fmaxf(f->hp_trail, f->hp);
                    play_sfx(g_sfx_catch);
                    spawn_particles(f->x, f->y - 60.0f, 20, 250, 204, 21, 240.0f);
                    spawn_popup(f->x, f->y - 115.0f, "VIP BOOST! +35 HYPE +15 HP", 52, 211, 153, 2);
                    trigger_rumble(i, 0.14f, 1, 140);
                }
                pr->active = false;
                break;
            }
        }
    }

    /* Arena Environmental Mud Geysers */
    g_geyser_spawn_t -= dt;
    if (g_geyser_spawn_t <= 0.0f) {
        float base_cd = (g_arena_theme == 1 || g_arena_theme == 2) ? 8.5f : 11.5f;
        g_geyser_spawn_t = frand_range(base_cd, base_cd + 4.5f);
        for (int k = 0; k < MAX_GEYSERS; k++) {
            if (!g_geysers[k].active) {
                g_geysers[k].active = true;
                g_geysers[k].x = frand_range(ARENA_LEFT + 90.0f, ARENA_RIGHT - 90.0f);
                g_geysers[k].y = frand_range(ARENA_TOP + 35.0f, ARENA_BOT - 35.0f);
                g_geysers[k].warn_dur = 1.45f;
                g_geysers[k].timer = 1.45f;
                g_geysers[k].erupt_vis = 0.0f;
                g_geysers[k].erupted = false;
                break;
            }
        }
    }
    for (int k = 0; k < MAX_GEYSERS; k++) {
        MudGeyser *gy = &g_geysers[k];
        if (!gy->active) continue;
        if (!gy->erupted) {
            gy->timer -= dt;
            if (gy->timer <= 0.0f) {
                gy->erupted = true;
                gy->erupt_vis = 0.55f;
                play_sfx(g_sfx_geyser);
                g_shake = fmaxf(g_shake, 11.0f);
                spawn_mud_splash(gy->x, gy->y, 32);
                if (g_arena_theme == 1)      spawn_particles(gy->x, gy->y - 25.0f, 20, 74, 222, 128, 300.0f);
                else if (g_arena_theme == 2) spawn_particles(gy->x, gy->y - 25.0f, 20, 248, 113, 113, 300.0f);
                else if (g_arena_theme == 3) spawn_particles(gy->x, gy->y - 25.0f, 20, 250, 204, 21, 300.0f);
                for (int i = 0; i < 2; i++) {
                    Fighter *f = &g_f[i];
                    if (hypotf(f->x - gy->x, (f->y - gy->y) * 1.3f) < 82.0f) {
                        float push_dir = (f->x >= gy->x) ? 1.0f : -1.0f;
                        apply_hit(1 - i, i, 10.0f, push_dir * 310.0f, 22.0f, 8.0f, "MUD GEYSER LAUNCH!!", true);
                    }
                }
            }
        } else {
            gy->erupt_vis -= dt;
            if (gy->erupt_vis <= 0.0f) gy->active = false;
        }
    }

    /* Update particles, ripples, popups */
    for (int i = 0; i < MAX_PARTICLES; i++) {
        if (!g_parts[i].active) continue;
        g_parts[i].life -= dt;
        if (g_parts[i].life <= 0.0f) { g_parts[i].active = false; continue; }
        g_parts[i].x += g_parts[i].vx * dt;
        g_parts[i].y += g_parts[i].vy * dt;
        g_parts[i].vy += 520.0f * dt;
    }
    for (int i = 0; i < MAX_RIPPLES; i++) {
        if (!g_ripples[i].active) continue;
        g_ripples[i].life -= dt;
        if (g_ripples[i].life <= 0.0f) { g_ripples[i].active = false; continue; }
        float p = 1.0f - (g_ripples[i].life / g_ripples[i].max_life);
        g_ripples[i].r = 12.0f + p * g_ripples[i].max_r;
    }
    for (int i = 0; i < MAX_POPUPS; i++) {
        if (!g_popups[i].active) continue;
        g_popups[i].life -= dt;
        g_popups[i].y -= 42.0f * dt;
        if (g_popups[i].life <= 0.0f) g_popups[i].active = false;
    }

    /* Smooth delayed trailing HP bar decay */
    for (int i = 0; i < 2; i++) {
        if (g_f[i].hp_trail > g_f[i].hp) {
            g_f[i].hp_trail -= 34.0f * dt;
            if (g_f[i].hp_trail < g_f[i].hp) g_f[i].hp_trail = g_f[i].hp;
        } else {
            g_f[i].hp_trail = g_f[i].hp;
        }
    }
}

/* ----- Rendering: Arena & Fighters ----- */

static inline uint8_t u8_clamp(int v) {
    return (uint8_t)(v < 0 ? 0 : (v > 255 ? 255 : v));
}

/* ----- LEGO-Style Brick & Minifig Primitives (Fast 60 FPS Direct-FB) ----- */
static void draw_lego_brick(int x, int y, int w, int h,
                            uint8_t r, uint8_t g, uint8_t b, int studs) {
    if (w < 4 || h < 4) return;
    /* Outer crisp black plastic outline */
    fb_fill_rect(x - 2, y - 2, w + 4, h + 4, 18, 12, 24, 255);
    /* Main plastic brick body */
    fb_fill_rect(x, y, w, h, r, g, b, 255);
    /* Glossy top specular strip */
    int hi_h = (h >= 12) ? (h / 4) : 2;
    fb_fill_rect(x + 2, y + 1, w - 4, hi_h,
                 u8_clamp((int)r + 52), u8_clamp((int)g + 52), u8_clamp((int)b + 46), 255);
    /* Bottom plastic bevel shadow */
    int sh_h = (h >= 12) ? (h / 5) : 2;
    fb_fill_rect(x + 1, y + h - sh_h, w - 2, sh_h,
                 u8_clamp((int)r - 42), u8_clamp((int)g - 42), u8_clamp((int)b - 38), 255);
    /* Raised LEGO studs along top edge */
    if (studs > 0) {
        int sw = (w / (studs * 2)) > 6 ? (w / (studs * 2)) : 6;
        if (sw > 14) sw = 14;
        int sh = (h >= 16) ? 5 : 3;
        for (int i = 0; i < studs; i++) {
            int sx = x + (int)(((float)i + 0.5f) * ((float)w / (float)studs)) - sw / 2;
            fb_fill_rect(sx - 1, y - sh - 1, sw + 2, sh + 2, 18, 12, 24, 255);
            fb_fill_rect(sx, y - sh, sw, sh, r, g, b, 255);
            fb_fill_rect(sx + 1, y - sh, sw - 2, 2,
                         u8_clamp((int)r + 58), u8_clamp((int)g + 58), u8_clamp((int)b + 50), 255);
        }
    }
}

static void draw_lego_stud_disc(int cx, int cy, int rad, uint8_t r, uint8_t g, uint8_t b, uint8_t a) {
    draw_filled_circle(g_ren, cx, cy, rad + 2, 18, 12, 24, a);
    draw_filled_circle(g_ren, cx, cy, rad, r, g, b, a);
    if (rad >= 4) {
        draw_filled_circle(g_ren, cx, cy, rad - 2,
                           u8_clamp((int)r + 42), u8_clamp((int)g + 42), u8_clamp((int)b + 36), a);
        draw_filled_circle(g_ren, cx - rad / 3, cy - rad / 3, rad / 3 > 1 ? rad / 3 : 1,
                           255, 255, 255, a);
    }
}

static void draw_lego_claw(int cx, int cy, int dir, uint8_t r, uint8_t g, uint8_t b) {
    /* Iconic C-shaped LEGO minifig claw hand */
    draw_filled_circle(g_ren, cx, cy, 9, 18, 12, 24, 255);
    draw_filled_circle(g_ren, cx, cy, 7, r, g, b, 255);
    /* Inner C-cutout facing forward */
    draw_filled_circle(g_ren, cx + dir * 4, cy, 4, 28, 18, 36, 255);
    /* Top glossy dot on claw */
    fb_fill_rect(cx - 3, cy - 5, 5, 2, u8_clamp((int)r + 55), u8_clamp((int)g + 55), u8_clamp((int)b + 45), 255);
}

static void rebuild_arena_cache(int t) {
    static const uint8_t BG_COL[4][3]     = { {12, 8, 22},   {6, 22, 14},   {28, 6, 10},   {18, 12, 28} };
    static const uint8_t SPOT1_COL[4][3]  = { {140, 22, 48}, {34, 185, 92}, {210, 28, 48}, {234, 179, 8} };
    static const uint8_t SPOT2_COL[4][3]  = { {16, 120, 165},{142, 46, 210},{225, 105, 22},{216, 52, 138} };
    static const uint8_t STAND_COL[4][3]  = { {22, 16, 36},  {14, 34, 24},  {40, 12, 18},  {32, 20, 44} };
    static const uint8_t RIM_COL[4][3]    = { {217, 155, 38},{52, 211, 104},{239, 68, 68}, {250, 204, 21} };
    static const uint8_t MUD_BASE[4][3]   = { {74, 44, 22},  {44, 72, 34},  {88, 34, 24},  {86, 56, 26} };
    static const uint8_t MUD_MID[4][3]    = { {92, 56, 29},  {56, 94, 42},  {112, 44, 30}, {112, 74, 34} };
    static const uint8_t MUD_HI[4][3]     = { {108, 66, 34}, {68, 118, 52}, {132, 54, 36}, {136, 92, 42} };
    static const uint8_t LEGO_WALL[6][3]  = { {220, 38, 38}, {250, 204, 21}, {37, 99, 235}, {34, 197, 94}, {249, 115, 22}, {168, 85, 247} };

    if (!g_arena_cache) {
        g_arena_cache = (uint32_t *)malloc(SCREEN_W * SCREEN_H * sizeof(uint32_t));
    }
    if (!g_arena_cache || !g_fb || !g_fb->pixels) return;

    /* Render LEGO-styled stadium backdrop, minifig crowd, brick-built mud pit, and ropes */
    fb_fill_rect(0, 0, SCREEN_W, SCREEN_H, BG_COL[t][0], BG_COL[t][1], BG_COL[t][2], 255);
    draw_filled_ellipse(g_ren, 320, 160, 220, 120, SPOT1_COL[t][0], SPOT1_COL[t][1], SPOT1_COL[t][2], 60);
    draw_filled_ellipse(g_ren, 960, 160, 220, 120, SPOT2_COL[t][0], SPOT2_COL[t][1], SPOT2_COL[t][2], 60);
    fb_fill_rect(0, 110, SCREEN_W, 185, STAND_COL[t][0], STAND_COL[t][1], STAND_COL[t][2], 255);

    /* LEGO Minifig Spectator Crowd (classic yellow studded heads + bright brick torsos!) */
    for (int row = 0; row < 3; row++) {
        int cy = 152 + row * 40;
        for (int cx = 22; cx < SCREEN_W; cx += 36) {
            int bob = ((cx + row * 17) & 1) ? 2 : -2;
            int ci = (cx / 36 + row * 2) % 6;
            uint8_t br = u8_clamp((int)LEGO_WALL[ci][0] * (55 + row * 15) / 100);
            uint8_t bg = u8_clamp((int)LEGO_WALL[ci][1] * (55 + row * 15) / 100);
            uint8_t bb = u8_clamp((int)LEGO_WALL[ci][2] * (55 + row * 15) / 100);
            /* Yellow LEGO head + stud */
            fb_fill_rect(cx - 4, cy - 12 + bob, 8, 4, 210, 170, 24, 255);
            fb_fill_rect(cx - 8, cy - 8 + bob, 16, 15, 225, 185, 28, 255);
            /* Blocky minifig shirt */
            fb_fill_rect(cx - 12, cy + 8 + bob, 24, 22, br, bg, bb, 255);
            fb_fill_rect(cx - 10, cy + 9 + bob, 20, 3, u8_clamp(br + 40), u8_clamp(bg + 40), u8_clamp(bb + 40), 255);
        }
    }

    /* Brick-built outer mud pit frame */
    fb_fill_rect(82, 282, 1116, 362, 46, 26, 16, 255);
    fb_fill_rect(102, 300, 1076, 322, MUD_BASE[t][0], MUD_BASE[t][1], MUD_BASE[t][2], 255);

    /* Glossy mud surface + subtle LEGO mud-baseplate studs grid! */
    draw_filled_ellipse(g_ren, 640, 462, 420, 126, MUD_MID[t][0], MUD_MID[t][1], MUD_MID[t][2], 255);
    draw_filled_ellipse(g_ren, 640, 462, 230, 70, MUD_HI[t][0], MUD_HI[t][1], MUD_HI[t][2], 255);
    for (int gy = 318; gy <= 606; gy += 36) {
        for (int gx = 132; gx <= 1148; gx += 46) {
            draw_filled_ellipse(g_ren, gx, gy, 11, 5,
                                u8_clamp((int)MUD_BASE[t][0] - 18), u8_clamp((int)MUD_BASE[t][1] - 14), u8_clamp((int)MUD_BASE[t][2] - 10), 140);
            draw_filled_ellipse(g_ren, gx, gy - 2, 10, 4,
                                u8_clamp((int)MUD_HI[t][0] + 14), u8_clamp((int)MUD_HI[t][1] + 10), u8_clamp((int)MUD_HI[t][2] + 8), 115);
        }
    }

    /* Colorful interlocked LEGO Brick Walls along top and bottom rim of the mud pit */
    for (int bx = 86, bi = 0; bx < 1160; bx += 68, bi++) {
        int bw = (bx + 66 <= 1194) ? 64 : (1194 - bx);
        int ci = (bi + t) % 6;
        draw_lego_brick(bx, 282, bw, 18, LEGO_WALL[ci][0], LEGO_WALL[ci][1], LEGO_WALL[ci][2], 2);
        int ci2 = (bi + t + 3) % 6;
        draw_lego_brick(bx, 624, bw, 20, LEGO_WALL[ci2][0], LEGO_WALL[ci2][1], LEGO_WALL[ci2][2], 2);
    }

    /* Glossy LEGO plastic ropes */
    draw_thick_line(g_ren, 96, 232, 1184, 232, 5, 239, 68, 68, 255);
    draw_thick_line(g_ren, 96, 256, 1184, 256, 5, 250, 204, 21, 255);
    draw_thick_line(g_ren, 96, 280, 1184, 280, 5, 56, 189, 248, 255);

    /* Stacked LEGO brick corner turnbuckle posts */
    int posts[2] = { 88, 1168 };
    for (int p = 0; p < 2; p++) {
        for (int s = 0; s < 5; s++) {
            int ci = (s + p * 2 + t) % 6;
            draw_lego_brick(posts[p], 208 + s * 20, 24, 18,
                            LEGO_WALL[ci][0], LEGO_WALL[ci][1], LEGO_WALL[ci][2], s == 0 ? 2 : 0);
        }
    }
    (void)RIM_COL;

    memcpy(g_arena_cache, g_fb->pixels, SCREEN_W * SCREEN_H * sizeof(uint32_t));
    g_arena_cached_theme = t;
}

static void draw_arena(int sx, int sy) {
    /* 4 Selectable Arena Themes (0=PPV Midnight, 1=Toxic Bayou, 2=Blood Moon, 3=Royal Gold VIP) */
    static const uint8_t SPOT1_COL[4][3]  = { {140, 22, 48}, {34, 185, 92}, {210, 28, 48}, {234, 179, 8} };
    static const uint8_t SPOT2_COL[4][3]  = { {16, 120, 165},{142, 46, 210},{225, 105, 22},{216, 52, 138} };
    static const uint8_t RIM_COL[4][3]    = { {217, 155, 38},{52, 211, 104},{239, 68, 68}, {250, 204, 21} };
    static const uint8_t MUD_HI[4][3]     = { {108, 66, 34}, {68, 118, 52}, {132, 54, 36}, {136, 92, 42} };
    int t = (g_arena_theme >= 0 && g_arena_theme < 4) ? g_arena_theme : 0;

    if (!g_arena_cache || g_arena_cached_theme != t) {
        rebuild_arena_cache(t);
    }
    if (g_arena_cache && g_fb && g_fb->pixels) {
        uint32_t *dst = (uint32_t *)g_fb->pixels;
        if (sx == 0 && sy == 0) {
            memcpy(dst, g_arena_cache, SCREEN_W * SCREEN_H * sizeof(uint32_t));
        } else {
            memset(dst, 0, SCREEN_W * SCREEN_H * sizeof(uint32_t));
            int y0 = sy > 0 ? sy : 0;
            int y1 = sy < 0 ? (SCREEN_H + sy) : SCREEN_H;
            int x0 = sx > 0 ? sx : 0;
            int cw = SCREEN_W - abs(sx);
            int src_x0 = sx < 0 ? -sx : 0;
            if (cw > 0) {
                for (int y = y0; y < y1; y++) {
                    memcpy(dst + y * SCREEN_W + x0,
                           g_arena_cache + (y - sy) * SCREEN_W + src_x0,
                           (size_t)cw * sizeof(uint32_t));
                }
            }
        }
    }

    /* Twinkling stadium crowd camera flashes (lightweight) */
    for (int i = 0; i < 10; i++) {
        float cyc = fmodf(g_time + (float)i * 0.73f, 3.4f + (float)(i % 4) * 0.65f);
        if (cyc < 0.11f) {
            int fx = 42 + ((i * 127) % 1196) + sx;
            int fy = 122 + ((i * 43) % 102) + sy;
            if (fx < 355 || fx > 925) {
                uint8_t fa = (uint8_t)((1.0f - cyc / 0.11f) * 240.0f);
                draw_filled_circle(g_ren, fx, fy, 6, 255, 252, 210, fa);
                draw_filled_circle(g_ren, fx, fy, 3, 255, 255, 255, fa);
            }
        }
    }

    /* Live Center PPV Titantron Jumbotron */
    {
        bool blood = (g_finish_her || g_fatality_anim);
        fb_fill_rect(370 + sx, 108 + sy, 540, 108, 10, 8, 20, 245);
        uint8_t br = blood ? 255 : RIM_COL[t][0];
        uint8_t bgc = blood ? 32 : RIM_COL[t][1];
        uint8_t bb = blood ? 52 : RIM_COL[t][2];
        draw_rect_outline(g_ren, 370 + sx, 108 + sy, 540, 108, 4, br, bgc, bb, 255);
        fb_fill_rect(376 + sx, 114 + sy, 260, 96, SPOT1_COL[t][0], SPOT1_COL[t][1], SPOT1_COL[t][2], 55);
        fb_fill_rect(644 + sx, 114 + sy, 260, 96, SPOT2_COL[t][0], SPOT2_COL[t][1], SPOT2_COL[t][2], 55);

        draw_text_centered(g_ren, 640 + sx, 118 + sy,
                           blood ? "!! FINISH HER - LEGO BRICK FATALITY !!" : "MUDSLAM 3: THE BOING - LEGO ARENA",
                           2, 250, 204, 21);
        char vsbuf[96];
        snprintf(vsbuf, sizeof(vsbuf), "%.13s  VS  %.13s",
                 ROSTER[g_f[0].roster_idx].name, ROSTER[g_f[1].roster_idx].name);
        draw_text_centered(g_ren, 640 + sx, 150 + sy, vsbuf, 2, 255, 255, 255);
        {
            char jsub[84];
            snprintf(jsub, sizeof(jsub), "ROUND %d/3  |  ROUNDS %d-%d  |  SCORE %d - %d",
                     g_bout_round, g_round_wins[0], g_round_wins[1], g_round_score[0], g_round_score[1]);
            draw_text_centered(g_ren, 640 + sx, 184 + sy, jsub, 1, 186, 230, 253);
        }
    }

    /* Expanding mud ripples */
    for (int i = 0; i < MAX_RIPPLES; i++) {
        if (!g_ripples[i].active) continue;
        float a = g_ripples[i].life / g_ripples[i].max_life;
        int rx = (int)g_ripples[i].r;
        int ry = (int)(g_ripples[i].r * 0.42f);
        draw_filled_ellipse(g_ren, (int)g_ripples[i].x + sx, (int)g_ripples[i].y + sy,
                            rx, ry, g_ripples[i].cr, g_ripples[i].cg, g_ripples[i].cb, (uint8_t)(a * 95));
    }

    /* Arena Environmental Mud Geysers (warning bubble ring -> erupting column) */
    for (int k = 0; k < MAX_GEYSERS; k++) {
        MudGeyser *gy = &g_geysers[k];
        if (!gy->active) continue;
        int gx = (int)gy->x + sx;
        int gy_y = (int)gy->y + sy;
        uint8_t gr = (t == 1) ? 52  : ((t == 2) ? 239 : 250);
        uint8_t gg = (t == 1) ? 211 : ((t == 2) ? 68  : 180);
        uint8_t gb = (t == 1) ? 104 : ((t == 2) ? 52  : 38);
        if (!gy->erupted) {
            float pulse = 0.5f + 0.5f * sinf(g_time * 18.0f);
            float p = 1.0f - clampf(gy->timer / fmaxf(0.01f, gy->warn_dur), 0.0f, 1.0f);
            int rad = (int)(32.0f + p * 44.0f);
            draw_filled_ellipse(g_ren, gx, gy_y, rad, (int)(rad * 0.42f), gr, gg, gb, (uint8_t)(55 + pulse * 85));
            draw_filled_ellipse(g_ren, gx, gy_y, rad / 2, (int)(rad * 0.22f), 255, 245, 190, (uint8_t)(80 + pulse * 100));
            draw_text_centered(g_ren, gx, gy_y - 34, "GEYSER!", 1, 255, 240, 120);
        } else {
            float ev = clampf(gy->erupt_vis / 0.55f, 0.0f, 1.0f);
            int col_h = (int)(180.0f * ev);
            int col_w = (int)(44.0f * (0.6f + 0.4f * ev));
            draw_filled_ellipse(g_ren, gx, gy_y, 78, 32, gr, gg, gb, (uint8_t)(160 * ev));
            SDL_SetRenderDrawColor(g_ren, MUD_HI[t][0], MUD_HI[t][1], MUD_HI[t][2], (uint8_t)(235 * ev));
            SDL_Rect col = { gx - col_w / 2, gy_y - col_h, col_w, col_h };
            SDL_RenderFillRect(g_ren, &col);
            draw_filled_ellipse(g_ren, gx, gy_y - col_h, col_w, 18, gr, gg, gb, (uint8_t)(220 * ev));
        }
    }

    /* Interactive Ringside Props (Steel Chair / Mega Mud Bucket / VIP Boost) */
    for (int k = 0; k < MAX_PROPS; k++) {
        RingProp *pr = &g_props[k];
        if (!pr->active) continue;
        int px = (int)pr->x + sx;
        int py = (int)pr->y + sy;
        int bob_p = (int)(sinf(g_time * 5.5f + k) * 5.0f);
        if (pr->kind == PROP_CHAIR) {
            draw_filled_ellipse(g_ren, px, py + 4, 34, 13, 148, 163, 184, 110);
            /* Folded metallic steel wrestling chair */
            SDL_SetRenderDrawColor(g_ren, 180, 194, 212, 255);
            SDL_Rect seat = { px - 18, py - 26 + bob_p, 36, 26 };
            SDL_RenderFillRect(g_ren, &seat);
            draw_rect_outline(g_ren, px - 18, py - 26 + bob_p, 36, 26, 3, 241, 245, 249, 255);
            draw_thick_line(g_ren, px - 14, py - 14 + bob_p, px + 14, py - 14 + bob_p, 2, 71, 85, 105, 255);
            draw_text_centered(g_ren, px, py - 42 + bob_p, "STEEL CHAIR", 1, 226, 232, 240);
        } else if (pr->kind == PROP_BUCKET) {
            draw_filled_ellipse(g_ren, px, py + 4, 34, 13, 250, 204, 21, 110);
            /* Brimming mud bucket */
            SDL_SetRenderDrawColor(g_ren, 180, 130, 42, 255);
            SDL_Rect bkt = { px - 15, py - 24 + bob_p, 30, 24 };
            SDL_RenderFillRect(g_ren, &bkt);
            draw_rect_outline(g_ren, px - 15, py - 24 + bob_p, 30, 24, 2, 250, 204, 21, 255);
            draw_filled_ellipse(g_ren, px, py - 24 + bob_p, 16, 6, 98, 58, 24, 255);
            draw_text_centered(g_ren, px, py - 42 + bob_p, "MUD BUCKET", 1, 250, 204, 21);
        } else {
            draw_filled_ellipse(g_ren, px, py + 4, 34, 13, 52, 211, 153, 120);
            draw_filled_circle(g_ren, px, py - 14 + bob_p, 15, 250, 204, 21, 255);
            draw_filled_circle(g_ren, px, py - 14 + bob_p, 9, 244, 63, 94, 255);
            draw_text_centered(g_ren, px, py - 42 + bob_p, "VIP BOOST!", 1, 52, 211, 153);
        }
    }
}

static void blend_mud_color(uint32_t hex, float mud_amt, bool flash,
                            uint8_t *or_, uint8_t *og, uint8_t *ob) {
    float r = (float)hex_r(hex);
    float g = (float)hex_g(hex);
    float b = (float)hex_b(hex);
    if (flash) { r = r * 0.4f + 255.0f * 0.6f; g = g * 0.4f + 90.0f * 0.6f; b = b * 0.4f + 90.0f * 0.6f; }
    float m = clampf(mud_amt, 0.0f, 0.72f);
    *or_ = u8_clamp((int)(r * (1.0f - m) + 78.0f * m));
    *og  = u8_clamp((int)(g * (1.0f - m) + 44.0f * m));
    *ob  = u8_clamp((int)(b * (1.0f - m) + 20.0f * m));
}

/* Fast 60 FPS 2.5D shaded capsule limb (direct framebuffer, 5x fewer stamps) */
static void draw_capsule(int x1, int y1, int x2, int y2, int rad,
                         uint8_t cr, uint8_t cg, uint8_t cb) {
    float dx = (float)(x2 - x1);
    float dy = (float)(y2 - y1);
    float dist = hypotf(dx, dy);
    int step_div = (rad >= 7) ? 6 : 5;
    int steps = (int)(dist / (float)step_div) + 1;
    if (steps < 2) steps = 2;
    /* Outer dark contour */
    for (int i = 0; i <= steps; i++) {
        float t = (float)i / (float)steps;
        draw_filled_circle(g_ren, x1 + (int)(dx * t), y1 + (int)(dy * t), rad + 2, 18, 12, 22, 255);
    }
    /* Base shaded limb */
    for (int i = 0; i <= steps; i++) {
        float t = (float)i / (float)steps;
        draw_filled_circle(g_ren, x1 + (int)(dx * t), y1 + (int)(dy * t), rad, cr, cg, cb, 255);
    }
    /* Mid-limb spotlight sheen dot */
    if (rad > 5) {
        draw_filled_circle(g_ren, (x1 + x2) / 2 - 1, (y1 + y2) / 2 - 2, rad - 3,
                           u8_clamp((int)cr + 30), u8_clamp((int)cg + 26), u8_clamp((int)cb + 22), 110);
    }
}

static void __attribute__((unused)) draw_shaded_ellipse(int cx, int cy, int rx, int ry,
                                uint8_t cr, uint8_t cg, uint8_t cb) {
    draw_filled_ellipse(g_ren, cx, cy, rx + 2, ry + 2, 18, 12, 22, 255);
    draw_filled_ellipse(g_ren, cx, cy, rx, ry, cr, cg, cb, 255);
    if (rx > 4 && ry > 4) {
        draw_filled_ellipse(g_ren, cx - rx / 5, cy - ry / 4, rx * 2 / 3, ry * 2 / 3,
                            u8_clamp((int)cr + 30), u8_clamp((int)cg + 26), u8_clamp((int)cb + 22), 95);
    }
}

static void draw_fighter(int slot, int sx, int sy) {
    Fighter *f = &g_f[slot];
    const FighterDef *def = &ROSTER[f->roster_idx];
    uint32_t tr = def->traits;
    bool is_male = (tr & TRAIT_MALE) != 0;
    bool is_heavy = (tr & TRAIT_HEAVY) != 0;
    int dir = f->facing;
    int fx = (int)f->x + sx;
    int fy = (int)f->y + sy;

    /* Ground mud shadow + subtle player ring aura */
    draw_filled_ellipse(g_ren, fx, fy + 6, 52, 17, 26, 14, 8, 200);
    if (slot == 0) draw_filled_ellipse(g_ren, fx, fy + 6, 46, 13, 250, 204, 21, 40);
    else           draw_filled_ellipse(g_ren, fx, fy + 6, 46, 13, 56, 220, 255, 36);

    bool down = (f->action == ACT_DOWN || f->action == ACT_KO);
    bool flash = (f->flash_timer > 0.0f);
    float mud_f = f->mud / 100.0f;

    uint8_t sk_r, sk_g, sk_b, g1_r, g1_g, g1_b, g2_r, g2_g, g2_b;
    uint8_t hr_r, hr_g, hr_b, bt_r, bt_g, bt_b;
    blend_mud_color(def->skin,  mud_f * 0.50f, flash, &sk_r, &sk_g, &sk_b);
    blend_mud_color(def->gear1, mud_f * 0.58f, flash, &g1_r, &g1_g, &g1_b);
    blend_mud_color(def->gear2, mud_f * 0.35f, flash, &g2_r, &g2_g, &g2_b);
    blend_mud_color(def->hair,  mud_f * 0.30f, false, &hr_r, &hr_g, &hr_b);
    blend_mud_color(def->boot,  mud_f * 0.65f, false, &bt_r, &bt_g, &bt_b);

    float prog = (f->act_dur > 0.01f) ? (1.0f - f->act_timer / f->act_dur) : 0.0f;
    float move_mag = fabsf(f->vx) + fabsf(f->vy);
    float bob = (f->action == ACT_IDLE) ? sinf(f->anim_t * 6.5f) * 3.0f : 0.0f;
    float air_lift = 0.0f;
    float lunge = 0.0f;

    if (f->action == ACT_STRIKE) {
        lunge = (float)dir * sinf(prog * 3.14159f) * 28.0f;
    } else if (f->action == ACT_SPINKICK) {
        lunge = (float)dir * sinf(prog * 3.14159f) * 34.0f;
        air_lift = sinf(prog * 3.14159f) * 34.0f;
    } else if (f->action == ACT_RANA) {
        lunge = (float)dir * sinf(prog * 3.14159f) * 42.0f;
        air_lift = sinf(prog * 3.14159f) * 52.0f;
    } else if (f->action == ACT_FINISHER) {
        lunge = (float)dir * sinf(prog * 3.14159f) * 48.0f;
        air_lift = sinf(prog * 3.14159f) * 44.0f;
    } else if (f->action == ACT_BUNGHOLE) {
        air_lift = sinf(prog * 3.14159f) * 26.0f;
    } else if (f->action == ACT_METEOR_DIVE) {
        lunge = (float)dir * sinf(prog * 3.14159f) * 56.0f;
        air_lift = sinf(prog * 3.14159f) * 95.0f;
    } else if (f->action == ACT_CYCLONE) {
        lunge = (float)dir * sinf(prog * 6.28318f) * 32.0f;
        air_lift = sinf(prog * 3.14159f) * 38.0f;
    } else if (f->action == ACT_HITSTUN) {
        lunge = -(float)dir * 14.0f;
    }

    int bx = fx + (int)lunge;
    int by = fy + (down ? 10 : (int)(bob - air_lift));

    /* Special shockwave / motion / evolution aura behind fighter */
    if (f->overdrive_t > 0.0f) {
        int pulse = (int)(sinf(g_time * 16.0f) * 10.0f);
        draw_filled_ellipse(g_ren, bx, by - 72, 74 + pulse, 92 + pulse, 250, 204, 21, 95);
        draw_filled_ellipse(g_ren, bx, by - 72, 54 + pulse / 2, 70 + pulse / 2, 255, 245, 160, 85);
    } else if (g_mode == MODE_CAREER && slot == 0 && g_career.level >= 4) {
        uint8_t ea = (uint8_t)(30 + (g_career.level >= 8 ? 30 : 12));
        draw_filled_ellipse(g_ren, bx, by - 68, 56, 74, 168, 85, 247, ea);
    }
    if (f->rope_boost_t > 0.0f) {
        draw_filled_ellipse(g_ren, bx, by - 65, 58, 72, 250, 204, 21, 58);
    }
    if (f->action == ACT_BUNGHOLE || f->action == ACT_FINISHER) {
        draw_filled_ellipse(g_ren, bx, fy, 130, 52, 250, 204, 21, 95);
        draw_filled_ellipse(g_ren, bx, fy, 88, 34, 244, 114, 182, 110);
    } else if (f->action == ACT_METEOR_DIVE) {
        draw_filled_ellipse(g_ren, bx, by - 55, 68, 68, 248, 113, 113, 110);
        draw_filled_ellipse(g_ren, bx, fy, 115, 42, 250, 204, 21, 95);
    } else if (f->action == ACT_MUD_SHIELD) {
        draw_filled_ellipse(g_ren, bx, by - 75, 86, 94, 56, 220, 255, 115);
        draw_filled_ellipse(g_ren, bx, by - 75, 64, 70, 140, 88, 38, 110);
    } else if (f->action == ACT_CYCLONE) {
        draw_filled_ellipse(g_ren, bx, by - 95, 96, 26, 56, 220, 255, 120);
        draw_filled_ellipse(g_ren, bx, by - 55, 116, 32, 250, 204, 21, 115);
        draw_filled_ellipse(g_ren, bx, fy - 10, 132, 40, 124, 72, 32, 120);
    } else if (f->action == ACT_SPINKICK) {
        draw_filled_ellipse(g_ren, bx + dir * 20, by - 78, 72, 24, 250, 204, 21, 90);
    } else if (f->action == ACT_SWEEP) {
        draw_filled_ellipse(g_ren, bx + dir * 28, fy - 12, 82, 20, 56, 220, 255, 110);
    } else if (f->action == ACT_RANA) {
        draw_filled_ellipse(g_ren, bx, by - 88, 68, 42, 56, 220, 255, 85);
    }

    if (down) {
        /* LEGO Minifig knocked down / Brick-Burst scattered pieces on K.O.! */
        if (f->action == ACT_KO) {
            draw_lego_brick(bx - 52, by - 14, 28, 14, g1_r, g1_g, g1_b, 2);
            draw_lego_brick(bx - 16, by - 10, 24, 14, bt_r, bt_g, bt_b, 2);
            draw_lego_brick(bx + 18, by - 16, 26, 14, g2_r, g2_g, g2_b, 2);
            draw_lego_stud_disc(bx - 34, by - 22, 6, 250, 204, 21, 255);
            draw_lego_stud_disc(bx + 44, by - 18, 6, 56, 189, 248, 255);
        } else {
            draw_lego_brick(bx - dir * 56, by - 18, 34, 16, bt_r, bt_g, bt_b, 2);
            draw_lego_brick(bx - dir * 20, by - 24, 42, 22, g1_r, g1_g, g1_b, 2);
            draw_lego_claw(bx + dir * 32, by - 16, dir, sk_r, sk_g, sk_b);
        }
        /* Detached/resting LEGO cylindrical head with stud on top */
        int hx = bx + dir * 28, hy = by - 36;
        draw_lego_brick(hx - 10, hy - 30, 20, 7, 250, 204, 21, 0);
        draw_lego_brick(hx - 22, hy - 23, 44, 44, sk_r, sk_g, sk_b, 0);
        if (g_heads[f->roster_idx]) {
            SDL_Rect hr = { hx - 20, hy - 21, 40, 40 };
            SDL_RenderCopy(g_ren, g_heads[f->roster_idx], NULL, &hr);
        }
        draw_filled_ellipse(g_ren, bx, by + 2, 60, 12, 86, 50, 24, 150);
    } else {
        int hip_y = by - 56;
        int sh_y  = by - 104;
        int hd_x  = bx + dir * 2;
        int hd_y  = by - 134;
        int torso_w = is_male ? 26 : (is_heavy ? 26 : 22);

        /* 1. LEGO Hairpiece / Veil back block */
        if (tr & TRAIT_LONG_HAIR) {
            int sway = (int)(sinf(f->anim_t * 6.0f) * 4.0f - f->vx * 0.02f);
            draw_lego_brick(hd_x - dir * 16 - 14 + sway, hd_y - 12, 34, 52, hr_r, hr_g, hr_b, 0);
        } else if (tr & TRAIT_HABIT) {
            draw_lego_brick(hd_x - 26, hd_y - 22, 52, 58, 242, 246, 252, 0);
            fb_fill_rect(hd_x - 26, hd_y + 24, 52, 6, 29, 78, 216, 255);
        }

        /* 2. Back LEGO Arm + Iconic C-Shaped Claw Hand */
        int ba_sh_x = bx - dir * (torso_w - 2), ba_sh_y = sh_y + 6;
        int ba_ha_x = ba_sh_x - dir * 12, ba_ha_y = sh_y + 34;
        if (f->action == ACT_TAUNT) {
            ba_ha_x = ba_sh_x - dir * 20; ba_ha_y = sh_y - 34;
        } else if (f->action == ACT_GRAPPLE) {
            ba_ha_x = bx + dir * 42; ba_ha_y = sh_y + 8;
        } else if (f->blocking) {
            ba_ha_x = bx + dir * 22; ba_ha_y = sh_y - 10;
        }
        draw_capsule(ba_sh_x, ba_sh_y, ba_ha_x, ba_ha_y, 7, g1_r, g1_g, g1_b);
        draw_lego_claw(ba_ha_x, ba_ha_y, dir, 250, 204, 21);

        /* 3. Articulated Blocky LEGO Minifig Legs + Blocky Feet */
        float walk = (move_mag > 20.0f) ? sinf(f->anim_t * 15.0f) : sinf(f->anim_t * 3.5f) * 0.12f;
        int stride = (int)(walk * 16.0f);
        int bl_x = bx - dir * 10 - stride / 2;
        int fl_x = bx + dir * 10 + stride / 2;

        if (f->action == ACT_SPINKICK || f->action == ACT_RANA) {
            /* High flying LEGO brick kick! */
            draw_lego_brick(bl_x - 10, hip_y + 4, 20, 44, g1_r, g1_g, g1_b, 0);
            draw_lego_brick(bx + dir * 18, hip_y - 18, 44, 18, bt_r, bt_g, bt_b, 2);
        } else {
            /* Back blocky LEGO leg + boot toe */
            draw_lego_brick(bl_x - 10, hip_y + 6, 20, 34, sk_r, sk_g, sk_b, 0);
            draw_lego_brick(bl_x - 10, by - 18, 22, 18, bt_r, bt_g, bt_b, 0);
            fb_fill_rect(bl_x + (dir > 0 ? 4 : -14), by - 8, 12, 8, bt_r, bt_g, bt_b, 255);
            /* Front blocky LEGO leg + boot toe */
            draw_lego_brick(fl_x - 10, hip_y + 6, 20, 36, sk_r, sk_g, sk_b, 0);
            draw_lego_brick(fl_x - 10, by - 18, 22, 18, bt_r, bt_g, bt_b, 0);
            fb_fill_rect(fl_x + (dir > 0 ? 4 : -14), by - 8, 12, 8, bt_r, bt_g, bt_b, 255);
        }

        /* 4. Iconic Blocky LEGO Hip Piece + Tapered Plastic Torso */
        draw_lego_brick(bx - torso_w, hip_y - 6, torso_w * 2, 16, g2_r, g2_g, g2_b, 0);
        if (tr & TRAIT_KILT) {
            draw_lego_brick(bx - torso_w, sh_y, torso_w * 2, 46, g1_r, g1_g, g1_b, 0);
            draw_lego_brick(bx - torso_w - 2, hip_y - 6, (torso_w + 2) * 2, 26, g1_r, g1_g, g1_b, 0);
            for (int px = -torso_w + 4; px <= torso_w - 4; px += 8) {
                draw_thick_line(g_ren, bx + px, hip_y - 5, bx + px, hip_y + 18, 2, g2_r, g2_g, g2_b, 220);
            }
            fb_fill_rect(bx - 7, hip_y - 6, 14, 8, 250, 204, 21, 255);
        } else if (tr & TRAIT_POPE) {
            draw_lego_brick(bx - torso_w, sh_y, torso_w * 2, 54, g1_r, g1_g, g1_b, 0);
            fb_fill_rect(bx - 13, sh_y + 3, 7, 48, 185, 28, 28, 255);
            fb_fill_rect(bx + 6,  sh_y + 3, 7, 48, 185, 28, 28, 255);
            fb_fill_rect(bx - 13, sh_y + 44, 7, 6, 250, 204, 21, 255);
            fb_fill_rect(bx + 6,  sh_y + 44, 7, 6, 250, 204, 21, 255);
        } else if (is_male) {
            draw_lego_brick(bx - torso_w, sh_y, torso_w * 2, 48, g1_r, g1_g, g1_b, 0);
            draw_thick_line(g_ren, bx - 14, sh_y + 6, bx, sh_y + 28, 3, g2_r, g2_g, g2_b, 255);
            draw_thick_line(g_ren, bx + 14, sh_y + 6, bx, sh_y + 28, 3, g2_r, g2_g, g2_b, 255);
        } else {
            /* Female LEGO minifig torso with waist print + bright wrestling top */
            draw_lego_brick(bx - torso_w, sh_y, torso_w * 2, 48, g1_r, g1_g, g1_b, 0);
            fb_fill_rect(bx - torso_w + 4, sh_y + 26, (torso_w - 4) * 2, 16, sk_r, sk_g, sk_b, 255);
            fb_fill_rect(bx - torso_w + 1, sh_y + 41, (torso_w - 1) * 2, 6, g2_r, g2_g, g2_b, 255);
            if (tr & TRAIT_PEARLS) {
                for (int px = -12; px <= 12; px += 6) {
                    draw_filled_circle(g_ren, bx + px, sh_y + 6, 3, 248, 250, 252, 255);
                }
            }
        }
        /* Glossy vertical plastic sheen bar on left side of LEGO torso */
        fb_fill_rect(bx - torso_w + 3, sh_y + 3, 5, 40, 255, 255, 255, 70);

        if (tr & TRAIT_ELTON) {
            for (int px = -24; px <= 24; px += 8) {
                draw_lego_stud_disc(bx + px, sh_y + 3, 6, (px & 8) ? 248 : 236, (px & 8) ? 240 : 72, (px & 8) ? 250 : 153, 255);
            }
        }

        /* 5. LEGO Neck Peg + Cylindrical Minifig Head with Top LEGO Stud + Portrait Face */
        fb_fill_rect(bx - 7, sh_y - 8, 14, 10, 234, 179, 8, 255);
        /* Top LEGO head stud! */
        draw_lego_brick(hd_x - 10, hd_y - 36, 20, 9, 250, 204, 21, 0);
        /* Cylindrical glossy minifig head block */
        draw_lego_brick(hd_x - 24, hd_y - 26, 48, 52, 250, 204, 21, 0);
        if (g_heads[f->roster_idx]) {
            SDL_Rect head_rc = { hd_x - 22, hd_y - 24, 44, 48 };
            SDL_RenderCopy(g_ren, g_heads[f->roster_idx], NULL, &head_rc);
        }
        /* Glossy plastic glare strip on minifig head */
        fb_fill_rect(hd_x - 21, hd_y - 22, 4, 42, 255, 255, 255, 75);

        /* Snap-on LEGO Headgear / Hairpiece / Crown / Mitre */
        if (tr & TRAIT_POPE) {
            draw_lego_brick(hd_x - 16, hd_y - 54, 32, 28, 248, 250, 252, 1);
            fb_fill_rect(hd_x - 2, hd_y - 50, 4, 22, 250, 204, 21, 255);
            fb_fill_rect(hd_x - 12, hd_y - 38, 24, 4, 250, 204, 21, 255);
        } else if (tr & TRAIT_CROWN) {
            draw_lego_brick(hd_x - 22, hd_y - 38, 44, 12, 250, 204, 21, 3);
            for (int k = -1; k <= 1; k++) {
                draw_filled_circle(g_ren, hd_x + k * 14, hd_y - 32, 3, 225, 29, 46, 255);
            }
        } else if (tr & TRAIT_HABIT) {
            draw_lego_brick(hd_x - 25, hd_y - 32, 50, 10, 248, 250, 252, 0);
            fb_fill_rect(hd_x - 24, hd_y - 25, 48, 3, 29, 78, 216, 255);
        } else {
            draw_lego_brick(hd_x - 25, hd_y - 33, 50, 11, hr_r, hr_g, hr_b, 2);
        }

        if (tr & TRAIT_ELTON) {
            draw_filled_circle(g_ren, hd_x - 9, hd_y - 4, 8, 236, 72, 153, 220);
            draw_filled_circle(g_ren, hd_x + 9, hd_y - 4, 8, 236, 72, 153, 220);
            draw_rect_outline(g_ren, hd_x - 16, hd_y - 10, 14, 12, 2, 250, 204, 21, 255);
            draw_rect_outline(g_ren, hd_x + 2,  hd_y - 10, 14, 12, 2, 250, 204, 21, 255);
        } else if (tr & TRAIT_GLASSES) {
            draw_rect_outline(g_ren, hd_x - 15, hd_y - 8, 12, 8, 2, 20, 20, 28, 255);
            draw_rect_outline(g_ren, hd_x + 3,  hd_y - 8, 12, 8, 2, 20, 20, 28, 255);
            draw_thick_line(g_ren, hd_x - 3, hd_y - 4, hd_x + 3, hd_y - 4, 2, 20, 20, 28, 255);
        }

        if (tr & TRAIT_MUSTACHE) {
            fb_fill_rect(hd_x - 8 + dir * 2, hd_y + 8, 16, 4, 20, 18, 22, 255);
        }

        /* 6. Front LEGO Arm + Iconic C-Shaped Claw Hand + Attack Motion Arc */
        int fa_sh_x = bx + dir * (torso_w - 2), fa_sh_y = sh_y + 6;
        int fa_ha_x = fa_sh_x + dir * 22, fa_ha_y = sh_y + 24;

        if (f->action == ACT_STRIKE || f->action == ACT_FINISHER) {
            fa_ha_x = fa_sh_x + dir * 56; fa_ha_y = sh_y + 2;
            draw_thick_line(g_ren, fa_sh_x + dir * 22, sh_y - 14, fa_ha_x + dir * 12, sh_y + 12,
                            5, 250, 204, 21, 210);
        } else if (f->action == ACT_THROW) {
            fa_ha_x = fa_sh_x + dir * 42; fa_ha_y = sh_y - 20;
        } else if (f->action == ACT_TAUNT) {
            fa_ha_x = fa_sh_x + dir * 20; fa_ha_y = sh_y - 34;
        } else if (f->action == ACT_GRAPPLE) {
            fa_ha_x = bx + dir * 46; fa_ha_y = sh_y + 10;
        } else if (f->blocking) {
            fa_ha_x = bx + dir * 26; fa_ha_y = sh_y - 14;
        }
        draw_capsule(fa_sh_x, fa_sh_y, fa_ha_x, fa_ha_y, 7, g1_r, g1_g, g1_b);
        draw_lego_claw(fa_ha_x, fa_ha_y, dir, 250, 204, 21);

        /* Equipped LEGO Ringside Prop rendered in claw hand */
        if (f->held_prop == PROP_CHAIR) {
            draw_lego_brick(fa_ha_x + dir * 10 - 14, fa_ha_y - 26, 28, 30, 185, 200, 218, 2);
        } else if (f->held_prop == PROP_BUCKET) {
            draw_lego_brick(fa_ha_x + dir * 8 - 11, fa_ha_y - 14, 22, 20, 180, 130, 42, 2);
        }

        /* 7. Glossy mud-stud splatters clinging to plastic minifig as Mud% rises */
        if (f->mud > 15.0f) {
            uint8_t ma = u8_clamp((int)(f->mud * 2.1f));
            draw_lego_stud_disc(bx - 9, hip_y + 12, 6, 86, 48, 20, ma);
            draw_lego_stud_disc(bx + 10, sh_y + 22, 5, 74, 42, 18, ma);
            if (f->mud > 45.0f) {
                draw_lego_stud_disc(hd_x + dir * 9, hd_y + 10, 5, 82, 46, 20, ma);
                draw_lego_stud_disc(bx - 4, by - 22, 6, 78, 44, 18, ma);
            }
        }

        /* Guard shield glow */
        if (f->blocking) {
            draw_filled_ellipse(g_ren, bx + dir * 18, sh_y + 10, 38, 68, 56, 220, 255, 65);
            draw_rect_outline(g_ren, bx - 40, by - 168, 80, 172, 3, 56, 220, 255, 200);
        }
    }

    /* P1 / P2 / CPU tag overhead (+ held prop indicator) */
    const char *tag = (slot == 0) ? "P1" : (g_two_player ? "P2" : "CPU");
    draw_text_centered(g_ren, bx, by - (down ? 74 : 188), tag, 2,
                       slot == 0 ? 250 : 56, slot == 0 ? 204 : 220, slot == 0 ? 21 : 255);
    if (!down && f->held_prop != PROP_NONE) {
        draw_text_centered(g_ren, bx, by - 208,
                           f->held_prop == PROP_CHAIR ? "[CHAIR]" : "[BUCKET]", 1,
                           f->held_prop == PROP_CHAIR ? 226 : 250,
                           f->held_prop == PROP_CHAIR ? 232 : 204,
                           f->held_prop == PROP_CHAIR ? 240 : 21);
    }
}

static void draw_hud(void) {
    /* Top HUD panels */
    for (int i = 0; i < 2; i++) {
        Fighter *f = &g_f[i];
        int x = (i == 0) ? 20 : 790;
        SDL_SetRenderDrawColor(g_ren, 16, 12, 28, 225);
        SDL_Rect panel = { x, 14, 470, 86 };
        SDL_RenderFillRect(g_ren, &panel);
        draw_rect_outline(g_ren, x, 14, 470, 86, 2,
                          i == 0 ? 250 : 168, i == 0 ? 204 : 85, i == 0 ? 21 : 247, 255);

        /* Portrait */
        SDL_Rect pr = { i == 0 ? x + 8 : x + 392, 22, 70, 70 };
        if (g_portraits[f->roster_idx]) SDL_RenderCopy(g_ren, g_portraits[f->roster_idx], NULL, &pr);
        draw_rect_outline(g_ren, pr.x, pr.y, pr.w, pr.h, 2, 255, 255, 255, 180);

        int bx = (i == 0) ? x + 88 : x + 12;
        int bw = 370;
        char hdr[72];
        snprintf(hdr, sizeof(hdr), "%.11s  PTS:%d  M%d%%",
                 ROSTER[f->roster_idx].name, g_round_score[i], (int)f->mud);
        draw_text(g_ren, bx, 22, hdr, 2, f->overdrive_t > 0.0f ? 250 : 255, f->overdrive_t > 0.0f ? 204 : 255, f->overdrive_t > 0.0f ? 21 : 255);

        /* HP bar with delayed trailing damage indicator */
        SDL_SetRenderDrawColor(g_ren, 40, 20, 26, 255);
        SDL_Rect hbg = { bx, 44, bw, 18 };
        SDL_RenderFillRect(g_ren, &hbg);
        int tw = (int)(bw * clampf(f->hp_trail / fmaxf(1.0f, f->max_hp), 0.0f, 1.0f));
        if (tw > 0) {
            SDL_SetRenderDrawColor(g_ren, 254, 240, 138, 255);
            SDL_Rect tfill = { bx, 44, tw, 18 };
            SDL_RenderFillRect(g_ren, &tfill);
        }
        int hw = (int)(bw * clampf(f->hp / fmaxf(1.0f, f->max_hp), 0.0f, 1.0f));
        bool low_hp = (f->hp > 0.0f && f->hp / fmaxf(1.0f, f->max_hp) <= 0.25f);
        uint8_t hr = low_hp ? ((int)(g_time * 8.0f) & 1 ? 255 : 220) : (i == 0 ? 34 : 239);
        uint8_t hg = low_hp ? 38 : (i == 0 ? 197 : 68);
        uint8_t hb = low_hp ? 38 : (i == 0 ? 94 : 68);
        SDL_SetRenderDrawColor(g_ren, hr, hg, hb, 255);
        SDL_Rect hfill = { bx, 44, hw, 18 };
        SDL_RenderFillRect(g_ren, &hfill);

        /* Hype bar */
        SDL_SetRenderDrawColor(g_ren, 30, 24, 48, 255);
        SDL_Rect ybg = { bx, 68, 190, 12 };
        SDL_RenderFillRect(g_ren, &ybg);
        int yw = (int)(190.0f * f->hype / 100.0f);
        SDL_SetRenderDrawColor(g_ren, f->hype >= 100.0f ? 255 : 250, f->hype >= 100.0f ? 80 : 204, f->hype >= 100.0f ? 180 : 21, 255);
        SDL_Rect yfill = { bx, 68, yw, 12 };
        SDL_RenderFillRect(g_ren, &yfill);
        {
            char htxt[32];
            if (f->hype >= 100.0f) snprintf(htxt, sizeof(htxt), "%s FINISHER READY!", bind_short(BIND_PINFIN));
            else snprintf(htxt, sizeof(htxt), "HYPE");
            draw_text(g_ren, bx + 4, 69, htxt, 1, 10, 10, 15);
        }

        /* Stamina bar */
        SDL_SetRenderDrawColor(g_ren, 20, 34, 48, 255);
        SDL_Rect sbg = { bx + 200, 68, 170, 12 };
        SDL_RenderFillRect(g_ren, &sbg);
        int sw = (int)(170.0f * f->stam / 100.0f);
        SDL_SetRenderDrawColor(g_ren, 56, 189, 248, 255);
        SDL_Rect sfill = { bx + 200, 68, sw, 12 };
        SDL_RenderFillRect(g_ren, &sfill);
    }

    /* Center Round (1-3), 90s Timer, and Best-of-3 LEGO Stud Pips */
    SDL_SetRenderDrawColor(g_ren, 16, 12, 28, 235);
    SDL_Rect cbox = { 504, 12, 272, 86 };
    SDL_RenderFillRect(g_ren, &cbox);
    draw_rect_outline(g_ren, 504, 12, 272, 86, 3, 250, 204, 21, 255);
    {
        char rstr[36];
        snprintf(rstr, sizeof(rstr), "ROUND %d / 3  (BO3)", g_bout_round);
        draw_text_centered(g_ren, 640, 20, rstr, 2, 250, 204, 21);
    }
    {
        char tbuf[16];
        int secs = (int)ceilf(g_match_timer);
        snprintf(tbuf, sizeof(tbuf), "%02d:%02d", secs / 60, secs % 60);
        bool low_t = (secs <= 10);
        draw_text_centered(g_ren, 640, 44, tbuf, 4, 255, low_t ? 80 : 255, low_t ? 80 : 255);
    }
    /* Round-win LEGO stud pips: 2 on left for P1, 2 on right for P2 */
    for (int k = 0; k < 2; k++) {
        bool p1_won = (g_round_wins[0] > k);
        bool p2_won = (g_round_wins[1] > k);
        draw_lego_stud_disc(532 + k * 24, 82, 7,
                            p1_won ? 250 : 55, p1_won ? 204 : 48, p1_won ? 21 : 72, 255);
        draw_lego_stud_disc(748 - k * 24, 82, 7,
                            p2_won ? 56 : 55, p2_won ? 220 : 48, p2_won ? 255 : 72, 255);
    }
    draw_text_centered(g_ren, 640, 79, "SCORE OR K.O.", 1, 186, 230, 253);

    /* Critical Low-HP / Finish Her Screen-Edge Pulse */
    {
        bool p1_low = (g_f[0].hp > 0.0f && g_f[0].hp / fmaxf(1.0f, g_f[0].max_hp) <= 0.25f);
        if (p1_low || g_finish_her || g_fatality_anim) {
            uint8_t ea = (uint8_t)(75 + sinf(g_time * 9.0f) * 45.0f);
            SDL_SetRenderDrawColor(g_ren, 220, 26, 38, ea);
            SDL_Rect top = { 0, 0, SCREEN_W, 10 };
            SDL_Rect bot = { 0, SCREEN_H - 10, SCREEN_W, 10 };
            SDL_Rect lft = { 0, 10, 10, SCREEN_H - 20 };
            SDL_Rect rgt = { SCREEN_W - 10, 10, 10, SCREEN_H - 20 };
            SDL_RenderFillRect(g_ren, &top);
            SDL_RenderFillRect(g_ren, &bot);
            SDL_RenderFillRect(g_ren, &lft);
            SDL_RenderFillRect(g_ren, &rgt);
        }
    }

    /* Live Arcade Combo Counter Badges (2+ Hits!) */
    for (int i = 0; i < 2; i++) {
        if (g_f[i].combo_count >= 2 && g_f[i].combo_window > 0.0f) {
            int cx = (i == 0) ? 24 : 996;
            SDL_SetRenderDrawColor(g_ren, 24, 10, 38, 225);
            SDL_Rect cb = { cx, 110, 260, 48 };
            SDL_RenderFillRect(g_ren, &cb);
            draw_rect_outline(g_ren, cx, 110, 260, 48, 3,
                              g_f[i].combo_count >= 4 ? 244 : 250,
                              g_f[i].combo_count >= 4 ? 114 : 204,
                              g_f[i].combo_count >= 4 ? 182 : 21, 255);
            char ctxt[36];
            snprintf(ctxt, sizeof(ctxt), "%d HIT %s!", g_f[i].combo_count,
                     g_f[i].combo_count >= 5 ? "ULTRA" : "COMBO");
            draw_text_centered(g_ren, cx + 130, 122, ctxt, 3, 254, 240, 138);
        }
    }

    /* Mid-air mud catch alert */
    for (int i = 0; i < MAX_GLOBS; i++) {
        if (g_globs[i].active && g_globs[i].owner == 1 &&
            hypotf(g_globs[i].x - g_f[0].x, g_globs[i].y - g_f[0].y) < 155.0f) {
            char cmsg[64];
            snprintf(cmsg, sizeof(cmsg), "PRESS %s TO CATCH MUD!!", bind_name(BIND_MUD));
            draw_text_centered(g_ren, 640, 126, cmsg, 3, 250, 204, 21);
            break;
        }
    }

    /* Grapple / Pin mash bar */
    if (g_in_grapple || g_in_pin) {
        SDL_SetRenderDrawColor(g_ren, 12, 8, 22, 235);
        SDL_Rect mb = { 380, 148, 520, 64 };
        SDL_RenderFillRect(g_ren, &mb);
        draw_rect_outline(g_ren, 380, 148, 520, 64, 3, 250, 204, 21, 255);
        if (g_in_grapple) {
            char mhdr[84];
            snprintf(mhdr, sizeof(mhdr), "GRAPPLE! %s:SLAM  %s:SUPLEX  %s:DUNK!",
                     bind_short(BIND_GRAPPLE), bind_short(BIND_STRIKE), bind_short(BIND_MUD));
            draw_text_centered(g_ren, 640, 158, mhdr, 2, 250, 204, 21);
            SDL_SetRenderDrawColor(g_ren, 239, 68, 68, 255);
            SDL_Rect bg = { 410, 184, 460, 18 };
            SDL_RenderFillRect(g_ren, &bg);
            SDL_SetRenderDrawColor(g_ren, 34, 197, 94, 255);
            SDL_Rect fg = { 410, 184, (int)(460.0f * g_grapple_meter / 100.0f), 18 };
            SDL_RenderFillRect(g_ren, &fg);
        } else {
            char phdr[64];
            snprintf(phdr, sizeof(phdr), "PINFALL COUNT! MASH %s TO KICKOUT!", bind_name(BIND_DASH));
            draw_text_centered(g_ren, 640, 158, phdr, 2, 250, 204, 21);
            SDL_SetRenderDrawColor(g_ren, 50, 20, 30, 255);
            SDL_Rect bg = { 410, 184, 460, 18 };
            SDL_RenderFillRect(g_ren, &bg);
            SDL_SetRenderDrawColor(g_ren, 250, 204, 21, 255);
            SDL_Rect fg = { 410, 184, (int)(460.0f * clampf(g_pin_progress / 100.0f, 0.0f, 1.0f)), 18 };
            SDL_RenderFillRect(g_ren, &fg);
        }
    }

    /* Center announcer callout */
    if (g_callout_t > 0.0f) {
        draw_text_centered(g_ren, 640, 224, g_callout, 4, 250, 204, 21);
    }

    /* Bottom commentary bar & Dynamic DualShock 3 control legend */
    SDL_SetRenderDrawColor(g_ren, 12, 10, 22, 230);
    SDL_Rect cticker = { 40, 648, 1200, 32 };
    SDL_RenderFillRect(g_ren, &cticker);
    draw_rect_outline(g_ren, 40, 648, 1200, 32, 2, 225, 29, 46, 255);
    char cline[128];
    snprintf(cline, sizeof(cline), "B&B BOOTH [%s]: %s", g_comm_speaker, g_comm_line);
    draw_text(g_ren, 54, 657, cline, 2, 248, 250, 252);

    {
        char legend[180];
        snprintf(legend, sizeof(legend),
            "%s:HIT  %s:GRAPPLE  %s:MUD/CATCH  %s:FIN/PIN  %s:BLOCK  %s:DASH  %s:SPIN  %s:RANA  %s:BUNG  %s:TAUNT  START:PAUSE",
            bind_short(BIND_STRIKE), bind_short(BIND_GRAPPLE), bind_short(BIND_MUD),
            bind_short(BIND_PINFIN), bind_short(BIND_BLOCK), bind_short(BIND_DASH),
            bind_short(BIND_SPINKICK), bind_short(BIND_RANA), bind_short(BIND_BUNGHOLE),
            bind_short(BIND_TAUNT));
        draw_text_centered(g_ren, 640, 690, legend, 1, 180, 195, 215);
    }
}

static void render_combat(void) {
    int sx = (g_shake > 0.1f) ? (int)frand_range(-g_shake, g_shake) : 0;
    int sy = (g_shake > 0.1f) ? (int)frand_range(-g_shake, g_shake) : 0;

    draw_arena(sx, sy);

    /* Depth-sort fighters by Y */
    int first = (g_f[0].y <= g_f[1].y) ? 0 : 1;
    draw_fighter(first, sx, sy);
    draw_fighter(1 - first, sx, sy);

    /* Flying mud globs */
    for (int i = 0; i < MAX_GLOBS; i++) {
        if (!g_globs[i].active) continue;
        int gx = (int)g_globs[i].x + sx;
        int gy = (int)(g_globs[i].y - g_globs[i].z) + sy;
        int rad = g_globs[i].mega ? 24 : (g_globs[i].countered ? 16 : 12);
        draw_filled_ellipse(g_ren, gx, (int)g_globs[i].y + sy, g_globs[i].mega ? 26 : 14, g_globs[i].mega ? 10 : 6, 30, 16, 8, 150);
        if (g_globs[i].mega) {
            draw_filled_circle(g_ren, gx, gy, rad + 4, 250, 204, 21, 180);
        }
        draw_filled_circle(g_ren, gx, gy, rad,
                           g_globs[i].countered ? 250 : 104,
                           g_globs[i].countered ? 204 : 60,
                           g_globs[i].countered ? 21 : 26, 255);
    }

    /* Particles: mud droplets, shiny LEGO Studs (kind==1), and tumbling LEGO 2x1 Bricks (kind==2) */
    for (int i = 0; i < MAX_PARTICLES; i++) {
        if (!g_parts[i].active) continue;
        uint8_t a = (uint8_t)(255.0f * clampf(g_parts[i].life / fmaxf(0.01f, g_parts[i].max_life), 0.0f, 1.0f));
        int px = (int)g_parts[i].x + sx;
        int py = (int)g_parts[i].y + sy;
        if (g_parts[i].kind == 1) {
            draw_lego_stud_disc(px, py, g_parts[i].size, g_parts[i].r, g_parts[i].g, g_parts[i].b, a);
        } else if (g_parts[i].kind == 2) {
            draw_lego_brick(px - g_parts[i].size, py - g_parts[i].size / 2,
                            g_parts[i].size * 2, g_parts[i].size,
                            g_parts[i].r, g_parts[i].g, g_parts[i].b, 2);
        } else {
            fb_fill_rect(px, py, g_parts[i].size, g_parts[i].size,
                         g_parts[i].r, g_parts[i].g, g_parts[i].b, a);
        }
    }

    /* Bouncy BOING!! Gong Splash Flash */
    if (g_boing_flash_t > 0.0f) {
        int bounce = (int)(sinf(g_boing_flash_t * 28.0f) * 14.0f);
        draw_lego_brick(420, 260 + bounce, 440, 64, 239, 68, 68, 6);
        draw_text_centered(g_ren, 640, 276 + bounce, "BOING!!", 5, 250, 204, 21);
    }

    /* Intermission Round-Over Scoreboard Card */
    if (g_round_over_t > 0.0f) {
        SDL_SetRenderDrawColor(g_ren, 12, 8, 24, 230);
        SDL_Rect rc = { 280, 336, 720, 146 };
        SDL_RenderFillRect(g_ren, &rc);
        draw_rect_outline(g_ren, 280, 336, 720, 146, 4, 250, 204, 21, 255);
        draw_text_centered(g_ren, 640, 354, g_round_over_banner, 3, 250, 204, 21);
        char sline[96];
        snprintf(sline, sizeof(sline), "SCORE: %s %d  -  %d %s   |   ROUNDS: %d - %d",
                 ROSTER[g_f[0].roster_idx].name, g_round_score[0],
                 g_round_score[1], ROSTER[g_f[1].roster_idx].name,
                 g_round_wins[0], g_round_wins[1]);
        draw_text_centered(g_ren, 640, 404, sline, 2, 255, 255, 255);
        char nline[64];
        snprintf(nline, sizeof(nline), "GET READY FOR ROUND %d...", g_bout_round + 1);
        draw_text_centered(g_ren, 640, 442, nline, 2, 56, 220, 255);
    }

    /* Popups */
    for (int i = 0; i < MAX_POPUPS; i++) {
        if (!g_popups[i].active) continue;
        draw_text_centered(g_ren, (int)g_popups[i].x + sx, (int)g_popups[i].y + sy,
                           g_popups[i].text, g_popups[i].scale,
                           g_popups[i].r, g_popups[i].g, g_popups[i].b);
    }

    /* Signature Finisher PPV Cut-in Banner */
    if (g_fin_banner_t > 0.0f) {
        int fidx = g_f[g_fin_banner_slot].roster_idx;
        uint32_t c1 = ROSTER[fidx].gear1;
        uint32_t c2 = ROSTER[fidx].gear2;
        SDL_SetRenderDrawColor(g_ren, 10, 6, 20, 210);
        SDL_Rect fb = { 160, 260, 960, 112 };
        SDL_RenderFillRect(g_ren, &fb);
        draw_rect_outline(g_ren, 160, 260, 960, 112, 4, hex_r(c2), hex_g(c2), hex_b(c2), 255);
        SDL_SetRenderDrawColor(g_ren, hex_r(c1), hex_g(c1), hex_b(c1), 100);
        SDL_Rect fstrip = { 166, 266, 948, 100 };
        SDL_RenderFillRect(g_ren, &fstrip);
        if (g_portraits[fidx]) {
            SDL_Rect fpr = { 178, 272, 88, 88 };
            SDL_RenderCopy(g_ren, g_portraits[fidx], NULL, &fpr);
            draw_rect_outline(g_ren, 176, 270, 92, 92, 2, 255, 255, 255, 255);
        }
        draw_text_centered(g_ren, 680, 278, "SIGNATURE MUD FINISHER!!", 2, 250, 204, 21);
        draw_text_centered(g_ren, 680, 310, g_fin_banner_name, 4, 255, 255, 255);
    }

    /* Slow-Mo K.O. Flash Overlay */
    if (g_ko_cinematic) {
        uint8_t ka = (uint8_t)(60.0f * clampf(g_ko_t / 1.15f, 0.0f, 1.0f));
        SDL_SetRenderDrawColor(g_ren, 250, 204, 21, ka);
        SDL_Rect ko_ov = { 0, 0, SCREEN_W, SCREEN_H };
        SDL_RenderFillRect(g_ren, &ko_ov);
    }

    draw_hud();
}

/* ----- Menu Screens ----- */

static void update_render_intro(float dt) {
    g_intro_t += dt;
    if (g_intro_t > 6.5f || any_button_just_pressed(0)) {
        Mix_HaltChannel(0);
        g_screen = SCR_MODE;
        play_sfx(g_sfx_menu);
        return;
    }

    SDL_SetRenderDrawColor(g_ren, 10, 6, 18, 255);
    SDL_RenderClear(g_ren);
    draw_filled_ellipse(g_ren, 340, 260, 320, 220, 140, 20, 46, 55);
    draw_filled_ellipse(g_ren, 940, 260, 320, 220, 18, 120, 165, 55);

    if (g_logo_tex) {
        SDL_Rect lr = { (SCREEN_W - g_logo_w) / 2, 70, g_logo_w, g_logo_h };
        SDL_RenderCopy(g_ren, g_logo_tex, NULL, &lr);
    }
    draw_text_centered(g_ren, 640, 315, "PROUDLY PRESENTS:", 3, 250, 204, 21);
    if (g_intro_t > 0.8f) {
        draw_text_centered(g_ren, 640, 370, "MUDSLAM 3: THE BOING!!", 5, 250, 204, 21);
    }
    if (g_intro_t > 2.0f) {
        draw_text_centered(g_ren, 640, 440, "LEGO STYLE  -  3x90s ROUNDS  -  SCORE OR K.O.!", 3, 56, 220, 255);
    }
    if (g_intro_t > 2.6f) {
        draw_text_centered(g_ren, 640, 495, "BEAVIS SAYS: HEH HEH... BOING!!", 3, 248, 113, 113);
    }
    draw_text_centered(g_ren, 640, 645, "PRESS ANY BUTTON ON DUALSHOCK 3 TO CONTINUE", 2, 180, 195, 215);
}

static void update_render_mode(float dt) {
    (void)dt;
    if (JUST_PRESSED(0, left))  { g_mode_cursor = (g_mode_cursor + 4) % 5; play_sfx(g_sfx_menu); }
    if (JUST_PRESSED(0, right)) { g_mode_cursor = (g_mode_cursor + 1) % 5; play_sfx(g_sfx_menu); }
    if (JUST_PRESSED(0, triangle) || JUST_PRESSED(0, l1) || JUST_PRESSED(0, r1)) {
        g_two_player = !g_two_player;
        play_sfx(g_sfx_menu);
    }
    if (JUST_PRESSED(0, l2)) {
        g_arena_theme = (g_arena_theme + 1) % 4;
        write_save();
        play_sfx(g_sfx_menu);
    }
    if (JUST_PRESSED(0, r2)) {
        g_cpu_diff = (g_cpu_diff + 1) % 3;
        write_save();
        play_sfx(g_sfx_menu);
    }
    if (JUST_PRESSED(0, select)) {
        g_ctrl_return = SCR_MODE;
        g_ctrl_cursor = 0;
        g_ctrl_waiting_key = false;
        g_screen = SCR_CONTROLS;
        play_sfx(g_sfx_menu);
        return;
    }
    if (JUST_PRESSED(0, cross) || JUST_PRESSED(0, start)) {
        g_mode = (GameMode)g_mode_cursor;
        if (g_mode == MODE_SURVIVAL || g_mode == MODE_CAREER) g_two_player = false;
        if (g_mode == MODE_CAREER && g_career.active) {
            g_p1_idx = g_career.fighter_idx;
            g_p2_idx = g_career.schedule[g_career.week];
            g_career_cursor = 0;
            g_screen = SCR_CAREER;
            play_sfx(g_sfx_bell);
            return;
        }
        g_select_side = 0;
        g_screen = SCR_SELECT;
        g_cb_splash_t = g_cb_splash_dur;
        play_sfx(g_sfx_bell);
        if (g_voice_on && g_vo[VO_CHOOSE_BITCH]) {
            Mix_HaltChannel(0);
            Mix_PlayChannel(0, g_vo[VO_CHOOSE_BITCH], 0);
        }
        return;
    }

    SDL_SetRenderDrawColor(g_ren, 12, 8, 22, 255);
    SDL_RenderClear(g_ren);
    draw_filled_ellipse(g_ren, 640, 140, 500, 180, 110, 20, 42, 60);

    draw_text_centered(g_ren, 640, 34, "TWO BROTHERS ENTERTAINMENT - PS3HEN v3.0 LEGO EDITION", 2, 239, 68, 68);
    draw_text_centered(g_ren, 640, 68, "MUDSLAM 3: THE BOING!", 5, 250, 204, 21);
    draw_text_centered(g_ren, 640, 122, "3x90s BEST OF 3 - SCORE OR K.O. - SELECT MODE", 2, 186, 230, 253);

    /* Career stats bar */
    char stats[160];
    snprintf(stats, sizeof(stats), "TITLES: %d   CUPS: %d   WINS: %d   BEST SURV: W%d   CATCHES: %d   SLAMS: %d",
             g_career.titles_won, g_save.cups_won, g_save.matches_won,
             g_save.best_survival, g_save.total_catches, g_save.total_slams);
    SDL_SetRenderDrawColor(g_ren, 22, 16, 38, 240);
    SDL_Rect sbar = { 48, 170, 1184, 38 };
    SDL_RenderFillRect(g_ren, &sbar);
    draw_rect_outline(g_ren, 48, 170, 1184, 38, 2, 250, 204, 21, 180);
    draw_text_centered(g_ren, 640, 182, stats, 2, 254, 240, 138);

    /* 5 Mode Cards */
    const char *titles[5] = { "FACE TO FACE", "8-FIGHTER CUP", "TO THE DEATH", "SURVIVAL", "CHAMPIONSHIP" };
    const char *sub1[5]   = { "QUICK 1V1 MUD BOUT", "WIN 3 ROUNDS FOR", "HIGH DMG + NO CLOCK", "ENDLESS WAVES + BOSS", "10-WEEK RPG SEASON!" };
    const char *sub2[5]   = { "1P VS CPU OR 2P LOCAL", "MR. GOLDEN ROSE CUP!", "MUD-PIT FATALITY!", "HEAL +35% EACH WIN!", "LEVEL UP & NEW MOVES" };
    uint32_t colors[5]    = { 0xfacc15, 0x22d3ee, 0xef4444, 0x22c55e, 0xc084fc };

    for (int i = 0; i < 5; i++) {
        int cx = 24 + i * 248;
        bool sel = (g_mode_cursor == i);
        SDL_SetRenderDrawColor(g_ren, sel ? 42 : 20, sel ? 26 : 16, sel ? 56 : 34, 255);
        SDL_Rect card = { cx, 244, 236, 284 };
        SDL_RenderFillRect(g_ren, &card);
        draw_rect_outline(g_ren, cx, 244, 236, 284, sel ? 5 : 2,
                          sel ? hex_r(colors[i]) : 90, sel ? hex_g(colors[i]) : 95, sel ? hex_b(colors[i]) : 120, 255);

        draw_text_centered(g_ren, cx + 118, 276, titles[i], 2, hex_r(colors[i]), hex_g(colors[i]), hex_b(colors[i]));
        draw_text_centered(g_ren, cx + 118, 348, sub1[i], 1, 240, 244, 248);
        draw_text_centered(g_ren, cx + 118, 376, sub2[i], 1, 200, 210, 225);
        if (i == 4 && g_career.active) {
            char cinfo[40];
            snprintf(cinfo, sizeof(cinfo), "S%d WK%d LV.%d", g_career.season_num, g_career.week + 1, g_career.level);
            draw_text_centered(g_ren, cx + 118, 422, cinfo, 2, 250, 204, 21);
        }
        if (sel) {
            draw_text_centered(g_ren, cx + 118, 476, (i == 4 && g_career.active) ? "X: CONTINUE!" : "PRESS CROSS!", 2, 254, 240, 138);
        }
    }

    /* 1P/2P + Arena Theme + CPU AI Difficulty strip */
    SDL_SetRenderDrawColor(g_ren, 26, 22, 46, 255);
    SDL_Rect pill = { 120, 558, 1040, 48 };
    SDL_RenderFillRect(g_ren, &pill);
    draw_rect_outline(g_ren, 120, 558, 1040, 48, 2, 56, 220, 255, 255);
    char optbuf[144];
    snprintf(optbuf, sizeof(optbuf), "%s (TR)   |   ARENA: %s (L2)   |   CPU AI: %s (R2)",
             g_two_player ? "2P LOCAL" : "1P VS CPU",
             ARENA_NAMES[g_arena_theme % 4],
             DIFF_NAMES[g_cpu_diff % 3]);
    draw_text_centered(g_ren, 640, 575, optbuf, 2, 56, 220, 255);

    draw_text_centered(g_ren, 640, 648, "D-PAD: MODE   CROSS: ENTER   L2: ARENA   R2: CPU AI   SELECT: CONTROLS & REMAP", 2, 180, 195, 215);
}

static void move_roster_cursor(int *idx, int dx, int dy) {
    int col = (*idx) % 9;
    int row = (*idx) / 9;
    col = (col + dx + 9) % 9;
    row = (row + dy + 3) % 3;
    *idx = row * 9 + col;
    if (*idx >= ROSTER_COUNT) *idx = ROSTER_COUNT - 1;
}

static void update_render_select(float dt) {
    g_nav_rep[0] -= dt;
    if (g_cb_splash_t > 0.0f) {
        g_cb_splash_t -= dt;
        if (g_cb_splash_t < 0.0f) g_cb_splash_t = 0.0f;
        if (JUST_PRESSED(0, cross) || JUST_PRESSED(0, start) || JUST_PRESSED(0, circle)) {
            g_cb_splash_t = 0.0f;
        }
    }
    if (JUST_PRESSED(0, select) || JUST_PRESSED(0, square)) {
        g_ctrl_return = SCR_SELECT;
        g_ctrl_cursor = 0;
        g_ctrl_waiting_key = false;
        g_screen = SCR_CONTROLS;
        play_sfx(g_sfx_menu);
        return;
    }
    if (JUST_PRESSED(0, circle)) {
        if (!g_two_player && g_select_side == 1) {
            g_select_side = 0;
            play_sfx(g_sfx_menu);
            return;
        }
        g_screen = SCR_MODE;
        play_sfx(g_sfx_menu);
        return;
    }
    if (!g_two_player && g_mode != MODE_SURVIVAL && g_mode != MODE_CAREER && (JUST_PRESSED(0, l1) || JUST_PRESSED(0, r1))) {
        g_select_side = 1 - g_select_side;
        play_sfx(g_sfx_menu);
    }
    if (JUST_PRESSED(0, triangle)) {
        int *rcur = (g_two_player || g_select_side == 0) ? &g_p1_idx : &g_p2_idx;
        *rcur = rand() % ROSTER_COUNT;
        if (g_p2_idx == g_p1_idx) *rcur = (*rcur + 1) % ROSTER_COUNT;
        play_sfx(g_sfx_catch);
    }

    int *cur = (g_two_player || g_select_side == 0) ? &g_p1_idx : &g_p2_idx;
    if (JUST_PRESSED(0, left))  { move_roster_cursor(cur, -1, 0); play_sfx(g_sfx_menu); }
    if (JUST_PRESSED(0, right)) { move_roster_cursor(cur, +1, 0); play_sfx(g_sfx_menu); }
    if (JUST_PRESSED(0, up))    { move_roster_cursor(cur, 0, -1); play_sfx(g_sfx_menu); }
    if (JUST_PRESSED(0, down))  { move_roster_cursor(cur, 0, +1); play_sfx(g_sfx_menu); }

    if (g_two_player) {
        if (JUST_PRESSED(1, left))  { move_roster_cursor(&g_p2_idx, -1, 0); play_sfx(g_sfx_menu); }
        if (JUST_PRESSED(1, right)) { move_roster_cursor(&g_p2_idx, +1, 0); play_sfx(g_sfx_menu); }
        if (JUST_PRESSED(1, up))    { move_roster_cursor(&g_p2_idx, 0, -1); play_sfx(g_sfx_menu); }
        if (JUST_PRESSED(1, down))  { move_roster_cursor(&g_p2_idx, 0, +1); play_sfx(g_sfx_menu); }
    }

    if (JUST_PRESSED(0, cross)) {
        if (g_mode == MODE_SURVIVAL) {
            start_survival(g_p1_idx);
            return;
        }
        if (g_mode == MODE_CAREER) {
            start_new_career(g_p1_idx, false);
            play_sfx(g_sfx_bell);
            return;
        }
        if (!g_two_player && g_select_side == 0) {
            /* Step 1 -> Step 2: lock P1 and let 1P choose CPU opponent! */
            g_select_side = 1;
            if (g_p2_idx == g_p1_idx) g_p2_idx = (g_p1_idx + 1) % ROSTER_COUNT;
            play_sfx(g_sfx_catch);
            return;
        }
        if (g_p2_idx == g_p1_idx) g_p2_idx = (g_p1_idx + 1) % ROSTER_COUNT;
        if (g_mode == MODE_TOURNEY) {
            start_tournament(g_p1_idx, g_p2_idx);
        } else {
            start_match(g_p1_idx, g_p2_idx);
        }
        return;
    }
    if (JUST_PRESSED(0, start)) {
        if (g_mode == MODE_SURVIVAL) {
            start_survival(g_p1_idx);
            return;
        }
        if (g_mode == MODE_CAREER) {
            start_new_career(g_p1_idx, false);
            play_sfx(g_sfx_bell);
            return;
        }
        if (g_p2_idx == g_p1_idx) g_p2_idx = (g_p1_idx + 1) % ROSTER_COUNT;
        if (g_mode == MODE_TOURNEY) {
            start_tournament(g_p1_idx, g_p2_idx);
        } else {
            start_match(g_p1_idx, g_p2_idx);
        }
        return;
    }

    SDL_SetRenderDrawColor(g_ren, 12, 8, 22, 255);
    SDL_RenderClear(g_ren);

    const char *shdr = (g_mode == MODE_CAREER)
        ? "CHAMPIONSHIP CAREER: PICK YOUR EVOLVING FIGHTER!"
        : ((g_mode == MODE_SURVIVAL)
            ? "SURVIVAL GAUNTLET: CHOOSE YOUR FIGHTER!"
            : (g_two_player
                ? "CHOOSE YOUR FIGHTERS! (2P LOCAL)"
                : (g_select_side == 0
                    ? "STEP 1: CHOOSE YOUR FIGHTER (P1)"
                    : (g_mode == MODE_TOURNEY
                        ? "STEP 2: CHOOSE ROUND 1 CPU OPPONENT"
                        : "STEP 2: CHOOSE CPU OPPONENT!"))));
    draw_text(g_ren, 40, 20, shdr, 3,
              (!g_two_player && g_select_side == 1) ? 56 : 250,
              (!g_two_player && g_select_side == 1) ? 220 : 204,
              (!g_two_player && g_select_side == 1) ? 255 : 21);

    /* Prominent PS3 Controls & Remap button badge on Fighter Select */
    SDL_SetRenderDrawColor(g_ren, 18, 42, 68, 255);
    SDL_Rect cbtn = { 820, 12, 420, 40 };
    SDL_RenderFillRect(g_ren, &cbtn);
    draw_rect_outline(g_ren, 820, 12, 420, 40, 2, 56, 220, 255, 255);
    draw_text_centered(g_ren, 1030, 24, "SELECT / SQ: PS3 CONTROLS & REMAP", 2, 186, 230, 253);

    /* P1 & P2 / CPU Opponent preview cards */
    for (int s = 0; s < 2; s++) {
        int idx = (s == 0) ? g_p1_idx : g_p2_idx;
        int x = (s == 0) ? 40 : 680;
        bool active = (g_two_player || g_select_side == s);
        SDL_SetRenderDrawColor(g_ren, active ? 32 : 18, active ? 22 : 14, active ? 52 : 30, 255);
        SDL_Rect box = { x, 64, 560, 118 };
        SDL_RenderFillRect(g_ren, &box);
        draw_rect_outline(g_ren, x, 64, 560, 118, active ? 4 : 2,
                          s == 0 ? 250 : 56, s == 0 ? 204 : 220, s == 0 ? 21 : 255, active ? 255 : 130);

        SDL_Rect pr = { x + 12, 74, 96, 96 };
        if (g_portraits[idx]) SDL_RenderCopy(g_ren, g_portraits[idx], NULL, &pr);
        draw_rect_outline(g_ren, pr.x, pr.y, pr.w, pr.h, 2, 255, 255, 255, 200);

        const char *role;
        if (s == 0) {
            role = (!g_two_player && g_select_side == 1) ? "PLAYER 1  [LOCKED!]" : "PLAYER 1  [PICKING]";
        } else {
            role = g_two_player ? "PLAYER 2" : (g_select_side == 1 ? "CPU OPPONENT  [PICKING!]" : "CPU OPPONENT  [NEXT]");
        }
        draw_text(g_ren, x + 124, 76, role,
                  2, s == 0 ? 250 : 56, s == 0 ? 204 : 220, s == 0 ? 21 : 255);
        draw_text(g_ren, x + 124, 96, ROSTER[idx].name, 3, 255, 255, 255);
        char st[72];
        snprintf(st, sizeof(st), "%s   HP:%d  PWR:%d  SPD:%d",
                 ROSTER[idx].style, (int)ROSTER[idx].max_hp,
                 (int)(ROSTER[idx].power * 100.0f), (int)(ROSTER[idx].speed * 100.0f));
        draw_text(g_ren, x + 124, 124, st, 2, 200, 212, 230);
        char ftxt[64];
        snprintf(ftxt, sizeof(ftxt), "FIN: %s", ROSTER[idx].finisher);
        draw_text(g_ren, x + 124, 144, ftxt, 1, 254, 240, 138);
        /* Mini HP / PWR / SPD stat bars */
        int bar_x = x + 124;
        int hp_w  = (int)(clampf((ROSTER[idx].max_hp - 85.0f) / 40.0f, 0.15f, 1.0f) * 120.0f);
        int pw_w  = (int)(clampf((ROSTER[idx].power - 0.90f) / 0.30f, 0.15f, 1.0f) * 120.0f);
        int sp_w  = (int)(clampf((ROSTER[idx].speed - 0.88f) / 0.32f, 0.15f, 1.0f) * 120.0f);
        SDL_SetRenderDrawColor(g_ren, 34, 197, 94, 255);
        SDL_Rect b1 = { bar_x, 162, hp_w, 8 }; SDL_RenderFillRect(g_ren, &b1);
        SDL_SetRenderDrawColor(g_ren, 250, 204, 21, 255);
        SDL_Rect b2 = { bar_x + 140, 162, pw_w, 8 }; SDL_RenderFillRect(g_ren, &b2);
        SDL_SetRenderDrawColor(g_ren, 56, 220, 255, 255);
        SDL_Rect b3 = { bar_x + 280, 162, sp_w, 8 }; SDL_RenderFillRect(g_ren, &b3);
    }

    /* 9x3 Roster Portrait Grid */
    int gx0 = 56, gy0 = 200, cw = 130, ch = 152;
    for (int i = 0; i < ROSTER_COUNT; i++) {
        int col = i % 9, row = i / 9;
        int x = gx0 + col * cw;
        int y = gy0 + row * ch;
        bool is_p1 = (i == g_p1_idx);
        bool is_p2 = (i == g_p2_idx);

        SDL_SetRenderDrawColor(g_ren, 24, 18, 40, 255);
        SDL_Rect cell = { x, y, 120, 142 };
        SDL_RenderFillRect(g_ren, &cell);

        if (g_portraits[i]) {
            SDL_Rect pr = { x + 12, y + 8, 96, 96 };
            SDL_RenderCopy(g_ren, g_portraits[i], NULL, &pr);
        }
        char nm[16];
        snprintf(nm, sizeof(nm), "%.14s", ROSTER[i].name);
        draw_text_centered(g_ren, x + 60, y + 114, nm, 1, 240, 244, 248);

        if (is_p1) {
            draw_rect_outline(g_ren, x - 2, y - 2, 124, 146, 4, 250, 204, 21, 255);
            draw_text(g_ren, x + 4, y + 4, "P1", 2, 250, 204, 21);
        }
        if (is_p2) {
            draw_rect_outline(g_ren, x + 2, y + 2, 116, 138, 3, 56, 220, 255, 255);
            draw_text(g_ren, x + 76, y + 4, g_two_player ? "P2" : "CPU", 2, 56, 220, 255);
        }
    }

    draw_text_centered(g_ren, 640, 678,
                       (g_mode == MODE_CAREER)
                           ? "D-PAD: PICK CAREER FIGHTER   TR: RANDOM   X: START SEASON 1 (+2 SP!)   O: BACK"
                           : ((g_mode == MODE_SURVIVAL)
                               ? "D-PAD: PICK FIGHTER   TR: RANDOM   X: START SURVIVAL WAVE 1!   SEL/SQ: CONTROLS   O: BACK"
                               : (g_two_player
                                   ? "D-PAD: PICK   TR: RANDOM   SEL/SQ: CONTROLS   X: FIGHT!   O: BACK"
                                   : (g_select_side == 0
                                       ? "D-PAD: PICK P1   TR: RANDOM   X: LOCK P1 -> PICK CPU   SEL/SQ: CONTROLS   O: BACK"
                                       : "D-PAD: PICK CPU   TR: RANDOM   X: FIGHT!   O: CHANGE P1   SEL/SQ: CONTROLS"))),
                       2, 254, 240, 138);

    /* Broadcast Journalist "CHOOSE YERRRR BITCH!" word-by-word entrance overlay */
    if (g_cb_splash_t > 0.0f) {
        float elapsed = g_cb_splash_dur - g_cb_splash_t;
        float fade = (g_cb_splash_t < 0.55f) ? clampf(g_cb_splash_t / 0.55f, 0.0f, 1.0f) : 1.0f;
        SDL_SetRenderDrawColor(g_ren, 14, 4, 22, (uint8_t)(220.0f * fade));
        SDL_Rect ov = { 0, 0, SCREEN_W, SCREEN_H };
        SDL_RenderFillRect(g_ren, &ov);

        SDL_SetRenderDrawColor(g_ren, 28, 10, 42, (uint8_t)(242.0f * fade));
        SDL_Rect card = { 130, 175, 1020, 350 };
        SDL_RenderFillRect(g_ren, &card);
        draw_rect_outline(g_ren, 130, 175, 1020, 350, 5, 250, 204, 21, (uint8_t)(255.0f * fade));

        /* Live Broadcast Newsroom Pill */
        SDL_SetRenderDrawColor(g_ren, 185, 28, 28, (uint8_t)(240.0f * fade));
        SDL_Rect lpill = { 340, 204, 600, 36 };
        SDL_RenderFillRect(g_ren, &lpill);
        draw_text_centered(g_ren, 640, 214, "LIVE BROADCAST - TWO BROTHERS ENTERTAINMENT", 2, 255, 255, 255);
        draw_text_centered(g_ren, 640, 260, "MUDSLAM 3: THE BOING - LEGO EDITION", 2, 186, 230, 253);

        /* Exact Journalist Word Cues: 0.11s CHOOSE | 0.96s YERRRR | 1.71s BITCH! */
        if (elapsed >= 0.10f) {
            draw_text_centered(g_ren, 310, 342, "CHOOSE", 6, 255, 255, 255);
        }
        if (elapsed >= 0.95f) {
            draw_text_centered(g_ren, 640, 338, "YERRRR", 7, 250, 204, 21);
        }
        if (elapsed >= 1.70f) {
            draw_text_centered(g_ren, 975, 334, "BITCH!", 7, 251, 113, 133);
        }
        draw_text_centered(g_ren, 640, 468, "PRESS X TO SKIP", 2, 200, 210, 225);
    }
}

static void update_render_career(void) {
    /* 0..4 = 5 abilities, 5 = START NEXT MATCH / NEXT SEASON */
    if (JUST_PRESSED(0, circle)) {
        g_screen = SCR_MODE;
        play_sfx(g_sfx_menu);
        return;
    }
    if (JUST_PRESSED(0, select)) {
        g_ctrl_return = SCR_CAREER;
        g_ctrl_cursor = 0;
        g_ctrl_waiting_key = false;
        g_screen = SCR_CONTROLS;
        play_sfx(g_sfx_menu);
        return;
    }
    if (JUST_PRESSED(0, triangle)) {
        /* Start a brand new Career with another fighter */
        g_mode = MODE_CAREER;
        g_select_side = 0;
        g_screen = SCR_SELECT;
        play_sfx(g_sfx_menu);
        return;
    }
    if (JUST_PRESSED(0, up))   { g_career_cursor = (g_career_cursor + 5) % 6; play_sfx(g_sfx_menu); }
    if (JUST_PRESSED(0, down)) { g_career_cursor = (g_career_cursor + 1) % 6; play_sfx(g_sfx_menu); }

    int *stat_ptrs[5] = {
        &g_career.st_pwr, &g_career.st_hp, &g_career.st_spd, &g_career.st_stam, &g_career.st_hype
    };
    if (g_career_cursor < 5 && (JUST_PRESSED(0, cross) || JUST_PRESSED(0, right))) {
        if (g_career.skill_pts > 0 && *stat_ptrs[g_career_cursor] < 10) {
            (*stat_ptrs[g_career_cursor])++;
            g_career.skill_pts--;
            write_save();
            play_sfx(g_sfx_catch);
            trigger_rumble(0, 0.10f, 1, 110);
        } else {
            play_sfx(g_sfx_block);
        }
    }
    if ((g_career_cursor == 5 && JUST_PRESSED(0, cross)) || JUST_PRESSED(0, start)) {
        if (g_career_season_complete) {
            start_new_career(g_career.fighter_idx, true);
            play_sfx(g_sfx_bell);
            return;
        }
        g_mode = MODE_CAREER;
        g_two_player = false;
        g_p1_idx = g_career.fighter_idx;
        g_p2_idx = g_career.schedule[g_career.week];
        start_match(g_p1_idx, g_p2_idx);
        return;
    }

    SDL_SetRenderDrawColor(g_ren, 10, 8, 24, 255);
    SDL_RenderClear(g_ren);
    draw_filled_ellipse(g_ren, 320, 120, 380, 160, 110, 28, 160, 55);
    draw_filled_ellipse(g_ren, 960, 120, 380, 160, 180, 120, 20, 45);

    /* Top Header */
    char hdr[112];
    snprintf(hdr, sizeof(hdr), "CHAMPIONSHIP CAREER HUB  -  SEASON %d   |   WEEK %d / %d   (%s)",
             g_career.season_num, g_career.week + 1, CAREER_WEEKS, career_week_tier(g_career.week));
    draw_text_centered(g_ren, 640, 22, hdr, 2, 250, 204, 21);

    /* LEFT PANEL: Evolving Fighter Card + Level/XP + 5 Upgradeable Abilities */
    SDL_SetRenderDrawColor(g_ren, 18, 14, 36, 245);
    SDL_Rect lpanel = { 32, 58, 636, 580 };
    SDL_RenderFillRect(g_ren, &lpanel);
    draw_rect_outline(g_ren, 32, 58, 636, 580, 3, 192, 132, 252, 255);

    int fidx = g_career.fighter_idx;
    if (g_portraits[fidx]) {
        SDL_Rect pr = { 50, 74, 112, 112 };
        SDL_RenderCopy(g_ren, g_portraits[fidx], NULL, &pr);
        draw_rect_outline(g_ren, 48, 72, 116, 116, 3, 250, 204, 21, 255);
    }
    draw_text(g_ren, 180, 76, ROSTER[fidx].name, 3, 255, 255, 255);
    char rline[72];
    snprintf(rline, sizeof(rline), "LV.%d  %s", g_career.level, career_rank_title(g_career.level));
    draw_text(g_ren, 180, 108, rline, 2, 56, 220, 255);

    /* XP Progress Bar */
    int xp_need = career_xp_for_next(g_career.level);
    SDL_SetRenderDrawColor(g_ren, 30, 22, 52, 255);
    SDL_Rect xbg = { 180, 134, 466, 18 };
    SDL_RenderFillRect(g_ren, &xbg);
    int xw = (int)(466.0f * clampf((float)g_career.xp / (float)xp_need, 0.0f, 1.0f));
    SDL_SetRenderDrawColor(g_ren, 192, 132, 252, 255);
    SDL_Rect xfg = { 180, 134, xw, 18 };
    SDL_RenderFillRect(g_ren, &xfg);
    char xtxt[64];
    snprintf(xtxt, sizeof(xtxt), "XP: %d / %d   |   RECORD: %dW - %dL   |   TITLES: %d",
             g_career.xp, xp_need, g_career.season_wins, g_career.season_losses, g_career.titles_won);
    draw_text(g_ren, 180, 158, xtxt, 1, 220, 230, 245);

    /* Upgrade Points Banner */
    bool has_sp = (g_career.skill_pts > 0);
    SDL_SetRenderDrawColor(g_ren, has_sp ? 62 : 24, has_sp ? 46 : 20, has_sp ? 14 : 44, 255);
    SDL_Rect spbox = { 50, 198, 600, 38 };
    SDL_RenderFillRect(g_ren, &spbox);
    draw_rect_outline(g_ren, 50, 198, 600, 38, 2, has_sp ? 250 : 90, has_sp ? 204 : 95, has_sp ? 21 : 120, 255);
    char sptxt[80];
    snprintf(sptxt, sizeof(sptxt),
             has_sp ? "UPGRADE POINTS AVAILABLE: %d  (PRESS CROSS TO UPGRADE!)"
                    : "UPGRADE POINTS: 0  (FIGHT MATCHES TO LEVEL UP!)",
             g_career.skill_pts);
    draw_text_centered(g_ren, 350, 210, sptxt, 2, has_sp ? 254 : 160, has_sp ? 240 : 170, has_sp ? 138 : 190);

    /* 5 Upgradeable Core Abilities */
    const char *slabels[5] = { "POWER", "VITALITY", "SPEED", "STAMINA", "HYPE & MUD" };
    const char *sdesc[5]   = { "+4.5% DMG / PT", "+10 MAX HP / PT", "+3.5% SPD / PT", "+10% REGEN / PT", "+10% HYPE / PT" };
    uint32_t scols[5]      = { 0xef4444, 0x22c55e, 0x38bdf8, 0xfacc15, 0xc084fc };

    for (int i = 0; i < 5; i++) {
        int y = 250 + i * 62;
        bool sel = (g_career_cursor == i);
        int val = *stat_ptrs[i];
        SDL_SetRenderDrawColor(g_ren, sel ? 42 : 24, sel ? 28 : 18, sel ? 72 : 46, 255);
        SDL_Rect row = { 50, y, 600, 52 };
        SDL_RenderFillRect(g_ren, &row);
        draw_rect_outline(g_ren, 50, y, 600, 52, sel ? 3 : 1,
                          sel ? 250 : 80, sel ? 204 : 85, sel ? 21 : 120, 255);

        draw_text(g_ren, 64, y + 10, slabels[i], 2, hex_r(scols[i]), hex_g(scols[i]), hex_b(scols[i]));
        draw_text(g_ren, 64, y + 32, sdesc[i], 1, 180, 195, 215);

        /* 10-segment neon upgrade bar */
        for (int seg = 0; seg < 10; seg++) {
            SDL_SetRenderDrawColor(g_ren,
                                   seg < val ? hex_r(scols[i]) : 36,
                                   seg < val ? hex_g(scols[i]) : 30,
                                   seg < val ? hex_b(scols[i]) : 58, 255);
            SDL_Rect sr = { 248 + seg * 26, y + 14, 21, 24 };
            SDL_RenderFillRect(g_ren, &sr);
        }
        char vtxt[24];
        snprintf(vtxt, sizeof(vtxt), "%d/10%s", val, (sel && has_sp && val < 10) ? " [+]" : "");
        draw_text(g_ren, 518, y + 18, vtxt, 2, sel ? 254 : 230, sel ? 240 : 235, sel ? 138 : 245);
    }

    /* Row 5: Big FIGHT NEXT WEEK / START SEASON N+1 Button */
    {
        bool sel = (g_career_cursor == 5);
        SDL_SetRenderDrawColor(g_ren, sel ? 22 : 16, sel ? 163 : 78, sel ? 74 : 44, 255);
        SDL_Rect fbtn = { 50, 568, 600, 54 };
        SDL_RenderFillRect(g_ren, &fbtn);
        draw_rect_outline(g_ren, 50, 568, 600, 54, sel ? 4 : 2, 250, 204, 21, 255);
        char btxt[64];
        if (g_career_season_complete) {
            snprintf(btxt, sizeof(btxt), "START SEASON %d (KEEP EVOLUTION!)", g_career.season_num + 1);
        } else {
            snprintf(btxt, sizeof(btxt), "ENTER WEEK %d BOUT! (OR PRESS START)", g_career.week + 1);
        }
        draw_text_centered(g_ren, 350, 587, btxt, 2, 255, 255, 255);
    }

    /* RIGHT TOP PANEL: Next Opponent Card */
    SDL_SetRenderDrawColor(g_ren, 20, 14, 38, 245);
    SDL_Rect rtpanel = { 686, 58, 562, 214 };
    SDL_RenderFillRect(g_ren, &rtpanel);
    draw_rect_outline(g_ren, 686, 58, 562, 214, 3,
                      g_career.week == CAREER_WEEKS - 1 ? 250 : 239,
                      g_career.week == CAREER_WEEKS - 1 ? 204 : 68,
                      g_career.week == CAREER_WEEKS - 1 ? 21 : 68, 255);

    int oidx = g_career.schedule[g_career.week];
    int olv = 1 + g_career.week + (g_career.season_num - 1) * 3;
    draw_text_centered(g_ren, 967, 72,
                       g_career_season_complete ? "SEASON CHAMPIONSHIP COMPLETE!!" : career_week_tier(g_career.week),
                       2, 250, 204, 21);
    if (g_portraits[oidx]) {
        SDL_Rect opr = { 706, 108, 124, 124 };
        SDL_RenderCopy(g_ren, g_portraits[oidx], NULL, &opr);
        draw_rect_outline(g_ren, 704, 106, 128, 128, 2, 248, 113, 113, 255);
    }
    char olbl[48];
    snprintf(olbl, sizeof(olbl), "WEEK %d RIVAL  [LV.%d]", g_career.week + 1, olv);
    draw_text(g_ren, 848, 114, olbl, 2, 248, 113, 113);
    draw_text(g_ren, 848, 144, ROSTER[oidx].name, 3, 255, 255, 255);
    char oinfo[64];
    snprintf(oinfo, sizeof(oinfo), "STYLE: %s", ROSTER[oidx].style);
    draw_text(g_ren, 848, 178, oinfo, 2, 200, 212, 230);
    char ofin[64];
    snprintf(ofin, sizeof(ofin), "FIN: %s", ROSTER[oidx].finisher);
    draw_text(g_ren, 848, 206, ofin, 1, 254, 240, 138);
    draw_text(g_ren, 848, 228,
              g_career.week >= 6 ? "PPV BONUS: +1 EXTRA UPGRADE POINT ON WIN!" : "WIN FOR BIG XP & SEASON ADVANCEMENT!",
              1, 52, 211, 153);

    /* RIGHT BOTTOM PANEL: Unlockable Special Moves Track */
    SDL_SetRenderDrawColor(g_ren, 18, 14, 36, 245);
    SDL_Rect rbpanel = { 686, 288, 562, 350 };
    SDL_RenderFillRect(g_ren, &rbpanel);
    draw_rect_outline(g_ren, 686, 288, 562, 350, 3, 56, 220, 255, 255);
    draw_text_centered(g_ren, 967, 304, "UNLOCKABLE SPECIAL MOVES TRACK", 2, 56, 220, 255);

    const char *mnames[4] = {
        "1. METEOR MUD DIVE",
        "2. COUNTER MUD SHIELD",
        "3. LIGHTNING CYCLONE",
        "4. CHAMPION OVERDRIVE"
    };
    const char *mkeys[4] = {
        "DASH + MUD  (HIGH-FLYING 190PX SHOCKWAVE!)",
        "BLOCK + MUD (REFLECTS MUD & BLASTS FOES!)",
        "L1 + R1     (MASSIVE SPINNING MUD TORNADO!)",
        "TAUNT @60%+ (8s GOLDEN AURA: +35% DMG/SPD!)"
    };
    const char *mreqs[4] = {
        "UNLOCKS AT LV.2 OR WEEK 2",
        "UNLOCKS AT LV.4 OR WEEK 4",
        "UNLOCKS AT LV.6 OR WEEK 6",
        "UNLOCKS AT LV.8 OR WEEK 8"
    };
    uint32_t mflags[4] = { MOVE_METEOR_DIVE, MOVE_MUD_SHIELD, MOVE_CYCLONE, MOVE_OVERDRIVE };

    for (int i = 0; i < 4; i++) {
        int my = 340 + i * 72;
        bool unl = (g_career.unlocked_moves & mflags[i]) != 0;
        SDL_SetRenderDrawColor(g_ren, unl ? 20 : 24, unl ? 42 : 18, unl ? 54 : 38, 255);
        SDL_Rect mr = { 704, my, 526, 62 };
        SDL_RenderFillRect(g_ren, &mr);
        draw_rect_outline(g_ren, 704, my, 526, 62, 2, unl ? 52 : 70, unl ? 211 : 70, unl ? 153 : 95, 255);

        draw_text(g_ren, 718, my + 10, mnames[i], 2, unl ? 250 : 140, unl ? 204 : 145, unl ? 21 : 165);
        draw_text(g_ren, 1086, my + 12, unl ? "[UNLOCKED]" : "[LOCKED]", 2,
                  unl ? 52 : 248, unl ? 211 : 113, unl ? 153 : 113);
        draw_text(g_ren, 718, my + 38, unl ? mkeys[i] : mreqs[i], 1,
                  unl ? 226 : 150, unl ? 240 : 155, unl ? 255 : 175);
    }

    draw_text_centered(g_ren, 640, 668,
                       "UP/DOWN: PICK   CROSS: SPEND SP / FIGHT   START: QUICK FIGHT   TR: NEW CAREER   O: BACK",
                       2, 254, 240, 138);
}

static void update_render_bracket(void) {
    if (JUST_PRESSED(0, circle)) {
        g_screen = SCR_MODE;
        play_sfx(g_sfx_menu);
        return;
    }
    if (JUST_PRESSED(0, select)) {
        g_ctrl_return = SCR_BRACKET;
        g_ctrl_cursor = 0;
        g_ctrl_waiting_key = false;
        g_screen = SCR_CONTROLS;
        play_sfx(g_sfx_menu);
        return;
    }
    if (JUST_PRESSED(0, cross) || JUST_PRESSED(0, start)) {
        start_match(g_tourney.slots[0], get_tourney_opponent());
        return;
    }

    SDL_SetRenderDrawColor(g_ren, 12, 8, 22, 255);
    SDL_RenderClear(g_ren);

    const char *rname = g_tourney.round == 0 ? "QUARTERFINALS" : (g_tourney.round == 1 ? "SEMIFINALS" : "GRAND FINAL!!");
    draw_text_centered(g_ren, 640, 32, "8-FIGHTER MUD-CATCHING GRAND TOURNAMENT", 3, 250, 204, 21);
    draw_text_centered(g_ren, 640, 74, rname, 4, 56, 220, 255);

    /* Quarterfinals column */
    for (int i = 0; i < 8; i++) {
        int y = 140 + i * 64;
        int idx = g_tourney.slots[i];
        SDL_SetRenderDrawColor(g_ren, i == 0 ? 48 : 24, i == 0 ? 34 : 18, 44, 255);
        SDL_Rect r = { 60, y, 280, 52 };
        SDL_RenderFillRect(g_ren, &r);
        draw_rect_outline(g_ren, 60, y, 280, 52, 2, i == 0 ? 250 : 100, i == 0 ? 204 : 110, i == 0 ? 21 : 140, 255);
        if (g_portraits[idx]) {
            SDL_Rect pr = { 66, y + 4, 44, 44 };
            SDL_RenderCopy(g_ren, g_portraits[idx], NULL, &pr);
        }
        draw_text(g_ren, 118, y + 19, ROSTER[idx].name, 2, 255, 255, 255);
    }

    /* Semifinals column */
    for (int i = 0; i < 4; i++) {
        int y = 172 + i * 128;
        int idx = g_tourney.qf_winners[i];
        SDL_SetRenderDrawColor(g_ren, 22, 18, 40, 255);
        SDL_Rect r = { 410, y, 280, 52 };
        SDL_RenderFillRect(g_ren, &r);
        draw_rect_outline(g_ren, 410, y, 280, 52, 2, 56, 220, 255, 220);
        if (idx >= 0) {
            if (g_portraits[idx]) {
                SDL_Rect pr = { 416, y + 4, 44, 44 };
                SDL_RenderCopy(g_ren, g_portraits[idx], NULL, &pr);
            }
            draw_text(g_ren, 468, y + 19, ROSTER[idx].name, 2, 255, 255, 255);
        } else {
            draw_text(g_ren, 468, y + 19, "TBD", 2, 140, 150, 170);
        }
    }

    /* Finals column */
    for (int i = 0; i < 2; i++) {
        int y = 236 + i * 256;
        int idx = g_tourney.sf_winners[i];
        SDL_SetRenderDrawColor(g_ren, 34, 24, 48, 255);
        SDL_Rect r = { 760, y, 280, 52 };
        SDL_RenderFillRect(g_ren, &r);
        draw_rect_outline(g_ren, 760, y, 280, 52, 3, 250, 204, 21, 255);
        if (idx >= 0) {
            if (g_portraits[idx]) {
                SDL_Rect pr = { 766, y + 4, 44, 44 };
                SDL_RenderCopy(g_ren, g_portraits[idx], NULL, &pr);
            }
            draw_text(g_ren, 818, y + 19, ROSTER[idx].name, 2, 254, 240, 138);
        } else {
            draw_text(g_ren, 818, y + 19, "FINALIST", 2, 160, 160, 180);
        }
    }

    /* VIP Cup box */
    SDL_SetRenderDrawColor(g_ren, 46, 26, 12, 255);
    SDL_Rect cup = { 1075, 315, 165, 165 };
    SDL_RenderFillRect(g_ren, &cup);
    draw_rect_outline(g_ren, 1075, 315, 165, 165, 3, 250, 204, 21, 255);
    if (g_vip_tex) {
        SDL_Rect vr = { 1095, 330, 124, 110 };
        SDL_RenderCopy(g_ren, g_vip_tex, NULL, &vr);
    }
    draw_text_centered(g_ren, 1157, 452, "VIP AWARD", 2, 250, 204, 21);

    draw_text_centered(g_ren, 640, 668, "PRESS CROSS TO RING THE BELL FOR YOUR NEXT BOUT!   CIRCLE: BACK", 2, 254, 240, 138);
}

static void update_render_pause(void) {
    render_combat();
    SDL_SetRenderDrawColor(g_ren, 6, 4, 14, 195);
    SDL_Rect dim = { 0, 0, SCREEN_W, SCREEN_H };
    SDL_RenderFillRect(g_ren, &dim);

    SDL_SetRenderDrawColor(g_ren, 20, 14, 34, 250);
    SDL_Rect card = { 350, 74, 580, 574 };
    SDL_RenderFillRect(g_ren, &card);
    draw_rect_outline(g_ren, 350, 74, 580, 574, 4, 250, 204, 21, 255);
    draw_text_centered(g_ren, 640, 96, "PAUSED - MUDSLAM 2 PS3 v2.7", 3, 250, 204, 21);

    char arena_opt[64], diff_opt[64], audio_opt[64], ctrl_opt[64];
    snprintf(arena_opt, sizeof(arena_opt), "ARENA: %s", ARENA_NAMES[g_arena_theme % 4]);
    snprintf(diff_opt, sizeof(diff_opt), "CPU AI: %s", DIFF_NAMES[g_cpu_diff % 3]);
    snprintf(audio_opt, sizeof(audio_opt), "VOICE: %s   |   SFX: %s", g_voice_on ? "ON" : "OFF", g_sfx_on ? "ON" : "OFF");
    snprintf(ctrl_opt, sizeof(ctrl_opt), "PS3 CONTROLS & REMAP (EASY: %s)", g_easy_assist ? "ON" : "OFF");
    const char *opts[8] = {
        "RESUME MATCH",
        "MOVE LIST & COMBOS",
        arena_opt,
        diff_opt,
        audio_opt,
        ctrl_opt,
        "REMATCH",
        "EXIT TO MODE SELECT"
    };
    if (JUST_PRESSED(0, up))   { g_pause_cursor = (g_pause_cursor + 7) % 8; play_sfx(g_sfx_menu); }
    if (JUST_PRESSED(0, down)) { g_pause_cursor = (g_pause_cursor + 1) % 8; play_sfx(g_sfx_menu); }
    if (JUST_PRESSED(0, start) || JUST_PRESSED(0, circle)) { g_screen = SCR_COMBAT; return; }
    if (JUST_PRESSED(0, cross)) {
        if (g_pause_cursor == 0) g_screen = SCR_COMBAT;
        else if (g_pause_cursor == 1) { g_screen = SCR_MOVES; play_sfx(g_sfx_menu); }
        else if (g_pause_cursor == 2) { g_arena_theme = (g_arena_theme + 1) % 4; write_save(); play_sfx(g_sfx_menu); }
        else if (g_pause_cursor == 3) { g_cpu_diff = (g_cpu_diff + 1) % 3; write_save(); play_sfx(g_sfx_menu); }
        else if (g_pause_cursor == 4) {
            /* Cycle Voice+SFX: Both ON -> Voice OFF -> All OFF -> Both ON */
            if (g_voice_on && g_sfx_on) { g_voice_on = 0; Mix_HaltChannel(0); }
            else if (!g_voice_on && g_sfx_on) { g_sfx_on = 0; }
            else { g_voice_on = 1; g_sfx_on = 1; }
            write_save();
            play_sfx(g_sfx_menu);
        }
        else if (g_pause_cursor == 5) {
            g_ctrl_return = SCR_PAUSE;
            g_ctrl_cursor = 0;
            g_ctrl_waiting_key = false;
            g_screen = SCR_CONTROLS;
        }
        else if (g_pause_cursor == 6) start_match(g_f[0].roster_idx, g_f[1].roster_idx);
        else g_screen = SCR_MODE;
        return;
    }

    for (int i = 0; i < 8; i++) {
        bool sel = (i == g_pause_cursor);
        SDL_SetRenderDrawColor(g_ren, sel ? 185 : 32, sel ? 28 : 24, sel ? 28 : 52, 255);
        SDL_Rect b = { 400, 146 + i * 58, 480, 46 };
        SDL_RenderFillRect(g_ren, &b);
        draw_rect_outline(g_ren, 400, 146 + i * 58, 480, 46, sel ? 3 : 1, 250, 204, 21, 255);
        draw_text_centered(g_ren, 640, 161 + i * 58, opts[i], 2, 255, 255, 255);
    }
}

static void update_render_moves(void) {
    render_combat();
    SDL_SetRenderDrawColor(g_ren, 6, 4, 14, 225);
    SDL_Rect dim = { 0, 0, SCREEN_W, SCREEN_H };
    SDL_RenderFillRect(g_ren, &dim);

    if (JUST_PRESSED(0, circle) || JUST_PRESSED(0, cross) || JUST_PRESSED(0, start)) {
        g_screen = SCR_PAUSE;
        play_sfx(g_sfx_menu);
        return;
    }

    SDL_SetRenderDrawColor(g_ren, 18, 12, 34, 250);
    SDL_Rect card = { 100, 48, 1080, 624 };
    SDL_RenderFillRect(g_ren, &card);
    draw_rect_outline(g_ren, 100, 48, 1080, 624, 4, 250, 204, 21, 255);

    draw_text_centered(g_ren, 640, 72, "MUDSLAM 2 PS3 - MOVE LIST & COMBOS", 3, 250, 204, 21);
    draw_text_centered(g_ren, 640, 108, "SHOWN WITH YOUR CURRENT DUALSHOCK 3 BUTTON MAPPING", 2, 56, 220, 255);

    char lines[14][118];
    snprintf(lines[0],  sizeof(lines[0]),  "%s -> %s -> %s     : 3-HIT CLOTHESLINE COMBO (OR STEEL CHAIR SHOT!)", bind_short(BIND_STRIKE), bind_short(BIND_STRIKE), bind_short(BIND_STRIKE));
    snprintf(lines[1],  sizeof(lines[1]),  "%s -> %s           : TRIPLE MUD VOLLEY (3-WAY SPREAD!)", bind_short(BIND_STRIKE), bind_short(BIND_MUD));
    snprintf(lines[2],  sizeof(lines[2]),  "%s (INCOMING MUD)  : MID-AIR MUD-CATCH COUNTER! (SLOW-MO +28 HYPE)", bind_short(BIND_MUD));
    snprintf(lines[3],  sizeof(lines[3]),  "%s + %s / %s       : FLYING DROPKICK / SLIDING MUD SWEEP!", bind_short(BIND_DASH), bind_short(BIND_STRIKE), bind_short(BIND_GRAPPLE));
    snprintf(lines[4],  sizeof(lines[4]),  "%s INTO LEFT/RIGHT : ROPE BOUNCE BOOST (+35%% DMG & SPEED!)", bind_short(BIND_DASH));
    snprintf(lines[5],  sizeof(lines[5]),  "%s (CLOSE)         : GRAPPLE LOCKUP (%s:SLAM  %s:SUPLEX  %s:DUNK)", bind_short(BIND_GRAPPLE), bind_short(BIND_GRAPPLE), bind_short(BIND_STRIKE), bind_short(BIND_MUD));
    snprintf(lines[6],  sizeof(lines[6]),  "%s / %s / %s       : SPIN KICK / HURRICANRANA / BUNGHOLE SPECIAL", bind_short(BIND_SPINKICK), bind_short(BIND_RANA), bind_short(BIND_BUNGHOLE));
    snprintf(lines[7],  sizeof(lines[7]),  "HOLD / TAP %s      : GUARD BLOCK / PERFECT PARRY REVERSAL!", bind_short(BIND_BLOCK));
    snprintf(lines[8],  sizeof(lines[8]),  "%s (100%% HYPE/DOWN): UNIQUE SIGNATURE FINISHER / 1-2-3 PIN / FATALITY!", bind_short(BIND_PINFIN));
    snprintf(lines[9],  sizeof(lines[9]),  "PROPS & HAZARDS   : STEEL CHAIR / MUD BUCKET / VIP BOOST & MUD GEYSERS!");
    snprintf(lines[10], sizeof(lines[10]), "[CAREER LV2] %s+%s : METEOR MUD DIVE! %s", bind_short(BIND_DASH), bind_short(BIND_MUD), (g_career.unlocked_moves & MOVE_METEOR_DIVE) ? "[UNLOCKED]" : "[LOCKED]");
    snprintf(lines[11], sizeof(lines[11]), "[CAREER LV4] %s+%s : COUNTER MUD SHIELD! %s", bind_short(BIND_BLOCK), bind_short(BIND_MUD), (g_career.unlocked_moves & MOVE_MUD_SHIELD) ? "[UNLOCKED]" : "[LOCKED]");
    snprintf(lines[12], sizeof(lines[12]), "[CAREER LV6] L1+R1 : LIGHTNING MUD CYCLONE! %s", (g_career.unlocked_moves & MOVE_CYCLONE) ? "[UNLOCKED]" : "[LOCKED]");
    snprintf(lines[13], sizeof(lines[13]), "[CAREER LV8] %s@60%%: CHAMPION OVERDRIVE AURA! %s", bind_short(BIND_TAUNT), (g_career.unlocked_moves & MOVE_OVERDRIVE) ? "[UNLOCKED]" : "[LOCKED]");

    for (int i = 0; i < 14; i++) {
        int y = 136 + i * 34;
        SDL_SetRenderDrawColor(g_ren, (i & 1) ? 28 : 22, (i & 1) ? 20 : 16, (i & 1) ? 50 : 40, 255);
        SDL_Rect r = { 126, y - 4, 1028, 29 };
        SDL_RenderFillRect(g_ren, &r);
        draw_text(g_ren, 142, y + 3, lines[i], 2,
                  (i >= 10) ? 56 : ((i == 8 || i == 9) ? 254 : 240),
                  (i >= 10) ? 220 : ((i == 8 || i == 9) ? 240 : 244),
                  (i >= 10) ? 255 : ((i == 8 || i == 9) ? 138 : 252));
    }

    draw_text_centered(g_ren, 640, 628, "PRESS CIRCLE OR CROSS TO RETURN TO PAUSE MENU", 2, 250, 204, 21);
}

static void update_render_controls(void) {
    if (g_ctrl_waiting_key) {
        /* Wait for any DualShock 3 button press to assign to g_ctrl_cursor */
        if (JUST_PRESSED(0, start)) {
            g_ctrl_waiting_key = false;
            play_sfx(g_sfx_menu);
        } else {
            for (int b = 0; b < BTN_ID_COUNT; b++) {
                if (pad_btn_down(&g_pad[0], b) && !pad_btn_down(&g_prev_pad[0], b)) {
                    int old_btn = g_bind[g_ctrl_cursor];
                    /* Swap if another action already uses this button */
                    for (int a = 0; a < BIND_COUNT; a++) {
                        if (a != g_ctrl_cursor && g_bind[a] == b) {
                            g_bind[a] = old_btn;
                            break;
                        }
                    }
                    g_bind[g_ctrl_cursor] = b;
                    g_ctrl_waiting_key = false;
                    write_save();
                    play_sfx(g_sfx_catch);
                    break;
                }
            }
        }
    } else {
        if (JUST_PRESSED(0, up))    { g_ctrl_cursor = (g_ctrl_cursor + BIND_COUNT - 1) % BIND_COUNT; play_sfx(g_sfx_menu); }
        if (JUST_PRESSED(0, down))  { g_ctrl_cursor = (g_ctrl_cursor + 1) % BIND_COUNT; play_sfx(g_sfx_menu); }
        if (JUST_PRESSED(0, left) || JUST_PRESSED(0, right)) {
            g_ctrl_cursor = (g_ctrl_cursor + 5) % BIND_COUNT;
            play_sfx(g_sfx_menu);
        }
        if (JUST_PRESSED(0, cross)) {
            g_ctrl_waiting_key = true;
            play_sfx(g_sfx_menu);
        }
        if (JUST_PRESSED(0, triangle)) {
            apply_ctrl_preset((g_ctrl_preset + 1) % 3);
            write_save();
            play_sfx(g_sfx_bell);
        }
        if (JUST_PRESSED(0, square)) {
            g_easy_assist = 1 - g_easy_assist;
            write_save();
            play_sfx(g_sfx_catch);
        }
        if (JUST_PRESSED(0, circle) || JUST_PRESSED(0, select) || JUST_PRESSED(0, start)) {
            write_save();
            g_screen = g_ctrl_return;
            play_sfx(g_sfx_menu);
            return;
        }
    }

    SDL_SetRenderDrawColor(g_ren, 10, 8, 22, 255);
    SDL_RenderClear(g_ren);
    draw_filled_ellipse(g_ren, 640, 120, 480, 140, 24, 68, 120, 55);

    draw_text_centered(g_ren, 640, 22, "PS3 DUALSHOCK 3 CONTROLS & BUTTON REMAP", 4, 250, 204, 21);

    char psub[128];
    const char *pname = (g_ctrl_preset == 0) ? "EASY ARCADE (1-BTN)" : (g_ctrl_preset == 1 ? "PS3 WRESTLING PRO" : "PS3 CLASSIC ARCADE");
    snprintf(psub, sizeof(psub), "PRESET: %s   |   EASY 1-BTN ASSIST & BUFFER: %s (PRESS SQ)",
             pname, g_easy_assist ? "ON!" : "OFF");
    draw_text_centered(g_ren, 640, 68, psub, 2, g_easy_assist ? 52 : 56, g_easy_assist ? 211 : 220, g_easy_assist ? 153 : 255);

    /* 2 columns x 5 rows of remappable DualShock 3 actions */
    for (int i = 0; i < BIND_COUNT; i++) {
        int col = i / 5;
        int row = i % 5;
        int x = (col == 0) ? 48 : 652;
        int y = 112 + row * 92;
        bool sel = (i == g_ctrl_cursor);

        SDL_SetRenderDrawColor(g_ren, sel ? 38 : 20, sel ? 28 : 16, sel ? 68 : 36, 255);
        SDL_Rect box = { x, y, 580, 78 };
        SDL_RenderFillRect(g_ren, &box);
        draw_rect_outline(g_ren, x, y, 580, 78, sel ? 4 : 2,
                          sel ? 250 : 75, sel ? 204 : 85, sel ? 21 : 120, 255);

        draw_text(g_ren, x + 18, y + 29, BIND_LABELS[i], 2, 245, 248, 255);

        /* Button badge on the right side of the row */
        int bid = g_bind[i];
        uint32_t bc = (bid >= 0 && bid < BTN_ID_COUNT) ? BTN_COLORS[bid] : 0xfacc15;
        SDL_SetRenderDrawColor(g_ren, (sel && g_ctrl_waiting_key) ? 185 : 14,
                                      (sel && g_ctrl_waiting_key) ? 28  : 18,
                                      (sel && g_ctrl_waiting_key) ? 28  : 36, 255);
        SDL_Rect chip = { x + 420, y + 16, 144, 46 };
        SDL_RenderFillRect(g_ren, &chip);
        draw_rect_outline(g_ren, x + 420, y + 16, 144, 46, 3,
                          hex_r(bc), hex_g(bc), hex_b(bc), 255);

        const char *btxt = (sel && g_ctrl_waiting_key) ? "PRESS..." : BTN_NAMES[bid];
        draw_text_centered(g_ren, x + 492, y + 31, btxt, 2,
                           (sel && g_ctrl_waiting_key) ? 254 : hex_r(bc),
                           (sel && g_ctrl_waiting_key) ? 240 : hex_g(bc),
                           (sel && g_ctrl_waiting_key) ? 138 : hex_b(bc));
    }

    /* Bottom status & instructions */
    SDL_SetRenderDrawColor(g_ren, 18, 14, 34, 245);
    SDL_Rect bar = { 48, 594, 1184, 54 };
    SDL_RenderFillRect(g_ren, &bar);
    draw_rect_outline(g_ren, 48, 594, 1184, 54, 2, 250, 204, 21, 180);
    if (g_ctrl_waiting_key) {
        draw_text_centered(g_ren, 640, 612,
            "PRESS ANY DUALSHOCK 3 BUTTON TO BIND (START TO CANCEL)", 2, 254, 240, 138);
    } else {
        draw_text_centered(g_ren, 640, 612,
            "X: REMAP   SQ: EASY ASSIST ON/OFF   TR: PRESET (EASY/PRO/CLASSIC)   O: SAVE & BACK",
            2, 240, 244, 255);
    }
    draw_text_centered(g_ren, 640, 672, "CUSTOM PS3 CONTROLS AUTO-SAVE TO /DEV_HDD0!", 2, 56, 220, 255);
}

static void update_render_result(void) {
    render_combat();
    SDL_SetRenderDrawColor(g_ren, 8, 4, 16, 205);
    SDL_Rect dim = { 0, 0, SCREEN_W, SCREEN_H };
    SDL_RenderFillRect(g_ren, &dim);

    SDL_SetRenderDrawColor(g_ren, 22, 14, 34, 250);
    SDL_Rect card = { 320, 120, 640, 470 };
    SDL_RenderFillRect(g_ren, &card);
    draw_rect_outline(g_ren, 320, 120, 640, 470, 4, 250, 204, 21, 255);

    int widx = g_f[g_winner].roster_idx;
    draw_text_centered(g_ren, 640, 146, g_win_method, 4, 250, 204, 21);
    char wline[64];
    snprintf(wline, sizeof(wline), "%s WINS!!", ROSTER[widx].name);
    draw_text_centered(g_ren, 640, 198, wline, 3, 255, 255, 255);

    if (g_portraits[widx]) {
        SDL_Rect pr = { 576, 240, 128, 128 };
        SDL_RenderCopy(g_ren, g_portraits[widx], NULL, &pr);
        draw_rect_outline(g_ren, pr.x - 2, pr.y - 2, pr.w + 4, pr.h + 4, 3, 250, 204, 21, 255);
    }

    char mstats[112];
    if (g_mode == MODE_SURVIVAL) {
        snprintf(mstats, sizeof(mstats), "SURVIVAL WAVE: %d   STREAK: %d   BEST: W%d   SAVED!",
                 g_survival_wave, g_survival_kills, g_save.best_survival);
    } else if (g_mode == MODE_CAREER) {
        snprintf(mstats, sizeof(mstats), "+%d XP GAINED!   LV.%d   UPGRADE PTS: %d   SAVED!",
                 g_last_xp_gain, g_career.level, g_career.skill_pts);
    } else {
        snprintf(mstats, sizeof(mstats), "ROUNDS %d-%d  |  TOTAL SCORE %d - %d  |  CATCHES: %d  SLAMS: %d",
                 g_round_wins[0], g_round_wins[1], g_total_score[0], g_total_score[1],
                 g_match_catches, g_match_slams);
    }
    draw_text_centered(g_ren, 640, 382, mstats, 2, 56, 220, 255);

    if (g_mode == MODE_CAREER) {
        if (g_career_season_complete) {
            draw_text_centered(g_ren, 640, 408, "WORLD CHAMPIONSHIP BELT WON!! +3 BONUS SP!", 2, 250, 204, 21);
        } else if (g_last_unlock_msg[0]) {
            draw_text_centered(g_ren, 640, 408, g_last_unlock_msg, 2, 52, 211, 153);
        } else if (g_last_levels_gained > 0) {
            char lvmsg[64];
            snprintf(lvmsg, sizeof(lvmsg), "LEVEL UP!! +%d UPGRADE POINTS EARNED!", g_last_levels_gained * 2);
            draw_text_centered(g_ren, 640, 408, lvmsg, 2, 250, 204, 21);
        }
    }

    const char *opt0 = (g_mode == MODE_TOURNEY && g_winner == 0)
        ? "NEXT TOURNAMENT ROUND"
        : (g_mode == MODE_SURVIVAL
            ? (g_winner == 0 ? "NEXT SURVIVAL WAVE (+35% HP)" : "RETRY SURVIVAL GAUNTLET")
            : (g_mode == MODE_CAREER
                ? "CAREER HUB (UPGRADE & NEXT WEEK)"
                : "REMATCH"));
    const char *opts[2] = { opt0, "BACK TO MODE SELECT" };

    if (JUST_PRESSED(0, up) || JUST_PRESSED(0, down)) {
        g_result_cursor = 1 - g_result_cursor;
        play_sfx(g_sfx_menu);
    }
    if (JUST_PRESSED(0, select)) {
        g_ctrl_return = SCR_MODE;
        g_ctrl_cursor = 0;
        g_ctrl_waiting_key = false;
        g_screen = SCR_CONTROLS;
        play_sfx(g_sfx_menu);
        return;
    }
    if (JUST_PRESSED(0, cross) || JUST_PRESSED(0, start)) {
        if (g_result_cursor == 0) {
            if (g_mode == MODE_TOURNEY && g_winner == 0) g_screen = SCR_BRACKET;
            else if (g_mode == MODE_SURVIVAL && g_winner == 0) start_survival_next_wave();
            else if (g_mode == MODE_SURVIVAL) start_survival(g_p1_idx);
            else if (g_mode == MODE_CAREER) { g_career_cursor = 0; g_screen = SCR_CAREER; }
            else start_match(g_f[0].roster_idx, g_f[1].roster_idx);
        } else {
            g_screen = SCR_MODE;
        }
        return;
    }

    for (int i = 0; i < 2; i++) {
        bool sel = (i == g_result_cursor);
        SDL_SetRenderDrawColor(g_ren, sel ? 185 : 32, sel ? 28 : 24, sel ? 28 : 52, 255);
        SDL_Rect b = { 430, 440 + i * 62, 420, 46 };
        SDL_RenderFillRect(g_ren, &b);
        draw_rect_outline(g_ren, 430, 440 + i * 62, 420, 46, sel ? 3 : 1, 250, 204, 21, 255);
        draw_text_centered(g_ren, 640, 455 + i * 62, opts[i], 2, 255, 255, 255);
    }
}

static void update_render_vip(float dt) {
    (void)dt;
    if (JUST_PRESSED(0, cross) || JUST_PRESSED(0, circle) || JUST_PRESSED(0, start)) {
        g_screen = SCR_MODE;
        return;
    }

    SDL_SetRenderDrawColor(g_ren, 18, 10, 26, 255);
    SDL_RenderClear(g_ren);
    draw_filled_ellipse(g_ren, 640, 320, 460, 240, 120, 74, 14, 70);

    /* Confetti */
    for (int i = 0; i < 40; i++) {
        int cx = (int)(fmodf(i * 97.0f + g_time * 40.0f, 1280.0f));
        int cy = (int)(fmodf(i * 53.0f + g_time * (90.0f + (i % 5) * 20.0f), 720.0f));
        SDL_SetRenderDrawColor(g_ren, (i & 1) ? 250 : 244, (i & 2) ? 204 : 114, (i & 4) ? 21 : 182, 255);
        SDL_Rect c = { cx, cy, 8, 8 };
        SDL_RenderFillRect(g_ren, &c);
    }

    draw_text_centered(g_ren, 640, 48, "UNDISPUTED 8-FIGHTER MUD-CATCHING CHAMPION!!", 3, 250, 204, 21);
    draw_text_centered(g_ren, 640, 96, "MR. GOLDEN ROSE - VIP GENTLEMAN AWARD", 4, 254, 240, 138);

    if (g_vip_tex) {
        SDL_Rect vr = { 430, 175, 180, 180 };
        SDL_RenderCopy(g_ren, g_vip_tex, NULL, &vr);
        draw_rect_outline(g_ren, vr.x - 3, vr.y - 3, vr.w + 6, vr.h + 6, 4, 250, 204, 21, 255);
    }
    int cidx = g_tourney.champion >= 0 ? g_tourney.champion : g_f[0].roster_idx;
    if (g_portraits[cidx]) {
        SDL_Rect cr = { 670, 175, 180, 180 };
        SDL_RenderCopy(g_ren, g_portraits[cidx], NULL, &cr);
        draw_rect_outline(g_ren, cr.x - 3, cr.y - 3, cr.w + 6, cr.h + 6, 4, 56, 220, 255, 255);
    }

    char champ[80];
    snprintf(champ, sizeof(champ), "CHAMPION: %s   (TOTAL CUPS: %d)", ROSTER[cidx].name, g_save.cups_won);
    draw_text_centered(g_ren, 640, 405, champ, 3, 255, 255, 255);
    draw_text_centered(g_ren, 640, 465, "PROGRESS & VIP AWARD SAVED TO /DEV_HDD0!", 2, 56, 220, 255);
    draw_text_centered(g_ren, 640, 620, "PRESS CROSS TO RETURN TO MODE SELECT", 3, 250, 204, 21);
}

/* ----- Main Entry ----- */

int main(int argc, char *argv[]) {
    (void)argc; (void)argv;
    srand((unsigned int)time(NULL));

    sysUtilRegisterCallback(0, sysutil_callback, NULL);
    ioPadInit(7);

    if (!ps3_video_init()) {
        ioPadEnd();
        return 1;
    }

    if (SDL_Init(SDL_INIT_AUDIO | SDL_INIT_TIMER) < 0) {
        ps3_log("ERR SDL_Init");
        ioPadEnd();
        return 1;
    }

    Mix_OpenAudio(48000, AUDIO_S16SYS, 2, 2048);
    Mix_AllocateChannels(16);

    g_fb = SDL_CreateRGBSurface(0, SCREEN_W, SCREEN_H, 32,
                                0x00FF0000, 0x0000FF00, 0x000000FF, 0xFF000000);
    if (!g_fb) {
        ps3_log("ERR g_fb");
        SDL_Quit();
        ioPadEnd();
        return 1;
    }

    font_set_surface(g_fb);
    g_ren = SDL_CreateSoftwareRenderer(g_fb);
    if (!g_ren) {
        ps3_log("ERR g_ren");
        SDL_FreeSurface(g_fb);
        SDL_Quit();
        ioPadEnd();
        return 1;
    }
    SDL_SetRenderDrawBlendMode(g_ren, SDL_BLENDMODE_BLEND);

    load_save();
    load_all_assets();
    ps3_log("4. assets & renderer ready");

    if (g_vo[VO_INTRO]) Mix_PlayChannel(0, g_vo[VO_INTRO], 0);

    Uint32 last_ticks = SDL_GetTicks();
    while (!g_quit) {
        sysUtilCheckCallback();

        Uint32 now = SDL_GetTicks();
        float dt = (float)(now - last_ticks) / 1000.0f;
        last_ticks = now;
        if (dt > 0.05f) dt = 0.05f;
        if (dt < 0.001f) dt = 0.016f;
        g_time += dt;

        poll_pads();
        update_rumble(dt);

        switch (g_screen) {
            case SCR_INTRO:   update_render_intro(dt); break;
            case SCR_MODE:    update_render_mode(dt); break;
            case SCR_SELECT:  update_render_select(dt); break;
            case SCR_BRACKET: update_render_bracket(); break;
            case SCR_COMBAT:  update_combat(dt); render_combat(); break;
            case SCR_PAUSE:   update_render_pause(); break;
            case SCR_RESULT:   update_render_result(); break;
            case SCR_VIP:      update_render_vip(dt); break;
            case SCR_CONTROLS: update_render_controls(); break;
            case SCR_MOVES:    update_render_moves(); break;
            case SCR_CAREER:   update_render_career(); break;
        }

        SDL_RenderPresent(g_ren);
        ps3_video_present();
    }

    write_save();
    for (int i = 0; i < 2; i++) {
        padActParam act;
        memset(&act, 0, sizeof(act));
        ioPadSetActDirect((u32)i, &act);
    }
    Mix_CloseAudio();
    if (g_arena_cache) free(g_arena_cache);
    if (g_ren) SDL_DestroyRenderer(g_ren);
    if (g_fb) SDL_FreeSurface(g_fb);
    for (int i = 0; i < 2; i++) {
        if (g_rsx_buf[i]) rsxFree(g_rsx_buf[i]);
    }
    if (g_rsx_host) free(g_rsx_host);
    SDL_Quit();
    ioPadEnd();
    return 0;
}
