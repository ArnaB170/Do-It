# @do-it/scene-core

Platform-independent engine logic for Do-It progress scenes, written in plain TypeScript. Its only dependency is Zod, and it never imports React, the DOM, GSAP or canvas. It holds:
- the `ThemeConfig` schema, types and resource limits (`schema.ts`, `limits.ts`);
- config validation and the fallback theme (`validate.ts`, `fallback.ts`);
- the safe expression language (`expr.ts`);
- derived state (`progress`, `timeUsed`, `pace`), conditions and step-to-element mapping (`derive.ts`);
- status for task UIs: `paceStatus(derived)` returns the pace kind, label and tone (complete, past the deadline, falling behind < −20%, slightly behind < −5%, ahead > +5%, otherwise on track); `timeLeft(end, now)` and `formatTimeLeft()` give the countdown (`status.ts`). Mobile uses these; web keeps its own copy for now;
- layouts (tree, grid, scatter, path), cells and slots (`layouts.ts`, `cells.ts`, `slots.ts`), link geometry (`links.ts`);
- driver math for bindings, fills, followers, emitter rates and the events between two states (`drivers.ts`);
- paint resolution and plain-text handling (`paint.ts`, `text.ts`);
- the message format between the app and the web `/embed` page: `encodeSceneMessage` (app side) and `parseSceneMessage` (page side). The page ignores anything that isn't a JSON string of the expected shape; labels and titles become plain text, step ids are de-duplicated, and steps are capped at 200 (`embed.ts`);
- the wallpaper format and layout: `parseWallpaperScene` / `encodeWallpaperScene` (scene + `width`, `height`, `safeTop`, capped at 4096 px), `parseWallpaperResult` (the app accepts only a base64 PNG), `wallpaperLayout` (top 25% empty, scene, text panel above the bottom 9%), and `pickWallpaperSteps` (unchecked first, at most 6, then "+N more") (`wallpaper.ts`).

A renderer turns these plain numbers and strings into pixels. The web renderer (React + SVG + GSAP + canvas) lives in `apps/web/lib/scene-renderer`. The mobile app (`apps/mobile`) already uses `derive` and `status.ts`; a future React Native renderer can reuse the rest.

**Purity guard:** `src` is type-checked with `lib: ["ES2022"]` and no ambient types, so `window`, `document` and canvas don't exist there. `tests/purity.test.ts` also fails on any import other than relative modules and `zod`, and on browser globals.

Every theme is **pure JSON** (`ThemeConfig`). The engine contains no theme-specific code. If a theme needs something new, add a reusable primitive here (and draw it in the renderer), then document it below.

```bash
pnpm --filter @do-it/scene-core test       # expressions, limits, primitives, status, embed + wallpaper messages, purity
pnpm --filter @do-it/scene-core typecheck
```

---

## 1. Using the component (web renderer)

```tsx
import { ProgressScene } from "@/lib/scene-renderer";   // apps/web
import { themes } from "@do-it/themes";
const bonsai = themes.bonsai;

<ProgressScene
  config={bonsai}                                   // any JSON; validated inside
  steps={[{ id: "a", label: "Draft", done: true, weight: 2 }, …]}
  deadline={{ start: new Date(…), end: new Date(…) }}
  now={new Date()}                                   // pass a simulated date to preview time
  title="Launch the portfolio"                       // optional; text nodes can show it as {{title}}
  onValidation={(r) => console.log(r.issues)}        // optional
/>
```

The scene fills its container's width and keeps the aspect ratio of `meta.viewBox`. It renders client-side only (a sized placeholder is shown during SSR, so the layout does not shift).

### Derived values (computed by the engine, available to every primitive)

| Name | Range | Meaning |
|---|---|---|
| `progress` | 0–1 | Sum of done step weights ÷ total weight. Weight defaults to 1. |
| `timeUsed` | 0–1 | Share of the time from `deadline.start` to `deadline.end` that has passed at `now`, clamped. |
| `pace` | −1–1 | `progress − timeUsed`. Negative = behind schedule. |
| `finale` | bool | At least one step, and every step done. |
| per-step state | | `done`, `index`, `label` for each step. Steps map to per-step elements (§5.2). |

### Accessibility

- A visually hidden `role="progressbar"` exposes `aria-valuenow` (0–100) and `aria-valuetext` ("3 of 7 steps complete (43%)").
- Each per-step element is focusable (`tabIndex=0`), has an `aria-label` (`"Draft: done"`), and shows its tooltip on hover, tap or focus.
- `prefers-reduced-motion: reduce` is honoured live: every enter becomes a short fade, layout moves become instant, idle motion other than `twinkle`/`flicker` stops, and particles are skipped.

---

## 2. How a config renders

