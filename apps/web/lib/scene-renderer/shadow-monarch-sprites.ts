/**
 * Handcrafted 16-bit pixel-art sprites for the "Shadow Monarch" theme:
 * - E-Rank Hoodie Hunter -> S-Rank Sovereign Shadow Monarch (24x28, bottom-aligned to row 27)
 * - 5 Unlockable Shadow Generals (each with combat 0/1 + synchronized royal kneel pose)
 * - Red-eyed Stone Dungeon Sentinels + 14x14 HUD Portraits
 * Uses jet-black shadow armor (#080710), 1px electric-violet rims (#9d4edd/#e0aaff),
 * and abyssal-cyan glowing eyes (#3df2ff).
 */
import type { GeneralKind, MonarchPose } from "./shadow-monarch-logic";
import type { PixelSprite } from "./pixel-battle-sprites";

export const MONARCH_PALETTE: Record<string, string> = {
  k: "#080710", // Jet-black armor / shadow silhouette base
  K: "#151424", // Deep obsidian armor fill
  v: "#9d4edd", // Electric royal-violet rim highlight
  V: "#e0aaff", // Bright lavender-violet highlight
  p: "#5a189a", // Dark plum shadow cloak fold
  c: "#3df2ff", // Abyssal-cyan glowing eyes / runes / mana
  C: "#c7faff", // White-cyan bright glint
  s: "#edd2bc", // Hunter pale skin base
  d: "#b8967c", // Skin shadow
  h: "#1c1f2e", // Dark charcoal hair / hoodie
  H: "#30364f", // Hoodie highlight
  r: "#d93848", // Crimson plume / Red Gate / sentinel eyes
  R: "#ff5c6c", // Bright crimson tip
  m: "#4a536e", // Stone sentinel mid
  M: "#7b87a6", // Stone sentinel highlight
  n: "#292e42", // Stone sentinel shadow
  g: "#ffd24c", // Royal gold trim / rank emblem
  w: "#f4f1fb", // Off-white edge highlight
};

/* ------------------------------------------------------------------ */
/* Hunter / Shadow Monarch (24x28, drawn at integer scale=2 -> 48x56) */
/* ------------------------------------------------------------------ */

const MONARCH_HOODIE0: PixelSprite = {
  width: 24,
  height: 28,
  rows: [
    "........................",
    "........................",
    "........................",
    "........................",
    ".........hhhhh..........",
    "........hHHhhhH.........",
    ".......hhkhhhhkh........",
    ".......hhssssshh........",
    ".......hsksksksh........",
    ".......hsssdsssh........",
    "........hsswssh.........",
    "........kHHHHHk.........",
    ".......kHhhhhhHk........",
    "......kHhHhhhHhHk.......",
    "......kHhhhhhhhHk.......",
    "......kHhhKKKhhHk.......",
    "......kHhkhhhkhHk.......",
    "......kHhkh.hkhHk.......",
    ".......khhhhhhhk........",
    ".......kKKkkkKKk........",
    ".......kKKk.kKKk........",
    ".......kHHk.kHHk........",
    ".......kKKk.kKKk........",
    ".......kKKk.kKKk........",
    ".......khhk.khhk........",
    ".......kkkk.kkkk........",
    "......khhhk.khhhk.......",
    "......kkkkk.kkkkk.......",
  ],
};

const MONARCH_HOODIE1: PixelSprite = {
  width: 24,
  height: 28,
  rows: [
    "........................",
    "........................",
    "........................",
    "........................",
    "........................",
    ".........hhhhh..........",
    "........hHHhhhH.........",
    ".......hhkhhhhkh........",
    ".......hhssssshh........",
    ".......hsksksksh........",
    ".......hsssdsssh........",
    "........hsswssh.........",
    "........kHHHHHk.........",
    ".......kHhhhhhHk........",
    "......kHhHhhhHhHk.......",
    "......kHhhhhhhhHk.......",
    "......kHhhKKKhhHk.......",
    "......kHhkhhhkhHk.......",
    "......kHhkh.hkhHk.......",
    ".......khhhhhhhk........",
    ".......kKKkkkKKk........",
    ".......kKKk.kKKk........",
    ".......kHHk.kHHk........",
    ".......kKKk.kKKk........",
    ".......kKKk.kKKk........",
    ".......khhk.khhk........",
    "......khhhk.khhhk.......",
    "......kkkkk.kkkkk.......",
  ],
};

