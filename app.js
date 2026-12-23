import { $, load, store, toast, icons, icon, calm, pickFile, esc } from './kit.js';
import { group, slider, choice, cards, palettes, toggle, button, row, note, onFrame, quiet, film, isFilming, png, fail, fullscreen } from './studio.js';
import { PALETTES, isDark } from './palettes.js';
import { createAnalysis, pretend } from './analysis.js';
import { createRenderer } from './render.js';
import { createPlayer } from './player.js';
import { SCENES } from './scenes.js';

const KEY = 'puls', canvas = $('canvas'), view = $('.view'), bar = $('.play'), names = Object.keys(SCENES), dark = PALETTES.filter((p) => isDark(p.ground));
const state = { scene: 'ring', palette: 0, feel: 100, bloom: 70, auto: true, ...load(KEY, {}) };
if (!SCENES[state.scene]) state.scene = 'ring';
if (!dark[state.palette]) state.palette = 0;
const save = () => { clearTimeout(save.t); save.t = setTimeout(() => store(KEY, state), 300); };
const render = createRenderer(canvas), sound = createAnalysis();
if (!render) fail('Картинка не запустилась', 'Этому браузеру не хватает WebGL2. Обновите его или откройте страницу в другом.');

// --- проигрыватель ---
const player = createPlayer({ change: paint, problem: (text) => toast(text) }), { audio } = player, seek = $('input', bar);
const clock = (s) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00');
let shown = null, listed = '', lock = null, held = false;
function paint() {
  const song = player.current, live = player.live, on = player.playing;
  $('strong', bar).textContent = live ? (live === 'mic' ? 'Микрофон' : 'Звук вкладки') : song?.title || 'Очередь пуста';
  $('.who', bar).textContent = live ? 'Картинка слушает вместе с вами' : song?.artist || 'Без подписи';
  bar.classList.toggle('live', !!live);
  const b = $('#play');
  b.innerHTML = icon(on ? (live ? 'stop' : 'pause') : 'play', 30);
  b.setAttribute('aria-label', on ? (live ? 'Перестать слушать' : 'Пауза') : 'Играть');
  if (song !== shown) {
    shown = song;
    sound.reset();
    render?.setArt(song?.cover || null);
    const pic = $('.pic', bar);
    pic.style.backgroundImage = song?.coverUrl ? `url("${song.coverUrl}")` : '';
    pic.classList.toggle('full', !!song?.coverUrl);
    if (navigator.mediaSession && song) navigator.mediaSession.metadata = new MediaMetadata({ title: song.title, artist: song.artist, artwork: song.coverUrl ? [{ src: song.coverUrl }] : [] });
  }
  if (navigator.mediaSession) navigator.mediaSession.playbackState = on ? 'playing' : 'paused';
  const key = player.queue.map((s) => s.id).join() + song?.id + on + live;
  if (key !== listed) { listed = key; paintQueue(); }
  if (on) hint(false);
  // пока играет музыка, экран не гаснет
  if (on && !lock && navigator.wakeLock && !document.hidden) { lock = navigator.wakeLock.request('screen').catch(() => null); lock.then((l) => l?.addEventListener('release', () => { lock = null; })); } else if (!on && lock) { lock.then((l) => l?.release()); lock = null; }
}
const list = document.createElement('ol');
list.className = 'queue';
list.setAttribute('aria-label', 'Очередь');
function paintQueue() {
  list.innerHTML = player.queue.map((s) => `<li class="${s === player.current && !player.live ? 'on' : ''}"><button type="button" class="pickup" data-id="${s.id}"><b>${esc(s.title)}</b><span>${esc(s.artist || 'Без подписи')}</span></button><button type="button" class="ib" data-off="${s.id}" aria-label="Убрать «${esc(s.title)}»">${icon('close', 20)}</button></li>`).join('');
}
list.onclick = (e) => { const a = e.target.closest('[data-id]'), b = e.target.closest('[data-off]'); if (a) player.current?.id === a.dataset.id && player.playing && !player.live ? player.pause() : player.play(a.dataset.id); if (b) player.remove(b.dataset.off); };
$('#play').onclick = () => (player.playing ? player.pause() : player.play());
$('#prev').onclick = () => (audio.currentTime > 4 ? (audio.currentTime = 0) : player.step(-1));
$('#next').onclick = () => player.step(1);
seek.oninput = () => { held = true; $('.now', bar).textContent = clock((seek.value / 1000) * audio.duration); seek.style.setProperty('--p', `${seek.value / 10}%`); };
seek.onchange = () => { if (audio.duration) audio.currentTime = (seek.value / 1000) * audio.duration; held = false; };
if (navigator.mediaSession) for (const [k, run] of Object.entries({ play: () => player.play(), pause: () => player.pause(), previoustrack: () => player.step(-1), nexttrack: () => player.step(1), seekto: (d) => { audio.currentTime = d.seekTime; } })) try { navigator.mediaSession.setActionHandler(k, run); } catch { /* не все браузеры знают все кнопки */ }

