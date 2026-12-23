// Название, исполнитель и обложка из самого файла: MP3, FLAC и M4A.
const latin = new TextDecoder('windows-1252'), russian = new TextDecoder('windows-1251'), utf8 = new TextDecoder();
/** Старые русские файлы хранят имена в кодировке Windows и выдают себя за латиницу. */
function plain(bytes) { let odd = 0; for (const b of bytes) if (b >= 0xc0 || b === 0xa8 || b === 0xb8) odd++; return (odd > bytes.length * 0.35 ? russian : latin).decode(bytes); }
function text(bytes) {
  const body = bytes.subarray(1), kind = bytes[0];
  const s = kind === 3 ? utf8.decode(body) : kind === 1 ? new TextDecoder(body[0] === 0xfe ? 'utf-16be' : 'utf-16le').decode(body) : kind === 2 ? new TextDecoder('utf-16be').decode(body) : plain(body);
  return s.replace(/^\ufeff/, '').split('\0')[0].trim();
}
const word = (b, i) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0, name4 = (b, i, n = 4) => String.fromCharCode(...b.subarray(i, i + n));

function id3(b) {
  const out = {}, version = b[3], soft = (i) => (b[i] << 21) | (b[i + 1] << 14) | (b[i + 2] << 7) | b[i + 3], end = Math.min(b.length, 10 + soft(6)), short = version === 2, head = short ? 6 : 10;
  let at = 10;
  if (b[5] & 0x40 && !short) at += version === 4 ? soft(10) : word(b, 10) + 4;
  while (at + head < end) {
    const id = name4(b, at, short ? 3 : 4), size = short ? (b[at + 3] << 16) | (b[at + 4] << 8) | b[at + 5] : version === 4 ? soft(at + 4) : word(b, at + 4);
    if (!/^[A-Z0-9]+$/.test(id) || size <= 0) break;
    const body = b.subarray(at + head, Math.min(end, at + head + size));
    if (id === 'TIT2' || id === 'TT2') out.title = text(body);
    else if (id === 'TPE1' || id === 'TP1') out.artist = text(body);
    else if ((id === 'APIC' || id === 'PIC') && !out.cover) {
      const zero = short ? 4 : body.indexOf(0, 1), mime = short ? (name4(body, 1, 3) === 'PNG' ? 'image/png' : 'image/jpeg') : latin.decode(body.subarray(1, zero)), wide = body[0] === 1 || body[0] === 2;
      let i = zero + (short ? 1 : 2);
      while (i < body.length && (body[i] || (wide && body[i + 1]))) i += wide ? 2 : 1;
      const data = body.slice(i + (wide ? 2 : 1));
      if (data.length > 100) out.cover = { mime: /^image\//.test(mime) ? mime : 'image/jpeg', data };
    }
    at += head + size;
  }
  return out;
}
function flac(b) {
  const out = {}, little = (i) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;
  for (let at = 4, last = false; !last && at + 4 <= b.length;) {
    last = !!(b[at] & 0x80);
    const kind = b[at] & 0x7f, size = (b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3], from = at + 4;
    if (kind === 4) {
      let i = from + 4 + little(from), n = little(i);
      for (i += 4; n-- > 0 && i + 4 <= Math.min(b.length, from + size);) { const long = little(i), line = utf8.decode(b.subarray(i + 4, i + 4 + long)), cut = line.indexOf('='), key = line.slice(0, cut).toUpperCase(); if (key === 'TITLE') out.title ??= line.slice(cut + 1).trim(); if (key === 'ARTIST') out.artist ??= line.slice(cut + 1).trim(); i += 4 + long; }
    } else if (kind === 6 && !out.cover) {
      const mimeSize = word(b, from + 4), mime = latin.decode(b.subarray(from + 8, from + 8 + mimeSize)); let i = from + 8 + mimeSize; i += 4 + word(b, i) + 16;
      const data = b.slice(i + 4, i + 4 + word(b, i));
      if (data.length > 100) out.cover = { mime, data };
    }
    at = from + size;
  }
  return out;
}
function m4a(b) {
  const out = {}, deep = { moov: 0, udta: 0, meta: 4, ilst: 0 };
  const walk = (from, to, key) => {
    for (let at = from; at + 8 <= to;) {
      const size = word(b, at), id = name4(b, at + 4), end = at + size;
      if (size < 8 || end > to) return;
      if (id in deep) walk(at + 8 + deep[id], end);
      else if (['\u00a9nam', '\u00a9ART', 'covr'].includes(id)) walk(at + 8, end, id);
      else if (id === 'data' && key) { const data = b.slice(at + 16, end); if (key === 'covr') out.cover ??= { mime: word(b, at + 8) === 14 ? 'image/png' : 'image/jpeg', data }; else out[key === 'covr' ? 'cover' : key === '\u00a9nam' ? 'title' : 'artist'] = utf8.decode(data).trim(); }
      at = end;
    }
  };
  walk(0, b.length);
  return out;
}
/** «01. Исполнитель - Песня.mp3» → { artist, title } */
export function fromName(file) {
  const clean = file.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/_/g, ' ').replace(/^\s*\d{1,3}\s*[.)-]\s*/, '').replace(/\s+/g, ' ').trim(), [a, ...rest] = clean.split(/\s[-–—]\s/);
  return rest.length ? { artist: a.trim(), title: rest.join(' - ').trim() } : { artist: '', title: clean || 'Без названия' };
}
export function tags(bytes, file = '') {
  let found = {};
  try { found = name4(bytes, 0, 3) === 'ID3' ? id3(bytes) : name4(bytes, 0) === 'fLaC' ? flac(bytes) : name4(bytes, 4) === 'ftyp' ? m4a(bytes) : {}; } catch { /* повреждённые данные: берём имя файла */ }
  const guess = fromName(file);
  return { title: found.title || guess.title, artist: found.artist || (found.title ? '' : guess.artist), cover: found.cover || null };
}
