import worldData from './data/world.json';
import { Game } from './game/game';
import { pickQuality, QUALITY_LABEL, type Quality } from './game/quality';
import { isTouchDevice, setupTouch } from './game/touch';
import type { Lang } from './game/story';
import type { WorldData } from './world/types';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

function detectQuality(choice: string): Quality {
  if (choice === 'high' || choice === 'mid' || choice === 'low') return choice;
  if (new URLSearchParams(location.search).has('low')) return 'low';
  let renderer = '';
  try {
    const gl = document.createElement('canvas').getContext('webgl2', { powerPreference: 'high-performance' });
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    renderer = ext && gl ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
  } catch { /* egal */ }
  return pickQuality({ renderer, cores: navigator.hardwareConcurrency ?? 4, mobile: /Mobi|Android/i.test(navigator.userAgent) });
}

function boot(): void {
  const params = new URLSearchParams(location.search);
  const langSel = $<HTMLSelectElement>('optLang');
  const qualSel = $<HTMLSelectElement>('optQuality');
  try {
    langSel.value = localStorage.getItem('lux98.lang') ?? 'de';
    qualSel.value = localStorage.getItem('lux98.quality') ?? 'auto';
  } catch { /* privates Fenster */ }
  const quality = detectQuality(params.get('quality') ?? qualSel.value);
  // Stadt schon im Hintergrund bauen, waehrend der Titelbildschirm sichtbar ist
  const game = new Game($<HTMLCanvasElement>('game'), worldData as unknown as WorldData, quality, langSel.value as Lang);
  (window as unknown as { __lux98: Game }).__lux98 = game;
  game.start();
  $('loading').textContent = `Bereit · Grafik: ${QUALITY_LABEL[quality]}`;
  const btnNew = $<HTMLButtonElement>('btnNew'), btnCont = $<HTMLButtonElement>('btnContinue');
  btnNew.disabled = false;
  if (isTouchDevice() && window.innerWidth < window.innerHeight) $('rotateHint').classList.remove('hidden');
  btnCont.disabled = !Game.hasSave();

  const begin = () => {
    try {
      localStorage.setItem('lux98.lang', langSel.value);
      localStorage.setItem('lux98.quality', qualSel.value);
    } catch { /* egal */ }
    game.ui.lang = langSel.value as Lang;
    game.navHelp = $<HTMLInputElement>('optNav').checked;
    $('start').classList.add('hidden');
    if (isTouchDevice()) {
      setupTouch(game.input, (a) => {
        if (a === 'pause') { game.setPaused(true); return; }
        if (a === 'notebook' && game.ui.isOpen('notebook')) { game.toggleNotebook(); return; }
        if (a === 'interact' && game.ui.inDialogue) { game.ui.advanceDialogue(); return; }
        game.input.press(a);
      });
    } else game.input.requestLock();
  };
  btnNew.onclick = () => { begin(); game.newGame(); };
  btnCont.onclick = () => { begin(); if (!game.load()) game.newGame(); };
  $('btnResume').onclick = () => { game.setPaused(false); if (!isTouchDevice()) game.input.requestLock(); };
  $('btnSave').onclick = () => game.save();
  $('btnLoad').onclick = () => { game.load(); game.setPaused(false); };
  $('btnUnstuck').onclick = () => { game.unstuck(true); game.setPaused(false); game.ui.toast('Freien Platz gesucht.'); };
  $('game').addEventListener('click', () => { if (game.running && !game.ui.inDialogue && !isTouchDevice()) game.input.requestLock(); });
  if (params.has('autostart')) { begin(); game.newGame(); }
}

boot();
