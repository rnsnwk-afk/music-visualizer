// Панель настроек студии: вкладки, ползунки, переключатели, запись видео.
import { $, $$, icon, toast, give } from './kit.js';
import { record, kind } from './video.js';

const wide = matchMedia('(min-width:900px),(orientation:landscape) and (max-height:520px)');
const view = $('.view'), panel = $('.panel'), tabs = document.createElement('nav');
tabs.className = 'tabs';
tabs.setAttribute('aria-label', 'Настройки');
panel?.append(tabs);
const make = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };

/** Вкладка на телефоне, раздел боковой панели на компьютере. */
export function group(title, picture, ...items) {
  const id = `g${tabs.children.length + 1}`;
  const box = make(`<section class="group" id="${id}" aria-label="${title}"><h2>${title}</h2></section>`);
  const button = make(`<button type="button" aria-expanded="false" aria-controls="${id}">${icon(picture, 24)}${title}</button>`);
  box.append(...items.filter(Boolean));
  button.onclick = () => show(box.classList.contains('on') ? null : id);
  tabs.before(box);
  tabs.append(button);
  return box;
}
export function show(id) {
  $$('.group', panel).forEach((g) => g.classList.toggle('on', g.id === id));
  $$('button', tabs).forEach((b) => b.setAttribute('aria-expanded', b.getAttribute('aria-controls') === id));
  changed();
}

// Часть экрана, которую не закрывает панель: по ней центрируется рисунок
const listeners = [];
export const onFrame = (run) => { listeners.push(run); run(free()); };
export function free() {
  const v = view.getBoundingClientRect(), side = wide.matches, hidden = document.body.classList.contains('quiet');
  const p = panel && !side && !hidden ? v.bottom - panel.getBoundingClientRect().top : 0;
  return { width: v.width, height: v.height, bottom: Math.max(0, p), top: 56 };
}
const changed = () => requestAnimationFrame(() => listeners.forEach((run) => run(free())));
new ResizeObserver(changed).observe(view);
panel && new ResizeObserver(changed).observe(panel);
wide.addEventListener('change', changed);
// касание рисунка прячет открытую вкладку
view.addEventListener('pointerdown', (e) => { if (!wide.matches && e.target.closest('.view') && !e.target.closest('button,a,input,label')) show(null); }, true);

export function quiet(on) { document.body.classList.toggle('quiet', on); changed(); setTimeout(changed, 420); }

export function slider(title, { min = 0, max = 100, step = 1, value, text = String, on }) {
  const box = make(`<label class="rng"><span>${title}<output></output></span><input type="range" min="${min}" max="${max}" step="${step}"></label>`);
  const input = $('input', box), out = $('output', box);
  const paint = () => { out.textContent = text(+input.value); input.style.setProperty('--p', `${((input.value - min) / (max - min)) * 100}%`); };
  box.set = (v) => { input.value = v; paint(); };
  input.oninput = () => { paint(); on(+input.value); };
  box.set(value);
  return box;
}

/** options: {значение: подпись} или [[значение, подпись, значок]] */
export function choice(title, options, { value, on }) {
  const list = Array.isArray(options) ? options : Object.entries(options);
  const box = make(`<div class="pick" role="group" aria-label="${title}">${title ? `<span>${title}</span>` : ''}<div class="chips"></div></div>`), row = $('.chips', box);
  for (const [key, name, picture] of list) {
    const b = make(`<button type="button">${picture ? icon(picture, 20) : ''}${name}</button>`);
    b.onclick = () => { box.set(key); on(key); };
    b.key = String(key);
    row.append(b);
  }
  box.set = (v) => [...row.children].forEach((b) => b.setAttribute('aria-pressed', b.key === String(v)));
  box.set(value);
  return box;
}

/** Палитры: list = [{name, colors}] */
export function palettes(title, list, { value, on }) {
  const box = make(`<div class="pick pals" role="group" aria-label="${title}"><span>${title}</span><div class="chips"></div></div>`), row = $('.chips', box);
  list.forEach((p, i) => {
    const b = make(`<button type="button" aria-label="${p.name}" title="${p.name}">${p.colors.map((c) => `<i style="--c:${c}"></i>`).join('')}</button>`);
    b.onclick = () => { box.set(i); on(i); };
    row.append(b);
  });
  box.set = (v) => [...row.children].forEach((b, i) => b.setAttribute('aria-pressed', i === v));
  box.set(value);
  return box;
}

