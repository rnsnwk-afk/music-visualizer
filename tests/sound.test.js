import test from 'node:test';
import assert from 'node:assert/strict';
import { BANDS, edges, createAnalysis, createOnset, tempoOf, pretend } from '../analysis.js';
import { tags, fromName } from '../tags.js';

const quiet = () => new Float32Array(1024).fill(-100);
const tone = (hz, rate = 44100, level = -25) => { const db = quiet(), i = hz / (rate / 2 / 1024); db[Math.floor(i)] = level; db[Math.ceil(i)] = level; return db; };

test('полосы идут по порядку и покрывают слышимое', () => {
  for (const rate of [44100, 48000]) { const e = edges(rate, 1024); assert.equal(e.length, BANDS + 1); for (let i = 1; i < e.length; i++) assert.ok(e[i] > e[i - 1]); }
});

test('низкий звук поднимает левые полосы, высокий правые', () => {
  for (const [hz, from, to] of [[60, 0, 14], [1000, 28, 40], [9000, 50, 62]]) {
    const a = createAnalysis();
    for (let i = 0; i < 30; i++) a.push(tone(hz), 44100, 1 / 60);
    const best = a.bands.indexOf(Math.max(...a.bands));
    assert.ok(best >= from && best <= to, `${hz} Гц попал в полосу ${best}`);
  }
});

test('тишина остаётся тишиной', () => {
  const a = createAnalysis();
  for (let i = 0; i < 300; i++) a.push(quiet(), 48000, 1 / 60);
  assert.ok(Math.max(...a.bands) < 0.01 && a.level < 0.01);
  assert.equal(a.beats, 0);
  const none = createAnalysis();
  none.push(new Float32Array(1024).fill(-Infinity), 48000, 1 / 60);
  assert.ok([...none.bands].every((v) => v === 0));
});

for (const [bpm, fps] of [[120, 60], [96, 60], [128, 24]]) test(`удары бочки на ${bpm} в минуту находятся при ${fps} кадрах`, () => {
  const a = createAnalysis(), step = 60 / bpm, seconds = 12;
  let count = 0;
  for (let i = 0; i < seconds * fps; i++) { const t = i / fps, k = Math.exp(-(t % step) * 14), db = quiet(); for (let b = 1; b < 7; b++) db[b] = -70 + 48 * k; for (let b = 200; b < 400; b++) db[b] = -62 + 6 * Math.sin(i * b); a.push(db, 44100, 1 / fps); count = a.beats; }
  assert.ok(Math.abs(count - seconds / step) <= 2, `нашлось ${count}, было ${seconds / step}`);
  assert.ok(Math.abs(a.tempo - bpm) <= 3, `темп ${a.tempo}`);
});

test('ровный гул не считается ударами', () => {
  const on = createOnset();
  let n = 0;
  for (let i = 0; i < 600; i++) if (on(0.6 + 0.01 * Math.sin(i), 1 / 60)) n++;
  assert.ok(n <= 1);
  assert.equal(tempoOf([0, 0.5]), 0);
});

test('дыхание без музыки не выходит за границы', () => {
  for (let t = 0; t < 60; t += 0.37) assert.ok(pretend(t).every((v) => v >= 0 && v <= 1));
});

// --- подписи песен ---
const bytes = (...parts) => Uint8Array.from(parts.flatMap((p) => (typeof p === 'string' ? [...p].map((c) => c.charCodeAt(0)) : p instanceof Uint8Array ? [...p] : p)));
const soft = (n) => [(n >> 21) & 127, (n >> 14) & 127, (n >> 7) & 127, n & 127], big = (n) => [(n >> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255];
const frame = (id, body, v) => bytes(id, v === 4 ? soft(body.length) : big(body.length), [0, 0], body);
const file = (v, ...frames) => { const body = bytes(...frames); return bytes('ID3', [v, 0, 0], soft(body.length + 20), body, new Uint8Array(20), [255, 251, 144, 0]); };
const cp1251 = (s) => [...s].map((c) => { const q = c.codePointAt(0); return q >= 0x410 && q <= 0x44f ? q - 0x410 + 0xc0 : q === 0x451 ? 0xb8 : q; });
const utf16 = (s) => [0xff, 0xfe, ...[...s].flatMap((c) => [c.charCodeAt(0) & 255, c.charCodeAt(0) >> 8])];
const jpeg = new Uint8Array(300).fill(7);

test('MP3: кодировка Windows, UTF-16, UTF-8 и обложка', () => {
  const a = tags(file(3, frame('TIT2', bytes([0], cp1251('Ёлки в снегу')), 3), frame('TPE1', bytes([1], utf16('Группа Ветер')), 3), frame('APIC', bytes([0], 'image/png', [0, 3, 0], jpeg), 3)), 'x.mp3');
  assert.equal(a.title.toLowerCase().slice(1), 'лки в снегу');
  assert.equal(a.artist, 'Группа Ветер');
  assert.equal(a.cover.mime, 'image/png');
  assert.equal(a.cover.data.length, 300);
  const b = tags(file(4, frame('TIT2', bytes([3], new TextEncoder().encode('Ночь №7')), 4), frame('TPE1', bytes([0], 'Beyond'), 4)), 'x.mp3');
  assert.deepEqual([b.title, b.artist, b.cover], ['Ночь №7', 'Beyond', null]);
});

test('FLAC и M4A', () => {
  const little = (n) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >> 24) & 255], line = (s) => { const q = new TextEncoder().encode(s); return bytes(little(q.length), q); };
  const note = bytes(line('кодер'), little(2), line('title=Море'), line('ARTIST=Анна'));
  const f = tags(bytes('fLaC', [0, 0, 0, 34], new Uint8Array(34), [0x84, 0, 0, note.length], note), 'x.flac');
  assert.deepEqual([f.title, f.artist], ['Море', 'Анна']);
  const box = (id, body) => bytes(big(body.length + 8), id, body), data = (s) => box('data', bytes(big(1), big(0), new TextEncoder().encode(s)));
  const m = tags(bytes(box('ftyp', bytes('M4A ', big(0))), box('moov', box('udta', box('meta', bytes(big(0), box('ilst', bytes(box('\u00a9nam', data('Утро')), box('\u00a9ART', data('Лес')))))))), 'x.m4a'));
  assert.deepEqual([m.title, m.artist], ['Утро', 'Лес']);
});

test('без подписей берётся имя файла, мусор не ломает', () => {
  assert.deepEqual(fromName('03. Кино - Группа крови.mp3'), { artist: 'Кино', title: 'Группа крови' });
  assert.deepEqual(fromName('my_song.ogg'), { artist: '', title: 'my song' });
  assert.equal(fromName('.mp3').title, 'Без названия');
  for (let i = 0; i < 400; i++) { const junk = Uint8Array.from({ length: 200 }, (_, k) => (Math.imul(i + 1, k * 2654435761 + 1) >>> 13) & 255); junk.set([[73, 68, 51, 3 + (i % 2), 0, 0, 0, 0, 1, 40], [102, 76, 97, 67], [0, 0, 0, 12, 102, 116, 121, 112]][i % 3]); assert.equal(typeof tags(junk, 'Имя.mp3').title, 'string'); }
});