const MONARCH_SOVEREIGN0: PixelSprite = {
  width: 24,
  height: 28,
  rows: [
    "...........vv.v.........",
    "..........vkKkkv........",
    ".........vkKKKKkv.......",
    "........vkkKKKKkkv......",
    ".........vksscskv.......",
    ".........vkskCskv.......",
    "..........kssdsd........",
    "........vv.kKKk.vv......",
    ".......vpvKKKKKKvpv.....",
    "......vpvKkkKKkkKpv.....",
    ".....vpvKKkKvvKkKKv.....",
    "....vpvKKKpKKKKpKKv.....",
    "...vpKKKkpKKKKKKpKvc....",
    "..vpKKKkpKKkKKkKKkcCc...",
    ".vpKKpkKKKKkKKkKKkcCc...",
    ".vppkKKKKKkpKKpKKkCc....",
    "vvpkKKKKkkKKKKKKKKv.....",
    "vpv.kKKkpKKKKKKKKkv.....",
    "vv..kKKk.kKKKKKKk.v.....",
    "....kKKk.kKKkkKKk.......",
    "....vKKv.kKK..KKk.......",
    "....vvv..kKK..KKk.......",
    ".........kpk..kpk.......",
    ".........kKK..KKk.......",
    ".........kKK..KKk.......",
    ".........kKK..KKk.......",
    "........vKKK..KKKv......",
    "........vvvv..vvvv......",
  ],
};

const MONARCH_SOVEREIGN1: PixelSprite = {
  width: 24,
  height: 28,
  rows: [
    "...........vv.v.........",
    "..........vkKkkv........",
    ".........vkKKKKkv.......",
    "........vkkKKKKkkv......",
    ".........vksscskv.......",
    ".........vkskCskv.......",
    "..........kssdsd........",
    "........vv.kKKk.vv......",
    ".......vpvKKKKKKvpv.....",
    "......vpvKkkKKkkKpv.....",
    ".....vpvKKkKvvKkKKv.....",
    "...vpvKKKKpKKKKpKKv.....",
    "..vpKKKKkpKKKKKKpKvc....",
    ".vpKKKKkpKKkKKkKKkcCc...",
    "vpKKKpkKKKKkKKkKKkcCc...",
    "vppkkKKKKKkpKKpKKkCc....",
    "vvp.kKKKkkKKKKKKKKv.....",
    "vv..kKKkpKKKKKKKKkv.....",
    "....kKKk.kKKKKKKk.v.....",
    "....kKKk.kKKkkKKk.......",
    "....vKKv.kKK..KKk.......",
    "....vvv..kKK..KKk.......",
    ".........kpk..kpk.......",
    ".........kKK..KKk.......",
    ".........kKK..KKk.......",
    ".........kKK..KKk.......",
    "........vKKK..KKKv......",
    "........vvvv..vvvv......",
  ],
};

const MONARCH_DASH: PixelSprite = {
  width: 24,
  height: 28,
  rows: [
    "........................",
    "........................",
    "........................",
    "........................",
    "..............v.v.......",
    ".............vkpkv......",
    "............vkKKKkv.....",
    "...........vksscsskv....",
    "...........vkskCsksv....",
    "..........vvpkKkkKkpv...",
    "........vvpKKKKvKKKppv..",
    "......vvpKKKKKKKKKKppv..",
    "...vvvppKKKKkvkKKKppvv..",
    "..vvpppKKKKkKKkKKKKcCc..",
    ".vvpppKKKKkpKKpkKKccCc..",
    "vvpppKKKKkkKKKKkKkcCc...",
    "vvppKKKKkpKKKvKKKkk.....",
    ".vvKKKKkpKKk..kKKkv.....",
    "..vvKKkpKKk....kKKv.....",
    "...vv.kKKk.....kKKv.....",
    "......kpkv.....vkpkv....",
    ".....kKKk......kKKkv....",
    "....kKKk........kKKv....",
    "...kKKk.........kKKv....",
    "...kpkv.........vkpkv...",
    "..kKKk...........kKKv...",
    "..vKKk...........kKKv...",
    "..vvvv...........vvvv...",
  ],
};

const MONARCH_SLASH: PixelSprite = {
  width: 24,
  height: 28,
  rows: [
    "....................Cc..",
    "...................cCc..",
    "..................cCc...",
    "...........v.v...cCc....",
    "..........vkpkv.cCc.....",
    ".........vkKKKkvCc......",
    "........vksscsskv.......",
    "........vkskCsksv.......",
    ".......vvpkKkkKkpv......",
    ".....vvpKKKKKKKKppv.....",
    "...vvppKKKKvKKKvKKpcCc..",
    "..vvppKKKKkkkkKKKkcCCc..",
    ".vvppKKKKkpKKKpkKKkCc...",
    "vvppKKKKkkKKKKkkKKkv....",
    "vvpKKKKkpKKKvKKpkKKv....",
    ".vKKKKkpKKk..kKKkKKv....",
    "..vvv.kKKk....kKKkv.....",
    "......kKKk....kKKkv.....",
    ".....kKKk......kKKkv....",
    ".....kpkv......vkpkv....",
    "....kKKk........kKKkv...",
    "....kKKk........kKKkv...",
    "...kKKk..........kKKkv..",
    "...kpkv..........vkpkv..",
    "...kKKk..........kKKkv..",
    "..vKKKk..........kKKKv..",
    "..vKKKk..........kKKKv..",
    "..vvvvv..........vvvvv..",
  ],
};

