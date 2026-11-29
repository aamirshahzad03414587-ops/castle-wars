import { armyPower } from "./power.js";
import type { BattleSide, CombatHero } from "./battle.js";
import type { ResourceBag, TroopId } from "./types.js";
import { TROOP_IDS, emptyResources } from "./types.js";

export interface Stage {
  id: string;
  chapterId: "c1" | "c2" | "c3";
  name: string;
  story: string;
  wall: number;
  troops: { troopId: TroopId; count: number; tier: number }[];
  hero: CombatHero | null;
  rewards: ResourceBag;
}

export const CHAPTERS = [
  { id: "c1", name: "The Border Marches", summary: "Bandits, tolls, and the first time your yard hears steel." },
  { id: "c2", name: "The River Baronies", summary: "Bridges and banners. Barons answer a raid with a raid." },
  { id: "c3", name: "The Ashen Crown", summary: "The old crown burns. Only a prepared castle walks back out." },
] as const;

function reward(gold: number, food: number, wood: number, stone: number, tickets: number, heroXp: number, shards: number): ResourceBag {
  return { gold, food, wood, stone, tickets, heroXp, shards };
}

function hero(
  name: string,
  atk: number,
  def: number,
  hp: number,
  armyBoost: number,
  ability: CombatHero["ability"],
): CombatHero {
  return { name, atk, def, hp, armyBoost, ability };
}

export const STAGES: Stage[] = [
  {
    id: "c1s1",
    chapterId: "c1",
    name: "Toll of the Broken Gate",
    story: "Bandits hold a shattered gate and call it a kingdom. They have more bravado than shields.",
    wall: 0,
    troops: [{ troopId: "swordsman", count: 9, tier: 1 }],
    hero: null,
    rewards: reward(90, 70, 40, 30, 1, 22, 2),
  },
  {
    id: "c1s2",
    chapterId: "c1",
    name: "Archers in the Rye",
    story: "Bowmen haunt the field edges. Cross the open ground or don't cross it at all.",
    wall: 0,
    troops: [
      { troopId: "archer", count: 7, tier: 1 },
      { troopId: "swordsman", count: 4, tier: 1 },
    ],
    hero: null,
    rewards: reward(110, 70, 50, 30, 1, 26, 2),
  },
  {
    id: "c1s3",
    chapterId: "c1",
    name: "The Knight's Toll",
    story: "A poor knight and a hired line. The wall is only a fence, but the horse is real.",
    wall: 1,
    troops: [
      { troopId: "knight", count: 3, tier: 1 },
      { troopId: "swordsman", count: 6, tier: 1 },
    ],
    hero: hero("Sir Pell", 28, 18, 140, 6, {
      name: "Toll Strike",
      type: "strike",
      description: "A single heavy blow split across the line.",
      damage: 36,
      cooldownSec: 14,
      durationSec: 0,
      bonus: 0,
    }),
    rewards: reward(140, 90, 50, 50, 1, 32, 3),
  },
  {
    id: "c1s4",
    chapterId: "c1",
    name: "Bram's Cousin",
    story: "The meek man's cousin is not meek. A low wall, a mixed yard, and a grudge.",
    wall: 2,
    troops: [
      { troopId: "swordsman", count: 12, tier: 1 },
      { troopId: "archer", count: 6, tier: 1 },
    ],
    hero: null,
    rewards: reward(170, 110, 70, 60, 2, 40, 4),
  },
  {
    id: "c2s1",
    chapterId: "c2",
    name: "Ford of Spears",
    story: "They hold the shallow water. Knights wait for anyone who makes the far bank.",
    wall: 2,
    troops: [
      { troopId: "swordsman", count: 14, tier: 1 },
      { troopId: "archer", count: 8, tier: 1 },
      { troopId: "knight", count: 4, tier: 1 },
    ],
    hero: null,
    rewards: reward(210, 130, 80, 70, 1, 48, 4),
  },
  {
    id: "c2s2",
    chapterId: "c2",
    name: "The Mended Bridge",
    story: "Archers on the span, knights under it. A wall of fitted stone.",
    wall: 3,
    troops: [
      { troopId: "archer", count: 12, tier: 2 },
      { troopId: "knight", count: 6, tier: 1 },
    ],
    hero: hero("Captain Holt", 34, 22, 160, 10, {
      name: "Hold the Span",
      type: "rally",
      description: "The bridge company hits harder for a short, ugly minute.",
      damage: 0,
      cooldownSec: 12,
      durationSec: 5,
      bonus: 18,
    }),
    rewards: reward(240, 140, 90, 90, 1, 54, 5),
  },
  {
    id: "c2s3",
    chapterId: "c2",
    name: "Siege of Holt",
    story: "Rams you do not own are already singing against somebody else's gate. Take the yard.",
    wall: 4,
    troops: [
      { troopId: "swordsman", count: 12, tier: 2 },
      { troopId: "archer", count: 8, tier: 1 },
      { troopId: "ram", count: 3, tier: 1 },
    ],
    hero: null,
    rewards: reward(280, 150, 120, 120, 2, 60, 6),
  },
  {
    id: "c2s4",
    chapterId: "c2",
    name: "Vesper's Outriders",
    story: "The baron sends the fast company. If you break them, the river is quieter.",
    wall: 4,
    troops: [
      { troopId: "swordsman", count: 16, tier: 2 },
      { troopId: "knight", count: 10, tier: 2 },
      { troopId: "archer", count: 10, tier: 2 },
    ],
    hero: hero("Baron Vesper", 48, 30, 220, 12, {
      name: "Outrider's Cut",
      type: "strike",
      description: "A cruel sweep through whoever still stands.",
      damage: 70,
      cooldownSec: 12,
      durationSec: 0,
      bonus: 0,
    }),
    rewards: reward(340, 180, 130, 130, 2, 72, 8),
  },
  {
    id: "c3s1",
    chapterId: "c3",
    name: "Cinder Fields",
    story: "The grass is ash. The soldiers in it have drilled longer than your yard has stood.",
    wall: 5,
    troops: [
      { troopId: "swordsman", count: 22, tier: 2 },
      { troopId: "archer", count: 16, tier: 2 },
      { troopId: "knight", count: 8, tier: 2 },
    ],
    hero: null,
    rewards: reward(400, 210, 160, 160, 2, 84, 8),
  },
  {
    id: "c3s2",
    chapterId: "c3",
    name: "The White Ram",
    story: "A siege school. The wall is the lesson and the ram is the teacher.",
    wall: 6,
    troops: [
      { troopId: "swordsman", count: 18, tier: 3 },
      { troopId: "ram", count: 6, tier: 3 },
      { troopId: "archer", count: 10, tier: 2 },
    ],
    hero: hero("Mason Queen", 40, 36, 240, 8, {
      name: "Keystone",
      type: "sunder",
      description: "She aims at the stone, not the soldiers.",
      damage: 90,
      cooldownSec: 12,
      durationSec: 0,
      bonus: 0,
    }),
    rewards: reward(460, 220, 200, 210, 2, 96, 10),
  },
  {
    id: "c3s3",
    chapterId: "c3",
    name: "Queen Mourne's Range",
    story: "The sky goes dark with arrows. Bring shields, or bring a faster plan.",
    wall: 5,
    troops: [
      { troopId: "archer", count: 32, tier: 3 },
      { troopId: "knight", count: 12, tier: 3 },
      { troopId: "swordsman", count: 10, tier: 2 },
    ],
    hero: hero("Queen Mourne", 55, 28, 260, 16, {
      name: "Black Rain",
      type: "rally",
      description: "Every bow on the wall draws together.",
      damage: 0,
      cooldownSec: 11,
      durationSec: 6,
      bonus: 22,
    }),
    rewards: reward(520, 240, 180, 180, 3, 110, 12),
  },
  {
    id: "c3s4",
    chapterId: "c3",
    name: "The Black Keep",
    story: "The last loyal yard of a dead crown. Walls, rams, plate, and a commander who has done this before.",
    wall: 8,
    troops: [
      { troopId: "swordsman", count: 30, tier: 3 },
      { troopId: "archer", count: 24, tier: 3 },
      { troopId: "knight", count: 16, tier: 4 },
      { troopId: "ram", count: 6, tier: 3 },
    ],
    hero: hero("The Ash Regent", 70, 48, 340, 18, {
      name: "Crownfire",
      type: "strike",
      description: "A closing blow meant to end a siege.",
      damage: 120,
      cooldownSec: 10,
      durationSec: 0,
      bonus: 0,
    }),
    rewards: reward(700, 320, 260, 280, 4, 150, 18),
  },
];

