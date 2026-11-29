import { freshBuildings } from "./economy.js";
import { recordPower } from "./power.js";
import { initialAchievements, initialQuests } from "./economy.js";
import type { BuildingId, HeroRecord, PrivateState, ResourceBag, TroopId } from "./types.js";
import { BUILDING_IDS, MAX_TROOP_TIER, TROOP_IDS, buildingLevelCap, emptyResources } from "./types.js";
import { keepForTier, hallForTier, trainingHall } from "./catalog.js";
import type { CombatAbility, Rarity, Role } from "./types.js";

interface BotHero {
  name: string;
  title: string;
  story: string;
  rarity: Rarity;
  role: Role;
  atk: number;
  def: number;
  hp: number;
  armyBoost: number;
  ability: CombatAbility;
}

interface BotDef {
  uid: string;
  name: string;
  trophies: number;
  buildings: Partial<Record<BuildingId, number>>;
  troops: Partial<Record<TroopId, { count: number; tier: number }>>;
  resources: Partial<ResourceBag>;
  hero: BotHero | null;
}

const BOTS: BotDef[] = [
  {
    uid: "bot_bram",
    name: "Bram the Meek",
    trophies: 80,
    buildings: { walls: 1, keep: 1 },
    troops: { swordsman: { count: 8, tier: 1 } },
    resources: { gold: 900, food: 700, wood: 400, stone: 280 },
    hero: null,
  },
  {
    uid: "bot_holt",
    name: "Holt Watch",
    trophies: 150,
    buildings: { walls: 2, keep: 2, barracks: 2, goldMine: 2, farm: 2 },
    troops: { swordsman: { count: 14, tier: 1 }, archer: { count: 6, tier: 1 } },
    resources: { gold: 1600, food: 1100, wood: 700, stone: 500 },
    hero: {
      name: "Warden Holt",
      title: "of the Low Wall",
      story: "Holds a wooden gate like it was cut from a mountain.",
      rarity: "rare",
      role: "warden",
      atk: 30,
      def: 34,
      hp: 180,
      armyBoost: 8,
      ability: { name: "Brace", type: "shield", description: "The gate feels thicker.", damage: 24, cooldownSec: 14, durationSec: 5, bonus: 12 },
    },
  },
  {
    uid: "bot_mourne",
    name: "Mourne Archers",
    trophies: 230,
    buildings: { walls: 2, keep: 2, barracks: 2, lumberMill: 2 },
    troops: { swordsman: { count: 8, tier: 1 }, archer: { count: 18, tier: 1 } },
    resources: { gold: 1800, food: 900, wood: 1200, stone: 400 },
    hero: {
      name: "Lira Mourne",
      title: "of the Rye",
      story: "She counts arrows the way other lords count coin.",
      rarity: "rare",
      role: "striker",
      atk: 38,
      def: 20,
      hp: 150,
      armyBoost: 7,
      ability: { name: "Rye Volley", type: "strike", description: "A sudden darkening of the sky.", damage: 48, cooldownSec: 12, durationSec: 0, bonus: 0 },
    },
  },
  {
    uid: "bot_company",
    name: "The Free Company",
    trophies: 320,
    buildings: { walls: 4, keep: 5, barracks: 3, archeryRange: 2, stables: 2, goldMine: 3, farm: 2, quarry: 2 },
    troops: { swordsman: { count: 16, tier: 2 }, archer: { count: 8, tier: 1 }, knight: { count: 6, tier: 1 } },
    resources: { gold: 3200, food: 2000, wood: 1400, stone: 1200 },
    hero: {
      name: "Captain Rook",
      title: "Banner-Lost",
      story: "A sellsword who started keeping the castle he was paid to take.",
      rarity: "epic",
      role: "marshal",
      atk: 46,
      def: 36,
      hp: 240,
      armyBoost: 14,
      ability: { name: "Company Cry", type: "rally", description: "The yard hits as one.", damage: 40, cooldownSec: 12, durationSec: 5, bonus: 16 },
    },
  },
  {
    uid: "bot_vesper",
    name: "Baron Vesper",
    trophies: 440,
    buildings: { walls: 5, keep: 6, barracks: 4, archeryRange: 2, stables: 2, goldMine: 4, farm: 3, quarry: 3 },
    troops: { swordsman: { count: 20, tier: 2 }, knight: { count: 12, tier: 2 }, archer: { count: 8, tier: 2 } },
    resources: { gold: 4800, food: 2600, wood: 1800, stone: 2000 },
    hero: {
      name: "Baron Vesper",
      title: "the Toll-Taker",
      story: "He taxes roads, rivers, and anyone who looks lost.",
      rarity: "epic",
      role: "striker",
      atk: 56,
      def: 40,
      hp: 280,
      armyBoost: 12,
      ability: { name: "Tax of Steel", type: "strike", description: "A bill delivered edge-first.", damage: 84, cooldownSec: 11, durationSec: 0, bonus: 0 },
    },
  },
  {
    uid: "bot_river",
    name: "River Gate",
    trophies: 580,
    buildings: { walls: 5, keep: 6, barracks: 4, archeryRange: 2, stables: 2, goldMine: 4, farm: 4, lumberMill: 3, quarry: 4, shrine: 3 },
    troops: {
      swordsman: { count: 18, tier: 2 },
      archer: { count: 14, tier: 2 },
      knight: { count: 10, tier: 2 },
      ram: { count: 3, tier: 2 },
    },
    resources: { gold: 7000, food: 3600, wood: 3000, stone: 3400 },
    hero: {
      name: "Mason Ivo",
      title: "of the Span",
      story: "He loves a wall more than the people behind it.",
      rarity: "epic",
      role: "siege",
      atk: 50,
      def: 48,
      hp: 300,
      armyBoost: 11,
      ability: { name: "Spanbreaker", type: "sunder", description: "The keystone learns fear.", damage: 96, cooldownSec: 12, durationSec: 0, bonus: 0 },
    },
  },
  {
    uid: "bot_ashen",
    name: "Ashen Lance",
    trophies: 760,
    buildings: { walls: 8, keep: 11, barracks: 4, archeryRange: 3, stables: 3, goldMine: 6, farm: 5, lumberMill: 4, quarry: 5, shrine: 4 },
    troops: {
      swordsman: { count: 26, tier: 3 },
      archer: { count: 18, tier: 3 },
      knight: { count: 14, tier: 3 },
      ram: { count: 4, tier: 3 },
    },
    resources: { gold: 11000, food: 6000, wood: 5000, stone: 5600 },
    hero: {
      name: "Dame Ysolde",
      title: "Ashmantle",
      story: "The lance comes out of the smoke already falling.",
      rarity: "legendary",
      role: "striker",
      atk: 72,
      def: 52,
      hp: 360,
      armyBoost: 16,
      ability: { name: "Ashfall", type: "strike", description: "Cinders with aim.", damage: 120, cooldownSec: 10, durationSec: 0, bonus: 0 },
    },
  },
  {
    uid: "bot_black",
    name: "The Black Keep",
    trophies: 980,
    buildings: { walls: 12, keep: 16, barracks: 5, archeryRange: 4, stables: 4, goldMine: 8, farm: 7, lumberMill: 6, quarry: 7, shrine: 6 },
    troops: {
      swordsman: { count: 40, tier: 4 },
      archer: { count: 28, tier: 4 },
      knight: { count: 22, tier: 4 },
      ram: { count: 8, tier: 3 },
    },
    resources: { gold: 18000, food: 9000, wood: 8000, stone: 9000 },
    hero: {
      name: "The Ash Regent",
      title: "of the Dead Crown",
      story: "Whatever oath they swore, the keep still answers.",
      rarity: "legendary",
      role: "marshal",
      atk: 78,
      def: 64,
      hp: 420,
      armyBoost: 20,
      ability: { name: "Crownfire", type: "rally", description: "The black yard fights like a single blade.", damage: 80, cooldownSec: 10, durationSec: 6, bonus: 24 },
    },
  },
];

