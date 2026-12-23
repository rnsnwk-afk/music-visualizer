// Разбор звука: полосы частот, громкость, удары и темп. Без экрана и без Web Audio.
export const BANDS = 64;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

/** Границы полос в номерах отсчётов спектра: на слух шаги одинаковые. */
export function edges(rate, bins, count = BANDS, from = 38, to = 14500) {
  const hz = rate / 2 / bins;
  return Float32Array.from({ length: count + 1 }, (_, i) => Math.min(bins - 1, (from * (to / from) ** (i / count)) / hz));
}
/** Самое громкое место между двумя границами. Узкие полосы берутся с дробной точностью. */
function loudest(db, a, b) {
  if (b - a < 2) { const m = (a + b) / 2, i = Math.floor(m), k = m - i; return db[i] * (1 - k) + db[Math.min(db.length - 1, i + 1)] * k; }
  let top = -Infinity;
  for (let i = Math.floor(a); i <= Math.min(db.length - 1, Math.ceil(b)); i++) if (db[i] > top) top = db[i];
  return top;
}

/** Ищет резкие подъёмы громкости: сравнивает прирост с тем, что было последние полторы секунды. */
export function createOnset({ gap = 0.25, ratio = 1.7, floor = 0.035 } = {}) {
  const past = [];
  let last = 0, since = 9, now = 0;
  return (value, dt) => {
    now += dt;
    since += dt;
    const rise = Math.max(0, value - last);
    last = value > last ? value : last + (value - last) * Math.min(1, dt * 14);
    const mean = past.length ? past.reduce((s, p) => s + p[1], 0) / past.length : 0;
    past.push([now, rise]);
    while (past.length && now - past[0][0] > 1.5) past.shift();
    if (rise < floor || rise < mean * ratio || since < gap) return 0;
    since = 0;
    return clamp(rise / (floor * 5), 0.35, 1);
  };
}

/** Темп по расстояниям между ударами: каждое приводится к 75–150 в минуту, выигрывает самое частое. */
export function tempoOf(times) {
  const votes = new Map();
  for (let i = 0; i < times.length; i++) for (let j = i + 1; j < Math.min(times.length, i + 5); j++) {
    let v = 60 / (times[j] - times[i]);
    if (!Number.isFinite(v) || v <= 0) continue;
    while (v < 75) v *= 2;
    while (v >= 150) v /= 2;
    const key = Math.round(v / 3);
    for (const [q, w] of [[key, 2], [key - 1, 1], [key + 1, 1]]) { const old = votes.get(q) || [0, 0]; votes.set(q, [old[0] + w, w === 2 ? old[1] + v : old[1], (old[2] || 0) + (w === 2 ? 1 : 0)]); }
  }
  const best = [...votes.values()].filter((v) => v[2]).sort((a, b) => b[0] - a[0])[0];
  return best && best[2] > 3 ? Math.round(best[1] / best[2]) : 0;
}

export function createAnalysis() {
  const bands = new Float32Array(BANDS), peaks = new Float32Array(BANDS), hold = new Float32Array(BANDS), low = createOnset(), high = createOnset({ gap: 0.12, ratio: 1.6, floor: 0.06 });
  let cut = null, key = '', top = 0.5, times = [], now = 0;
  const out = {
    bands, peaks, bass: 0, mid: 0, high: 0, level: 0, beat: 0, snap: 0, beats: 0, tempo: 0,
    /** db — спектр в децибелах, как его отдаёт AnalyserNode. gain — чувствительность, 1 обычная. */
    push(db, rate, dt, gain = 1) {
      if (key !== `${rate}:${db.length}`) { key = `${rate}:${db.length}`; cut = edges(rate, db.length); }
      now += dt;
      const raw = new Float32Array(BANDS);
      let loud = 0;
      for (let i = 0; i < BANDS; i++) {
        // верхние частоты от природы тише, поэтому их приподнимаем
        const d = loudest(db, cut[i], cut[i + 1]), v = d + (i / BANDS) * 24 * clamp((d + 98) / 22);
        raw[i] = Number.isFinite(v) ? clamp((v + 82) / 62, 0, 1.4) : 0;
        loud = Math.max(loud, raw[i]);
      }
      // тихая запись подтягивается, но тишина не превращается в шум
      top = Math.max(0.36, loud > top ? top + (loud - top) * Math.min(1, dt * 6) : top - dt * 0.035);
      return this.take(raw.map((v) => clamp(((v / top) ** 1.9) * gain, 0, 1.15)), dt);
    },
    /** Готовые полосы от 0 до 1: сглаживает падение, считает удары. */
    take(raw, dt) {
      const mean = (a, b) => { let s = 0; for (let i = a; i < b; i++) s += raw[i]; return s / (b - a); };
      for (let i = 0; i < BANDS; i++) {
        bands[i] = raw[i] > bands[i] ? bands[i] + (raw[i] - bands[i]) * Math.min(1, dt * 34) : bands[i] + (raw[i] - bands[i]) * Math.min(1, dt * 8.5);
        hold[i] = bands[i] >= peaks[i] ? 0.35 : hold[i] - dt;
        peaks[i] = bands[i] >= peaks[i] ? bands[i] : hold[i] > 0 ? peaks[i] : Math.max(bands[i], peaks[i] - dt * 0.75);
      }
      const ease = (k, v, up, down) => { out[k] += (v - out[k]) * Math.min(1, dt * (v > out[k] ? up : down)); };
      ease('bass', clamp(mean(0, 14)), 26, 7);
      ease('mid', clamp(mean(18, 42) * 1.15), 20, 6);
      ease('high', clamp(mean(42, 64) * 1.3), 24, 8);
      ease('level', clamp(mean(0, 64) * 1.2), 10, 3);
      const hit = low(mean(1, 13), dt), tick = high(mean(40, 62), dt);
      out.beat = hit ? Math.max(hit, 0.6) : out.beat * Math.exp(-dt * 5.5);
      out.snap = tick || out.snap * Math.exp(-dt * 9);
      if (hit) { out.beats++; times.push(now); times = times.filter((t) => now - t < 12); out.tempo = tempoOf(times); }
      return out;
    },
    reset() { times = []; out.tempo = 0; top = 0.5; },
  };
  return out;
}

/** Спокойное дыхание, пока музыки нет, и образец для картинок-образцов. */
export function pretend(t, power = 0.35) {
  const pulse = Math.max(0, Math.cos(t * 3.1)) ** 6;
  return Float32Array.from({ length: BANDS }, (_, i) => {
    const x = i / BANDS, wave = 0.5 + 0.5 * Math.sin(x * 17 + t * 1.3) * Math.cos(x * 7.3 - t * 0.9 + Math.sin(t * 0.4) * 2), low = Math.exp(-x * 7) * (0.4 + 0.8 * pulse);
    return clamp((wave ** 1.6 * (1 - x * 0.45) * 0.85 + low) * power * (1 + 0.5 * pulse));
  });
}
