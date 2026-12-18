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
    hourly: 'temperature_2m,apparent_temperature,precipitation_probability,precipitation,wind_gusts_10m,weather_code,uv_index,cloud_cover',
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
      pop: max(pops), // el más alto entre modelos: para llevar paraguas conviene pecar de cauto
      popAvg: avg(pops),
      cloud: avg(pick('cloud_cover')),
      storm: codes.some((c) => c >= 95),
      popSpread: (max(pops) ?? 0) - (min(pops) ?? 0),
      mm: avg(pick('precipitation')),
      gust: avg(pick('wind_gusts_10m')),
      uv: max(pick('uv_index')),
      code: codes.sort((a, b) => b - a)[0],
    });
  });
  return rows;
}

const pad = (s, n) => String(s).padStart(n, ' ');
const mmTxt = (mm) => (mm < 0.1 ? '0' : mm.toFixed(1).replace('.', ','));

const EMOJI = { storm: '⛈️', rain: '🌧️', shower: '🌦️', moon: '🌙', sun: '☀️', fewclouds: '🌤️', partly: '⛅', cloud: '☁️' };

export function iconKey(r) {
  const night = r.h < 6 || r.h >= 20;
  if (r.storm && r.pop >= 30) return 'storm';
  if (r.pop >= 60 || r.mm >= 2) return 'rain';
  if (r.pop >= 30 || r.mm >= 0.3) return 'shower';
  if (r.cloud < 20) return night ? 'moon' : 'sun';
  if (r.cloud < 50) return night ? 'moon' : 'fewclouds';
  if (r.cloud < 80) return 'partly';
  return 'cloud';
}
const icon = (r) => EMOJI[iconKey(r)];

export function headline(rows) {
  const storm = rows.filter((r) => r.storm && r.pop >= 30);
  const wet = rows.filter((r) => r.pop >= 40 || r.mm >= 0.5);
  const spans = (list) => {
    const out = [];
    let s0 = list[0].h, p = list[0].h;
    for (const r of list.slice(1)) { if (r.h === p + 1) p = r.h; else { out.push([s0, p]); s0 = p = r.h; } }
    out.push([s0, p]);
    return out.map(([a, b]) => (a === b ? `${a} h` : `${a} a ${b + 1} h`)).join(' y ');
  };
  if (storm.length) return `⛈️ <b>Tormentas probables</b> ${spans(storm)}. Llevá paraguas.`;
  if (wet.length) return `☔ <b>Lluvia probable</b> ${spans(wet)}. Llevá paraguas.`;
  const popMax = max(rows.map((r) => r.pop)) ?? 0;
  if (popMax >= 20) return `🌂 Poco probable que llueva (hasta ${r0(popMax)}%), pero no se descarta un chubasco.`;
  return '✅ Sin lluvia prevista.';
}

export function buildMessage(data, { fromHour = 0, now = new Date() } = {}) {
  const rows = combine(data);
  const day = rows.filter((r) => r.h >= fromHour);
  const cur = data.current;
  const curRow = rows.find((r) => r.h === fromHour) || rows[0];
  const [desc] = wmo(cur.weather_code);
  const curIcon = icon({ ...curRow, h: Number(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hour12: false }).format(now)) });

  const tmax = max(rows.map((r) => r.temp));
  const tmin = min(rows.map((r) => r.temp));
  const feelsMax = max(day.map((r) => r.feels));
  const gustMax = max(day.map((r) => r.gust));
  const uvMax = max(day.map((r) => r.uv));
  const mmTot = day.reduce((s, r) => s + (r.mm || 0), 0);

  const fecha = new Intl.DateTimeFormat('es-AR', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' }).format(now);
  const L = [];
  L.push(`📍 <b>Buenos Aires</b> · ${fecha}`);
  L.push('');
  L.push(`${curIcon}  <b>${r0(cur.temperature_2m)}°</b>  ${desc}`);
  L.push(`↑ ${r0(tmax)}° · ↓ ${r0(tmin)}° · Sensación ${r0(cur.apparent_temperature)}°`);
  L.push(`💧 ${cur.relative_humidity_2m}% · 💨 ${r0(cur.wind_speed_10m)} km/h`);
  L.push('');
  L.push(headline(day));
  L.push('');

  // Tira hora por hora: cada hora las próximas 10, después cada 3 h
  const first = day[0]?.h ?? 0;
  const pick = day.filter((r) => r.h < first + 10 || (r.h - first) % 3 === 0);
  L.push('<b>Hora por hora</b>');
  L.push('<pre>' + pick.map((r) => `${pad(r.h, 2)}h ${icon(r)} ${pad(r0(r.pop), 3)}% ${pad(r0(r.temp), 2)}°`).join('\n') + '</pre>');
  L.push('<i>% = probabilidad de lluvia</i>');

  const extra = [];
  if (mmTot >= 0.5) extra.push(`Acumulado estimado: ${mmTxt(mmTot)} mm.`);
  if (feelsMax - tmax >= 3) extra.push(`🥵 Sensación de hasta ${r0(feelsMax)}°.`);
  if (gustMax >= 50) extra.push(`💨 Ráfagas de hasta ${r0(gustMax)} km/h.`);
  if (uvMax >= 6) extra.push(`🧴 UV ${r0(uvMax)}: protector solar.`);
  if (tmax >= 32) extra.push('🔥 Calor fuerte: hidratate y evitá el sol de 12 a 16 h.');
  if (tmin <= 8) extra.push('🧥 Frío: abrigate.');
  const spread = max(day.map((r) => r.popSpread)) ?? 0;
  if (spread >= 50) extra.push('⚠️ Los modelos no coinciden en la lluvia: tomalo con cautela.');
  if (extra.length) { L.push(''); L.push(...extra); }
  L.push('');
  L.push('<i>ECMWF · GFS · ICON (Open-Meteo)</i>');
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

// Datos para la tarjeta animada (se renderiza en enviar-video.mjs).
export function buildCardData(data, { fromHour = 0, now = new Date() } = {}) {
  const rows = combine(data);
  const day = rows.filter((r) => r.h >= fromHour);
  const cur = data.current;
  const nowH = Number(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hour12: false }).format(now));
  const curRow = rows.find((r) => r.h === nowH) || rows[0];
  const strip = day.slice(0, 6);
  const later = day.slice(6).filter((r, i) => i % 3 === 0).slice(0, 6);
  const mk = (r) => ({ h: r.h, key: iconKey(r), pop: r0(r.pop), temp: r0(r.temp) });
  return {
    date: new Intl.DateTimeFormat('es-AR', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' }).format(now),
    temp: r0(cur.temperature_2m),
    feels: r0(cur.apparent_temperature),
    desc: wmo(cur.weather_code)[0],
    key: iconKey({ ...curRow, h: nowH }),
    night: nowH < 6 || nowH >= 20,
    tmax: r0(max(rows.map((r) => r.temp))),
    tmin: r0(min(rows.map((r) => r.temp))),
    hum: cur.relative_humidity_2m,
    wind: r0(cur.wind_speed_10m),
    uv: r0(max(day.map((r) => r.uv)) ?? 0),
    headline: headline(day).replace(/<[^>]+>/g, '').replace(/^[^\p{L}]+/u, ''),
    strip: strip.map(mk),
    later: later.map(mk),
  };
}
