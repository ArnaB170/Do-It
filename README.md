# Do-It

Do-It is a productivity app where each task shows an animated scene that advances as you complete steps. Every scene is a JSON config rendered by a shared engine.

```
apps/
  web/                  Next.js app: /demo page and the web renderer
    lib/scene-renderer/   React + SVG + GSAP + canvas: draws and animates what scene-core computes
packages/
  scene-core/           platform-independent engine logic (TypeScript + Zod only), shared with a future Expo app
  themes/               theme configs (bonsai, night-skyline, potion-jar, constellation) + check:themes
```

`apps/web` imports `@do-it/scene-core` and `@do-it/themes` (TypeScript source, through `transpilePackages`).

## Commands (repo root)

```bash
pnpm install
pnpm dev            # http://localhost:3000/demo
pnpm build          # turbo: builds apps/web
pnpm typecheck      # all packages
pnpm test           # scene-core (expressions, limits, primitives, purity), themes, web (text safety)
pnpm check:themes   # validates every theme
pnpm gen:themes     # re-generates the demo theme JSON from packages/themes/scripts
```

## Docs

- **Engine, ThemeConfig reference, limits and the AI authoring guide:** [`packages/scene-core/README.md`](packages/scene-core/README.md)
- **Themes:** [`packages/themes/README.md`](packages/themes/README.md)
