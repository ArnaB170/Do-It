/**
 * The message protocol between a host app (e.g. the Expo app) and the web /embed page.
 *
 *   page → host: the string "ready" once the page is mounted
 *   host → page: JSON string of SceneMessage
 *
 * parseSceneMessage is the single gate on the page side: anything that is not a JSON string of the
 * expected shape returns null and is ignored. Labels and titles are trimmed to plain text here; the
 * theme itself is resolved by id and validated with validateTheme by the page.
 */
import { z } from "zod";
import { LIMITS } from "./limits";
import { toPlainText } from "./text";
import type { Deadline, Step } from "./derive";

export const EMBED_READY = "ready";
/** Upper bound on steps accepted in one message (tasks allow 100; the renderer clamps further). */
export const EMBED_MAX_STEPS = 200;
/** Raw message size cap in characters, checked before JSON.parse. */
export const EMBED_MAX_CHARS = 200_000;

export interface SceneMessageInput {
  type: "scene";
  themeId: string;
  steps: { id: string; label: string; done: boolean; weight?: number }[];
  /** ISO strings or epoch milliseconds. */
  deadline: { start: string | number; end: string | number };
  now?: string | number;
  title?: string;
  reducedMotion?: boolean;
}

export interface SceneMessage {
  themeId: string;
  steps: Step[];
  deadline: Deadline;
  /** Undefined when the host did not send a clock; the page then uses its own. */
  now?: Date;
  title?: string;
  reducedMotion?: boolean;
}

const time = z.union([z.string().max(64), z.number().finite()]);
const MessageSchema = z.object({
  type: z.literal("scene"),
  themeId: z.string().max(64),
  steps: z.array(z.object({
    id: z.string().min(1).max(128),
    label: z.string().max(2000),
    done: z.boolean(),
    weight: z.number().finite().positive().max(1_000).optional(),
  })).max(EMBED_MAX_STEPS),
  deadline: z.object({ start: time, end: time }),
  now: time.optional(),
  title: z.string().max(2000).optional(),
  reducedMotion: z.boolean().optional(),
});

const toDate = (v: string | number): Date | null => {
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};

/** Parses a raw message to JSON, or undefined if it is not a string of acceptable size / valid JSON. */
export function parseJsonMessage(raw: unknown): unknown {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > EMBED_MAX_CHARS) return undefined;
  try { return JSON.parse(raw); } catch { return undefined; }
}

/** Validates an already-parsed scene object (shared by /embed and /embed/wallpaper). */
export function sceneFromJson(json: unknown): SceneMessage | null {
  const parsed = MessageSchema.safeParse(json);
  if (!parsed.success) return null;
  const m = parsed.data;

  const start = toDate(m.deadline.start);
  const end = toDate(m.deadline.end);
  if (!start || !end) return null;
  const now = m.now === undefined ? undefined : toDate(m.now) ?? undefined;

  // Duplicate ids would confuse step→element mapping: keep the first occurrence.
  const seen = new Set<string>();
  const steps: Step[] = [];
  for (const s of m.steps) {
    if (seen.has(s.id)) continue;
    seen.add(s.id);
    steps.push({ id: s.id, label: toPlainText(s.label, LIMITS.stepLabel), done: s.done, ...(s.weight !== undefined ? { weight: s.weight } : {}) });
  }
  const title = m.title === undefined ? undefined : toPlainText(m.title, LIMITS.textLength) || undefined;

  return {
    themeId: m.themeId,
    steps,
    deadline: { start, end },
    now,
    title,
    ...(m.reducedMotion !== undefined ? { reducedMotion: m.reducedMotion } : {}),
  };
}

/** Returns null for anything that is not a JSON string of the expected shape. Never throws. */
export function parseSceneMessage(raw: unknown): SceneMessage | null {
  const json = parseJsonMessage(raw);
  return json === undefined ? null : sceneFromJson(json);
}

/** Builds the JSON string a host sends. Shared so host and page agree on the shape. */
export function encodeSceneMessage(msg: Omit<SceneMessageInput, "type">): string {
  const payload: SceneMessageInput = { type: "scene", ...msg };
  return JSON.stringify(payload);
}
