// expo/metro-config already handles pnpm workspaces (SDK 52+): it watches the repo root and
// follows pnpm's symlinked node_modules, so @do-it/* packages (TypeScript source) resolve directly.
// Keep this file minimal; do not add watchFolders/nodeModulesPaths/disableHierarchicalLookup.
const { getDefaultConfig } = require("expo/metro-config");

module.exports = getDefaultConfig(__dirname);
