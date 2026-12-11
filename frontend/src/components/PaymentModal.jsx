import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, X } from 'lucide-react';

const PLANS = [['emprendedor', 'Emprendedor'], ['negocio', 'Negocio'], ['pro', 'Pro']];
const CYCLES = [['monthly', 'Mensual'], ['yearly', 'Anual']];

const fmt = (iso) => new Date(iso).toLocaleDateString('es-SV', { day: 'numeric', month: 'long', year: 'numeric' });

function Choice({ label, options, value, onChange }) {
  return (
    <div>
      <p className="text-[12px] text-zinc-400 mb-1.5">{label}</p>
      <div className="flex gap-2">
        {options.map(([id, text]) => (
          <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}
            className={`flex-1 h-9 rounded-md border text-xs font-medium ${value === id ? 'border-zinc-300 bg-zinc-800 text-zinc-100' : 'border-[#2e2e2e] text-zinc-400 hover:text-zinc-100'}`}>
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

// Superadmin: anota un pago recibido por fuera (efectivo, transferencia…) y activa el plan
export default function PaymentModal({ tenant, apiFetch, apiBase, themeColor, onClose, onDone }) {
  const [plan, setPlan] = useState('');
  const [cycle, setCycle] = useState('');
  const [quote, setQuote] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const url = `${apiBase}/api/billing/payments/${encodeURIComponent(tenant.slug)}`;

  const read = async (res) => {
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'No se pudo completar.');
    return data;
  };

  // El servidor calcula el monto; sin elegir nada propone el plan que la empresa ya tiene
  useEffect(() => {
    let cancelled = false;
    setQuote(null);
    setError('');
    apiFetch(`${url}?plan=${plan}&cycle=${cycle}`).then(read)
      .then(q => {
        if (cancelled) return;
        setQuote(q);
        if (!plan) setPlan(q.plan_key);
        if (!cycle) setCycle(q.cycle);
      })
      .catch(e => { if (!cancelled) setError(e.message); });
    return () => { cancelled = true; };
  }, [plan, cycle]); // eslint-disable-line react-hooks/exhaustive-deps

  const ready = quote && quote.plan_key === plan && quote.cycle === cycle;

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      const done = await read(await apiFetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan, cycle })
      }));
      onDone(`Pago registrado. «${tenant.name}» queda activa hasta el ${fmt(done.paid_until)}.`);
    } catch (e) {
      setError(e.message);
      setSaving(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Registrar pago">
      <div className="bg-[#171717] border border-[#2e2e2e] rounded-xl max-w-md w-full max-h-[90vh] overflow-y-auto shadow-2xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-zinc-100">Registrar pago</h3>
            <p className="text-[13px] text-zinc-400">{tenant.name}</p>
          </div>
          <button onClick={onClose} aria-label="Cerrar" className="p-1 text-zinc-400 hover:text-white"><X size={18} /></button>
        </div>

        <Choice label="Plan" options={PLANS} value={plan} onChange={setPlan} />
        <Choice label="Forma de pago" options={CYCLES} value={cycle} onChange={setCycle} />

        {ready && (
          <div className="rounded-md border border-[#2e2e2e] bg-[#121212] p-3 text-[13px] text-zinc-300 space-y-1.5">
            <div className="flex justify-between"><span>Plan {quote.plan_name} ({cycle === 'yearly' ? '1 año' : '1 mes'})</span><span className="tabular-nums">${quote.price}</span></div>
            <div className="flex justify-between">
              <span>Instalación</span>
              <span className="tabular-nums">
                {quote.setup_fee ? `$${quote.setup_fee}` : cycle === 'yearly' && quote.first_payment ? 'Gratis (anual)' : 'No se cobra'}
              </span>
            </div>
            <div className="flex justify-between border-t border-[#2e2e2e] pt-1.5 text-zinc-100 font-semibold"><span>Total a cobrar</span><span className="tabular-nums">${quote.total}</span></div>
            <p className="pt-1 text-zinc-400">Quedará activa hasta el {fmt(quote.paid_until)}.</p>
          </div>
        )}
        {!ready && !error && <p className="text-[13px] text-zinc-500 flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> Calculando…</p>}
        {error && <p className="text-[13px] text-rose-300">{error}</p>}

        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="h-9 px-3 rounded-md border border-[#2e2e2e] text-xs text-zinc-300 hover:text-white">Cancelar</button>
          <button onClick={save} disabled={!ready || saving} className="h-9 px-4 rounded-md text-xs font-semibold text-black disabled:opacity-50 inline-flex items-center gap-2" style={{ backgroundColor: themeColor }}>
            {saving && <Loader2 size={14} className="animate-spin" />}
            {ready ? `Ya recibí $${quote.total}` : 'Registrar pago'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
