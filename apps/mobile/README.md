# @do-it/mobile

The Do-It mobile app: Expo SDK 58, React Native 0.88, TypeScript, Expo Router. Runs in **Expo Go** on iOS and Android, so no native build is needed.

The task screen shows the website's animated scene in a WebView (`SceneView`). The renderer isn't ported to native.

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
| `EXPO_PUBLIC_WEB_URL` | The site that serves `/embed`: `https://doit-pink.vercel.app`. For testing against `pnpm dev`, use `http://<your-PC-LAN-IP>:3000` (plain http is only allowed for localhost and LAN IPs). |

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
  components/               ui.tsx (Button, Field, Card, ProgressBar…), StepRow, DeadlinePicker, Logo, SceneView, WallpaperButton
  lib/
    supabase.ts             client: SecureStore session, foreground auto-refresh, detectSessionInUrl: false
    chunked-storage.ts      splits the session into small SecureStore entries (unit-tested)
    session.tsx             session context + sign out
    step-store.ts           optimistic tick/add/rename/delete with rollback (unit-tested)
    auth-errors.ts          friendly auth error copy (unit-tested)
    embed-url.ts            exact-origin checks for embedded pages (unit-tested)
    locked-webview.ts       the shared WebView security props (unit-tested)
    wallpaper-request.ts    screen size + wallpaper message (unit-tested)
    save-wallpaper.ts       write PNG, save to gallery, share fallback
modules/doit-wallpaper/     local Expo module: set lock/home wallpaper (Android, Kotlin)
plugins/                    with-release-signing.js (release key from env)
scripts/make-icons.py       regenerates the app icons
    theme.ts                colours and spacing from the website's dark theme
