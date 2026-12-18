// Bot de clima de Buenos Aires. Cron 06:00 ART (09:00 UTC) + webhook para /clima.
// Datos: Open-Meteo, promedio de 3 modelos (ECMWF IFS, GFS, ICON) para bajar el error de uno solo.

const LAT = -34.6037;
const LON = -58.3816;
const TZ = 'America/Argentina/Buenos_Aires';
const MODELS = ['ecmwf_ifs025', 'gfs_seamless', 'icon_seamless'];

const WMO = {
  0: ['Despejado', '☀️'], 1: ['Mayormente despejado', '🌤️'], 2: ['Parcialmente nublado', '⛅'], 3: ['Nublado', '☁️'],
  45: ['Niebla', '🌫️'], 48: ['Niebla con escarcha', '🌫️'],
  51: ['Llovizna débil', '🌦️'], 53: ['Llovizna', '🌦️'], 55: ['Llovizna intensa', '🌧️'],
  56: ['Llovizna helada', '🌧️'], 57: ['Llovizna helada intensa', '🌧️'],
  61: ['Lluvia débil', '🌧️'], 63: ['Lluvia', '🌧️'], 65: ['Lluvia fuerte', '🌧️'],
  66: ['Lluvia helada', '🌧️'], 67: ['Lluvia helada fuerte', '🌧️'],
  71: ['Nevada débil', '🌨️'], 73: ['Nevada', '🌨️'], 75: ['Nevada fuerte', '❄️'], 77: ['Granizo fino', '🌨️'],
  80: ['Chaparrones débiles', '🌦️'], 81: ['Chaparrones', '🌧️'], 82: ['Chaparrones fuertes', '⛈️'],
  85: ['Chubascos de nieve', '🌨️'], 86: ['Chubascos de nieve fuertes', '🌨️'],
  95: ['Tormenta', '⛈️'], 96: ['Tormenta con granizo', '⛈️'], 99: ['Tormenta fuerte con granizo', '⛈️'],
};
const wmo = (c) => WMO[c] || ['Sin dato', '❔'];