const MONARCH_ARISE: PixelSprite = {
  width: 24,
  height: 28,
  rows: [
    "..........cCc...........",
    ".........cCVVc..vvv.....",
    "..........v.v..vCCcv....",
    ".........vkpkvvKKKv.....",
    "........vkKKKkvKKkv.....",
    ".......vksscsskKkv......",
    ".......vkskCskskkv......",
    "......vvpkKkkKkkv.......",
    ".....vpvKKKvKKKkv.......",
    "....vpvKKKkkkKKKpv......",
    "...vpKKKkpvvkpkKKpv.....",
    "..vpKKKkpKKKKKpKKKpv....",
    "..vpKKpkKKKvKKKkpKpv....",
    "..vppkKKKkkkkKKKKkpv....",
    ".vpvpkKKKpKKKpKKKkpv....",
    ".vpvvpKKKkKKKkKKKkpv....",
    ".vppvpKKKkkkkKKKKkv.....",
    "vvpvvpKKKpKKKpKKKkv.....",
    "vpvpvkKKk.kkk.kKKkv.....",
    "vppv.kKKk.....kKKkv.....",
    "vvv..kKKk.....kKKkv.....",
    ".....kpkv.....vkpkv.....",
    ".....kKKk.....kKKkv.....",
    ".....kKKk.....kKKkv.....",
    ".....kpkv.....vkpkv.....",
    ".....kKKk.....kKKkv.....",
    "....vKKKk.....kKKKv.....",
    "....vvvvv.....vvvvv.....",
  ],
};

const MONARCH_HOLD: PixelSprite = {
  width: 24,
  height: 28,
  rows: [
    "........................",
    "........................",
    "........................",
    "........................",
    "..........v.v...........",
    ".........vkpkv..........",
    "........vkKKKkv.........",
    ".......vksscsskv........",
    ".......vkskCsksv........",
    ".......vkssdsscv........",
    "......vvpkKkkKkpvv......",
    ".....vpvKKKvKKKvppv.....",
    "....vpvKKKkkkKKKkpvv....",
    "...vpKKKkpvvkpkKKKppv...",
    "...vpKKkpKKKKKpKKKpcCc..",
    "...vpKpkKKKvKKKkpKKcCc..",
    "...vppkKKKkkkkKKKKkcCc..",
    "...vppkKKKpKKKpKKKkv....",
    "...vpkKKKk.kkk.kKKkv....",
    "....vkKKk......kKKkv....",
    "....kKKk........kKKkv...",
    "....kpkv........vkpkv...",
    "....kKKk........kKKkv...",
    "....kKKk........kKKkv...",
    "...kKKk..........kKKkv..",
    "...kKKk..........kKKkv..",
    "..vKKKk..........kKKKv..",
    "..vvvvv..........vvvvv..",
  ],
};

/* ------------------------------------------------------------------ */
/* 5 Unlockable Shadow Generals (combat0/1 + synchronized kneel)      */
/* ------------------------------------------------------------------ */

// 1. Blade Knight (crimson-plumed shadow swordsman, 20x24)
const KNIGHT_0: PixelSprite = {
  width: 20,
  height: 24,
  rows: [
    ".....rrr............",
    "....rRRRrr..........",
    "...rRrrvvv..........",
    "....vvKKKkv......V..",
    "....vkcKcKv.....Vc..",
    "....vKKKKkv....Vc...",
    "...vvpKKKkpv..Vc....",
    "..vpKKKvKKkpvVc.....",
    "..vKKKKkKKKkpvc.....",
    "..vKKKKvKKKkvv......",
    ".vpKKkKKKkKKkv......",
    ".vpKKkKKKkKKkv......",
    "..vvvKKKKKvvv.......",
    "....vkKKKkv.........",
    "....vkKKKkv.........",
    "...vkKKkKKkv........",
    "...vkKK.KKkv........",
    "...vkKk.kKkv........",
    "...vKKk.kKKv........",
    "...vKKk.kKKv........",
    "...vpkv.vkpkv.......",
    "...vKKk.kKKkv.......",
    "..vKKKk.kKKKv.......",
    "..vvvvv.vvvvv.......",
  ],
};

