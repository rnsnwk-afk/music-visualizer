// Рисует картины: звук → текстуры, картина, свечение, переход между картинами.
import { FULL, open, toCanvas } from './gl.js';
import { vec, flat } from './palettes.js';
import { BANDS } from './analysis.js';
import { SCENES, ROWS, SPHERE_V, SPHERE_F, SHRINK, BLUR, FINAL } from './scenes.js';

export function createRenderer(canvas) {
  const g = open(canvas, { alpha: false });
  if (!g) return null;
  const { gl } = g, programs = {};
  const program = (key) => (programs[key] ??= g.program(FULL, SCENES[key].code));
  const dots = () => (points ??= g.program(SPHERE_V, SPHERE_F)), ready = (key) => { const a = program(key).ready, b = !SCENES[key].points || dots().ready; return a && b; };
  let points = null, shrink = null, blur = null, final = null;
  const data = (w, h, repeat) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, w, h, 0, gl.RED, gl.FLOAT, new Float32Array(w * h)); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
  const put = (t, y, w, values) => { gl.bindTexture(gl.TEXTURE_2D, t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, w, 1, gl.RED, gl.FLOAT, values); };

  // память: спектр сейчас, спектр в прошлом, волна звука
  const live = { past: data(BANDS, ROWS, true), now: data(BANDS, 2), wave: data(512, 1), head: 0, part: 0, ride: 0, time: 0, power: [0, 0, 0, 0], beat: 0, snap: 0 };
  function push(a, wave, dt) {
    const m = live;
    m.time += dt;
    m.ride += dt * (0.16 + 1.15 * a.level + 0.5 * a.beat);
    m.part += dt * 30;
    while (m.part >= 1) { m.part -= 1; m.head = (m.head + 1) % ROWS; put(m.past, m.head, BANDS, a.bands); }
    put(m.now, 0, BANDS, a.bands);
    put(m.now, 1, BANDS, a.peaks);
    put(m.wave, 0, 512, wave);
    m.power = [a.bass, a.mid, a.high, a.level]; m.beat = a.beat; m.snap = a.snap;
  }
  /** Набор холстов под размер картинки. */
  function sheets(w, h) {
    const kind = '16', f = Math.max(1, Math.round(w / 4)), k = Math.max(1, Math.round(h / 4)), f2 = Math.max(1, Math.round(w / 12)), k2 = Math.max(1, Math.round(h / 12));
    let frame = g.pair(w, h, { kind }), eight = null;
    if (!frame.ok) { frame.drop(); eight = '8'; frame = g.pair(w, h); }
    const s = { w, h, frame, soft: g.pair(f, k, { kind: eight || kind }), wide: g.pair(f2, k2, { kind: eight || kind }) };
    s.drop = () => { s.frame.drop(); s.soft.drop(); s.wide.drop(); };
    return s;
  }
  const blank = g.target(1, 1);
  let place = null, showing = '', swap = 1, art = null;

  function paint(key, s, look, prev) {
    const m = live;
    const { palette, middle, unit } = look, scene = SCENES[key];
    const values = { past: m.past, now: m.now, wave: m.wave, art: look.art || blank, cover: look.art ? 1 : 0, power: m.power, beat: m.beat, snap: m.snap, time: m.time, ride: m.ride, head: m.head, part: m.part, size: [s.w, s.h], middle, unit, inks: flat(palette.colors), ground: vec(palette.ground) };
    program(key).set({ ...values, prev: prev || blank });
    g.fill(s.frame.write);
    if (scene.points) {
      dots().set({ ...values, count: scene.points });
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.drawArrays(gl.POINTS, 0, scene.points);
      gl.disable(gl.BLEND);
    }
    s.frame.swap();
  }
  function finish(s, target, bloom, from) {
    shrink ??= g.program(FULL, SHRINK); blur ??= g.program(FULL, BLUR); final ??= g.program(FULL, FINAL);
    const pass = (pair, source, first) => { first.set({ from: source, px: source.px }); g.fill(pair.write); pair.swap(); for (const way of [[pair.px[0], 0], [0, pair.px[1]]]) { blur.set({ from: pair.read, way }); g.fill(pair.write); pair.swap(); } };
    if (bloom > 0) { pass(s.soft, s.frame.read, shrink); blur.set({ from: s.soft.read, way: [s.soft.px[0], 0] }); g.fill(s.wide.write); s.wide.swap(); for (const way of [[s.wide.px[0], 0], [0, s.wide.px[1]], [s.wide.px[0] * 2, 0], [0, s.wide.px[1] * 2]]) { blur.set({ from: s.wide.read, way }); g.fill(s.wide.write); s.wide.swap(); } }
    final.set({ from: s.frame.read, soft: s.soft.read, wide: s.wide.read, old: from || s.frame.read, bloom, swap: from ? swap : 1, beat: live.beat, time: live.time });
    g.fill(target);
  }
  let old = null;
  return {
    fit: g.fit, push,
    /** Собирает картины заранее, по одной и с передышкой, чтобы страница не замирала. */
    warm() { const next = () => { const key = Object.keys(SCENES).find((k) => !programs[k]); if (!key) return; const check = () => setTimeout(ready(key) ? next : check, ready(key) ? 600 : 120); check(); }; next(); },
    /** Обложка песни для середины кольца. */
    setArt(image) { if (art) gl.deleteTexture(art); art = null; if (!image) return; art = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, art); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.generateMipmap(gl.TEXTURE_2D); },
    /** look: { palette, middle: [x, y] в точках снизу, unit, bloom } */
    draw(key, look, dt) {
      const { width, height } = canvas;
      if (!place || place.w !== width || place.h !== height) { place?.drop(); old?.drop(); place = sheets(width, height); old = g.target(width, height); showing = ''; }
      // пока новая картина собирается, играет прошлая
      if (showing && !ready(key)) key = showing;
      if (showing !== key) {
        // последний кадр прошлой картины остаётся и растворяется
        if (showing) { finish(place, old, look.bloom, null); swap = 0; } else swap = 1;
        showing = key;
      }
      swap = Math.min(1, swap + dt / 0.7);
      paint(key, place, { ...look, art }, SCENES[key].trail ? place.frame.read : null);
      finish(place, null, look.bloom, swap < 1 ? old : null);
    },
    /** Картинка любого размера из текущего момента. */
    picture(key, w, h, look) {
      const most = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), 8192);
      if (w > most || h > most) return null;
      const s = sheets(w, h), out = g.target(w, h);
      if (!s.frame.ok || !out.ok) { s.drop(); out.drop(); return null; }
      if (SCENES[key].trail && place) { blur ??= g.program(FULL, BLUR); blur.set({ from: place.frame.read, way: [0, 0] }); g.fill(s.frame.write); s.frame.swap(); }
      paint(key, s, { ...look, art }, SCENES[key].trail ? s.frame.read : null);
      finish(s, out, look.bloom, null);
      const c = toCanvas(gl, out);
      s.drop();
      out.drop();
      return c;
    },
  };
}
