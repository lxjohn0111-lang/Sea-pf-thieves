// Plunder Tides — boot
import { Game } from './game/game.js';
import { Input } from './core/input.js';
import { Audio } from './core/audio.js';
import { initSDK, loadingStart, loadingStop, gameplayStart, gameplayStop } from './core/sdk.js';
import { initTextures } from './gfx/textures.js';
import { initMaterials } from './world/props.js';

const fill = document.getElementById('loadfill');
const txt = document.getElementById('loadtxt');
const progress = (p, msg) => { fill.style.width = Math.round(p * 100) + '%'; if (msg) txt.textContent = msg; };
const frame = () => new Promise((r) => requestAnimationFrame(() => r()));

async function boot() {
  progress(0.02, 'Charting the seas...');
  await initSDK();
  loadingStart();
  await frame();
  await initTextures((p, name) => progress(0.04 + p * 0.24, 'Weaving sailcloth & sanding planks...'));
  initMaterials();
  const canvas = document.getElementById('game');
  const input = new Input(canvas);
  const audio = new Audio();
  const game = new Game(canvas);
  window.__game = game;
  await game.init(progress, input, audio);
  progress(1, 'Ready!');
  loadingStop();
  await frame();
  document.getElementById('loading').classList.add('hidden');
  const hint = document.getElementById('clickhint');
  hint.classList.remove('hidden');
  const startAudio = () => { audio.init(); audio.resume(); };
  addEventListener('pointerdown', startAudio, { once: false });
  addEventListener('keydown', startAudio, { once: false });
  input.onLockChange = (locked) => {
    hint.classList.toggle('hidden', locked || game.ui.menuOpen);
    if (!locked && !game.ui.menuOpen && game.player.mode !== 'dead') game.ui.pause();
  };
  hint.addEventListener('click', () => { input.lock(); startAudio(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { gameplayStop(); if (audio.ctx) audio.ctx.suspend(); }
    else { if (!game.ui.menuOpen) gameplayStart(); if (audio.ctx) audio.ctx.resume(); }
  });
  if (!game.save.tutorialDone) game.tutorial.start();
  else game.ui.banner('Welcome back, Captain', 'Your ship awaits.');
  gameplayStart();
  let last = performance.now();
  function loop(now) {
    if (window.__pauseLoop) { last = now; requestAnimationFrame(loop); return; }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    try {
      game.update(dt);
      game.render(dt);
    } catch (e) {
      console.error(e);
    }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
  window.__ready = true;
}
boot().catch((e) => { console.error(e); txt.textContent = 'Failed to load: ' + e.message; });
