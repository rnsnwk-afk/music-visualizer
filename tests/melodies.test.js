import test from 'node:test';
import assert from 'node:assert/strict';
import { DEMOS, score, length } from '../tools/score.js';
import { render, wav } from '../tools/synth.js';

test('мелодии сочиняются одинаково и укладываются в свою длину', () => {
  for (const key in DEMOS) {
    const s = score(key);
    assert.deepEqual(s, score(key));
    assert.ok(s.length > 300, `${key}: нот ${s.length}`);
    assert.ok(length(key) > 55 && length(key) < 80, `${key}: ${length(key)} с`);
    for (const [who, at, note, long, power] of s) {
      assert.ok(at >= 0 && at < length(key) + 0.01, `${key} ${who} в ${at}`);
      assert.ok(long > 0 && power > 0 && power <= 1.01);
      for (const n of [note].flat()) assert.ok(n === 0 || (n >= 24 && n <= 100), `${key} ${who}: нота ${n}`);
    }
  }
});
test('в каждой мелодии есть удары, бас и тема', () => {
  const has = (key, who) => assert.ok(score(key).some(([w]) => w === who), `${key}: ${who}`);
  for (const w of ['kick', 'bass', 'lead', 'pad']) has('neon', w);
  for (const w of ['softkick', 'sub', 'bell', 'keys']) has('dawn', w);
  for (const w of ['kick', 'growl', 'lead', 'snare']) has('chase', w);
});

for (const key in DEMOS) test(`«${DEMOS[key].name}» звучит: без хрипа, тишины и щелчков`, () => {
  const rate = 22050, [l, r] = render(key, rate), second = (c, s) => { let sum = 0; for (let i = s * rate; i < (s + 1) * rate; i++) sum += c[i] ** 2; return Math.sqrt(sum / rate); };
  let top = 0, bad = 0, mean = 0;
  for (let i = 0; i < l.length; i++) { if (!Number.isFinite(l[i] + r[i])) bad++; top = Math.max(top, Math.abs(l[i]), Math.abs(r[i])); mean += l[i]; }
  assert.equal(bad, 0);
  assert.ok(top > 0.85 && top <= 0.93, `пик ${top}`);
  assert.ok(Math.abs(mean / l.length) < 0.01, 'звук смещён от нуля');
  assert.ok(Math.abs(l.length / rate - length(key) - 1.5) < 0.01);
  for (let s = 0; s < Math.floor(length(key)) - 1; s++) assert.ok(second(l, s) > 0.008, `тишина на ${s}-й секунде`);
  assert.ok(Math.max(...Array.from({ length: Math.floor(length(key)) }, (_, s) => second(l, s))) > 0.14, 'даже громкие места тихие');
  assert.ok(Math.abs(l.at(-1)) < 0.001);
  const file = new DataView(wav([l, r], rate));
  assert.equal(file.byteLength, 44 + l.length * 4);
});
