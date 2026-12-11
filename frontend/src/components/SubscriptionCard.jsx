import React, { useEffect, useState } from 'react';
import { CreditCard, Loader2 } from 'lucide-react';

const STATUS = {
  TRIAL: 'Prueba gratis',
  ACTIVE: 'Activa',
  APPROVED: 'Activa',
  APPROVAL_PENDING: 'Pendiente de aprobación',
  SUSPENDED: 'Suspendida por pago fallido',
  CANCELLED: 'Cancelada',
  EXPIRED: 'Vencida',
};

const fmt = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('es-SV', { day: 'numeric', month: 'long', year: 'numeric' });
};

function UsageBar({ label, used, limit }) {
  const pct = Math.min(100, Math.round((used / limit) * 100));
  return (
    <div>
      <div className="flex justify-between text-[13px] text-zinc-400">
        <span>{label}</span>
        <span className="tabular-nums">{used.toLocaleString('en-US')} de {limit.toLocaleString('en-US')}</span>
      </div>
      <div className="mt-1 h-1.5 rounded-full bg-[#2e2e2e] overflow-hidden">
        <div className={`h-full ${pct >= 100 ? 'bg-rose-400' : 'bg-[#FAB61E]'}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

// Plan y estado de la suscripción de la empresa (Ajustes). apiFetch añade el token del panel.
export default function SubscriptionCard({ apiBase, apiFetch, tenantSlug }) {
  const [sub, setSub] = useState(undefined);
  const [usage, setUsage] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const load = () => apiFetch(`${apiBase}/api/billing/me`)
    .then(r => (r.ok ? r.json() : { subscription: null }))
    .then(d => { setUsage(d.usage || null); setSub(d.subscription || null); })
    .catch(() => setSub(null));

  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (sub === undefined) return null;

  const subscribeHref = `/?suscribir=${encodeURIComponent(tenantSlug || '')}#planes`;
  const isTrial = sub?.status === 'TRIAL';
  const daysLeft = isTrial && sub.paid_until
    ? Math.max(0, Math.ceil((new Date(sub.paid_until) - new Date()) / 86400000)) : null;
  const canCancel = sub && ['TRIAL', 'ACTIVE', 'APPROVED', 'APPROVAL_PENDING'].includes(sub.status);

  const cancel = async () => {
    if (!window.confirm(isTrial
      ? '¿Cancelar tu prueba gratis? Podrás usar el panel hasta que termine.'
      : '¿Cancelar tu suscripción? Mantienes el acceso hasta el fin del periodo pagado y no se te volverá a cobrar.')) return;
    setBusy(true); setMsg('');
    try {
      const res = await apiFetch(`${apiBase}/api/billing/cancel`, { method: 'POST' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(typeof body.detail === 'string' ? body.detail : 'No se pudo cancelar.');
      setMsg('Listo, quedó cancelada.');
      await load();
    } catch (e) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-[#1c1c1c] border border-[#2e2e2e] rounded-lg p-5">
      <div className="flex items-center gap-2 text-zinc-100 font-semibold">
        <CreditCard size={16} /> Suscripción
      </div>
      {!sub ? (
        <p className="mt-2 text-sm text-zinc-400">Esta empresa no tiene una suscripción en línea registrada. Si necesitas cambiar de plan, contáctanos.</p>
      ) : (
        <div className="mt-3 space-y-1 text-sm text-zinc-300">
          <p>Plan <b className="text-zinc-100">{sub.plan_name}</b>{sub.price != null && !isTrial ? ` · $${sub.price} ${sub.cycle === 'yearly' ? 'al año' : 'al mes'}` : ''}</p>
          <p>Estado: <b className="text-zinc-100">{STATUS[sub.status] || sub.status}</b></p>
          {isTrial && <p>Te quedan <b className="text-[#FAB61E]">{daysLeft} {daysLeft === 1 ? 'día' : 'días'}</b> de prueba (hasta el {fmt(sub.paid_until)}). Sin tarjeta: no se cobra nada si no te suscribes.</p>}
          {!isTrial && sub.next_billing_at && ['ACTIVE', 'APPROVED'].includes(sub.status) && <p>Próximo cobro: {fmt(sub.next_billing_at)}</p>}
          {sub.status === 'CANCELLED' && sub.paid_until && <p>Tienes acceso hasta el {fmt(sub.paid_until)}.</p>}
          {usage && (
            <div className="pt-3 space-y-3">
              <UsageBar label="Respuestas IA este mes" {...usage.ai_replies} />
              <UsageBar label="Usuarios" {...usage.users} />
              {usage.ai_replies.used >= usage.ai_replies.limit && (
                <p className="text-rose-300">Llegaste al límite: el asistente no responderá hasta el próximo mes o hasta que cambies de plan. Los mensajes siguen llegando a tu bandeja.</p>
              )}
            </div>
          )}
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {sub && ['TRIAL', 'CANCELLED', 'EXPIRED', 'SUSPENDED'].includes(sub.status) && (
          <a href={subscribeHref} className="h-9 px-4 inline-flex items-center rounded-md bg-[#FAB61E] text-[#040406] text-sm font-semibold">
            Suscribirme
          </a>
        )}
        {canCancel && (
          <button onClick={cancel} disabled={busy} className="h-9 px-4 inline-flex items-center gap-2 rounded-md border border-[#3a3a3a] text-sm text-zinc-300 hover:bg-[#262626] disabled:opacity-50">
            {busy && <Loader2 size={14} className="animate-spin" />} {isTrial ? 'Cancelar prueba' : 'Cancelar suscripción'}
          </button>
        )}
        <a href="/terminos" target="_blank" rel="noopener noreferrer" className="h-9 px-2 inline-flex items-center text-[13px] text-zinc-500 hover:text-zinc-300 underline">Términos</a>
      </div>
      {msg && <p className="mt-2 text-[13px] text-zinc-400">{msg}</p>}
    </div>
  );
}
