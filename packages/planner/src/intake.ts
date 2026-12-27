/**
 * RuleBasedWeeklyIntakeParser — turns structured answers ("what's on this week,
 * any hard deadlines, fixed appointments, anything TBA?") into a plain weekly
 * main-things list. No free text is interpreted here: with the rule-based
 * implementation the UI asks structured questions with pickers, so parsing is a
 * normalizer + validator.
 */
import type { WeeklyIntakeAnswer, WeeklyMainThing, WeeklyIntakeParser, WeeklyPlan } from "./types";

const MAX_MAIN_THINGS = 20;

function normalizeDay(value: string | number | undefined | null): string | number | undefined {
  if (typeof value === "number") return value >= 0 && value <= 6 ? value : undefined;
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  if (typeof value === "string") {
    const weekdays = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
    const idx = weekdays.indexOf(value.trim().slice(0, 3).toLowerCase());
    if (idx >= 0) return idx;
  }
  return undefined;
}

export class RuleBasedWeeklyIntakeParser implements WeeklyIntakeParser {
  parseWeekly(answer: WeeklyIntakeAnswer): WeeklyPlan {
    const items: WeeklyMainThing[] = [];
    for (const raw of answer.mainThings) {
      const title = raw.title.trim();
      if (!title) continue;
      if (items.length >= MAX_MAIN_THINGS) break;
      const day = normalizeDay(raw.day);
      const due = raw.deadlineTbd ? undefined : normalizeDay(raw.due ?? raw.day);
      items.push({
        title,
        day,
        due,
        deadlineTbd: raw.deadlineTbd ?? false,
        estimateMinutes: raw.estimateMinutes ?? null,
        hardDeadline: raw.hardDeadline ?? false,
      });
    }
    const tbdCount = items.filter((i) => i.deadlineTbd || !i.due).length;
    const summary = `${items.length} main ${items.length === 1 ? "thing" : "things"}${tbdCount ? ` · ${tbdCount} without a date` : ""}`;
    return { weekStart: answer.weekStart, items, summary };
  }
}

export const createWeeklyIntakeParser = (): WeeklyIntakeParser => new RuleBasedWeeklyIntakeParser();