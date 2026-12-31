import { describe, expect, it, vi } from "vitest";
import { DataError, type DoItClient, type Step } from "@do-it/data";
import { createChunkedStorage, safeKey, type SecureBackend } from "../src/lib/chunked-storage";
import { checkCredentials, friendlyAuthError } from "../src/lib/auth-errors";
import { createStepStore, type StepOps } from "../src/lib/step-store";
import { signedPct, splitSteps, themeName, THEME_CHOICES } from "../src/lib/format";

function memoryBackend() {
  const map = new Map<string, string>();
  const backend: SecureBackend = {
    getItemAsync: async (k) => map.get(k) ?? null,
    setItemAsync: async (k, v) => { if (!/^[A-Za-z0-9._-]+$/.test(k)) throw new Error(`bad key ${k}`); if (v.length > 2048) throw new Error("too big"); map.set(k, v); },
    deleteItemAsync: async (k) => { map.delete(k); },
  };
  return { map, backend };
}

describe("chunked secure storage", () => {
  it("round-trips values larger than one SecureStore entry and cleans up old chunks", async () => {
    const { map, backend } = memoryBackend();
    const s = createChunkedStorage(backend, 100);
    const big = "x".repeat(450);
    await s.setItem("sb-auth:token", big);
    expect(await s.getItem("sb-auth:token")).toBe(big);
    expect(map.get(safeKey("sb-auth:token"))).toBe("5");
    await s.setItem("sb-auth:token", "small");
    expect(await s.getItem("sb-auth:token")).toBe("small");
    expect([...map.keys()].filter((k) => k.startsWith("sb-auth_token.")).length).toBe(1);
    await s.removeItem("sb-auth:token");
    expect(map.size).toBe(0);
    expect(await s.getItem("sb-auth:token")).toBeNull();
  });

  it("treats a half-written value as missing", async () => {
    const { map, backend } = memoryBackend();
    const s = createChunkedStorage(backend, 10);
    await s.setItem("k", "abcdefghijklmnopqrst");
    map.delete("k.1");
    expect(await s.getItem("k")).toBeNull();
  });
});

describe("auth errors", () => {
  it("maps Supabase codes and messages to friendly copy", () => {
    expect(friendlyAuthError({ code: "invalid_credentials", message: "x" }, "sign-in")).toEqual({ message: "That email and password don't match. Check them and try again.", field: "password" });
    expect(friendlyAuthError({ code: "user_already_exists" }, "sign-up").field).toBe("email");
    expect(friendlyAuthError({ message: "Password should be at least 8 characters" }, "sign-up").message).toMatch(/at least 8/);
    expect(friendlyAuthError({ message: "Network request failed" }, "sign-in").message).toMatch(/connection/);
    expect(friendlyAuthError(null, "sign-up").message).toBe("We couldn't create your account. Please try again.");
  });
  it("checks input before calling the server", () => {
    expect(checkCredentials("", "x", "sign-in")?.field).toBe("email");
    expect(checkCredentials("not-an-email", "x", "sign-in")?.field).toBe("email");
    expect(checkCredentials("a@b.co", "short", "sign-up")?.message).toMatch(/at least 8/);
    expect(checkCredentials("a@b.co", "short", "sign-in")).toBeNull();
  });
});

const step = (id: string, done = false, position = 0): Step => ({ id, taskId: "t1", label: id.toUpperCase(), position, weight: 1, done, completedAt: null, createdAt: "2026-01-01T00:00:00Z" });
const client = {} as DoItClient;
const deferred = <T,>() => { let resolve!: (v: T) => void, reject!: (e: unknown) => void; const promise = new Promise<T>((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };

describe("optimistic step store", () => {
  it("ticks instantly, then keeps the change once saved", async () => {
    const save = deferred<Step>();
    const ops = { toggleStep: vi.fn(() => save.promise) } as unknown as StepOps;
    const store = createStepStore(client, "t1", [step("a"), step("b", false, 1)], () => {}, ops);
    const pending = store.toggle("a", true);
    expect(store.get()[0].done).toBe(true); // before the server answers
    save.resolve({ ...step("a", true), completedAt: "2026-01-02T00:00:00Z" });
    await pending;
    expect(store.get()[0]).toMatchObject({ done: true, completedAt: "2026-01-02T00:00:00Z" });
  });

  it("syncs a step completed by the atomic pomodoro finish without a second request", () => {
    const store = createStepStore(client, "t1", [step("a"), step("b", false, 1)], () => {});
    store.syncDone("a");
    expect(store.get()[0]).toMatchObject({ done: true });
    expect(store.get()[1].done).toBe(false);
  });

  it("rolls back and reports a friendly error when a save fails", async () => {
    const onError = vi.fn();
    const ops = { toggleStep: vi.fn(async () => { throw new DataError("Could not update the step. Please try again."); }) } as unknown as StepOps;
    const store = createStepStore(client, "t1", [step("a")], onError, ops);
    await store.toggle("a", true);
    expect(store.get()[0].done).toBe(false);
    expect(onError).toHaveBeenCalledWith("Could not update the step. Please try again.");
  });

  it("does not undo a newer change when an older save fails", async () => {
    const first = deferred<Step>(), second = deferred<Step>();
    const ops = { toggleStep: vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise) } as unknown as StepOps;
    const store = createStepStore(client, "t1", [step("a")], () => {}, ops);
    const p1 = store.toggle("a", true);
    const p2 = store.toggle("a", false);
    first.reject(new Error("offline"));
    second.resolve(step("a", false));
    await Promise.all([p1, p2]);
    expect(store.get()[0].done).toBe(false);
  });

  it("adds, renames and deletes optimistically with rollback", async () => {
    const onError = vi.fn();
    const ops = {
      addStep: vi.fn(async (_c, _t, s: { label: string; position: number }) => ({ ...step("c", false, s.position), label: s.label })),
      updateStep: vi.fn(async () => { throw new Error("nope"); }),
      deleteStep: vi.fn(async () => { throw new Error("nope"); }),
    } as unknown as StepOps;
    const store = createStepStore(client, "t1", [step("a"), step("b", false, 1)], onError, ops);
    const adding = store.add("  Write tests ");
    expect(store.get()[2]).toMatchObject({ label: "Write tests", pending: true, position: 2 });
    await adding;
    expect(store.get()[2]).toMatchObject({ id: "c", label: "Write tests" });
    await store.rename("a", "Renamed");
    expect(store.get()[0].label).toBe("A");
    await store.remove("b");
    expect(store.get().map((s) => s.id)).toEqual(["a", "b", "c"]);
    expect(onError).toHaveBeenCalledTimes(2);
  });
});

describe("format", () => {
  it("reads theme names from the theme JSON", () => {
    expect(themeName("bonsai")).toBe("Bonsai");
    expect(themeName("nope")).toBe("Unknown scene");
    expect(THEME_CHOICES.map((t) => t.name)).toEqual(["Bonsai", "Night Skyline", "Potion Jar", "Constellation", "Naruto vs Pain", "Zoro's Workout", "Shadow Monarch", "Lo-Fi Cat Desk"]);
  });
  it("splits pasted lists and formats signed percentages", () => {
    expect(splitSteps("- one\n2. two\n\n• three ")).toEqual(["one", "two", "three"]);
    expect(signedPct(0.123)).toBe("+12%");
    expect(signedPct(-0.004)).toBe("±0%");
    expect(signedPct(-0.25)).toBe("−25%");
  });
});
