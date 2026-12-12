/**
 * Tiny, safe expression language for geometry (no eval, no globals).
 *
 *   numbers, variables, + - * / %, comparisons < <= > >= == !=, && || !, a ? b : c, ( )
 *   functions: min max abs floor ceil round sqrt sin cos pow lerp clamp
 *   constants: pi
 *
 * Strings may embed expressions in braces: "M0 0 L{w} {h*0.5}" or "${2+floor(r*3)}".
 * Unknown variables and syntax errors evaluate to 0 and are reported once.
 */
import type { Num } from "./schema";

export type Vars = Record<string, number>;
type Fn = (v: Vars) => number;

const FUNCS: Record<string, (...a: number[]) => number> = {
  min: Math.min,
  max: Math.max,
  abs: Math.abs,
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
  sqrt: Math.sqrt,
  sin: Math.sin,
  cos: Math.cos,
  pow: Math.pow,
  lerp: (a, b, t) => a + (b - a) * t,
  clamp: (x, lo, hi) => Math.min(hi, Math.max(lo, x)),
};

type Tok = { t: "num"; v: number } | { t: "id"; v: string } | { t: "op"; v: string };

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === " " || c === "\t" || c === "\n") { i++; continue; }
    if (/[0-9.]/.test(c)) {
      const m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(src.slice(i));
      if (!m) throw new Error(`bad number at ${i}`);
      out.push({ t: "num", v: parseFloat(m[0]) });
      i += m[0].length;
      continue;
    }
    if (/[a-zA-Z_]/.test(c)) {
      const m = /^[a-zA-Z_][a-zA-Z0-9_]*/.exec(src.slice(i))!;
      out.push({ t: "id", v: m[0] });
      i += m[0].length;
      continue;
    }
    const two = src.slice(i, i + 2);
    if (["<=", ">=", "==", "!=", "&&", "||"].includes(two)) { out.push({ t: "op", v: two }); i += 2; continue; }
    if ("+-*/%<>!?:(),".includes(c)) { out.push({ t: "op", v: c }); i++; continue; }
    throw new Error(`unexpected '${c}' at ${i}`);
  }
  return out;
}

const BIN: Record<string, [number, (a: number, b: number) => number]> = {
  "||": [1, (a, b) => (a || b ? 1 : 0)],
  "&&": [2, (a, b) => (a && b ? 1 : 0)],
  "==": [3, (a, b) => (a === b ? 1 : 0)],
  "!=": [3, (a, b) => (a !== b ? 1 : 0)],
  "<": [4, (a, b) => (a < b ? 1 : 0)],
  "<=": [4, (a, b) => (a <= b ? 1 : 0)],
  ">": [4, (a, b) => (a > b ? 1 : 0)],
  ">=": [4, (a, b) => (a >= b ? 1 : 0)],
  "+": [5, (a, b) => a + b],
  "-": [5, (a, b) => a - b],
  "*": [6, (a, b) => a * b],
  "/": [6, (a, b) => (b === 0 ? 0 : a / b)],
  "%": [6, (a, b) => (b === 0 ? 0 : a % b)],
};

function parse(toks: Tok[]): Fn {
  let p = 0;
  const peek = () => toks[p];
  const isOp = (v: string) => peek()?.t === "op" && peek()!.v === v;
  const expect = (v: string) => {
    if (!isOp(v)) throw new Error(`expected '${v}'`);
    p++;
  };

  function primary(): Fn {
    const tk = toks[p++];
    if (!tk) throw new Error("unexpected end");
    if (tk.t === "num") { const v = tk.v; return () => v; }
    if (tk.t === "id") {
      const name = tk.v;
      if (isOp("(")) {
        p++;
        const args: Fn[] = [];
        if (!isOp(")")) {
          args.push(ternary());
          while (isOp(",")) { p++; args.push(ternary()); }
        }
        expect(")");
        const f = FUNCS[name];
        if (!f) throw new Error(`unknown function ${name}`);
        return (v) => f(...args.map((a) => a(v)));
      }
      if (name === "pi") return () => Math.PI;
      return (v) => {
        const x = v[name];
        if (x === undefined) throw new UnknownVar(name);
        return x;
      };
    }
    if (tk.v === "(") { const e = ternary(); expect(")"); return e; }
    if (tk.v === "-") { const e = unaryOrPrimary(); return (v) => -e(v); }
    if (tk.v === "+") return unaryOrPrimary();
    if (tk.v === "!") { const e = unaryOrPrimary(); return (v) => (e(v) ? 0 : 1); }
    throw new Error(`unexpected '${tk.v}'`);
  }
  const unaryOrPrimary = primary;

  function binary(minPrec: number): Fn {
    let left = primary();
    for (;;) {
      const tk = peek();
      if (!tk || tk.t !== "op" || !BIN[tk.v] || BIN[tk.v][0] < minPrec) return left;
      p++;
      const [prec, op] = BIN[tk.v];
      const right = binary(prec + 1);
      const l = left;
      left = (v) => op(l(v), right(v));
    }
  }

  function ternary(): Fn {
    const cond = binary(1);
    if (isOp("?")) {
      p++;
      const a = ternary();
      expect(":");
      const b = ternary();
      return (v) => (cond(v) ? a(v) : b(v));
    }
    return cond;
  }

  const root = ternary();
  if (p < toks.length) throw new Error(`unexpected '${(toks[p] as Tok).v}'`);
  return root;
}

class UnknownVar extends Error {
  constructor(public varName: string) { super(`unknown variable '${varName}'`); }
}

const cache = new Map<string, Fn | Error>();
const warned = new Set<string>();

function warnOnce(key: string, msg: string) {
  if (warned.has(key)) return;
  warned.add(key);
  if (typeof console !== "undefined") console.warn(`[scene-engine] ${msg}`);
}

/** Compile an expression; returns an Error instead of throwing. */
export function compile(src: string): Fn | Error {
  let f = cache.get(src);
  if (!f) {
    try { f = parse(tokenize(src)); } catch (e) { f = e instanceof Error ? e : new Error(String(e)); }
    cache.set(src, f);
  }
  return f;
}

/** Syntax check used by validation. Returns an error message or null. */
export function checkExpr(src: string): string | null {
  const f = compile(src);
  return f instanceof Error ? f.message : null;
}

export function evalExpr(src: string, vars: Vars): number {
  const f = compile(src);
  if (f instanceof Error) { warnOnce(src, `expression "${src}": ${f.message}`); return 0; }
  try {
    const r = f(vars);
    return Number.isFinite(r) ? r : 0;
  } catch (e) {
    warnOnce(src + "|" + (e as Error).message, `expression "${src}": ${(e as Error).message}`);
    return 0;
  }
}

export function num(n: Num | undefined, vars: Vars, fallback = 0): number {
  if (n === undefined) return fallback;
  if (typeof n === "number") return n;
  const t = n.trim();
  if (/^-?\d+(\.\d+)?$/.test(t)) return parseFloat(t);
  return evalExpr(t, vars);
}

const fmt = (x: number) => (Math.round(x * 1000) / 1000).toString();

/** Replace every {expr} in a string with its value. */
export function interp(str: string, vars: Vars): string {
  if (str.indexOf("{") === -1) return str;
  return str.replace(/\{([^{}]+)\}/g, (_, e: string) => fmt(evalExpr(e, vars)));
}
