#ifndef MUDSLAM_ROSTER_H
#define MUDSLAM_ROSTER_H

#include <stdint.h>

#define ROSTER_COUNT 27

#define TRAIT_LONG_HAIR (1u << 0)
#define TRAIT_MALE      (1u << 1)
#define TRAIT_CROWN     (1u << 2)
#define TRAIT_POPE      (1u << 3)
#define TRAIT_HABIT     (1u << 4)
#define TRAIT_KILT      (1u << 5)
#define TRAIT_GLASSES   (1u << 6)
#define TRAIT_ELTON     (1u << 7)
#define TRAIT_PEARLS    (1u << 8)
#define TRAIT_MUSTACHE  (1u << 9)
#define TRAIT_HEAVY     (1u << 10)

typedef struct {
    const char *id;
    const char *name;
    const char *style;
    const char *finisher;
    uint32_t gear1;
    uint32_t gear2;
    uint32_t skin;
    uint32_t hair;
    uint32_t boot;
    uint32_t traits;
    float max_hp;
    float speed;
    float power;
} FighterDef;

static const FighterDef ROSTER[ROSTER_COUNT] = {
    {"roxy",            "ROXY BLAZE",            "BRAWLER",      "BLAZING MUD LARIAT",      0xc81e32, 0xf5c542, 0xdca482, 0xe6ad38, 0x1c1917, TRAIT_LONG_HAIR,                             105.0f, 1.05f, 1.05f},
    {"vixen",           "VIXEN VIPER",           "STRIKER",      "VIPER VENOM KICK",        0x582388, 0x76e835, 0xdba587, 0x14131c, 0x15121c, TRAIT_LONG_HAIR,                             100.0f, 1.12f, 1.02f},
    {"valkyrie",        "STORM VALKYRIE",        "POWERHOUSE",   "VALHALLA THUNDER SLAM",   0x1d4ed8, 0xe2e8f0, 0xe0a988, 0xf1f5f9, 0x0f172a, TRAIT_LONG_HAIR,                             112.0f, 0.98f, 1.12f},
    {"queen",           "THE MUD QUEEN",         "CHAMPION",     "ROYAL MUD CORONATION",    0x16141a, 0xeab308, 0xd69a7c, 0x8f1526, 0x1f170e, TRAIT_LONG_HAIR | TRAIT_CROWN,               118.0f, 1.04f, 1.15f},
    {"scarlet",         "SCARLET FURY",          "HIGH FLYER",   "SCARLET METEOR SPLASH",   0xdb2777, 0xf472b6, 0xe4ad8e, 0x7c3018, 0x1f1620, TRAIT_LONG_HAIR,                             98.0f,  1.15f, 1.00f},
    {"jade",            "JADE CRUSHER",          "GRAPPLER",     "EMERALD BONE CRUSHER",    0x059669, 0xf8fafc, 0xc99672, 0x09090b, 0x064e3b, TRAIT_LONG_HAIR,                             110.0f, 1.00f, 1.10f},
    {"nova",            "NOVA THUNDER",          "SPEEDSTER",    "SUPERNOVA FLASH DRIVER",  0x0891b2, 0xe879f9, 0xd69a74, 0x38bdf8, 0x164e63, TRAIT_LONG_HAIR | TRAIT_GLASSES,             100.0f, 1.16f, 1.02f},
    {"amber",           "AMBER TITAN",           "TANK",         "TITAN EARTHQUAKE BOMB",   0xa83810, 0xc8964e, 0xd8a07e, 0xb83c12, 0x3b1708, TRAIT_LONG_HAIR | TRAIT_HEAVY,               120.0f, 0.94f, 1.16f},
    {"merkel",          "ANGELA MERKEL",         "CHANCELLOR",   "CHANCELLOR LOCKDOWN",     0xb91c1c, 0xfacc15, 0xe6baa0, 0xc99c62, 0x111827, TRAIT_PEARLS,                                110.0f, 0.96f, 1.08f},
    {"thatcher",        "MARGARET THATCHER",     "IRON LADY",    "IRON LADY PILEDRIVER",    0x253e98, 0x94a3b8, 0xe8c1a8, 0xd9b372, 0x0f172a, TRAIT_PEARLS,                                112.0f, 0.98f, 1.12f},
    {"streisand",       "BARBRA STREISAND",      "DIVA",         "HIGH-NOTE DIVA SLAM",     0x6d28d9, 0xfde047, 0xe5b79c, 0xc68e53, 0x2e1065, TRAIT_LONG_HAIR,                             102.0f, 1.04f, 1.06f},
    {"jolie",           "ANGELINA JOLIE",        "ACTION STAR",  "TOMB RAIDER DROP",        0x18181b, 0x94a3b8, 0xdfb195, 0x2a1b14, 0x09090b, TRAIT_LONG_HAIR,                             104.0f, 1.12f, 1.08f},
    {"elton",           "ELTON JOHN",            "ROCKETMAN",    "ROCKETMAN ELBOW DROP",    0xf8fafc, 0xec4899, 0xe5b99e, 0xa67446, 0xfacc15, TRAIT_MALE | TRAIT_ELTON,                    105.0f, 1.06f, 1.06f},
    {"pope",            "THE POPE",              "HOLY SLAM",    "HOLY VATICAN SLAM",       0xf8fafc, 0xfacc15, 0xe8c4aa, 0xe2e8f0, 0xb91c1c, TRAIT_MALE | TRAIT_POPE,                     114.0f, 0.95f, 1.12f},
    {"freddie",         "FREDDIE MERCURY",       "SHOWMAN",      "BOHEMIAN MUD RHAPSODY",   0xfacc15, 0xf8fafc, 0xd9a482, 0x14131a, 0x18181b, TRAIT_MALE | TRAIT_MUSTACHE,                 108.0f, 1.10f, 1.10f},
    {"derek",           "DEREK",                 "BROTHER #1",   "HIGHLAND KILT DRIVER",    0x1e3a8a, 0x38bdf8, 0xe2b394, 0xd9b36c, 0x1e1b24, TRAIT_MALE | TRAIT_KILT,                     112.0f, 1.06f, 1.10f},
    {"carlo",           "CARLO",                 "BROTHER #2",   "BROTHERHOOD MUD BREAKER", 0x18181b, 0xf59e0b, 0xdba584, 0xb98d52, 0x111114, TRAIT_MALE | TRAIT_KILT,                     115.0f, 1.08f, 1.12f},
    {"yourmom",         "YOUR MOM",              "HEAVYWEIGHT",  "EARTHQUAKE BELLY FLOP",   0xec4899, 0xfacc15, 0xe3b496, 0x6b3220, 0x831843, TRAIT_LONG_HAIR | TRAIT_HEAVY,               118.0f, 0.95f, 1.15f},
    {"littlesis",       "YOUR LITTLE SIS",       "WILDCARD",     "WILDCARD CHAOS DROP",     0x14b8a6, 0xf43f5e, 0xe5baa0, 0x181b24, 0x18181b, TRAIT_LONG_HAIR,                             98.0f,  1.16f, 1.02f},
    {"gayson",          "YOUR GAY SON",          "FABULOUS",     "FABULOUS GLITTER BOMB",   0x6d28d9, 0xe2e8f0, 0xe0b090, 0x3b2618, 0x1e1b4b, TRAIT_MALE,                                  104.0f, 1.12f, 1.04f},
    {"lesbiandaughter", "YOUR LESBIAN DAUGHTER", "BRUISER",      "BRUISER POWERBOMB",       0xea580c, 0x581c87, 0xe3b698, 0x5b2416, 0x18181b, 0,                                           110.0f, 1.05f, 1.12f},
    {"natalia",         "NATALIA",               "VIP STAR",     "VIP GOLDEN ROSE SLAM",    0xbe123c, 0xfacc15, 0xe8bfa3, 0x261712, 0x18181b, TRAIT_LONG_HAIR,                             106.0f, 1.10f, 1.08f},
    {"dylan",           "DYLAN MULVANEY",        "INFLUENCER",   "VIRAL TIKTOK SPLASH",     0xf472b6, 0xfef08a, 0xe8bfa5, 0x4a2e1f, 0xf8fafc, TRAIT_LONG_HAIR,                             100.0f, 1.14f, 1.02f},
    {"garrison",        "MR. GARRISON",          "CHAOS",        "MR. HAT CHAOS DRIVER",    0x2e7d32, 0xd6b98c, 0xe8bfa2, 0xcbd5e1, 0x3b2618, TRAIT_MALE | TRAIT_GLASSES,                  106.0f, 1.04f, 1.10f},
    {"hillary",         "HILLARY CLINTON",       "SENATOR",      "SENATE FILIBUSTER SLAM",  0x1d4ed8, 0xfacc15, 0xe8c1a8, 0xe7c873, 0x1e293b, TRAIT_PEARLS,                                108.0f, 1.00f, 1.08f},
    {"teresa",          "MOTHER TERESA",         "SAINT SLAM",   "SAINTLY MERCY DROP",      0xf1f5f9, 0x1d4ed8, 0xd9ae91, 0xe2e8f0, 0x3b2618, TRAIT_HABIT,                                 112.0f, 0.98f, 1.10f},
    {"mia",             "MIA KHALIFA",           "FAN FAVORITE", "FAN FAVORITE FINISH",     0xbe123c, 0xfacc15, 0xc99170, 0x160f0d, 0x141418, TRAIT_LONG_HAIR | TRAIT_GLASSES,             105.0f, 1.12f, 1.06f},
};

#endif
