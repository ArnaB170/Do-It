import { createRequire } from "node:module";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const signing = require("../plugins/with-release-signing.js") as { apply: (src: string) => string };
const appConfig = require("../app.config.js") as (ctx: { config: Record<string, unknown> }) => Record<string, any>;

// The relevant part of the app/build.gradle that `expo prebuild` generates (SDK 58).
const GRADLE = `
android {
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            // Caution! In production, you need to generate your own keystore file.
            signingConfig signingConfigs.debug
            minifyEnabled enableMinifyInReleaseBuilds
        }
    }
}`;

describe("release signing plugin", () => {
  it("adds an env-driven release key and uses it only for release builds", () => {
    const out = signing.apply(GRADLE);
    expect(out).toContain('storeFile file(System.getenv("DOIT_KEYSTORE_FILE"))');
    expect(out).toContain('signingConfig System.getenv("DOIT_KEYSTORE_FILE") ? signingConfigs.release : signingConfigs.debug');
    // debug build type untouched
    expect(out.match(/debug \{\s*signingConfig signingConfigs\.debug/)).not.toBeNull();
    // idempotent
    expect(signing.apply(out)).toBe(out);
  });
  it("fails loudly if the template changes", () => {
    expect(() => signing.apply("android { }")).toThrow(/signingConfigs/);
  });
});

describe("app.config.js", () => {
  const base = { name: "Do-It", version: "0.1.0", android: { package: "com.arnabsen.doit", versionCode: 1 }, plugins: [] };
  beforeEach(() => { delete process.env.APP_VERSION; delete process.env.ANDROID_VERSION_CODE; });
  afterEach(() => { delete process.env.APP_VERSION; delete process.env.ANDROID_VERSION_CODE; });
  it("keeps app.json values locally", () => {
    const c = appConfig({ config: structuredClone(base) });
    expect(c.version).toBe("0.1.0");
    expect(c.android).toMatchObject({ package: "com.arnabsen.doit", versionCode: 1 });
  });
  it("takes version and versionCode from the release workflow", () => {
    process.env.APP_VERSION = "0.2.0";
    process.env.ANDROID_VERSION_CODE = "142";
    const c = appConfig({ config: structuredClone(base) });
    expect(c.version).toBe("0.2.0");
    expect(c.android.versionCode).toBe(142);
  });
});
