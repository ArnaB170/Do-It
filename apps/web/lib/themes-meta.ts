import { THEME_IDS, type BuiltInThemeId, type ThemeId } from "@do-it/data";
import { themes } from "@do-it/themes";

export interface ThemeMetaEntry {
  name: string;
  blurb: string;
  colors: [string, string, string];
}

/** Display info for the built-in themes (colours are taken from each theme's palette). */
export const THEME_META: Record<string, ThemeMetaEntry> = {
  bonsai: { name: "Bonsai", blurb: "A tree grows a branch per step and blossoms at the end.", colors: ["#8faa84", "#e9b067", "#f0b3bf"] },
  "night-skyline": { name: "Night Skyline", blurb: "Buildings light up one by one; fireworks when you finish.", colors: ["#17243b", "#ffd38e", "#ff9f80"] },
  "potion-jar": { name: "Potion Jar", blurb: "Glowing liquid rises in a flask; the cork pops at 100%.", colors: ["#6d4bd1", "#38c9c0", "#ffb35c"] },
  constellation: { name: "Constellation", blurb: "Stars ignite and link up; your task's name appears at the end.", colors: ["#0a0f26", "#aab8ff", "#c9a7ff"] },
  "naruto-pain": { name: "Naruto vs Pain", blurb: "16-bit showdown: finish steps to hit Pain with Rasengan before time runs out.", colors: ["#f57c20", "#b81f2d", "#55d8ff"] },
  "zoro-workout": { name: "Zoro's Workout", blurb: "16-bit deck training: Zoro wakes up when you start and trains harder with every step.", colors: ["#2e8f42", "#ffd23f", "#1c2c3a"] },
  "shadow-monarch": { name: "Shadow Monarch", blurb: "16-bit dungeon raid: every completed step triggers ARISE to summon a shadow general until all five kneel.", colors: ["#07070e", "#9d4edd", "#3df2ff"] },
  "lofi-desk": { name: "Lo-Fi Cat Desk", blurb: "16-bit study partner & sleepy ginger cat: lamp clicks on when you start, rain clears into stars, sunrise at 100%.", colors: ["#161b33", "#f4b860", "#e8834a"] },
};

export const THEME_OPTIONS = THEME_IDS.map((id) => ({ id, ...THEME_META[id] }));

export function themeConfig(id: ThemeId): unknown {
  return Object.prototype.hasOwnProperty.call(themes, id) ? themes[id as BuiltInThemeId] : undefined;
}
