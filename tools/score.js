// Ноты трёх встроенных мелодий. Звук из них делает synth.js, файлы в папку melodies складывает melodies.js.
import { random } from '../rng.js';

export const DEMOS = {
  neon: { name: 'Неон', tempo: 108, bars: 32, root: 45, chords: [[0, 3, 7, 10], [-4, 0, 3, 7], [3, 7, 10, 14], [-2, 2, 5, 9]] },
  dawn: { name: 'Рассвет', tempo: 82, bars: 24, root: 48, swing: 0.16, chords: [[5, 9, 12, 16], [4, 7, 11, 14], [2, 5, 9, 12], [0, 4, 7, 11]] },
  chase: { name: 'Погоня', tempo: 172, bars: 48, root: 41, chords: [[0, 3, 7, 14], [0, 3, 8, 12], [-4, 0, 3, 10], [-2, 2, 5, 10]] },
};
export const length = (key) => (DEMOS[key].bars * 240) / DEMOS[key].tempo;

/** Партитура: список [инструмент, время, нота, длина, сила]. */
export function score(key) {
  const d = DEMOS[key], r = random(`мелодия-${key}`), step = 15 / d.tempo, out = [];
  const add = (who, bar, s, note = 0, long = 1, power = 1) => out.push([who, (bar * 16 + s + (s % 2 && d.swing ? d.swing : 0)) * step, note, long * step, power]);
  const row = (who, bar, text, note = 0, long = 1) => [...text].forEach((c, s) => { if (c !== '.') add(who, bar, s, note, long, c === 'X' ? 1 : c === 'x' ? 0.62 : 0.32); });
  const penta = key === 'dawn' ? [0, 2, 4, 7, 9] : [0, 3, 5, 7, 10], pitch = (i) => d.root + 24 + penta[((i % 5) + 5) % 5] + 12 * Math.floor(i / 5);
  // короткая тема из восьми тактов, потом она возвращается
  const theme = [];
  for (let s = 0, i = 5; s < 128;) { const long = r.pick(key === 'chase' ? [4, 6, 6, 8, 12] : [2, 3, 4, 4, 6, 8]); if (r.chance(0.8)) theme.push([s, i, Math.min(long, 128 - s)]); i = Math.max(1, Math.min(11, i + r.pick([-3, -2, -1, -1, 1, 1, 2, 3]))); s += long; }

  for (let bar = 0; bar < d.bars; bar++) {
    const chord = d.chords[(key === 'chase' ? bar >> 1 : bar) % 4], base = d.root + chord[0], last = bar % 8 === 7, end = bar >= d.bars - 1;
    if (key === 'neon') {
      const calm = bar >= 16 && bar < 20, drums = bar >= 4 && !calm;
      add('pad', bar, 0, chord.map((n) => d.root + 12 + n), 16.5, bar < 4 ? 1 : 0.75);
      for (let s = 0; s < 16; s++) { const n = [0, 1, 2, 3, 2, 1, 3, 2][s % 8]; add('pluck', bar, s, d.root + 24 + chord[n] + (s % 16 > 11 ? 12 : 0), 1.6, (s % 4 ? 0.45 : 0.8) * (bar < 4 ? 0.4 + bar * 0.15 : calm ? 0.55 : 0.85)); }
      if (drums) { row('kick', bar, last ? 'X...X...X.X.X.xx' : 'X...X...X...X...'); for (let s = 0; s < 16; s += 2) add('bass', bar, s, base - 12 + (s % 8 === 6 ? 12 : 0), 1.7, s % 4 ? 0.95 : 0.6); }
      if (bar >= 8 && !calm) { row('snare', bar, last ? '....X.......X.xX' : '....X.......X...'); row('hat', bar, 'x.xxx.xxx.xxx.xx'); row('open', bar, '..x...x...x...x.'); }
      if (bar === 19) row('snare', bar, '........xxxxXXXX');
      if ([4, 8, 20].includes(bar)) add('crash', bar, 0, 0, 24, 0.8);
      if (bar >= 12) theme.filter(([s]) => s >> 4 === bar % 8).forEach(([s, i, long]) => add('lead', bar, s % 16, pitch(i), long, calm ? 0.55 : 0.75));
    } else if (key === 'dawn') {
      const beat = bar >= 4 && !(bar >= 14 && bar < 16);
      for (const s of bar % 2 ? [0, 6, 11] : [0, 7]) add('keys', bar, s, chord.map((n) => d.root + 12 + n), s ? 4 : 7, s ? 0.55 : 0.8);
      if (bar >= 2) { add('sub', bar, 0, base - 12, 6, 0.95); add('sub', bar, 10, base - 12 + (bar % 2 ? 7 : 0), 4, 0.75); }
      if (beat) { row('softkick', bar, last ? 'X..x..x...X...x.' : 'X.....x...X.....'); row('brush', bar, last ? '....X..o....X.xx' : '....X.......X..o'); row('hat', bar, 'x.oxx.o.x.oxx.xo'); }
      if (bar >= 6) theme.filter(([s]) => s >> 4 === bar % 8).forEach(([s, i, long]) => add('bell', bar, s % 16, pitch(i), long + 2, 0.7));
      for (let s = 0; s < 16; s++) if (r.chance(0.55)) out.push(['dust', (bar * 16 + s + r()) * step, 0, 0.01, r.range(0.2, 1)]);
    } else {
      const drop = bar >= 8 && !(bar >= 24 && bar < 30), rise = bar === 7 || bar === 29;
      if (bar % 2 === 0) add('pad', bar, 0, chord.map((n) => d.root + 24 + n), 33, drop ? 0.55 : 0.9);
      for (let s = 0; s < 16; s += 2) add('pluck', bar, s, d.root + 36 + chord[[0, 2, 1, 3, 2, 3, 1, 2][s / 2]], 2, (drop ? 0.42 : 0.6) * (0.7 + 0.3 * (s % 4 === 0)));
      if (drop) { row('kick', bar, bar % 2 ? 'X.....x...X.....' : 'X.........X.....'); row('snare', bar, last ? '....X..x.x..X.xx' : '....X..o.o..X..o'); row('hat', bar, 'x.x.x.x.x.x.x.x.'); if (bar % 4 === 3) row('open', bar, '..............x.'); add('growl', bar, 0, base - 12, bar % 2 ? 9 : 15, 1); if (bar % 2) add('growl', bar, 10, base - 12 + 3, 5, 0.9); }
      else row('hat', bar, bar >= 4 ? 'x.o.x.o.x.o.x.o.' : '..o...o...o...o.');
      if (rise) row('snare', bar, 'o.o.o.o.xxxxXXXX');
      if (bar === 8 || bar === 30) add('crash', bar, 0, 0, 40, 1);
      if (bar >= 16) theme.filter(([s]) => s >> 4 === bar % 8).forEach(([s, i, long]) => add('lead', bar, s % 16, pitch(i) + 7, long, 0.5));
    }
    if (end) add(key === 'dawn' ? 'keys' : 'pad', bar, 12, chord.map((n) => d.root + 12 + n), 6, 0.6);
  }
  return out;
}
