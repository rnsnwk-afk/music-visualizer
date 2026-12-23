// Проигрыватель: очередь песен, микрофон, звук соседней вкладки и всё, что нужно картинке.
import { tags } from './tags.js';
import { uid } from './kit.js';

export const demos = [['neon', 'Неон'], ['dawn', 'Рассвет'], ['chase', 'Погоня']].map(([key, title]) => ({ id: `demo-${key}`, demo: true, file: `melodies/${key}.m4a`, title, artist: 'Встроенная', cover: null }));

/** Начало файла, где лежат подписи: у MP3 размер записан в заголовке. */
async function headOf(file) {
  const first = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const size = first[0] === 73 && first[1] === 68 && first[2] === 51 ? 10 + ((first[6] << 21) | (first[7] << 14) | (first[8] << 7) | first[9]) : first[4] === 102 && first[5] === 116 ? 64e6 : 6e6;
  return new Uint8Array(await file.slice(0, Math.min(file.size, size, 64e6)).arrayBuffer());
}

export function createPlayer({ change, problem }) {
  const audio = new Audio(), db = new Float32Array(1024), wave = new Float32Array(2048), out = new Float32Array(512);
  let ctx = null, meter = null, delay = null, tap = null, live = null, liveNode = null, current = null, queue = [...demos];
  audio.preload = 'auto';
  function wake() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      meter = ctx.createAnalyser();
      meter.fftSize = 2048;
      meter.smoothingTimeConstant = 0;
      // звук в колонках отстаёт от расчёта, поэтому картинка ждёт его
      delay = ctx.createDelay(1);
      delay.connect(meter);
      tap = ctx.createMediaStreamDestination();
      const source = ctx.createMediaElementSource(audio);
      source.connect(ctx.destination);
      source.connect(delay);
      source.connect(tap);
    }
    if (ctx.state !== 'running') ctx.resume();
    delay.delayTime.value = Math.min(0.9, ctx.outputLatency || 0);
    return ctx;
  }
  const find = (id) => queue.findIndex((s) => s.id === id);
  function mute() { live?.getTracks().forEach((t) => t.stop()); liveNode?.disconnect(); live = liveNode = null; }
  async function play(id = current?.id || queue[0]?.id) {
    const song = queue[find(id)];
    if (!song) return;
    wake();
    mute();
    if (song !== current || !audio.src) {
      current = song;
      audio.pause();
      change();
      // мелодия скачивается целиком: так её можно перематывать на любом сервере
      if (!song.url) song.url = await fetch(song.file).then((r) => r.blob()).then((b) => URL.createObjectURL(b)).catch(() => song.file);
      if (current !== song) return;
      audio.src = song.url;
    }
    try { await audio.play(); } catch (e) { if (e.name !== 'AbortError') problem(e.name === 'NotAllowedError' ? 'Браузер ждёт касания: нажмите ещё раз' : `Не получилось открыть «${song.title}»: такой формат браузер не играет`); }
    change();
  }
  const step = (k) => { if (!queue.length) return; const i = find(current?.id); play(queue[(i + k + queue.length) % queue.length].id); };
  audio.addEventListener('ended', () => { if (queue.length === 1) { audio.currentTime = 0; audio.play(); } else step(1); });
  for (const e of ['play', 'pause', 'durationchange']) audio.addEventListener(e, () => change());

  async function listen(kind) {
    wake();
    const stream = kind === 'mic'
      ? await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } })
      : await navigator.mediaDevices.getDisplayMedia({ video: true, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    if (!stream.getAudioTracks().length) { stream.getTracks().forEach((t) => t.stop()); throw new Error('Поставьте галочку «Поделиться звуком» в окне выбора'); }
    audio.pause();
    mute();
    live = stream;
    live.kind = kind;
    liveNode = ctx.createMediaStreamSource(stream);
    liveNode.connect(meter);
    liveNode.connect(tap);
    stream.getAudioTracks()[0].addEventListener('ended', () => { if (live === stream) { mute(); change(); } });
    change();
  }

  return {
    audio, play, step, listen, wake,
    get queue() { return queue; }, get current() { return current || queue[0]; }, get live() { return live?.kind || ''; },
    get playing() { return !!live || (!audio.paused && !audio.ended); },
    pause() { mute(); audio.pause(); change(); },
    /** Файлы встают в начало очереди, первый сразу играет. */
    async add(files) {
      const list = [];
      for (const file of files) {
        if (!/^(audio|video)\//.test(file.type) && !/\.(mp3|m4a|aac|ogg|oga|opus|wav|flac|weba|webm|mp4)$/i.test(file.name)) continue;
        const t = tags(await headOf(file), file.name), song = { id: uid(), title: t.title, artist: t.artist, url: URL.createObjectURL(file), cover: null };
        if (t.cover) try { song.cover = await createImageBitmap(new Blob([t.cover.data], { type: t.cover.mime }), { resizeWidth: 512, resizeHeight: 512, resizeQuality: 'high' }); song.coverUrl = URL.createObjectURL(new Blob([t.cover.data], { type: t.cover.mime })); } catch { /* битая обложка не мешает музыке */ }
        list.push(song);
      }
      queue = [...list, ...queue];
      if (list.length) await play(list[0].id); else change();
      return list.length;
    },
    remove(id) {
      const i = find(id), song = queue[i];
      if (!song) return;
      const was = current === song;
      queue = queue.filter((s) => s !== song);
      if (was) { const go = !audio.paused; current = null; audio.pause(); audio.removeAttribute('src'); if (go && queue.length) play(queue[Math.min(i, queue.length - 1)].id); }
      if (song.url && !song.demo) URL.revokeObjectURL(song.url);
      if (song.coverUrl) URL.revokeObjectURL(song.coverUrl);
      change();
    },
    /** Спектр и волна прямо сейчас. */
    read() {
      if (!meter) return null;
      if (delay && ctx.outputLatency) delay.delayTime.value = Math.min(0.9, ctx.outputLatency);
      meter.getFloatFrequencyData(db);
      meter.getFloatTimeDomainData(wave);
      // волна начинается с перехода через ноль, иначе она дрожит
      let from = 0;
      for (let i = 1; i < 1024; i++) if (wave[i - 1] <= 0 && wave[i] > 0) { from = i; break; }
      let top = 0.05;
      for (let i = 0; i < 1024; i++) top = Math.max(top, Math.abs(wave[from + i]));
      const k = Math.min(1, 0.75 / top) * (top > 0.06 ? 1 : top / 0.06);
      for (let i = 0; i < 512; i++) out[i] = wave[from + i * 2] * k * Math.min(1, i / 24, (511 - i) / 24);
      return { db, rate: ctx.sampleRate, wave: out };
    },
    stream() { wake(); return tap.stream; },
  };
}
