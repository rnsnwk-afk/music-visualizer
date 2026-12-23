// Девять картин. Каждая — функция scene(p) для видеокарты: p = 0 в середине, размер свободной части экрана — единица.
export const ROWS = 128;
const BASE = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D past, now, wave, art;
uniform vec4 power;
uniform float beat, snap, time, ride, head, part, unit, cover;
uniform vec2 size, middle;
uniform vec3 inks[5], ground;
#define PI 3.14159265
float px;
float band(float x) { return texture(now, vec2(clamp(x, 0.01, 0.99), 0.25)).r; }
float peak(float x) { return texture(now, vec2(clamp(x, 0.01, 0.99), 0.75)).r; }
/** Какой была полоса ago шагов назад (шаг — одна тридцатая секунды). */
float then(float x, float ago) { return texture(past, vec2(clamp(x, 0.01, 0.99), (head + 0.5 - clamp(ago - part, 0.0, ${ROWS - 3}.0)) / ${ROWS}.0)).r; }
float osc(float x) { return texture(wave, vec2(x, 0.5)).r; }
vec3 ink(float t) { t = fract(t) * 5.0; int i = int(t); return mix(inks[i], inks[(i + 1) % 5], smoothstep(0.0, 1.0, fract(t))); }
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(hash(vec2(i, 7.0)), hash(vec2(i + 1.0, 7.0)), f); }
float noise2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
mat2 spin(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
vec3 stars(vec2 p, float dense) {
  vec3 c = vec3(0.0);
  for (float k = 0.0; k < 2.0; k++) { vec2 g = p * (16.0 + 13.0 * k) + k * 31.7, i = floor(g), f = fract(g) - 0.5; float h = hash(i + k * 9.1); if (h > dense) continue; vec2 o = (vec2(hash(i + 3.3), hash(i + 8.8)) - 0.5) * 0.7; float d = length(f - o) / (16.0 + 13.0 * k); c += smoothstep(0.0022, 0.0, d) * (0.45 + 0.55 * sin(time * (1.0 + h * 30.0) + h * 90.0)); }
  return c;
}
`;
const wrap = (body) => `${BASE}in vec2 uv;
out vec4 color;
${body}
void main() {
  px = 1.0 / unit;
  vec2 p = (uv * size - middle) / unit;
  color = vec4(max(scene(p), 0.0), 1.0);
}`;

const ring = wrap(`
vec3 scene(vec2 p) {
  float r = length(p), a = atan(p.x, p.y), k = abs(a) / PI;
  vec3 c = ground * (1.15 - 0.55 * smoothstep(0.0, 1.1, r)) + ink(0.08 + time * 0.012) * exp(-r * 3.6) * (0.10 + 0.55 * power.x * power.x + 0.18 * beat);
  // пыль летит от центра, на громких местах быстрее
  for (float i = 0.0; i < 3.0; i++) {
    vec2 g = vec2(a / (2.0 * PI) * (22.0 + 9.0 * i), log(max(r, 0.02)) * (3.0 + i * 0.6) - ride * (0.5 + 0.22 * i)), q = floor(g), f = fract(g) - 0.5;
    q.x = mod(q.x, 22.0 + 9.0 * i);
    float h = hash(q + i * 17.0), wide = r * 2.0 * PI / (22.0 + 9.0 * i);
    if (h < 0.34) c += ink(h * 3.0) * smoothstep(0.0042 * (0.5 + h * 2.0), 0.0, length(vec2(f.x * wide, f.y * r / (3.0 + i * 0.6)) - 0.18 * vec2(wide, 0.0) * (hash(q + 5.0) - 0.5))) * smoothstep(0.3, 0.6, r) * (0.35 + 1.2 * power.z);
  }
  float n = 128.0, s = a / (2.0 * PI) * n, id = floor(s), x = abs(id + 0.5) / (n * 0.5), h = band(0.02 + x * 0.9);
  float base = 0.232 + 0.022 * power.x + 0.014 * beat, len = 0.004 + 0.215 * h, across = abs(fract(s) - 0.5) * 2.0 * PI / n * max(r, base);
  float d = length(vec2(across, max(abs(r - base - len * 0.5) - len * 0.5, 0.0))) - 0.0036;
  vec3 dye = ink(x * 0.72 + time * 0.018);
  c += dye * smoothstep(px * 0.8, -px * 0.8, d) * (0.8 + 0.5 * h);
  c += dye * exp(-max(d, 0.0) * 95.0) * 0.22 * h;
  float top = base + 0.02 + 0.215 * peak(0.02 + x * 0.9);
  c += dye * smoothstep(px, 0.0, length(vec2(across, r - top)) - 0.0024) * 0.9;
  // пластинка: обложка песни или волны от баса
  float edge = base - 0.022 + osc(k) * 0.03;
  float inside = smoothstep(px, -px, r - edge);
  vec3 plate = ground * 0.55 + ink(0.1 + r * 0.9 + time * 0.018) * pow(then(0.05 + 0.1 * sin(r * 9.0), (r / edge) * 34.0), 1.4) * 1.15;
  plate += ink(0.6 + time * 0.018) * exp(-r * r * 900.0) * (0.4 + beat);
  if (cover > 0.5) plate = texture(art, vec2(0.5, 0.5) + vec2(p.x, -p.y) / (edge * 2.0)).rgb * (0.86 + 0.3 * beat);
  c = mix(c, plate, inside);
  c += ink(0.35 + time * 0.018) * exp(-abs(r - edge) * 210.0) * (0.55 + 0.7 * power.w);
  return c;
}`);

const city = wrap(`
const float SHORE = -0.17;
vec3 town(vec2 p) {
  vec3 low = mix(ground, ink(0.12), 0.34 + 0.16 * power.x), c = mix(low, ground * 0.55, smoothstep(SHORE, SHORE + 0.72, p.y));
  c += stars(p, 0.22) * smoothstep(SHORE + 0.1, 0.4, p.y) * 0.8;
  vec2 m = p - vec2(0.2, 0.31);
  float md = length(m);
  c = mix(c, mix(vec3(1.0), inks[2], 0.35), smoothstep(px, -px, md - 0.062)) + mix(vec3(1.0), inks[2], 0.5) * exp(-md * 8.0) * (0.10 + 0.16 * power.w);
  // лучи прожекторов идут вместе с ударом
  for (float i = 0.0; i < 2.0; i++) { vec2 o = p - vec2(i < 0.5 ? -0.27 : 0.12, SHORE + 0.02); float a = atan(o.x, o.y) - (0.5 * sin(ride * (0.42 + 0.17 * i) + i * 2.0)); c += ink(0.3 + i * 0.3) * smoothstep(0.045, 0.0, abs(a)) * exp(-length(o) * 2.2) * (0.05 + 0.42 * beat) * step(0.0, o.y); }
  for (float L = 0.0; L < 3.0; L++) {
    float w = 0.034 + 0.017 * L, move = p.x + time * 0.0035 * (L + 1.0) + L * 3.7, id = floor(move / w), f = move - id * w, h = hash(vec2(id, L * 13.0 + 1.0));
    float v = band(0.03 + 0.9 * fract(h * 7.3 + L * 0.21)), tall = (0.10 + 0.27 * h * h + 0.05 * hash(vec2(id, 5.0))) * (1.25 - 0.27 * L) + (1.0 - 0.3 * L) * 0.03, y = p.y - SHORE;
    float side = 0.0022, roof = tall - (hash(vec2(id, 3.0)) > 0.6 ? 0.014 * step(w * 0.3, f) * step(f, w * 0.7) * -1.0 : 0.0);
    if (y < roof && f > side && f < w - side && y > -0.001) {
      vec3 wall = mix(low, ground * 0.32, 0.45 + 0.27 * L) ;
      vec2 cell = vec2(w / floor(w / 0.0088), 0.0135), q = vec2(f, y) / cell, wi = floor(q), wf = fract(q);
      float frame = smoothstep(0.16, 0.24, wf.x) * smoothstep(0.84, 0.76, wf.x) * smoothstep(0.2, 0.3, wf.y) * smoothstep(0.86, 0.76, wf.y);
      float up = (wi.y + 0.5) * cell.y / tall, rnd = hash(wi + vec2(id * 3.0, L * 7.0)), on = smoothstep(0.03, 0.0, up - v * 1.05) * (0.35 + 0.65 * step(0.18, rnd)), idle = step(0.86, rnd) * 0.35;
      vec3 lamp = mix(ink(0.15 + h * 0.75 + up * 0.18), vec3(1.0, 0.93, 0.78), 0.12);
      c = wall + lamp * frame * max(on * (0.9 + 0.5 * beat), idle) * (0.55 + 0.25 * L);
      c += lamp * exp(-(roof - y) * 160.0) * 0.4 * v;
    } else if (h > 0.72 && abs(f - w * 0.5) < px * 0.9 && y > 0.0 && y < tall + 0.05) c = mix(c, ground * 0.4, 0.8);
    if (h > 0.72) c += inks[0] * smoothstep(0.0042, 0.0, length(vec2(f - w * 0.5, y - tall - 0.05))) * step(0.4, fract(time * 0.7 + h * 5.0)) * 1.4;
  }
  return c;
}
vec3 scene(vec2 p) {
  if (p.y > SHORE) return town(p);
  float d = SHORE - p.y;
  vec2 q = vec2(p.x, SHORE + d * 0.92);
  q.x += (sin(d * 130.0 / (0.25 + d * 2.4) + time * 2.1) * 0.0055 + (noise2(vec2(p.x * 7.0, d * 70.0 - time * 0.8)) - 0.5) * 0.028) * smoothstep(0.0, 0.10, d) * (0.6 + power.x);
  q.y += (noise2(vec2(p.x * 20.0, d * 90.0 - time)) - 0.5) * 0.03 * smoothstep(0.0, 0.2, d);
  q.y = max(q.y, SHORE + 0.001);
  vec3 c = town(q) * (0.62 - 0.55 * smoothstep(0.0, 0.5, d)) + ground * 0.08;
  float line = smoothstep(0.72, 0.95, noise2(vec2(p.x * 11.0 + time * 0.3, d * 190.0 / (0.3 + d) - time * 0.7)));
  return c + mix(inks[2], vec3(1.0), 0.4) * line * (0.05 + 0.10 * power.y) * smoothstep(0.35, 0.0, d) + ink(0.12) * exp(-d * 160.0) * 0.28;
}`);

const hills = wrap(`
vec3 scene(vec2 p) {
  const float H = 0.055;
  float horizon = 0.03;
  vec3 low = mix(ground, ink(0.05), 0.5), c = mix(low, ground * 0.45, smoothstep(horizon, horizon + 0.55, p.y));
  c += stars(p, 0.3) * smoothstep(horizon + 0.05, 0.4, p.y);
  // солнце с прорезями, растёт от баса
  vec2 s = p - vec2(0.0, horizon + 0.155);
  float R = 0.165 + 0.018 * power.x + 0.006 * beat, sd = length(s), cutAt = s.y / R, slit = cutAt < 0.25 ? smoothstep(-px * 14.0, px * 14.0, fract((0.25 - cutAt) * 4.6 - time * 0.12) - 0.30 - 0.32 * (0.25 - cutAt)) : 1.0;
  c = mix(c, mix(inks[0], inks[1], clamp(cutAt * 0.6 + 0.45, 0.0, 1.0)) * 0.86, smoothstep(px, -px, sd - R) * slit * step(horizon, p.y));
  c += mix(inks[0], inks[1], 0.4) * exp(-max(sd - R, 0.0) * 8.0) * (0.14 + 0.26 * power.x);
  float go = ride * 1.9, f = fract(go);
  for (float i = 0.0; i < 46.0; i++) {
    float z = 0.17 + (i + 1.0 - f) * 0.105, X = p.x * z, row = floor(go) + i, aside = smoothstep(0.045, 0.42, abs(X));
    float v = then(min(0.92, abs(X) * 1.15), i * 1.55), rock = noise(X * 9.0 + row * 17.31) * 0.62 + noise(X * 27.0 + row * 5.7) * 0.24;
    float tall = aside * (0.035 + 0.10 * rock + (0.24 + 0.16 * rock) * v), y = horizon - (H * 2.6 - tall) / z;
    if (p.y < y) {
      float d = y - p.y, fog = smoothstep(5.2, 1.1, z), wire = smoothstep(px * 1.9, px * 0.4, d), deep = horizon - p.y > 0.001 ? clamp((H * 2.6 - tall) / (horizon - p.y), z - 0.105, z) : z, rib = smoothstep(px * 11.0 * z * 1.4, 0.0, abs(fract(p.x * deep * 11.0) - 0.5)) * exp(-d * 5.0 * z) * smoothstep(3.4, 1.6, z);
      vec3 dye = mix(ink(0.42 + 0.5 * v + X * 0.12), inks[1], 0.15);
      c = mix(low * 0.5, ground * 0.30, 0.7) + dye * (exp(-d * 34.0) * 0.20 * (0.35 + v * 1.9) + rib * 0.32 * (0.2 + v));
      c += dye * wire * (0.75 + 0.8 * v);
      c = mix(mix(low, inks[0], 0.12), c, 0.18 + 0.82 * fog);
      return c;
    }
  }
  return p.y < horizon ? mix(low, inks[0], 0.12) : c;
}`);

const silk = wrap(`
float level[6];
vec2 fold(vec2 p, float t) {
  vec2 q = p * 2.1 + vec2(0.3, -0.2);
  for (int n = 0; n < 6; n++) {
    float i = float(n + 1), k = (0.42 + 0.62 * level[n]) / i;
    q.x += k * sin(i * 1.75 * q.y + t * (0.7 + 0.13 * i) + i * 1.7);
    q.y += k * cos(i * 1.55 * q.x + t * (0.6 + 0.11 * i) + i * 2.3);
  }
  return q;
}
float high(vec2 q) { return 0.5 + 0.5 * sin((q.x * 1.25 + q.y * 0.55) * 2.0); }
vec3 scene(vec2 p) {
  float t = ride * 0.42 + time * 0.05, e = 0.004;
  for (int n = 0; n < 6; n++) level[n] = band(0.02 + float(n) * 0.13);
  vec2 q = fold(p, t);
  float u = q.x * 1.25 + q.y * 0.55, h = high(q), w = 0.5 + 0.5 * sin(q.y * 1.9 - q.x * 0.7 + 1.0);
  vec2 g = vec2(high(fold(p + vec2(e, 0.0), t)) - h, high(fold(p + vec2(0.0, e), t)) - h) / e * 0.085;
  vec3 n = normalize(vec3(-g, 1.0)), light = normalize(vec3(-0.45, 0.6, 0.72));
  float lit = max(dot(n, light), 0.0), shine = pow(max(dot(reflect(-light, n), vec3(0, 0, 1)), 0.0), 26.0), rim = pow(1.0 - n.z, 1.6);
  vec3 a = mix(ink(0.02 + u * 0.045 + time * 0.012), ink(0.32 + w * 0.36 + time * 0.012), smoothstep(0.15, 0.9, w));
  vec3 c = mix(a, ground, 0.62 * smoothstep(0.62, 0.0, h) * (1.0 - 0.35 * power.w)) * (0.30 + 0.92 * lit);
  c += mix(a, vec3(1.0), 0.62) * shine * (0.34 + 0.75 * power.z + 0.4 * snap) + ink(0.7 + u * 0.05) * rim * 0.28 * (0.6 + power.x);
  return c * (0.86 + 0.26 * beat);
}`);

const echo = wrap(`
uniform sampler2D prev;
vec3 scene(vec2 p) {
  float r = length(p), a = atan(p.y, p.x);
  // прошлый кадр: чуть ближе, чуть повёрнут, чуть темнее
  vec2 q = p * (1.0 - 0.010 - 0.020 * power.x - 0.012 * beat);
  q *= spin(0.0065 * sin(ride * 0.31) + 0.0035);
  q += 0.0016 * vec2(sin(q.y * 13.0 + time * 0.7), cos(q.x * 13.0 - time * 0.6)) * (0.5 + 2.0 * power.y);
  vec2 at = (q * unit + middle) / size;
  vec3 c = texture(prev, at).rgb * (0.968 - 0.012 * power.z) - 0.0022;
  c *= step(0.0, at.x) * step(at.x, 1.0) * step(0.0, at.y) * step(at.y, 1.0);
  float side = 2.0 * PI / 6.0, b = abs(mod(a + ride * 0.11, side) - side * 0.5) / (side * 0.5);
  float R = 0.11 + 0.055 * power.x + 0.03 * beat, line = R + osc(b * 0.5) * 0.085 + (band(b * 0.8) - 0.2) * 0.05;
  float d = abs(r - line) / max(1.0, 1.0 + abs(osc(b * 0.5) - osc(b * 0.5 + 0.01)) * 6.0);
  c = max(c, ink(time * 0.055 + b * 0.22) * (smoothstep(0.0042, 0.0012, d) * 1.15 + exp(-d * 130.0) * 0.28));
  // капли на концах лепестков
  float drop = length(vec2(r - R * 2.05 - 0.09 * band(0.35), b * r * 0.5));
  c = max(c, ink(time * 0.055 + 0.5) * smoothstep(0.011 * (0.3 + power.y * 1.6), 0.0, drop) * 1.4);
  return max(c, 0.0);
}`);

const tunnel = wrap(`
vec3 scene(vec2 p) {
  float way = ride * 0.36, r0 = length(p);
  p -= vec2(sin(way), cos(way * 0.83)) * 0.075 * smoothstep(0.75, 0.0, r0);
  float r = max(length(p), 0.004), a = atan(p.x, p.y) / (2.0 * PI) + 0.012 * sin(ride * 0.2), z = 0.30 / r;
  vec3 c = ground * 0.35;
  float go = z * 1.55 + ride * 1.75, n = 24.0, seg = a * n + 0.12 * sin(z * 0.6 + way * 2.0) * n * 0.08, ringId = floor(go), segId = floor(seg);
  vec2 f = abs(vec2(fract(go), fract(seg)) - 0.5);
  float x = abs(mod(segId + 0.5 + n * 0.5, n) - n * 0.5) / (n * 0.5), v = then(0.03 + x * 0.88, clamp(26.0 - z * 4.2, 0.0, 60.0));
  float soft = fwidth(z) * 1.55 + 0.02, sideSoft = n * px / (2.0 * PI * r) + 0.02;
  float tile = smoothstep(0.455 + soft, 0.455 - soft, f.x) * smoothstep(0.455 + sideSoft, 0.455 - sideSoft, f.y), near = smoothstep(0.0, 0.20, r), rnd = hash(vec2(mod(ringId, 64.0), mod(segId, n)));
  vec3 dye = ink(x * 0.55 + ringId * 0.021 + time * 0.01);
  c += dye * dye * tile * near * (0.05 + 0.12 * rnd + (1.0 + 0.7 * (1.0 - 2.0 * f.y)) * 1.5 * v * v + 1.2 * snap * step(0.93, rnd));
  c += dye * smoothstep(0.05 + soft, 0.0, 0.5 - f.x) * near * (0.12 + 0.75 * beat * exp(-abs(z - 1.3) * 0.8)) * 0.6;
  c += mix(ink(0.25 + time * 0.03), vec3(1.0), 0.35) * (exp(-r * 21.0) * (0.75 + 1.5 * beat) + exp(-r * 6.0) * 0.24 * (0.3 + power.x));
  return c * (1.0 - 0.32 * smoothstep(0.45, 1.1, r));
}`);

const aurora = wrap(`
vec3 scene(vec2 p) {
  float lake = -0.235, flip = 0.0;
  vec2 q = p;
  if (p.y < lake) { flip = lake - p.y; q.y = lake + flip * 0.9; q.x += (noise2(vec2(p.x * 9.0, flip * 60.0 - time * 0.6)) - 0.5) * 0.03 * smoothstep(0.0, 0.1, flip); }
  vec3 c = mix(mix(ground, ink(0.55), 0.16), ground * 0.4, smoothstep(lake, 0.45, q.y)) + stars(q, 0.36) * smoothstep(lake + 0.05, 0.2, q.y);
  for (float i = 0.0; i < 4.0; i++) {
    float t = time * (0.10 + 0.02 * i) + i * 2.1, x = q.x * (1.0 + 0.16 * i) + 0.11 * sin(q.x * 2.6 + t) , y0 = -0.07 + 0.085 * i + 0.075 * sin(x * 3.1 + t * 1.3 + i) + 0.03 * sin(x * 8.3 - t * 1.9), k = abs(fract(x * 0.42 + 0.13 * i + 0.5) * 2.0 - 1.0);
    float v = then(0.02 + 0.86 * k, i * 5.0), fall = q.y - y0, ray = 0.62 + 0.38 * noise(x * 46.0 + t * 3.0 + i * 9.0) * (0.6 + 0.8 * noise(x * 130.0 - t * 5.0));
    float up = smoothstep(-0.012, 0.018, fall) * exp(-max(fall, 0.0) / (0.045 + 0.23 * v));
    vec3 dye = mix(ink(0.02 + i * 0.09 + x * 0.05), ink(0.55 + i * 0.09), smoothstep(0.0, 0.26, fall));
    c += dye * up * ray * (0.09 + 0.88 * v) * (0.95 - 0.12 * i);
    c += mix(dye, vec3(1.0), 0.3) * exp(-abs(fall - 0.006) * 170.0) * v * 0.26;
  }
  // горы и ели на берегу
  float far = lake + 0.055 + 0.10 * noise(q.x * 3.4 + 11.0) + 0.035 * noise(q.x * 11.0), close = lake + 0.006 + 0.020 * noise(q.x * 6.0 + 4.0);
  c = mix(c, mix(ground * 0.55, ink(0.02), 0.07 + 0.12 * power.w), smoothstep(px, -px, q.y - far));
  float cell = q.x * 42.0, fi = floor(cell), ff = abs(fract(cell) - 0.5), tall = 0.018 + 0.045 * hash(vec2(fi, 2.0)), tree = (q.y - close) / tall;
  float wide = 0.5 * (1.0 - tree) * (0.55 + 0.45 * abs(fract(tree * 4.0) - 0.0));
  c = mix(c, ground * 0.22, max(smoothstep(px, -px, q.y - close), step(0.0, tree) * smoothstep(0.05, -0.03, ff - wide * 0.9) * step(tree, 1.0)));
  if (p.y < lake) c = c * (0.66 - 0.5 * smoothstep(0.0, 0.42, flip)) + ink(0.05) * exp(-flip * 70.0) * 0.05;
  return c + ink(0.02) * beat * 0.02;
}`);

const cubes = wrap(`
vec3 scene(vec2 p) {
  float side = min(size.x / unit * 0.5 - 0.03, 0.86), base = -0.27, wide = side * 2.0, n = floor(clamp(wide / 0.052, 16.0, 32.0)), w = wide / n;
  vec3 c = mix(ground * 0.9, ground * 0.45, smoothstep(-0.4, 0.6, p.y)) + ink(0.1) * exp(-abs(p.y - base) * 5.0) * (0.05 + 0.20 * power.x) + ink(0.55) * exp(-length(p * vec2(0.7, 1.0) - vec2(0.0, 0.2)) * 3.0) * 0.10 * (0.4 + power.w);
  float flip = p.y < base ? 1.0 : 0.0, y = flip > 0.5 ? base - p.y - 0.006 : p.y - base, x = p.x + side;
  if (x < 0.0 || x > wide || y < 0.0) return c;
  float id = floor(x / w), row = 0.62 / 22.0, k = (id + 0.5) / n, v = band(0.02 + 0.93 * k), top = peak(0.02 + 0.93 * k), level = floor(y / row), at = (level + 0.5) / 22.0;
  vec2 f = vec2(mod(x, w) - w * 0.5, mod(y, row) - row * 0.5), b = vec2(w * 0.40, row * 0.36), e = abs(f) - b + 0.0045;
  float d = length(max(e, 0.0)) + min(max(e.x, e.y), 0.0) - 0.0045, tile = smoothstep(px, -px, d);
  if (level > 21.0) return c;
  float on = smoothstep(0.0, 0.045, v - at + 0.022), cap = step(abs(level - floor(clamp(top, 0.0, 0.98) * 22.0)), 0.1) * step(0.03, top);
  vec3 dye = ink(0.02 + at * 0.56), dark = mix(ground, vec3(1.0), 0.05);
  vec3 q = dark * tile * 0.9 + dye * tile * on * (0.82 + 0.5 * beat * at + 0.22 * (1.0 - clamp(length(f) / w, 0.0, 1.0))) + mix(dye, vec3(1.0), 0.55) * tile * cap;
  q += dye * on * exp(-max(d, 0.0) * 170.0) * 0.16;
  return c + q * (flip > 0.5 ? 0.30 * exp(-y * 7.0) : 1.0);
}`);

/** Картина из точек: шар, на котором частоты поднимают горы. */
export const SPHERE_V = `${BASE}uniform float count;
out vec3 dye;
void main() {
  px = 1.0 / unit;
  float i = float(gl_VertexID), n = count * 0.78, big = unit;
  vec3 v;
  float h, r;
  if (i < n) {
    float y = 1.0 - 2.0 * (i + 0.5) / n, a = i * 2.39996323, w = sqrt(1.0 - y * y);
    v = vec3(cos(a) * w, y, sin(a) * w);
    float around = abs(fract(a / (2.0 * PI)) * 2.0 - 1.0);
    h = then(0.03 + 0.9 * abs(y + 0.16 * sin(v.x * 3.0 + ride * 0.5)), around * 30.0);
    r = 0.225 + 0.022 * power.x + 0.012 * beat + 0.155 * h * h + 0.008 * sin(v.x * 7.0 + time);
    dye = mix(ink(0.05 + 0.42 * abs(y) + time * 0.01), vec3(1.0), h * h * 0.35) * (0.16 + 1.05 * h);
  } else {
    // кольцо пыли вокруг
    float k = i - n, q = hash(vec2(k, 1.7)), a = hash(vec2(k * 1.3, 4.1)) * 2.0 * PI + ride * (0.16 + 0.30 * (1.0 - q));
    v = vec3(cos(a), (hash(vec2(k, 9.2)) - 0.5) * 0.09 * (0.4 + q), sin(a));
    h = then(0.35 + 0.55 * q, 4.0 + q * 24.0);
    r = 0.40 + 0.30 * q + 0.03 * h;
    dye = ink(0.55 + 0.35 * q + time * 0.01) * (0.10 + 0.95 * h);
  }
  v *= r;
  v.xz *= spin(ride * 0.22);
  v.yz *= spin(0.42 + 0.12 * sin(ride * 0.17));
  float deep = 1.0 / (1.35 - v.z);
  vec2 at = (v.xy * deep * 1.3 * unit + middle) / size;
  gl_Position = vec4(at * 2.0 - 1.0, 0.0, 1.0);
  dye *= smoothstep(-0.55, 0.45, v.z) * 1.25 + 0.10;
  gl_PointSize = max(1.0, unit * (0.0036 + 0.0056 * h) * deep * 1.5);
}`;
export const SPHERE_F = `#version 300 es
precision highp float;
in vec3 dye;
out vec4 color;
void main() { float d = length(gl_PointCoord - 0.5); color = vec4(dye * smoothstep(0.5, 0.12, d), 1.0); }`;
const space = wrap(`vec3 scene(vec2 p) { float r = length(p); return ground * (0.95 - 0.5 * smoothstep(0.0, 1.0, r)) + ink(0.05 + time * 0.01) * exp(-r * 4.2) * (0.07 + 0.32 * power.x * power.x + 0.10 * beat) + stars(p * spin(ride * 0.02), 0.18) * 0.5 * smoothstep(0.2, 0.5, r); }`);

export const SCENES = {
  ring: { name: 'Кольцо', code: ring }, city: { name: 'Город', code: city }, hills: { name: 'Горы', code: hills }, silk: { name: 'Шёлк', code: silk }, sphere: { name: 'Шар', code: space, points: 15000 },
  echo: { name: 'Эхо', code: echo, trail: true }, tunnel: { name: 'Туннель', code: tunnel }, aurora: { name: 'Сияние', code: aurora }, cubes: { name: 'Кубики', code: cubes },
};

/** Свечение вокруг ярких мест: картинка уменьшается и размывается. */
export const SHRINK = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D from;
uniform vec2 px;
void main() { vec3 c = vec3(0.0); for (float y = -1.0; y < 2.0; y += 2.0) for (float x = -1.0; x < 2.0; x += 2.0) c += texture(from, uv + vec2(x, y) * px).rgb; c *= 0.25; float l = max(c.r, max(c.g, c.b)); color = vec4(c * smoothstep(0.22, 0.85, l), 1.0); }`;
export const BLUR = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D from;
uniform vec2 way;
void main() { vec3 c = texture(from, uv).rgb * 0.227; c += (texture(from, uv + way * 1.385).rgb + texture(from, uv - way * 1.385).rgb) * 0.316 + (texture(from, uv + way * 3.231).rgb + texture(from, uv - way * 3.231).rgb) * 0.0703; color = vec4(c, 1.0); }`;
export const FINAL = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D from, soft, wide, old;
uniform float bloom, swap, beat, time;
float rnd(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
void main() {
  vec2 q = uv - 0.5;
  vec2 split = q * beat * 0.0045;
  vec3 c = vec3(texture(from, uv + split).r, texture(from, uv).g, texture(from, uv - split).b);
  c += (texture(soft, uv).rgb * 0.75 + texture(wide, uv).rgb * 0.95) * bloom;
  if (swap < 1.0) c = mix(texture(old, 0.5 + q * (1.0 - 0.12 * swap)).rgb, c, smoothstep(0.0, 1.0, swap));
  c *= 1.0 - 0.42 * dot(q, q);
  c = c / (1.0 + max(max(c.r, c.g), c.b) * 0.10) * 1.10;
  color = vec4(c + (rnd(uv + fract(time)) - 0.5) / 160.0, 1.0);
}`;
