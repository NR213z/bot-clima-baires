// Envío diario (GitHub Actions): mensaje de texto con el botón de la Mini App.
import { fetchWeather, buildMessage, APP_BUTTON } from './src/index.js';

const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHAT_ID: chats } = process.env;
if (!token || !chats) throw new Error('Faltan TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID');
const now = new Date();
const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Argentina/Buenos_Aires', hour: '2-digit', hour12: false }).format(now));
const text = buildMessage(await fetchWeather(), { fromHour: h, now });

for (const id of chats.split(',').map((s) => s.trim()).filter(Boolean)) {
  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: id, text, parse_mode: 'HTML', disable_web_page_preview: true, reply_markup: APP_BUTTON }),
  });
  if (!res.ok) throw new Error(`Telegram ${res.status}: ${await res.text()}`);
  console.log('texto enviado a', id);
}