const KNIGHT_1: PixelSprite = {
  width: 20,
  height: 24,
  rows: [
    ".....rrRrr..........",
    "....rRRRrr..........",
    "...rRrrvvv..........",
    "....vvKKKkv.........",
    "....vkcKcKv.........",
    "....vKKKKkv.........",
    "...vvpKKKkpv........",
    "..vpKKKvKKkpv.......",
    "..vKKKKkKKKkpvvvvVV.",
    "..vKKKKvKKKkpcCCCCC.",
    ".vpKKkKKKkKKkvvvvVV.",
    ".vpKKkKKKkKKkv......",
    "..vvvKKKKKvvv.......",
    "....vkKKKkv.........",
    "....vkKKKkv.........",
    "...vkKKkKKkv........",
    "...vkKK.KKkv........",
    "...vkKk.kKkv........",
    "...vKKk.kKKv........",
    "..vKKKk.kKKkv.......",
    "..vpkv..vkpkv.......",
    "..vKKk...kKKv.......",
    ".vKKKk...kKKKv......",
    ".vvvvv...vvvvv......",
  ],
};

const KNIGHT_KNEEL: PixelSprite = {
  width: 20,
  height: 24,
  rows: [
    "....................",
    "....................",
    "....................",
    "....................",
    "....................",
    "......rrr...........",
    ".....rRRRrr.........",
    "....rRrrvvv.........",
    ".....vvKKKkv........",
    ".....vkcKcKv...V....",
    ".....vKKKKkv...c....",
    "....vvpKKKkpv..c....",
    "...vpKKKvKKkpv.c....",
    "...vKKKKkKKKkpvc....",
    "...vKKKKvKKKkppv....",
    "...vpKKkKKKkKkv.....",
    "....vvvKKKKKkv......",
    ".....vkKKKKkv.......",
    "....vkKKkkKKv.......",
    "...vkKKk.kKKv.......",
    "...vKKk..kKKv.......",
    "..vKKKk.vkKKkv......",
    "..vKKKv.vKKKKv......",
    "..vvvvv.vvvvvv......",
  ],
};

// 2. Iron Vanguard (towering greatshield tank, 22x26)
const TANK_0: PixelSprite = {
  width: 22,
  height: 26,
  rows: [
    "....v..........v......",
    "...vVv.vvvvvv.vVv.....",
    "...vvvkKKKKKKkvvv.....",
    "....vkKKKKKKKKkv......",
    "....vkkcKKKKckkv......",
    "....vkKKKKKKKKkv......",
    "...vvpkKKKKKKkpvv.....",
    "..vpKKKKKKKKKKKKpv....",
    ".vpKKKKKKKKKKKKKKpv...",
    ".vpKKKvKKKKKKvKKKpv...",
    ".vpKKKkKKKKKKkKKcvvv..",
    ".vpKKKvKKKKKKvKKcKKcv.",
    ".vpKKKkKKKKKKkKcKKKKc.",
    "..vpKKKKKKKKKKkcKKKKc.",
    "..vvpKKKKKKKKKkcKKcKc.",
    "...vpKKKKKKKKKkcKKKKc.",
    "...vkKKKkkkKKKkcKKKKc.",
    "...vkKKk...kKKkcKKKKc.",
    "...vkKKk...kKKkccKKcc.",
    "...vkKKk...kKKk.cKKc..",
    "...vKKKk...kKKKv.cc...",
    "...vKKKk...kKKKv......",
    "...vpkpv...vpkpv......",
    "..vKKKKk...kKKKKv.....",
    "..vKKKKk...kKKKKv.....",
    "..vvvvvv...vvvvvv.....",
  ],
};

const TANK_1: PixelSprite = {
  width: 22,
  height: 26,
  rows: [
    "....v..........v......",
    "...vVv.vvvvvv.vVv.....",
    "...vvvkKKKKKKkvvv.....",
    "....vkKKKKKKKKkv......",
    "....vkkcKKKKckkv......",
    "....vkKKKKKKKKkv......",
    "...vvpkKKKKKKkpvv.....",
    "..vpKKKKKKKKKKKKpv....",
    ".vpKKKKKKKKKKKKKKpv...",
    ".vpKKKvKKKKKKvKKcvvv..",
    ".vpKKKkKKKKKKkKcCCCCc.",
    ".vpKKKvKKKKKKvKcKKKKc.",
    ".vpKKKkKKKKKKkKcKKKKc.",
    "..vpKKKKKKKKKKkcKKcKc.",
    "..vvpKKKKKKKKKkcKKKKc.",
    "...vpKKKKKKKKKkcKKKKc.",
    "...vkKKKkkkKKKkcKKKKc.",
    "...vkKKk...kKKkccKKcc.",
    "...vkKKk...kKKk.cKKc..",
    "...vkKKk...kKKKv.cc...",
    "...vKKKk...kKKKv......",
    "...vKKKk...kKKKv......",
    "...vpkpv...vpkpv......",
    "..vKKKKk...kKKKKv.....",
    "..vKKKKk...kKKKKv.....",
    "..vvvvvv...vvvvvv.....",
  ],
};

