export type Cue =
  | "click"
  | "build"
  | "train"
  | "summon"
  | "rare"
  | "epic"
  | "legendary"
  | "hit"
  | "sword"
  | "arrow"
  | "charge"
  | "wall"
  | "ability"
  | "victory"
  | "defeat"
  | "error"
  | "coin"
  | "march"
  | "upgrade";

let enabled = localStorage.getItem("cw-sound") !== "off";
let wanted: "city" | "battle" | "none" = "none";
let music: HTMLAudioElement | null = null;
let unlocked = false;

const FILE: Record<Cue, string> = {
  click: "/audio/click.wav",
  build: "/audio/build.wav",
  train: "/audio/train.wav",
  summon: "/audio/summon.wav",
  rare: "/audio/rare.wav",
  epic: "/audio/epic.wav",
  legendary: "/audio/legendary.wav",
  hit: "/audio/sword.wav",
  sword: "/audio/sword.wav",
  arrow: "/audio/arrow.wav",
  charge: "/audio/charge.wav",
  wall: "/audio/wall.wav",
  ability: "/audio/ability.wav",
  victory: "/audio/victory.wav",
  defeat: "/audio/defeat.wav",
  error: "/audio/error.wav",
  coin: "/audio/coin.wav",
  march: "/audio/march.wav",
  upgrade: "/audio/upgrade.wav",
};

export function soundEnabled(): boolean {
  return enabled;
}

export function setSoundEnabled(next: boolean): void {
  enabled = next;
  localStorage.setItem("cw-sound", next ? "on" : "off");
  if (!next) {
    music?.pause();
    return;
  }
  if (unlocked) startMusic();
}

function startMusic(): void {
  if (!enabled || wanted === "none") {
    music?.pause();
    return;
  }
  const src = wanted === "battle" ? "/audio/battle.wav" : "/audio/city.wav";
  if (music && music.src.endsWith(src) && !music.paused) return;
  music?.pause();
  music = new Audio(src);
  music.loop = true;
  music.volume = wanted === "battle" ? 0.38 : 0.28;
  void music.play().catch(() => undefined);
}

export function setMusic(next: "city" | "battle" | "none"): void {
  wanted = next;
  if (!unlocked) return;
  startMusic();
}

export function unlockAudio(): void {
  unlocked = true;
  if (!enabled) return;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (Ctx) {
    const ctx = new Ctx();
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start();
    if (ctx.state === "suspended") void ctx.resume();
  }
  startMusic();
}

export function installAudioUnlock(): void {
  const once = () => {
    unlockAudio();
    window.removeEventListener("pointerdown", once);
  };
  window.addEventListener("pointerdown", once);
}

export function play(cue: Cue): void {
  if (!enabled) return;
  unlockAudio();
  const audio = new Audio(FILE[cue]);
  audio.volume = cue === "march" ? 0.45 : 0.55;
  void audio.play().catch(() => undefined);
}