export function stageById(id: string): Stage | undefined {
  return STAGES.find((stage) => stage.id === id);
}

export function stageIndex(id: string): number {
  return STAGES.findIndex((stage) => stage.id === id);
}

export function stageUnlocked(cleared: string[], id: string): boolean {
  const index = stageIndex(id);
  if (index < 0) return false;
  if (index === 0) return true;
  return cleared.includes(STAGES[index - 1]!.id);
}

export function stageSide(stage: Stage): BattleSide {
  return {
    name: stage.name,
    troops: stage.troops,
    hero: stage.hero,
    wallLevel: stage.wall,
  };
}

export function stagePower(stage: Stage): number {
  const troops = {} as Record<TroopId, { count: number; tier: number }>;
  for (const id of TROOP_IDS) troops[id] = { count: 0, tier: 1 };
  for (const stack of stage.troops) {
    troops[stack.troopId] = { count: stack.count, tier: stack.tier };
  }
  return armyPower(troops, stage.hero, stage.wall);
}

export function stagePayout(stage: Stage, firstClear: boolean, won: boolean): ResourceBag {
  if (!won) return { ...emptyResources(), heroXp: 8 };
  if (firstClear) return { ...stage.rewards };
  const replay = emptyResources();
  for (const key of Object.keys(replay) as (keyof ResourceBag)[]) {
    const amount = stage.rewards[key];
    replay[key] = key === "tickets" ? 0 : Math.floor(amount * 0.4);
  }
  return replay;
}
