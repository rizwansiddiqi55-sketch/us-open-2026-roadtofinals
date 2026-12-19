import { World } from './world.js';
import { Engine } from './game.js';
import { Input } from './input.js';
import { GameAudio } from './audio.js';
import { App } from './ui.js';
import { load } from './career.js';

const canvas = document.getElementById('ut-canvas');
const saved = load();
let world;
try { world = new World(canvas, { shadows: saved.settings.shadows && saved.settings.quality !== 'low', maxDpr: saved.settings.quality === 'low' ? 1 : 2 }); }
catch (e) { document.getElementById('ut-root').innerHTML = '<div class="ut-fail"><h2>WebGL is not available</h2><p>Ultimate Tennis needs a browser with WebGL enabled. Try Chrome, Edge, Firefox or Safari on a recent device.</p><a href="/fun">Back to the Fun Zone</a></div>'; throw e; }
const input = new Input(canvas), audio = new GameAudio(), eng = new Engine(world, input, audio);
const api = { world, input, audio, eng };
window.__ut = api;
addEventListener('resize', () => world.resize()); addEventListener('orientationchange', () => setTimeout(() => world.resize(), 200));
let last = performance.now();
function frame(t) {
  requestAnimationFrame(frame); const dt = Math.min(0.1, (t - last) / 1000); last = t;
  if (eng.running) eng.update(dt); else { world.update(dt); world.render(); }
}
requestAnimationFrame(frame);
ReactDOM.createRoot(document.getElementById('ut-ui')).render(React.createElement(App, { api }));
document.getElementById('ut-load')?.remove();
