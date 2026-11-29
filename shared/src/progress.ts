import { grantCapped, type ResourceBag } from "./types.js";
import type { PrivateState } from "./types.js";
import { storageCaps } from "./economy.js";
import { fail, ok, type Result } from "./result.js";

export interface QuestDef {
  id: string;
  name: string;
  detail: string;
  goal: number;
  rewards: ResourceBag;
}

export interface AchievementDef {
  id: string;
  name: string;
  detail: string;
  goal: number;
  rewards: ResourceBag;
}

const z = (partial: Partial<ResourceBag>): ResourceBag => ({
  gold: 0,
  food: 0,
  wood: 0,
  stone: 0,
  tickets: 0,
  heroXp: 0,
  shards: 0,
  ...partial,
});

export const QUESTS: QuestDef[] = [
  {
    id: "daily_login",
    name: "Open the gates",
    detail: "Claim the day's first light.",
    goal: 1,
    rewards: z({ tickets: 3, gold: 40 }),
  },
  {
    id: "daily_train",
    name: "Fill the yard",
    detail: "Order 12 soldiers into training.",
    goal: 12,
    rewards: z({ tickets: 2, food: 80, gold: 50 }),
  },
  {
    id: "daily_battle",
    name: "Blood the banner",
    detail: "Win 2 battles.",
    goal: 2,
    rewards: z({ tickets: 2, heroXp: 30, shards: 4 }),
  },
  {
    id: "daily_build",
    name: "Mason's oath",
    detail: "Start a building upgrade.",
    goal: 1,
    rewards: z({ wood: 90, stone: 90, gold: 40 }),
  },
  {
    id: "daily_summon",
    name: "Listen at the shrine",
    detail: "Spend a ticket on a summon.",
    goal: 1,
    rewards: z({ heroXp: 30, shards: 3, tickets: 1 }),
  },
];

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: "first_stone",
    name: "First stone",
    detail: "Start your first upgrade.",
    goal: 1,
    rewards: z({ gold: 80, wood: 50 }),
  },
  {
    id: "drillmaster",
    name: "Drillmaster",
    detail: "Train 60 soldiers.",
    goal: 60,
    rewards: z({ tickets: 3, food: 120, gold: 80 }),
  },
  {
    id: "blooded",
    name: "Blooded",
    detail: "Win a battle.",
    goal: 1,
    rewards: z({ tickets: 1, heroXp: 24 }),
  },
  {
    id: "raider",
    name: "Raider of keeps",
    detail: "Win 8 raids against other castles.",
    goal: 8,
    rewards: z({ tickets: 6, shards: 12, gold: 220 }),
  },
  {
    id: "summoner",
    name: "Shrine regular",
    detail: "Summon 10 heroes.",
    goal: 10,
    rewards: z({ tickets: 4, shards: 8 }),
  },
  {
    id: "legend",
    name: "Legend-bound",
    detail: "Forge a Legendary hero.",
    goal: 1,
    rewards: z({ shards: 20, heroXp: 80 }),
  },
  {
    id: "chapter1",
    name: "Warden of the Marches",
    detail: "Clear Chapter I.",
    goal: 1,
    rewards: z({ tickets: 5, gold: 250, shards: 10 }),
  },
  {
    id: "high_walls",
    name: "High walls",
    detail: "Raise walls to level 5.",
    goal: 5,
    rewards: z({ stone: 220, gold: 120 }),
  },
  {
    id: "renowned",
    name: "Renowned",
    detail: "Hold 400 trophies.",
    goal: 400,
    rewards: z({ tickets: 5, shards: 15 }),
  },
];

const CHAPTER_1 = ["c1s1", "c1s2", "c1s3", "c1s4"];

export function refreshDerived(state: PrivateState): PrivateState {
  const achievements = { ...state.achievements };
  achievements.high_walls = { ...achievements.high_walls, progress: state.buildings.walls.level };
  achievements.renowned = { ...achievements.renowned, progress: state.trophies };
  achievements.drillmaster = { ...achievements.drillmaster, progress: state.stats.troopsTrained };
  achievements.summoner = { ...achievements.summoner, progress: state.summons };
  achievements.legend = { ...achievements.legend, progress: state.stats.legendaries };
  achievements.blooded = { ...achievements.blooded, progress: state.stats.battlesWon };
  achievements.raider = { ...achievements.raider, progress: state.stats.pvpWins };
  achievements.first_stone = { ...achievements.first_stone, progress: state.stats.buildingsStarted };
  const cleared = CHAPTER_1.every((id) => state.campaignCleared.includes(id));
  achievements.chapter1 = { ...achievements.chapter1, progress: cleared ? 1 : 0 };
  return { ...state, achievements };
}

export function bumpQuest(state: PrivateState, questId: string, amount: number): PrivateState {
  const quest = state.quests[questId];
  if (!quest || quest.claimed) return state;
  return {
    ...state,
    quests: { ...state.quests, [questId]: { ...quest, progress: quest.progress + amount } },
  };
}

function grantReward(state: PrivateState, reward: ResourceBag): PrivateState {
  return { ...state, resources: grantCapped(state.resources, reward, storageCaps(state.buildings)) };
}

export function claimQuest(state: PrivateState, questId: string): Result<{ state: PrivateState; reward: ResourceBag }> {
  const def = QUESTS.find((quest) => quest.id === questId);
  const quest = state.quests[questId];
  if (!def || !quest) return fail("That oath is not on the board.");
  if (quest.claimed) return fail("Already claimed.");
  if (quest.progress < def.goal) return fail("Not yet fulfilled.");
  const next = grantReward(state, def.rewards);
  next.quests = { ...next.quests, [questId]: { ...quest, claimed: true } };
  return ok({ state: next, reward: def.rewards });
}

export function claimAchievement(
  state: PrivateState,
  achievementId: string,
): Result<{ state: PrivateState; reward: ResourceBag }> {
  const derived = refreshDerived(state);
  const def = ACHIEVEMENTS.find((item) => item.id === achievementId);
  const achievement = derived.achievements[achievementId];
  if (!def || !achievement) return fail("Unknown achievement.");
  if (achievement.claimed) return fail("Already claimed.");
  if (achievement.progress < def.goal) return fail("Not yet earned.");
  const next = grantReward(derived, def.rewards);
  next.achievements = {
    ...next.achievements,
    [achievementId]: { ...achievement, claimed: true },
  };
  return ok({ state: next, reward: def.rewards });
}
