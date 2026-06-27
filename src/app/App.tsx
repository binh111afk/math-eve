import { useEffect, useRef, useState, useCallback } from "react";

// ─── Sprite sheet imports ─────────────────────────────────────────────────────
import archerIdleSrc from "@/imports/Archer_Idle.png";
import archerRunSrc from "@/imports/Archer_Run.png";
import archerShootSrc from "@/imports/Archer_Shoot.png";
import arrowSrc from "@/imports/Arrow.png";
import heroKnightSrc from "@/imports/HeroKnight.png";
import heroKnightBlockSrc from "@/imports/HeroKnight_BlockNoEffect.png";
import heroKnightDeathSrc from "@/imports/HeroKnight_DeathNoBlood.png";
import heroNoWeaponIdleSrc from "@/imports/HeroNoWeapon_Idle.png";
import heroNoWeaponRunSrc from "@/imports/HeroNoWeapon_Run.png";
import heroNoWeaponJumpSrc from "@/imports/HeroNoWeapon_Jump.png";
import heroNoWeaponFallSrc from "@/imports/HeroNoWeapon_Fall.png";
import wizardAttackSrc from "@/imports/Wizard_Attack.png";
import wizardIdleSrc from "@/imports/Wizard_Idle.png";
import wizardDeathSrc from "@/imports/Wizard_Death.png";
import wizardJumpSrc from "@/imports/Wizard_Jump.png";
import wizardHurtSrc from "@/imports/Wizard_Hurt.png";

// ─── Terrain / decoration imports ────────────────────────────────────────────
import rock1Src from "@/imports/Rock1.png";
import rock2Src from "@/imports/Rock2.png";
import rock3Src from "@/imports/Rock3.png";
import rock4Src from "@/imports/Rock4.png";
import cloud01Src from "@/imports/Clouds_01.png";
import cloud03Src from "@/imports/Clouds_03.png";
import cloud04Src from "@/imports/Clouds_04.png";
import tilemapSrc from "@/imports/Tilemap_color1.png";
import batFlySrc from "@/imports/fly.png";
import batAttackSrc from "@/imports/attack.png";
import batFlyToFallSrc from "@/imports/fly-to-fall.png";
import batFallSrc from "@/imports/fall.png";
import batHurtSrc from "@/imports/hurt.png";
import batDeathSrc from "@/imports/death.png";
import ratIdleSrc from "@/imports/rat-idle.png";
import ratRunSrc from "@/imports/rat-run.png";
import ratAtkSrc from "@/imports/rat-attack.png";
import ratDeathSrc from "@/imports/rat-death.png";
import ratHurtSrc from "@/imports/rat-hurt.png";
import mimicIdleSrc from "@/imports/mimic-idle.png";
import mimicWalkSrc from "@/imports/mimic-walk.png";
import mimicAttackSrc from "@/imports/mimic-attack-1.png";
import mimicDeathSrc from "@/imports/mimic-death.png";
import mimicHurtSrc from "@/imports/mimic-hurt.png";
import slimeIdleSrc from "@/imports/slime-idle.png";
import slimeWalkSrc from "@/imports/slime-walk.png";
import slimeAttackSrc from "@/imports/slime-attack.png";
import slimeDeathSrc from "@/imports/slime-death.png";
import slimeHurtSrc from "@/imports/slime-hurt.png";

// ─── Constants ────────────────────────────────────────────────────────────────
const CW = 800;
const CH = 450;
const GRAVITY = 0.55;
const JUMP_FORCE = -13;
const PLAYER_SPEED = 4.5;
const MAP_W = 6400;
const GROUND_Y = CH - 60;

// ─── Types ────────────────────────────────────────────────────────────────────
export type WeaponType = "none" | "archer" | "warrior" | "wizard";
type AnimState = "idle" | "run" | "shoot" | "attack1" | "attack2" | "guard" | "jump" | "fall";
type MonsterAnimState = "idle" | "run" | "attack" | "hurt" | "death";
type MonsterType = "rat" | "bat" | "slime" | "mimic";

interface SpriteImages { [key: string]: HTMLImageElement }
interface PlayerSpriteMeta {
  frameW: number; frameH: number; row: number; colOffset?: number;
  sourceX?: number; sourceY?: number; strideX?: number;
  drawW: number; drawH: number; footOffset: number;
  framesPerRow?: number;
  rowStrideY?: number;
}

interface Player {
  x: number; y: number; vx: number; vy: number;
  onGround: boolean; facingRight: boolean;
  hasWeapon: boolean; weaponTimer: number; weaponType: WeaponType;
  health: number; invincible: number;
  w: number; h: number; crouching: boolean;
  attackCooldown: number;
  // Sprite animation state
  animState: AnimState;
  animFrame: number;
  animFrameTimer: number;
  isOneShot: boolean;     // true while attack/shoot plays (one-shot anim)
  attackVariant: number;  // 0=attack1, 1=attack2 — alternates each warrior hit
}

interface Monster {
  id: number; x: number; y: number; vx: number;
  speed: number; intelligence: number; damage: number;
  hp: number; maxHp: number;
  alive: boolean; dying: boolean; dir: number; w: number; h: number;
  groundY: number; buffed: boolean; buffCount: number;
  range: number; patrolCenter: number; hitFlash: number;
  aggroed: boolean; aggroTimer: number;
  monsterType: MonsterType;
  animState: MonsterAnimState; animFrame: number; animFrameTimer: number;
}

interface MathBlock {
  id: number; x: number; y: number; monsterId: number;
  active: boolean; hit: boolean; floatBase: number;
}

interface HeartPickup {
  id: number; x: number; y: number; active: boolean; phase: number;
}

interface Bullet {
  id: number; x: number; y: number; vx: number; vy: number;
  type: "arrow" | "spell";
}

interface Particle {
  id: number; x: number; y: number; vx: number; vy: number;
  life: number; maxLife: number; color: string; size: number;
  useGravity: boolean;
}

interface ShootingStar {
  id: number; x: number; y: number; vx: number; vy: number;
  life: number; maxLife: number;
}

interface Platform { x: number; y: number; w: number; h: number; }
interface QuizQuestion { question: string; options: string[]; correctIndex: number; }
interface QuizState {
  active: boolean; question: QuizQuestion | null;
  monsterId: number | null; blockId: number | null; difficulty: number;
}

// ─── Sprite animation config ──────────────────────────────────────────────────
// tickRate = game-loop ticks per animation frame (60fps base)
const ANIM_CFG: Record<WeaponType, Partial<Record<AnimState, { frames: number; tickRate: number }>>> = {
  none: {
    idle: { frames: 6, tickRate: 8 },
    run: { frames: 8, tickRate: 5 },
    jump: { frames: 6, tickRate: 6 },
    fall: { frames: 6, tickRate: 6 },
    guard: { frames: 6, tickRate: 8 },
  },
  archer: {
    idle: { frames: 6, tickRate: 7 },
    run: { frames: 4, tickRate: 5 },
    shoot: { frames: 8, tickRate: 4 },
    jump: { frames: 6, tickRate: 7 },
    fall: { frames: 6, tickRate: 7 },
  },
  warrior: {
    idle: { frames: 8, tickRate: 7 },
    run: { frames: 10, tickRate: 4 },
    attack1: { frames: 6, tickRate: 4 },
    attack2: { frames: 6, tickRate: 4 },
    guard: { frames: 5, tickRate: 7 },
    jump: { frames: 8, tickRate: 7 },
    fall: { frames: 8, tickRate: 7 },
  },
  wizard: {
    idle: { frames: 8, tickRate: 6 },
    run: { frames: 8, tickRate: 6 },
    shoot: { frames: 8, tickRate: 5 },
    jump: { frames: 1, tickRate: 10 },
    fall: { frames: 1, tickRate: 10 },
  },
};

// Which key in SpriteImages to use per (weapon, animState)
const SPRITE_KEY: Record<WeaponType, Partial<Record<AnimState, string>>> = {
  none: {
    idle: "heroNoWeaponIdle",
    run: "heroNoWeaponRun",
    jump: "heroNoWeaponJump",
    fall: "heroNoWeaponFall",
    guard: "heroNoWeaponIdle",
  },
  archer: {
    idle: "archerIdle",
    run: "archerRun",
    shoot: "archerShoot",
    jump: "archerIdle",
    fall: "archerIdle",
  },
  warrior: {
    idle: "heroKnight",
    run: "heroKnight",
    attack1: "heroKnight",
    attack2: "heroKnight",
    guard: "heroKnightBlock",
    jump: "heroKnight",
    fall: "heroKnight",
  },
  wizard: {
    idle: "wizardIdle",
    run: "wizardIdle",
    shoot: "wizardAttack",
    jump: "wizardJump",
    fall: "wizardJump",
    guard: "wizardIdle",
  },
};

const PLAYER_SPRITE_META: Record<WeaponType, Partial<Record<AnimState, PlayerSpriteMeta>>> = {
  none: {
    idle: { frameW: 170, frameH: 461, row: 0, sourceX: 0, sourceY: 40, strideX: 170, drawW: 72, drawH: 90, footOffset: 0 },
    run: { frameW: 256, frameH: 359, row: 0, sourceX: 0, sourceY: 87, strideX: 256, drawW: 72, drawH: 90, footOffset: 0, framesPerRow: 4, rowStrideY: 512 },
    jump: { frameW: 170, frameH: 452, row: 0, sourceX: 0, sourceY: 230, strideX: 170, drawW: 72, drawH: 90, footOffset: 0 },
    fall: { frameW: 170, frameH: 246, row: 0, sourceX: 0, sourceY: 389, strideX: 170, drawW: 72, drawH: 90, footOffset: 0 },
    guard: { frameW: 170, frameH: 461, row: 0, sourceX: 0, sourceY: 40, strideX: 170, drawW: 72, drawH: 90, footOffset: 0 },
  },
  archer: {
    idle: { frameW: 192, frameH: 192, row: 0, drawW: 80, drawH: 80, footOffset: 8 },
    run: { frameW: 192, frameH: 192, row: 0, drawW: 80, drawH: 80, footOffset: 8 },
    shoot: { frameW: 192, frameH: 192, row: 0, drawW: 80, drawH: 80, footOffset: 8 },
    jump: { frameW: 192, frameH: 192, row: 0, drawW: 80, drawH: 80, footOffset: 8 },
    fall: { frameW: 192, frameH: 192, row: 0, drawW: 80, drawH: 80, footOffset: 8 },
  },
  warrior: {
    idle: { frameW: 100, frameH: 55, row: 0, drawW: 132, drawH: 73, footOffset: 9 },
    run: { frameW: 100, frameH: 55, row: 1, drawW: 132, drawH: 73, footOffset: 9 },
    attack1: { frameW: 100, frameH: 55, row: 2, drawW: 142, drawH: 78, footOffset: 9 },
    attack2: { frameW: 100, frameH: 55, row: 3, drawW: 142, drawH: 78, footOffset: 9 },
    guard: { frameW: 100, frameH: 55, row: 0, drawW: 132, drawH: 73, footOffset: 9 },
    jump: { frameW: 100, frameH: 55, row: 0, drawW: 132, drawH: 73, footOffset: 9 },
    fall: { frameW: 100, frameH: 55, row: 0, drawW: 132, drawH: 73, footOffset: 9 },
  },
  wizard: {
    idle: { frameW: 128, frameH: 128, row: 0, drawW: 160, drawH: 160, footOffset: 52 },
    run: { frameW: 128, frameH: 128, row: 0, drawW: 160, drawH: 160, footOffset: 52 },
    shoot: { frameW: 128, frameH: 128, row: 0, drawW: 160, drawH: 160, footOffset: 52 },
    jump: { frameW: 250, frameH: 250, row: 0, drawW: 312, drawH: 312, footOffset: 104, colOffset: 0 },
    fall: { frameW: 250, frameH: 250, row: 0, drawW: 312, drawH: 312, footOffset: 104, colOffset: 1 },
    guard: { frameW: 128, frameH: 128, row: 0, drawW: 160, drawH: 160, footOffset: 52 },
  },
};

const WEAPON_META: Record<Exclude<WeaponType, "none">, { label: string; color: string; cooldown: number }> = {
  archer: { label: "CUNG THỦ  🏹", color: "#a5d6a7", cooldown: 36 },
  warrior: { label: "CHIẾN BINH ⚔️", color: "#ffd54f", cooldown: 20 },
  wizard: { label: "PHÙ THỦY 🔮", color: "#e040fb", cooldown: 24 },
};