const TANK_KNEEL: PixelSprite = {
  width: 22,
  height: 26,
  rows: [
    "......................",
    "......................",
    "......................",
    "......................",
    "......................",
    "......................",
    ".....v..........v.....",
    "....vVv.vvvvvv.vVv....",
    "....vvvkKKKKKKkvvv....",
    ".....vkKKKKKKKKkv.....",
    ".....vkkcKKKKckkv.....",
    ".....vkKKKKKKKKkv.....",
    "....vvpkKKKKKKkpvv....",
    "...vpKKKKKKKKKKKKpv...",
    "...vpKKKvKKKKvKKKcvv..",
    "...vpKKKkKKKKkKKcKKcv.",
    "...vpKKKvKKKKvKcKKKKc.",
    "....vpKKKKKKKKkcKKKKc.",
    "....vkKKKKKKKKkcKKcKc.",
    "....vkKKKkkKKKkcKKKKc.",
    "...vkKKKk..kKKkcKKKKc.",
    "...vKKKKk..kKKkccKKcc.",
    "...vKKKv...vKKKv.cc...",
    "..vKKKKk..vKKKKv......",
    "..vKKKKv..vKKKKv......",
    "..vvvvvv..vvvvvv......",
  ],
};

// 3. High Shadow Mage (levitating hooded rune-caster, 18x24)
const MAGE_0: PixelSprite = {
  width: 18,
  height: 24,
  rows: [
    ".......vv.........",
    "......vKKv.....C..",
    ".....vkKKkv...cCc.",
    "....vkKKKKkv...c..",
    "....vkcKKckv...v..",
    "....vkKKKKkv...v..",
    "...vvpKKKKpvv..v..",
    "..vpKKKKKKKKpv.v..",
    "..vpKKvKKvKKpvvv..",
    ".vpKKKkKKkKKKpv...",
    ".vpKKKKKKKKKKpv...",
    ".vpKKKvKKvKKKpv...",
    "..vpKKKKKKKKpv.v..",
    "..vpKKKkkKKKpv.v..",
    "...vpKKKKKKpv..v..",
    "...vpKKvKKvpv..v..",
    "...vKKKKKKKKv..v..",
    "...vpKKKKKKpv..v..",
    "..vpKKKKKKKKpv.v..",
    "..vKKvKKKKvKKv.v..",
    "..vvv.vKKv.vvv.v..",
    "......vvvv.....v..",
    "....c..cc..c...v..",
    "...cCc....cCc..v..",
  ],
};

const MAGE_1: PixelSprite = {
  width: 18,
  height: 24,
  rows: [
    ".......vv.....cCc.",
    "......vKKv...cCCc.",
    ".....vkKKkv...cCc.",
    "....vkKKKKkv...c..",
    "....vkcKKckv...v..",
    "....vkKKKKkv...v..",
    "...vvpKKKKpvv..v..",
    "..vpKKKKKKKKpv.v..",
    "..vpKKvKKvKKpvvv..",
    ".vpKKKkKKkKKKpv...",
    ".vpKKKKKKKKKKpv...",
    ".vpKKKvKKvKKKpv...",
    "..vpKKKKKKKKpv.v..",
    "..vpKKKkkKKKpv.v..",
    "...vpKKKKKKpv..v..",
    "...vpKKvKKvpv..v..",
    "...vKKKKKKKKv..v..",
    "...vpKKKKKKpv..v..",
    "..vpKKKKKKKKpv.v..",
    "..vKKvKKKKvKKv.v..",
    "..vvv.vKKv.vvv.v..",
    "......vvvv.....v..",
    "...c...cc...c..v..",
    "..cCc......cCc.v..",
  ],
};

const MAGE_KNEEL: PixelSprite = {
  width: 18,
  height: 24,
  rows: [
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    ".......vv.........",
    "......vKKv........",
    ".....vkKKkv....c..",
    "....vkKKKKkv...v..",
    "....vkcKKckv...v..",
    "....vkKKKKkv...v..",
    "...vvpKKKKpvv..v..",
    "..vpKKKKKKKKpv.v..",
    "..vpKKvKKvKKpvvv..",
    ".vpKKKkKKkKKKpv...",
    ".vpKKKKKKKKKKpv...",
    ".vpKKKvKKvKKKpv...",
    "..vpKKKKKKKKpv....",
    "..vpKKKkkKKKpv....",
    "..vpKKKKKKKKpv....",
    ".vpKKKKKKKKKKpv...",
    ".vKKKvKKKKvKKKv...",
    ".vvvvvvvvvvvvvv...",
  ],
};

