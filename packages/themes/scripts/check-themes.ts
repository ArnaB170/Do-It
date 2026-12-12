// Validates every theme exported by @do-it/themes and prints issues. Usage: pnpm check:themes
import { buildSlotLayers, validateTheme } from "@do-it/scene-core";
import { themes } from "../index";

let failed = false;
for (const [id, raw] of Object.entries(themes)) {
  const r = validateTheme(raw);
  const steps = Array.from({ length: 8 }, (_, i) => ({ id: `s${i}`, label: `Step ${i}` }));
  const slots = buildSlotLayers(r.config, steps);
  const cells = [...slots.values()].reduce((n, l) => n + l.slots.reduce((m, s) => m + s.cells.length, 0), 0);
  console.log(`${id}.json: ${r.usedFallback ? "FALLBACK" : "ok"} · ${r.config.layers.length} layers · ${cells} cells @8 steps`);
  r.issues.forEach((i) => console.log("   - " + i));
  if (r.usedFallback || r.issues.length) failed = true;
}
// Graceful-failure checks
const bad = [validateTheme(null), validateTheme({ meta: { name: "x" } }), validateTheme({ meta: { name: "x", palette: ["#fff"] }, layers: [{ kind: "nope" }, { id: "a", kind: "shape", nodes: [] }] })];
console.log("fallback cases:", bad.map((b) => `${b.usedFallback ? "fallback" : "salvaged"}(${b.config.layers.length} layers, ${b.issues.length} issues)`).join(", "));
process.exit(failed ? 1 : 0);