async function open() { const files = await pickFile('audio/*,.mp3,.m4a,.flac,.ogg,.opus,.wav', true); if (files?.length) add(files); }
async function add(files) { const n = await player.add([...files]); if (!n) toast('Это не музыка: подойдут MP3, M4A, FLAC, OGG, WAV'); }
async function listen(kind) {
  if (player.live === kind) return player.pause();
  try { await player.listen(kind); toast(kind === 'mic' ? 'Включите музыку рядом с телефоном' : 'Слушаю звук вкладки'); } catch (e) { if (e.name === 'NotAllowedError') toast(kind === 'mic' ? 'Нет доступа к микрофону. Разрешите его в настройках страницы' : 'Доступ не дали'); else toast(e.name === 'NotFoundError' ? 'Микрофон не найден' : e.message); }
}
addEventListener('dragover', (e) => { e.preventDefault(); $('.drop').classList.add('on'); });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) $('.drop').classList.remove('on'); });
addEventListener('drop', (e) => { e.preventDefault(); $('.drop').classList.remove('on'); if (e.dataTransfer.files.length) add(e.dataTransfer.files); });

// --- настройки ---
const ui = {}, tab = navigator.mediaDevices?.getDisplayMedia && matchMedia('(pointer:fine)').matches;
group('Музыка', 'music', row(button('Открыть файлы', 'plus', open, 'main'), button('Микрофон', 'mic', () => listen('mic')), ...(tab ? [button('Звук вкладки', 'screen', () => listen('tab'))] : [])), list, note('Файлы никуда не отправляются: музыка играет прямо в браузере.'));
group('Картина', 'image',
  ui.scene = cards('', Object.fromEntries(names.map((k) => [k, SCENES[k].name])), { value: state.scene, on: (k) => { state.scene = k; turn = 0; save(); } }),
  toggle('Менять сами', { value: state.auto, note: 'Новая картина каждые восемь тактов', on: (v) => { state.auto = v; turn = 0; save(); } }));
group('Цвет', 'palette',
  ui.palette = palettes('Палитра', dark, { value: state.palette, on: (v) => { state.palette = v; save(); } }),
  slider('Чувствительность', { min: 40, max: 200, step: 5, value: state.feel, text: (v) => `${v}%`, on: (v) => { state.feel = v; save(); } }),
  slider('Свечение', { max: 150, step: 5, value: state.bloom, text: (v) => (v ? `${v}%` : 'нет'), on: (v) => { state.bloom = v; save(); } }));
ui.scene.pictures(names.map((k) => `pictures/${k}.webp`));
let long = 15;
group('Сохранить', 'download',
  choice('Видео со звуком', { 10: '10 секунд', 15: '15 секунд', 30: '30 секунд', 60: 'Минута' }, { value: long, on: (v) => { long = +v; } }),
  row(button('Снять видео', 'video', () => { if (!player.playing) player.play(); film(canvas, name(), { seconds: long, audio: player.stream() }); }, 'main'), button('Картинка', 'image', () => picture()), button('Обои 4K', 'screen', () => picture(3840, 2160))));

const name = () => `puls-${state.scene}`;
const look = () => ({ palette: dark[state.palette], bloom: state.bloom / 100, middle: [spot.x, canvas.height - spot.y], unit: spot.unit });
async function picture(w, h) {
  const k = 2800 / Math.max(canvas.width, canvas.height), W = w || Math.round(canvas.width * k), H = h || Math.round(canvas.height * k), out = render.picture(state.scene, W, H, { ...look(), middle: [W / 2, H / 2], unit: Math.min(W, H) * (W > H ? 0.96 : 1) });
  if (!out) return toast('Не хватило памяти на картинку');
  await png(out, `${name()}.png`);
}
function change(k = 1, color = false) {
  const i = names.indexOf(state.scene);
  state.scene = names[(i + k + names.length) % names.length];
  if (color) { state.palette = (state.palette + 1 + Math.floor(Math.random() * (dark.length - 1))) % dark.length; ui.palette.set(state.palette); }
  ui.scene.set(state.scene);
  turn = 0;
  save();
}
function hint(on) { $('.hint').classList.toggle('on', on); }
$('#dice').onclick = () => change(1 + Math.floor(Math.random() * (names.length - 1)), true);
$('#wide').onclick = fullscreen;
$('#full').onclick = () => quiet(true);

