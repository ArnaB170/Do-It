// Config plugin: sign release builds with your own key when the DOIT_KEYSTORE_* environment variables are
// set (the GitHub workflow sets them from repository secrets). Without them, release builds fall back to
// the debug key, so local `expo run:android --variant release` still works.
const { withAppBuildGradle } = require("expo/config-plugins");

const MARK = "// doit-release-signing";

const SIGNING = `
        release { ${MARK}
            if (System.getenv("DOIT_KEYSTORE_FILE")) {
                storeFile file(System.getenv("DOIT_KEYSTORE_FILE"))
                storePassword System.getenv("DOIT_KEYSTORE_PASSWORD")
                keyAlias System.getenv("DOIT_KEY_ALIAS")
                keyPassword System.getenv("DOIT_KEY_PASSWORD")
            }
        }`;

function apply(src) {
  if (src.includes(MARK)) return src;
  const sc = src.indexOf("signingConfigs {");
  if (sc < 0) throw new Error("with-release-signing: signingConfigs block not found in app/build.gradle");
  const insertAt = sc + "signingConfigs {".length;
  let out = src.slice(0, insertAt) + SIGNING + src.slice(insertAt);

  // In the release build type, use the release key when it's configured.
  const rel = out.search(/buildTypes\s*\{[\s\S]*?release\s*\{/);
  if (rel < 0) throw new Error("with-release-signing: release build type not found");
  const relBlock = out.indexOf("release {", out.indexOf("buildTypes", rel));
  const debugRef = out.indexOf("signingConfig signingConfigs.debug", relBlock);
  if (debugRef < 0) throw new Error("with-release-signing: release signingConfig line not found");
  out =
    out.slice(0, debugRef) +
    'signingConfig System.getenv("DOIT_KEYSTORE_FILE") ? signingConfigs.release : signingConfigs.debug' +
    out.slice(debugRef + "signingConfig signingConfigs.debug".length);
  return out;
}

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    if (cfg.modResults.language !== "groovy") throw new Error("with-release-signing: expected a Groovy build.gradle");
    cfg.modResults.contents = apply(cfg.modResults.contents);
    return cfg;
  });
};
module.exports.apply = apply;
