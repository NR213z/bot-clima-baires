// Envío diario (GitHub Actions). Usa el mismo armado de mensaje que el Worker.
import { fetchWeather, buildMessage } from './src/index.js';
const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHAT_ID: chats } = process.env;
if (!token || !chats) throw new Error('Faltan TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID');
const now = new Date();
const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Argentina/Buenos_Aires', hour: '2-digit', hour12: false }).format(now));
const text = buildMessage(await fetchWeather(), { fromHour: h, now });
for (const id of chats.split(',').map((s) => s.trim()).filter(Boolean)) {
  const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: id, text, parse_mode: 'HTML', disable_web_page_preview: true }),
  });
  if (!r.ok) throw new Error(`Telegram ${r.status}: ${await r.text()}`);
  console.log('enviado a', id);
}