```

## The animated scene (`SceneView`)

`SceneView` loads `${EXPO_PUBLIC_WEB_URL}/embed` in a `react-native-webview` and talks to it by message. The format is defined once, in `@do-it/scene-core` (`encodeSceneMessage` / `parseSceneMessage`):

1. The page posts `"ready"` once it has mounted.
2. The app sends `{ type: "scene", themeId, steps, deadline, title, now }`, a JSON string. It sends it again whenever steps, theme, deadline or title change, so ticking a step animates the scene instead of reloading it. It also sends the clock once a minute so time-based layers keep moving.
3. Only saved steps are sent. A step with a temporary id would disappear and reappear when its real id arrives.

**Security**
- The WebView can only load the exact origin of `EXPO_PUBLIC_WEB_URL`; every other URL is blocked, and none is opened in the phone's browser.
- File access and mixed content are off. It runs incognito, with no shared or third-party cookies and no new windows.
- No auth token, user id or cookie is ever sent to the page.
- The page has its own CSP, which blocks requests to any other host.

**States**
- **Loading:** a spinner on the theme's background colour, at the theme's aspect ratio (3:2).
- **Can't load** (offline, an HTTP error, or no `"ready"` within 15 s): a plain progress bar with a **Retry** button. The checklist below keeps working.
- **Unknown theme id:** uses Bonsai.

**Battery:** after 10 seconds off this screen, or with the app in the background, the WebView is removed. It reloads when you come back.

The `/embed` page has to be deployed: the phone loads it from the live website, not from your computer.

## Save as wallpaper (`WallpaperButton`)

The task screen has a **Save as wallpaper** button. Here's what happens when you tap it:

1. A hidden WebView loads `${EXPO_PUBLIC_WEB_URL}/embed/wallpaper`. It uses the same locked-down rules as `SceneView`, from `lib/locked-webview.ts`.
2. When the page says `"ready"`, the app sends the scene message plus the screen's physical size (`Dimensions.get("screen")` × scale, in portrait) and the status-bar height. Then it sends `"export"`.
3. The page draws the PNG and sends it back as base64. The app checks it with `parseWallpaperResult` (it must be a real base64 PNG).
4. The app writes the file to the cache with `expo-file-system`. It then asks `expo-media-library` for **write-only** photo permission (Android 13+: photos only) and saves the image with `Asset.create`.
5. If permission is denied, the app explains why it's needed and offers **Open settings** or **Share instead**. If the gallery save fails for any other reason, the share sheet (`expo-sharing`) opens automatically.
6. Afterwards, a message explains how to set the image as the lock screen wallpaper.

If the page doesn't answer within 30 seconds, you get an error and nothing is saved. Unknown themes use Bonsai. The message never includes a user id, token or email.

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

## Installable Android app (APK from GitHub Releases)

The Android app can be installed straight from the repo's **Releases** page, no Expo Go needed. The installed app also has the native `DoitWallpaper` module (`modules/doit-wallpaper`, Kotlin, using Android's `WallpaperManager`), so **Save as wallpaper** offers **Lock screen / Home screen / Lock and home screen / Save to gallery**, and sets the wallpaper in one tap. In Expo Go the module isn't there, so the button falls back to saving to the gallery.

`.github/workflows/android-release.yml` builds the APK on GitHub's servers:

1. Type checks and tests the app.
2. Runs `expo prebuild` and builds the release APK with Gradle (arm64-v8a and armeabi-v7a, which cover almost all phones).
3. On a `v*` tag, publishes a Release named "Do-It x.y.z" with `Do-It-x.y.z.apk` attached. A manual run (**Actions → Android release → Run workflow**) attaches the APK to the run instead.

### One-time setup

**1. Create a signing key.** Updates install over the old app only if they're signed with the same key. You need Java's `keytool`, which comes with any JDK (e.g. Temurin 17) or with Android Studio (`<Android Studio>/jbr/bin/keytool`):

```bash
keytool -genkeypair -v -storetype PKCS12 -keystore doit-release.keystore -alias doit -keyalg RSA -keysize 2048 -validity 10000
```

Back up `doit-release.keystore` and its password somewhere safe, outside the repo; `*.keystore` is gitignored. If you lose it, the next version can't update the installed app; it would have to be uninstalled first.

Then turn it into text for GitHub:

- **Windows PowerShell:** `[Convert]::ToBase64String([IO.File]::ReadAllBytes("doit-release.keystore")) | Set-Clipboard`
- **macOS:** `base64 -i doit-release.keystore | pbcopy`
- **Linux:** `base64 -w0 doit-release.keystore`

**2. Add repository secrets.** On GitHub, go to **Settings → Secrets and variables → Actions → New repository secret**:

| Secret | Value |
|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | same as in `apps/mobile/.env` |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | same as in `apps/mobile/.env` |
| `EXPO_PUBLIC_WEB_URL` | `https://doit-pink.vercel.app` |
| `ANDROID_KEYSTORE_BASE64` | the base64 text from step 1 |
| `ANDROID_KEYSTORE_PASSWORD` | the keystore password |
| `ANDROID_KEY_ALIAS` | `doit` |
| `ANDROID_KEY_PASSWORD` | the key password (with PKCS12 it's the same as the keystore password) |

Without the keystore secrets, the build still works but is signed with a throwaway debug key.

### Releasing

```bash
git tag v0.2.0
git push origin v0.2.0
```

The build takes about 10–20 minutes the first time and is faster afterwards (Gradle cache). On your phone, open the Release page, tap the `.apk` under **Assets**, and open the download. Android will ask once to allow installs from your browser or file manager ("Install unknown apps"). Play Protect may warn that the app isn't from the Play Store; choose **Install anyway**.

The app id is `com.arnabsen.doit` (`app.json`). Don't change it after people have installed the app: a different id installs as a separate app.

## Expo Go vs a development build

Everything here is in Expo Go: react-native-webview, expo-file-system, expo-media-library, expo-sharing, expo-router, react-native-screens, react-native-safe-area-context, expo-secure-store, `@react-native-community/datetimepicker`, expo-haptics, expo-splash-screen and `@expo/vector-icons`. `react-native-url-polyfill` and supabase-js are plain JavaScript.

You need a development build (`npx expo run:ios|android`, or `npx eas-cli@latest build --profile development`) when you:

- use the one-tap **Set as wallpaper** (native `DoitWallpaper` module). It's in the APK from GitHub Releases, or in a local development build (`pnpm --filter @do-it/mobile exec expo run:android`)
- add a native library Expo Go doesn't include (for example Skia, if the scenes are ever drawn natively, or a native Google Sign-In SDK)
- want the gallery permission dialog to show Do-It's own name and wording. The `expo-media-library` plugin in `app.json` (write-only, photos only) only takes effect in your own build.
- want your own app icon, name, splash screen or URL scheme on the device. Expo Go always shows its own, and the custom `doit://` scheme only works in your own build.
- add push notifications. Remote push on Android isn't supported in Expo Go.
