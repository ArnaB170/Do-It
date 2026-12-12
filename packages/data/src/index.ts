/**
 * @do-it/data — typed Supabase access for tasks and steps.
 * Plain TypeScript + @supabase/supabase-js. No React, Next.js or DOM code: the Expo app reuses it.
 */
export * from "./model";
export * from "./queries";
export type { Database, Json, Tables, TablesInsert, TablesUpdate } from "./database.types";
