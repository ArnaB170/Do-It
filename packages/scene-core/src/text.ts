/** Plain-text handling for strings that reach the page (labels, names, text nodes). */
import { LIMITS } from "./limits";

/**
 * Text from configs or step labels. Renderers must output it as a text node or an escaped
 * attribute value — never as markup. Strips control and bidi-override characters, caps length.
 */
export function toPlainText(value: unknown, max: number = LIMITS.stepLabel): string {
  const s = String(value ?? "").replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/g, " ").replace(/\s+/g, " ").trim();
  return s.length > max ? s.slice(0, max - 1) + "…" : s;
}

export type TextValues = Partial<Record<"title", string>>;

/** Fills {{name}} / {{name|fallback}} from `values`; the result is plain text. */
export function fillText(template: string, values: TextValues | undefined): string {
  const out = template.replace(/\{\{\s*([a-zA-Z]+)\s*(?:\|([^{}|]*))?\}\}/g, (_, name: string, fallback?: string) => {
    const v = values?.[name as "title"];
    const clean = v ? toPlainText(v, LIMITS.textLength) : "";
    return clean || (fallback ?? "").trim();
  });
  return toPlainText(out, LIMITS.textLength);
}
