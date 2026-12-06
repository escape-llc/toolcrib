// SPIKE (#1185): a tiny evaluator for the subset of CSS color syntax the palette
// would emit. Not the production interpreter; it exists to learn whether the
// closed-form linear-light formulas are right. Written from CSS Color 4/5.
export type RGB = [number, number, number];

type Tok = { t: 'num' | 'pct' | 'id' | 'op' | 'lp' | 'rp'; v: string };

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  const re = /\s*(?:(-?\d*\.?\d+(?:e-?\d+)?)(%?)|(--[\w-]+|[a-zA-Z][\w-]*)|([()+\-*/,]))/gy;
  let m: RegExpExecArray | null;
  let last = 0;
  while ((m = re.exec(src)) !== null) {
    last = re.lastIndex;
    if (m[1] !== undefined) out.push({ t: m[2] ? 'pct' : 'num', v: m[1] });
    else if (m[3] !== undefined) out.push({ t: 'id', v: m[3] });
    else if (m[4] === '(') out.push({ t: 'lp', v: '(' });
    else if (m[4] === ')') out.push({ t: 'rp', v: ')' });
    else out.push({ t: 'op', v: m[4] });
  }
  if (src.slice(last).trim() !== '') throw new Error(`cannot tokenize: ${src.slice(last)}`);
  return out;
}

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const toGamma = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);

function hslToRgb(h: number, s: number, l: number): RGB {
  h = ((h % 360) + 360) % 360;
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [f(0), f(8), f(4)];
}

export function evalColor(src: string, vars: Record<string, string> = {}): RGB {
  // Substitute var() textually (the spec substitutes at computed-value time).
  let s = src;
  for (let i = 0; i < 20 && /var\(/.test(s); i++) {
    s = s.replace(/var\(\s*(--[\w-]+)\s*\)/g, (_, n) => {
      if (!(n in vars)) throw new Error(`unset ${n}`);
      return vars[n];
    });
  }
  const toks = tokenize(s);
  let p = 0;
  const peek = () => toks[p];
  const next = () => toks[p++];

  // A color returns linear-sRGB (unclamped).
  function color(): RGB {
    const f = next();
    if (f.t !== 'id') throw new Error('color expected');
    if (f.v === 'white') return [1, 1, 1];
    if (f.v === 'black') return [0, 0, 0];
    expect('lp');
    let res: RGB;
    if (f.v === 'hsl') {
      const h = num(); // number only
      const sPct = next(); const lPct = next();
      if (sPct.t !== 'pct' || lPct.t !== 'pct') throw new Error('hsl pct');
      res = hslToRgb(h, +sPct.v / 100, +lPct.v / 100).map(toLinear) as RGB;
    } else if (f.v === 'color') {
      const fromKw = next();
      if (fromKw.v !== 'from') throw new Error('only relative color');
      const origin = color();
      const space = next();
      if (space.v !== 'srgb-linear') throw new Error('space');
      const ctx = { r: origin[0], g: origin[1], b: origin[2] };
      res = [chan(ctx), chan(ctx), chan(ctx)];
    } else if (f.v === 'color-mix') {
      throw new Error('color-mix not supported in spike');
    } else throw new Error(`unknown color fn ${f.v}`);
    expect('rp');
    return res;
  }
  function expect(t: Tok['t']) {
    const x = next();
    if (!x || x.t !== t) throw new Error(`expected ${t}`);
  }
  function num(): number {
    const x = next();
    if (x.t !== 'num') throw new Error('num expected');
    return +x.v;
  }
  function chan(ctx: Record<string, number>): number {
    const x = peek();
    if (x.t === 'num') { next(); return +x.v; }
    if (x.t === 'id' && x.v in ctx) { next(); return ctx[x.v]; }
    if (x.t === 'id' && x.v === 'calc') { next(); expect('lp'); const v = expr(ctx); expect('rp'); return v; }
    throw new Error(`bad channel ${x.v}`);
  }
  function expr(ctx: Record<string, number>): number {
    let v = term(ctx);
    while (peek() && peek().t === 'op' && (peek().v === '+' || peek().v === '-')) {
      const o = next().v; const r = term(ctx); v = o === '+' ? v + r : v - r;
    }
    return v;
  }
  function term(ctx: Record<string, number>): number {
    let v = unary(ctx);
    while (peek() && peek().t === 'op' && (peek().v === '*' || peek().v === '/')) {
      const o = next().v; const r = unary(ctx); v = o === '*' ? v * r : v / r;
    }
    return v;
  }
  function unary(ctx: Record<string, number>): number {
    const x = next();
    if (x.t === 'num') return +x.v;
    if (x.t === 'op' && x.v === '-') return -unary(ctx);
    if (x.t === 'lp') { const v = expr(ctx); expect('rp'); return v; }
    if (x.t === 'id') {
      if (x.v in ctx) return ctx[x.v];
      if (['min', 'max', 'clamp', 'sign', 'calc'].includes(x.v)) {
        expect('lp');
        const args: number[] = [expr(ctx)];
        while (peek().t === 'op' && peek().v === ',') { next(); args.push(expr(ctx)); }
        expect('rp');
        if (x.v === 'calc') return args[0];
        if (x.v === 'min') return Math.min(...args);
        if (x.v === 'max') return Math.max(...args);
        if (x.v === 'sign') return Math.sign(args[0]);
        return Math.min(Math.max(args[1], args[0]), args[2]);
      }
    }
    throw new Error(`unexpected ${x?.v}`);
  }
  const out = color();
  if (p !== toks.length) throw new Error('trailing tokens');
  return out;
}

/** Paint step: clip to the sRGB gamut, then round to 8 bits. */
export function paint8(lin: RGB): [number, number, number] {
  return lin.map((c) => Math.round(Math.min(1, Math.max(0, toGamma(Math.min(1, Math.max(0, c))))) * 255)) as [number, number, number];
}

/** WCAG relative luminance of 8-bit sRGB. */
export function wcagLuminance8(c: [number, number, number]): number {
  const [r, g, b] = c.map((v) => toLinear(v / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function wcagRatio8(a: [number, number, number], b: [number, number, number]): number {
  const la = wcagLuminance8(a), lb = wcagLuminance8(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