// касание прячет и возвращает кнопки, взмах меняет картину
let hand = null;
canvas.addEventListener('pointerdown', (e) => { hand = { x: e.clientX, y: e.clientY, at: performance.now(), open: !!$('.group.on') && getComputedStyle($('.tabs')).display !== 'none' }; });
canvas.addEventListener('pointerup', (e) => { if (!hand) return; const dx = e.clientX - hand.x, dy = e.clientY - hand.y, fast = performance.now() - hand.at < 600; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5 && fast) change(dx < 0 ? 1 : -1); else if (Math.hypot(dx, dy) < 10 && fast && !hand.open) quiet(!document.body.classList.contains('quiet')); hand = null; });
addEventListener('keydown', (e) => {
  if (e.target.closest?.('input:not([type=range]),textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
  const run = { Space: () => $('#play').click(), ArrowRight: () => { audio.currentTime += 5; }, ArrowLeft: () => { audio.currentTime -= 5; }, KeyN: () => player.step(1), KeyP: () => player.step(-1), KeyS: () => change(1), KeyG: () => $('#dice').click(), KeyF: fullscreen, KeyH: () => quiet(!document.body.classList.contains('quiet')), KeyO: open, KeyM: () => listen('mic'), Escape: () => quiet(false) }[e.code];
  if (!run || (e.target.closest?.('input,button') && ['Space', 'ArrowLeft', 'ArrowRight'].includes(e.code))) return;
  e.preventDefault();
  if (!e.repeat || e.code.startsWith('Arrow')) run();
});
icons();

let last = performance.now(), slow = 0, pace = 0.016, limit = 1.5, turn = 0, beats = 0, spot = null, clockAt = '';
const calmWave = new Float32Array(512);
onFrame((a) => view.style.setProperty('--low', `${a.bottom}px`));
function place(dt) {
  const box = canvas.getBoundingClientRect(), k = canvas.width / box.width, hidden = document.body.classList.contains('quiet'), top = hidden ? 0 : 56, low = hidden ? box.height : bar.getBoundingClientRect().top - box.top;
  const w = box.width, h = Math.max(120, low - top), want = { x: (w / 2) * k, y: (top + h / 2) * k, unit: Math.min(w * (w > h ? 1 : 1.04), h * 0.97) * k };
  if (!spot || calm || Math.abs(spot.k - k) > 0.001) spot = { ...want, k }; else for (const q in want) spot[q] += (want[q] - spot[q]) * Math.min(1, dt * 7);
}
function tick(now) {
  requestAnimationFrame(tick);
  const raw = (now - last) / 1000, dt = Math.min(0.1, raw);
  last = now;
  if (document.hidden) return;
  // слабому телефону хватит меньшего числа точек
  slow = raw < 0.2 ? slow * 0.98 + (raw > 0.026 ? 0.02 : 0) : slow;
  pace += (Math.min(0.2, raw) - pace) * 0.03;
  if (slow > 0.75 && limit > 0.75 && !isFilming()) { limit = Math.max(0.75, limit - 0.25); slow = 0; }
  render.fit(limit);
  place(dt);
  const heard = player.playing ? player.read() : null;
  if (heard) sound.push(heard.db, heard.rate, dt, state.feel / 100);
  else { sound.take(pretend(now / 1000, calm ? 0.12 : 0.34), dt); for (let i = 0; i < 512; i++) calmWave[i] = 0.16 * Math.sin((i / 512) * Math.PI * 10) * Math.sin((i / 512) * Math.PI) * Math.sin(now / 900 + i * 0.01); }
  render.push(calm ? { ...sound, beat: 0, snap: 0 } : sound, heard ? heard.wave : calmWave, dt);
  // новая картина приходит вместе с ударом
  if (heard) { turn += dt; if (state.auto && turn > 14 && (sound.beats !== beats || turn > 24)) change(1 + Math.floor(Math.random() * (names.length - 1))); }
  beats = sound.beats;
  render.draw(state.scene, look(), dt);
  if (!held && audio.duration) { const v = Math.round((audio.currentTime / audio.duration) * 1000); if (+seek.value !== v) { seek.value = v; seek.style.setProperty('--p', `${v / 10}%`); } }
  const tempo = pace < 0.045 ? sound.tempo : 0; // при редких кадрах темп считается неточно
  const t = audio.duration ? `${clock(audio.currentTime)}|${clock(audio.duration)}|${tempo}` : '';
  if (t !== clockAt && !held) { clockAt = t; $('.now', bar).textContent = clock(audio.currentTime); $('.end', bar).textContent = audio.duration ? clock(audio.duration) : ''; $('.bpm', bar).textContent = player.playing && tempo ? `${tempo} уд/мин` : ''; }
}
paint();
if (render) {
  requestAnimationFrame(tick);
  hint(true);
  setTimeout(() => render.warm(), 600);
}
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); location.reload(); });
