// SPIKE (#1185): the closed-form CSS formulas, in one place.
export const LUM = '(0.2126 * r + 0.7152 * g + 0.0722 * b)';
export const Y_STAR = (Math.sqrt(1.05 * 0.05) - 0.05).toFixed(5);

export const darken = (seed: string, y: string, ratio: number) => {
  const T = `clamp(0, (${y} + 0.05) / ${ratio} - 0.05, 1)`;
  const k = `min(1, ${T} / max(${LUM}, 0.0001))`;
  return `color(from ${seed} srgb-linear calc(r * ${k}) calc(g * ${k}) calc(b * ${k}))`;
};
export const lighten = (seed: string, y: string, ratio: number) => {
  const T = `clamp(0, ${ratio} * (${y} + 0.05) - 0.05, 1)`;
  const k = `min(max(1, ${T} / max(${LUM}, 0.0001)), 1 / max(r, g, b, 0.0001))`;
  const scaled = `color(from ${seed} srgb-linear calc(r * ${k}) calc(g * ${k}) calc(b * ${k}))`;
  const t = `max(0, (${T} - ${LUM}) / max(1 - ${LUM}, 0.0001))`;
  return `color(from ${scaled} srgb-linear calc(r + (1 - r) * ${t}) calc(g + (1 - g) * ${t}) calc(b + (1 - b) * ${t}))`;
};
export const solve = (dark: boolean, seed: string, y: string, ratio: number) => (dark ? lighten : darken)(seed, y, ratio);
// Black or white by the threshold, reading the luminance off the origin color itself.
export const onColor = (origin: string) => {
  const s = `max(0, sign(${Y_STAR} - ${LUM}))`;
  return `color(from ${origin} srgb-linear calc(1 * ${s}) calc(1 * ${s}) calc(1 * ${s}))`;
};

