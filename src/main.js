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

async function boot(hot = {}) {
  progress(0.02, 'Charting the seas...');
  await initSDK();
  loadingStart();
  await frame();
  await initTextures((p) => progress(0.04 + p * 0.24, 'Weaving sailcloth & sanding planks...'));
  initMaterials();
  const canvas = document.getElementById('game');
  const input = new Input(canvas);
  const audio = new Audio();
  const game = new Game(canvas);
  if (hot && hot.save) game.hotSave = hot.save;
  window.__game = game;
  await game.init(progress, input, audio);
  // keep progress when the page is hot-reloaded
  try { window.claude?.hot?.snapshot?.(() => { game.saveGame(); return { save: JSON.parse(JSON.stringify(game.save)) }; }); } catch (e) { /* not hosted */ }
  progress(1, 'Ready!');
  loadingStop();
  await frame();
  document.getElementById('loading').classList.add('hidden');
  const hint = document.getElementById('clickhint');
  const startAudio = () => { audio.init(); audio.resume(); };
  addEventListener('pointerdown', startAudio);
  addEventListener('keydown', startAudio);
  if (game.touch) {
    hint.classList.add('hidden');
    // gentle nudge to play in landscape
    const rot = document.getElementById('rotate');
    const checkRot = () => { if (!rot.dataset.dismissed) rot.hidden = !(innerHeight > innerWidth * 1.1); };
    rot.querySelector('button').addEventListener('click', () => { rot.dataset.dismissed = '1'; rot.hidden = true; });
    addEventListener('resize', checkRot);
    checkRot();
  } else {
    hint.classList.remove('hidden');
    input.onLockChange = (locked) => {
      hint.classList.toggle('hidden', locked || game.ui.menuOpen || input.lockFailed);
      if (!locked && !game.ui.menuOpen && game.player.mode !== 'dead' && !input.lockFailed) game.ui.pause();
    };
    // sandboxed frames may refuse pointer lock: fall back to drag-to-look
    input.onLockFail = () => { hint.classList.add('hidden'); game.ui.toast('Drag with the mouse to look around', 6000); if (game.tutorial.active && game.tutorial.cur) game.tutorial._show(); };
    hint.addEventListener('click', () => {
      input.lock(); startAudio();
      setTimeout(() => { if (!input.locked) input._failLock(); }, 1200);
    });
  }
  addEventListener('pagehide', () => game.saveGame());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { gameplayStop(); if (audio.ctx) audio.ctx.suspend(); game.saveGame(); }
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
const start = (data) => boot(data || {}).catch((e) => { console.error(e); txt.textContent = 'Failed to load: ' + e.message; });
const hot = window.claude?.hot;
if (hot && hot.ready) hot.ready(start); else start(hot?.data ?? {});
