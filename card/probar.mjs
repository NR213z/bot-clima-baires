// Prueba local: node card/probar.mjs [clave] -> card/prueba.mp4 y un cuadro PNG.
import { fetchWeather, buildCardData } from '../src/index.js';
import { renderVideo } from './render.mjs';
const d = buildCardData(await fetchWeather(), { fromHour: Number(process.env.H ?? new Date().getHours()) });
if (process.argv[2]) { d.key = process.argv[2]; d.night = process.argv[3] === 'night'; }
console.log(JSON.stringify(d).slice(0, 300));
await renderVideo(d, process.argv[4] || 'card/prueba.mp4');
