// Синтезатор: превращает партитуру в звук обычной арифметикой, отсчёт за отсчётом. Работает и без браузера.
import { random } from '../rng.js';
import { DEMOS, score, length } from './score.js';

const TAU = Math.PI * 2, hz = (n) => 440 * 2 ** ((n - 69) / 12);
/** Сглаживает излом пилы, иначе высокие ноты звенят. */
const fix = (p, d) => (p < d ? ((p /= d), p + p - p * p - 1) : p > 1 - d ? ((p = (p - 1) / d), p * p + p + p + 1) : 0);

export function render(key, rate = 44100) {
  const d = DEMOS[key], N = Math.ceil((length(key) + 1.5) * rate), r = random('шум'), hiss = Float32Array.from({ length: rate }, () => r() * 2 - 1);
  const make = () => [new Float32Array(N), new Float32Array(N)], dry = make(), wet = make(), send = make(), notes = score(key);

  /** Фильтр низких частот с выбросом: каждые 32 отсчёта частота пересчитывается. */
  function sweep(buffer, cut, q) {
    let low = 0, band = 0, g = 0, a1 = 0, a2 = 0, a3 = 0;
    const k = 1 / q;
    for (let i = 0; i < buffer.length; i++) {
      if (i % 32 === 0) { g = Math.tan((Math.PI * Math.min(cut(i / rate), rate * 0.42)) / rate); a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2; }
      const v = buffer[i] - low, b = a1 * band + a2 * v, l = low + a2 * band + a3 * v;
      band = 2 * b - band;
      low = 2 * l - low;
      buffer[i] = l;
    }
    return buffer;
  }
  const high = (buffer, cut) => { let y = 0, x = 0; const a = Math.exp((-TAU * cut) / rate); for (let i = 0; i < buffer.length; i++) { const v = buffer[i]; y = a * (y + v - x); x = v; buffer[i] = y; } return buffer; };
  /** Добавляет к буферу одно колебание. bend — сдвиг высоты в центах от времени. */
  function osc(out, kind, f, gain, { cents = 0, bend, phase = 0 } = {}) {
    let p = phase, step = (f * 2 ** (cents / 1200)) / rate;
    const base = step;
    for (let i = 0; i < out.length; i++) {
      if (bend && i % 32 === 0) step = base * 2 ** (bend(i / rate) / 1200);
      out[i] += gain * (kind === 'sine' ? Math.sin(p * TAU) : kind === 'saw' ? 2 * p - 1 - fix(p, step) : kind === 'square' ? (p < 0.5 ? 1 : -1) + fix(p, step) - fix((p + 0.5) % 1, step) : 4 * Math.abs(p - 0.5) - 1);
      p += step;
      if (p >= 1) p -= 1;
    }
    return out;
  }
  /** Громкость: подъём, полка, затухание. */
  function shape(b, peak, attack, hold, release) {
    const a = Math.max(1, attack * rate), h = Math.max(a, hold * rate), fall = Math.exp(-6.9 / (release * rate));
    let g = peak;
    for (let i = 0; i < b.length; i++) { if (i < a) b[i] *= (peak * i) / a; else { if (i > h) g *= fall; b[i] *= g; } }
    return b;
  }
  function mix(bus, b, at, gain = 1, pan = 0) {
    const from = Math.round(at * rate), l = gain * Math.min(1, 1 - pan), q = gain * Math.min(1, 1 + pan), n = Math.min(b.length, N - from);
    for (let i = 0; i < n; i++) { bus[0][from + i] += b[i] * l; bus[1][from + i] += b[i] * q; }
  }
  const room = (long) => new Float32Array(Math.ceil(long * rate)), noise = (long) => { const b = room(long), from = Math.floor(r() * rate); for (let i = 0; i < b.length; i++) b[i] = hiss[(from + i) % rate]; return b; };
  const add = (a, b) => { for (let i = 0; i < Math.min(a.length, b.length); i++) a[i] += b[i]; return a; };
  /** Удар с падающей высотой: бочка и тело малого барабана. */
  function thump(from, to, long, peak) { const b = room(long * 1.6); let p = 0; for (let i = 0; i < b.length; i++) { const t = i / rate; b[i] = Math.sin(p * TAU); p += (to + (from - to) * Math.exp(-t / (long * 0.085))) / rate; } return shape(b, peak, 0.0015, 0.015, long); }

  // барабаны одинаковые, поэтому считаются один раз
  const kit = {
    kick: add(thump(230, 47, 0.32, 1.1), shape(high(noise(0.02), 2500), 0.3, 0.0005, 0.002, 0.012)), softkick: thump(140, 52, 0.26, 0.95),
    snare: add(shape(high(noise(0.3), 1300), 0.5, 0.001, 0.014, 0.17), thump(290, 185, 0.12, 0.5)), brush: add(shape(sweep(high(noise(0.24), 900), () => 3800, 0.8), 0.42, 0.002, 0.012, 0.14), thump(230, 170, 0.08, 0.28)),
    hat: shape(high(high(noise(0.08), 7600), 6000), key === 'dawn' ? 0.17 : 0.3, 0.0008, 0.003, 0.035), open: shape(high(high(noise(0.34), 6800), 5000), 0.26, 0.001, 0.03, 0.17), crash: shape(high(noise(2.4), 4200), 0.3, 0.002, 0.05, 1.6), dust: shape(high(noise(0.008), 3000), 0.07, 0.0004, 0.001, 0.004),
  };
  const spread = { hat: 0.25, open: -0.25 }, echoing = { snare: 0.5, brush: 0.2, crash: 0.4, open: 0.12 };

  const VOICE = {
    pad(t, chord, long, v) {
      for (const side of [0, 1]) { const b = room(long * 1.4); chord.forEach((n, i) => osc(b, 'saw', hz(n), 1, { cents: side ? 8 + i : -9 - i, phase: r() })); sweep(b, (q) => 480 + 1300 * Math.sin(Math.min(1, q / (long * 1.1)) * Math.PI) ** 1.3, 0.9); shape(b, 0.075 * v, long * 0.18, long * 0.8, long * 0.4); mix(wet, b, t, 1, side ? 0.8 : -0.8); mix(send, b, t, 0.7, side ? 0.8 : -0.8); }
    },
    keys(t, chord, long, v) { chord.forEach((n, i) => { const b = room(long * 1.3); osc(b, 'sine', hz(n), 1); osc(b, 'sine', hz(n) * 2, 0.16); osc(b, 'sine', hz(n) * 4, 0.05); shape(b, 0.13 * v, 0.006, 0.03, long * 1.1); for (let q = 0; q < b.length; q++) b[q] *= 1 + 0.14 * Math.sin((q / rate) * TAU * 4.6); const p = i * 0.24 - 0.36; mix(wet, b, t + i * 0.013, 1, p); mix(send, b, t + i * 0.013, 0.8, p); }); },
    pluck(t, n, long, v) { const b = room(long * 1.7); osc(b, 'saw', hz(n), 0.7, { phase: r() }); osc(b, 'square', hz(n), 0.5, { cents: 7 }); sweep(b, (q) => 420 + 3600 * (0.45 + 0.55 * v) * Math.exp((-q / long) * 2.4), 3.2); shape(b, 0.13 * v, 0.002, 0.012, long * 1.35); const p = ((n * 7) % 11) / 11 - 0.45; mix(wet, b, t, 1, p); mix(send, b, t, 0.75, -p); },
    bass(t, n, long, v) { const b = room(long + 0.06); osc(b, 'saw', hz(n), 0.8); osc(b, 'sine', hz(n), 0.8); sweep(b, (q) => 170 + 1050 * v * Math.exp((-q / long) * 2.2), 2.6); mix(wet, shape(b, 0.36 * v, 0.003, long * 0.62, 0.07), t); },
    sub(t, n, long, v) { const b = room(long * 1.2); osc(b, 'triangle', hz(n), 1); osc(b, 'sine', hz(n) * 2, 0.14); mix(wet, shape(b, 0.42 * v, 0.012, long * 0.55, long * 0.5), t); },
    growl(t, n, long, v) { const b = room(long + 0.05), wob = (d.tempo / 90) * TAU; for (const c of [-19, 0, 17]) osc(b, 'saw', hz(n + 12), 0.45, { cents: c, phase: r() }); sweep(b, (q) => 330 + 270 * Math.sin(q * wob - 1.2), 2.2); osc(b, 'sine', hz(n), 1); mix(wet, shape(b, 0.4 * v, 0.008, long * 0.9, 0.06), t); },
    lead(t, n, long, v) { const b = room(long + 0.25), bend = (q) => 9 * Math.min(1, q / 0.4) * Math.sin(q * TAU * 5.4); osc(b, 'saw', hz(n), 0.6, { cents: -6, bend }); osc(b, 'square', hz(n), 0.35, { cents: 6, bend }); sweep(b, () => 3000, 1); shape(b, 0.17 * v, 0.02, long * 0.75, 0.24); mix(wet, b, t); mix(send, b, t, 1); },
    bell(t, n, long, v) { const b = room(long + 0.5), f = hz(n) / rate, slow = Math.exp(-4.5 / (0.5 * rate)); let deep = 1.5 * v; for (let i = 0; i < b.length; i++) { b[i] = Math.sin(TAU * f * i + deep * Math.sin(TAU * f * 3.01 * i)); deep *= slow; } shape(b, 0.13 * v, 0.003, 0.02, long + 0.4); mix(wet, b, t, 1, 0.15); mix(send, b, t, 1, -0.3); },
  };
  const kicks = [];
  for (const [who, at, note, long, power] of notes) {
    const t = at + 0.05;
    if (!kit[who]) { VOICE[who](t, note, long, power); continue; }
    mix(dry, kit[who], t, power, who === 'dust' ? power * 1.6 - 0.8 : spread[who] || 0);
    if (echoing[who]) mix(send, kit[who], t, power * echoing[who]);
    if (/kick/.test(who)) kicks.push(t);
  }

  // эхо и зал: шесть линий задержки с разной длиной
  const gap = Math.round((15 / d.tempo) * 3 * rate), lines = [1557, 1801, 2053, 2251, 2503, 2857].map((n, i) => ({ b: new Float32Array(Math.round((n * rate) / 44100) * (1 + (i % 2))), i: 0, y: 0, side: i % 2 }));
  for (let i = gap; i < N; i++) { send[0][i] += send[1][i - gap] * 0.36; send[1][i] += send[0][i - gap] * 0.36; }
  const deep = key === 'neon' ? 0.62 : key === 'dawn' ? 0.36 : 0.45, out = make();
  let duck = 1, k = 0, since = 9, top = 0;
  for (let i = 0; i < N; i++) {
    if (k < kicks.length && i >= kicks[k] * rate) { since = 0; k++; }
    if (i % 16 === 0) { duck = 1 - deep * Math.exp(-since / 0.1); since += 16 / rate; }
    let a = 0, b = 0;
    for (const l of lines) { const v = l.b[l.i]; l.y += (v - l.y) * 0.42; l.b[l.i] = (l.side ? send[1][i] : send[0][i]) + l.y * 0.8; if (++l.i === l.b.length) l.i = 0; if (l.side) b += v; else a += v; }
    // мягкая перегрузка склеивает звук и не даёт ему хрипеть
    const left = Math.tanh((dry[0][i] + (wet[0][i] + a * 0.11 + (i > gap ? send[0][i - gap] * 0.16 : 0)) * duck) * 1.15), right = Math.tanh((dry[1][i] + (wet[1][i] + b * 0.11 + (i > gap ? send[1][i - gap] * 0.16 : 0)) * duck) * 1.15), tail = Math.min(1, (N - i) / (rate * 0.8));
    out[0][i] = left * tail;
    out[1][i] = right * tail;
    top = Math.max(top, Math.abs(out[0][i]), Math.abs(out[1][i]));
  }
  const even = 0.92 / (top || 1);
  for (const c of out) for (let i = 0; i < N; i++) c[i] *= even;
  return out;
}

/** Байты файла WAV, чтобы мелодию можно было перематывать, как любой трек. */
export function wav([left, right], rate = 44100) {
  const n = left.length, view = new DataView(new ArrayBuffer(44 + n * 4)), word = (at, s) => [...s].forEach((q, i) => view.setUint8(at + i, q.charCodeAt(0)));
  word(0, 'RIFF'); view.setUint32(4, 36 + n * 4, true); word(8, 'WAVEfmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 2, true); view.setUint32(24, rate, true); view.setUint32(28, rate * 4, true); view.setUint16(32, 4, true); view.setUint16(34, 16, true); word(36, 'data'); view.setUint32(40, n * 4, true);
  const pcm = new Int16Array(view.buffer, 44);
  for (let i = 0; i < n; i++) { pcm[i * 2] = left[i] * 32767; pcm[i * 2 + 1] = right[i] * 32767; }
  return view.buffer;
}
