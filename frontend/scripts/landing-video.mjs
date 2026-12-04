// Graba un recorrido del panel (empresas demo) con el screencast de Chrome headless y arma un video con ffmpeg.
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [, , OUT_DIR, FFMPEG] = process.argv;
const PASS = process.env.DEMO_PASSWORD || 'demo-landing-2026';
const APP = 'http://localhost:5173';
const API = 'http://localhost:8000';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const FRAMES = mkdtempSync(join(tmpdir(), 'zrec-'));

const SEGMENTS = [
  { tenant: 'estudio-bella', steps: [
    ['wait', 1500], ['click', 'María López', 3500], ['click', 'Ana Martínez', 2500], ['click', 'José Hernández', 2500],
    ['nav', 'Clientes', 3000], ['nav', 'Leads / CRM', 3500],
  ] },
  { tenant: 'pupuseria-la-esquina', steps: [['nav', 'Tablero', 4500]] },
];

const sleep = ms => new Promise(r => setTimeout(r, ms));
const profile = mkdtempSync(join(tmpdir(), 'zrecp-'));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=9334', `--user-data-dir=${profile}`, '--hide-scrollbars', 'about:blank']);
let ws;
for (let i = 0; i < 40 && !ws; i++) {
  await sleep(250);
  try { const l = await (await fetch('http://127.0.0.1:9334/json')).json(); const p = l.find(t => t.type === 'page'); if (p) ws = new WebSocket(p.webSocketDebuggerUrl); } catch {}
}
await new Promise(r => ws.addEventListener('open', r));
let id = 0; const pending = new Map();
const frames = []; let recording = false;
ws.addEventListener('message', e => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  if (m.method === 'Page.screencastFrame') {
    cdp('Page.screencastFrameAck', { sessionId: m.params.sessionId });
    if (recording) frames.push({ t: Date.now(), data: m.params.data });
  }
});
const cdp = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const evalJs = async (expr) => (await cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result?.result?.value;
const clickText = (t, scope) => evalJs(`(() => { const els = [...document.querySelectorAll('${scope}')].filter(e => e.offsetParent && e.textContent.trim().startsWith(${JSON.stringify(t)})); const el = els[els.length-1]; if (!el) return false; el.click(); return true; })()`);

await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false });
await cdp('Page.enable');
await cdp('Page.startScreencast', { format: 'png', maxWidth: 2880, maxHeight: 1800, everyNthFrame: 1 });

for (const seg of SEGMENTS) {
  const login = await (await fetch(`${API}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: PASS, tenant: seg.tenant }) })).json();
  recording = false;
  await cdp('Page.navigate', { url: `${APP}/` }); await sleep(1200);
  await evalJs(`localStorage.setItem('zenith_admin_token', ${JSON.stringify(JSON.stringify(login))}); localStorage.setItem('zenith_login_tenant', ${JSON.stringify(seg.tenant)}); localStorage.setItem('zenith_cookie_notice_v1', '1'); true`);
  await cdp('Page.navigate', { url: `${APP}/${seg.tenant}/inbox` }); await sleep(3000);
  recording = true;
  for (const [kind, arg, ms] of seg.steps) {
    if (kind === 'wait') { await sleep(arg); continue; }
    const ok = kind === 'nav' ? await clickText(arg, 'button, a') : await clickText(arg, 'button, [role=button], li, div');
    console.log(kind, arg, ok);
    await sleep(ms);
  }
  frames.push({ t: Date.now(), data: null }); // fin del segmento
}
await cdp('Page.stopScreencast');
ws.close(); chrome.kill();

// Lista concat de ffmpeg: cada cuadro dura hasta el siguiente
const list = [];
let n = 0;
for (let i = 0; i < frames.length; i++) {
  const f = frames[i];
  if (!f.data) continue;
  const next = frames[i + 1];
  const dur = Math.max(0.04, Math.min(5, ((next ? next.t : f.t + 1000) - f.t) / 1000));
  const file = join(FRAMES, `f${String(n++).padStart(5, '0')}.png`);
  writeFileSync(file, Buffer.from(f.data, 'base64'));
  list.push(`file '${file.replace(/\\/g, '/')}'`, `duration ${dur.toFixed(3)}`);
}
list.push(list[list.length - 2]);
const listFile = join(FRAMES, 'list.txt');
writeFileSync(listFile, list.join('\n'));
console.log('cuadros', n);
mkdirSync(OUT_DIR, { recursive: true });
const base = ['-y', '-f', 'concat', '-safe', '0', '-i', listFile, '-vf', 'setpts=PTS/1.6,fps=30,scale=2560:-2:flags=lanczos', '-an'];
execFileSync(FFMPEG, [...base, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-preset', 'slow', '-tune', 'stillimage', '-movflags', '+faststart', join(OUT_DIR, 'demo.mp4')], { stdio: 'inherit' });
execFileSync(FFMPEG, ['-y', '-i', join(OUT_DIR, 'demo.mp4'), '-frames:v', '1', '-q:v', '2', join(OUT_DIR, 'demo-poster.jpg')], { stdio: 'inherit' });
rmSync(FRAMES, { recursive: true, force: true });
console.log('video listo');