// ─── Public API ───────────────────────────────────────────────────────────────
/** Randomly select a weapon class on correct answer. */
export function getRandomWeapon(): Exclude<WeaponType, "none"> {
  const r = Math.random();
  if (r < 0.33) return "archer";
  if (r < 0.66) return "warrior";
  return "wizard";
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function rnd(min: number, max: number) { return Math.floor(Math.random() * (max - min + 1)) + min; }
function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = rnd(0, i);[a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function makeOptions(ans: number, spread = 5): string[] {
  const s = new Set<number>(); let safety = 0;
  while (s.size < 3 && ++safety < 60) { const v = ans + rnd(-spread, spread); if (v !== ans && v >= 0) s.add(v); }
  return shuffle([ans, ...[...s]]).map(String);
}

function generateQuestion(difficulty: number): QuizQuestion {
  if (difficulty === 1) {
    const op = rnd(0, 1) ? "+" : "-";
    const a = rnd(8, 25), b = rnd(1, op === "-" ? a : 15);
    const ans = op === "+" ? a + b : a - b;
    const opts = makeOptions(ans, 4);
    return { question: `${a} ${op} ${b} = ?`, options: opts, correctIndex: opts.indexOf(String(ans)) };
  }
  if (difficulty === 2) {
    if (rnd(0, 1)) {
      const a = rnd(2, 9), b = rnd(2, 9), ans = a * b;
      const opts = makeOptions(ans, 6);
      return { question: `${a} × ${b} = ?`, options: opts, correctIndex: opts.indexOf(String(ans)) };
    }
    const b = rnd(2, 9), ans = rnd(2, 9), a = b * ans;
    const opts = makeOptions(ans, 3);
    return { question: `${a} ÷ ${b} = ?`, options: opts, correctIndex: opts.indexOf(String(ans)) };
  }
  if (difficulty === 3) {
    const t = rnd(0, 2);
    if (t === 0) { const x = rnd(4, 15), a = rnd(5, 20), b = x + a; const opts = makeOptions(x, 3); return { question: `x + ${a} = ${b}\nx = ?`, options: opts, correctIndex: opts.indexOf(String(x)) }; }
    if (t === 1) { const base = rnd(2, 5), exp = rnd(2, 3), ans = Math.pow(base, exp); const opts = makeOptions(ans, 5); return { question: `${base}^${exp} = ?`, options: opts, correctIndex: opts.indexOf(String(ans)) }; }
    const a = rnd(2, 7), b = rnd(2, 7), c = rnd(1, 9), ans = a * b + c; const opts = makeOptions(ans, 5);
    return { question: `${a} × ${b} + ${c} = ?`, options: opts, correctIndex: opts.indexOf(String(ans)) };
  }
  const t = rnd(0, 2);
  if (t === 0) { const a = rnd(3, 8), b = rnd(3, 8), c = rnd(1, 5), ans = a * b - c; const opts = makeOptions(ans, 6); return { question: `${a} × ${b} − ${c} = ?`, options: opts, correctIndex: opts.indexOf(String(ans)) }; }
  if (t === 1) { const x = rnd(3, 12), a = rnd(2, 5), b = rnd(1, 20), lhs = a * x + b; const opts = makeOptions(x, 4); return { question: `${a}x + ${b} = ${lhs}\nx = ?`, options: opts, correctIndex: opts.indexOf(String(x)) }; }
  const c = rnd(5, 15), a = rnd(3, 10), b = rnd(3, 10), total = a + b + c; const opts = makeOptions(c, 4);
  return { question: `${a} + ${b} + ? = ${total}\n? = ?`, options: opts, correctIndex: opts.indexOf(String(c)) };
}

// ─── Level design — Dungeon layout ───────────────────────────────────────────
const PLATFORMS: Platform[] = [
  // === Main dungeon floor ===
  { x: 0, y: GROUND_Y, w: MAP_W, h: 60 },

  // === Chamber 1: Entry Hall ===
  { x: 260, y: GROUND_Y - 115, w: 210, h: 22 },
  { x: 560, y: GROUND_Y - 200, w: 155, h: 22 },
  { x: 810, y: GROUND_Y - 130, w: 190, h: 22 },

  // === Chamber 2: The Descent ===
  { x: 1080, y: GROUND_Y - 82, w: 210, h: 22 },
  { x: 1370, y: GROUND_Y - 168, w: 165, h: 22 },
  { x: 1640, y: GROUND_Y - 245, w: 150, h: 22 }, // high ledge
  { x: 1880, y: GROUND_Y - 118, w: 225, h: 22 },

  // === Chamber 3: The Crypt ===
  { x: 2200, y: GROUND_Y - 175, w: 165, h: 22 },
  { x: 2480, y: GROUND_Y - 92, w: 270, h: 22 }, // wide ledge
  { x: 2840, y: GROUND_Y - 208, w: 155, h: 22 },
  { x: 3120, y: GROUND_Y - 138, w: 205, h: 22 },

  // === Long Corridor ===
  { x: 3420, y: GROUND_Y - 78, w: 330, h: 22 }, // low walkway
  { x: 3840, y: GROUND_Y - 215, w: 245, h: 22 }, // high path
  { x: 4185, y: GROUND_Y - 132, w: 205, h: 22 },

  // === Chamber 4: The Abyss ===
  { x: 4485, y: GROUND_Y - 178, w: 185, h: 22 },
  { x: 4775, y: GROUND_Y - 98, w: 165, h: 22 },
  { x: 5040, y: GROUND_Y - 215, w: 205, h: 22 },

  // === Throne Room Approach ===
  { x: 5340, y: GROUND_Y - 142, w: 310, h: 22 },
  { x: 5755, y: GROUND_Y - 192, w: 255, h: 22 },
  { x: 6080, y: GROUND_Y - 88, w: 320, h: 22 }, // throne platform
];

// groundY = monster top Y = platform.y - monster.h (monster.h = 36)
const MONSTER_DEFS = [
  { id: 0, x: 600, groundY: GROUND_Y - 36, speed: 1.0, range: 200 }, // ground
  { id: 1, x: 1160, groundY: GROUND_Y - 82 - 36, speed: 1.1, range: 180 }, // platform y-82
  { id: 2, x: 1950, groundY: GROUND_Y - 36, speed: 1.2, range: 230 }, // ground
  { id: 3, x: 2620, groundY: GROUND_Y - 92 - 36, speed: 1.4, range: 220 }, // platform y-92
  { id: 4, x: 3230, groundY: GROUND_Y - 36, speed: 1.5, range: 250 }, // ground
  { id: 5, x: 3950, groundY: GROUND_Y - 215 - 36, speed: 1.6, range: 215 }, // high platform y-215
  { id: 6, x: 4840, groundY: GROUND_Y - 98 - 36, speed: 1.8, range: 145 }, // platform y-98
  { id: 7, x: 5480, groundY: GROUND_Y - 142 - 36, speed: 2.0, range: 265 }, // throne approach
];

const RAT_FRAME_SZ = 32;
// Bat sprite config — all frames 87×87
const BAT_FRAME_SZ = 87;
const BAT_DRAW_W = 80;
const BAT_DRAW_H = 80;
const RAT_DRAW_W = 72;   // 2.25x scale
const RAT_DRAW_H = 72;
const MIMIC_FRAME_SZ = 146;
const MIMIC_DRAW_W = 116;
const MIMIC_DRAW_H = 116;
const SLIME_FRAME_SZ = 156;
const SLIME_DRAW_W = 96;
const SLIME_DRAW_H = 96;

const RAT_ANIM: Record<MonsterAnimState, { key: string; frames: number; tickRate: number; loop: boolean }> = {
  idle: { key: "ratIdle", frames: 6, tickRate: 9, loop: true },
  run: { key: "ratRun", frames: 6, tickRate: 5, loop: true },
  attack: { key: "ratAtk", frames: 6, tickRate: 5, loop: false },
  hurt: { key: "ratHurt", frames: 1, tickRate: 15, loop: false },
  death: { key: "ratDeath", frames: 6, tickRate: 7, loop: false },
};

const MIMIC_ANIM: Record<MonsterAnimState, { key: string; frames: number; tickRate: number; loop: boolean }> = {
  idle: { key: "mimicIdle", frames: 9, tickRate: 7, loop: true },
  run: { key: "mimicWalk", frames: 6, tickRate: 6, loop: true },
  attack: { key: "mimicAttack", frames: 14, tickRate: 4, loop: false },
  hurt: { key: "mimicHurt", frames: 3, tickRate: 7, loop: false },
  death: { key: "mimicDeath", frames: 6, tickRate: 8, loop: false },
};

const SLIME_ANIM: Record<MonsterAnimState, { key: string; frames: number; tickRate: number; loop: boolean }> = {
  idle: { key: "slimeIdle", frames: 14, tickRate: 7, loop: true },
  run: { key: "slimeWalk", frames: 6, tickRate: 6, loop: true },
  attack: { key: "slimeAttack", frames: 19, tickRate: 4, loop: false },
  hurt: { key: "slimeHurt", frames: 3, tickRate: 7, loop: false },
  death: { key: "slimeDeath", frames: 11, tickRate: 7, loop: false },
};

// ─── Cloud positions (world x, screen y, parallax speed, scale, image key) ───
interface CloudDef { wx: number; sy: number; spd: number; sc: number; alpha: number; key: string; }
const CLOUD_DEFS: CloudDef[] = [
  { wx: 200, sy: 40, spd: 0.18, sc: 1.1, alpha: 0.72, key: "cloud01" },
  { wx: 900, sy: 80, spd: 0.25, sc: 0.7, alpha: 0.60, key: "cloud04" },
  { wx: 1500, sy: 30, spd: 0.20, sc: 0.85, alpha: 0.65, key: "cloud03" },
  { wx: 2100, sy: 65, spd: 0.15, sc: 1.0, alpha: 0.70, key: "cloud01" },
  { wx: 2800, sy: 45, spd: 0.28, sc: 0.65, alpha: 0.55, key: "cloud04" },
  { wx: 3400, sy: 25, spd: 0.22, sc: 0.9, alpha: 0.68, key: "cloud03" },
  { wx: 4000, sy: 70, spd: 0.17, sc: 1.05, alpha: 0.72, key: "cloud01" },
  { wx: 4700, sy: 50, spd: 0.26, sc: 0.75, alpha: 0.60, key: "cloud03" },
  { wx: 5300, sy: 35, spd: 0.20, sc: 0.88, alpha: 0.65, key: "cloud04" },
  { wx: 5900, sy: 60, spd: 0.18, sc: 1.0, alpha: 0.70, key: "cloud01" },
];

// ─── Rock decoration positions (world coords, drawn above ground) ─────────────
interface RockDef { wx: number; wy: number; key: string; sc: number; flip: boolean; }
const ROCK_DEFS: RockDef[] = [
  // Ground level rocks
  { wx: 180, wy: GROUND_Y - 26, key: "rock3", sc: 0.8, flip: false },
  { wx: 480, wy: GROUND_Y - 22, key: "rock1", sc: 0.7, flip: true },
  { wx: 680, wy: GROUND_Y - 28, key: "rock2", sc: 0.9, flip: false },
  { wx: 1050, wy: GROUND_Y - 24, key: "rock4", sc: 0.85, flip: true },
  { wx: 1420, wy: GROUND_Y - 22, key: "rock1", sc: 0.7, flip: false },
  { wx: 1680, wy: GROUND_Y - 26, key: "rock3", sc: 0.8, flip: true },
  { wx: 2100, wy: GROUND_Y - 30, key: "rock2", sc: 1.0, flip: false },
  { wx: 2550, wy: GROUND_Y - 24, key: "rock4", sc: 0.75, flip: true },
  { wx: 2900, wy: GROUND_Y - 26, key: "rock1", sc: 0.85, flip: false },
  { wx: 3300, wy: GROUND_Y - 22, key: "rock3", sc: 0.7, flip: true },
  { wx: 3650, wy: GROUND_Y - 28, key: "rock2", sc: 0.9, flip: false },
  { wx: 4050, wy: GROUND_Y - 24, key: "rock4", sc: 0.8, flip: true },
  { wx: 4450, wy: GROUND_Y - 26, key: "rock1", sc: 0.75, flip: false },
  { wx: 4900, wy: GROUND_Y - 22, key: "rock3", sc: 0.85, flip: true },
  { wx: 5200, wy: GROUND_Y - 30, key: "rock2", sc: 1.0, flip: false },
  { wx: 5700, wy: GROUND_Y - 24, key: "rock4", sc: 0.8, flip: true },
  { wx: 6100, wy: GROUND_Y - 26, key: "rock1", sc: 0.9, flip: false },
];

// ─── Dungeon decoration data ──────────────────────────────────────────────────
// Stalactites: [worldX, length, baseWidth]
const STALACTITE_DEFS: [number, number, number][] = [
  [80, 50, 13], [230, 32, 9], [420, 68, 15], [590, 40, 10], [750, 55, 13], [920, 28, 8],
  [1100, 62, 14], [1280, 38, 10], [1460, 50, 12], [1650, 34, 9], [1830, 72, 16], [2010, 42, 11],
  [2200, 30, 8], [2380, 58, 13], [2560, 44, 11], [2740, 66, 15], [2930, 36, 9], [3110, 52, 12],
  [3290, 40, 10], [3470, 70, 15], [3660, 28, 8], [3840, 55, 13], [4020, 45, 11], [4200, 60, 14],
  [4400, 35, 9], [4580, 65, 14], [4770, 42, 10], [4960, 50, 12], [5150, 32, 9], [5340, 68, 15],
  [5530, 44, 11], [5720, 56, 13], [5910, 38, 10], [6100, 72, 16], [6280, 48, 12],
];

// Torch world X positions (along the dungeon walls)
const TORCH_WXS = [
  160, 480, 760, 1060, 1380, 1660, 1940, 2240, 2530, 2820,
  3130, 3450, 3760, 4060, 4380, 4660, 4960, 5260, 5560, 5850, 6160,
];

// Size per monster type
const MTYPE_SIZE: Record<MonsterType, [number, number]> = {
  rat: [36, 36],
  bat: [52, 38], // wider wingspan hitbox
  slime: [38, 30],
  mimic: [42, 40],
};

function makeMonstersAndBlocks() {
  const TYPE_POOL: MonsterType[] = ["rat", "bat", "slime", "mimic", "rat", "bat", "slime", "mimic"];
  const types = shuffle([...TYPE_POOL]) as MonsterType[];

  const monsters: Monster[] = MONSTER_DEFS.map((d, i) => {
    const mt = types[i] ?? "rat";
    const [mw, mh] = MTYPE_SIZE[mt];
    return {
      ...d, y: d.groundY, vx: d.speed, dir: 1,
      intelligence: 1, damage: 1, hp: 3, maxHp: 3, alive: true, dying: false,
      w: mw, h: mh,
      buffed: false, buffCount: 0, patrolCenter: d.x, hitFlash: 0,
      aggroed: false, aggroTimer: 0,
      monsterType: mt,
      animState: "run" as MonsterAnimState, animFrame: 0, animFrameTimer: 0,
    };
  });
  const blocks: MathBlock[] = MONSTER_DEFS.map(d => ({
    id: d.id, x: d.x, y: d.groundY - 52, monsterId: d.id,   // float at monster head level
    active: true, hit: false, floatBase: Math.random() * Math.PI * 2,
  }));
  return { monsters, blocks };
}

function makeHeartPickup(): HeartPickup {
  const platform = PLATFORMS[rnd(1, PLATFORMS.length - 1)] ?? PLATFORMS[0];
  const x = rnd(Math.ceil(platform.x + 30), Math.floor(platform.x + platform.w - 30));
  return {
    id: 1,
    x,
    y: platform.y - 30,
    active: true,
    phase: Math.random() * Math.PI * 2,
  };
}

// ─── Particle helpers ─────────────────────────────────────────────────────────
let _pid = 0;
function spawnParticles(arr: Particle[], cx: number, cy: number, count: number, color: string, spread: number, speedMul = 1, useGravity = true) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const spd = (Math.random() * spread + 1) * speedMul;
    arr.push({
      id: _pid++, x: cx, y: cy, vx: Math.cos(angle) * spd, vy: Math.sin(angle) * spd,
      life: 1, maxLife: 0.55 + Math.random() * 0.55, color, size: 2 + Math.random() * 4, useGravity
    });
  }
}
function spawnSlash(arr: Particle[], cx: number, cy: number, facingRight: boolean, color: string) {
  const dir = facingRight ? 1 : -1;
  for (let i = 0; i < 16; i++) {
    const a = (facingRight ? -0.5 : Math.PI + 0.5) + (Math.random() - 0.5) * 1.2;
    const spd = 5 + Math.random() * 7;
    arr.push({
      id: _pid++, x: cx + dir * 16, y: cy, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd - 2,
      life: 1, maxLife: 0.3 + Math.random() * 0.2, color, size: 3 + Math.random() * 5, useGravity: false
    });
  }
}

function monsterHitColor(type: MonsterType) {
  if (type === "bat") return "#5a0808";
  if (type === "slime") return "#4caf20";
  if (type === "mimic") return "#9b6f86";
  return "#ef5350";
}

function applyMonsterHit(m: Monster) {
  if (!m.alive || m.dying) return false;
  m.hp = Math.max(0, m.hp - 1);
  m.hitFlash = 10;
  m.animState = m.hp <= 0 ? "death" : "hurt";
  m.animFrame = 0;
  m.animFrameTimer = 0;
  if (m.hp <= 0) {
    m.dying = true;
    return true;
  }
  return false;
}

// ─── Canvas drawing functions ─────────────────────────────────────────────────

