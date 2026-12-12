/**
 * Tiny, safe expression language for geometry.
 *
 * How it works (no eval, no new Function, no property access, no JS at all):
 *   1. tokenize(): the source is split into four token kinds only — numbers, identifiers
 *      ([a-zA-Z_][a-zA-Z0-9_]*), and a fixed set of operator characters. Any other
 *      character (quotes, backticks, dots after identifiers, brackets, semicolons, =,
 *      backslashes, unicode) is a syntax error.
 *   2. parse(): a recursive-descent parser builds a tree of plain closures. Identifiers are
 *      resolved at COMPILE time against two frozen whitelists: FUNCTIONS (only callable
 *      when followed by "(") and VARIABLES (the documented names). Anything else — e.g.
 *      "constructor", "__proto__", "this", "window" — is rejected before evaluation.
 *   3. evaluation: variables are read with Object.hasOwn() from the vars record, and only
 *      finite numbers are accepted; functions come from a null-prototype table. The result
 *      is always a finite number (non-finite → 0).
 *
 * Grammar
 *   numbers, + - * / %, comparisons < <= > >= == !=, && || !, a ? b : c, ( )
 *   functions: see FUNCTIONS          constants: pi
 *   variables: see VARIABLES (which ones have values depends on where the expression is used)
 *
 * Strings may embed expressions in braces: "M0 0 L{w} {h*0.5}" or "${2+floor(r*3)}".
 */
import type { Num } from "./schema";

export type Vars = Record<string, number>;
type Fn = (v: Vars) => number;

export const MAX_EXPR_LENGTH = 240;
export const MAX_EXPR_DEPTH = 24;
/** Expression results and numeric literals are clamped to ±this. */
export const MAX_ABS_VALUE = 100_000;

const FN_TABLE: Readonly<Record<string, (...a: number[]) => number>> = Object.freeze(
  Object.assign(Object.create(null), {
    min: (...a: number[]) => (a.length ? Math.min(...a) : 0),
    max: (...a: number[]) => (a.length ? Math.max(...a) : 0),
    abs: (x: number) => Math.abs(x),
    floor: (x: number) => Math.floor(x),
    ceil: (x: number) => Math.ceil(x),
    round: (x: number) => Math.round(x),
    sqrt: (x: number) => Math.sqrt(x),
    sin: (x: number) => Math.sin(x),
    cos: (x: number) => Math.cos(x),
    pow: (x: number, y: number) => Math.pow(x, y),
    lerp: (a: number, b: number, t: number) => a + (b - a) * t,
    clamp: (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x)),
  }),
);

/** Allowed functions and their argument counts [min, max]. */
export const FUNCTIONS: Readonly<Record<string, readonly [number, number]>> = Object.freeze({
  min: [1, 8], max: [1, 8], abs: [1, 1], floor: [1, 1], ceil: [1, 1], round: [1, 1],
  sqrt: [1, 1], sin: [1, 1], cos: [1, 1], pow: [2, 2], lerp: [3, 3], clamp: [3, 3],
});

/** Every documented variable. Which ones have values depends on context (README §4.2). */
export const VARIABLES = Object.freeze({
  global: ["vw", "vh"],
  slot: ["i", "n", "r", "r2", "r3", "t", "w", "h", "len", "side", "depth", "rot", "sc", "flip"],
  cell: ["cx", "cy", "cw", "ch", "col", "row", "ci", "cn", "cr", "cr2", "cr3"],
  repeat: ["k", "kn", "rk", "rk2", "rk3"],
} as const);
const VAR_SET: ReadonlySet<string> = new Set(Object.values(VARIABLES).flat());

const hasOwn = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

type Tok = { t: "num"; v: number } | { t: "id"; v: string } | { t: "op"; v: string };

class ExprError extends Error {}

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === " " || c === "\t" || c === "\n") { i++; continue; }
    if ((c >= "0" && c <= "9") || c === ".") {
      const m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(src.slice(i));
      if (!m) throw new ExprError(`unexpected '${c}' at ${i}`);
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
    if (two === "<=" || two === ">=" || two === "==" || two === "!=" || two === "&&" || two === "||") { out.push({ t: "op", v: two }); i += 2; continue; }
    if ("+-*/%<>!?:(),".includes(c)) { out.push({ t: "op", v: c }); i++; continue; }
    throw new ExprError(`character '${c}' is not allowed (at ${i})`);
  }
  return out;
}

