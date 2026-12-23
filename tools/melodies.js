// node tools/melodies.js — сыграть три мелодии заново и сложить в папку melodies. Нужен ffmpeg.
import { execFileSync } from 'node:child_process';
import { DEMOS } from './score.js';
import { render, wav } from './synth.js';

for (const key of process.argv[2] ? [process.argv[2]] : Object.keys(DEMOS)) {
  const file = new URL(`../melodies/${key}.m4a`, import.meta.url).pathname;
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', 'pipe:0', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', '-metadata', `title=${DEMOS[key].name}`, file], { input: Buffer.from(wav(render(key))) });
  console.log(file);
}
