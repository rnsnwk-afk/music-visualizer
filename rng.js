// Случайные числа с зерном: одно и то же зерно всегда даёт один и тот же рисунок.
export function hash(text) {
  let h = 2166136261;
  for (const c of String(text)) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}

export function random(seed) {
  let s = hash(seed);
  const next = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return Object.assign(next, {
    range: (a, b) => a + (b - a) * next(),
    int: (a, b) => a + Math.floor((b - a + 1) * next()),
    pick: (list) => list[Math.floor(next() * list.length)],
    chance: (p) => next() < p,
    shuffle: (list) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; },
    gauss: () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next()),
  });
}

export const seed = () => Math.random().toString(36).slice(2, 8);

/** Плавный шум: соседние точки дают близкие значения от -1 до 1. */
export function noise(seedText) {
  const r = random(seedText), table = r.shuffle([...Array(256).keys()]), p = new Uint8Array(512).map((_, i) => table[i & 255]);
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10), mix = (a, b, t) => a + (b - a) * t;
  const grad = (h, x, y) => { const a = (h & 15) * 0.39269908; return Math.cos(a) * x + Math.sin(a) * y; };
  const at = (x, y) => {
    const X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y, a = X & 255, b = Y & 255, u = fade(fx);
    return 1.5 * mix(mix(grad(p[p[a] + b], fx, fy), grad(p[p[a + 1] + b], fx - 1, fy), u), mix(grad(p[p[a] + b + 1], fx, fy - 1), grad(p[p[a + 1] + b + 1], fx - 1, fy - 1), u), fade(fy));
  };
  at.fbm = (x, y, octaves = 4) => { let sum = 0, k = 0.5, f = 1; for (let i = 0; i < octaves; i++, k /= 2, f *= 2.03) sum += k * at(x * f, y * f); return sum; };
  return at;
}
