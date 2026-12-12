/** A tiny stand-in for the Supabase client: records every builder call and returns a canned result. */
import type { DoItClient } from "../src/queries";

export interface Call { table?: string; rpc?: string; args?: unknown; chain: [string, unknown[]][] }
type Result = { data: unknown; error: null | { message: string; code?: string } };

export function fakeClient(respond: (call: Call) => Result) {
  const calls: Call[] = [];
  const builder = (call: Call): unknown =>
    new Proxy(
      {},
      {
        get(_t, prop: string) {
          if (prop === "then") {
            const res = respond(call);
            return (ok: (r: Result) => unknown, bad?: (e: unknown) => unknown) => Promise.resolve(res).then(ok, bad);
          }
          return (...args: unknown[]) => {
            call.chain.push([prop, args]);
            return builder(call);
          };
        },
      },
    );
  const client = {
    from(table: string) {
      const call: Call = { table, chain: [] };
      calls.push(call);
      return builder(call);
    },
    rpc(name: string, args: unknown) {
      const call: Call = { rpc: name, args, chain: [] };
      calls.push(call);
      return builder(call);
    },
  } as unknown as DoItClient;
  return { client, calls };
}
