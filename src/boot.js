// The small first file. It draws the sign, fetches the map, then brings in the game itself.
import './style.css';
import mapUrl from './map.json?url';
import { Trouble, data, fail, fetchBig, stage } from './load.js';

document.querySelector('#retry').addEventListener('click', () => location.reload());
try {
  stage('Fetching the streets', 0.02);
  data.raw = await fetchBig(mapUrl, __MAP_BYTES__, (s) => stage('Fetching the streets', 0.02 + s * 0.48));
  await stage('Fetching the game', 0.5);
  await import('./main.js'); // builds the town as it loads
} catch (e) {
  console.error(e);
  if (e instanceof Trouble) fail(e.title, e.advice);
  else if (!navigator.onLine) fail('You are offline', 'Check your connection, then try again.');
  else if (!data.raw || /import|fetch|module/i.test(e.message)) fail('The town didn’t arrive', 'The connection may have dropped. Try again.');
  else fail('The town wouldn’t build', 'This device may be short of memory. Close other tabs, then try again.');
}