1. **Validate** (scene-core). The config is parsed with Zod (`validate.ts`). It never throws:
   - If the config is valid, defaults are filled in and it renders.
   - If parts are invalid, each invalid layer, effect, gradient or filter is **dropped** and listed in `issues`. The rest still renders.
   - If the config is not an object or `meta` is invalid, the built-in fallback theme (`fallback.ts`) renders instead.
   - If an effect names an unknown emitter, the effect is dropped. An unknown `onDeath` is removed. Duplicate layer ids are dropped. A bad expression is reported and evaluates to `0`.
   - If rendering throws anyway, an error boundary shows the fallback theme.
2. **Layout** (scene-core). For each `perStepElement` layer, the engine computes slots (positions) and assigns steps to them.
3. **Render** (web renderer). React draws static SVG. Every animated thing is a wrapper marked with `data-*` attributes.
4. **Animate** (web renderer). After each update, the runtime diffs the new state against the old one and tweens only `transform` and `opacity` (GSAP). Particles are drawn on one `<canvas>` above the SVG.

**Draw order:** layers are drawn in array order (first = back). The particle canvas always sits above every SVG layer.

**Interaction:** only `perStepElement` layers receive pointer events. Every other layer is `pointer-events: none`, so glass, glows and overlays drawn on top never block hovering a step.

---

## 3. Coordinates

- All geometry is in **viewBox units**: `meta.viewBox = [w, h]` (default `[480, 320]`). The origin is top-left and y points down. Angles are in degrees, clockwise.
- Per-step element templates use **element-local** coordinates (§5.2). The engine places each element with its own transform.

---

## 4. Value syntax

### 4.1 `Num`: a number or an expression

Any field typed **Num** accepts a number or an expression string:

```
"w/2"   "h-16"   "0.4+r*0.6"   "r2<0.3"   "cx-cw/2"   "${1+floor(cr2*3)}"
```

- Operators: `+ - * / %`, `< <= > >= == !=`, `&& || !`, `a ? b : c`, parentheses.
- Functions: `min max abs floor ceil round sqrt sin cos pow lerp(a,b,t) clamp(x,lo,hi)`. Constant: `pi`.
- Booleans are `1`/`0`. Division by zero returns `0`. Results are clamped to ±100 000.
- **Anything else is a validation error** and the layer containing it is dropped. That includes an unknown identifier or function, property access (`.`), indexing, quotes, assignment, `;`, or more than 240 characters or 24 levels of nesting. Expressions are parsed by a small custom parser (`expr.ts`) and never reach `eval` or `Function` (§8).
- A documented variable used where it has no value (e.g. `cx` outside a cell) evaluates to `0`, with a console warning.
- Expressions are evaluated **once, at render**, and are for geometry only. They cannot read `progress` or time. Use conditions (§4.4) and bindings (§5.6) for anything that changes.

**Interpolation.** In `d`, `points`, `fill` and `stroke`, put expressions in braces: `"M0 0 L{w} {h*0.5}"`, `"0,0 {w},0 {w},-11"`, `"${2+floor(r*3)}"`.

### 4.2 Variables

| Where | Variables |
|---|---|
| everywhere | `vw`, `vh` (viewBox size) |
| inside a per-step element | `i` (slot index), `n` (slot count), `r`, `r2`, `r3` (stable randoms 0–1 per slot), `t` (0–1 position along the layout), `w`, `h` (box size, grid layout), `len` (branch length, tree), `side` (−1 left / 1 right, tree), `depth` (= t, tree), `rot` (slot rotation in degrees), `sc` (slot scale), `flip` (±1) |
| inside a cell | all of the slot's variables, plus `cx`, `cy` (cell centre), `cw`, `ch` (cell size, grid), `col`, `row`, `ci` (index), `cn` (count), `cr`, `cr2`, `cr3` (stable randoms) |
| inside a `repeat`ed node | `k` (0…count−1), `kn` (count), `rk`, `rk2`, `rk3` (stable randoms) |

Randoms are deterministic: they depend on `meta.seed`, the layer id and the index, so a scene looks the same on every load.

### 4.3 Paint

A paint is a string:

| Form | Example | Meaning |
|---|---|---|
| hex | `"#ffd38e"`, `"#fff8"` | Colour (#rgb, #rgba, #rrggbb, #rrggbbaa) |
| css fn | `"rgba(255,255,255,0.4)"` | `rgb()`, `rgba()`, `hsl()`, `hsla()` |
| palette | `"$3"` | `meta.palette[3]` (wraps around) |
| gradient | `"gradient:sky"` | A gradient in `defs.gradients` |
| none | `"none"`, `"transparent"` | No paint |

Anything else renders as `none`.

### 4.4 Condition (`visibleWhen`, `continuous.when`)

The string form is one of:

| Value | True when |
|---|---|
| `"always"` | always |
| `"finale"` / `"notFinale"` | all steps done / not all done |
| `"done"` | (per-step element) all of the slot's steps are done |
| `"started"` | (per-step element) at least one of the slot's steps is done |
| `"undone"` | (per-step element) none of the slot's steps are done |
| `"filler"` / `"real"` | (per-step element) the slot has no step / has steps |

The object form requires **every** listed key to hold. Ranges are inclusive:

```json
{ "timeUsed": [0.8, 1] }        { "pace": [-1, -0.2] }        { "progress": [0.5, 1], "slot": "done" }
{ "finale": true }
```

Conditions are re-evaluated on every update. When one flips, the node plays its `enter` transition forwards or backwards. A visible node never snaps away.

### 4.5 Enter (the transition used with `visibleWhen`)

| Field | Type | Default | Notes |
|---|---|---|---|
| `type` | `"fade" \| "pop" \| "grow" \| "rise" \| "draw" \| "none"` | `"fade"` | `pop`/`grow` scale about `origin`; `rise` moves up while fading in; `draw` stretches along local +x from `origin` (scaleX 0→1), so a line drawn from (0,0) along +x draws itself and retracts on exit |
| `duration` | s | fade .4, pop .5, grow .75, rise .5 | Exit runs at about 60% of this |
| `delay` | Num (s) | 0 | Expressions allowed (`"0.15+r*0.6"` staggers per slot) |
| `ease` | `smooth \| snappy \| spring \| soft \| linear \| bounce` | pop: `spring`, others `smooth` | |
| `from` | number | pop .3, grow .02, rise 10 | Start scale (pop/grow) or y offset (rise) |

---

## 5. ThemeConfig reference

```jsonc
{
  "version": 1,
  "meta":   { … },
  "defs":   { "gradients": [ … ], "filters": [ … ] },
  "layers": [ … ],                       // drawn in order, first = back
  "onStepComplete": [ Effect, … ],
  "onStepUndo":     [ Effect, … ],
  "milestones":     [ { "at": 0.5, "effects": [ Effect, … ] } ],   // "effect": {…} is also accepted
  "finale":         { "duration": 2.5, "effects": [ Effect, … ] }
}
```

### 5.0 `meta`

| Field | Type | Default | |
|---|---|---|---|
| `name` | string (1–60) | required | |
| `description` | string | `""` | |
| `palette` | hex[] (1–16) | required | Referenced as `$0…$15` |
| `background` | paint | `"#0b0c0e"` | CSS background of the container (gradients are ignored here) |
| `viewBox` | `[w, h]` | `[480, 320]` | Scene coordinate space and aspect ratio |
| `seed` | int | 1 | Changes every stable random |

### 5.0b `defs`

**Gradients:** `{ id, type: "linear", x1=0, y1=0, x2=0, y2=1, units="bbox", stops }` or `{ id, type: "radial", cx=.5, cy=.5, r=.5, fx?, fy?, units="bbox", stops }`.
`stops`: `[{ offset: 0–1, color: paint, opacity?: 0–1 }]` (1–12 stops). With `units: "bbox"` the coordinates are fractions of each shape's bounding box, so one gradient fits shapes of any size. With `"user"` they are viewBox units.

**Filters:** `{ id, type: "blur" | "glow", stdDeviation=4, color?, strength=1 }`. Filters are expensive, so use them sparingly. A radial gradient that fades to transparency is the cheap way to get a glow, and both demo themes use only that.

### 5.1 Nodes (`SvgNode`)

A node is drawn by every layer that has `nodes`. Types and their geometry fields (Num unless noted):

| `type` | Fields |
|---|---|
| `path` | `d` (string; braces allowed) |
| `rect` | `x`=0, `y`=0, `w`, `h`, `rx` |
| `circle` | `cx`=0, `cy`=0, `r` |
| `ellipse` | `cx`=0, `cy`=0, `rx`, `ry` |
| `polygon` | `points` (string; braces allowed) |
| `line` | `x1`, `y1`, `x2`, `y2` |
| `group` | `children: SvgNode[]` |
| `text` | `text` (string, ≤120 chars), `x`=0, `y`=0, `size`=12, `font` (`serif` \| `sans` \| `mono`, default `sans`), `weight` (100–900), `italic`, `letterSpacing` (scene units), `anchor` (`start` \| `middle` \| `end`, default `middle`; vertically centred on `y`) |

**Text.** `text` is plain text. The only placeholder is `{{title}}` (the `title` prop), or `{{title|Fallback}}` with a fallback for when no title is given. Any other braces are a validation error. The result is rendered as an SVG text node (never HTML), with control characters stripped. Font stacks come from the CSS variables `--ps-font-serif`, `--ps-font-sans` and `--ps-font-mono`. The demo loads Cormorant Garamond for serif.

Fields common to every node:

| Field | Type | Notes |
|---|---|---|
| `fill`, `stroke` | paint | |
| `strokeWidth` | Num | |
| `strokeLinecap`, `strokeLinejoin`, `strokeDasharray` | | standard SVG |
| `opacity` | Num | Base opacity. Animated opacity multiplies it. |
| `filter` | id | From `defs.filters` |
| `blend` | `normal screen multiply overlay soft-light lighten` | CSS mix-blend-mode. Avoid in motion-heavy scenes. |
| `transform` | `{ x, y, rotate, scale, scaleX, scaleY }` (Num) | Static placement, applied as translate → rotate → scale |
| `origin` | `[Num, Num]` | Pivot (node coordinates) for enter, idle and bindings. Default: centre of the node's bounding box. |
| `tag` | string or string[] | Name used by idle layers, bindings and effects to find the node |
| `if` | expression | Node is rendered only if non-zero (`"r2<0.3"`) |
| `repeat` | `{ count: 1–400, seed? }` | Renders the node `count` times with `k`, `rk…` variables |
| `visibleWhen` | Condition | §4.4 |
| `enter` | Enter | §4.5 |

### 5.2 Layer kinds

Every layer has an `id` (a letter, then letters, digits, `_` or `-`; unique) and a `kind`. Except for `particles` and `idle`, layers also take:
- `opacity` (0–1), `visibleWhen` and `enter`, which apply to the whole layer (for `links`, `enter` is per link);
- `tag`: a tag on the layer group, so effects and idle layers can target a whole layer (e.g. `pulse` the stars and their lines together);
- `origin`: `[x, y]`, the scene-unit pivot for layer-level pulse, idle or bindings. Give layers you pulse together the same origin.

#### `shape`: static artwork
`{ "kind": "shape", "nodes": SvgNode[] }`. Use it for sky, ground, pot and trunk. Nodes inside may still use `visibleWhen`, `tag`, `repeat`, and so on.

#### `perStepElement`: one element per step
| Field | Default | |
|---|---|---|
| `layout` | required | Layout rule (below) |
| `count` | `{ min: 0, max: 16 }` | Slot count = clamp(steps, min, max). Max 24. |
| `distribute` | `"spread"` | With fewer steps than slots: `spread` places steps evenly and leaves filler slots between them. `sequential` fills slots 0, 1, 2, … |
| `element.nodes` | `[]` | Template drawn once per slot, in element-local coordinates |
| `element.cells` | — | Optional repeated sub-elements split among the slot's steps (below) |
| `element.emitPoint` | `[0, 0]` | Local point where `"at": "element"` particles spawn |
| `element.pivot` | `[0, 0]` | Local pivot for `pulse` / `bounce` |
| `element.hitArea` | `[]` | Invisible shapes that receive hover, tap and focus. Provide one for small elements. |

**Mapping steps to slots.** With *steps ≤ slots*, each step gets one slot, and the extra slots are **fillers** (state `"filler"`, never interactive). With *steps > slots*, consecutive steps share a slot. Its cells are split between them in cascade order, and `"done"` means all of them are done.

**Slot identity.** A slot is keyed by its first step's id. When steps are added or removed, the other slots **tween** to their new positions, and a removed step's slot plays its exit before it unmounts.

Inside the template, nodes can use slot states (`"undone"`, `"started"`, `"done"`, `"filler"`) in `visibleWhen`. Tags `element` and `element-<layerId>` are put on each slot's inner group, so an idle layer can target whole elements (e.g. sway every branch around its pivot).

**Layout rules**

| `type` | Fields (defaults) | Places each slot at… | Template convention |
|---|---|---|---|
| `tree` | `spine: [[x,y]…]` (trunk centre line, bottom→top), `tRange [.18,.92]`, `elevation [8,40]` (deg, bottom→top), `length [70,40]` (bottom→top), `lengthJitter .12`, `angleJitter 6`, `trunkWidth [10,4]`, `startSide "left"` | anchors spread evenly along the spine. Sides alternate. Anchors sit on the trunk edge. | Draw the branch pointing **right (+x) from (0,0) at unit length 100**, curving up (−y). The engine rotates it, scales it by `len/100`, and mirrors left branches. Use `rotate: "-rot"` on parts that must stay level (foliage pads). |
| `grid` | `area [x,y,w,h]`, `columns "auto"\|n`, `gap 4`, `rowGap`, `widthJitter 0`, `height [min,max]` | `"auto"`: one bottom-aligned row with random widths and heights (skyline, shelf). A number: a uniform grid, top-down. | Local (0,0) is the box's top-left. Use `w`, `h`. |
| `scatter` | `area [x,y,w,h]`, `shape "rect"\|"ellipse"`, `minDistance`, `keyBy "index"\|"step"`, `scale [1,1]`, `rotate [0,0]` | well-spaced random points; keep them off the edges by insetting `area`. `index`: point *i* depends on the slot index, and earlier slots never move when steps are added. `step`: a fixed pool of points at least `minDistance` apart is built from the seed; each step hashes its id to a pool point (earlier steps win collisions). A step keeps its position across reloads and when steps are added, and in tests over 97% of positions survive removing a step at 16 steps (100% at 6). Slot randoms (`r`…) are also keyed by step id. | Local (0,0) is the point. |
| `path` | `points [[x,y]…]`, `smooth true`, `orient false`, `spacing "even"\|"ends"\|"cumulative"` | `even`: (i+½)/n along the path. `ends`: first and last slot on the endpoints. `cumulative`: at (Σ weight of slots 0…i) ÷ Σ weight, i.e. where progress lands when that step is done. Use a straight path from the fill level at progress 0 to the level at 1 and the marks line up with a `fill`. | Local (0,0) is the point. With `orient: true`, +x follows the tangent. |

**Cells** (`element.cells`): windows on a building, leaves on a branch, coins in a jar.

| Field | Default | |
|---|---|---|
| `arrange` | required | `{ type: "grid", area: [Num×4], cellW, cellH, gapX 2, gapY 2 }` fits as many cells as possible and centres them. `{ type: "scatter", center: [Num,Num], radius: [Num,Num], count, minDistance? }` places points in an ellipse. `{ type: "along", from, to, count, jitter 0 }` places points on a line. Max 200 cells per slot. |
| `transform` | — | Static transform for all cells (e.g. `{ x: 84, y: -27, rotate: "-rot" }`) |
| `off` | `[]` | Nodes drawn for every cell, always (unlit window) |
| `on` | required | Nodes drawn when the cell's step is done |
| `onRatio` | 1 | Share of cells that can ever light up. The others stay `off`, for realism. |
| `fillerOnRatio` | 0 | On filler slots, share of cells shown `on` permanently |
| `order` | `"index"` | Cascade order: `index random bottomUp topDown centerOut`. It also decides how cells are split between steps that share a slot. |
| `stagger` | .03 s | Delay between cells |
| `maxDuration` | .8 s | Cap on the whole cascade (stagger shrinks to fit) |
| `delay` | 0 | Wait before the cascade starts (e.g. let the branch grow first) |
| `enter` | `{ type: "pop" }` | Transition of each cell's `on` nodes. Undo runs the cascade in reverse. |

#### `fill`: a region that fills with progress
| Field | Default | |
|---|---|---|
| `mode` | `"sweep"` | `sweep` slides a paint into the region. `liquid` does the same with a wavy surface (direction `up` + `wave` only). `glow` maps `progress` onto the opacity of `nodes`. |
| `bounds` | required | `[x,y,w,h]` |
| `clip` | bounds rect | Nodes defining the region's shape (a jar, a rounded track) |
| `paint` | `"$0"` | |
| `direction` | `"up"` | `up down left right` |
| `range` | `[0,1]` | Progress 0–1 maps onto this fill level |
| `wave` | — | `{ amplitude 3, wavelength 40, period 3 }` (liquid) |
| `slosh` | — | `{ angle 4, duration 1.4, interactive false }`. A damped spring tilts the liquid around the bottom centre each time the level changes. `angle` is the peak in degrees and `duration` sets the oscillation speed. With `interactive: true`, pointer movement over the scene also kicks it, and on devices that report orientation the liquid leans against the tilt. iOS asks permission on the first tap on the scene, and if permission is refused or there is no sensor, it is skipped. Off under reduced motion. |
| `tints` | `[]` | Up to 6 extra paints drawn with **the same surface shape**, so they share level, wave and slosh: `{ paint "none", opacity 1, stroke?, strokeWidth?, visibleWhen?, enter? }`. Use them for a shade that fades in at 50% (`visibleWhen: { progress: [0.5, 1] }`), a glowing core, or a finale blaze. With a liquid, a `stroke` only shows along the surface (the sides are clipped), which draws a meniscus line. Note: `units: "user"` gradients on fill paints are in the liquid's own coordinates and **move with the surface** (surface ≈ `bounds.y`). |
| `nodes`, `opacityRange` | `[]`, `[0,1]` | glow mode |
| `duration` | .7 | Level tween |

#### `pathFollower`: an object moving along a path
| Field | Default | |
|---|---|---|
| `points` | required | `[[x,y]…]` polyline. `smooth: true` turns it into a curve. |
| `driver` | `"progress"` | `progress`, `timeUsed` or `pace` |
| `range` | `[0,1]` | Driver values mapped to path start → end |
| `orient` | false | Rotate the nodes along the tangent |
| `nodes` | required | The follower, drawn around (0,0) |
| `showPath` | — | `{ stroke, strokeWidth 1, opacity .4, dasharray? }` draws the track |
| `duration` | .8 | Tween when the driver changes |
| `ease` | ease-in-out | `smooth snappy spring soft linear bounce`, e.g. `smooth` for a pop that slows down as it rolls to a stop |

#### `links`: lines that connect per-step elements
`{ "kind": "links", "of": "<perStepElement layer id>", "rule": "previousDone", "anchor": [0,0], "trim": [0,0], "nodes": [...], "enter": { "type": "draw" } }`

Each done element links to the **nearest done element before it in step order**. Untick a middle step and its two links retract while a link from its neighbours draws in. Every link is a static node with its own condition, so links appear and disappear with their `enter` transition (and its reverse); nothing snaps.
- `nodes`: one link, drawn from (0,0) along +x to (`len`,0). Variables are `len` (link length after trim) and `angle`. A `visibleWhen: "finale"` group inside can brighten every link at 100%.
- `anchor`: element-local attachment point. `trim`: gap at the start and end in scene units (stop short of the stars).
- `enter`: per-link transition. Default `draw` (the line draws from the previous element to the new one; delay it so the element ignites first).
- Cost: one hidden link per ordered pair, so at most 276 at 24 slots.

#### `particles`: a canvas emitter
`{ "kind": "particles", "id": "...", "emitter": Emitter, "continuous"?: { rate, when: Condition, area: [x,y,w,h] } }`

`rate` is particles per second (0.01–60; 0.06 ≈ one every 16 s, good for a rare shooting star), or `{ driver: "progress" | "timeUsed" | "pace", range: [rateAt0, rateAt1] }` for a rate that follows a driver (driver clamped to 0–1). Example: bubbles that thicken as progress grows.

An emitter fires when an effect references its id (bursts). With `continuous`, it also emits `rate` particles per second at random points in `area` while `when` holds (e.g. falling petals during the finale, dust motes in daylight).

| Emitter field | Default | |
|---|---|---|
| `shape` | `"circle"` | `circle square petal leaf spark streak ring star` (`streak` draws a trail along the velocity; `spark` adds a soft halo) |
| `colors` | required | paints. `colorMode: "perBurst"` gives one colour per burst (fireworks); the default `"perParticle"` picks per particle. |
| `count` | 12 | Number or `[min,max]` per burst |
| `angle`, `spread` | −90, 360 | Direction (−90 = up) and cone, in degrees |
| `speed` | `[40,120]` | Units per second |
| `gravity` | 60 | Units/s², + is down. Use negative values to float. |
| `drag` | .6 | Share of velocity kept per second |
| `life` | `[0.8,1.4]` | Seconds |
| `size`, `sizeEnd` | `[2,4]`, 1 | Size multiplier at end of life |
| `spin` | `[0,0]` | Degrees per second (random sign) |
| `wobble`, `wobbleSpeed` | 0, 2 | Sideways sway (petals, leaves) |
| `jitter` | 0 | Spawn radius |
| `opacity` | 1 | |
| `blend` | `"normal"` | `"add"` for light (sparks, fireworks) |
| `trail` | .06 | Streak length factor |
| `onDeath` | — | Emitter id fired where each particle dies (rocket → burst → crackle) |
| `confine` | — | `{ fill: layerId, margin 1 }`. Particles spawn only below that fill's current (animated) surface and die when they rise above it, like bubbles. The fill must be `direction: "up"`. |

There are at most 900 live particles. The loop runs only while particles exist or a continuous emitter is active.

#### `timeReactive`: properties driven by time or pace
`{ "kind": "timeReactive", "nodes": SvgNode[], "bindings": Binding[] }`

| Binding field | Default | |
|---|---|---|
| `target` | `"*"` | A tag of nodes in this layer, or `"*"` for the whole layer group |
| `prop` | required | `opacity x y rotate scale scaleX scaleY fill` (`x`, `y` are offsets; `opacity` multiplies the node's opacity; scale props use the node's `origin`, e.g. a candle that shrinks toward its base with `scaleY`) |
| `driver` | `"timeUsed"` | `timeUsed`, `pace` or `progress` |
| `stops` | required | `[[driverValue, value], …]` sorted by driver value. Linear between stops, clamped outside. Values are numbers, or colours for `fill`. |
| `duration` | .6 | Tween when the value changes |

Prefer **opacity cross-fades between stacked layers** (morning / golden / dusk skies) over `fill`, which repaints. Do not bind and idle-animate the same property on the same node. Bind the group and idle-animate a child.

#### `idle`: looping ambient motion
`{ "kind": "idle", "target"?: tag, "nodes"?: SvgNode[], "motion": …, … }`. The layer animates every node in the scene carrying `target`, **or** its own top-level `nodes`.

| Field | Default | |
|---|---|---|
| `motion` | required | `sway` (rotate ±amplitude°), `float` (y ±amp), `drift` (x ±amp), `pulse` (scale 1→1+amp), `twinkle` (opacity 1↔min), `flicker` (random quick dips, then a pause), `travel` (x from 0 to amp, looping; negative = leftwards), `jitter` (rapid random rotate ±amp° and a slight squash, e.g. a nervous flame) |
| `when` | — | Condition. The motion runs only while it holds (e.g. `{ pace: [-1, -0.2] }`) and eases back to rest when it stops. |
| `amplitude` | 2 | Degrees, units or scale delta, depending on motion |
| `period` | `[3,5]` | Seconds per cycle. A range picks a random period per node so motion never syncs up. |
| `sample` | 1 | Share of matching nodes animated (use < 1 for hundreds of windows or leaves) |
| `min` | .4 | Lowest opacity for twinkle and flicker |
| `origin` | `"center"` | Pivot from the bounding box: `center bottom top left right`. A node's own `origin` wins. |

Idle motion starts on new nodes as they appear (a new branch starts swaying). It stops when they unmount.

### 5.3 Effects

Effects run from `onStepComplete`, `onStepUndo`, `milestones` and `finale`. Each one has an optional `delay` (s). `"element"` means the per-step element of the step that just changed.

| `type` | Fields (defaults) | Does |
|---|---|---|
| `particles` | `emitter`, `at: "element" \| "center" \| "point" \| "area" \| "fill"` (`element`), `point`, `area`, `count`, `repeat 1`, `interval .25` | A burst (or several) of the emitter. `fill`: a random point in `area` that lies below the surface of the emitter's `confine.fill`. |
| `pulse` | `target "element" \| "scene" \| tag`, `scale 1.06`, `duration .45` | Scale up, then spring back (about the element's `pivot`) |
| `bounce` | `target`, `amount .12`, `duration .55` | Squash and stretch about the pivot |
| `glow` | `target "element" \| "scene" \| tag`, `tag "glow"`, `peak 1`, `duration .9` | `element`/`scene`: flashes nodes with `tag` inside the target. A tag as `target`: flashes the nodes with that tag. Flashed nodes start invisible automatically. |
| `ripple` | `target "element" \| tag`, `tag "ripple"`, `scale 2.6`, `peak .8`, `duration 1.2` | Nodes with `tag` inside the target (or the nodes with the target tag) start at opacity `peak` and expand to `scale` while fading out: a ring pulsing outward. They start invisible. |
| `flash` | `color "#ffffff"`, `peak .2`, `duration .6` | A full-scene light flash |

- **onStepComplete:** fires per completed step. If several steps complete at once, their effects stagger by 90 ms, up to 10.
- **onStepUndo:** fires per un-ticked step. Visual exits are automatic, because every `visibleWhen` and cell reverses.
- **milestones:** fire when `progress` crosses `at` **upwards** (not on load, and not when the same change reaches 100%).
- **finale:** fires when the last step completes. `duration` is the intended length of the celebration (2–3 s). Nodes with `visibleWhen: "finale"` appear, and continuous emitters with `when: "finale"` start. If a step is un-ticked, they reverse.

---

## 6. The demo themes

| | Bonsai | Night Skyline |
|---|---|---|
| per-step element | `tree` layout: a branch grows from a bud (`grow`), then a pad pops in and leaves cascade from its centre | `grid` layout, 6–12 buildings: windows light **bottom-up** in a quick cascade (`onRatio .84`) |
| tick feedback | leaf burst, sparkles, glow, pulse | glow pulse, rising sparks, pulse |
| idle | branches sway, crown sways, 35% of leaves flutter, sun halo breathes, dust motes, stars twinkle at dusk | stars twinkle, 14% of unlit windows flicker, roof beacons blink, traffic travels, clouds drift, moon halo breathes |
| time-reactive | three stacked skies cross-fade (morning → golden → dusk), warm wash and dusk shade, the sun follows an arc and sets, the pot shadow shifts, stars fade in | the moon follows an arc with `timeUsed`; clouds roll in when `pace < −0.2`; the city glow tracks `progress` |
| finale | blossoms pop on every pad (random stagger), petal burst, drifting petals, pink flash | 10 rockets → per-burst-colour bursts → crackle, warm flash, all building glows pulse |

**Potion Jar** (`fill` liquid in a round-flask clip):
- **Per step:** a `path` layout with `cumulative` spacing places one etched level mark per step, exactly where the liquid lands. Completing a step raises the level, kicks the slosh spring, sends a confined bubble burst through the liquid, and glints the mark.
- **Idle:** the liquid wave never stops. Bubbles rise all the time and thicken with progress. The candle flame sways and its light flickers, and the window stars twinkle. Moving the pointer over the scene sloshes the liquid, and on mobile the liquid leans with the device where tilt is available.
- **Time-reactive:** the candle shrinks (`scaleY`) as `timeUsed` grows, while the flame and its light move down with it and the flame gets smaller. When `pace < −0.2`, the flame `jitter`s and flickers (idle `when`).
- **Milestone (50%):** a teal tint fades into the liquid and the glow brightens.
- **Finale:** the liquid blazes, the cork pops along an arc and rolls on the table (a `pathFollower` driven by progress 0.995→1), sparkles burst from the neck, and vapour keeps rising.

**Constellation** (minimal):
- **Stars:** step stars come from a `scatter` layout with `keyBy: "step"`, inset from the edges and at least 54 units apart. Unfinished stars are a dim dot.
- **Per step:** completing a step makes the star `grow` in with a halo and glints, a `ripple` ring pulses outward and a few sparks appear, then a `links` line `draw`s from the previous done star. Unticking reverses all of it.
- **Idle:** background stars twinkle slowly, the nebula drifts, and a rare shooting star (`streak` particle at 0.06 per second) crosses the sky.
- **Milestone (50%):** a pink and violet nebula fades in.
- **Finale:** every link brightens, the stars and links layers (`tag: "constellation"`, shared `origin`) pulse once, and `{{title|Your Constellation}}` rises in serif text.
- **Time-reactive:** blue, then purple, then an orange horizon fade in by `timeUsed`. A second set driven by `pace` brings dawn forward and dims the background stars when you are behind.

---

## 7. Instructions for generating a theme (for an AI)

1. Output **one JSON object** that matches §5. Use only the fields documented here: unknown keys fail validation, and the layer that contains them is dropped.
2. Choose `meta.viewBox` (480×320 is a good default) and a **restrained palette** of 8–14 colours: neutrals, one or two accents, and highlight and shadow tints. Refer to colours as `$n`.
3. Build depth from back to front: background → distant shapes (low contrast) → the subject → per-step elements → atmosphere overlays (time washes) → idle layers. Particles are always on top.
4. Light from one consistent side. Use bbox gradients for volume, thin highlight strokes at about 0.3–0.5 opacity, and soft shadow ellipses. Get glows from radial gradients that fade to transparent, not filters.
5. Exactly one `perStepElement` layer should carry the per-step reward. Give it:
   - an `"undone"` hint (a bud, a dark window, an empty socket) so future steps are visible;
   - a `"started"` / `"done"` reveal with `grow` or `pop`, and/or `cells` with a cascade;
   - a tagged `glow` node (it starts invisible; `glow` effects flash it);
   - a `hitArea` that covers the element;
   - `emitPoint` and `pivot` placed where feedback should come from.
6. `onStepComplete` should combine **one particle burst + one glow or pulse**, finishing within about 1.2 s. This feedback matters more than the scene.
7. Always add at least two `idle` layers so the scene is never still. Use `sample` below 0.5 when a tag matches more than about 60 nodes.
8. Add at least one `timeReactive` or `pathFollower` driven by `timeUsed`, and optionally a reaction to `pace < -0.2`.
9. `finale`: 2–3 s, made of a burst + a flash + nodes with `visibleWhen: "finale"`, and optionally a continuous emitter with `when: "finale"`.
10. Stay within budget: about 1,500 rendered SVG elements at 12 steps, 6 or fewer `filter` uses, and continuous emitters at 6 particles per second or fewer.

Check a theme with `pnpm check:themes` (from the repo root). Any line of output means something was dropped, clamped or defaulted.

---

## 8. Safety and resource limits

### Expressions
`expr.ts` tokenizes into numbers, identifiers and a fixed set of operator characters, then compiles a tree of closures with a recursive-descent parser. Identifiers are checked **at compile time** against frozen whitelists (`FUNCTIONS`, `VARIABLES`). At run time, variables are read with an own-property check, and only finite numbers are accepted. Nothing is ever turned into JavaScript. `packages/scene-core/tests/expr.test.ts` feeds it inputs such as `constructor.constructor('alert(1)')()`, `window.location`, `this` and `__proto__`, and also scans the engine source for `eval`, `Function(`, string timers and `innerHTML`.

### Strings that become markup
- **Path data** (`d`) may contain only path commands, numbers and `{expr}` blocks.
- **`points`** may contain only numbers and `{expr}` blocks.
- **Paints** must match one of the forms in §4.3. A gradient reference must be a valid id.
- **Effect and binding `target`s** must be tag-shaped, because they are used in DOM selectors.
- **Theme name, description and step labels** reach the page only as React text nodes or escaped attribute values (never HTML). Control and bidi-override characters are stripped, and labels are capped at 200 characters (`toPlainText`). `apps/web/tests/text-safety.test.tsx` renders `<img onerror>` / `<script>` labels and checks that no element is created.

### Limits (`limits.ts`)
Oversized **numbers are clamped** to the maximum and oversized **lists are truncated**, each with a warning in `issues`. Over-long `name` and `description` are truncated. Over-long **code-like strings (expressions, path data, paints) are rejected**, because a cut-off path or expression would be malformed, so their layer is dropped.

| Area | Limit |
|---|---|
| Layers | 40 |
| Nodes per layer / group children | 200 / 200 |
| Group nesting depth | 12 (deeper children removed) |
| `repeat.count` | 400 |
| Rendered SVG elements per scene (all repeats, slots, cells) | 6 000 (the rest are not drawn) |
| Per-step slots (`count.max`) | 24 |
| Element template nodes / hit-area nodes | 60 / 6 |
| Cell `on` / `off` nodes | 20 each |
| Cells per slot | 200 (`scatter`/`along` count ≤ 120) |
| Particles per burst | 300 |
| Particles on screen (all emitters) | 900 |
| Continuous emitter rate | 60/s |
| Particle life | 10 s |
| Effect `repeat` | 30 |
| Enter / binding duration | 4 s |
| Effect duration / delay | 4 s / 6 s |
| Finale duration | 5 s |
| Idle period | 60 s |
| Cell cascade duration / delay | 3 s |
| Effects per list / finale effects / milestones / bindings | 8 / 16 / 8 / 20 |
| Palette / gradients / stops / filters | 16 / 40 / 12 / 10 |
| Polyline points (spine, path, follower) | 60 |
| Path data / polygon points / expression / paint | 8 000 / 4 000 / 240 / 160 characters |
| Theme name / description / step label / text node | 60 / 400 / 200 / 120 characters |
| Coordinates (points, boxes) / any number | ±10 000 / ±100 000 |
| `onDeath` chains | must not loop (a loop is broken with a warning) |