function resourcesOf(partial: Partial<ResourceBag>): ResourceBag {
  return { ...emptyResources(), gold: 400, food: 300, wood: 200, stone: 160, ...partial };
}

export function materializeBots(now: number): { state: PrivateState; hero: HeroRecord | null }[] {
  return BOTS.map((bot) => {
    const buildings = freshBuildings(1);
    for (const id of BUILDING_IDS) {
      const level = bot.buildings[id];
      if (level) buildings[id] = { level, upgradeFinishAt: null };
    }
    const keep = buildings.keep.level;
    for (const id of BUILDING_IDS) {
      buildings[id] = { ...buildings[id], level: Math.min(buildings[id].level, buildingLevelCap(id, keep)) };
    }
    const troops = {} as PrivateState["troops"];
    for (const id of TROOP_IDS) {
      const stack = bot.troops[id];
      const hall = trainingHall(id);
      let tier = Math.min(MAX_TROOP_TIER, stack?.tier ?? 1);
      while (tier > 1 && (keep < keepForTier(tier) || buildings[hall].level < hallForTier(tier))) tier -= 1;
      troops[id] = { count: stack?.count ?? 0, tier, tierUpgradeFinishAt: null };
    }
    let hero: HeroRecord | null = null;
    if (bot.hero) {
      hero = {
        id: `${bot.uid}_hero`,
        name: bot.hero.name,
        title: bot.hero.title,
        story: bot.hero.story,
        rarity: bot.hero.rarity,
        role: bot.hero.role,
        origin: "bot",
        level: 1,
        stars: 1,
        atk: bot.hero.atk,
        def: bot.hero.def,
        hp: bot.hero.hp,
        armyBoost: bot.hero.armyBoost,
        ability: bot.hero.ability,
        power: 0,
        prompt: "",
        createdAt: now,
      };
      hero.power = recordPower(hero);
    }
    const state: PrivateState = {
      uid: bot.uid,
      stateId: "state-001",
      displayName: bot.name,
      isGuest: false,
      isBot: true,
      createdAt: now,
      lastResourceAt: now,
      lastDailyKey: new Date(now).toISOString().slice(0, 10),
      resources: resourcesOf(bot.resources),
      buildings,
      troops,
      training: [],
      garrison: [],
      cosmetics: { castleSkinId: null, legionSkinId: null },
      pity: 0,
      summons: 0,
      armyHeroId: hero?.id ?? null,
      campaignCleared: [],
      quests: initialQuests(false),
      achievements: initialAchievements(),
      trophies: bot.trophies,
      attackLock: null,
      pendingLegendaries: 0,
      recentAttacks: {},
      stats: { troopsTrained: 0, battlesWon: 0, battlesLost: 0, pvpWins: 0, legendaries: hero?.rarity === "legendary" ? 1 : 0, buildingsStarted: 0 },
      lastActionAt: 0,
    };
    return { state, hero };
  });
}

export const BOT_IDS = BOTS.map((bot) => bot.uid);
