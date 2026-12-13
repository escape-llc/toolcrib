/**
 * Independent evaluator for the CSS subset the scale modes emit (#1206):
 * numbers, an optional `rem`, `px`, `vw` or `vh` unit (the unit is dropped: the number
 * is returned as written, so px font sizes read as px and `min(100vw, ...)` compares plain numbers), `var(--name)`, `calc()`, `min()` and the
 * four arithmetic operators, per CSS Values and Units Level 4 (calc grammar:
 * `*`/`/` bind tighter than `+`/`-`). Written from the grammar, not from the
 * theme code. A `var()` with no entry in `vars` throws, so an expression that
 * leans on anything but the declared scale variables fails loudly.
 */

export type VarMap = Record<string, string>;

class Parser {
  private i = 0;
  constructor(private readonly s: string, private readonly vars: VarMap) {}

  parseAll(): number {
    const v = this.sum();
    this.ws();
    if (this.i !== this.s.length) throw new Error(`trailing input at ${this.i} in: ${this.s}`);
    return v;
  }

  private ws() {
    while (this.i < this.s.length && /\s/.test(this.s[this.i])) this.i++;
  }

  private sum(): number {
    let v = this.product();
    for (;;) {
      this.ws();
      const c = this.s[this.i];
      if (c === '+' || c === '-') {
        this.i++;
        const r = this.product();
        v = c === '+' ? v + r : v - r;
      } else return v;
    }
  }

  private product(): number {
    let v = this.atom();
    for (;;) {
      this.ws();
      const c = this.s[this.i];
      if (c === '*' || c === '/') {
        this.i++;
        const r = this.atom();
        v = c === '*' ? v * r : v / r;
      } else return v;
    }
  }

  private atom(): number {
    this.ws();
    const rest = this.s.slice(this.i);
    let m = /^var\(\s*(--[\w-]+)\s*\)/.exec(rest);
    if (m) {
      this.i += m[0].length;
      const raw = this.vars[m[1]];
      if (raw === undefined) throw new Error(`unresolved variable ${m[1]}`);
      return new Parser(raw, this.vars).parseAll();
    }
    m = /^calc\(/.exec(rest);
    if (m) {
      this.i += m[0].length;
      const v = this.sum();
      this.close();
      return v;
    }
    m = /^min\(/.exec(rest);
    if (m) {
      this.i += m[0].length;
      const args = [this.sum()];
      this.ws();
      while (this.s[this.i] === ',') {
        this.i++;
        args.push(this.sum());
        this.ws();
      }
      this.close();
      return Math.min(...args);
    }
    if (rest[0] === '(') {
      this.i++;
      const v = this.sum();
      this.close();
      return v;
    }
    m = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?(rem|px|vw|vh)?/i.exec(rest);
    if (m) {
      this.i += m[0].length;
      return parseFloat(m[0]);
    }
    throw new Error(`cannot parse at ${this.i}: ${rest.slice(0, 30)}`);
  }

  private close() {
    this.ws();
    if (this.s[this.i] !== ')') throw new Error(`expected ) at ${this.i} in: ${this.s}`);
    this.i++;
  }
}

/** Evaluates one `calc()`/`min()`/`var()` expression to a plain number. */
export function evalCss(expr: string, vars: VarMap): number {
  return new Parser(expr, vars).parseAll();
}

/**
 * Finds every top-level `calc(...)` / `min(...)` in a declaration value
 * (balanced parens) and returns the source text of each, in order. A `min(`
 * is an alpha expression; a `calc(` is a length. Anything between them (for
 * example `0` offsets, `rgba(` wrappers, `inset`) is ignored.
 */
export function topLevelExprs(rawValue: string): string[] {
  // `withAlpha` writes `color-mix(in srgb, <color> calc(<alpha> * 100%), transparent)`; the alpha is what is measured.
  const value = rawValue.replace(/color-mix\(in srgb, [^\s,]+ calc\((.+) \* 100%\), transparent\)/g, '$1');
  const out: string[] = [];
  let i = 0;
  while (i < value.length) {
    const m = /(calc|min)\(/.exec(value.slice(i));
    if (!m) break;
    const start = i + m.index;
    let depth = 0;
    let j = start + m[1].length;
    for (; j < value.length; j++) {
      if (value[j] === '(') depth++;
      else if (value[j] === ')' && --depth === 0) break;
    }
    out.push(value.slice(start, j + 1));
    i = j + 1;
  }
  return out;
}

/** Evaluates every top-level expression of a value; `alpha` marks `min(` ones. */
export function evalValue(value: string, vars: VarMap): Array<{ n: number; alpha: boolean }> {
  return topLevelExprs(value).map((e) => ({ n: evalCss(e, vars), alpha: e.startsWith('min(') }));
}

/** Strips `/* *\/` and `//` comments so a scan sees only executable text. */
export function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\'"`])\/\/.*$/gm, '$1');
}
