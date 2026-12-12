// Validates every theme in /themes and prints issues. Usage: npx tsx scripts/check-themes.ts
import { readdirSync, readFileSync } from "node:fs";
import { validateTheme } from "../lib/scene-engine/validate";
import { buildSlotLayers } from "../lib/scene-engine/slots";

let failed = false;
for (const f of readdirSync("themes").filter((x) => x.endsWith(".json"))) {
  const r = validateTheme(JSON.parse(readFileSync(`themes/${f}`, "utf8")));
  const steps = Array.from({ length: 8 }, (_, i) => ({ id: `s${i}`, label: `Step ${i}` }));
  const slots = buildSlotLayers(r.config, steps);
  const cells = [...slots.values()].reduce((n, l) => n + l.slots.reduce((m, s) => m + s.cells.length, 0), 0);
  console.log(`${f}: ${r.usedFallback ? "FALLBACK" : "ok"} · ${r.config.layers.length} layers · ${cells} cells @8 steps`);
  r.issues.forEach((i) => console.log("   - " + i));
  if (r.usedFallback || r.issues.length) failed = true;
}
// Graceful-failure checks
const bad = [validateTheme(null), validateTheme({ meta: { name: "x" } }), validateTheme({ meta: { name: "x", palette: ["#fff"] }, layers: [{ kind: "nope" }, { id: "a", kind: "shape", nodes: [] }] })];
console.log("fallback cases:", bad.map((b) => `${b.usedFallback ? "fallback" : "salvaged"}(${b.config.layers.length} layers, ${b.issues.length} issues)`).join(", "));
process.exit(failed ? 1 : 0);
