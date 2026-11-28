// Misst die Bildrate je Grafikstufe auf der echten Grafikkarte dieses Rechners.
// Aufruf: node tests/e2e/gpu-bench.mjs http://localhost:4173/ [--nvidia] [Ordner fuer Bilder]
import { chromium } from 'playwright-core';
const url = process.argv[2] ?? 'http://localhost:4173/';
const nvidia = process.argv.includes('--nvidia');
const shots = process.argv.filter((a) => !a.startsWith('--'))[3];
const args = ['--ignore-gpu-blocklist', '--use-angle=d3d11', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'];
if (nvidia) args.push('--force_high_performance_gpu');
const browser = await chromium.launch({ headless: false, channel: 'msedge', args });
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const out = {};
for (const q of ['low', 'mid', 'high']) {
  await page.goto(`${url}?autostart&quality=${q}`);
  await page.waitForTimeout(15000);
  const r = await page.evaluate(async () => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const e = gl?.getExtension('WEBGL_debug_renderer_info');
    const gpu = e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?';
    const times = []; let last = performance.now();
    await new Promise((res) => { const t0 = last; const tick = (t) => { times.push(t - last); last = t; if (t - t0 < 10000) requestAnimationFrame(tick); else res(); }; requestAnimationFrame(tick); });
    times.sort((a, b) => a - b);
    const avg = times.reduce((a, b) => a + b, 0) / times.length;
    return { gpu, fps: +(1000 / avg).toFixed(1), p95ms: +times[Math.floor(times.length * 0.95)].toFixed(1) };
  });
  out[q] = r;
  if (shots) await page.screenshot({ path: `${shots}/lux98_${nvidia ? 'nvidia' : 'intel'}_${q}.png` });
  console.log(q, JSON.stringify(r));
}
await browser.close();
