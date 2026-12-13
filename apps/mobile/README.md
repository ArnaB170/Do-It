# @do-it/mobile

The Do-It mobile app: Expo SDK 58, React Native 0.88, TypeScript, Expo Router. Runs in **Expo Go** on iOS and Android, so no native build is needed.

The animated scenes aren't ported yet. Tasks show progress, a countdown and pace as numbers and bars.

## Run it

```bash
# once, from the repo root
pnpm install
cp apps/mobile/.env.example apps/mobile/.env   # then fill in the two values

# start the dev server
pnpm --filter @do-it/mobile start               # or: cd apps/mobile && pnpm start
```

Scan the QR code with the **Camera** app (iPhone) or the **Expo Go** app (Android). Your phone and computer must be on the same Wi-Fi. If they can't see each other (guest Wi-Fi, campus network, VPN), use `pnpm start --tunnel`.

After changing `.env`, restart with a cleared cache: `pnpm start --clear`.

## Environment

| Variable | Value |
|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | Same project URL as `apps/web` |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | The anon (publishable) key, never the `service_role` key |

`.env` is gitignored. Expo puts `EXPO_PUBLIC_*` values into the app bundle at build time, so only put public values there. RLS protects the data.

## How it's put together

```
src/
  app/                      Expo Router routes
    _layout.tsx             providers, splash, auth guards (Stack.Protected)
    sign-in.tsx             email + password, "Create account" switch
    (app)/_layout.tsx       signed-in stack
    (app)/index.tsx         tasks list (pull to refresh, empty state, sign out)
    (app)/new.tsx           create task (native date/time pickers)
    (app)/task/[id].tsx     task detail (countdown, progress, pace, steps)
  components/               ui.tsx (Button, Field, Card, ProgressBar…), StepRow, DeadlinePicker, Logo
  lib/
    supabase.ts             client: SecureStore session, foreground auto-refresh, detectSessionInUrl: false
    chunked-storage.ts      splits the session into small SecureStore entries (unit-tested)
    session.tsx             session context + sign out
    step-store.ts           optimistic tick/add/rename/delete with rollback (unit-tested)
    auth-errors.ts          friendly auth error copy (unit-tested)
    theme.ts                colours and spacing from the website's dark theme
```

Rules the code follows:

- **Data:** all of it goes through `@do-it/data`. The app has no Supabase queries of its own. It only calls `supabase.auth.*` for sign-in and sign-out.
- **Math:** progress, time used, pace, the pace label and the countdown all come from `@do-it/scene-core` (`derive`, `paceStatus`, `timeLeft`, `formatTimeLeft`).
- **Session storage:** the session lives in the iOS Keychain or Android Keystore via `expo-secure-store`, never AsyncStorage. SecureStore entries should stay under about 2 KB, so the session is stored in chunks.
- **Token refresh:** it only runs while the app is in the foreground, and it restarts as soon as you come back to the app.

## Metro and pnpm

No special setup is needed. `metro.config.js` is just `getDefaultConfig`. Since SDK 52, Expo's Metro config handles monorepos itself: it watches the repo root and follows pnpm's symlinks. SDK 54 and later support pnpm's default isolated `node_modules`. The workspace packages are TypeScript source and resolve straight from `packages/*`.

Don't add `watchFolders`, `nodeModulesPaths` or `disableHierarchicalLookup`; they break this setup. `expo export` for both platforms is verified to bundle all three `@do-it/*` packages.

## Commands

```bash
pnpm typecheck     # tsc --noEmit
pnpm test          # vitest (pure modules in src/lib)
pnpm doctor        # expo-doctor (needs internet)
```

## Expo Go vs a development build

Everything here is in Expo Go: expo-router, react-native-screens, react-native-safe-area-context, expo-secure-store, `@react-native-community/datetimepicker`, expo-haptics, expo-splash-screen and `@expo/vector-icons`. `react-native-url-polyfill` and supabase-js are plain JavaScript.

You need a development build (`npx expo run:ios|android`, or `npx eas-cli@latest build --profile development`) when you:

- add a native library Expo Go doesn't include (for example Skia for the animated scenes, or a native Google Sign-In SDK)
- want your own app icon, name, splash screen or URL scheme on the device. Expo Go always shows its own, and the custom `doit://` scheme only works in your own build.
- add push notifications. Remote push on Android isn't supported in Expo Go.