/** Кружки с цветами. auto — подпись кнопки «без выбора», её значение -1. */
export function dots(title, colors, { value, on, auto }) {
  const box = make(`<div class="pick dots" role="group" aria-label="${title}"><span>${title}</span><div class="chips"></div></div>`), line = $('.chips', box);
  let now = value;
  box.set = (v) => { now = v; [...line.children].forEach((b) => b.setAttribute('aria-pressed', +b.value === v)); };
  box.colors = (list) => {
    line.replaceChildren(...(auto ? [make(`<button type="button" value="-1" class="auto">${auto}</button>`)] : []), ...list.map((c, i) => make(`<button type="button" value="${i}" style="--c:${c}" aria-label="Цвет ${i + 1}"></button>`)));
    $('.auto', line)?.style.setProperty('--mix', [...list, list[0]].join(','));
    [...line.children].forEach((b) => { b.onclick = () => { box.set(+b.value); on(+b.value); }; });
    box.set(now);
  };
  box.colors(colors);
  return box;
}

/** Кнопки с картинками: pictures — список адресов картинок в том же порядке. */
export function cards(title, options, { value, on }) {
  const box = make(`<div class="pick cards" role="group" aria-label="${title}">${title ? `<span>${title}</span>` : ''}<div class="deck"></div></div>`), line = $('.deck', box);
  for (const [key, name] of Object.entries(options)) {
    const b = make(`<button type="button"><img alt="" draggable="false" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"><span>${name}</span></button>`);
    b.key = key;
    b.onclick = () => { box.set(key); on(key); };
    line.append(b);
  }
  box.set = (v) => [...line.children].forEach((b) => b.setAttribute('aria-pressed', b.key === String(v)));
  box.pictures = (list) => list.forEach((src, i) => { $('img', line.children[i]).src = src; });
  box.set(value);
  return box;
}

export function toggle(title, { value, on, note = '' }) {
  const box = make(`<label class="sw"><span>${title}${note ? `<small>${note}</small>` : ''}</span><input type="checkbox" role="switch"></label>`), input = $('input', box);
  box.set = (v) => { input.checked = v; };
  input.onchange = () => on(input.checked);
  box.set(value);
  return box;
}

export function button(title, picture, run, look = '') {
  const b = make(`<button type="button" class="btn ${look}">${picture ? icon(picture) : ''}${title}</button>`);
  b.onclick = run;
  return b;
}
export const row = (...items) => { const box = make('<div class="row"></div>'); box.append(...items); return box; };
export const note = (text) => { const p = make('<p class="note"></p>'); p.textContent = text; return p; };

let filming = false;
/** Снимает видео с холста и отдаёт файл. Сверху показывает, сколько осталось. */
export async function film(canvas, name, { seconds = 6, ...rest } = {}) {
  if (filming) return;
  if (!kind()) return toast('Этот браузер не умеет записывать видео');
  filming = true;
  show(null);
  const stop = new AbortController(), pill = make('<div class="rec" role="status"><span></span><button type="button">Готово</button></div>'), left = $('span', pill);
  $('button', pill).onclick = () => stop.abort();
  view.append(pill);
  const tick = (k) => { const s = Math.ceil(seconds * (1 - k)); left.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  tick(0);
  try {
    const { blob, ext } = await record(canvas, { seconds, tick, signal: stop.signal, ...rest });
    await give(blob, `${name}.${ext}`);
    toast('Видео сохранено');
  } catch (e) { toast(e.message); } finally { pill.remove(); filming = false; }
}
export const isFilming = () => filming;

export function fullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else (document.documentElement.requestFullscreen?.() ?? Promise.reject()).catch(() => toast('Браузер не дал развернуть на весь экран'));
}

/** Сообщение вместо пустого экрана. */
export function fail(title, text) { view.append(make(`<div class="fail" role="alert"><strong>${title}</strong><span>${text}</span></div>`)); }

export async function png(canvas, name) {
  const blob = await new Promise((done) => canvas.toBlob(done, 'image/png'));
  if (!blob) return toast('Не хватило памяти на картинку такого размера');
  await give(blob, name);
  toast('Картинка сохранена');
}