// 4. Shadow Assassin (winged dual-claw striker, 20x22)
const ASSASSIN_0: PixelSprite = {
  width: 20,
  height: 22,
  rows: [
    "vv................vv",
    "vVv...vvvvvv.....vVv",
    "vpvv.vkKKKKkv...vvpv",
    ".vpvvkcKKKKckv.vvpv.",
    "..vpvvKKKKKKkvvvpv..",
    "...vvpKKvvKKpvvpv...",
    "....vpKKKKKKKppv....",
    "...vvKKKKKKKKKKvv...",
    "..vpKKKKvKKvKKKKpv..",
    ".cCpkKKKkKKkKKKkpCc.",
    "cCc.vKKKvKKvKKKv.cCc",
    ".c..vkKKKKKKKKkv..c.",
    "....vkKKkkkkKKkv....",
    "...vkKKk....kKKkv...",
    "...vkKKk....kKKkv...",
    "..vkKKk......kKKkv..",
    "..vpkv........vkpkv.",
    "..vKKk........kKKkv.",
    ".vKKKk........kKKKv.",
    ".vKKKk........kKKKv.",
    ".vKKKv........vKKKv.",
    ".vvvvv........vvvvv.",
  ],
};

const ASSASSIN_1: PixelSprite = {
  width: 20,
  height: 22,
  rows: [
    ".vv..............vv.",
    ".vVv..vvvvvv....vVv.",
    ".vpv.vkKKKKkv..vvpv.",
    "..vpvkcKKKKckvvvvp..",
    "...vvvKKKKKKkvvvv...",
    "...vvpKKvvKKpvvv....",
    "....vpKKKKKKKppv....",
    "...vvKKKKKKKKKKvvc..",
    "..vpKKKKvKKvKKKKcCc.",
    ".vpKKKKKkKKkKKKKkCc.",
    ".vvvKKKvKKvKKKv..c..",
    "....vkKKKKKKKKkv....",
    "....vkKKkkkkKKkv....",
    "...vkKKk....kKKkv...",
    "...vkKKk....kKKkv...",
    "..vkKKk......kKKkv..",
    "..vpkv........vkpkv.",
    "..vKKk........kKKkv.",
    ".vKKKk........kKKKv.",
    ".vKKKk........kKKKv.",
    ".vKKKv........vKKKv.",
    ".vvvvv........vvvvv.",
  ],
};

const ASSASSIN_KNEEL: PixelSprite = {
  width: 20,
  height: 22,
  rows: [
    "....................",
    "....................",
    "....................",
    "....................",
    "....................",
    "....................",
    "......vvvvvv........",
    "..vv.vkKKKKkv..vv...",
    ".vpvvkcKKKKckvvvpv..",
    "..vpvvKKKKKKkvvpv...",
    "...vvpKKvvKKpvvv....",
    "...vvpKKKKKKKppv....",
    "..vpKKKKKKKKKKKpv...",
    "..vpKKKKvKKvKKKpv...",
    "...vKKKKkKKkKKKv....",
    "...vkKKKKKKKKkv.....",
    "...vkKKkkkkKKkv.....",
    "..vkKKk....kKKkv....",
    "..vKKk......kKKv....",
    ".vKKKk.....vkKKkv...",
    ".vKKKv.....vKKKKv...",
    ".vvvvv.....vvvvvv...",
  ],
};

// 5. Sky Shadow Wyvern (upper-cavern winged dragon, 28x18)
const WYVERN_0: PixelSprite = {
  width: 28,
  height: 18,
  rows: [
    ".vv......................vv.",
    "vVVv....................vVVv",
    "vpKVv..................vVKpv",
    "vpKKVv................vVKKpv",
    ".vpKKVv...vvvvvv.....vVKKpv.",
    ".vppKKVv.vkKKKKkv...vVKKppv.",
    "..vppKKVvkKKKcKKkv.vVKKppv..",
    "...vppKKKKKKKKKKKKvVKKppv...",
    "....vvpKKKKKKKKKKKKKKppv....",
    ".....vvpKKKvKKKKvKKKppv.....",
    "......vvKKKKKKKKKKKKvv......",
    ".......vvKKKkkkkKKKvv.......",
    "........vkKKk..kKKkv........",
    ".......vkKKv....vKKkv.......",
    ".......vvvv......vvvv.......",
    ".........vv......vv.........",
    "..........v......v..........",
    "............................",
  ],
};

const WYVERN_1: PixelSprite = {
  width: 28,
  height: 18,
  rows: [
    "............................",
    "............................",
    "............................",
    "..........vvvvvv............",
    ".........vkKKKKkv...........",
    "........vkKKKcKKkv..........",
    "....vvvvpKKKKKKKKpvvvv......",
    "..vvpKKKpKKKKKKKKpKKKpvv....",
    ".vpKKKKKKvKKKKKKvKKKKKKpv...",
    "vVKKKKKKKKKKKKKKKKKKKKKKVv..",
    "vpKKKKppvKKKkkKKKvppKKKKpv..",
    ".vpKKppv.vkKKKKkv.vppKKpv...",
    "..vpKKpv..vkKKkv...vpKKpv...",
    "...vKKv...vkKKkv....vKKv....",
    "...vvv...vkKKkv......vvv....",
    ".........vvvvvv.............",
    "..........vv.vv.............",
    "............................",
  ],
};

