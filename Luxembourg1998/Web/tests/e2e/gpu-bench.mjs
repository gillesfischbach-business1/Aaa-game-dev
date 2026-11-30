// LUX98 – Leistungsmessung je Grafikstufe auf der echten Grafikkarte dieses Rechners.
// Ohne Vsync-Grenze (echte Bildzeit), mit Zeichenaufrufen und Dreiecken aus renderer.info.
// Aufruf (Server laeuft, z. B. `npx vite preview --port 4173`):
//   node tests/e2e/gpu-bench.mjs http://localhost:4173/ [--nvidia] [--stufen=low,mid,high] [--ordner=BILDER]
// Braucht playwright-core und Microsoft Edge (channel 'msedge').
import { chromium } from 'playwright-core';

const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
const url = process.argv[2] ?? 'http://localhost:4173/';
const nvidia = process.argv.includes('--nvidia');
const tiers = (arg('stufen') ?? 'low,mid,high').split(',');
const shots = arg('ordner');
const args = ['--ignore-gpu-blocklist', '--use-angle=d3d11', '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
  '--disable-gpu-vsync', '--disable-frame-rate-limit'];
if (nvidia) args.push('--force_high_performance_gpu');

for (const q of tiers) {
  // eigener Browser je Stufe: ein Absturz (z. B. Grafikspeicher voll) verfaelscht nicht die naechste Messung
  const browser = await chromium.launch({ headless: false, channel: 'msedge', args });
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const fehler = [];
  page.on('crash', () => fehler.push('Seite abgestuerzt'));
  page.on('pageerror', (e) => fehler.push(String(e).slice(0, 200)));
  try {
  await page.goto(`${url}?autostart&quality=${q}`, { timeout: 120000 });
  await page.waitForTimeout(15000);
  const r = await page.evaluate(async () => {
    const g = window.__lux98;
    const gl = document.createElement('canvas').getContext('webgl2');
    const e = gl?.getExtension('WEBGL_debug_renderer_info');
    const gpu = e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?';
    const times = []; let last = performance.now();
    await new Promise((res) => {
      const t0 = last;
      const tick = (t) => { times.push(t - last); last = t; if (t - t0 < 10000) requestAnimationFrame(tick); else res(); };
      requestAnimationFrame(tick);
    });
    times.sort((a, b) => a - b);
    const avg = times.reduce((a, b) => a + b, 0) / times.length;
    const info = g?.renderer?.info?.render ?? {};
    return {
      gpu: gpu.replace(/^ANGLE \([^,]+, /, '').replace(/ \(0x.*$/, '').replace(/ Direct3D.*$/, ''),
      fps: +(1000 / avg).toFixed(1), msMittel: +avg.toFixed(1), msP95: +times[Math.floor(times.length * 0.95)].toFixed(1),
      aufrufe: info.calls ?? null, dreiecke: info.triangles ?? null,
    };
  });
  console.log(q.padEnd(5), JSON.stringify(r));
  if (shots) await page.screenshot({ path: `${shots}/lux98_${nvidia ? 'nvidia' : 'intel'}_${q}.png` });
  } catch (e) {
    console.log(q.padEnd(5), 'FEHLER', String(e).split('\n')[0], fehler.join(' | '));
  }
  await browser.close().catch(() => {});
}
