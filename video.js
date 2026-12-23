// Запись холста в видео прямо в браузере, при желании со звуком.
const KINDS = ['video/mp4;codecs=avc1.4D0028,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
export const kind = () => (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream ? '' : KINDS.find((k) => MediaRecorder.isTypeSupported(k)) || '');

/** Пишет seconds секунд. tick(доля) вызывается по ходу, signal прерывает раньше: снятое сохраняется. */
export function record(canvas, { seconds = 6, audio, fps = 60, bits = 12e6, tick = () => {}, signal } = {}) {
  return new Promise((done, fail) => {
    const mime = kind();
    if (!mime) return fail(new Error('Этот браузер не умеет записывать видео'));
    const stream = canvas.captureStream(fps);
    audio?.getAudioTracks().forEach((t) => stream.addTrack(t));
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: bits }), parts = [], started = performance.now();
    rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
    rec.onerror = (e) => fail(e.error || new Error('Запись прервалась'));
    rec.onstop = () => {
      clearInterval(timer);
      stream.getVideoTracks().forEach((t) => t.stop());
      const blob = new Blob(parts, { type: mime.split(';')[0] });
      blob.size ? done({ blob, ext: mime.includes('mp4') ? 'mp4' : 'webm' }) : fail(new Error('Видео получилось пустым'));
    };
    const stop = () => rec.state !== 'inactive' && rec.stop();
    const timer = setInterval(() => {
      const k = (performance.now() - started) / 1000 / seconds;
      tick(Math.min(1, k));
      if (k >= 1) stop();
    }, 50);
    signal?.addEventListener('abort', stop);
    rec.start(500);
  });
}