const BIN: Readonly<Record<string, readonly [number, (a: number, b: number) => number]>> = Object.freeze(
  Object.assign(Object.create(null), {
    "||": [1, (a: number, b: number) => (a || b ? 1 : 0)],
    "&&": [2, (a: number, b: number) => (a && b ? 1 : 0)],
    "==": [3, (a: number, b: number) => (a === b ? 1 : 0)],
    "!=": [3, (a: number, b: number) => (a !== b ? 1 : 0)],
    "<": [4, (a: number, b: number) => (a < b ? 1 : 0)],
    "<=": [4, (a: number, b: number) => (a <= b ? 1 : 0)],
    ">": [4, (a: number, b: number) => (a > b ? 1 : 0)],
    ">=": [4, (a: number, b: number) => (a >= b ? 1 : 0)],
    "+": [5, (a: number, b: number) => a + b],
    "-": [5, (a: number, b: number) => a - b],
    "*": [6, (a: number, b: number) => a * b],
    "/": [6, (a: number, b: number) => (b === 0 ? 0 : a / b)],
    "%": [6, (a: number, b: number) => (b === 0 ? 0 : a % b)],
  }),
);

function parse(toks: Tok[]): Fn {
  let p = 0;
  let depth = 0;
  const peek = () => toks[p];
  const isOp = (v: string) => peek()?.t === "op" && peek()!.v === v;
  const expect = (v: string) => {
    if (!isOp(v)) throw new ExprError(`expected '${v}'`);
    p++;
  };
  const enter = () => { if (++depth > MAX_EXPR_DEPTH) throw new ExprError(`nested deeper than ${MAX_EXPR_DEPTH}`); };

  function primary(): Fn {
    enter();
    try {
      const tk = toks[p++];
      if (!tk) throw new ExprError("unexpected end");
      if (tk.t === "num") {
        const v = Math.max(-MAX_ABS_VALUE, Math.min(MAX_ABS_VALUE, tk.v));
        return () => v;
      }
      if (tk.t === "id") {
        const name = tk.v;
        if (isOp("(")) {
          if (!hasOwn(FUNCTIONS, name)) throw new ExprError(`unknown function '${name}'`);
          p++;
          const args: Fn[] = [];
          if (!isOp(")")) {
            args.push(ternary());
            while (isOp(",")) { p++; args.push(ternary()); }
          }
          expect(")");
          const [lo, hi] = FUNCTIONS[name];
          if (args.length < lo || args.length > hi) throw new ExprError(`${name}() takes ${lo === hi ? lo : `${lo}–${hi}`} argument(s)`);
          const f = FN_TABLE[name];
          return (v) => f(...args.map((a) => a(v)));
        }
        if (name === "pi") return () => Math.PI;
        if (!VAR_SET.has(name)) throw new ExprError(`unknown variable '${name}'`);
        return (v) => {
          const x = hasOwn(v, name) ? v[name] : undefined;
          if (typeof x !== "number") throw new UnboundVar(name);
          return x;
        };
      }
      if (tk.v === "(") { const e = ternary(); expect(")"); return e; }
      if (tk.v === "-") { const e = primary(); return (v) => -e(v); }
      if (tk.v === "+") return primary();
      if (tk.v === "!") { const e = primary(); return (v) => (e(v) ? 0 : 1); }
      throw new ExprError(`unexpected '${tk.v}'`);
    } finally {
      depth--;
    }
  }

  function binary(minPrec: number): Fn {
    let left = primary();
    for (;;) {
      const tk = peek();
      if (!tk || tk.t !== "op" || !hasOwn(BIN, tk.v) || BIN[tk.v][0] < minPrec) return left;
      p++;
      const [prec, op] = BIN[tk.v];
      const right = binary(prec + 1);
      const l = left;
      left = (v) => op(l(v), right(v));
    }
  }

  function ternary(): Fn {
    enter();
    try {
      const cond = binary(1);
      if (isOp("?")) {
        p++;
        const a = ternary();
        expect(":");
        const b = ternary();
        return (v) => (cond(v) ? a(v) : b(v));
      }
      return cond;
    } finally {
      depth--;
    }
  }

  if (!toks.length) throw new ExprError("empty expression");
  const root = ternary();
  if (p < toks.length) throw new ExprError(`unexpected '${(toks[p] as Tok).v}'`);
  return root;
}

