import React, { useCallback, useEffect, useState } from 'react';
import { CalendarClock, Inbox, Loader2, Mail, MessageCircle, RefreshCw, Sparkles, X } from 'lucide-react';

const PLANS = [['emprendedor', 'Emprendedor'], ['negocio', 'Negocio'], ['pro', 'Pro']];
const DEFAULT_DAYS = 7;
const MAX_DAYS = 90;
const slugify = (t) => (t || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');
const fmt = (iso, time = true) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('es-SV', time ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium' });
};
const field = 'w-full h-9 bg-[#121212] border border-[#2e2e2e] rounded-md px-2.5 text-sm text-zinc-100 outline-none focus:border-zinc-500';
const card = 'bg-[#171717] border border-[#2e2e2e] rounded-lg';

// Superadmin: solicitudes de demo de la página de ventas y empresas en prueba.
// «Crear y activar prueba» da de alta la empresa con los datos del cliente, arranca su prueba con los días
// elegidos y le envía el correo para crear su contraseña. Al vencer, el servidor pausa la empresa solo.
export default function DemoRequests({ apiFetch, apiBase, themeColor = '#3ecf8e' }) {
  const [items, setItems] = useState([]);
  const [trials, setTrials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAll, setShowAll] = useState(false);
  const [editing, setEditing] = useState(null); // { request_id, company, slug, email, plan, days }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [adjust, setAdjust] = useState({}); // tenant -> días escritos

  const load = useCallback(() => {
    setLoading(true);
    Promise.all([
      apiFetch(`${apiBase}/api/billing/demo-requests`).then(r => (r.ok ? r.json() : { items: [] })).catch(() => ({ items: [] })),
      apiFetch(`${apiBase}/api/billing/trials`).then(r => (r.ok ? r.json() : { items: [] })).catch(() => ({ items: [] })),
    ]).then(([d, t]) => { setItems(d.items || []); setTrials(t.items || []); })
      .finally(() => setLoading(false));
  }, [apiFetch, apiBase]);
  useEffect(() => { load(); }, [load]);

  const pending = items.filter(i => (i.status || 'pending') === 'pending');
  const shown = showAll ? items : pending;

  const open = (r) => {
    setError('');
    setEditing({ request_id: r.request_id, company: r.company, slug: slugify(r.company), email: r.email, plan: r.plan_key || 'negocio', days: DEFAULT_DAYS });
  };

  const activate = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const res = await apiFetch(`${apiBase}/api/billing/demo-requests/${editing.request_id}/activate`, {
        method: 'POST',
        body: JSON.stringify({ slug: editing.slug, plan: editing.plan, company: editing.company, email: editing.email, days: Number(editing.days) }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(typeof body.detail === 'string' ? body.detail : 'No se pudo crear la empresa.');
      const inv = body.admin_invitation || {};
      setNotice(`Empresa «${body.tenant_slug}» creada con ${editing.days} días de prueba (hasta el ${fmt(body.trial_ends, false)}). `
        + (inv.link
          ? `No se pudo enviar el correo (${inv.error || 'sin servicio de correo'}); comparte este enlace con el administrador: ${inv.link}`
          : `${editing.email} quedó como administrador y recibió su invitación por correo.`));
      setEditing(null);
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const discard = async (r) => {
    if (!window.confirm(`¿Descartar la solicitud de «${r.company}»?`)) return;
    await apiFetch(`${apiBase}/api/billing/demo-requests/${r.request_id}/discard`, { method: 'POST' });
    load();
  };

  const setDays = async (tenant, days) => {
    const n = Number(days);
    if (!Number.isInteger(n) || n < 0 || n > MAX_DAYS) { setNotice(`Escribe un número de días entre 0 y ${MAX_DAYS}.`); return; }
    if (n === 0 && !window.confirm(`¿Terminar ya la prueba de «${tenant}»? La empresa se pausará.`)) return;
    const res = await apiFetch(`${apiBase}/api/billing/trials/${encodeURIComponent(tenant)}/days`, { method: 'POST', body: JSON.stringify({ days: n }) });
    const body = await res.json().catch(() => ({}));
    setNotice(res.ok
      ? (n === 0 ? `La prueba de «${tenant}» terminó y la empresa quedó pausada.` : `La prueba de «${tenant}» ahora termina el ${fmt(body.trial_ends, false)}.`)
      : (typeof body.detail === 'string' ? body.detail : 'No se pudo ajustar la prueba.'));
    setAdjust(a => ({ ...a, [tenant]: '' }));
    load();
  };

  return (
    <div className="space-y-6 max-w-6xl pb-16 animate-fadeIn">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center text-black" style={{ backgroundColor: themeColor }}><Inbox size={18} /></div>
            <h1 className="text-xl font-semibold tracking-tight text-zinc-100">Solicitudes de demo</h1>
          </div>
          <p className="text-sm text-zinc-400 mt-1 max-w-2xl">
            Personas que pidieron una demo en la página de ventas. Con un botón creas su empresa con los datos que dejaron y activas su prueba gratis; al terminar, la empresa se pausa sola hasta que se suscriba.
          </p>
        </div>
        <button onClick={load} disabled={loading} title="Recargar" className="self-start p-2 rounded-md border border-[#2e2e2e] bg-[#171717] text-zinc-400 hover:text-zinc-100 disabled:opacity-50">
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>

      {notice && (
        <div className="flex items-start gap-2 text-sm text-zinc-200 bg-[#1c1c1c] border border-[#2e2e2e] rounded-lg p-3">
          <span className="flex-1">{notice}</span>
          <button onClick={() => setNotice('')} aria-label="Cerrar" className="text-zinc-500 hover:text-white"><X size={14} /></button>
        </div>
      )}

      {/* Solicitudes */}
      <section className={card}>
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[#2e2e2e]">
          <div className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
            Solicitudes
            {pending.length > 0 && <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full text-black" style={{ backgroundColor: themeColor }}>{pending.length} nuevas</span>}
          </div>
          <button onClick={() => setShowAll(v => !v)} className="text-[12px] text-zinc-400 hover:text-zinc-100">
            {showAll ? 'Ver solo pendientes' : 'Ver todas'}
          </button>
        </div>
        {loading && !items.length ? (
          <p className="px-4 py-4 text-sm text-zinc-500 flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> Cargando…</p>
        ) : shown.length === 0 ? (
          <p className="px-4 py-4 text-sm text-zinc-500">No hay solicitudes {showAll ? '' : 'pendientes'}.</p>
        ) : (
          <ul className="divide-y divide-[#262626]">
            {shown.map(r => {
              const status = r.status || 'pending';
              const wa = (r.phone || '').replace(/\D/g, '');
              return (
                <li key={r.request_id || r.created_at} className="px-4 py-3 flex flex-col md:flex-row md:items-center gap-3">
                  <div className="flex-1 min-w-0 text-sm">
                    <p className="text-zinc-100 font-medium truncate">{r.company} <span className="text-zinc-500 font-normal">· {r.name}</span></p>
                    <p className="text-[12px] text-zinc-400 flex flex-wrap gap-x-3">
                      <span className="inline-flex items-center gap-1"><Mail size={12} />{r.email}</span>
                      <span className="inline-flex items-center gap-1"><MessageCircle size={12} />{r.phone}</span>
                      {r.plan_key && <span>Plan: {r.plan_key}</span>}
                      <span>{fmt(r.created_at)}</span>
                    </p>
                    {r.message && <p className="mt-1 text-[12px] text-zinc-400 line-clamp-2">{r.message}</p>}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {status === 'created' && <span className="text-[12px] text-emerald-400">Creada: {r.tenant}</span>}
                    {status === 'discarded' && <span className="text-[12px] text-zinc-500">Descartada</span>}
                    {wa && <a href={`https://wa.me/${wa.length === 8 ? `503${wa}` : wa}`} target="_blank" rel="noopener noreferrer"
                      className="h-8 px-2.5 inline-flex items-center rounded-md border border-[#2e2e2e] text-[12px] text-zinc-300 hover:bg-[#262626]">WhatsApp</a>}
                    {status === 'pending' && r.request_id && (
                      <>
                        <button onClick={() => discard(r)} className="h-8 px-2.5 rounded-md text-[12px] text-zinc-400 hover:text-zinc-100">Descartar</button>
                        <button onClick={() => open(r)} className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md text-[12px] font-semibold text-black" style={{ backgroundColor: themeColor }}>
                          <Sparkles size={13} /> Crear y activar prueba
                        </button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Empresas en prueba */}
      <section className={card}>
        <div className="flex items-center gap-2 px-4 py-3 border-b border-[#2e2e2e] text-sm font-semibold text-zinc-100">
          <CalendarClock size={15} /> Empresas en prueba
        </div>
        {trials.length === 0 ? (
          <p className="px-4 py-4 text-sm text-zinc-500">Ninguna empresa está en prueba.</p>
        ) : (
          <ul className="divide-y divide-[#262626]">
            {trials.map(t => (
              <li key={t.tenant} className="px-4 py-3 flex flex-col md:flex-row md:items-center gap-3">
                <div className="flex-1 min-w-0 text-sm">
                  <p className="text-zinc-100 font-medium">{t.tenant} <span className="text-zinc-500 font-normal">· {t.email} · plan {t.plan_key}</span></p>
                  <p className={`text-[12px] ${t.expired ? 'text-rose-400' : t.days_left <= 3 ? 'text-amber-300' : 'text-zinc-400'}`}>
                    {t.expired
                      ? `Prueba vencida el ${fmt(t.paid_until, false)} · empresa ${t.active ? 'aún activa (se pausa en minutos)' : 'pausada'}`
                      : `Quedan ${t.days_left} ${t.days_left === 1 ? 'día' : 'días'} · termina el ${fmt(t.paid_until)}`}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <label className="text-[12px] text-zinc-400">Días desde hoy</label>
                  <input type="number" min={0} max={MAX_DAYS} value={adjust[t.tenant] ?? ''} placeholder={String(t.days_left)}
                    onChange={e => setAdjust(a => ({ ...a, [t.tenant]: e.target.value }))}
                    className="w-20 h-8 bg-[#121212] border border-[#2e2e2e] rounded-md px-2 text-sm text-zinc-100 outline-none" />
                  <button onClick={() => setDays(t.tenant, adjust[t.tenant])} disabled={adjust[t.tenant] === undefined || adjust[t.tenant] === ''}
                    className="h-8 px-3 rounded-md border border-[#2e2e2e] text-[12px] text-zinc-200 hover:bg-[#262626] disabled:opacity-40">Ajustar</button>
                  <button onClick={() => setDays(t.tenant, 0)} className="h-8 px-2.5 rounded-md text-[12px] text-rose-300 hover:text-rose-200">Terminar</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {editing && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={activate} className="w-full max-w-md bg-[#1c1c1c] border border-[#2e2e2e] rounded-lg p-5 space-y-3">
            <div className="flex items-start justify-between">
              <h2 className="text-sm font-semibold text-zinc-100">Crear empresa y activar prueba</h2>
              <button type="button" onClick={() => setEditing(null)} aria-label="Cerrar" className="text-zinc-400 hover:text-white"><X size={16} /></button>
            </div>
            <p className="text-[12px] text-zinc-400">Datos tomados de la solicitud; puedes corregirlos antes de crear.</p>
            <label className="block text-[12px] text-zinc-300">Nombre de la empresa
              <input className={`${field} mt-1`} value={editing.company} onChange={e => setEditing(v => ({ ...v, company: e.target.value }))} />
            </label>
            <label className="block text-[12px] text-zinc-300">Identificador (enlace /auth/…)
              <input className={`${field} mt-1 font-mono`} value={editing.slug} onChange={e => setEditing(v => ({ ...v, slug: slugify(e.target.value) || e.target.value.toLowerCase() }))} />
            </label>
            <label className="block text-[12px] text-zinc-300">Correo del dueño
              <input type="email" className={`${field} mt-1`} value={editing.email} onChange={e => setEditing(v => ({ ...v, email: e.target.value }))} />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-[12px] text-zinc-300">Plan de la prueba
                <select className={`${field} mt-1`} value={editing.plan} onChange={e => setEditing(v => ({ ...v, plan: e.target.value }))}>
                  {PLANS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
                </select>
              </label>
              <label className="block text-[12px] text-zinc-300">Días de prueba
                <input type="number" min={1} max={MAX_DAYS} className={`${field} mt-1`} value={editing.days} onChange={e => setEditing(v => ({ ...v, days: e.target.value }))} />
              </label>
            </div>
            <p className="text-[12px] text-zinc-500">Al terminar los días, la empresa se pausa automáticamente hasta que se suscriba.</p>
            {error && <p className="text-[12px] text-rose-300">{error}</p>}
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setEditing(null)} className="h-9 px-3 rounded-md text-sm text-zinc-400 hover:text-zinc-100">Cancelar</button>
              <button type="submit" disabled={busy || !(Number(editing.days) >= 1 && Number(editing.days) <= MAX_DAYS)}
                className="h-9 px-4 inline-flex items-center gap-2 rounded-md text-sm font-semibold text-black disabled:opacity-50" style={{ backgroundColor: themeColor }}>
                {busy && <Loader2 size={14} className="animate-spin" />} Crear y enviar acceso
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