const WYVERN_KNEEL: PixelSprite = {
  width: 28,
  height: 18,
  rows: [
    "............................",
    "............................",
    "............................",
    "............................",
    "............................",
    "..........vvvvvv............",
    ".........vkKKKKkv...........",
    "........vkKKKcKKkv..........",
    ".......vvpKKKKKKKKpvv.......",
    ".....vvpKKKKKKKKKKKKpvv.....",
    "....vpKKKKKKKKKKKKKKKKpv....",
    "...vpKKKvKKKKKKKKKKvKKKpv...",
    "...vpKKKpKKKKKKKKKKpKKKpv...",
    "....vppKKKkkkkkkkkKKKppv....",
    "....vppKKKKKKKKKKKKKKppv....",
    ".....vvKKKKkk..kkKKKKvv.....",
    "......vKKKKv....vKKKKv......",
    "......vvvvvv....vvvvvv......",
  ],
};

/* ------------------------------------------------------------------ */
/* Red-eyed Stone Dungeon Sentinels (22x26)                           */
/* ------------------------------------------------------------------ */

const SENTINEL_0: PixelSprite = {
  width: 22,
  height: 26,
  rows: [
    ".......mmmmmm.........",
    "......mMMMMMMm........",
    ".....mMmMMMMmMm.......",
    ".....mMrrMMrrMm.......",
    ".....mMnMMMMnMm.......",
    "....nnMMMMMMMMnn......",
    "...nmMMMMmmMMMMmn.....",
    "..nmMMMmmMMmmMMMmn....",
    "..nMMMmmMMMMmmMMMn....",
    "..nMMmMMmMMmMMmMMn....",
    ".nmMMmMMMMMMMMmMMmn...",
    ".nMMMmMMmMMmMMmMMMn...",
    ".nMMMmMMMMMMMMmMMMn...",
    "..nMMnnMMMMMMnnMMn....",
    "..nnn..mMMMMm..nnn....",
    ".......mMMMMm.........",
    "......mMMmmMMm........",
    "......mMMnnMMm........",
    "......mMM..MMm........",
    ".....mMMm..mMMm.......",
    ".....mMMm..mMMm.......",
    ".....nMMn..nMMn.......",
    ".....mMMm..mMMm.......",
    "....mMMMm..mMMMm......",
    "....nMMMn..nMMMn......",
    "....nnnnn..nnnnn......",
  ],
};

const SENTINEL_1: PixelSprite = {
  width: 22,
  height: 26,
  rows: [
    ".......mmmmmm.........",
    "......mMMMMMMm........",
    ".....mMmMMMMmMm.......",
    ".....mMRRMMRRMm.......",
    ".....mMnMMMMnMm.......",
    "....nnMMMMMMMMnn......",
    "...nmMMMMmmMMMMmn.....",
    "..nmMMMmmMMmmMMMmn....",
    ".nmMMMmmMMMMmmMMMmn...",
    ".nMMMmMMmMMmMMmMMMn...",
    ".nMMMmMMMMMMMMmMMMn...",
    ".nMMMmMMmMMmMMmMMMn...",
    "..nMMmMMMMMMMMmMMn....",
    "..nMMnnMMMMMMnnMMn....",
    "...nn..mMMMMm..nn.....",
    ".......mMMMMm.........",
    "......mMMmmMMm........",
    "......mMMnnMMm........",
    ".....mMMm..mMMm.......",
    ".....mMMm..mMMm.......",
    "....mMMm....mMMm......",
    "....nMMn....nMMn......",
    "....mMMm....mMMm......",
    "...mMMMm....mMMMm.....",
    "...nMMMn....nMMMn.....",
    "...nnnnn....nnnnn.....",
  ],
};

/* ------------------------------------------------------------------ */
/* HUD Portraits (14x14)                                              */
/* ------------------------------------------------------------------ */

export const HUNTER_PORTRAIT: PixelSprite = {
  width: 14,
  height: 14,
  rows: [
    "....hhhhh.....",
    "...hHHhhhH....",
    "..hhkhhhhkh...",
    "..hhssssshh...",
    "..hsksksksh...",
    "..hsssdsssh...",
    "...hsswssh....",
    "...kHHHHHk....",
    "..kHhhhhhHk...",
    "..kHhHhhHhHk..",
    "..kHhhhhhhHk..",
    "..kHhhKKhhHk..",
    "..kHhhhhhhHk..",
    "..kkkkkkkkkk..",
  ],
};

