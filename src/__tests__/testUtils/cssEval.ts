// Test-only evaluator for the subset of CSS color syntax the theme emits
// (issue #1185): hsl(), color(from <color> srgb-linear ...), calc/min/max/clamp/sign,
// var(), and the keywords white/black. Written from CSS Color 4 (hsl(), relative
// colors) and CSS Values 4 (math functions), not from src/theme.
//
// `evalColor` returns a color in LINEAR sRGB, unclamped, as the CSS spec keeps
// out-of-gamut relative-color results until paint. `paint8` is the paint step:
// clip to the sRGB gamut, gamma-encode, round to 8 bits. The WCAG helpers work on
// those 8-bit values, i.e. on the colors as a browser renders them.
//
// var() is resolved by textual substitution against a map whose values may
// themselves contain var() or color expressions (the spec substitutes at
// computed-value time, which is the same thing for this subset).
export type RGB = [number, number, number];
export type RGB8 = [number, number, number];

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

/** sRGB decode, IEC 61966-2-1 and WCAG 2.x (threshold 0.04045). The one definition in src/__tests__. */
export const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const toGamma = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);

/** CSS Color 4 section 7.1 (HSL to sRGB). h in degrees, s and l in 0..1. */
function hslToRgb(h: number, s: number, l: number): RGB {
  h = ((h % 360) + 360) % 360;
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [f(0), f(8), f(4)];
}

/** Replace every var(--x) / var(--x, fallback) with its value, repeatedly (values may nest). */
function substituteVars(src: string, vars: Record<string, string>): string {
  let s = src;
  for (let i = 0; i < 20 && /var\(/.test(s); i++) {
    s = s.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*))?\)/g, (_, n: string, fb?: string) => {
      if (n in vars) return vars[n];
      if (fb !== undefined) return fb.trim();
      throw new Error(`unset ${n}`);
    });
  }
  if (/var\(/.test(s)) throw new Error('var() nesting too deep or cyclic');
  return s;
}

export function evalColor(src: string, vars: Record<string, string> = {}): RGB {
  const toks = tokenize(substituteVars(src, vars));
  let p = 0;
  const peek = () => toks[p];
  const next = () => toks[p++];

  function expect(t: Tok['t']) {
    const x = next();
    if (!x || x.t !== t) throw new Error(`expected ${t}`);
  }
  function skipComma() {
    if (peek() && peek().t === 'op' && peek().v === ',') next();
  }
  function num(): number {
    const x = next();
    if (!x || x.t !== 'num') throw new Error('num expected');
    return +x.v;
  }

  // A color returns linear-sRGB (unclamped).
  function color(): RGB {
    const f = next();
    if (!f || f.t !== 'id') throw new Error('color expected');
    if (f.v === 'white') return [1, 1, 1];
    if (f.v === 'black') return [0, 0, 0];
    expect('lp');
    let res: RGB;
    if (f.v === 'hsl') {
      const h = num(); // degrees, a bare number (a var() hue substitutes to one)
      skipComma();
      const sPct = next();
      skipComma();
      const lPct = next();
      if (!sPct || !lPct || sPct.t !== 'pct' || lPct.t !== 'pct') throw new Error('hsl percentages expected');
      res = hslToRgb(h, +sPct.v / 100, +lPct.v / 100).map(toLinear) as RGB;
    } else if (f.v === 'color') {
      const fromKw = next();
      if (!fromKw || fromKw.v !== 'from') throw new Error('only relative color');
      const origin = color();
      const space = next();
      if (!space || space.v !== 'srgb-linear') throw new Error('space');
      const ctx = { r: origin[0], g: origin[1], b: origin[2] };
      res = [chan(ctx), chan(ctx), chan(ctx)];
    } else throw new Error(`unknown color fn ${f.v}`);
    expect('rp');
    return res;
  }
  function chan(ctx: Record<string, number>): number {
    // A channel is a number, a channel keyword, or a math function (calc/min/max/clamp/sign).
    return expr(ctx);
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
    if (!x) throw new Error('unexpected end');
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
        return Math.min(Math.max(args[1], args[0]), args[2]); // clamp(min, val, max)
      }
    }
    throw new Error(`unexpected ${x.v}`);
  }
  const out = color();
  if (p !== toks.length) throw new Error('trailing tokens');
  return out;
}

/**
 * Paint step: clip to the sRGB gamut, then round to 8 bits. A channel exactly on .5 lands on either
 * side by float error after the encode of the decoded value, as browsers' do (#1396).
 */
export function paint8(lin: RGB): RGB8 {
  return lin.map((c) => Math.round(Math.min(1, Math.max(0, toGamma(Math.min(1, Math.max(0, c))))) * 255)) as RGB8;
}

/** Evaluate a CSS color string against a variable map and paint it. */
export function paintCss(src: string, vars: Record<string, string> = {}): RGB8 {
  return paint8(evalColor(src, vars));
}

/** WCAG 2.x relative luminance of 8-bit sRGB (the definition's 0.04045 threshold). */
export function wcagLuminance8(c: RGB8): number {
  const [r, g, b] = c.map((v) => toLinear(v / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function wcagRatio8(a: RGB8, b: RGB8): number {
  const la = wcagLuminance8(a), lb = wcagLuminance8(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
