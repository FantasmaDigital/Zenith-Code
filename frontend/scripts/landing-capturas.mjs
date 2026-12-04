// Captura pantallas reales del panel (empresas demo) con Chrome headless vía CDP.
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const OUT = process.argv[2];
const PASS = process.env.DEMO_PASSWORD || 'demo-landing-2026';
const APP = 'http://localhost:5173';
const API = 'http://localhost:8000';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
mkdirSync(OUT, { recursive: true });

// Modo celular: node landing-capturas.mjs <salida> movil  -> capturas 390x844 del panel en su versión móvil (sufijo -movil)
const MOBILE = process.argv[3] === 'movil';
const SHOTS = MOBILE ? [
  { tenant: 'estudio-bella', file: 'bandeja', path: 'inbox/1', steps: [] },
  { tenant: 'estudio-bella', file: 'clientes', path: 'customers', steps: [] },
  { tenant: 'estudio-bella', file: 'crm', path: 'services/leads', steps: [] },
  { tenant: 'pupuseria-la-esquina', file: 'pedidos', path: 'restaurant', steps: [] },
] : [
  { tenant: 'estudio-bella', file: 'bandeja', steps: [['nav', 'Bandeja'], ['click', 'María López']] },
  { tenant: 'estudio-bella', file: 'clientes', steps: [['nav', 'Clientes']] },
  { tenant: 'estudio-bella', file: 'crm', steps: [['nav', 'Leads / CRM']] },
  { tenant: 'pupuseria-la-esquina', file: 'pedidos', steps: [['nav', 'Tablero']] },
];

const sleep = ms => new Promise(r => setTimeout(r, ms));
const profile = mkdtempSync(join(tmpdir(), 'zcap-'));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=9333', `--user-data-dir=${profile}`, '--hide-scrollbars', 'about:blank']);
let ws;
for (let i = 0; i < 40 && !ws; i++) {
  await sleep(250);
  try {
    const list = await (await fetch('http://127.0.0.1:9333/json')).json();
    const page = list.find(t => t.type === 'page');
    if (page) ws = new WebSocket(page.webSocketDebuggerUrl);
  } catch {}
}
await new Promise(r => ws.addEventListener('open', r));
let id = 0; const pending = new Map();
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const cdp = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const evalJs = async (expr) => (await cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result?.result?.value;

await cdp('Emulation.setDeviceMetricsOverride', MOBILE ? { width: 390, height: 844, deviceScaleFactor: 3, mobile: true } : { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false });
const clickText = (t, scope) => evalJs(`(() => { const els = [...document.querySelectorAll('${scope}')].filter(e => e.offsetParent && e.textContent.trim().startsWith(${JSON.stringify(t)})); const el = els[els.length-1]; if (!el) return false; el.click(); return true; })()`);

for (const s of SHOTS) {
  const login = await (await fetch(`${API}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: PASS, tenant: s.tenant }) })).json();
  if (!login.token) { console.log('login falló', s.tenant, JSON.stringify(login).slice(0, 200)); continue; }
  await cdp('Page.navigate', { url: `${APP}/` }); await sleep(1500);
  await evalJs(`localStorage.setItem('zenith_admin_token', ${JSON.stringify(JSON.stringify(login))}); localStorage.setItem('zenith_login_tenant', ${JSON.stringify(s.tenant)}); localStorage.setItem('zenith_cookie_notice_v1', '1'); true`);
  await cdp('Page.navigate', { url: `${APP}/${s.tenant}/${s.path || 'inbox'}` }); await sleep(3500);
  for (const [kind, text] of s.steps) {
    const ok = kind === 'nav' ? await clickText(text, 'button, a') : await clickText(text, 'button, [role=button], li, div');
    console.log(s.file, kind, text, ok);
    await sleep(2500);
  }
  const shot = await cdp('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(OUT, `${s.file}${MOBILE ? '-movil' : ''}.png`), Buffer.from(shot.result.data, 'base64'));
  console.log('guardada', s.file);
}
ws.close(); chrome.kill();
