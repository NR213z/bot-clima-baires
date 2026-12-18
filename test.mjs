import { fetchWeather, buildMessage } from './src/index.js';
const d = await fetchWeather();
console.log(buildMessage(d));
console.log('\n--- /clima ---\n');
console.log(buildMessage(d, { fromHour: 10 }));
