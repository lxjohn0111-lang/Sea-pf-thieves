// CrazyGames SDK v3 wrapper with safe fallbacks (works offline / locally).
const S = {
  ready: false,
  env: 'disabled',
  sdk: null,
  muted: false,
  inGameplay: false,
  lastMidgame: 0,
  adPlaying: false,
  listeners: [],
};

export async function initSDK() {
  try {
    const sdk = window.CrazyGames && window.CrazyGames.SDK;
    if (!sdk) return S;
    await Promise.race([sdk.init(), new Promise((_, r) => setTimeout(() => r(new Error('sdk timeout')), 6000))]);
    S.sdk = sdk;
    S.env = sdk.environment || 'local';
    S.ready = S.env !== 'disabled';
    try {
      if (sdk.game && sdk.game.settings) S.muted = !!sdk.game.settings.muteAudio;
      sdk.game?.addSettingsChangeListener?.((st) => { S.muted = !!st.muteAudio; for (const l of S.listeners) l(st); });
    } catch (e) { /* ignore */ }
  } catch (e) {
    console.warn('CrazyGames SDK unavailable, running standalone.', e && e.message);
  }
  return S;
}
export const sdkState = S;
export function onSettings(fn) { S.listeners.push(fn); }

function call(path, ...args) {
  if (!S.ready || !S.sdk) return;
  try {
    let o = S.sdk;
    const parts = path.split('.');
    for (let i = 0; i < parts.length - 1; i++) o = o[parts[i]];
    const f = o && o[parts[parts.length - 1]];
    if (typeof f === 'function') return f.apply(o, args);
  } catch (e) { console.warn('sdk call failed', path, e); }
}

export const loadingStart = () => call('game.loadingStart');
export const loadingStop = () => call('game.loadingStop');
export function gameplayStart() { if (!S.inGameplay) { S.inGameplay = true; call('game.gameplayStart'); } }
export function gameplayStop() { if (S.inGameplay) { S.inGameplay = false; call('game.gameplayStop'); } }
export const happytime = () => call('game.happytime');

// Ads. hooks: { onStart, onEnd } used to pause/mute the game.
let hooks = { onStart() {}, onEnd() {} };
export function setAdHooks(h) { hooks = h; }

export function midgameAd() {
  return new Promise((resolve) => {
    const now = performance.now();
    if (!S.ready || S.adPlaying || now - S.lastMidgame < 190000) return resolve(false);
    S.lastMidgame = now;
    let started = false;
    const done = (ok) => { if (S.adPlaying) { S.adPlaying = false; hooks.onEnd(); } resolve(ok); };
    try {
      S.sdk.ad.requestAd('midgame', {
        adStarted: () => { started = true; S.adPlaying = true; hooks.onStart(); },
        adFinished: () => done(true),
        adError: () => done(false),
      });
    } catch (e) { done(false); }
    setTimeout(() => { if (!started) resolve(false); }, 8000);
  });
}

export function rewardedAd() {
  return new Promise((resolve) => {
    if (!S.ready) { resolve(true); return; } // standalone build: grant reward
    if (S.adPlaying) return resolve(false);
    try {
      S.sdk.ad.requestAd('rewarded', {
        adStarted: () => { S.adPlaying = true; hooks.onStart(); },
        adFinished: () => { S.adPlaying = false; hooks.onEnd(); resolve(true); },
        adError: () => { if (S.adPlaying) { S.adPlaying = false; hooks.onEnd(); } resolve(false); },
      });
    } catch (e) { resolve(false); }
  });
}

// ---- persistence: SDK data module with localStorage fallback ----
export function saveData(key, obj) {
  const str = JSON.stringify(obj);
  try { if (S.ready && S.sdk.data) { S.sdk.data.setItem(key, str); return; } } catch (e) { /* fall through */ }
  try { localStorage.setItem(key, str); } catch (e) { /* ignore */ }
}
export function loadData(key) {
  let str = null;
  try { if (S.ready && S.sdk.data) str = S.sdk.data.getItem(key); } catch (e) { /* ignore */ }
  if (str == null) { try { str = localStorage.getItem(key); } catch (e) { /* ignore */ } }
  if (!str) return null;
  try { return JSON.parse(str); } catch (e) { return null; }
}
export function clearData(key) {
  try { if (S.ready && S.sdk.data) S.sdk.data.removeItem(key); } catch (e) { /* ignore */ }
  try { localStorage.removeItem(key); } catch (e) { /* ignore */ }
}
