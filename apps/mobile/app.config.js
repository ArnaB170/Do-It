// Extends app.json with values that differ per build (set by the GitHub release workflow).
// APP_VERSION: e.g. "0.2.0" (from the git tag v0.2.0); ANDROID_VERSION_CODE: an increasing integer.
const withReleaseSigning = require("./plugins/with-release-signing");

module.exports = ({ config }) => {
  const version = process.env.APP_VERSION || config.version;
  const versionCode = Number.parseInt(process.env.ANDROID_VERSION_CODE || "", 10);
  return withReleaseSigning({
    ...config,
    version,
    android: {
      ...config.android,
      ...(Number.isFinite(versionCode) && versionCode > 0 ? { versionCode } : {}),
    },
  });
};
