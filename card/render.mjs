// Renderiza la tarjeta animada a MP4 (loop de 6 s, 30 fps, 540x960) cuadro a cuadro.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export async function renderVideo(cardData, outFile, { fps = 30, seconds = 6 } = {}) {
  const html = 'file:///' + path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'card.html').replace(/\\/g, '/');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 1 });
  await page.goto(html);
  await page.evaluate((d) => window.__build(d), cardData);
  await page.evaluate(() => document.fonts.ready);

  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-i', '-',
    '-an', '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-crf', '20', '-movflags', '+faststart', outFile]);
  let err = ''; ff.stderr.on('data', (b) => (err += b));
  const done = new Promise((res, rej) => ff.on('close', (c) => (c === 0 ? res() : rej(new Error('ffmpeg: ' + err)))));

  const total = fps * seconds;
  for (let i = 0; i < total; i++) {
    await page.evaluate((ms) => window.__seek(ms), (i / fps) * 1000);
    const png = await page.screenshot({ type: 'png' });
    if (!ff.stdin.write(png)) await new Promise((r) => ff.stdin.once('drain', r));
  }
  ff.stdin.end();
  await done;
  await browser.close();
}