export const MONARCH_PORTRAIT: PixelSprite = {
  width: 14,
  height: 14,
  rows: [
    "....v.v.v.....",
    "...vkKKKkv....",
    "..vkKKKKKkv...",
    "..vksscsskv...",
    "..vkskCsksv...",
    "..vkssdsscv...",
    "..vpkKkkKpv...",
    ".vpvKKKKKvpv..",
    ".vpKKvKKvKpv..",
    ".vpKKkKKkKpv..",
    ".vpKKKKKKKpv..",
    ".vppKvKKvppv..",
    "..vpKKKKKpv...",
    "..vvvvvvvvv...",
  ],
};

export const MONARCH_SPRITES: Record<MonarchPose, PixelSprite> = {
  hoodie0: MONARCH_HOODIE0,
  hoodie1: MONARCH_HOODIE1,
  sovereign0: MONARCH_SOVEREIGN0,
  sovereign1: MONARCH_SOVEREIGN1,
  dash: MONARCH_DASH,
  slash: MONARCH_SLASH,
  arise: MONARCH_ARISE,
  hold: MONARCH_HOLD,
};

export const GENERAL_SPRITES: Record<GeneralKind, { f0: PixelSprite; f1: PixelSprite; kneel: PixelSprite }> = {
  knight: { f0: KNIGHT_0, f1: KNIGHT_1, kneel: KNIGHT_KNEEL },
  tank: { f0: TANK_0, f1: TANK_1, kneel: TANK_KNEEL },
  mage: { f0: MAGE_0, f1: MAGE_1, kneel: MAGE_KNEEL },
  assassin: { f0: ASSASSIN_0, f1: ASSASSIN_1, kneel: ASSASSIN_KNEEL },
  wyvern: { f0: WYVERN_0, f1: WYVERN_1, kneel: WYVERN_KNEEL },
};

export const SENTINEL_SPRITES = {
  march0: SENTINEL_0,
  march1: SENTINEL_1,
};

export function drawMonarchSprite(
  ctx: CanvasRenderingContext2D,
  sprite: PixelSprite,
  centerX: number,
  bottomY: number,
  options?: {
    scale?: number;
    flipX?: boolean;
    flipY?: boolean;
    alpha?: number;
    tintColor?: string;
    eyesOnly?: boolean;
  },
): void {
  const scale = Math.max(1, Math.round(options?.scale ?? 1));
  const flipX = !!options?.flipX;
  const flipY = !!options?.flipY;
  const tint = options?.tintColor;
  const eyesOnly = !!options?.eyesOnly;
  const x0 = Math.round(centerX - (sprite.width * scale) / 2);
  const y0 = flipY ? Math.round(bottomY) : Math.round(bottomY - sprite.height * scale);
  const prevAlpha = ctx.globalAlpha;
  if (options?.alpha !== undefined) ctx.globalAlpha = prevAlpha * options.alpha;

  for (let row = 0; row < sprite.height; row++) {
    const line = sprite.rows[row];
    const dy = flipY ? (sprite.height - 1 - row) * scale : row * scale;
    for (let col = 0; col < sprite.width; col++) {
      const ch = line[col];
      if (ch === ".") continue;
      if (eyesOnly && ch !== "c" && ch !== "C" && ch !== "r" && ch !== "R") continue;
      const color = tint ?? MONARCH_PALETTE[ch];
      if (!color) continue;
      const dx = flipX ? (sprite.width - 1 - col) * scale : col * scale;
      ctx.fillStyle = color;
      ctx.fillRect(x0 + dx, y0 + dy, scale, scale);
    }
  }
  if (options?.alpha !== undefined) ctx.globalAlpha = prevAlpha;
}

/** Validates every row length, row count, and palette key across all Shadow Monarch sprites. */
export function validateShadowMonarchSprites(): string[] {
  const errors: string[] = [];
  const check = (name: string, sp: PixelSprite) => {
    if (sp.rows.length !== sp.height) {
      errors.push(`${name}: expected ${sp.height} rows, got ${sp.rows.length}`);
    }
    sp.rows.forEach((r, idx) => {
      if (r.length !== sp.width) {
        errors.push(`${name}[${idx}]: expected width ${sp.width}, got ${r.length}`);
      }
      for (const ch of r) {
        if (ch !== "." && !MONARCH_PALETTE[ch]) {
          errors.push(`${name}[${idx}]: unknown palette key "${ch}"`);
        }
      }
    });
  };
  for (const [k, s] of Object.entries(MONARCH_SPRITES)) check(`monarch.${k}`, s);
  for (const [k, g] of Object.entries(GENERAL_SPRITES)) {
    check(`general.${k}.f0`, g.f0);
    check(`general.${k}.f1`, g.f1);
    check(`general.${k}.kneel`, g.kneel);
  }
  check("sentinel.march0", SENTINEL_SPRITES.march0);
  check("sentinel.march1", SENTINEL_SPRITES.march1);
  check("portrait.hunter", HUNTER_PORTRAIT);
  check("portrait.monarch", MONARCH_PORTRAIT);
  return errors;
}