const avg = (a) => { const v = a.filter((x) => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
const max = (a) => { const v = a.filter((x) => x != null); return v.length ? Math.max(...v) : null; };
const min = (a) => { const v = a.filter((x) => x != null); return v.length ? Math.min(...v) : null; };
const r0 = (x) => Math.round(x);

export async function fetchWeather() {
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.search = new URLSearchParams({
    latitude: LAT, longitude: LON, timezone: TZ, forecast_days: 1, models: MODELS.join(','),
    current: 'temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,wind_gusts_10m,is_day',
    hourly: 'temperature_2m,apparent_temperature,precipitation_probability,precipitation,wind_gusts_10m,weather_code,uv_index',
  }).toString();
  const res = await fetch(url, { headers: { 'User-Agent': 'bot-clima-baires' } });
  if (!res.ok) throw new Error(`Open-Meteo ${res.status}: ${await res.text()}`);
  return res.json();
}

// Combina los modelos hora por hora. Devuelve filas {h, temp, feels, pop, mm, gust, code, uv, popSpread}.
export function combine(data) {
  const H = data.hourly;
  const rows = [];
  H.time.forEach((t, i) => {
    const pick = (v) => MODELS.map((m) => H[`${v}_${m}`]?.[i]);
    const pops = pick('precipitation_probability');
    const codes = pick('weather_code').filter((c) => c != null);
    rows.push({
      h: Number(t.slice(11, 13)),
      temp: avg(pick('temperature_2m')),
      feels: avg(pick('apparent_temperature')),
      pop: avg(pops),
      popSpread: (max(pops) ?? 0) - (min(pops) ?? 0),
      mm: avg(pick('precipitation')),
      gust: avg(pick('wind_gusts_10m')),
      uv: max(pick('uv_index')),
      code: codes.sort((a, b) => b - a)[0],
    });
  });
  return rows;
}

const BLOCKS = [['Madrugada', 0, 6], ['Mañana', 6, 12], ['Tarde', 12, 19], ['Noche', 19, 24]];

function rainLine(rows) {
  const pop = max(rows.map((r) => r.pop)) ?? 0;
  const mm = rows.reduce((s, r) => s + (r.mm || 0), 0);
  if (pop < 20 && mm < 0.2) return '🌂 seco';
  return `🌧️ ${r0(pop)}% · ${mm < 0.1 ? 'menos de 0,1' : mm.toFixed(1).replace('.', ',')} mm`;
}

export function buildMessage(data, { fromHour = 0, now = new Date() } = {}) {
  const rows = combine(data);
  const day = rows.filter((r) => r.h >= fromHour);
  const cur = data.current;
  const [desc, emo] = wmo(cur.weather_code);

  const tmax = max(day.map((r) => r.temp));
  const tmin = min(day.map((r) => r.temp));
  const feelsMax = max(day.map((r) => r.feels));
  const gustMax = max(day.map((r) => r.gust));
  const uvMax = max(day.map((r) => r.uv));
  const popMax = max(day.map((r) => r.pop)) ?? 0;
  const mmTot = day.reduce((s, r) => s + (r.mm || 0), 0);
  const peak = day.reduce((b, r) => (r.temp > (b?.temp ?? -99) ? r : b), null);

  const fecha = new Intl.DateTimeFormat('es-AR', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' }).format(now);
  const L = [];
  L.push(`${emo} <b>Buenos Aires — ${fecha}</b>`);
  L.push('');
  L.push(`<b>Ahora:</b> ${r0(cur.temperature_2m)}° (sensación ${r0(cur.apparent_temperature)}°) · ${desc}`);
  L.push(`💧 Humedad ${cur.relative_humidity_2m}% · 💨 viento ${r0(cur.wind_speed_10m)} km/h`);
  L.push('');
  L.push(`<b>Hoy:</b> mínima ${r0(tmin)}° · máxima ${r0(tmax)}°${peak ? ` (≈${peak.h} h)` : ''}`);
  if (feelsMax - tmax >= 3) L.push(`🥵 Sensación térmica de hasta ${r0(feelsMax)}°`);
  L.push('');
  for (const [name, a, b] of BLOCKS) {
    const bl = day.filter((r) => r.h >= a && r.h < b);
    if (!bl.length) continue;
    const [d, e] = wmo(bl[Math.floor(bl.length / 2)].code);
    L.push(`${e} <b>${name}</b> ${r0(min(bl.map((r) => r.temp)))}–${r0(max(bl.map((r) => r.temp)))}° · ${rainLine(bl)}`);
  }
  L.push('');

  // Ventanas de lluvia: horas con prob ≥ 40% o ≥ 0,5 mm
  const wet = day.filter((r) => r.pop >= 40 || r.mm >= 0.5);
  if (wet.length) {
    const spans = [];
    let s = wet[0].h, p = wet[0].h;
    for (const r of wet.slice(1)) { if (r.h === p + 1) p = r.h; else { spans.push([s, p]); s = p = r.h; } }
    spans.push([s, p]);
    L.push(`☔ <b>Llevá paraguas</b>: lluvia probable ${spans.map(([a, b]) => (a === b ? `${a} h` : `${a} a ${b + 1} h`)).join(' y ')}.`);
  } else if (popMax >= 20) {
    L.push(`🌂 Poco probable que llueva (máx. ${r0(popMax)}%), pero no se descarta algún chubasco.`);
  } else {
    L.push('✅ Sin lluvia prevista.');
  }
  if (mmTot >= 0.5) L.push(`Acumulado estimado: ${mmTot.toFixed(1).replace('.', ',')} mm.`);
  if (gustMax >= 50) L.push(`💨 Ráfagas de hasta ${r0(gustMax)} km/h.`);
  if (uvMax >= 6) L.push(`🧴 UV ${r0(uvMax)} al mediodía: protector solar.`);
  if (tmax >= 32) L.push('🔥 Calor fuerte: hidratate y evitá el sol de 12 a 16 h.');
  if (tmin <= 8) L.push('🧥 Frío: abrigate.');

  const spread = max(day.map((r) => r.popSpread)) ?? 0;
  if (spread >= 50 && popMax >= 20) L.push('⚠️ Los modelos no coinciden en la lluvia de hoy: tomala con cautela.');
  L.push('');
  L.push('<i>Promedio de ECMWF, GFS e ICON (Open-Meteo)</i>');
  return L.join('\n');
}

async function tg(env, method, body) {
  const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Telegram ${method} ${res.status}: ${await res.text()}`);
  return res.json();
}

const chatIds = (env) => String(env.TELEGRAM_CHAT_ID || '').split(',').map((s) => s.trim()).filter(Boolean);
const send = (env, chat_id, text) => tg(env, 'sendMessage', { chat_id, text, parse_mode: 'HTML', disable_web_page_preview: true });

async function report(env, { onlyRemaining = false } = {}) {
  const data = await fetchWeather();
  const now = new Date();
  const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hour12: false }).format(now));
  return buildMessage(data, { fromHour: onlyRemaining ? h : 0, now });
}

export default {
  async scheduled(_evt, env) {
    const text = await report(env, { onlyRemaining: true });
    for (const id of chatIds(env)) await send(env, id, text);
  },

  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method !== 'POST' || url.pathname !== '/telegram') return new Response('bot-clima-baires ok');
    if (req.headers.get('x-telegram-bot-api-secret-token') !== env.WEBHOOK_SECRET) return new Response('forbidden', { status: 403 });
    const upd = await req.json();
    const msg = upd.message;
    if (!msg?.text) return new Response('ok');
    const id = String(msg.chat.id);
    const cmd = msg.text.trim().split(/[\s@]/)[0].toLowerCase();
    if (!chatIds(env).includes(id)) {
      await send(env, id, 'Este bot es privado.');
      return new Response('ok');
    }
    if (cmd === '/clima' || cmd === '/hoy') await send(env, id, await report(env, { onlyRemaining: true }));
    else if (cmd === '/dia') await send(env, id, await report(env));
    else await send(env, id, 'Te mando el pronóstico de Buenos Aires todos los días a las 6:00.\n\n/clima — ahora y lo que resta del día\n/dia — pronóstico completo de hoy');
    return new Response('ok');
  },
};