/** Rich dungeon cave background — layered stone, arches, torches, mist */
function drawBackground(
  ctx: CanvasRenderingContext2D, camX: number, t: number,
  _stars: ShootingStar[], _sprites: SpriteImages
) {
  // ── 1. Void base ─────────────────────────────────────────────────────────
  ctx.fillStyle = "#04020a";
  ctx.fillRect(0, 0, CW, CH);

  // ── 2. Far cave wall brickwork (parallax 0.06x) ──────────────────────────
  const farOff = -((camX * 0.06) % CW);
  for (let rep = -1; rep < 3; rep++) {
    const ox = farOff + rep * CW;
    for (let row = 0; row < Math.ceil(CH / 44); row++) {
      for (let col = -1; col < Math.ceil(CW / 88) + 1; col++) {
        const rOff = (row % 2) * 44;
        const bx = ox + col * 88 + rOff;
        const by = row * 44;
        const h32 = (Math.imul(row * 17 + col, 1664525)) >>> 0;
        const shade = h32 % 3;
        ctx.fillStyle = shade === 0 ? "#100c18" : shade === 1 ? "#0e0a14" : "#130f1c";
        ctx.fillRect(bx + 1, by + 1, 86, 42);
        // Faint highlight top edge
        ctx.fillStyle = "rgba(70,55,90,0.18)";
        ctx.fillRect(bx + 1, by + 1, 86, 2);
        // Mortar
        ctx.fillStyle = "#06040c";
        ctx.fillRect(bx, by, 88, 1);
        ctx.fillRect(bx, by, 1, 44);
        // Rare crack on far wall
        if (h32 % 12 === 0) {
          ctx.strokeStyle = "rgba(0,0,0,0.5)"; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(bx + 20, by + 10); ctx.lineTo(bx + 50, by + 34); ctx.stroke();
        }
      }
    }
  }

  // ── 3. Mid depth — stone column shadows (parallax 0.16x) ─────────────────
  const colOff = -((camX * 0.16) % 300);
  for (let i = -1; i < 4; i++) {
    const cx2 = colOff + i * 300;
    // Wide shadow blur behind column
    ctx.fillStyle = "rgba(0,0,0,0.5)";
    ctx.fillRect(cx2 + 10, 0, 60, CH);
    // Column face
    const cg = ctx.createLinearGradient(cx2, 0, cx2 + 72, 0);
    cg.addColorStop(0, "#120e1c");
    cg.addColorStop(0.2, "#1e1630");
    cg.addColorStop(0.45, "#281e3a");
    cg.addColorStop(0.7, "#1a1228");
    cg.addColorStop(1, "#0e0a18");
    ctx.fillStyle = cg; ctx.fillRect(cx2, 0, 72, CH);
    // Column edge highlights
    ctx.fillStyle = "rgba(80,60,110,0.35)";
    ctx.fillRect(cx2 + 5, 0, 3, CH);
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.fillRect(cx2 + 64, 0, 3, CH);
    // Block mortar on column
    for (let by = 55; by < CH; by += 75) {
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.fillRect(cx2, by, 72, 2);
    }
    // Column capital (top decoration)
    ctx.fillStyle = "#1c1430";
    ctx.fillRect(cx2 - 6, 0, 84, 22);
    ctx.fillStyle = "rgba(100,80,140,0.3)";
    ctx.fillRect(cx2 - 6, 18, 84, 4);
    // Column base
    ctx.fillStyle = "#1c1430";
    ctx.fillRect(cx2 - 4, CH - 62, 80, 12);
  }

  // ── 4. Dungeon arch facades (parallax 0.30x) ─────────────────────────────
  const archOff = -((camX * 0.30) % 500);
  for (let i = -1; i < 3; i++) {
    const ax = archOff + i * 500 + 60;
    // Arch fill
    const ag = ctx.createLinearGradient(ax, 0, ax + 200, 0);
    ag.addColorStop(0, "#14102a");
    ag.addColorStop(0.5, "#1c1838");
    ag.addColorStop(1, "#14102a");
    ctx.fillStyle = ag;
    ctx.beginPath();
    ctx.moveTo(ax, CH - 60);
    ctx.lineTo(ax, 80);
    ctx.bezierCurveTo(ax, 10, ax + 200, 10, ax + 200, 80);
    ctx.lineTo(ax + 200, CH - 60);
    ctx.closePath(); ctx.fill();
    // Arch border (stone rim)
    ctx.strokeStyle = "#2e2450"; ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(ax, CH - 60);
    ctx.lineTo(ax, 80);
    ctx.bezierCurveTo(ax, 10, ax + 200, 10, ax + 200, 80);
    ctx.lineTo(ax + 200, CH - 60);
    ctx.stroke();
    // Keystone
    ctx.fillStyle = "#241e40";
    ctx.fillRect(ax + 90, 0, 20, 30);
    ctx.fillStyle = "rgba(100,80,150,0.25)";
    ctx.fillRect(ax + 92, 0, 16, 3);
  }

  // ── 5. Warm torch light pools on walls ───────────────────────────────────
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  TORCH_WXS.forEach(wx => {
    const sx = wx - camX;
    if (sx < -150 || sx > CW + 150) return;
    
    // Multi-frequency organic pulse wave
    const flicker = Math.sin(t / 110 + wx * 0.08) * 0.08
                  + Math.sin(t / 45 + wx * 0.15) * 0.04
                  + Math.sin(t / 15) * 0.02;
    const baseRadius = 120 + flicker * 20;

    // Ground torch glow: hot inner core + wide soft ambient wash shifted upwards
    const gY = GROUND_Y - 50;
    const innerGradG = ctx.createRadialGradient(sx, gY, 0, sx, gY, baseRadius * 0.35);
    innerGradG.addColorStop(0, `rgba(255, 180, 50, ${0.25 + flicker})`);
    innerGradG.addColorStop(0.5, `rgba(255, 90, 10, ${0.11 + flicker * 0.5})`);
    innerGradG.addColorStop(1, "transparent");
    ctx.fillStyle = innerGradG;
    ctx.beginPath(); ctx.arc(sx, gY, baseRadius * 0.35, 0, Math.PI * 2); ctx.fill();

    const ambientGradG = ctx.createRadialGradient(sx, gY - 15, 5, sx, gY - 15, baseRadius);
    ambientGradG.addColorStop(0, `rgba(230, 80, 10, ${0.13 + flicker * 0.5})`);
    ambientGradG.addColorStop(0.5, `rgba(150, 40, 5, ${0.04 + flicker * 0.2})`);
    ambientGradG.addColorStop(1, "transparent");
    ctx.fillStyle = ambientGradG;
    ctx.beginPath(); ctx.arc(sx, gY - 15, baseRadius, 0, Math.PI * 2); ctx.fill();

    // Ceiling torch glow
    const cY = 55;
    const innerGradC = ctx.createRadialGradient(sx, cY, 0, sx, cY, baseRadius * 0.3);
    innerGradC.addColorStop(0, `rgba(255, 180, 50, ${0.22 + flicker})`);
    innerGradC.addColorStop(0.5, `rgba(255, 90, 10, ${0.09 + flicker * 0.5})`);
    innerGradC.addColorStop(1, "transparent");
    ctx.fillStyle = innerGradC;
    ctx.beginPath(); ctx.arc(sx, cY, baseRadius * 0.3, 0, Math.PI * 2); ctx.fill();

    const ambientGradC = ctx.createRadialGradient(sx, cY + 10, 5, sx, cY + 10, baseRadius * 0.85);
    ambientGradC.addColorStop(0, `rgba(230, 80, 10, ${0.11 + flicker * 0.4})`);
    ambientGradC.addColorStop(0.5, `rgba(150, 40, 5, ${0.03 + flicker * 0.2})`);
    ambientGradC.addColorStop(1, "transparent");
    ctx.fillStyle = ambientGradC;
    ctx.beginPath(); ctx.arc(sx, cY + 10, baseRadius * 0.85, 0, Math.PI * 2); ctx.fill();
  });
  ctx.restore();

  // ── 6. Animated wall runes / glowing cracks ──────────────────────────────
  const runePositions = [320, 740, 1120, 1560, 2000, 2450, 2900, 3400, 3900, 4350, 4800, 5300, 5760, 6200];
  runePositions.forEach(wx => {
    const sx = wx - camX;
    if (sx < -60 || sx > CW + 60) return;
    const pulse = 0.4 + 0.35 * Math.sin(t / 600 + wx * 0.05);
    const ry = 120 + (Math.imul(wx, 1664525) >>> 0) % 180;
    ctx.save();
    ctx.shadowColor = "#8040ff"; ctx.shadowBlur = 12 * pulse;
    ctx.strokeStyle = `rgba(140,80,255,${pulse * 0.7})`; ctx.lineWidth = 1.5;
    // Simple rune zigzag
    ctx.beginPath();
    ctx.moveTo(sx - 8, ry);
    ctx.lineTo(sx + 4, ry + 12);
    ctx.lineTo(sx - 4, ry + 24);
    ctx.lineTo(sx + 8, ry + 36);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(sx - 5, ry + 8);
    ctx.lineTo(sx + 5, ry + 8);
    ctx.moveTo(sx - 5, ry + 28);
    ctx.lineTo(sx + 5, ry + 28);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.restore();
  });

  // ── 7. Torches — bracket + flame ─────────────────────────────────────────
  TORCH_WXS.forEach(wx => {
    const sx = wx - camX;
    if (sx < -40 || sx > CW + 40) return;
    
    // Multi-frequency flame size flicker
    const flicker = Math.sin(t / 85 + wx * 0.09) * 2.5
                  + Math.sin(t / 52 + wx * 0.17) * 1.2;

    const drawTorchAt = (wy: number, upsideDown: boolean) => {
      const dir = upsideDown ? -1 : 1;
      
      // 1. Ornate wrought-iron backplate
      ctx.fillStyle = "#16161b";
      ctx.fillRect(sx - 4, wy - 4 * dir, 8, 24 * dir);
      
      // Plate rivets and highlights
      ctx.fillStyle = "#3e3e4a";
      ctx.fillRect(sx - 2.5, wy - 2 * dir, 1.5, 1.5 * dir);  // top rivet
      ctx.fillRect(sx - 2.5, wy + 18 * dir, 1.5, 1.5 * dir); // bottom rivet
      ctx.fillStyle = "#272730";
      ctx.fillRect(sx + 3, wy - 4 * dir, 1, 24 * dir);      // vertical edge highlight
      
      // 2. Curved forged iron bracket arm (S-curve)
      ctx.strokeStyle = "#16161b";
      ctx.lineWidth = 3.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(sx, wy + 10 * dir);
      ctx.bezierCurveTo(sx - 12, wy + 12 * dir, sx - 8, wy + 22 * dir, sx, wy + 22 * dir);
      ctx.stroke();

      // Bracket arm highlight line
      ctx.strokeStyle = "#464654";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(sx - 2, wy + 11 * dir);
      ctx.bezierCurveTo(sx - 10, wy + 13 * dir, sx - 6, wy + 21 * dir, sx - 1, wy + 21 * dir);
      ctx.stroke();

      // 3. Wooden handle with leather wrapping
      // Handle base body
      const handleGrad = ctx.createLinearGradient(sx - 3, 0, sx + 3, 0);
      handleGrad.addColorStop(0, "#3a1d0d");
      handleGrad.addColorStop(0.5, "#61351b");
      handleGrad.addColorStop(1, "#231005");
      ctx.fillStyle = handleGrad;
      ctx.fillRect(sx - 3, wy + 10 * dir, 6, 14 * dir);

      // Handle wood grain subtle lines
      ctx.fillStyle = "#7c4929";
      ctx.fillRect(sx - 1, wy + 10 * dir, 1, 14 * dir);

      // Leather wrapping grip
      ctx.fillStyle = "#82502c"; // leather tan
      ctx.fillRect(sx - 3.5, wy + 13 * dir, 7, 6 * dir);
      
      // Leather stitching lines
      ctx.strokeStyle = "#381a07";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sx - 3, wy + 13 * dir); ctx.lineTo(sx + 3, wy + 16 * dir);
      ctx.moveTo(sx + 3, wy + 15 * dir); ctx.lineTo(sx - 3, wy + 18 * dir);
      ctx.stroke();

      // 4. Cresset (metal cage bowl) with glowing coals inside
      const bTop = wy + 22 * dir;
      const bBottom = wy + 30 * dir;

      // Inner glowing hot cinders
      const coalGlow = ctx.createRadialGradient(sx, bTop + 2 * dir, 1, sx, bTop + 2 * dir, 6);
      coalGlow.addColorStop(0, "#ffeb99");
      coalGlow.addColorStop(0.45, "#ff6600");
      coalGlow.addColorStop(1, "#360e00");
      ctx.fillStyle = coalGlow;
      ctx.beginPath();
      ctx.arc(sx, bTop + 2 * dir, 6, 0, Math.PI * 2);
      ctx.fill();

      // Outer metal bowl cage structure
      ctx.fillStyle = "#1e1e24";
      ctx.beginPath();
      ctx.moveTo(sx - 8, bTop);
      ctx.lineTo(sx + 8, bTop);
      ctx.lineTo(sx + 4, bBottom);
      ctx.lineTo(sx - 4, bBottom);
      ctx.closePath();
      ctx.fill();

      // Metallic rim highlight
      ctx.fillStyle = "#555562";
      ctx.fillRect(sx - 8, bTop - (dir > 0 ? 1 : 0), 16, 1.2);

      // Vertical & horizontal cage bars (revealing coals underneath)
      ctx.strokeStyle = "#0b0b0e";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(sx - 4, bTop); ctx.lineTo(sx - 2, bBottom);
      ctx.moveTo(sx, bTop); ctx.lineTo(sx, bBottom);
      ctx.moveTo(sx + 4, bTop); ctx.lineTo(sx + 2, bBottom);
      ctx.moveTo(sx - 6, bTop + 4 * dir); ctx.lineTo(sx + 6, bTop + 4 * dir);
      ctx.stroke();

      // 5. Procedural Bezier-based multi-layered flame
      const fBase = bTop - 2 * dir;
      const baseH = 20 + flicker * 1.3;
      const sway = Math.sin(t / 110 + wx) * 3;

      // Outer red-orange flame glow with canvas shadow blur
      const outerGrad = ctx.createLinearGradient(sx, fBase, sx, fBase - baseH * dir);
      outerGrad.addColorStop(0, "rgba(225,55,0,0.85)");
      outerGrad.addColorStop(0.65, "rgba(255,100,0,0.45)");
      outerGrad.addColorStop(1, "rgba(255,0,0,0)");

      // Middle bright orange-yellow flame body
      const midGrad = ctx.createLinearGradient(sx, fBase, sx, fBase - baseH * 0.75 * dir);
      midGrad.addColorStop(0, "#ff8c00");
      midGrad.addColorStop(0.55, "#ffca28");
      midGrad.addColorStop(1, "rgba(255,202,40,0)");

      // Inner white-hot flame core
      const innerGrad = ctx.createLinearGradient(sx, fBase, sx, fBase - baseH * 0.45 * dir);
      innerGrad.addColorStop(0, "#fffde7");
      innerGrad.addColorStop(0.7, "#ffca28");
      innerGrad.addColorStop(1, "rgba(255,255,255,0)");

      // Hot blue/cyan base of the flame
      const blueGrad = ctx.createLinearGradient(sx, fBase, sx, fBase - 4 * dir);
      blueGrad.addColorStop(0, "rgba(0,90,255,0.75)");
      blueGrad.addColorStop(0.6, "rgba(0,190,255,0.25)");
      blueGrad.addColorStop(1, "rgba(0,0,255,0)");

      const drawFlameLayer = (
        w: number,
        h: number,
        flickerVal: number,
        swayOffset: number,
        colorGrad: CanvasGradient | string,
        alpha: number
      ) => {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = colorGrad;
        ctx.beginPath();
        const tipX = sx + swayOffset;
        const tipY = fBase - h * dir;
        ctx.moveTo(sx - w, fBase);
        ctx.bezierCurveTo(
          sx - w * 1.25 + flickerVal * 0.35 * dir, fBase - h * 0.4 * dir,
          sx - w * 0.5 + swayOffset, fBase - h * 0.7 * dir,
          tipX, tipY
        );
        ctx.bezierCurveTo(
          sx + w * 0.5 + swayOffset, fBase - h * 0.7 * dir,
          sx + w * 1.25 - flickerVal * 0.35 * dir, fBase - h * 0.4 * dir,
          sx + w, fBase
        );
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      };

      // Draw flame layers
      ctx.save();
      ctx.shadowColor = "#ff5500";
      ctx.shadowBlur = 12;
      drawFlameLayer(8.5, baseH, flicker, sway, outerGrad, 0.8);
      ctx.restore();

      drawFlameLayer(5.5, baseH * 0.75, flicker, sway * 0.8, midGrad, 0.9);
      drawFlameLayer(3.2, baseH * 0.45, flicker, sway * 0.5, innerGrad, 0.95);
      drawFlameLayer(5.5, 3.5, flicker, sway * 0.1, blueGrad, 0.85);

      // 6. Realistic rising ember sparks (always rise upwards)
      for (let s = 0; s < 5; s++) {
        const cycleTime = 1200;
        const phase = ((t + s * (cycleTime / 5) + wx * 17) % cycleTime) / cycleTime;
        const startY = fBase - (baseH * 0.75) * dir;
        const driftY = startY - phase * 38;
        const driftX = sx + sway * 0.8 + Math.sin(phase * 6 + s) * 5 + phase * 3;
        const size = (1 - phase) * 1.8;
        const opacity = (1 - phase) * 0.95;

        ctx.fillStyle = `rgba(255, ${150 + Math.floor((1 - phase) * 105)}, 50, ${opacity})`;
        ctx.beginPath();
        ctx.arc(driftX, driftY, size, 0, Math.PI * 2);
        ctx.fill();
      }

      // 7. Soft rising smoke puffs (always rise upwards)
      for (let s = 0; s < 3; s++) {
        const cycleTime = 1800;
        const phase = ((t + s * (cycleTime / 3) + wx * 29) % cycleTime) / cycleTime;
        const startY = fBase - baseH * dir;
        const driftY = startY - phase * 50;
        const driftX = sx + sway + Math.sin(phase * 4 + s * 2) * 8 + phase * 5;
        const size = 3 + phase * 9;
        const opacity = (0.5 * Math.sin(phase * Math.PI)) * 0.14;

        const smokeGrad = ctx.createRadialGradient(driftX, driftY, 0, driftX, driftY, size);
        smokeGrad.addColorStop(0, `rgba(110, 95, 115, ${opacity})`);
        smokeGrad.addColorStop(0.55, `rgba(80, 70, 90, ${opacity * 0.4})`);
        smokeGrad.addColorStop(1, "transparent");
        
        ctx.fillStyle = smokeGrad;
        ctx.beginPath();
        ctx.arc(driftX, driftY, size, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    drawTorchAt(GROUND_Y - 54, false);  // ground-level torch
    drawTorchAt(52, true);   // ceiling torch (upside-down)
  });

  // ── 8. Ceiling slab ──────────────────────────────────────────────────────
  const ceilG = ctx.createLinearGradient(0, 0, 0, 35);
  ceilG.addColorStop(0, "#03010a");
  ceilG.addColorStop(1, "transparent");
  ctx.fillStyle = ceilG; ctx.fillRect(0, 0, CW, 35);

  // Ceiling stone strip
  ctx.fillStyle = "#0c0818";
  ctx.fillRect(0, 0, CW, 8);
  for (let cx2 = -((camX * 0.4) % 80); cx2 < CW; cx2 += 80) {
    ctx.fillStyle = "#080614";
    ctx.fillRect(cx2, 0, 1, 8);
  }

  // ── 9. Ground mist ───────────────────────────────────────────────────────
  const mistG = ctx.createLinearGradient(0, CH - 90, 0, CH);
  mistG.addColorStop(0, "transparent");
  mistG.addColorStop(1, "rgba(40,8,60,0.65)");
  ctx.fillStyle = mistG; ctx.fillRect(0, CH - 90, CW, 90);

  // Flowing mist wisps
  for (let i = 0; i < 7; i++) {
    const phase = (t * 0.025 + i * 157) % (CW + 160);
    const mx = phase - 80;
    const mw = 80 + (i % 3) * 40;
    const mg = ctx.createRadialGradient(mx, CH - 18, 0, mx, CH - 18, mw);
    mg.addColorStop(0, `rgba(70,15,100,${0.18 + 0.06 * Math.sin(t / 700 + i)})`);
    mg.addColorStop(0.5, "rgba(50,8,70,0.07)");
    mg.addColorStop(1, "transparent");
    ctx.fillStyle = mg;
    ctx.fillRect(mx - mw, CH - mw - 18, mw * 2, mw + 18);
  }

  // ── 10. Vignette ─────────────────────────────────────────────────────────
  const vig = ctx.createRadialGradient(CW / 2, CH / 2, CH * 0.22, CW / 2, CH / 2, CH * 0.88);
  vig.addColorStop(0, "transparent");
  vig.addColorStop(1, "rgba(0,0,0,0.78)");
  ctx.fillStyle = vig; ctx.fillRect(0, 0, CW, CH);
}

/** Dungeon stone-brick tile — dark purple-gray with cracks, moss, glow veins */
function drawStoneTile(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  _camX: number
) {
  if (w <= 0 || h <= 0) return;
  const TILE = 22;

  // Mortar gap (near-black)
  ctx.fillStyle = "#090810";
  ctx.fillRect(x, y, w, h);

  for (let row = 0; ; row++) {
    const by = y + row * TILE;
    if (by >= y + h) break;
    const bh = Math.min(TILE - 3, y + h - by - 1);
    if (bh <= 0) continue;
    const rOff = (row % 2) * (TILE / 2);

    for (let col = -1; ; col++) {
      const bx = x + col * TILE + rOff;
      if (bx >= x + w) break;
      const cL = Math.max(bx + 1, x);
      const cR = Math.min(bx + TILE - 2, x + w);
      if (cR <= cL) continue;
      const bw = cR - cL;

      // Deterministic per-brick variation
      const h32 = Math.imul(row * 31 + col + 7, 2654435761) >>> 0;
      const v = h32 % 100;

      // Base colour — 4 dungeon stone shades
      const bases = ["#3a3050", "#342a48", "#3e3455", "#2e2840"];
      ctx.fillStyle = bases[v % 4];
      ctx.fillRect(cL, by + 1, bw, bh);

      // Moss stain on lower 30% of some bricks
      if (v < 22) {
        ctx.fillStyle = "rgba(14,28,8,0.55)";
        ctx.fillRect(cL + 2, by + bh - 5, bw - 4, 5);
      }

      // Blood / mineral stain on some bricks
      if (v > 85) {
        ctx.fillStyle = "rgba(60,10,10,0.35)";
        ctx.fillRect(cL + Math.floor(bw * 0.2), by + 2, Math.floor(bw * 0.6), Math.floor(bh * 0.5));
      }

      // Bevel top highlight
      ctx.fillStyle = "#564a72";
      ctx.fillRect(cL, by + 1, bw, 2);
      // Bevel left highlight
      ctx.fillStyle = "#4a4068";
      ctx.fillRect(cL, by + 1, 2, bh);
      // Bevel bottom shadow
      ctx.fillStyle = "#18141e";
      ctx.fillRect(cL, by + bh - 1, bw, 2);
      // Bevel right shadow
      ctx.fillStyle = "#1c1828";
      ctx.fillRect(cR - 2, by + 1, 2, bh);

      // Diagonal crack on some bricks
      if (v < 14) {
        ctx.strokeStyle = "#09080e";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cL + bw * 0.25, by + bh * 0.2);
        ctx.lineTo(cL + bw * 0.75, by + bh * 0.8);
        ctx.stroke();
      }
      // Glowing lava/magic crack (very rare)
      if (v < 4) {
        ctx.save();
        ctx.shadowColor = "#ff4400"; ctx.shadowBlur = 6;
        ctx.strokeStyle = "rgba(255,120,20,0.55)"; ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cL + 3, by + 3);
        ctx.lineTo(cR - 3, by + bh - 3);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  // Mortar grid lines
  ctx.fillStyle = "#090810";
  for (let row = 1; ; row++) {
    const my = y + row * TILE;
    if (my >= y + h) break;
    ctx.fillRect(x, my, w, 1);
  }
}

/** Dungeon platforms — dark stone body, cracked mossy top, no bright grass */
function drawPlatforms(ctx: CanvasRenderingContext2D, t: number, camX: number, _sprites: SpriteImages) {
  PLATFORMS.forEach(p => {
    const screenL = p.x - camX;
    if (p.x !== 0 && (screenL + p.w < -80 || screenL > CW + 80)) return;

    const drawX = p.x === 0 ? Math.max(p.x, camX - 80) : p.x;
    const drawW = p.x === 0 ? Math.min(p.w, camX + CW + 80) - drawX : p.w;
    if (drawW <= 0) return;
    const capH = 10;
    const bodyTop = p.y + capH;
    const bodyH = p.h - capH + 2;

    // ── Stone brick body ────────────────────────────────────────────────────
    drawStoneTile(ctx, drawX, bodyTop, drawW, bodyH, camX);

    // ── Dungeon floor cap (cracked stone, no grass) ─────────────────────────
    const capG = ctx.createLinearGradient(0, p.y, 0, p.y + capH);
    capG.addColorStop(0, "#1e1a2e");
    capG.addColorStop(0.6, "#161220");
    capG.addColorStop(1, "#0e0c18");
    ctx.fillStyle = capG;
    ctx.fillRect(drawX, p.y, drawW, capH);

    // Mossy edge highlight (very dark green strip)
    ctx.fillStyle = "rgba(10,24,6,0.7)";
    ctx.fillRect(drawX, p.y, drawW, 2);

    // Thin surface cracks
    ctx.strokeStyle = "#0a0812"; ctx.lineWidth = 1;
    for (let cx2 = drawX + 14; cx2 < drawX + drawW - 8; cx2 += 28) {
      const jit = Math.imul(Math.floor(cx2), 1664525) % 7 - 3;
      ctx.beginPath();
      ctx.moveTo(cx2 + jit, p.y + 3);
      ctx.lineTo(cx2 + jit + 9, p.y + capH - 2);
      ctx.stroke();
    }

    // Sparse dead/mossy grass tufts (dark, dungeon style)
    for (let gx = drawX + 8; gx < drawX + drawW - 6; gx += 18) {
      const skip = (Math.imul(Math.floor(gx), 1013904223) >>> 0) % 3;
      if (skip === 0) continue;
      const sw = Math.sin(t / 900 + gx * 0.045) * 2.2;
      const sw2 = Math.sin(t / 700 + gx * 0.08 + 1) * 1.6;
      // Primary tuft
      ctx.strokeStyle = "#283818"; ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(gx, p.y);
      ctx.quadraticCurveTo(gx + sw, p.y - 5, gx + sw * 1.3, p.y - 10);
      ctx.stroke();
      // Secondary tuft (slightly brighter = mossy)
      ctx.strokeStyle = "#1e3010"; ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(gx + 5, p.y);
      ctx.quadraticCurveTo(gx + 5 + sw2, p.y - 4, gx + 5 + sw2 * 1.2, p.y - 8);
      ctx.stroke();
    }

    // ── Side edge accent ──────────────────────────────────────────────────
    ctx.fillStyle = "#3a3055";
    ctx.fillRect(p.x, bodyTop, 2, bodyH);
    ctx.fillStyle = "#08060e";
    ctx.fillRect(p.x + p.w - 1, bodyTop, 1, bodyH);

    // ── Drip marks below some platform edges ─────────────────────────────
    for (let dx2 = p.x + 6; dx2 < p.x + p.w - 4; dx2 += 40) {
      const dlen = 4 + (Math.imul(Math.floor(dx2), 2246822519) >>> 0) % 10;
      const dg = ctx.createLinearGradient(0, p.y + p.h, 0, p.y + p.h + dlen);
      dg.addColorStop(0, "rgba(20,10,30,0.6)");
      dg.addColorStop(1, "transparent");
      ctx.fillStyle = dg;
      ctx.fillRect(dx2, p.y + p.h, 2, dlen);
    }
  });
}

/** Hanging stalactites from ceiling — drawn in world space */
function drawStalactites(ctx: CanvasRenderingContext2D, t: number) {
  STALACTITE_DEFS.forEach(([wx, len, bw]) => {
    const sway = Math.sin(t / 1100 + wx * 0.018) * 1.8;

    // Shadow behind stalactite
    ctx.fillStyle = "rgba(0,0,0,0.4)";
    ctx.beginPath();
    ctx.moveTo(wx - bw / 2 - 3, 0);
    ctx.lineTo(wx + bw / 2 + 3, 0);
    ctx.lineTo(wx + 3 + sway, len + 6);
    ctx.lineTo(wx - 3 + sway, len + 6);
    ctx.closePath(); ctx.fill();

    // Body gradient
    const sg = ctx.createLinearGradient(wx - bw / 2, 0, wx + bw / 2, 0);
    sg.addColorStop(0, "#1a1428");
    sg.addColorStop(0.35, "#2e2445");
    sg.addColorStop(0.65, "#261e3a");
    sg.addColorStop(1, "#100c1e");
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.moveTo(wx - bw / 2, 0);
    ctx.lineTo(wx + bw / 2, 0);
    ctx.lineTo(wx + 1.5 + sway, len);
    ctx.lineTo(wx - 1.5 + sway, len);
    ctx.closePath(); ctx.fill();

    // Highlight left edge
    ctx.fillStyle = "rgba(90,78,120,0.4)";
    ctx.beginPath();
    ctx.moveTo(wx - bw / 2, 0);
    ctx.lineTo(wx - bw / 2 + 3, 0);
    ctx.lineTo(wx + sway, len);
    ctx.lineTo(wx - 1.5 + sway, len);
    ctx.closePath(); ctx.fill();

    // Drip drop (animated)
    const phase = (t / 2800 + wx * 0.08) % 1;
    if (phase > 0.6) {
      const dropY = len + (phase - 0.6) / 0.4 * 28;
      const dropA = 1 - (phase - 0.6) / 0.4;
      ctx.save();
      ctx.globalAlpha = dropA * 0.7;
      ctx.fillStyle = "#3a4878";
      ctx.beginPath();
      ctx.arc(wx + sway, dropY, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Tip moisture shine
    ctx.fillStyle = "rgba(140,120,200,0.35)";
    ctx.beginPath();
    ctx.arc(wx + sway, len - 2, 2, 0, Math.PI * 2);
    ctx.fill();
  });
}

/** Rock / stone decorations drawn in world space */
function drawDecorations(ctx: CanvasRenderingContext2D, sprites: SpriteImages, camX: number) {
  ROCK_DEFS.forEach(r => {
    // Cull off-screen
    const sx = r.wx - camX;
    if (sx < -80 || sx > CW + 80) return;

    const img = sprites[r.key];
    const dw = 64 * r.sc; // source size 64×64
    const dh = 64 * r.sc;
    const drawX = r.wx - dw / 2;
    const drawY = r.wy - dh;

    ctx.save();
    if (r.flip) {
      ctx.translate(r.wx, 0);
      ctx.scale(-1, 1);
      ctx.translate(-r.wx, 0);
    }

    if (img && img.complete && img.naturalWidth > 0) {
      ctx.drawImage(img, drawX, drawY, dw, dh);
    } else {
      // Fallback teal pebble
      ctx.fillStyle = "#4a9090";
      ctx.beginPath(); ctx.ellipse(r.wx, r.wy - dh / 2, dw / 2, dh / 3, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  });
}

/** Warrior knight — bright colors + walk/jump animation */
function drawPixelPlayer(ctx: CanvasRenderingContext2D, p: Player, t: number) {
  if (p.invincible > 0 && Math.floor(t / 80) % 2 === 1) return;
  const { facingRight, hasWeapon, crouching, vx, onGround, vy } = p;
  const bx = p.x + p.w / 2;
  const by = p.y + p.h;
  const sc = hasWeapon ? 1.38 : 1.0;

  // ── Animation state ────────────────────────────────────────────────────
  const isMove = Math.abs(vx) > 0.3 && onGround && !crouching;
  const isAir = !onGround;
  const wp = Math.floor(t / 155) % 2;
  const bob = isMove ? Math.sin(t * Math.PI / 155) * 2 : 0;

  // Leg offsets: llX/llY = left leg, rlX/rlY = right leg
  let llX = 0, llY = 0, rlX = 0, rlY = 0;
  if (isMove) {
    if (wp === 0) { llX = 5; llY = -3; rlX = -4; rlY = 3; }
    else { llX = -4; llY = 3; rlX = 5; rlY = -3; }
  } else if (isAir) {
    if (vy < -2) { llX = -5; llY = -6; rlX = 4; rlY = 4; } // rising: kick pose
    else { llX = -2; llY = 5; rlX = 2; rlY = 7; } // falling: legs down
  }
  // Arm swing (opposite to legs)
  const laX = isMove ? (wp === 0 ? -4 : 3) : 0;
  const raX = isMove ? (wp === 0 ? 3 : -4) : 0;
  const capeSwing = isMove ? Math.sin(t / 155 * Math.PI) * 6
    : (isAir ? (vy < 0 ? -8 : 5) : Math.sin(t / 600) * 2);

  ctx.save();
  if (!facingRight) { ctx.translate(bx, 0); ctx.scale(-1, 1); ctx.translate(-bx, 0); }
  ctx.translate(bx, by); ctx.scale(sc, sc); ctx.translate(-bx, -by);
  if (hasWeapon) { ctx.shadowColor = "#e8c038"; ctx.shadowBlur = 24; }

  if (!crouching) {
    // ── BOOTS (animate with legs) ───────────────────────────────────────
    ctx.fillStyle = "#44405e";
    ctx.fillRect(bx - 15 + llX, by - 10 + bob + llY, 14, 10);
    ctx.fillRect(bx + 1 + rlX, by - 10 + bob + rlY, 14, 10);
    ctx.fillStyle = "#6a6888";                                // shine
    ctx.fillRect(bx - 14 + llX, by - 10 + bob + llY, 6, 2);
    ctx.fillRect(bx + 2 + rlX, by - 10 + bob + rlY, 6, 2);

    // ── GREAVES ────────────────────────────────────────────────────────
    ctx.fillStyle = "#5a6898";
    ctx.fillRect(bx - 13 + llX, by - 24 + bob + llY, 11, 14);
    ctx.fillRect(bx + 2 + rlX, by - 24 + bob + rlY, 11, 14);
    ctx.fillStyle = "#e8c038";                                // gold band
    ctx.fillRect(bx - 13 + llX, by - 24 + bob + llY, 11, 2);
    ctx.fillRect(bx + 2 + rlX, by - 24 + bob + rlY, 11, 2);
    ctx.fillStyle = "#8090c8";                                // highlight
    ctx.fillRect(bx - 11 + llX, by - 22 + bob + llY, 5, 10);
    ctx.fillRect(bx + 4 + rlX, by - 22 + bob + rlY, 5, 10);

    // ── TABARD + BELT ──────────────────────────────────────────────────
    ctx.fillStyle = "#cc2020";
    ctx.fillRect(bx - 12, by - 33 + bob, 24, 10);
    ctx.fillStyle = "#ee5040"; ctx.fillRect(bx - 10, by - 33 + bob, 5, 10);
    ctx.fillStyle = "#e8c038"; ctx.fillRect(bx - 12, by - 33 + bob, 24, 2);
    ctx.fillStyle = "#5a3010"; ctx.fillRect(bx - 13, by - 35 + bob, 26, 3);
    ctx.fillStyle = "#e8c038"; ctx.fillRect(bx - 3, by - 35 + bob, 6, 3);

    // ── CAPE ───────────────────────────────────────────────────────────
    ctx.fillStyle = "#aa1e1e";
    ctx.beginPath();
    ctx.moveTo(bx - 12, by - 48 + bob);
    ctx.lineTo(bx - 20 + capeSwing, by - 24 + capeSwing * 0.3 + bob);
    ctx.lineTo(bx - 16 + capeSwing, by - 7 + bob);
    ctx.lineTo(bx - 10, by - 7 + bob);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#dd2828";                                // cape highlight
    ctx.beginPath();
    ctx.moveTo(bx - 12, by - 48 + bob);
    ctx.lineTo(bx - 16 + capeSwing * 0.5, by - 32 + bob);
    ctx.lineTo(bx - 11, by - 48 + bob);
    ctx.closePath(); ctx.fill();

    // ── BREASTPLATE ────────────────────────────────────────────────────
    ctx.fillStyle = "#4e5888";
    ctx.fillRect(bx - 13, by - 48 + bob, 26, 15);
    ctx.fillStyle = "#3040a0";                                // blue inlay
    ctx.fillRect(bx - 1, by - 48 + bob, 2, 15);
    ctx.fillStyle = "#7888cc";                                // left bright
    ctx.fillRect(bx - 11, by - 46 + bob, 7, 11);
    ctx.fillStyle = "#3e4878";                                // right shadow
    ctx.fillRect(bx + 4, by - 46 + bob, 6, 11);
    ctx.fillStyle = "#e8c038";                                // gold trim
    ctx.fillRect(bx - 13, by - 48 + bob, 26, 2);
    ctx.fillRect(bx - 13, by - 48 + bob, 2, 15);
    ctx.fillRect(bx + 11, by - 48 + bob, 2, 15);
    ctx.fillStyle = "#c8a030";                                // rivets
    [[-9, -44], [7, -44], [-9, -38], [7, -38], [-9, -32], [7, -32]].forEach(([dx, dy]) => {
      ctx.beginPath(); ctx.arc(bx + dx, by + dy + bob, 1.8, 0, Math.PI * 2); ctx.fill();
    });

    // ── PAULDRONS ──────────────────────────────────────────────────────
    ctx.fillStyle = "#404878";
    ctx.fillRect(bx - 22 + laX, by - 52 + bob, 12, 14);
    ctx.fillRect(bx + 10 + raX, by - 52 + bob, 12, 14);
    ctx.fillStyle = "#e8c038";
    ctx.fillRect(bx - 22 + laX, by - 52 + bob, 12, 2);
    ctx.fillRect(bx + 10 + raX, by - 52 + bob, 12, 2);
    ctx.fillStyle = "#6070b0";                                // highlight
    ctx.fillRect(bx - 20 + laX, by - 50 + bob, 6, 10);
    ctx.fillRect(bx + 12 + raX, by - 50 + bob, 6, 10);
    ctx.fillStyle = "#c8a030";
    ctx.beginPath(); ctx.arc(bx - 17 + laX, by - 45 + bob, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(bx + 17 + raX, by - 45 + bob, 2.2, 0, Math.PI * 2); ctx.fill();

    // ── GORGET ─────────────────────────────────────────────────────────
    ctx.fillStyle = "#4e5888"; ctx.fillRect(bx - 8, by - 54 + bob, 16, 7);
    ctx.fillStyle = "#e8c038"; ctx.fillRect(bx - 8, by - 54 + bob, 16, 2);

    // ── HELMET ─────────────────────────────────────────────────────────
    ctx.fillStyle = "#4a62a8";
    ctx.fillRect(bx - 12, by - 68 + bob, 24, 16);
    ctx.fillStyle = "#364888";
    ctx.beginPath(); ctx.ellipse(bx, by - 68 + bob, 13, 8, 0, Math.PI, 0); ctx.fill();
    ctx.fillStyle = "#7088cc";                                // left highlight
    ctx.fillRect(bx - 10, by - 66 + bob, 5, 14);
    ctx.fillStyle = "#38507a";                                // right shadow
    ctx.fillRect(bx + 5, by - 66 + bob, 4, 14);
    ctx.fillStyle = "#e8c038";
    ctx.fillRect(bx - 12, by - 54 + bob, 24, 2);
    ctx.fillRect(bx - 12, by - 68 + bob, 2, 16);
    ctx.fillRect(bx + 10, by - 68 + bob, 2, 16);
    ctx.fillStyle = "#100e1e"; ctx.fillRect(bx - 10, by - 60 + bob, 20, 8);
    const eyeC = hasWeapon ? "#ffaa00" : "#66aaff";
    ctx.fillStyle = eyeC; ctx.shadowColor = eyeC; ctx.shadowBlur = hasWeapon ? 18 : 9;
    ctx.fillRect(bx - 8, by - 58 + bob, 7, 3);
    ctx.fillRect(bx + 2, by - 58 + bob, 7, 3);
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#e8c038"; ctx.fillRect(bx - 1, by - 60 + bob, 2, 8); // nose guard
    // Plume — vivid red with extra bob on jump
    const airBob = isAir ? Math.sin(t / 90) * 5 : 0;
    ["#ff2828", "#ff5050", "#ff3838", "#ff6060", "#ff2828", "#ee1818"].forEach((c, pi) => {
      const pph = 15 + Math.sin(t / 175 + pi * 0.9) * 6 + airBob;
      ctx.fillStyle = c;
      ctx.shadowColor = "#ff3030"; ctx.shadowBlur = 5;
      ctx.fillRect(bx - 5 + pi * 2, by - 68 + bob - pph, 2, pph + 3);
    });
    ctx.shadowBlur = 0;

    // ── SHIELD (no weapon) ─────────────────────────────────────────────
    if (!hasWeapon) {
      ctx.fillStyle = "#283458";
      ctx.beginPath();
      ctx.moveTo(bx - 22 + laX, by - 52 + bob); ctx.lineTo(bx - 28 + laX, by - 52 + bob);
      ctx.lineTo(bx - 30 + laX, by - 36 + bob); ctx.lineTo(bx - 22 + laX, by - 28 + bob);
      ctx.lineTo(bx - 14 + laX, by - 36 + bob); ctx.lineTo(bx - 16 + laX, by - 52 + bob);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "#e8c038"; ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(bx - 22 + laX, by - 52 + bob); ctx.lineTo(bx - 28 + laX, by - 52 + bob);
      ctx.lineTo(bx - 30 + laX, by - 36 + bob); ctx.lineTo(bx - 22 + laX, by - 28 + bob);
      ctx.lineTo(bx - 14 + laX, by - 36 + bob); ctx.lineTo(bx - 16 + laX, by - 52 + bob);
      ctx.closePath(); ctx.stroke();
      ctx.fillStyle = "#cc2020";
      ctx.fillRect(bx - 24 + laX, by - 48 + bob, 4, 14);
      ctx.fillRect(bx - 29 + laX, by - 44 + bob, 12, 4);
      ctx.fillStyle = "rgba(255,255,255,0.15)";
      ctx.fillRect(bx - 27 + laX, by - 50 + bob, 4, 12);
    }

  } else {
    // ── CROUCHING ──────────────────────────────────────────────────────
    ctx.fillStyle = "#4e5888"; ctx.fillRect(bx - 14, by - 30, 28, 22);
    ctx.fillStyle = "#e8c038"; ctx.fillRect(bx - 14, by - 30, 28, 2);
    ctx.fillStyle = "#4a62a8"; ctx.fillRect(bx - 12, by - 44, 24, 16);
    ctx.fillStyle = "#7088cc"; ctx.fillRect(bx - 10, by - 42, 6, 12); // highlight
    ctx.fillStyle = "#100e1e"; ctx.fillRect(bx - 10, by - 36, 20, 7); // visor
    const eC2 = hasWeapon ? "#ffaa00" : "#66aaff";
    ctx.fillStyle = eC2; ctx.shadowColor = eC2; ctx.shadowBlur = 10;
    ctx.fillRect(bx - 8, by - 34, 7, 3); ctx.fillRect(bx + 2, by - 34, 7, 3);
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#44405e";
    ctx.fillRect(bx - 14, by - 8, 13, 8); ctx.fillRect(bx + 1, by - 8, 13, 8);
    ctx.fillStyle = "#e8c038";
    ctx.fillRect(bx - 14, by - 8, 13, 2); ctx.fillRect(bx + 1, by - 8, 13, 2);
  }

  ctx.shadowBlur = 0; ctx.restore();
}

/** Sprite-based player drawing — uses loaded sprite sheets */
function drawPlayer(
  ctx: CanvasRenderingContext2D,
  p: Player,
  t: number,
  sprites: SpriteImages
) {
  const { invincible, weaponType } = p;
  if (invincible > 0 && Math.floor(t / 80) % 2 === 1) return;

  // Resolve which sprite key to use
  const stateKey = SPRITE_KEY[weaponType][p.animState] ?? SPRITE_KEY[weaponType]["idle"]!;
  const img = sprites[stateKey];
  const meta = PLAYER_SPRITE_META[weaponType][p.animState] ?? PLAYER_SPRITE_META[weaponType]["idle"]!;

  const { x, y, w, h, facingRight } = p;
  // Center sprite horizontally on the physics body; align sprite bottom to physics body bottom
  const drawX = x + w / 2 - meta.drawW / 2;
  const drawY = y + h - meta.drawH + meta.footOffset;

  ctx.save();

  // Flip when facing left (sprites default face right)
  if (!facingRight) {
    ctx.translate(drawX + meta.drawW / 2, drawY + meta.drawH / 2);
    ctx.scale(-1, 1);
    ctx.translate(-(drawX + meta.drawW / 2), -(drawY + meta.drawH / 2));
  }

  const glowColor = weaponType === "none" ? "#8fd3ff" : WEAPON_META[weaponType].color;
  ctx.shadowColor = glowColor;
  ctx.shadowBlur = 8;

  if (img && img.complete && img.naturalWidth > 0) {
    const strideX = meta.strideX ?? meta.frameW;
    const framesPerRow = meta.framesPerRow ?? 999;
    const frameCol = p.animFrame % framesPerRow;
    const frameRow = Math.floor(p.animFrame / framesPerRow);

    const sourceX = (meta.sourceX ?? 0) + (frameCol + (meta.colOffset ?? 0)) * strideX;
    const sourceY = meta.sourceY !== undefined
      ? meta.sourceY + frameRow * (meta.rowStrideY ?? meta.frameH)
      : (meta.row + frameRow) * meta.frameH;

    ctx.drawImage(
      img,
      sourceX, sourceY,
      meta.frameW, meta.frameH,
      drawX, drawY,                 // destination
      meta.drawW, meta.drawH
    );
  } else {
    // Sprite not loaded yet — draw a colored placeholder
    ctx.fillStyle = glowColor + "88";
    ctx.fillRect(drawX + 10, drawY + 10, meta.drawW - 20, meta.drawH - 20);
  }

  ctx.shadowBlur = 0;
  ctx.restore();
}

// ─── Bat sprite draw ──────────────────────────────────────────────────────────
function drawBatMonster(ctx: CanvasRenderingContext2D, m: Monster, sprites: SpriteImages) {
  const cx = m.x + m.w / 2;
  const drawX = cx - BAT_DRAW_W / 2;
  const drawY = m.y - 8; // slight upward visual shift

  // Choose sprite sheet + frame based on state
  let img: HTMLImageElement | undefined;
  let frameIdx = m.animFrame;

  if (m.dying) {
    if (m.animFrame < 3) { img = sprites["batFlyToFall"]; frameIdx = m.animFrame; }
    else if (m.animFrame < 8) { img = sprites["batFall"]; frameIdx = m.animFrame - 3; }
    else { img = sprites["batDeath"]; frameIdx = Math.min(m.animFrame - 8, 3); }
  } else if (m.hitFlash > 0 || m.animState === "hurt") {
    img = sprites["batHurt"]; frameIdx = Math.min(m.animFrame, 2);
  } else if (m.animState === "attack") {
    img = sprites["batAttack"]; frameIdx = Math.min(m.animFrame, 10);
  } else {
    img = sprites["batFly"]; frameIdx = m.animFrame % 11;
  }

  ctx.save();
  // Sprites face right → flip for left movement
  if (m.dir < 0) { ctx.translate(cx, 0); ctx.scale(-1, 1); ctx.translate(-cx, 0); }

  if (m.buffed && !m.dying) { ctx.shadowColor = "#ff1744"; ctx.shadowBlur = 18; }

  if (img && img.complete && img.naturalWidth > 0) {
    ctx.drawImage(img, frameIdx * BAT_FRAME_SZ, 0, BAT_FRAME_SZ, BAT_FRAME_SZ,
      drawX, drawY, BAT_DRAW_W, BAT_DRAW_H);
  } else {
    ctx.fillStyle = m.buffed ? "#6a0808" : "#3a0808";
    ctx.beginPath(); ctx.ellipse(cx, m.y + m.h / 2, 24, 14, 0, 0, Math.PI * 2); ctx.fill();
  }

  ctx.shadowBlur = 0; ctx.restore();
}

// ─── Mimic sprite draw ────────────────────────────────────────────────────────
function drawMimicMonster(ctx: CanvasRenderingContext2D, m: Monster, sprites: SpriteImages) {
  const cfg = MIMIC_ANIM[m.animState];
  const img = sprites[cfg.key];
  const cx = m.x + m.w / 2;
  const drawX = cx - MIMIC_DRAW_W / 2;
  const drawY = m.y + m.h - MIMIC_DRAW_H + 24;
  const frameIdx = Math.min(m.animFrame, cfg.frames - 1);

  ctx.save();
  if (m.dir < 0) {
    ctx.translate(cx, 0);
    ctx.scale(-1, 1);
    ctx.translate(-cx, 0);
  }
  if (m.buffed && !m.dying) {
    ctx.shadowColor = "#d65f8f";
    ctx.shadowBlur = 18;
  }

  if (img && img.complete && img.naturalWidth > 0) {
    ctx.drawImage(
      img,
      frameIdx * MIMIC_FRAME_SZ, 0,
      MIMIC_FRAME_SZ, MIMIC_FRAME_SZ,
      drawX, drawY,
      MIMIC_DRAW_W, MIMIC_DRAW_H
    );
  } else {
    ctx.fillStyle = m.buffed ? "#8f3f64" : "#6d5565";
    ctx.fillRect(drawX + 28, drawY + 48, MIMIC_DRAW_W - 56, MIMIC_DRAW_H - 52);
  }

  ctx.shadowBlur = 0;
  ctx.restore();
}

function drawSlimeMonster(ctx: CanvasRenderingContext2D, m: Monster, sprites: SpriteImages) {
  const cfg = SLIME_ANIM[m.animState];
  const img = sprites[cfg.key];
  const cx = m.x + m.w / 2;
  const drawX = cx - SLIME_DRAW_W / 2;
  const drawY = m.y + m.h - SLIME_DRAW_H + 28;
  const frameIdx = Math.min(m.animFrame, cfg.frames - 1);

  ctx.save();
  if (m.dir < 0) {
    ctx.translate(cx, 0);
    ctx.scale(-1, 1);
    ctx.translate(-cx, 0);
  }
  if (m.buffed && !m.dying) {
    ctx.shadowColor = "#8cff00";
    ctx.shadowBlur = 18;
  }

  if (img && img.complete && img.naturalWidth > 0) {
    ctx.drawImage(
      img,
      frameIdx * SLIME_FRAME_SZ, 0,
      SLIME_FRAME_SZ, SLIME_FRAME_SZ,
      drawX, drawY,
      SLIME_DRAW_W, SLIME_DRAW_H
    );
  } else {
    ctx.fillStyle = m.buffed ? "#7ed321" : "#39b54a";
    ctx.beginPath();
    ctx.ellipse(cx, m.y + m.h - 8, 26, 14, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.shadowBlur = 0;
  ctx.restore();
}

// ─── Procedural monster draw functions ───────────────────────────────────────
function drawSkeletonMonster(ctx: CanvasRenderingContext2D, m: Monster, t: number) {
  const { x, y, w, h, buffed, hitFlash } = m;
  const cx = x + w / 2, by = y + h;
  const bone = hitFlash > 0 ? "#ffffff" : buffed ? "#ffd0d0" : "#ede0c0";
  const eyeC = buffed ? "#ff2020" : "#00ff66";
  const bob = Math.sin(t / 340) * 1.5;

  ctx.save();
  if (m.dir < 0) { ctx.translate(cx, 0); ctx.scale(-1, 1); ctx.translate(-cx, 0); }
  if (buffed) { ctx.shadowColor = "#ff2020"; ctx.shadowBlur = 14; }

  // Skull
  ctx.fillStyle = bone;
  ctx.beginPath(); ctx.ellipse(cx, by - h + 12 + bob, 11, 13, 0, 0, Math.PI * 2); ctx.fill();
  // Skull shading
  ctx.fillStyle = "rgba(0,0,0,0.15)";
  ctx.beginPath(); ctx.ellipse(cx + 4, by - h + 14 + bob, 5, 8, 0.3, 0, Math.PI * 2); ctx.fill();

  // Eye sockets
  ctx.fillStyle = "#06060a";
  ctx.fillRect(cx - 9, by - h + 7 + bob, 6, 7);
  ctx.fillRect(cx + 3, by - h + 7 + bob, 6, 7);
  // Glow eyes
  ctx.shadowColor = eyeC; ctx.shadowBlur = 10; ctx.fillStyle = eyeC;
  ctx.fillRect(cx - 8, by - h + 8 + bob, 4, 5);
  ctx.fillRect(cx + 4, by - h + 8 + bob, 4, 5);
  ctx.shadowBlur = 0;

  // Nasal cavity
  ctx.fillStyle = "#06060a"; ctx.fillRect(cx - 1, by - h + 16 + bob, 2, 3);
  // Jaw + teeth
  ctx.fillStyle = bone; ctx.fillRect(cx - 8, by - h + 22 + bob, 16, 4);
  ctx.fillStyle = "#fff8e0";
  for (let i = 0; i < 4; i++) ctx.fillRect(cx - 7 + i * 4, by - h + 22 + bob, 3, 5);
  ctx.fillStyle = "#06060a";
  for (let i = 0; i < 3; i++) ctx.fillRect(cx - 4 + i * 4, by - h + 22 + bob, 1, 5);

  // Ribcage — spine + 3 rib pairs
  const chY = by - h + 26 + bob;
  ctx.fillStyle = bone; ctx.fillRect(cx - 2, chY, 4, 18);
  ctx.strokeStyle = bone; ctx.lineWidth = 2;
  for (let r = 0; r < 3; r++) {
    const ry = chY + 3 + r * 5;
    ctx.beginPath(); ctx.moveTo(cx - 1, ry); ctx.quadraticCurveTo(cx - 13, ry + 2, cx - 11, ry + 5); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 1, ry); ctx.quadraticCurveTo(cx + 13, ry + 2, cx + 11, ry + 5); ctx.stroke();
  }

  // Pelvis + legs
  ctx.fillStyle = bone;
  ctx.fillRect(cx - 9, by - 15, 18, 5);
  const lLeg = Math.floor(t / 210) % 2;
  ctx.fillRect(cx - 8, by - 10, 4, 10 + (lLeg ? 2 : 0));
  ctx.fillRect(cx + 4, by - 10, 4, 10 + (lLeg ? 0 : 2));
  // Foot bones
  ctx.fillRect(cx - 11, by - 2, 7, 3);
  ctx.fillRect(cx + 4, by - 2, 7, 3);

  // Sword arm (right)
  const swing = Math.sin(t / 280) * 5;
  ctx.fillStyle = bone;
  ctx.fillRect(cx + 10, chY, 3, 14);
  ctx.fillRect(cx + 12, chY + 14, 3, 10 + swing * 0.3);
  ctx.fillStyle = "#6a4828"; ctx.fillRect(cx + 13, chY + 22 + swing * 0.4, 4, 18);
  ctx.fillStyle = "#c09050"; ctx.fillRect(cx + 14, chY + 18 + swing * 0.4, 2, 22);
  ctx.fillStyle = "#e8c038"; ctx.fillRect(cx + 9, chY + 20 + swing * 0.4, 9, 3);

  // Shield (left arm)
  ctx.fillStyle = bone; ctx.fillRect(cx - 14, chY, 3, 13);
  ctx.fillStyle = "#38305a"; ctx.fillRect(cx - 24, chY + 2, 12, 18);
  ctx.strokeStyle = "#7060a0"; ctx.lineWidth = 1.5;
  ctx.strokeRect(cx - 24, chY + 2, 12, 18);
  ctx.fillStyle = "#9050c0"; ctx.fillRect(cx - 21, chY + 6, 6, 10);
  ctx.fillStyle = "rgba(255,255,255,0.15)"; ctx.fillRect(cx - 23, chY + 3, 4, 10);

  ctx.shadowBlur = 0; ctx.restore();
}

function drawGoblinMonster(ctx: CanvasRenderingContext2D, m: Monster, t: number) {
  const { x, y, w, h, buffed, hitFlash } = m;
  const cx = x + w / 2, by = y + h;
  const skin = hitFlash > 0 ? "#ffffff" : buffed ? "#c8ff50" : "#90c038";
  const eyeC = buffed ? "#ff8800" : "#f8e020";
  const bob = Math.sin(t / 220) * 2.5;

  ctx.save();
  if (m.dir < 0) { ctx.translate(cx, 0); ctx.scale(-1, 1); ctx.translate(-cx, 0); }
  if (buffed) { ctx.shadowColor = "#80ff00"; ctx.shadowBlur = 18; }

  // Big pointy ears
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.moveTo(cx - 10, by - h + 9 + bob); ctx.lineTo(cx - 19, by - h + bob); ctx.lineTo(cx - 5, by - h + 14 + bob); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(cx + 10, by - h + 9 + bob); ctx.lineTo(cx + 19, by - h + bob); ctx.lineTo(cx + 5, by - h + 14 + bob); ctx.closePath(); ctx.fill();
  // Ear inner
  ctx.fillStyle = "rgba(150,80,80,0.35)";
  ctx.beginPath(); ctx.moveTo(cx - 11, by - h + 10 + bob); ctx.lineTo(cx - 16, by - h + 4 + bob); ctx.lineTo(cx - 7, by - h + 13 + bob); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(cx + 11, by - h + 10 + bob); ctx.lineTo(cx + 16, by - h + 4 + bob); ctx.lineTo(cx + 7, by - h + 13 + bob); ctx.closePath(); ctx.fill();

  // Head
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.ellipse(cx, by - h + 12 + bob, 11, 12, 0, 0, Math.PI * 2); ctx.fill();

  // Giant eyes — most of the face
  ctx.fillStyle = "#06060a";
  ctx.beginPath(); ctx.ellipse(cx - 5, by - h + 9 + bob, 5.5, 6.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(cx + 5, by - h + 9 + bob, 5.5, 6.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.shadowColor = eyeC; ctx.shadowBlur = 12; ctx.fillStyle = eyeC;
  ctx.beginPath(); ctx.ellipse(cx - 5, by - h + 9 + bob, 4, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(cx + 5, by - h + 9 + bob, 4, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
  // Pupils (track direction)
  ctx.fillStyle = "#1a1a0a";
  ctx.beginPath(); ctx.ellipse(cx - 4 + m.dir * 0.5, by - h + 9 + bob, 2, 3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(cx + 6 + m.dir * 0.5, by - h + 9 + bob, 2, 3, 0, 0, Math.PI * 2); ctx.fill();
  // Eye shine
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.beginPath(); ctx.arc(cx - 7, by - h + 7 + bob, 1.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + 3, by - h + 7 + bob, 1.5, 0, Math.PI * 2); ctx.fill();

  // Big grinning mouth
  ctx.fillStyle = "#1a0a08";
  ctx.beginPath(); ctx.arc(cx, by - h + 19 + bob, 6, 0, Math.PI); ctx.fill();
  // Jagged teeth
  ctx.fillStyle = "#eee8c0";
  for (let i = 0; i < 5; i++) ctx.fillRect(cx - 5 + i * 2.5, by - h + 19 + bob, 2, i % 2 === 0 ? 4 : 3);

  // Hunched body
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.moveTo(cx - 10, by - h + 22 + bob);
  ctx.lineTo(cx - 12, by - 6);
  ctx.lineTo(cx + 12, by - 6);
  ctx.lineTo(cx + 10, by - h + 22 + bob);
  ctx.closePath(); ctx.fill();
  // Tattered vest
  ctx.fillStyle = "#2e1e0e";
  ctx.fillRect(cx - 7, by - h + 24 + bob, 14, 12);
  ctx.fillStyle = skin; // skin showing through
  ctx.fillRect(cx - 2, by - h + 24 + bob, 4, 12);

  // Stubby legs
  const lLeg = Math.floor(t / 140) % 2;
  ctx.fillStyle = skin;
  ctx.fillRect(cx - 9, by - 7, 6, 7 + (lLeg ? 2 : 0));
  ctx.fillRect(cx + 3, by - 7, 6, 7 + (lLeg ? 0 : 2));
  ctx.fillStyle = "#2e1808";
  ctx.fillRect(cx - 11, by - 3, 9, 4);
  ctx.fillRect(cx + 2, by - 3, 9, 4);

  // Long arms + claws
  ctx.fillStyle = skin;
  ctx.fillRect(cx - 14, by - h + 24 + bob, 4, 12);
  ctx.fillRect(cx + 10, by - h + 24 + bob, 4, 12);
  ctx.fillStyle = "#1a1008";
  for (let c = 0; c < 3; c++) {
    ctx.fillRect(cx - 16 + c * 2, by - h + 35 + bob, 2, 5);
    ctx.fillRect(cx + 10 + c * 2, by - h + 35 + bob, 2, 5);
  }

  ctx.shadowBlur = 0; ctx.restore();
}

function drawWraithMonster(ctx: CanvasRenderingContext2D, m: Monster, t: number) {
  const { x, y, w, h, buffed, hitFlash } = m;
  const cx = x + w / 2;
  const floatOff = Math.sin(t / 560 + m.patrolCenter * 0.02) * 11 - 10;
  const ey = y + floatOff;
  const by = ey + h;
  const pulse = 0.62 + Math.sin(t / 420) * 0.22;
  const alpha = hitFlash > 0 ? 1.0 : (buffed ? 0.92 : pulse);
  const eyeC = buffed ? "#ff2020" : "#ff1030";

  ctx.save();
  if (m.dir < 0) { ctx.translate(cx, 0); ctx.scale(-1, 1); ctx.translate(-cx, 0); }
  if (buffed) { ctx.shadowColor = "#ff0000"; ctx.shadowBlur = 22; }

  // Trailing dark wisps
  for (let i = 0; i < 6; i++) {
    const pa = (t / 280 + i * 0.95) % 1;
    const wsx = cx + Math.sin(pa * Math.PI * 2 + i * 1.1) * (w * 0.4);
    const wsy = ey + h * 0.65 + pa * 22;
    ctx.save();
    ctx.globalAlpha = (1 - pa) * 0.28;
    ctx.fillStyle = buffed ? "#500010" : "#200028";
    ctx.beginPath(); ctx.arc(wsx, wsy, 3.5 + i * 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // Body — wispy tendrils at bottom
  ctx.globalAlpha = alpha;
  const bodyGrad = ctx.createLinearGradient(cx, ey + 8, cx, by + 18);
  bodyGrad.addColorStop(0, buffed ? "rgba(180,15,15,0.96)" : "rgba(100,20,150,0.95)");
  bodyGrad.addColorStop(0.65, buffed ? "rgba(120,8,8,0.75)" : "rgba(60,10,100,0.72)");
  bodyGrad.addColorStop(1, "transparent");
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(cx - w / 2 + 2, ey + 12);
  ctx.lineTo(cx + w / 2 - 2, ey + 12);
  for (let ti = 4; ti >= 0; ti--) {
    const tx = cx - w / 2 + 2 + ti * ((w - 4) / 4);
    const tLen = 14 + Math.sin(t / 380 + ti * 1.4) * 7;
    ctx.lineTo(tx + 3, by + tLen * 0.6);
    ctx.lineTo(tx, by + tLen);
    ctx.lineTo(tx - 3, by + tLen * 0.6);
  }
  ctx.lineTo(cx - w / 2 + 2, by);
  ctx.closePath(); ctx.fill();

  // Hood dome
  const hoodG = ctx.createRadialGradient(cx - 3, ey + 3, 0, cx, ey + 8, w / 2 + 6);
  hoodG.addColorStop(0, buffed ? "rgba(210,30,25,0.98)" : "rgba(130,28,180,0.97)");
  hoodG.addColorStop(0.6, buffed ? "rgba(150,12,12,0.82)" : "rgba(80,14,120,0.80)");
  hoodG.addColorStop(1, buffed ? "rgba(90,6,6,0.55)" : "rgba(45,8,70,0.55)");
  ctx.fillStyle = hoodG;
  ctx.beginPath(); ctx.ellipse(cx, ey + 8, w / 2 + 4, h * 0.34, 0, Math.PI, 0); ctx.fill();

  // Glowing red eyes (oval, slitted)
  ctx.shadowColor = eyeC; ctx.shadowBlur = 18; ctx.fillStyle = eyeC;
  ctx.beginPath(); ctx.ellipse(cx - 7, ey + 14, 5.5, 4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(cx + 7, ey + 14, 5.5, 4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#0a0000";
  ctx.beginPath(); ctx.ellipse(cx - 7, ey + 14, 1.2, 4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(cx + 7, ey + 14, 1.2, 4, 0, 0, Math.PI * 2); ctx.fill();

  // Clawed reach-hands
  ctx.globalAlpha = alpha * 0.82;
  ctx.fillStyle = buffed ? "rgba(180,15,15,0.85)" : "rgba(110,22,160,0.85)";
  ctx.fillRect(cx - w / 2 - 6, ey + 22, 10, 6);
  ctx.fillRect(cx + w / 2 - 4, ey + 22, 10, 6);
  ctx.fillStyle = eyeC;
  for (let c = 0; c < 3; c++) {
    ctx.fillRect(cx - w / 2 - 7 + c * 2, ey + 27, 1.5, 4);
    ctx.fillRect(cx + w / 2 - 2 + c * 2, ey + 27, 1.5, 4);
  }

  ctx.globalAlpha = 1; ctx.shadowBlur = 0; ctx.restore();
}

/** Monster drawing — dispatches to correct draw function per type */
function drawMonster(ctx: CanvasRenderingContext2D, m: Monster, t: number, sprites: SpriteImages) {
  if (!m.alive && !m.dying) return;

  // Dying fade-out for procedural monsters
  // Sprite monsters use sheet deaths; procedural fallback monsters can fade.
  const dyingAlpha = (m.dying && m.monsterType !== "rat" && m.monsterType !== "bat" && m.monsterType !== "mimic" && m.monsterType !== "slime")
    ? Math.max(0, 1 - m.animFrame / RAT_ANIM.death.frames)
    : 1;

  ctx.save();
  if (dyingAlpha < 1) ctx.globalAlpha = dyingAlpha;

  // ── Dispatch per monster type ─────────────────────────────────────────
  if (m.monsterType === "rat") {
    const cfg = RAT_ANIM[m.animState];
    const img = sprites[cfg.key];
    const drawX = m.x + m.w / 2 - RAT_DRAW_W / 2;
    const drawY = m.y + m.h - RAT_DRAW_H + 10;
    ctx.save();
    if (m.dir < 0) { ctx.translate(m.x + m.w / 2, 0); ctx.scale(-1, 1); ctx.translate(-(m.x + m.w / 2), 0); }
    if (m.buffed && !m.dying) { ctx.shadowColor = "#ff1744"; ctx.shadowBlur = 18; }
    if (img && img.complete && img.naturalWidth > 0) {
      ctx.drawImage(img, m.animFrame * RAT_FRAME_SZ, 0, RAT_FRAME_SZ, RAT_FRAME_SZ, drawX, drawY, RAT_DRAW_W, RAT_DRAW_H);
    } else {
      ctx.fillStyle = m.buffed ? "#b71c1c" : "#ef5350";
      ctx.fillRect(drawX + 8, drawY + 8, RAT_DRAW_W - 16, RAT_DRAW_H - 16);
    }
    ctx.shadowBlur = 0; ctx.restore();
  } else if (m.monsterType === "bat") {
    drawBatMonster(ctx, m, sprites);
  } else if (m.monsterType === "mimic") {
    drawMimicMonster(ctx, m, sprites);
  } else if (m.monsterType === "slime") {
    drawSlimeMonster(ctx, m, sprites);
  }

  ctx.globalAlpha = 1;
  ctx.restore();

  // ── Aggro "!" exclamation effect ───────────────────────────────────────
  if (m.aggroTimer > 0 && m.alive && !m.dying) {
    const fade = Math.min(1, m.aggroTimer / 20);        // fade in quick
    const fadeOut = m.aggroTimer < 20 ? m.aggroTimer / 20 : 1; // fade out at end
    const alpha = fade * fadeOut;
    const bobY = m.y - 24 - Math.sin((90 - m.aggroTimer) * 0.2) * 6;

    ctx.save();
    ctx.globalAlpha = alpha;
    // Red glow circle behind "!"
    ctx.shadowColor = "#ff1744"; ctx.shadowBlur = 18;
    ctx.fillStyle = "rgba(255,23,68,0.25)";
    ctx.beginPath(); ctx.arc(m.x + m.w / 2, bobY, 14, 0, Math.PI * 2); ctx.fill();
    // "!" text
    ctx.shadowColor = "#ff6d00"; ctx.shadowBlur = 12;
    ctx.fillStyle = "#ff4444";
    ctx.font = "bold 24px 'VT323', monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("!", m.x + m.w / 2, bobY);
    ctx.textBaseline = "alphabetic";
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  // ── Aggroed eye glow (while chasing) ────────────────────────────────────
  if (m.aggroed && m.alive && !m.dying && m.aggroTimer === 0) {
    ctx.save();
    ctx.shadowColor = "#ff1744"; ctx.shadowBlur = 14;
    ctx.strokeStyle = "rgba(255,23,68,0.5)"; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(m.x + m.w / 2, m.y + m.h / 2, m.w / 2 + 5, 0, Math.PI * 2); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.restore();
  }

  // ── Buffed label ─────────────────────────────────────────────────────────
  if (m.buffed && m.alive && !m.dying) {
    ctx.fillStyle = "#ff6d00";
    ctx.font = "bold 13px 'VT323', monospace";
    ctx.textAlign = "center";
    ctx.fillText("BUFF×" + Math.pow(2, m.buffCount), m.x + m.w / 2, m.y - 14);
  }
}

/** Floating math-question block */
function drawMathBlock(ctx: CanvasRenderingContext2D, b: MathBlock, t: number) {
  if (!b.active || b.hit) return;
  const fy = b.y + Math.sin(t / 400 + b.floatBase) * 5;
  ctx.shadowColor = "#ffd54f"; ctx.shadowBlur = 14;
  ctx.fillStyle = "#ffa000"; ctx.fillRect(b.x - 22, fy - 22, 44, 44);
  ctx.fillStyle = "#ffd54f"; ctx.fillRect(b.x - 18, fy - 18, 36, 36);
  ctx.fillStyle = "#fff9c4"; ctx.fillRect(b.x - 18, fy - 18, 10, 5); ctx.fillRect(b.x - 18, fy - 18, 5, 10);
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#bf360c"; ctx.font = "bold 26px 'VT323',monospace";
  ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("?", b.x, fy + 2); ctx.textBaseline = "alphabetic";
}

/** Princess at end of map */
function drawPrincess(ctx: CanvasRenderingContext2D, px: number, py: number, t: number) {
  const cw = 40, ch = 68;
  const cx = px + cw / 2;
  const bob = Math.sin(t / 680) * 2.5;
  const dSw = Math.sin(t / 520) * 3.5; // dress swing

  ctx.save();
  ctx.translate(0, bob);

  // === Orbiting sparkle stars ===
  for (let i = 0; i < 7; i++) {
    const ang = t / 650 + i * (Math.PI * 2 / 7);
    const r = 38 + Math.sin(t / 400 + i) * 6;
    const sx = cx + Math.cos(ang) * r;
    const sy = py + ch / 3 + Math.sin(ang) * r * 0.35;
    const ss = 1.5 + Math.sin(t / 280 + i) * 1;
    ctx.save();
    ctx.shadowColor = "#ffd700"; ctx.shadowBlur = 10;
    ctx.fillStyle = "#fff9c4";
    ctx.beginPath(); ctx.arc(sx, sy, ss, 0, Math.PI * 2); ctx.fill();
    // 4-point star rays
    ctx.fillStyle = "#ffd700";
    ctx.fillRect(sx - 0.5, sy - ss * 2.2, 1, ss * 4.4);
    ctx.fillRect(sx - ss * 2.2, sy - 0.5, ss * 4.4, 1);
    ctx.shadowBlur = 0;
    ctx.restore();
  }

  // === Flowing dress ===
  const dg = ctx.createLinearGradient(cx - cw, py + 28, cx + cw, py + ch + 12);
  dg.addColorStop(0, "#f8bbd0");
  dg.addColorStop(0.35, "#e91e8c");
  dg.addColorStop(0.75, "#c2185b");
  dg.addColorStop(1, "#880e4f");
  ctx.fillStyle = dg;
  ctx.beginPath();
  ctx.moveTo(cx - 10, py + 28);
  ctx.bezierCurveTo(cx - 22 + dSw, py + ch, cx - 24 + dSw, py + ch + 12, cx, py + ch + 14);
  ctx.bezierCurveTo(cx + 24 + dSw, py + ch + 12, cx + 22 + dSw, py + ch, cx + 10, py + 28);
  ctx.closePath(); ctx.fill();
  // Dress highlight
  ctx.fillStyle = "rgba(255,255,255,0.22)";
  ctx.beginPath();
  ctx.moveTo(cx - 8, py + 30);
  ctx.bezierCurveTo(cx - 16 + dSw, py + ch - 8, cx - 18 + dSw, py + ch, cx - 4, py + ch + 6);
  ctx.lineTo(cx - 4, py + 30);
  ctx.closePath(); ctx.fill();
  // Lace trim at hem
  ctx.strokeStyle = "#fce4ec"; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 22 + dSw, py + ch + 2);
  ctx.bezierCurveTo(cx - 10 + dSw, py + ch + 16, cx + 10 + dSw, py + ch + 16, cx + 22 + dSw, py + ch + 2);
  ctx.stroke();

  // === Bodice ===
  const bg = ctx.createLinearGradient(cx - 10, py + 16, cx + 10, py + 30);
  bg.addColorStop(0, "#e91e8c"); bg.addColorStop(1, "#ad1457");
  ctx.fillStyle = bg; ctx.fillRect(cx - 10, py + 16, 20, 14);
  ctx.fillStyle = "#fce4ec"; ctx.fillRect(cx - 10, py + 16, 20, 2);
  ctx.fillRect(cx - 10, py + 16, 2, 14); ctx.fillRect(cx + 8, py + 16, 2, 14);
  // Belt jewel
  ctx.fillStyle = "#7b1f4e"; ctx.fillRect(cx - 10, py + 28, 20, 4);
  ctx.shadowColor = "#ff4081"; ctx.shadowBlur = 10; ctx.fillStyle = "#ff4081";
  ctx.beginPath(); ctx.arc(cx, py + 30, 4.5, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;

  // === Arms ===
  ctx.fillStyle = "#ffcc80";
  ctx.fillRect(cx - 16, py + 18, 7, 14); ctx.fillRect(cx + 9, py + 18, 7, 14);
  ctx.fillStyle = "#fce4ec"; // gloves
  ctx.fillRect(cx - 16, py + 28, 7, 6); ctx.fillRect(cx + 9, py + 28, 7, 6);

  // === Head ===
  ctx.fillStyle = "#ffcc80";
  ctx.beginPath(); ctx.ellipse(cx, py + 7, 12, 14, 0, 0, Math.PI * 2); ctx.fill();
  // Rosy cheeks
  ctx.fillStyle = "rgba(240,110,120,0.38)";
  ctx.beginPath(); ctx.ellipse(cx - 9, py + 10, 4.5, 3.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(cx + 9, py + 10, 4.5, 3.5, 0, 0, Math.PI * 2); ctx.fill();

  // === Eyes ===
  ctx.fillStyle = "#1a0a08";
  ctx.beginPath(); ctx.ellipse(cx - 6, py + 6, 3.5, 4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(cx + 6, py + 6, 3.5, 4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.beginPath(); ctx.arc(cx - 5, py + 4.5, 1.4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + 7, py + 4.5, 1.4, 0, Math.PI * 2); ctx.fill();
  // Eyelashes
  ctx.strokeStyle = "#1a0a08"; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(cx - 9, py + 4); ctx.lineTo(cx - 8, py + 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx + 9, py + 4); ctx.lineTo(cx + 8, py + 2); ctx.stroke();

  // Smile
  ctx.fillStyle = "#d44060";
  ctx.beginPath(); ctx.arc(cx, py + 12, 5.5, 0.1, Math.PI - 0.1); ctx.fill();
  ctx.fillStyle = "#ffcc80"; ctx.fillRect(cx - 4, py + 9, 8, 4);

  // === Hair — long flowing golden ===
  ctx.fillStyle = "#fdd835";
  // Left lock
  ctx.beginPath(); ctx.moveTo(cx - 10, py - 4);
  ctx.bezierCurveTo(cx - 22, py + 14, cx - 26, py + 34, cx - 20, py + 50);
  ctx.lineTo(cx - 14, py + 50); ctx.bezierCurveTo(cx - 16, py + 32, cx - 12, py + 14, cx - 4, py + 5);
  ctx.closePath(); ctx.fill();
  // Right lock
  ctx.beginPath(); ctx.moveTo(cx + 10, py - 4);
  ctx.bezierCurveTo(cx + 22, py + 14, cx + 26, py + 34, cx + 20, py + 50);
  ctx.lineTo(cx + 14, py + 50); ctx.bezierCurveTo(cx + 16, py + 32, cx + 12, py + 14, cx + 4, py + 5);
  ctx.closePath(); ctx.fill();
  // Top hair
  ctx.beginPath(); ctx.ellipse(cx, py - 4, 14, 10, 0, Math.PI, 0); ctx.fill();
  // Hair highlight
  ctx.fillStyle = "#ffe566";
  ctx.beginPath(); ctx.ellipse(cx - 4, py - 5, 5, 6, 0, Math.PI, 0); ctx.fill();

  // === Crown — 5 points with gems ===
  ctx.fillStyle = "#ffd700";
  ctx.fillRect(cx - 13, py - 22, 26, 10); // base band
  ctx.fillStyle = "#c8a030"; ctx.fillRect(cx - 13, py - 14, 26, 2); // shadow edge
  const crownPts = [0, 0.25, 0.5, 0.75, 1.0];
  const crownH = [14, 10, 16, 10, 14];
  const gemCols = ["#ff1744", "#2196f3", "#ffd700", "#4caf50", "#ff1744"];
  crownPts.forEach((frac, i) => {
    const cpx = cx - 13 + frac * 26;
    ctx.fillStyle = "#ffd700";
    ctx.fillRect(cpx - 3, py - 22 - crownH[i], 6, crownH[i]);
    // Gem at top
    ctx.fillStyle = gemCols[i];
    ctx.shadowColor = gemCols[i]; ctx.shadowBlur = 10;
    ctx.beginPath(); ctx.arc(cpx, py - 22 - crownH[i] + 3, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
  });
  // Crown pearls in band
  ctx.fillStyle = "#fff9c4";
  for (let pi = 0; pi < 5; pi++) {
    ctx.beginPath(); ctx.arc(cx - 9 + pi * 4.5, py - 18, 2, 0, Math.PI * 2); ctx.fill();
  }

  // === Aura glow ===
  ctx.shadowColor = "#f48fb1"; ctx.shadowBlur = 30;
  ctx.strokeStyle = "rgba(244,143,177,0.38)"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(cx, py + ch / 2 - 8, 38, 54, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.shadowBlur = 0;

  ctx.restore();

  // Label
  ctx.fillStyle = "#ffd700"; ctx.font = "bold 14px 'VT323',monospace";
  ctx.textAlign = "center"; ctx.shadowColor = "#ffd700"; ctx.shadowBlur = 10;
  ctx.fillText("CÔNG CHÚA", cx, py - 46 + bob); ctx.shadowBlur = 0;
  ctx.font = "16px sans-serif";
  ctx.fillText("▼", cx, py - 56 + Math.sin(t / 300) * 4);
}

/** Particle system render */
function drawParticles(ctx: CanvasRenderingContext2D, particles: Particle[]) {
  particles.forEach(p => {
    const a = p.life / p.maxLife;
    ctx.globalAlpha = a; ctx.shadowColor = p.color; ctx.shadowBlur = 6; ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size * a, 0, Math.PI * 2); ctx.fill();
  });
  ctx.globalAlpha = 1; ctx.shadowBlur = 0;
}

function drawHeartIcon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
  scaleX = 1,
  alpha = 1
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scaleX, 1);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, size * 0.35);
  ctx.bezierCurveTo(-size * 0.55, -size * 0.1, -size, size * 0.28, -size * 0.55, size * 0.72);
  ctx.bezierCurveTo(-size * 0.32, size * 0.95, -size * 0.08, size * 1.12, 0, size * 1.24);
  ctx.bezierCurveTo(size * 0.08, size * 1.12, size * 0.32, size * 0.95, size * 0.55, size * 0.72);
  ctx.bezierCurveTo(size, size * 0.28, size * 0.55, -size * 0.1, 0, size * 0.35);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawHeartPickup(ctx: CanvasRenderingContext2D, heart: HeartPickup, t: number) {
  if (!heart.active) return;
  const spin = Math.cos(t / 260 + heart.phase);
  const scaleX = Math.max(0.18, Math.abs(spin));
  const bob = Math.sin(t / 360 + heart.phase) * 5;
  ctx.save();
  ctx.shadowColor = "#ff4f86";
  ctx.shadowBlur = 14;
  drawHeartIcon(ctx, heart.x, heart.y + bob, 13, "#ff4f86", scaleX);
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "rgba(255,255,255,0.65)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(heart.x, heart.y + bob + 10, 17 * scaleX, 18, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/** HUD bar */
function drawHUD(ctx: CanvasRenderingContext2D, p: Player, score: number) {
  ctx.fillStyle = "rgba(0,0,0,0.62)"; ctx.fillRect(0, 0, CW, 52);

  // Hearts
  ctx.font = "16px 'VT323',monospace"; ctx.fillStyle = "#ef5350"; ctx.textAlign = "left"; ctx.fillText("MÁU", 12, 33);
  for (let i = 0; i < 3; i++) {
    const filled = i < p.health;
    ctx.shadowColor = filled ? "#ef5350" : "transparent"; ctx.shadowBlur = filled ? 8 : 0;
    drawHeartIcon(ctx, 58 + i * 30, 14, 10, filled ? "#ef5350" : "#37474f");
  }
  ctx.shadowBlur = 0;

  // Score
  ctx.fillStyle = "#ffd54f"; ctx.shadowColor = "#ffd54f"; ctx.shadowBlur = 4;
  ctx.font = "14px 'VT323',monospace"; ctx.textAlign = "center"; ctx.fillText("ĐIỂM SỐ", CW / 2, 18);
  ctx.font = "20px 'VT323',monospace"; ctx.fillText(String(score).padStart(6, "0"), CW / 2, 38);
  ctx.shadowBlur = 0;

  // Developer Info
  ctx.fillStyle = "rgba(176,196,222,0.85)";
  ctx.font = "11px 'VT323',monospace";
  ctx.textAlign = "center";
  ctx.fillText("Game được Phát triển bới", 540, 20);
  ctx.fillText("Nguyễn Quang Bình 51.SPTINA HCMUE", 540, 36);

  // Weapon timer bar
  if (p.hasWeapon && p.weaponType !== "none") {
    const wm = WEAPON_META[p.weaponType as Exclude<WeaponType, "none">];
    const ratio = p.weaponTimer / 600;
    ctx.fillStyle = "rgba(0,0,0,0.4)"; ctx.fillRect(CW - 146, 6, 134, 40);
    ctx.fillStyle = wm.color + "33"; ctx.fillRect(CW - 140, 26, 122, 14);
    ctx.fillStyle = wm.color; ctx.shadowColor = wm.color; ctx.shadowBlur = 8;
    ctx.fillRect(CW - 140, 26, Math.round(122 * ratio), 14);
    ctx.strokeStyle = wm.color; ctx.lineWidth = 1; ctx.shadowBlur = 0; ctx.strokeRect(CW - 140, 26, 122, 14);
    ctx.fillStyle = "#fff"; ctx.font = "13px 'VT323',monospace"; ctx.textAlign = "right";
    ctx.fillText(wm.label, CW - 10, 20);
    ctx.fillStyle = wm.color; ctx.fillText(`${Math.ceil(p.weaponTimer / 60)}s`, CW - 10, 48);
  }

  // Controls hint
  ctx.fillStyle = "rgba(0,0,0,0.45)"; ctx.fillRect(0, CH - 20, CW, 20);
  ctx.fillStyle = "rgba(176,196,222,0.5)"; ctx.font = "11px 'VT323',monospace"; ctx.textAlign = "center";
  ctx.fillText("WASD / PHÍM MŨI TÊN: DI CHUYỂN  •  W / SPACE: NHẢY  •  S: CÚI NGƯỜI / RƠI NHANH  •  CLICK CHUỘT: TẤN CÔNG", CW / 2, CH - 7);
}

// ─── React UI overlays ────────────────────────────────────────────────────────
function Overlay({ children }: { children: React.ReactNode }) {
  return (
    <div className="absolute inset-0 flex items-center justify-center"
      style={{ background: "rgba(6,6,32,0.9)", backdropFilter: "blur(3px)" }}>
      {children}
    </div>
  );
}

function PixelBtn({ children, onClick, color = "#4fc3f7" }: { children: React.ReactNode; onClick: () => void; color?: string }) {
  return (
    <button onClick={onClick}
      style={{ fontFamily: "'VT323',monospace", color, borderColor: color, fontSize: 16 }}
      className="px-6 py-2 border-2 bg-transparent cursor-pointer hover:bg-white/10 active:scale-95 select-none transition-all">
      {children}
    </button>
  );
}

function StartScreen({ onStart }: { onStart: () => void }) {
  return (
    <Overlay>
      <div className="flex flex-col items-center gap-4 text-center px-6">
        <div style={{ fontFamily: "'VT323',monospace" }}>
          <div style={{ color: "#ffd54f", fontSize: 32, textShadow: "0 0 20px #ffd54f", lineHeight: 1.4 }}>Math</div>
          <div style={{ color: "#4fc3f7", fontSize: 26, textShadow: "0 0 16px #4fc3f7", lineHeight: 1.4 }}>Adventure</div>
          <div style={{ color: "#f48fb1", fontSize: 14, marginTop: 4, opacity: 0.8 }}>Giải cứu Công chúa!</div>
        </div>

        {/* Weapon class showcase */}
        <div className="flex gap-3" style={{ fontFamily: "'VT323',monospace", fontSize: 12 }}>
          {(["archer", "warrior", "wizard"] as const).map(w => {
            const wm = WEAPON_META[w];
            return (
              <div key={w} className="border p-2 text-center flex flex-col gap-1"
                style={{ borderColor: wm.color + "60", color: wm.color, background: wm.color + "0d", minWidth: 100 }}>
                <div style={{ fontSize: 16 }}>{w === "archer" ? "🏹" : w === "warrior" ? "⚔️" : "🔮"}</div>
                <div>{w === "archer" ? "CUNG THỦ" : w === "warrior" ? "CHIẾN BINH" : "PHÙ THỦY"}</div>
                <div style={{ color: "rgba(255,255,255,0.5)", fontSize: 10 }}>
                  {w === "archer" ? "Bắn cung tên" : w === "warrior" ? "Chém cận chiến" : "Bắn phép thuật"}
                </div>
              </div>
            );
          })}
        </div>

        <div className="border border-[rgba(79,195,247,0.3)] p-4 text-left max-w-xs"
          style={{ fontFamily: "'VT323',monospace", fontSize: 12, color: "#b0c4de", lineHeight: 1.8 }}>
          <div style={{ color: "#4fc3f7", marginBottom: 6, fontSize: 16, textAlign: "center" }}>HƯỚNG DẪN CHƠI</div>
          <div>WASD / ← → ↑ — Di chuyển &amp; Nhảy</div>
          <div>S — Cúi người / Rơi nhanh</div>
          <div>🖱 CLICK — Tấn công (khi có vũ khí)</div>
          <div style={{ color: "#ffd54f", marginTop: 6 }}>Cụng khối ? → Giải câu hỏi Toán</div>
          <div style={{ color: "#a5d6a7" }}>✓ Đúng → Nhận vũ khí ngẫu nhiên!</div>
          <div style={{ color: "#ef9a9a" }}>✗ Sai → Quái vật mạnh lên</div>
        </div>

        <PixelBtn onClick={onStart} color="#ffd54f">▶ BẮT ĐẦU CHƠI</PixelBtn>
      </div>
    </Overlay>
  );
}

function WinScreen({ score, onRestart }: { score: number; onRestart: () => void }) {
  return (
    <Overlay>
      <div className="flex flex-col items-center gap-6 text-center">
        <div style={{ fontFamily: "'VT323',monospace" }}>
          <div style={{ color: "#f48fb1", fontSize: 30, textShadow: "0 0 24px #f48fb1", lineHeight: 1.8 }}>BẠN ĐÃ CHIẾN THẮNG!</div>
          <div style={{ color: "#ffd54f", fontSize: 16, marginTop: 6 }}>Công chúa đã được giải cứu!</div>
          <div style={{ color: "#4fc3f7", fontSize: 14, marginTop: 16 }}>ĐIỂM SỐ CHUNG CUỘC</div>
          <div style={{ color: "#ffd54f", fontSize: 32, marginTop: 8, textShadow: "0 0 16px #ffd54f" }}>{String(score).padStart(6, "0")}</div>
        </div>
        <PixelBtn onClick={onRestart} color="#f48fb1">▶ CHƠI LẠI</PixelBtn>
      </div>
    </Overlay>
  );
}

function LoseScreen({ score, onRestart }: { score: number; onRestart: () => void }) {
  return (
    <Overlay>
      <div className="flex flex-col items-center gap-6 text-center">
        <div style={{ fontFamily: "'VT323',monospace" }}>
          <div style={{ color: "#ef5350", fontSize: 30, textShadow: "0 0 24px #ef5350", lineHeight: 1.8 }}>TRÒ CHƠI KẾT THÚC</div>
          <div style={{ color: "#b0c4de", fontSize: 14, marginTop: 8 }}>Công chúa vẫn đang đợi bạn giải cứu...</div>
          <div style={{ color: "#4fc3f7", fontSize: 14, marginTop: 16 }}>ĐIỂM SỐ</div>
          <div style={{ color: "#ffd54f", fontSize: 30, marginTop: 8 }}>{String(score).padStart(6, "0")}</div>
        </div>
        <PixelBtn onClick={onRestart} color="#ef5350">▶ THỬ LẠI</PixelBtn>
      </div>
    </Overlay>
  );
}

function QuizOverlay({ quiz, onAnswer }: { quiz: QuizState; onAnswer: (i: number) => void }) {
  const q = quiz.question!;
  const labels = ["", "⭐ DỄ", "⭐⭐ TRUNG BÌNH", "⭐⭐⭐ KHÓ", "⭐⭐⭐⭐ CHUYÊN GIA"];
  const colors = ["", "#a5d6a7", "#ffd54f", "#ff8a65", "#ef5350"];
  return (
    <Overlay>
      <div className="flex flex-col gap-5 w-full max-w-lg px-6" style={{ fontFamily: "'VT323',monospace" }}>
        <div className="border-4 border-[#ffd54f] p-5 bg-[#060620]" style={{ boxShadow: "0 0 25px rgba(255,213,79,0.25)" }}>
          <div style={{ color: colors[quiz.difficulty] || "#ef5350", fontSize: 18, marginBottom: 4 }}>{labels[quiz.difficulty] || "CHUYÊN GIA"}</div>
          <div style={{ color: "#4fc3f7", fontSize: 14, marginBottom: 8 }}>⚠ TẠM DỪNG — Trả lời để tiếp tục!</div>
          <div style={{ color: "#e8f4f8", fontSize: 26, lineHeight: 1.4, whiteSpace: "pre-line" }}>{q.question}</div>
        </div>
        <div className="flex gap-3 text-center" style={{ fontSize: 13 }}>
          <div className="flex-1 border-2 border-[rgba(165,214,167,0.5)] py-2.5" style={{ color: "#a5d6a7", background: "rgba(165,214,167,0.08)" }}>
            ✓ ĐÚNG<br /><span style={{ color: "#81c784", fontSize: 11 }}>Nhận Vũ Khí!</span>
          </div>
          <div className="flex-1 border-2 border-[rgba(239,83,80,0.5)] py-2.5" style={{ color: "#ef9a9a", background: "rgba(239,83,80,0.08)" }}>
            ✗ SAI<br /><span style={{ color: "#ef5350", fontSize: 11 }}>Quái Vật Mạnh Hơn!</span>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {q.options.map((opt, i) => (
            <button key={i} onClick={() => onAnswer(i)}
              style={{ fontFamily: "'VT323',monospace", fontSize: 24, color: "#ffd54f", borderColor: "#ffd54f" }}
              className="border-2 py-3 bg-[#060620] cursor-pointer hover:bg-[rgba(255,213,79,0.18)] active:scale-95 select-none transition-all">
              {opt}
            </button>
          ))}
        </div>
      </div>
    </Overlay>
  );
}

function HelpOverlay({ onClose }: { onClose: () => void }) {
  return (
    <Overlay>
      <div className="flex flex-col items-center gap-4 text-left max-w-lg px-6 py-4 border-4 border-[#4fc3f7] bg-[#060620]"
        style={{ fontFamily: "'VT323',monospace", color: "#b0c4de" }}>
        <div className="text-center w-full" style={{ marginBottom: 4 }}>
          <div style={{ color: "#ffd54f", fontSize: 18, textShadow: "0 0 10px #ffd54f", lineHeight: 1.6 }}>TOÁN HỌC PHIÊU LƯU</div>
          <div style={{ color: "#4fc3f7", fontSize: 14, marginTop: 4 }}>GIỚI THIỆU &amp; HƯỚNG DẪN</div>
        </div>

        <div className="border-t-2 border-[rgba(79,195,247,0.3)] w-full my-1"></div>

        <div style={{ fontSize: 11, lineHeight: 1.8 }}>
          <div style={{ color: "#4fc3f7", marginBottom: 4, fontSize: 13 }}>✦ GIỚI THIỆU TRÒ CHƠI</div>
          <p style={{ marginBottom: 12 }}>
            Chào mừng bạn đến với Math Adventure! Đây là game đi cảnh 2D kết hợp giải toán. Hãy vượt qua thử thách để cứu Công chúa!
          </p>

          <div style={{ color: "#4fc3f7", marginBottom: 4, fontSize: 13 }}>✦ CÁCH ĐIỀU KHIỂN</div>
          <ul style={{ marginBottom: 12, listStyleType: "square", paddingLeft: 12 }}>
            <li><b style={{ color: "#ffd54f" }}>Di chuyển:</b> Dùng phím <b style={{ color: "#fff" }}>WASD</b> hoặc các phím mũi tên.</li>
            <li><b style={{ color: "#ffd54f" }}>Nhảy:</b> Phím <b style={{ color: "#fff" }}>SPACE</b> (khoảng trắng) hoặc phím <b style={{ color: "#fff" }}>W</b>.</li>
            <li><b style={{ color: "#ffd54f" }}>Cúi người / Rơi nhanh:</b> Phím <b style={{ color: "#fff" }}>S</b>.</li>
            <li><b style={{ color: "#ffd54f" }}>Tấn công:</b> <b style={{ color: "#fff" }}>CLICK CHUỘT TRÁI</b> (khi được trang bị vũ khí).</li>
          </ul>

          <div style={{ color: "#4fc3f7", marginBottom: 4, fontSize: 13 }}>✦ CƠ CHẾ ĐẶC BIỆT</div>
          <ul style={{ listStyleType: "square", paddingLeft: 12 }}>
            <li>Nhảy húc đầu vào <b style={{ color: "#ffd54f" }}>Khối câu hỏi (?)</b> để kích hoạt bài kiểm tra Toán học.</li>
            <li><b style={{ color: "#a5d6a7" }}>TRẢ LỜI ĐÚNG:</b> Được hóa thân thành nhân vật có vũ khí (Chiến binh ⚔️ hoặc Cung thủ 🏹) để gây sát thương tiêu diệt quái vật.</li>
            <li><b style={{ color: "#ef9a9a" }}>TRẢ LỜI SAI:</b> Không gây được sát thương và quái vật sẽ bị <b style={{ color: "#ef5350" }}>BUFF chỉ số</b> chạy nhanh hơn, mạnh hơn!</li>
          </ul>
        </div>

        <div className="border-t-2 border-[rgba(79,195,247,0.3)] w-full my-1"></div>

        <PixelBtn onClick={onClose} color="#4fc3f7">▶ QUAY LẠI GAME</PixelBtn>
      </div>
    </Overlay>
  );
}

function MobileBtn({ label, keysRef, keyName }: { label: string; keysRef: React.MutableRefObject<Set<string>>; keyName: string }) {
  return (
    <button
      onPointerDown={() => keysRef.current.add(keyName)}
      onPointerUp={() => keysRef.current.delete(keyName)}
      onPointerLeave={() => keysRef.current.delete(keyName)}
      style={{ fontFamily: "'VT323',monospace", fontSize: 20, color: "#4fc3f7", borderColor: "#4fc3f7" }}
      className="w-14 h-14 border-2 bg-transparent active:bg-[rgba(79,195,247,0.2)] select-none touch-none">
      {label}
    </button>
  );
}


// ─── Main App ─────────────────────────────────────────────────────────────────
function makeInitPlayer(): Player {
  return {
    x: 100, y: GROUND_Y - 50, vx: 0, vy: 0,
    onGround: false, facingRight: true,
    hasWeapon: false, weaponTimer: 0, weaponType: "none",
    health: 3, invincible: 0, w: 32, h: 48,
    crouching: false, attackCooldown: 0,
    animState: "idle", animFrame: 0, animFrameTimer: 0,
    isOneShot: false, attackVariant: 0,
  };
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<"start" | "playing" | "paused" | "win" | "lose">("start");
  const [screen, setScreen] = useState<typeof stateRef.current>("start");
  const [quiz, setQuiz] = useState<QuizState>({ active: false, question: null, monsterId: null, blockId: null, difficulty: 1 });
  const [score, setScore] = useState(0);
  const [showHelp, setShowHelp] = useState(false);

  const playerRef = useRef<Player>(makeInitPlayer());
  const { monsters: initM, blocks: initB } = makeMonstersAndBlocks();
  const monstersRef = useRef<Monster[]>(initM);
  const blocksRef = useRef<MathBlock[]>(initB);
  const heartRef = useRef<HeartPickup>(makeHeartPickup());
  const bulletsRef = useRef<Bullet[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const starsRef = useRef<ShootingStar[]>([]);
  const cameraRef = useRef(0);
  const keysRef = useRef(new Set<string>());
  const scoreRef = useRef(0);
  const rafRef = useRef(0);
  const bulletIdRef = useRef(0);
  const lastStarRef = useRef(0);

  // Loaded sprite images
  const spritesRef = useRef<SpriteImages>({});

  const PRINCESS_X = MAP_W - 200;
  const PRINCESS_Y = GROUND_Y - 70;

  // ── Load sprite images once on mount ─────────────────────────────────────
  useEffect(() => {
    const entries: [string, string][] = [
      ["archerIdle", archerIdleSrc as string],
      ["archerRun", archerRunSrc as string],
      ["archerShoot", archerShootSrc as string],
      ["arrow", arrowSrc as string],
      ["heroKnight", heroKnightSrc as string],
      ["heroKnightBlock", heroKnightBlockSrc as string],
      ["heroKnightDeath", heroKnightDeathSrc as string],
      ["heroNoWeaponIdle", heroNoWeaponIdleSrc as string],
      ["heroNoWeaponRun", heroNoWeaponRunSrc as string],
      ["heroNoWeaponJump", heroNoWeaponJumpSrc as string],
      ["heroNoWeaponFall", heroNoWeaponFallSrc as string],
      // Terrain
      ["rock1", rock1Src as string],
      ["rock2", rock2Src as string],
      ["rock3", rock3Src as string],
      ["rock4", rock4Src as string],
      ["cloud01", cloud01Src as string],
      ["cloud03", cloud03Src as string],
      ["cloud04", cloud04Src as string],
      ["tilemap", tilemapSrc as string],
      ["batFly", batFlySrc as string],
      ["batAttack", batAttackSrc as string],
      ["batFlyToFall", batFlyToFallSrc as string],
      ["batFall", batFallSrc as string],
      ["batHurt", batHurtSrc as string],
      ["batDeath", batDeathSrc as string],
      ["ratIdle", ratIdleSrc as string],
      ["ratRun", ratRunSrc as string],
      ["ratAtk", ratAtkSrc as string],
      ["ratDeath", ratDeathSrc as string],
      ["ratHurt", ratHurtSrc as string],
      ["mimicIdle", mimicIdleSrc as string],
      ["mimicWalk", mimicWalkSrc as string],
      ["mimicAttack", mimicAttackSrc as string],
      ["mimicDeath", mimicDeathSrc as string],
      ["mimicHurt", mimicHurtSrc as string],
      ["slimeIdle", slimeIdleSrc as string],
      ["slimeWalk", slimeWalkSrc as string],
      ["slimeAttack", slimeAttackSrc as string],
      ["slimeDeath", slimeDeathSrc as string],
      ["slimeHurt", slimeHurtSrc as string],
      ["wizardAttack", wizardAttackSrc as string],
      ["wizardIdle", wizardIdleSrc as string],
      ["wizardDeath", wizardDeathSrc as string],
      ["wizardJump", wizardJumpSrc as string],
      ["wizardHurt", wizardHurtSrc as string],
    ];
    entries.forEach(([key, src]) => {
      const img = new Image();
      img.src = src;
      spritesRef.current[key] = img;
    });
  }, []);

  // ── Render one frame ──────────────────────────────────────────────────────
  const render = useCallback((t: number) => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    const p = playerRef.current;
    const camX = cameraRef.current;

    ctx.clearRect(0, 0, CW, CH);
    drawBackground(ctx, camX, t, starsRef.current, spritesRef.current);

    ctx.save();
    ctx.translate(-camX, 0);

    drawStalactites(ctx, t);
    drawPlatforms(ctx, t, camX, spritesRef.current);
    drawDecorations(ctx, spritesRef.current, camX);
    drawPrincess(ctx, PRINCESS_X, PRINCESS_Y, t);
    blocksRef.current.forEach(b => drawMathBlock(ctx, b, t));
    drawHeartPickup(ctx, heartRef.current, t);
    monstersRef.current.forEach(m => drawMonster(ctx, m, t, spritesRef.current));

    // Projectiles
    const arrowImg = spritesRef.current["arrow"];
    bulletsRef.current.forEach(b => {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(Math.atan2(b.vy, b.vx));
      if (b.type === "arrow") {
        if (arrowImg && arrowImg.complete && arrowImg.naturalWidth > 0) {
          ctx.drawImage(arrowImg, -20, -12, 40, 24);
        } else {
          // Fallback arrow shape
          ctx.shadowColor = "#a5d6a7"; ctx.shadowBlur = 8;
          ctx.fillStyle = "#8d6e63"; ctx.fillRect(-14, -2, 28, 4);
          ctx.fillStyle = "#a5d6a7";
          ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(8, -5); ctx.lineTo(8, 5); ctx.closePath(); ctx.fill();
          ctx.shadowBlur = 0;
        }
      } else if (b.type === "spell") {
        // Glowing purple magic orb
        ctx.shadowColor = "#e040fb";
        ctx.shadowBlur = 12;
        const grad = ctx.createRadialGradient(0, 0, 1, 0, 0, 8);
        grad.addColorStop(0, "#ffffff");
        grad.addColorStop(0.3, "#e040fb");
        grad.addColorStop(0.8, "#6a1b9a");
        grad.addColorStop(1, "transparent");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, 8, 0, Math.PI * 2);
        ctx.fill();

        // Magic spark trails
        ctx.shadowBlur = 0;
        ctx.fillStyle = "rgba(224, 64, 251, 0.6)";
        ctx.beginPath();
        ctx.arc(-8, -3, 2, 0, Math.PI * 2);
        ctx.arc(-12, 2, 1.5, 0, Math.PI * 2);
        ctx.arc(-6, 4, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    });

    drawParticles(ctx, particlesRef.current);
    drawPlayer(ctx, p, t, spritesRef.current);
    ctx.restore();

    drawHUD(ctx, p, scoreRef.current);
  }, [PRINCESS_X, PRINCESS_Y]);

  const deactivateMonsterBlock = useCallback((monsterId: number) => {
    blocksRef.current.forEach(block => {
      if (block.monsterId === monsterId) {
        block.active = false;
        block.hit = true;
      }
    });
  }, []);

  // ── Attack handler (mouse click) ──────────────────────────────────────────
  const doAttack = useCallback(() => {
    const p = playerRef.current;
    if (!p.hasWeapon || p.weaponType === "none" || p.attackCooldown > 0 || p.isOneShot || stateRef.current !== "playing") return;

    const wm = WEAPON_META[p.weaponType as Exclude<WeaponType, "none">];
    p.attackCooldown = wm.cooldown;

    if (p.weaponType === "wizard") {
      p.animState = "shoot";
      p.animFrame = 0;
      p.animFrameTimer = 0;
      p.isOneShot = true;
      // Spawn spell projectile
      bulletsRef.current.push({
        id: bulletIdRef.current++,
        x: p.x + (p.facingRight ? p.w + 8 : -8),
        y: p.y + 16,
        vx: p.facingRight ? 10 : -10,
        vy: -0.2,
        type: "spell",
      });
      // Spell particles
      spawnParticles(particlesRef.current, p.x + (p.facingRight ? p.w + 8 : -8), p.y + 16, 6, "#e040fb", 2.2, 1, false);
    }

    if (p.weaponType === "archer") {
      // Start shoot animation (one-shot)
      p.animState = "shoot";
      p.animFrame = 0;
      p.animFrameTimer = 0;
      p.isOneShot = true;
      // Spawn arrow immediately
      bulletsRef.current.push({
        id: bulletIdRef.current++,
        x: p.x + (p.facingRight ? p.w + 8 : -8),
        y: p.y + 24,
        vx: p.facingRight ? 9 : -9,
        vy: -0.4,
        type: "arrow",
      });
      // Bow release particles
      spawnParticles(particlesRef.current, p.x + (p.facingRight ? p.w + 8 : -8), p.y + 24, 5, "#a5d6a7", 2, 1, false);
    }

    if (p.weaponType === "warrior") {
      // Alternate attack1 / attack2
      const variant = p.attackVariant;
      p.animState = variant === 0 ? "attack1" : "attack2";
      p.attackVariant = 1 - variant;
      p.animFrame = 0;
      p.animFrameTimer = 0;
      p.isOneShot = true;

      // Immediate melee damage + slash effect
      const cy = p.y + p.h / 2;
      const fx = p.x + (p.facingRight ? p.w + 18 : -18);
      spawnSlash(particlesRef.current, fx, cy, p.facingRight, "#e0e0e0");

      const reach = p.facingRight
        ? [p.x + p.w - 4, p.x + p.w + 62]
        : [p.x - 62, p.x + 4];

      monstersRef.current.forEach(m => {
        if (!m.alive || m.dying) return;
        if (m.x + m.w > reach[0] && m.x < reach[1] && m.y < cy + 32 && m.y + m.h > cy - 32) {
          const killed = applyMonsterHit(m);
          const dc1 = monsterHitColor(m.monsterType);
          spawnParticles(particlesRef.current, m.x + m.w / 2, m.y + m.h / 2, killed ? 14 : 7, dc1, killed ? 4.5 : 2.8);
          spawnParticles(particlesRef.current, m.x + m.w / 2, m.y + m.h / 2, killed ? 6 : 3, "#ffffff", 2, 0.7, false);
          if (killed) {
            deactivateMonsterBlock(m.id);
            scoreRef.current += 150 * (m.buffCount + 1);
            setScore(scoreRef.current);
          }
        }
      });
    }
  }, [deactivateMonsterBlock]);

  // ── Game loop ─────────────────────────────────────────────────────────────
  const loop = useCallback(() => {
    if (stateRef.current !== "playing") return;

    const p = playerRef.current;
    const blocks = blocksRef.current;
    const monsters = monstersRef.current;
    const keys = keysRef.current;
    const now = performance.now();

    // ── Shooting stars ──────────────────────────────────────────────────────
    if (now - lastStarRef.current > 3500 + Math.random() * 4000) {
      lastStarRef.current = now;
      const spd = 6 + Math.random() * 8, ang = Math.PI / 6 + Math.random() * (Math.PI / 6);
      starsRef.current.push({
        id: _pid++, x: Math.random() * CW, y: Math.random() * 100,
        vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, life: 1.2, maxLife: 1.2
      });
    }
    starsRef.current = starsRef.current.filter(s => { s.x += s.vx; s.y += s.vy; s.life -= 0.016; return s.life > 0 && s.x < CW + 100 && s.y < CH; });

    // ── Particles ───────────────────────────────────────────────────────────
    particlesRef.current = particlesRef.current.filter(pt => {
      pt.x += pt.vx; pt.y += pt.vy;
      if (pt.useGravity) pt.vy += 0.15;
      pt.vx *= 0.92; if (!pt.useGravity) pt.vy *= 0.92;
      pt.life -= 0.04;
      return pt.life > 0;
    });

    // ── Input ───────────────────────────────────────────────────────────────
    const left = keys.has("ArrowLeft") || keys.has("a") || keys.has("A");
    const right = keys.has("ArrowRight") || keys.has("d") || keys.has("D");
    const jump = keys.has("ArrowUp") || keys.has("w") || keys.has("W") || keys.has(" ");
    const crouch = keys.has("s") || keys.has("S");

    p.crouching = crouch && p.onGround;
    const spd = p.crouching ? PLAYER_SPEED * 0.4 : PLAYER_SPEED;
    p.vx = 0;
    if (left) { p.vx = -spd; p.facingRight = false; }
    if (right) { p.vx = spd; p.facingRight = true; }
    if (jump && p.onGround && !p.crouching) { p.vy = JUMP_FORCE; p.onGround = false; }
    if (crouch && !p.onGround && p.vy < 6) p.vy += 1.2; // fast fall

    if (p.attackCooldown > 0) p.attackCooldown--;

    // Weapon timer
    if (p.hasWeapon) {
      p.weaponTimer--;
      if (p.weaponTimer <= 0) {
        p.hasWeapon = false;
        p.weaponType = "none";
        p.isOneShot = false;
      }
    }

    // ── Sprite animation state machine ──────────────────────────────────────
    // Determine target state (don't override a one-shot anim)
    if (!p.isOneShot) {
      let target: AnimState;
      if (!p.onGround) {
        target = p.vy < 0 ? "jump" : "fall";
      } else if ((p.weaponType === "warrior" || p.weaponType === "none") && p.crouching) {
        target = "guard";
      } else if (left || right) {
        target = "run";
      } else {
        target = "idle";
      }

      if (target !== p.animState) {
        p.animState = target;
        p.animFrame = 0;
        p.animFrameTimer = 0;
      }
    }

    // Advance animation frame
    const cfg = ANIM_CFG[p.weaponType][p.animState];
    if (cfg) {
      p.animFrameTimer++;
      if (p.animFrameTimer >= cfg.tickRate) {
        p.animFrameTimer = 0;
        p.animFrame++;
        if (p.animFrame >= cfg.frames) {
          p.animFrame = 0;
          if (p.isOneShot) {
            // One-shot finished → return to idle/run
            p.isOneShot = false;
            p.animState = (left || right) ? "run" : "idle";
          }
        }
      }
    }

    // ── Physics ─────────────────────────────────────────────────────────────
    p.vy = Math.min(p.vy + GRAVITY, 18);
    p.x += p.vx; p.y += p.vy;
    p.x = Math.max(0, Math.min(p.x, MAP_W - p.w));

    // Platform collision
    p.onGround = false;
    const effH = p.crouching ? 30 : p.h;
    const effY = p.y + (p.h - effH);
    PLATFORMS.forEach(pl => {
      if (p.x + p.w > pl.x && p.x < pl.x + pl.w &&
        effY + effH > pl.y && effY + effH < pl.y + pl.h + Math.abs(p.vy) + 2 && p.vy >= 0) {
        p.y = pl.y - effH - (p.h - effH);
        p.vy = 0; p.onGround = true;
      }
    });

    cameraRef.current = Math.max(0, Math.min(p.x - CW / 3, MAP_W - CW));
    if (p.invincible > 0) p.invincible--;

    const heart = heartRef.current;
    if (heart.active &&
      p.x + p.w > heart.x - 18 && p.x < heart.x + 18 &&
      p.y + p.h > heart.y - 12 && p.y < heart.y + 28) {
      heart.active = false;
      if (p.health < 3) {
        p.health++;
        spawnParticles(particlesRef.current, heart.x, heart.y, 16, "#ff4f86", 3.2, 1, false);
      } else {
        spawnParticles(particlesRef.current, heart.x, heart.y, 8, "#ffffff", 2, 0.6, false);
      }
    }

    // ── Projectiles ─────────────────────────────────────────────────────────
    bulletsRef.current = bulletsRef.current.filter(b => {
      b.x += b.vx;
      b.y += b.vy;
      if (b.type === "arrow") {
        b.vy += 0.06;
      } else if (b.type === "spell") {
        b.vy += 0.015;
      }
      if (b.x < cameraRef.current - 200 || b.x > cameraRef.current + CW + 200 || b.y > CH) return false;
      let alive = true;
      monsters.forEach(m => {
        if (!m.alive || m.dying || !alive) return;
        if (b.x > m.x && b.x < m.x + m.w && b.y > m.y && b.y < m.y + m.h) {
          const killed = applyMonsterHit(m);
          alive = false;
          const dc2 = monsterHitColor(m.monsterType);
          spawnParticles(particlesRef.current, m.x + m.w / 2, m.y + m.h / 2, killed ? 12 : 6, dc2, killed ? 4 : 2.6);
          spawnParticles(particlesRef.current, m.x + m.w / 2, m.y + m.h / 2, killed ? 5 : 3, "#ffffff", 1.8, 0.6, false);
          if (killed) {
            deactivateMonsterBlock(m.id);
            scoreRef.current += 120 * (m.buffCount + 1);
            setScore(scoreRef.current);
          }
        }
      });
      return alive;
    });

    // ── Monsters ────────────────────────────────────────────────────────────
    const playerCX = p.x + p.w / 2;
    monsters.forEach(m => {
      // ── Death animation (plays out then removes) ──
      if (m.dying) {
        if (m.monsterType === "bat") {
          // Bat: 3-phase death sequence (flyToFall→fall→death = 3+5+4 = 12 total)
          m.animFrameTimer++;
          const tr = m.animFrame >= 8 ? 9 : 6;
          if (m.animFrameTimer >= tr) {
            m.animFrameTimer = 0;
            m.animFrame++;
            // Fall phase: bat drops down
            if (m.animFrame >= 3 && m.animFrame < 8) {
              m.y = Math.min(m.y + 4, GROUND_Y - m.h);
            }
            if (m.animFrame >= 12) m.alive = false;
          }
        } else if (m.monsterType === "mimic" || m.monsterType === "slime") {
          const cfg = m.monsterType === "mimic" ? MIMIC_ANIM.death : SLIME_ANIM.death;
          m.animFrameTimer++;
          if (m.animFrameTimer >= cfg.tickRate) {
            m.animFrameTimer = 0;
            m.animFrame++;
            if (m.animFrame >= cfg.frames) m.alive = false;
          }
        } else {
          m.animFrameTimer++;
          if (m.animFrameTimer >= RAT_ANIM.death.tickRate) {
            m.animFrameTimer = 0;
            m.animFrame++;
            if (m.animFrame >= RAT_ANIM.death.frames) m.alive = false;
          }
        }
        return; // no movement or collision while dying
      }
      if (!m.alive) return;

      if (m.hitFlash > 0) m.hitFlash--;

      // ── Determine movement ──
      const monCX = m.x + m.w / 2;
      const dist = Math.abs(playerCX - monCX);
      let moveSpd = m.speed;

      // Aggro zone: expands when monster is buffed; all monsters can chase
      const aggroRange = 190 + m.buffCount * 70;
      const nowAggro = dist < aggroRange;

      // Newly aggroed this frame → trigger "!" effect + spawn alert particles
      if (nowAggro && !m.aggroed) {
        m.aggroTimer = 90; // show "!" for ~1.5s
        spawnParticles(particlesRef.current, monCX, m.y - 10, 6, "#ff1744", 2.5, 1.2, false);
      }
      m.aggroed = nowAggro;
      if (m.aggroTimer > 0) m.aggroTimer--;

      if (nowAggro) {
        // Player spotted — chase!
        m.dir = playerCX > monCX ? 1 : -1;
        moveSpd = m.speed * (1 + m.intelligence * 0.15);
      } else {
        // Outside range — patrol as normal
        if (m.x >= m.patrolCenter + m.range / 2) m.dir = -1;
        else if (m.x <= m.patrolCenter - m.range / 2) m.dir = 1;
      }
      m.x += m.dir * moveSpd;
      m.x = Math.max(10, Math.min(m.x, MAP_W - m.w - 10));

      if (m.monsterType === "bat") {
        // ── Bat hovers above its platform, dives slightly when aggroed ──────
        // groundY = platformSurface - 36, so platformSurface = groundY + 36
        const hoverBase = m.groundY + 36 - 55 + Math.sin(now / 460 + m.id * 1.3) * 18;
        if (m.aggroed && dist < 160) {
          // Dive toward player y (clamped within hover zone ±35px)
          const dy = (p.y + p.h / 2) - (m.y + m.h / 2);
          m.y += Math.sign(dy) * Math.min(Math.abs(dy) * 0.06, 1.2);
          m.y = Math.max(hoverBase - 35, Math.min(m.y, hoverBase + 35));
        } else {
          m.y = hoverBase;
        }
        // Bat stays within platform bounds (same as patrol range)
        const left = m.patrolCenter - m.range / 2;
        const right = m.patrolCenter + m.range / 2;
        if (m.x <= left) { m.x = left; m.dir = 1; }
        if (m.x + m.w >= right) { m.x = right - m.w; m.dir = -1; }
      } else {
        // ── Ground monster: pin to its surface ───────────────────────────────
        m.y = m.groundY;
        // If elevated monster is near platform edge, clamp it
        if (m.groundY < GROUND_Y - 40) {
          for (const pl of PLATFORMS) {
            const surfY = pl.y - m.h;
            if (Math.abs(m.groundY - surfY) < 6 &&
              m.x + m.w > pl.x && m.x < pl.x + pl.w) {
              const edge = 8;
              if (m.x < pl.x + edge) { m.x = pl.x + edge; m.dir = 1; }
              if (m.x + m.w > pl.x + pl.w - edge) { m.x = pl.x + pl.w - m.w - edge; m.dir = -1; }
              break;
            }
          }
        }
      }

      // Sync math block — float 50px ahead of monster in movement direction
      const block = blocks.find(b => b.monsterId === m.id);
      if (block && block.active && !block.hit) {
        block.x = m.x + m.w / 2 + m.dir * 52;
        block.y = m.y - 18; // just above monster head, moves with it
      }

      // ── Determine animation state ──
      let targetAnim: MonsterAnimState;
      if (m.hitFlash > 0) {
        targetAnim = "hurt";
      } else if (dist < 55 && p.x + p.w > m.x && p.x < m.x + m.w) {
        targetAnim = "attack";
      } else if (Math.abs(m.dir * moveSpd) > 0.1) {
        targetAnim = "run";
      } else {
        targetAnim = "idle";
      }

      if (targetAnim !== m.animState) {
        m.animState = targetAnim; m.animFrame = 0; m.animFrameTimer = 0;
      }

      // Advance animation frame — sprite monsters use their own frame counts
      if (m.monsterType === "bat") {
        const batFrames = { idle: 11, run: 11, attack: 11, hurt: 3, death: 12 };
        const batRate = { idle: 4, run: 4, attack: 4, hurt: 5, death: 6 };
        const totalF = batFrames[m.animState] ?? 11;
        const rate = batRate[m.animState] ?? 4;
        m.animFrameTimer++;
        if (m.animFrameTimer >= rate) {
          m.animFrameTimer = 0;
          m.animFrame++;
          if (m.animFrame >= totalF) {
            m.animFrame = (m.animState === "run" || m.animState === "idle") ? 0 : totalF - 1;
            if (m.animState === "attack" || m.animState === "hurt") {
              m.animState = "run"; m.animFrame = 0;
            }
          }
        }
      } else if (m.monsterType === "mimic" || m.monsterType === "slime") {
        const cfg = m.monsterType === "mimic" ? MIMIC_ANIM[m.animState] : SLIME_ANIM[m.animState];
        m.animFrameTimer++;
        if (m.animFrameTimer >= cfg.tickRate) {
          m.animFrameTimer = 0;
          m.animFrame++;
          if (m.animFrame >= cfg.frames) {
            m.animFrame = cfg.loop ? 0 : cfg.frames - 1;
            if (m.animState === "attack") { m.animState = "run"; m.animFrame = 0; }
            if (m.animState === "hurt") { m.animState = "run"; m.animFrame = 0; }
          }
        }
      } else {
        const cfg = RAT_ANIM[m.animState];
        m.animFrameTimer++;
        if (m.animFrameTimer >= cfg.tickRate) {
          m.animFrameTimer = 0;
          m.animFrame++;
          if (m.animFrame >= cfg.frames) {
            m.animFrame = cfg.loop ? 0 : cfg.frames - 1;
            if (m.animState === "attack") { m.animState = "run"; m.animFrame = 0; }
            if (m.animState === "hurt") { m.animState = "run"; m.animFrame = 0; }
          }
        }
      }

      // ── Player collision (damage) ──
      if (p.invincible === 0 &&
        p.x + p.w - 6 > m.x && p.x + 6 < m.x + m.w &&
        p.y + p.h > m.y + 4 && p.y < m.y + m.h) {
        p.health -= m.damage;
        p.invincible = 100;
        setScore(scoreRef.current);
        spawnParticles(particlesRef.current, p.x + p.w / 2, p.y + p.h / 2, 8, "#ef5350", 3);
        if (p.health <= 0) { stateRef.current = "lose"; setScreen("lose"); return; }
      }
    });

    // ── Math blocks — simple touch triggers quiz ─────────────────────────────
    blocks.forEach(block => {
      if (!block.active || block.hit) return;
      const fy = block.y + Math.sin(now / 400 + block.floatBase) * 4;
      // AABB overlap — any contact counts (no jump required)
      if (
        p.x + p.w > block.x - 22 && p.x < block.x + 22 &&
        p.y + p.h > fy - 22 && p.y < fy + 22
      ) {
        block.hit = true; block.active = false;
        const difficulty = Math.min(4, Math.floor(block.id / 2) + 1);
        stateRef.current = "paused"; setScreen("paused");
        setQuiz({ active: true, question: generateQuestion(difficulty), monsterId: block.monsterId, blockId: block.id, difficulty });
      }
    });

    // ── Win ─────────────────────────────────────────────────────────────────
    if (p.x + p.w > PRINCESS_X && p.x < PRINCESS_X + 34 && p.y + p.h > PRINCESS_Y && p.y < PRINCESS_Y + 58) {
      stateRef.current = "win"; setScreen("win");
    }

    render(now);
    rafRef.current = requestAnimationFrame(loop);
  }, [render, PRINCESS_X, PRINCESS_Y, deactivateMonsterBlock]);

  // ── Answer handler ────────────────────────────────────────────────────────
  const handleAnswer = useCallback((idx: number) => {
    const q = quiz.question; if (!q) return;
    const correct = idx === q.correctIndex;
    const p = playerRef.current;

    if (correct) {
      const weapon = getRandomWeapon();      // ← named export
      p.hasWeapon = true;
      p.weaponTimer = 600;                   // 10 seconds @ 60fps
      p.weaponType = weapon;
      p.animState = "idle";
      p.animFrame = 0;
      p.animFrameTimer = 0;
      p.isOneShot = false;
      p.attackCooldown = 0;
      scoreRef.current += 200; setScore(scoreRef.current);
    } else {
      const m = monstersRef.current.find(mm => mm.id === quiz.monsterId);
      if (m) {
        m.buffCount++;
        m.speed = Math.min(m.speed * 2, 8);
        m.intelligence = Math.min(m.intelligence * 2, 4);
        m.damage = Math.min(m.damage + 1, 3);
        m.buffed = true;
      }
    }
    setQuiz({ active: false, question: null, monsterId: null, blockId: null, difficulty: 1 });
    keysRef.current.clear();
    stateRef.current = "playing"; setScreen("playing");
  }, [quiz]);

  // ── Start / restart ───────────────────────────────────────────────────────
  const startGame = useCallback(() => {
    playerRef.current = makeInitPlayer();
    const { monsters, blocks } = makeMonstersAndBlocks();
    monstersRef.current = monsters; blocksRef.current = blocks;
    heartRef.current = makeHeartPickup();
    bulletsRef.current = []; particlesRef.current = []; starsRef.current = [];
    cameraRef.current = 0; scoreRef.current = 0;
    setScore(0);
    setQuiz({ active: false, question: null, monsterId: null, blockId: null, difficulty: 1 });
    keysRef.current.clear();
    stateRef.current = "playing"; setScreen("playing");
  }, []);

  // ── Keyboard ─────────────────────────────────────────────────────────────
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      keysRef.current.add(e.key);
      if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " "].includes(e.key)) e.preventDefault();
    };
    const up = (e: KeyboardEvent) => keysRef.current.delete(e.key);
    const blur = () => keysRef.current.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); window.removeEventListener("blur", blur); };
  }, []);

  // ── Mouse attack ─────────────────────────────────────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const onClick = (e: MouseEvent) => { e.preventDefault(); doAttack(); };
    canvas.addEventListener("mousedown", onClick);
    return () => canvas.removeEventListener("mousedown", onClick);
  }, [doAttack]);

  // ── RAF ───────────────────────────────────────────────────────────────────
  useEffect(() => {
    cancelAnimationFrame(rafRef.current);
    if (screen === "playing" && !showHelp) rafRef.current = requestAnimationFrame(loop);
    else render(performance.now());
    return () => cancelAnimationFrame(rafRef.current);
  }, [screen, showHelp, loop, render]);

  // ── JSX ───────────────────────────────────────────────────────────────────
  return (
    <div className="size-full flex flex-col items-center justify-center min-h-screen py-4"
      style={{ background: "#060620", fontFamily: "'VT323',monospace" }}>
      <div className="relative" style={{
        width: "calc(100vw - 200px)",
        maxWidth: "calc((100vh - 220px) * 16 / 9)",
        aspectRatio: "16 / 9",
        minWidth: "min(320px, 100vw - 40px)"
      }}>
        <canvas ref={canvasRef} width={CW} height={CH}
          style={{
            display: "block", width: "100%", imageRendering: "pixelated", cursor: "crosshair",
            border: "2px solid rgba(79,195,247,0.5)",
            boxShadow: "0 0 40px rgba(79,195,247,0.2),0 0 80px rgba(79,195,247,0.08)"
          }}
        />

        {/* Question Mark Button */}
        <button
          onClick={() => setShowHelp(true)}
          style={{
            position: "absolute",
            top: "12px",
            right: "12px",
            width: "28px",
            height: "28px",
            borderRadius: "50%",
            border: "2px solid #4fc3f7",
            background: "rgba(6,6,32,0.8)",
            color: "#4fc3f7",
            fontFamily: "'VT323', monospace",
            fontSize: "16px",
            cursor: "pointer",
            zIndex: 40,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: "0 0 8px rgba(79,195,247,0.4)",
            transition: "all 0.15s"
          }}
          className="hover:bg-[#4fc3f7] hover:text-[#060620] hover:scale-105 active:scale-95 select-none"
          title="Hướng dẫn chơi game"
        >
          ?
        </button>

        {screen === "start" && <StartScreen onStart={startGame} />}
        {screen === "win" && <WinScreen score={score} onRestart={startGame} />}
        {screen === "lose" && <LoseScreen score={score} onRestart={startGame} />}
        {quiz.active && quiz.question && <QuizOverlay quiz={quiz} onAnswer={handleAnswer} />}
        {showHelp && <HelpOverlay onClose={() => setShowHelp(false)} />}
      </div>

      {/* Mobile controls */}
      <div className="mt-3 flex items-center gap-2">
        <MobileBtn label="←" keysRef={keysRef} keyName="ArrowLeft" />
        <div className="flex flex-col gap-1">
          <MobileBtn label="↑" keysRef={keysRef} keyName="ArrowUp" />
          <MobileBtn label="↓" keysRef={keysRef} keyName="s" />
        </div>
        <MobileBtn label="→" keysRef={keysRef} keyName="ArrowRight" />
        <button onPointerDown={doAttack}
          style={{ fontFamily: "'VT323',monospace", fontSize: 14, color: "#ffd54f", borderColor: "#ffd54f" }}
          className="w-16 h-16 border-2 bg-transparent active:bg-[rgba(255,213,79,0.2)] select-none touch-none ml-3">
          TẤN CÔNG
        </button>
      </div>

      <p style={{ color: "rgba(79,195,247,0.4)", fontSize: 10, marginTop: 8 }}>
        WASD / PHÍM MŨI TÊN: DI CHUYỂN  •  W / SPACE: NHẢY  •  S: CÚI NGƯỜI / RƠI NHANH  •  CLICK CHUỘT: TẤN CÔNG
      </p>
    </div>
  );
}
