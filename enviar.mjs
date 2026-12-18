// Envío diario (GitHub Actions): animación MP4 con la tarjeta del clima; si falla el render, manda el texto.
import { readFile } from 'node:fs/promises';
import { fetchWeather, buildMessage, buildCardData, APP_BUTTON } from './src/index.js';
import { renderVideo } from './card/render.mjs';

const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHAT_ID: chats } = process.env;
if (!token || !chats) throw new Error('Faltan TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID');
const api = (m) => `https://api.telegram.org/bot${token}/${m}`;
const now = new Date();
const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Argentina/Buenos_Aires', hour: '2-digit', hour12: false }).format(now));
const data = await fetchWeather();
const ids = chats.split(',').map((s) => s.trim()).filter(Boolean);

let video = null;
try {
  await renderVideo(buildCardData(data, { fromHour: h, now }), 'clima.mp4');
  video = await readFile('clima.mp4');
} catch (e) {
  console.error('Render falló, va texto:', e.message);
}

for (const id of ids) {
  let res;
  if (video) {
    const f = new FormData();
    f.set('chat_id', id);
    f.set('width', '540'); f.set('height', '960'); f.set('duration', '6');
    f.set('reply_markup', JSON.stringify(APP_BUTTON));
    f.set('animation', new Blob([video], { type: 'video/mp4' }), 'clima.mp4');
    res = await fetch(api('sendAnimation'), { method: 'POST', body: f });
  } else {
    res = await fetch(api('sendMessage'), {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: id, text: buildMessage(data, { fromHour: h, now }), parse_mode: 'HTML', disable_web_page_preview: true, reply_markup: APP_BUTTON }),
    });
  }
  if (!res.ok) throw new Error(`Telegram ${res.status}: ${await res.text()}`);
  console.log(video ? 'video enviado a' : 'texto enviado a', id);
}
