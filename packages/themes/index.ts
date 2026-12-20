import bonsai from "./bonsai.json";
import nightSkyline from "./night-skyline.json";
import potionJar from "./potion-jar.json";
import constellation from "./constellation.json";
import narutoPain from "./naruto-pain.json";
import zoroWorkout from "./zoro-workout.json";
import shadowMonarch from "./shadow-monarch.json";
import lofiDesk from "./lofi-desk.json";

/** Raw theme JSON (validate with validateTheme from @do-it/scene-core before rendering). */
export const themes = {
  bonsai: bonsai as unknown,
  "night-skyline": nightSkyline as unknown,
  "potion-jar": potionJar as unknown,
  constellation: constellation as unknown,
  "naruto-pain": narutoPain as unknown,
  "zoro-workout": zoroWorkout as unknown,
  "shadow-monarch": shadowMonarch as unknown,
  "lofi-desk": lofiDesk as unknown,
} as const;

export type ThemeId = keyof typeof themes;
export const themeIds = Object.keys(themes) as ThemeId[];