/** A documented variable that has no value in this context (e.g. `cx` outside a cell). */
class UnboundVar extends Error {
  constructor(public varName: string) { super(`variable '${varName}' has no value here`); }
}

const cache = new Map<string, Fn | Error>();
const MAX_CACHE = 5000;
const warned = new Set<string>();

function warnOnce(key: string, msg: string) {
  if (warned.has(key) || warned.size > 200) return;
  warned.add(key);
  if (typeof console !== "undefined") console.warn(`[scene-engine] ${msg}`);
}

/** Compile an expression; returns an Error instead of throwing. */
export function compile(src: string): Fn | Error {
  let f = cache.get(src);
  if (!f) {
    if (src.length > MAX_EXPR_LENGTH) f = new ExprError(`longer than ${MAX_EXPR_LENGTH} characters`);
    else {
      try { f = parse(tokenize(src)); } catch (e) { f = e instanceof ExprError ? e : new ExprError("invalid expression"); }
    }
    if (cache.size >= MAX_CACHE) cache.clear();
    cache.set(src, f);
  }
  return f;
}

/** Validation: returns an error message, or null when the expression is allowed. */
export function checkExpr(src: string): string | null {
  const f = compile(src.trim());
  return f instanceof Error ? f.message : null;
}

/** Validation for strings with {expr} interpolation: every braced part must be allowed, and braces must balance. */
export function checkInterpolated(str: string): string | null {
  let depth = 0;
  for (const ch of str) {
    if (ch === "{") depth++;
    else if (ch === "}") depth--;
    if (depth < 0 || depth > 1) return "unbalanced or nested braces";
  }
  if (depth !== 0) return "unbalanced braces";
  for (const m of str.matchAll(/\{([^{}]*)\}/g)) {
    const err = checkExpr(m[1]);
    if (err) return `{${m[1]}}: ${err}`;
  }
  return null;
}

/** Removes every {expr} segment (used to validate the literal remainder of a string). */
export const stripInterpolations = (str: string) => str.replace(/\{[^{}]*\}/g, "0");

export function evalExpr(src: string, vars: Vars): number {
  const f = compile(src.trim());
  if (f instanceof Error) { warnOnce(src, `expression "${src}": ${f.message}`); return 0; }
  try {
    const r = f(vars);
    return Number.isFinite(r) ? Math.max(-MAX_ABS_VALUE, Math.min(MAX_ABS_VALUE, r)) : 0;
  } catch (e) {
    const msg = e instanceof UnboundVar ? e.message : "evaluation failed";
    warnOnce(src + "|" + msg, `expression "${src}": ${msg} (using 0)`);
    return 0;
  }
}

export function num(n: Num | undefined, vars: Vars, fallback = 0): number {
  if (n === undefined) return fallback;
  if (typeof n === "number") return Number.isFinite(n) ? Math.max(-MAX_ABS_VALUE, Math.min(MAX_ABS_VALUE, n)) : fallback;
  const t = n.trim();
  if (/^-?\d+(\.\d+)?$/.test(t)) return Math.max(-MAX_ABS_VALUE, Math.min(MAX_ABS_VALUE, parseFloat(t)));
  return evalExpr(t, vars);
}

const fmt = (x: number) => (Math.round(x * 1000) / 1000).toString();

/** Replace every {expr} in a string with its value. */
export function interp(str: string, vars: Vars): string {
  if (str.indexOf("{") === -1) return str;
  return str.replace(/\{([^{}]+)\}/g, (_, e: string) => fmt(evalExpr(e, vars)));
}
