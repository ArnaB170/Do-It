// The app's tsconfig doesn't load @types/node (it would clash with React Native's globals);
// declare just what the config tests use.
declare module "node:module" {
  export function createRequire(url: string): (id: string) => unknown;
}
interface ImportMeta { url: string }
declare const process: { env: Record<string, string | undefined> };
declare function structuredClone<T>(value: T): T;
