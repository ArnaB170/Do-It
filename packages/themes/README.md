# @do-it/themes

Theme configs for `@do-it/scene-core`, stored as pure JSON:

| File | Theme |
|---|---|
| `bonsai.json` | Bonsai: a tree that grows a branch per step and blossoms at 100% |
| `night-skyline.json` | Night Skyline: buildings light up; fireworks at 100% |
| `potion-jar.json` | Potion Jar: liquid rises in a flask; the cork pops at 100% |
| `constellation.json` | Constellation: stars ignite and link; the task name appears at 100% |

```ts
import { themes, themeIds } from "@do-it/themes";      // raw JSON, keyed by id
import { validateTheme } from "@do-it/scene-core";
const { config, issues } = validateTheme(themes.bonsai);
```

- `pnpm check:themes` validates every theme and prints any dropped, clamped or defaulted field.
- `pnpm test` checks that every theme validates cleanly and that Constellation's star positions stay stable.
- `scripts/gen-*.mjs` are authoring aids that compute some geometry (trunk outlines, flask contour) and write the JSON. The engine only ever reads the JSON.

To add a theme, add `<id>.json`, register it in `index.ts`, then run `pnpm check:themes`. The config format is documented in `packages/scene-core/README.md`.
