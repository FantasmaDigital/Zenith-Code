import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Globe, Hand, Loader2, Mail, MapPin, Menu, MessageCircle, Plus, ShieldCheck, Wrench, X } from 'lucide-react';
import { LegalLinks } from './LegalPages';

const API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:8000';

// Datos de contacto comercial (configurables en el build: VITE_SALES_WHATSAPP=50370000000, VITE_SALES_EMAIL=ventas@...)
const SALES_WHATSAPP = (import.meta.env.VITE_SALES_WHATSAPP || '').replace(/\D/g, '');
const SALES_EMAIL = import.meta.env.VITE_SALES_EMAIL || '';

// Marca: Zenith es una app de Fantasma Digital (fondo casi negro, ámbar, Space Grotesk)
const ACCENT = '#FAB61E';
const ON_ACCENT = '#040406';
const BG = '#040406';
const HEADING = { fontFamily: "'Space Grotesk', Inter, system-ui, sans-serif" };

const waLink = (text) => `https://wa.me/${SALES_WHATSAPP}?text=${encodeURIComponent(text)}`;
const contactHref = (text) => (SALES_WHATSAPP ? waLink(text) : SALES_EMAIL ? `mailto:${SALES_EMAIL}?subject=${encodeURIComponent(text)}` : '#planes');

export function ZenithLogo({ size = 32 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" role="img" aria-label="Zenith">
      <path d="M60 8a52 52 0 1 1-26.5 96.8L12 112l7.4-20.5A52 52 0 0 1 60 8z" fill="#FAB61E" />
      <path d="M38 36h46v10L54 74h31v10H36V74l30-28H38z" fill="#040406" />
    </svg>
  );
}


// Respaldo si la API no responde: los mismos planes del backend (sin botón de PayPal)
const FALLBACK = {
  enabled: false, trial_enabled: false, client_id: '', trial_days: 7, setup_fee: 49,
  plans: [
    { key: 'emprendedor', name: 'Emprendedor', monthly: 19, yearly: 190, items: ['1 número de WhatsApp', 'Asistente IA con tu información', 'Bandeja y clientes', '1,000 respuestas IA al mes', '2 usuarios'] },
    { key: 'negocio', name: 'Negocio', monthly: 39, yearly: 390, featured: true, items: ['Todo lo del Emprendedor', '1 módulo: pedidos, citas/CRM o fidelidad', 'Memoria de clientes y automatizaciones', '3,000 respuestas IA al mes', '5 usuarios'] },
    { key: 'pro', name: 'Pro', monthly: 79, yearly: 790, items: ['Todos los módulos: inventario, caja, DTE y fidelidad', 'API oficial de WhatsApp (opcional)', '8,000 respuestas IA al mes', '15 usuarios', 'Soporte prioritario'] },
  ],
};

const slugify = (text) => (text || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');

// Carga el SDK de PayPal una sola vez por client_id
let sdkPromise = null;
function loadPayPal(clientId) {
  if (window.paypal) return Promise.resolve(window.paypal);
  if (!sdkPromise) {
    sdkPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(clientId)}&vault=true&intent=subscription&currency=USD`;
      s.onload = () => resolve(window.paypal);
      s.onerror = () => { sdkPromise = null; reject(new Error('No se pudo cargar PayPal.')); };
      document.head.appendChild(s);
    });
  }
  return sdkPromise;
}

const input = 'w-full h-10 bg-white/[0.03] border border-white/[0.08] rounded-lg px-3 text-sm text-zinc-100 placeholder:text-zinc-600 outline-none focus:border-white/30 transition-colors';
const PRIMARY = { backgroundColor: '#f7f8f8', color: '#000' };

function TermsCheck({ checked, onChange }) {
  return (
    <label className="flex items-start gap-2 text-[12px] text-zinc-500">
      <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} className="mt-0.5 accent-zinc-200" />
      <span>Acepto los <a href="/terminos" target="_blank" rel="noopener noreferrer" className="underline text-zinc-200">Términos y condiciones</a> y la <a href="/privacidad" target="_blank" rel="noopener noreferrer" className="underline text-zinc-200">Política de privacidad</a>.</span>
    </label>
  );
}

// Solicitud de demo: no crea nada; el equipo contacta y da de alta la empresa (con su prueba de 7 días) manualmente
function DemoForm({ plan, config, onClose }) {
  const [f, setF] = useState({ name: '', company: '', email: '', phone: '', message: '' });
  const [terms, setTerms] = useState(false);
  const [state, setState] = useState('form'); // form | sending | done
  const [error, setError] = useState('');
  const set = (k) => (e) => setF(v => ({ ...v, [k]: e.target.value }));
  const ok = terms && f.name.trim().length >= 2 && f.company.trim().length >= 2
    && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.trim()) && f.phone.replace(/\D/g, '').length >= 8;

  const submit = async (e) => {
    e.preventDefault();
    if (!ok || state === 'sending') return;
    setState('sending'); setError('');
    try {
      const res = await fetch(`${API_BASE}/api/public/demo-request`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...f, plan: plan?.key || '' }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.status === 429) throw new Error('Demasiadas solicitudes. Intenta más tarde o escríbenos directamente.');
      if (!res.ok) throw new Error(typeof body.detail === 'string' ? body.detail : 'No se pudo enviar tu solicitud.');
      setState('done');
    } catch (err) {
      setError(err.message); setState('form');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true" aria-label="Solicitar una demo">
      <div className="w-full sm:max-w-md max-h-[92vh] overflow-y-auto bg-[#0f1011] border border-white/[0.08] rounded-t-2xl sm:rounded-2xl p-6 sm:p-7 shadow-2xl" style={{ fontFamily: 'Inter, system-ui, sans-serif', letterSpacing: '-0.01em' }}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-xl font-medium text-zinc-100">Solicitar una demo</h3>
            <p className="mt-1 text-sm text-zinc-500">{plan ? `Plan ${plan.name} · ` : ''}Te mostramos Zenith y, si te convence, activamos tu prueba de {config.trial_days} días.</p>
          </div>
          <button onClick={onClose} aria-label="Cerrar" className="p-1 text-zinc-400 hover:text-white"><X size={18} /></button>
        </div>
        {state === 'done' ? (
          <div className="mt-6 space-y-4">
            <p className="text-sm text-zinc-200">¡Gracias! Recibimos tu solicitud. Te contactaremos por WhatsApp o correo para agendar la demo.</p>
            <button onClick={onClose} className="w-full h-11 rounded-lg text-sm font-medium" style={PRIMARY}>Cerrar</button>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
            <label className="block text-[13px] text-zinc-400">Tu nombre
              <input className={`${input} mt-1`} value={f.name} onChange={set('name')} autoFocus maxLength={120} autoComplete="name" />
            </label>
            <label className="block text-[13px] text-zinc-400">Nombre de tu negocio
              <input className={`${input} mt-1`} value={f.company} onChange={set('company')} maxLength={160} placeholder="Pupusería Ana" />
            </label>
            <label className="block text-[13px] text-zinc-400">WhatsApp
              <input type="tel" className={`${input} mt-1`} value={f.phone} onChange={set('phone')} maxLength={30} autoComplete="tel" placeholder="7000 0000" />
            </label>
            <label className="block text-[13px] text-zinc-400">Correo
              <input type="email" className={`${input} mt-1`} value={f.email} onChange={set('email')} maxLength={160} autoComplete="email" placeholder="tu@correo.com" />
            </label>
            <label className="block text-[13px] text-zinc-400">¿Qué te gustaría resolver? (opcional)
              <textarea className={`${input} mt-1 h-20 py-2`} value={f.message} onChange={set('message')} maxLength={1000} />
            </label>
            <TermsCheck checked={terms} onChange={setTerms} />
            {error && <p className="text-[13px] text-rose-300">{error}</p>}
            <button type="submit" disabled={!ok || state === 'sending'} className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-lg text-sm font-medium disabled:opacity-40" style={PRIMARY}>
              {state === 'sending' && <Loader2 size={16} className="animate-spin" />} Solicitar demo
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

// upgradeSlug: empresa que ya existe en prueba gratis y ahora se suscribe (solo PayPal, sin crear otra empresa)
function Checkout({ plan, cycle, config, onClose, upgradeSlug = '' }) {
  const [company, setCompany] = useState('');
  const [slug, setSlug] = useState(upgradeSlug);
  const [slugTouched, setSlugTouched] = useState(Boolean(upgradeSlug));
  const [email, setEmail] = useState('');
  const [terms, setTerms] = useState(false);
  const [slugState, setSlugState] = useState({ checking: false, available: null, detail: '' });
  const [step, setStep] = useState('form'); // form | pay | activating | done | trial | error
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const buttonsRef = useRef(null);
  const dataRef = useRef({});
  const price = cycle === 'yearly' ? plan.yearly : plan.monthly;
  const paypalPlanId = cycle === 'yearly' ? plan.paypal_plan_yearly : plan.paypal_plan_monthly;
  const canPayPal = Boolean(config.enabled && paypalPlanId);
  const trialEnabled = config.trial_enabled !== false && !upgradeSlug;

  useEffect(() => { if (!slugTouched) setSlug(slugify(company)); }, [company, slugTouched]);

  // Comprobación del identificador antes de pagar (no aplica al suscribir una empresa en prueba)
  useEffect(() => {
    if (upgradeSlug) return undefined;
    if (!slug || slug.length < 2) { setSlugState({ checking: false, available: null, detail: '' }); return undefined; }
    setSlugState(s => ({ ...s, checking: true }));
    const t = setTimeout(() => {
      fetch(`${API_BASE}/api/public/billing/slug?slug=${encodeURIComponent(slug)}`)
        .then(r => r.json())
        .then(d => setSlugState({ checking: false, available: Boolean(d.available), detail: d.detail || '' }))
        .catch(() => setSlugState({ checking: false, available: null, detail: 'No se pudo comprobar.' }));
    }, 350);
    return () => clearTimeout(t);
  }, [slug, upgradeSlug]);

  const emailOk = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim());
  const canSubmit = terms && emailOk && (upgradeSlug
    ? true
    : company.trim().length >= 2 && slugState.available === true);
  const [sending, setSending] = useState(false);

  const collect = () => {
    dataRef.current = { company: (company.trim() || upgradeSlug), slug, email: email.trim(), accepted_terms: true };
  };

  const toPay = (e) => {
    e?.preventDefault();
    if (!canSubmit || !canPayPal) return;
    collect();
    setStep('pay');
  };

  const startTrial = async (e) => {
    e.preventDefault();
    if (!canSubmit || sending) return;
    if (!trialEnabled) { toPay(); return; }
    collect();
    setSending(true);
    try {
      const res = await fetch(`${API_BASE}/api/public/billing/trial`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...dataRef.current, plan: plan.key, cycle }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.status === 429) throw new Error('Demasiados intentos. Espera un momento y vuelve a intentar.');
      if (!res.ok) throw new Error(typeof body.detail === 'string' ? body.detail : 'No se pudo crear tu prueba.');
      setResult(body);
      setStep('trial');
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

  useEffect(() => {
    if (step !== 'pay' || !buttonsRef.current) return undefined;
    let cancelled = false;
    buttonsRef.current.innerHTML = '';
    loadPayPal(config.client_id).then(paypal => {
      if (cancelled || !paypal) return;
      paypal.Buttons({
        style: { shape: 'rect', color: 'gold', layout: 'vertical', label: 'subscribe' },
        createSubscription: (data, actions) => actions.subscription.create({ plan_id: paypalPlanId }),
        onApprove: async (data) => {
          setStep('activating');
          try {
            const res = await fetch(`${API_BASE}/api/public/billing/activate`, {
              method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ subscription_id: data.subscriptionID, ...dataRef.current })
            });
            const body = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(typeof body.detail === 'string' ? body.detail : 'No se pudo activar tu cuenta.');
            setResult(body);
            setStep('done');
          } catch (err) {
            setError(`${err.message} Tu suscripción quedó registrada en PayPal; escríbenos y la activamos de inmediato.`);
            setStep('error');
          }
        },
        onError: () => { setError('PayPal no pudo completar la suscripción. Intenta de nuevo.'); setStep('error'); },
      }).render(buttonsRef.current);
    }).catch(err => { setError(err.message); setStep('error'); });
    return () => { cancelled = true; };
  }, [step, config.client_id, paypalPlanId]);

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true" aria-label={`Suscripción al plan ${plan.name}`}>
      <div className="w-full sm:max-w-md max-h-[92vh] overflow-y-auto bg-[#0f1011] border border-white/[0.08] rounded-t-2xl sm:rounded-2xl p-6 sm:p-7 shadow-2xl" style={{ fontFamily: 'Inter, system-ui, sans-serif', letterSpacing: '-0.01em' }}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-xl font-medium text-zinc-100">Plan {plan.name}</h3>
            <p className="mt-1 text-sm text-zinc-500">${price} {cycle === 'yearly' ? 'al año' : 'al mes'}{upgradeSlug ? ` · empresa «${upgradeSlug}»` : ` · ${config.trial_days} días gratis`}</p>
          </div>
          <button onClick={onClose} aria-label="Cerrar" className="p-1 text-zinc-400 hover:text-white"><X size={18} /></button>
        </div>
        <p className="mt-2 text-[13px] text-zinc-300">
          {cycle === 'yearly'
            ? 'Instalación gratis por pagar el año.'
            : `Primer cobro, después de la prueba: $${price + config.setup_fee} (primer mes + $${config.setup_fee} de instalación, una sola vez). Luego $${price} al mes.`}
        </p>

        {step === 'form' && upgradeSlug && (
          <form onSubmit={toPay} className="mt-6 space-y-4" noValidate>
            <p className="text-sm text-zinc-300">Suscribe tu empresa para seguir usando Zenith. Si tu prueba ya terminó, se reactiva en cuanto confirmemos tu pago.</p>
            <label className="block text-[13px] text-zinc-400">Correo con el que te registraste
              <input type="email" className={`${input} mt-1`} value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" autoFocus maxLength={160} placeholder="tu@correo.com" />
            </label>
            <TermsCheck checked={terms} onChange={setTerms} />
            {canPayPal ? (
              <button type="submit" disabled={!canSubmit} className="w-full h-11 rounded-lg text-sm font-medium disabled:opacity-40" style={PRIMARY}>
                Continuar al pago
              </button>
            ) : (
              <a href={contactHref(`Hola, quiero suscribir mi empresa ${upgradeSlug} al plan ${plan.name} de Zenith`)}
                className="w-full h-11 inline-flex items-center justify-center rounded-lg text-sm font-medium" style={PRIMARY}>
                Escríbenos para activar tu plan
              </a>
            )}
          </form>
        )}

        {step === 'form' && !upgradeSlug && (
          <form onSubmit={startTrial} className="mt-6 space-y-4" noValidate>
            <label className="block text-[13px] text-zinc-400">Nombre de tu negocio
              <input className={`${input} mt-1`} value={company} onChange={e => setCompany(e.target.value)} autoFocus maxLength={160} placeholder="Pupusería Ana" />
            </label>
            <label className="block text-[13px] text-zinc-400">Identificador (tu enlace de acceso)
              <input className={`${input} mt-1 font-mono`} value={slug} maxLength={40} autoCapitalize="none" spellCheck={false}
                onChange={e => { setSlugTouched(true); setSlug(slugify(e.target.value) || e.target.value.toLowerCase()); }} placeholder="pupuseria-ana" />
              <span className={`block mt-1 text-[12px] ${slugState.available === false ? 'text-rose-400' : 'text-zinc-500'}`}>
                {slugState.checking ? 'Comprobando…'
                  : slugState.available === true ? `Entrarás en ${window.location.host}/auth/${slug}`
                    : slugState.detail || 'Solo minúsculas, números y guiones.'}
              </span>
            </label>
            <label className="block text-[13px] text-zinc-400">Tu correo (para entrar y recibir avisos)
              <input type="email" className={`${input} mt-1`} value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" maxLength={160} placeholder="tu@correo.com" />
            </label>
            <TermsCheck checked={terms} onChange={setTerms} />
            {error && <p className="text-[13px] text-rose-300">{error}</p>}
            {trialEnabled ? (
              <>
                <button type="submit" disabled={!canSubmit || sending} className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-lg text-sm font-medium disabled:opacity-40" style={PRIMARY}>
                  {sending && <Loader2 size={16} className="animate-spin" />} Empezar mis {config.trial_days} días gratis
                </button>
                <p className="text-[12px] text-zinc-500">Sin tarjeta. Al terminar la prueba eliges si te suscribes; si no, tu panel se pausa y no se cobra nada.</p>
                {canPayPal && (
                  <button type="button" onClick={toPay} disabled={!canSubmit} className="w-full h-10 rounded-lg border border-white/[0.08] bg-white/[0.04] hover:bg-white/[0.08] text-sm disabled:opacity-40">
                    Prefiero suscribirme ya con PayPal
                  </button>
                )}
              </>
            ) : (
              <button type="submit" disabled={!canSubmit} className="w-full h-11 rounded-lg text-sm font-medium disabled:opacity-40" style={PRIMARY}>
                Continuar al pago
              </button>
            )}
          </form>
        )}

        {step === 'trial' && result && (
          <div className="mt-6 space-y-4">
            <p className="text-sm text-zinc-200">¡Listo! Tu prueba gratis de {config.trial_days} días empezó. Te enviamos un correo a {dataRef.current.email} para crear tu contraseña; puede tardar unos minutos y a veces llega a spam.</p>
            <a href={`/auth/${result.tenant_slug}`} className="w-full h-11 inline-flex items-center justify-center rounded-lg text-sm font-medium" style={PRIMARY}>
              Ir a mi acceso
            </a>
          </div>
        )}

        {step === 'pay' && (
          <div className="mt-6 space-y-4">
            <p className="text-sm text-zinc-300">Suscríbete con PayPal o con tarjeta. El primer cobro será dentro de {config.trial_days} días; puedes cancelar antes sin costo.</p>
            <div ref={buttonsRef} className="min-h-[120px] bg-white rounded-md p-3" />
            <button onClick={() => setStep('form')} className="text-[13px] text-zinc-400 hover:text-white">Volver</button>
          </div>
        )}

        {step === 'activating' && (
          <p className="mt-6 flex items-center gap-2 text-sm text-zinc-300"><Loader2 size={16} className="animate-spin" /> Creando tu panel…</p>
        )}

        {step === 'done' && result && (
          <div className="mt-6 space-y-4">
            {result.upgraded ? (
              <p className="text-sm text-zinc-200">¡Gracias! Tu suscripción quedó activa y tu panel sigue funcionando con el plan {plan.name}.</p>
            ) : <p className="text-sm text-zinc-200">¡Listo! Tu panel está creado. Revisa tu correo ({dataRef.current.email}) para crear tu contraseña; puede tardar unos minutos y a veces llega a spam.</p>}
            <a href={`/auth/${result.tenant_slug}`} className="w-full h-11 inline-flex items-center justify-center rounded-lg text-sm font-medium" style={PRIMARY}>
              Ir a mi acceso
            </a>
          </div>
        )}

        {step === 'error' && (
          <div className="mt-6 space-y-4">
            <p className="text-sm text-rose-300">{error}</p>
            <a href={contactHref(`Hola, tuve un problema al suscribirme al plan ${plan.name} de Zenith`)} className="text-sm underline text-zinc-200">Escríbenos</a>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Landing al estilo Linear: negro plano, títulos enormes, el producto como protagonista
// ---------------------------------------------------------------------------
const INTER = { fontFamily: "Inter, system-ui, sans-serif", letterSpacing: '-0.022em' };
const PAGE_BG = '#08090a';
const LINE = 'border-white/[0.08]';
// Título blanco que se desvanece a gris, como en Linear
const TITLE_GRADIENT = { backgroundImage: 'linear-gradient(180deg, #f7f8f8 30%, rgba(247,248,248,0.55))', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' };

function Reveal({ children, delay = 0, className = '', as: Tag = 'div' }) {
  const ref = useRef(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || !('IntersectionObserver' in window)) { setShown(true); return undefined; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setShown(true); io.disconnect(); } }, { threshold: 0.1 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <Tag ref={ref} className={`transition-[opacity,transform,filter] duration-[900ms] ease-[cubic-bezier(.16,1,.3,1)] ${shown ? 'opacity-100 translate-y-0 blur-0' : 'opacity-0 translate-y-4 blur-[6px]'} ${className}`}
      style={{ transitionDelay: `${delay}ms` }}>
      {children}
    </Tag>
  );
}

const Avatar = ({ name, color }) => (
  <span className="w-6 h-6 shrink-0 rounded-full flex items-center justify-center text-[10px] font-semibold text-black" style={{ background: color }}>
    {name.split(' ').map(w => w[0]).slice(0, 2).join('')}
  </span>
);

// ---------- Ilustraciones de líneas para las tarjetas ----------
const Iso = ({ children }) => (
  <svg viewBox="0 0 200 140" className="w-full h-40" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="1">{children}</svg>
);
const ILLUSTRATIONS = {
  ai: (
    <Iso>
      {[0, 1, 2, 3].map(i => <path key={i} d={`M100 ${30 + i * 14} l50 22 -50 22 -50 -22z`} opacity={1 - i * 0.2} />)}
      <circle cx="100" cy="52" r="10" stroke="#FAB61E" />
      <path d="M50 52v42 M150 52v42 M100 74v42" opacity=".3" />
    </Iso>
  ),
  inbox: (
    <Iso>
      {[0, 1, 2].map(i => <rect key={i} x={40 + i * 10} y={30 + i * 22} width="110" height="34" rx="6" opacity={0.4 + i * 0.3} />)}
      <circle cx="72" cy="91" r="5" stroke="#FAB61E" /><path d="M84 88h50 M84 95h32" />
    </Iso>
  ),
  modules: (
    <Iso>
      {[[70, 40], [110, 40], [90, 60], [70, 80], [110, 80]].map(([x, y], i) => (
        <g key={i} opacity={i === 2 ? 1 : 0.55}>
          <path d={`M${x} ${y} l20 -10 20 10 -20 10z`} stroke={i === 2 ? '#FAB61E' : undefined} />
          <path d={`M${x} ${y}v18 l20 10 20 -10 v-18 M${x + 20} ${y + 10}v18`} />
        </g>
      ))}
    </Iso>
  ),
};

const CARDS = [
  { key: 'ai', title: 'Un asistente que sí conoce tu negocio', text: 'Responde con tus precios, horarios y políticas reales. Entiende notas de voz e imágenes.' },
  { key: 'inbox', title: 'Una bandeja para todo el equipo', text: 'La IA resuelve lo rutinario y te pasa el chat cuando hace falta una persona.' },
  { key: 'modules', title: 'Módulos según tu rubro', text: 'Citas, pedidos, inventario, caja, fidelidad y facturación electrónica.' },
];


// Progreso de scroll de un elemento: 0 cuando asoma por abajo, 1 cuando su centro llega al centro de la pantalla
function useScrollProgress(ref) {
  const [p, setP] = useState(0);
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setP(1); return undefined; }
    let raf = 0;
    const update = () => {
      raf = 0;
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight;
      const center = r.top + r.height / 2;
      setP(Math.max(0, Math.min(1, (vh + r.height / 2 - center) / (vh / 2 + r.height / 2))));
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => { window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); cancelAnimationFrame(raf); };
  }, [ref]);
  return p;
}

const ease = (t) => 1 - Math.pow(1 - t, 3);

// Parallax de todo el sitio: cada elemento con data-speed se desplaza según su distancia al centro de la pantalla.
// speed > 0 = va más lento que el scroll (fondo); speed < 0 = más rápido (primer plano). Un solo listener para todo.
function useParallax() {
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    let raf = 0;
    let els = [];
    const collect = () => { els = [...document.querySelectorAll('[data-speed]')]; };
    const update = () => {
      raf = 0;
      const vh = window.innerHeight;
      const mobile = window.innerWidth < 768;
      for (const el of els) {
        const r = el.getBoundingClientRect();
        if (r.bottom < -vh || r.top > vh * 2) continue;
        const delta = (r.top + r.height / 2 - vh / 2);
        const raw = parseFloat(el.dataset.speed);
        if (mobile && raw < 0) { el.style.transform = ''; continue; }
        const speed = raw * (mobile ? 0.5 : 1);
        const limit = raw > 0 ? 160 : 48; // los fondos viajan más; el contenido apenas, para no encimarse
        const y = Math.max(-limit, Math.min(limit, delta * speed));
        el.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
      }
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    collect(); update();
    const mo = new MutationObserver(() => { collect(); onScroll(); });
    mo.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => { mo.disconnect(); window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); cancelAnimationFrame(raf); };
  }, []);
}

// Progreso de scroll dentro de un bloque alto con contenido fijo (sticky): 0 al entrar, 1 al terminar de recorrerlo
function usePinProgress(ref) {
  const [p, setP] = useState(0);
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const span = r.height - window.innerHeight;
      setP(span > 0 ? Math.max(0, Math.min(1, -r.top / span)) : 0);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => { window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); cancelAnimationFrame(raf); };
  }, [ref]);
  return p;
}

const clamp01 = (v) => Math.max(0, Math.min(1, v));

// Hero inmersivo: el video queda fijo y crece hasta llenar la pantalla mientras bajas
function HeroStage() {
  const ref = useRef(null);
  const p = usePinProgress(ref);
  const grow = ease(clamp01(p / 0.7));
  const out = clamp01((p - 0.8) / 0.2);
  return (
    <div ref={ref} className="relative hidden md:block h-[220vh] -mt-10">
      <div className="sticky top-0 h-screen flex items-center justify-center overflow-hidden [perspective:2000px]">
        <div aria-hidden="true" className="absolute inset-0" style={{ background: `radial-gradient(ellipse 60% 50% at 50% 55%, rgba(255,255,255,${0.02 + grow * 0.03}), transparent 70%)` }} />
        {/* Nunca se escala por encima de 1 y, ya quieto, va sin transformación: así el navegador lo pinta nítido */}
        <div className="relative w-[min(1440px,95vw)]"
          style={{ transform: grow > 0.97 && out === 0 ? 'none' : `translateY(${(1 - grow) * 40 - out * 60}px) rotateX(${(1 - grow) * 20}deg) scale(${0.7 + grow * 0.3 - out * 0.06})`, opacity: 1 - out * 0.6 }}>
          <DemoVideo />
        </div>
        <p className="absolute bottom-10 left-1/2 -translate-x-1/2 text-[13px] text-zinc-500 tracking-wide" style={{ opacity: 1 - grow }}>
          Desliza para entrar al panel ↓
        </p>
      </div>
    </div>
  );
}

// Funciones como recorrido: la captura ocupa la pantalla como fondo y cambia de vista mientras el texto avanza
function FeatureStage({ rows, onDemo }) {
  const ref = useRef(null);
  const p = usePinProgress(ref);
  const n = rows.length;
  const pos = p * n;
  const active = Math.min(n - 1, Math.floor(pos));
  // la primera vista ya está al entrar y la última se queda al salir
  const edge = (d, i) => (i === 0 ? Math.max(d, 0) : i === n - 1 ? Math.min(d, 0) : d);
  return (
    <div ref={ref} className="relative hidden lg:block" style={{ height: `${n * 120 + 30}vh` }}>
      <div className="sticky top-0 h-screen overflow-hidden">
        {/* Capturas a pantalla completa, desbordando por la derecha */}
        <div className="absolute inset-0 [perspective:2400px]">
          {rows.map((r, i) => {
            const d = edge(pos - i - 0.5, i); // -0.5..0.5 mientras está activa
            const t = clamp01(1 - Math.abs(d) * 1.7 + 0.15);
            const local = clamp01(pos - i); // avance dentro de su tramo: acercamiento lento tipo Ken Burns
            return (
              <div key={r.title} className="absolute top-1/2 left-[max(40%,520px)] w-[80vw] max-w-none"
                style={{ opacity: t, zIndex: i === active ? 2 : 1,
                  transform: `translateY(calc(-50% + ${-d * 90}px)) translateZ(${(t - 1) * 300}px) rotateY(${d * -8}deg) scale(${0.94 + local * 0.06})`,
                  filter: `blur(${(1 - t) * 8}px)` }}>
                <div className="rounded-[26px] border border-white/[0.12] bg-[#0f1011] p-2.5 shadow-[0_60px_160px_-20px_rgba(0,0,0,0.95)]">
                  <img src={r.src} alt={r.alt} loading="lazy" width="2400" height="1260" className="block w-full h-auto rounded-[18px]" />
                </div>
              </div>
            );
          })}
        </div>
        {/* Velo para que el texto se lea sobre la captura */}
        <div aria-hidden="true" className="absolute inset-0 z-[3] pointer-events-none"
          style={{ background: `linear-gradient(90deg, ${PAGE_BG} 0%, ${PAGE_BG} max(34%, 470px), rgba(8,9,10,0.75) max(42%, 540px), rgba(8,9,10,0.1) max(56%, 660px), transparent max(66%, 760px)), linear-gradient(0deg, ${PAGE_BG}, transparent 18%), linear-gradient(180deg, ${PAGE_BG}, transparent 14%)` }} />
        {/* Texto */}
        <div className="relative z-[4] h-full max-w-[1400px] mx-auto px-10 flex items-center">
          <div className="relative w-[420px] h-[380px]">
            {rows.map((r, i) => {
              const d = edge(pos - i - 0.5, i);
              const vis = clamp01(1 - Math.abs(d) * 2.2 + 0.35);
              return (
                <div key={r.title} className="absolute inset-0 flex flex-col justify-center will-change-transform"
                  style={{ opacity: vis, transform: `translateY(${-d * 140}px)`, pointerEvents: i === active ? 'auto' : 'none' }}>
                  <p className="text-[14px] text-[#FAB61E] inline-flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-[#FAB61E]" />{r.eyebrow}</p>
                  <h3 className="mt-4 text-[3.6rem] leading-[1] font-semibold tracking-[-0.045em] text-white">{r.title}</h3>
                  <p className="mt-6 text-zinc-200 text-[18px] leading-relaxed">{r.text}</p>
                  <button onClick={onDemo} className="mt-8 self-start inline-flex items-center gap-1.5 text-[15px] text-[#FAB61E] hover:text-[#ffc94d]">
                    Verlo en una demo <ArrowRight size={16} />
                  </button>
                </div>
              );
            })}
          </div>
          <div className="absolute left-10 bottom-12 flex gap-2">
            {rows.map((r, i) => (
              <span key={r.title} className="h-1 rounded-full transition-all duration-500" style={{ width: i === active ? 36 : 12, background: i === active ? '#FAB61E' : 'rgba(255,255,255,0.18)' }} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// Barra de progreso de lectura, cursor propio (punto + anillo con inercia que se adapta a lo que señalas),
// botones magnéticos e inclinación 3D de tarjetas. Solo con mouse; en táctil o con movimiento reducido no se activa el cursor.
function ImmersiveLayer() {
  const bar = useRef(null);
  const dot = useRef(null);
  const ring = useRef(null);
  const label = useRef(null);
  useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const fine = window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;
    const custom = fine && !reduce;
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const h = document.documentElement.scrollHeight - window.innerHeight;
        if (bar.current) bar.current.style.transform = `scaleX(${h > 0 ? window.scrollY / h : 0})`;
      });
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });

    // --- estado del cursor ---
    const mouse = { x: innerWidth / 2, y: innerHeight / 2 };
    const r = { x: mouse.x, y: mouse.y, w: 36, h: 36, rad: 18 };
    let target = null;      // { el, kind: 'magnet' | 'view' | 'text' }
    let magnet = null;      // botón que se está atrayendo
    let visible = false;
    let pressed = false;
    let loop = 0;
    if (custom) document.documentElement.classList.add('zenith-cursor');

    const kindOf = (el) => {
      if (!el?.closest) return null;
      if (el.closest('input, textarea, select, [contenteditable="true"]')) return { el: null, kind: 'text' };
      const m = el.closest('a, button, [role="tab"], summary, label');
      if (m) return { el: m, kind: 'magnet' };
      return null;
    };

    const releaseMagnet = () => {
      if (magnet) { magnet.style.transform = ''; magnet.style.transition = 'transform .45s cubic-bezier(.16,1,.3,1)'; magnet = null; }
    };

    const tick = () => {
      loop = requestAnimationFrame(tick);
      let tx = mouse.x, ty = mouse.y, tw = 36, th = 36, trad = 18, fill = 'rgba(255,255,255,0)', border = 'rgba(255,255,255,0.45)';
      let dotScale = 1, text = '', ease = 0.18;
      if (target?.kind === 'magnet' && target.el) {
        const b = target.el.getBoundingClientRect();
        const small = b.width < 220 && b.height < 70;
        if (small) {
          // el anillo envuelve el botón y lo sigue mientras el botón se deja atraer
          const cx = b.left + b.width / 2, cy = b.top + b.height / 2;
          const pull = 0.22;
          const ox = (mouse.x - cx) * pull, oy = (mouse.y - cy) * pull;
          if (magnet !== target.el) { releaseMagnet(); magnet = target.el; magnet.style.transition = 'transform .2s ease-out'; }
          magnet.style.transform = `translate3d(${ox.toFixed(1)}px, ${oy.toFixed(1)}px, 0)`;
          tx = cx + ox; ty = cy + oy; tw = b.width + 14; th = b.height + 12;
          trad = Math.min(th / 2, parseFloat(getComputedStyle(target.el).borderRadius) + 6 || 12);
          fill = 'rgba(255,255,255,0.06)'; border = 'rgba(255,255,255,0.35)'; dotScale = 0; ease = 0.22;
        } else {
          releaseMagnet();
          tw = th = 56; trad = 28; fill = 'rgba(255,255,255,0.08)'; border = 'rgba(255,255,255,0.3)'; dotScale = 0.6;
        }
      } else {
        releaseMagnet();
      }
      if (pressed) { tw *= 0.86; th *= 0.86; }
      r.x += (tx - r.x) * ease; r.y += (ty - r.y) * ease;
      r.w += (tw - r.w) * 0.2; r.h += (th - r.h) * 0.2; r.rad += (trad - r.rad) * 0.2;
      const hide = !visible || target?.kind === 'text';
      if (ring.current) {
        const st = ring.current.style;
        st.transform = `translate3d(${(r.x - r.w / 2).toFixed(1)}px, ${(r.y - r.h / 2).toFixed(1)}px, 0)`;
        st.width = `${r.w.toFixed(1)}px`; st.height = `${r.h.toFixed(1)}px`; st.borderRadius = `${r.rad.toFixed(1)}px`;
        st.background = fill; st.borderColor = border; st.opacity = hide ? '0' : '1';
      }
      if (dot.current) {
        dot.current.style.transform = `translate3d(${mouse.x - 3}px, ${mouse.y - 3}px, 0) scale(${hide ? 0 : dotScale})`;
      }
      if (label.current) { label.current.textContent = text; label.current.style.opacity = text ? '1' : '0'; }
    };

    const onMove = (e) => {
      mouse.x = e.clientX; mouse.y = e.clientY;
      if (!visible) { visible = true; r.x = mouse.x; r.y = mouse.y; }
      target = kindOf(e.target);
      if (reduce) return;
      const card = e.target.closest?.('[data-tilt]');
      document.querySelectorAll('[data-tilt][data-tilting]').forEach(c => {
        if (c !== card) { c.style.transform = ''; c.removeAttribute('data-tilting'); }
      });
      if (card) {
        const b = card.getBoundingClientRect();
        const x = (e.clientX - b.left) / b.width - 0.5;
        const y = (e.clientY - b.top) / b.height - 0.5;
        card.setAttribute('data-tilting', '');
        card.style.transform = `perspective(900px) rotateX(${(-y * 7).toFixed(2)}deg) rotateY(${(x * 9).toFixed(2)}deg) translateZ(6px)`;
      }
    };
    const onDown = (e) => {
      pressed = true;
      if (!custom) return;
      // onda al hacer clic
      const w = document.createElement('span');
      w.setAttribute('aria-hidden', 'true');
      w.className = 'zenith-click-ripple';
      w.style.left = `${e.clientX}px`; w.style.top = `${e.clientY}px`;
      document.body.appendChild(w);
      setTimeout(() => w.remove(), 650);
    };
    const onUp = () => { pressed = false; };
    const onLeave = () => { visible = false; target = null; };

    window.addEventListener('mousemove', onMove, { passive: true });
    if (custom) {
      window.addEventListener('mousedown', onDown, { passive: true });
      window.addEventListener('mouseup', onUp, { passive: true });
      document.documentElement.addEventListener('mouseleave', onLeave);
      loop = requestAnimationFrame(tick);
    }
    return () => {
      window.removeEventListener('scroll', onScroll); window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mousedown', onDown); window.removeEventListener('mouseup', onUp);
      document.documentElement.removeEventListener('mouseleave', onLeave);
      document.documentElement.classList.remove('zenith-cursor');
      releaseMagnet();
      cancelAnimationFrame(raf); cancelAnimationFrame(loop);
    };
  }, []);
  return (
    <>
      <div ref={bar} aria-hidden="true" className="fixed top-0 inset-x-0 h-[2px] z-50 origin-left" style={{ background: 'linear-gradient(90deg, #FAB61E, #ffd46b)', transform: 'scaleX(0)' }} />
      <div ref={ring} aria-hidden="true" className="zenith-cursor-ring pointer-events-none fixed top-0 left-0 z-[100] border flex items-center justify-center"
        style={{ width: 36, height: 36, opacity: 0, transition: 'opacity .25s, background-color .25s, border-color .25s' }}>
        <span ref={label} className="text-[13px] font-semibold text-black transition-opacity duration-200" style={{ opacity: 0 }} />
      </div>
      <div ref={dot} aria-hidden="true" className="zenith-cursor-dot pointer-events-none fixed top-0 left-0 z-[101] w-1.5 h-1.5 rounded-full bg-[#FAB61E]"
        style={{ transform: 'scale(0)', transition: 'transform .15s ease-out' }} />
    </>
  );
}

// Luz ámbar de fondo que flota a otra velocidad que el contenido
function Glow({ className = '', speed = 0.35, strength = 0.09 }) {
  return (
    <div aria-hidden="true" data-speed={speed} className={`pointer-events-none absolute -z-10 w-[700px] h-[500px] rounded-full blur-3xl will-change-transform ${className}`}
      style={{ background: `radial-gradient(ellipse at center, rgba(255,255,255,${strength * 0.35}), transparent 70%)` }} />
  );
}

// Sección estilo Apple: texto centrado y una captura grande que crece, se endereza y se desplaza con el scroll
function FeatureShowcase({ eyebrow, title, text, src, alt, story, onDemo }) {
  const Story = STORIES[story];
  const textRef = useRef(null);
  const imgRef = useRef(null);
  const pt = ease(useScrollProgress(textRef));
  const pi = ease(useScrollProgress(imgRef));
  return (
    <div className={`border-t ${LINE} overflow-hidden`}>
      <div className="max-w-[1400px] mx-auto px-6 pt-32 pb-24 sm:pt-40 sm:pb-32">
        <div ref={textRef} className="max-w-3xl mx-auto text-center will-change-transform"
          style={{ opacity: pt, transform: `translateY(${(1 - pt) * 60}px)` }}>
          <p className="text-[14px] text-[#FAB61E] inline-flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-[#FAB61E]" />{eyebrow}</p>
          <h3 className="mt-5 text-[2.6rem] sm:text-[4.2rem] leading-[1.02] font-medium tracking-[-0.04em]" style={TITLE_GRADIENT}>{title}</h3>
          <p className="mt-6 text-zinc-400 text-[18px] sm:text-[20px] leading-relaxed max-w-2xl mx-auto">{text}</p>
          <button onClick={onDemo} className="mt-8 inline-flex items-center gap-1.5 text-[15px] text-[#FAB61E] hover:text-[#ffc94d]">
            Verlo en una demo <ArrowRight size={16} />
          </button>
        </div>
        {Story && <Story />}
        <div ref={imgRef} className={`relative mt-16 sm:mt-20 [perspective:2200px] ${Story ? 'hidden md:block' : ''}`}>
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-[10%] -top-10 h-2/3 blur-3xl"
            style={{ background: 'radial-gradient(ellipse at center, rgba(255,255,255,0.04), transparent 70%)', opacity: pi, transform: `translateY(${(1 - pi) * -80}px)` }} />
          <div className="relative origin-bottom will-change-transform"
            style={{ transform: `translateY(${(1 - pi) * 120}px) rotateX(${(1 - pi) * 22}deg) scale(${0.82 + pi * 0.18})`, opacity: 0.25 + pi * 0.75 }}>
            <div className="rounded-none sm:rounded-[22px] border-y sm:border border-white/[0.12] bg-[#0f1011] p-0 sm:p-2 shadow-[0_40px_120px_-20px_rgba(0,0,0,0.9)]">
              <div className="overflow-hidden sm:rounded-2xl aspect-square sm:aspect-auto">
                <img src={src} alt={alt} loading="lazy" width="2400" height="1260" className="block w-full h-full sm:h-auto object-cover object-[22%_0%]" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// Recorrido real del panel (grabado con las empresas demo); sin sonido, en bucle
function DemoVideo({ className = '', crop = false }) {
  return (
    <div className={`rounded-xl border border-white/[0.1] bg-[#0f1011] p-1.5 shadow-2xl shadow-black/60 ${className}`}>
      <video onLoadedMetadata={(e) => { e.currentTarget.playbackRate = 1.8; }} onPlay={(e) => { e.currentTarget.playbackRate = 1.8; }} src="/video/demo.mp4" poster="/video/demo-poster.jpg" autoPlay muted loop playsInline preload="metadata"
        width="1440" height="900" aria-label="Recorrido por el panel de Zenith: bandeja, clientes, CRM y pedidos"
        className={crop ? 'block w-full aspect-[4/3] object-cover object-[62%_40%] rounded-lg' : 'block w-full h-auto rounded-lg'} />
    </div>
  );
}

// ── Historias animadas solo para celular: HTML nítido en vez de capturas del panel de escritorio ──
function useStorySteps(total, interval = 850) {
  const ref = useRef(null);
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setStep(total); return undefined; }
    const el = ref.current;
    let timer = 0;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting || timer) return;
      io.disconnect();
      timer = setInterval(() => setStep((s) => { if (s + 1 >= total) clearInterval(timer); return Math.min(total, s + 1); }), interval);
    }, { threshold: 0.45 });
    if (el) io.observe(el);
    return () => { io.disconnect(); clearInterval(timer); };
  }, [total, interval]);
  return [ref, step];
}

const shownCls = (on) => `transition-all duration-500 ease-out ${on ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'}`;

function StoryShell({ title, subtitle, badge, children, refEl }) {
  return (
    <div ref={refEl} className="md:hidden mt-12 -mx-2 rounded-3xl border border-white/[0.1] bg-[#0f1011] shadow-[0_40px_100px_-20px_rgba(0,0,0,0.9)] overflow-hidden text-left">
      <div className="flex items-center gap-3 px-5 py-4 border-b border-white/[0.07]">
        <div className="w-10 h-10 rounded-full bg-white/[0.08] grid place-items-center text-[15px] font-medium text-zinc-200">{title[0]}</div>
        <div className="flex-1 min-w-0">
          <p className="text-[16px] font-medium text-white truncate">{title}</p>
          <p className="text-[13px] text-zinc-500">{subtitle}</p>
        </div>
        {badge}
      </div>
      <div className="px-4 py-5 space-y-3 min-h-[300px]">{children}</div>
    </div>
  );
}

function Bubble({ me, on, children, meta }) {
  return (
    <div className={`flex ${me ? 'justify-end' : 'justify-start'} ${shownCls(on)}`}>
      <div className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-[15.5px] leading-snug ${me ? 'bg-[#FAB61E]/[0.14] text-[#ffe3a3] rounded-br-md' : 'bg-white/[0.07] text-zinc-100 rounded-bl-md'}`}>
        {me && <p className="text-[11px] uppercase tracking-wider text-[#FAB61E]/80 mb-0.5">IA · Zenith</p>}
        {children}
        {meta && <p className="text-[11px] text-zinc-500 mt-1 text-right">{meta}</p>}
      </div>
    </div>
  );
}

function Typing({ on }) {
  if (!on) return null;
  return (
    <div className="flex justify-end"><div className="rounded-2xl rounded-br-md bg-[#FAB61E]/[0.1] px-4 py-3 flex gap-1">
      {[0, 1, 2].map((i) => <span key={i} className="w-1.5 h-1.5 rounded-full bg-[#FAB61E]/70 animate-bounce" style={{ animationDelay: `${i * 120}ms` }} />)}
    </div></div>
  );
}

function ResultChip({ on, children }) {
  return (
    <div className={`flex justify-center pt-2 ${shownCls(on)}`}>
      <span className="inline-flex items-center gap-2 rounded-full bg-emerald-500/[0.12] border border-emerald-400/25 text-emerald-300 text-[14px] px-4 py-2">
        <Check size={15} /> {children}
      </span>
    </div>
  );
}

function HeroChatStory() {
  const [ref, s] = useStorySteps(7);
  return (
    <StoryShell refEl={ref} title="María López" subtitle="WhatsApp · ahora"
      badge={<span className={`text-[12px] rounded-full px-2.5 py-1 bg-white/[0.06] text-zinc-300 ${shownCls(s >= 2)}`}>IA respondió en 3 s</span>}>
      <Bubble on={s >= 1} meta="4:12 p. m.">Hola, ¿tienen cita para mañana en la tarde?</Bubble>
      <Typing on={s === 2} />
      <Bubble me on={s >= 3}>¡Hola María! Tengo libre a las 2:00 y a las 4:30 p. m. ¿Cuál te queda mejor?</Bubble>
      <Bubble on={s >= 4}>A las 4:30 porfa 🙏</Bubble>
      <Typing on={s === 5} />
      <Bubble me on={s >= 6}>Listo, quedaste agendada mañana a las 4:30 p. m. ✅</Bubble>
      <ResultChip on={s >= 7}>Cita agendada · mañana 4:30 p. m.</ResultChip>
    </StoryShell>
  );
}

function CitasStory() {
  const [ref, s] = useStorySteps(4);
  const rows = [['María López', 'Corte y peinado', 'Mañana 4:30 p. m.'], ['Ana Martínez', 'Uñas acrílicas', 'Sábado 10:00 a. m.'], ['Lucía Flores', 'Tinte completo', 'Viernes 2:00 p. m.']];
  return (
    <StoryShell refEl={ref} title="Citas agendadas" subtitle="Estudio Bella · esta semana"
      badge={<span className="text-[13px] text-[#FAB61E] tabular-nums">{Math.min(s, 3)} nuevas</span>}>
      {rows.map(([n, what, when], i) => (
        <div key={n} className={`flex items-center gap-3 rounded-2xl bg-white/[0.05] px-4 py-3.5 ${shownCls(s > i)}`}>
          <div className="w-9 h-9 rounded-full bg-white/[0.08] grid place-items-center text-[14px] text-zinc-200">{n[0]}</div>
          <div className="flex-1 min-w-0"><p className="text-[15.5px] text-white">{n}</p><p className="text-[13.5px] text-zinc-400">{what}</p></div>
          <span className="text-[13px] text-emerald-300 text-right">{when}</span>
        </div>
      ))}
      <ResultChip on={s >= 4}>Agendadas por la IA, sin llamadas</ResultChip>
    </StoryShell>
  );
}

function PedidosStory() {
  const [ref, s] = useStorySteps(5, 900);
  const status = s >= 4 ? ['Listo', 'text-emerald-300 bg-emerald-500/[0.12]'] : s >= 3 ? ['En cocina', 'text-[#FAB61E] bg-[#FAB61E]/[0.12]'] : ['Nuevo', 'text-sky-300 bg-sky-500/[0.12]'];
  return (
    <StoryShell refEl={ref} title="Sofía Ramírez" subtitle="Pedido #1042 · para llevar"
      badge={<span className={`text-[13px] rounded-full px-3 py-1 transition-colors duration-500 ${status[1]}`}>{status[0]}</span>}>
      <Bubble on={s >= 1}>Quiero 4 pupusas revueltas y 2 horchatas para llevar</Bubble>
      <div className={`rounded-2xl bg-white/[0.05] px-4 py-3.5 space-y-1.5 text-[15px] ${shownCls(s >= 2)}`}>
        <div className="flex justify-between text-zinc-200"><span>4 × Pupusa revuelta</span><span className="tabular-nums">$4.00</span></div>
        <div className="flex justify-between text-zinc-200"><span>2 × Horchata</span><span className="tabular-nums">$2.50</span></div>
        <div className="flex justify-between border-t border-white/[0.08] pt-2 text-white font-medium"><span>Total</span><span className="tabular-nums">$6.50</span></div>
      </div>
      <Bubble me on={s >= 3}>¡Con gusto Sofía! Tu pedido ya está en cocina 🫓</Bubble>
      <ResultChip on={s >= 5}>Pasó solo al tablero de cocina</ResultChip>
    </StoryShell>
  );
}

function ClientesStory() {
  const [ref, s] = useStorySteps(5);
  const facts = ['Prefiere citas por la tarde', 'Siempre pide corte y peinado con Karla', 'Cliente desde hace 4 meses'];
  return (
    <StoryShell refEl={ref} title="María López" subtitle="+503 7012 3456 · 12 visitas"
      badge={<span className="text-[12px] rounded-full px-2.5 py-1 bg-[#FAB61E]/[0.12] text-[#FAB61E]">Frecuente</span>}>
      <p className={`text-[13px] uppercase tracking-wider text-zinc-500 ${shownCls(s >= 1)}`}>Lo que la IA recuerda</p>
      {facts.map((f, i) => (
        <div key={f} className={`flex items-start gap-3 rounded-2xl bg-white/[0.05] px-4 py-3 text-[15.5px] text-zinc-100 ${shownCls(s >= i + 2)}`}>
          <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#FAB61E] shrink-0" />{f}
        </div>
      ))}
      <ResultChip on={s >= 5}>La próxima vez la atiende como a una conocida</ResultChip>
    </StoryShell>
  );
}

const STORIES = { citas: CitasStory, pedidos: PedidosStory, clientes: ClientesStory };

const FEATURE_ROWS = [
  {
    eyebrow: 'Citas y reservas', title: 'Tu agenda se llena sola',
    text: 'El asistente ofrece horarios, confirma la cita y la deja registrada en tu CRM con la fecha. Tú solo ves las reuniones agendadas.',
    story: 'citas', src: '/screens/crm-zoom.png', alt: 'CRM de Zenith con citas agendadas',
  },
  {
    eyebrow: 'Pedidos', title: 'Pedidos tomados sin errores',
    text: 'Arma el pedido con tu menú o catálogo, confirma el total y lo pasa al tablero de cocina con todos los datos.',
    story: 'pedidos', src: '/screens/pedidos-zoom.png', alt: 'Tablero de pedidos de Zenith',
  },
  {
    eyebrow: 'Clientes', title: 'Cada cliente con su ficha',
    text: 'Zenith guarda la conversación completa y lo que la IA aprende de cada persona, para atenderla mejor la próxima vez.',
    story: 'clientes', src: '/screens/clientes-zoom.png', alt: 'Lista de clientes de Zenith',
  },
];

// Solo datos que el servicio garantiza (sin cifras de resultados que no podamos respaldar)
const STATS = [['24/7', 'atención sin pausas'], ['Voz e imagen', 'la IA entiende audios y fotos'], ['Sin contrato', 'cancela cuando quieras'], ['1 panel', 'para todo tu negocio']];

// ---------- Confianza: rubros, antes/después, pasos, testimonios, garantías, cálculo, FAQ ----------
const RUBROS = [
  { key: 'salon', label: 'Salones y spa', chat: [['c', 'Hola, ¿tienen espacio mañana para uñas?'], ['a', '¡Hola! Mañana tengo 9:00 a. m. y 2:00 p. m. ¿Cuál te queda mejor?'], ['c', 'A las 2 porfa'], ['a', 'Listo ✅ Te agendé mañana a las 2:00 p. m. Te recuerdo un día antes.']], points: ['Agenda y confirma citas solo', 'Recordatorios para que no te dejen plantada', 'Historial de cada clienta'] },
  { key: 'resto', label: 'Restaurantes', chat: [['c', 'Quiero 2 pupusas revueltas y una horchata'], ['a', 'Perfecto: 2 revueltas ($1.00 c/u) + horchata ($1.25). Total $3.25. ¿Para llevar o a domicilio?'], ['c', 'A domicilio'], ['a', '¿Me compartes tu ubicación? Tu pedido ya pasó a cocina 🍽️']], points: ['Toma pedidos con tu menú y precios reales', 'Manda la orden a cocina con todos los datos', 'Caja e inventario conectados'] },
  { key: 'clinica', label: 'Clínicas y consultorios', chat: [['c', 'Buenas, ¿cuánto cuesta la consulta general?'], ['a', 'La consulta general cuesta $25. ¿Deseas agendar? Hay espacio el jueves a las 10:30 a. m.'], ['c', 'Sí, a nombre de Carlos Pérez'], ['a', 'Agendado, Carlos. Recuerda llegar 10 minutos antes 🩺']], points: ['Responde precios y requisitos al instante', 'Agenda por doctor y especialidad', 'Tu equipo toma el chat cuando hace falta'] },
  { key: 'tienda', label: 'Tiendas', chat: [['c', '¿Tienen estos tenis en talla 8? (foto)'], ['a', 'Sí 🙌 Ese modelo en talla 8 está disponible a $45. ¿Te lo apartamos?'], ['c', 'Sí, ¿hacen envíos?'], ['a', 'Enviamos a todo el país por $3.50. ¿Me das tu dirección?']], points: ['Entiende fotos de productos', 'Consulta tu inventario antes de prometer', 'Programa de puntos para que vuelvan'] },
];

function Rubros({ onDemo }) {
  const [active, setActive] = useState(RUBROS[0].key);
  const r = RUBROS.find(x => x.key === active);
  return (
    <section id="rubros" className={`relative isolate overflow-hidden border-t ${LINE} scroll-mt-16`}>
      <Glow className="right-[-200px] top-20" speed={0.3} />
      <div className="max-w-[1200px] mx-auto px-6 py-28">
        <Reveal>
          <h2 data-speed="-0.06" className="will-change-transform max-w-3xl text-[2rem] sm:text-5xl leading-[1.08] font-medium tracking-[-0.03em]" style={TITLE_GRADIENT}>Mira cómo atendería tu negocio</h2>
          <p className="mt-5 max-w-xl text-zinc-400 text-[17px]">Elige tu rubro y ve una conversación real del asistente.</p>
        </Reveal>
        <div className="mt-10 flex flex-wrap gap-2" role="tablist" aria-label="Rubro">
          {RUBROS.map(x => (
            <button key={x.key} role="tab" aria-selected={active === x.key} onClick={() => setActive(x.key)}
              className={`h-9 px-4 rounded-full text-[13px] font-medium border transition-colors ${active === x.key ? 'bg-white/[0.1] border-white/20 text-zinc-100' : `${LINE} text-zinc-500 hover:text-zinc-200`}`}>
              {x.label}
            </button>
          ))}
        </div>
        <div className="mt-8 grid md:grid-cols-2 gap-8 items-start">
          <div data-tilt className={`rounded-2xl border ${LINE} bg-[#0f1011] p-5 space-y-2.5 text-[14px] transition-transform duration-200 ease-out`}>
            {r.chat.map(([from, text], i) => (
              <p key={`${r.key}-${i}`} className={`max-w-[85%] px-3 py-2 rounded-lg ${from === 'c' ? 'bg-white/[0.05] text-zinc-300' : 'ml-auto bg-[#FAB61E]/[0.12] border border-[#FAB61E]/20 text-zinc-100'}`}>{text}</p>
            ))}
          </div>
          <div>
            <ul className="space-y-4 text-[16px] text-zinc-300">
              {r.points.map(p => <li key={p} className="flex gap-3"><Check size={18} className="shrink-0 mt-0.5 text-[#FAB61E]" />{p}</li>)}
            </ul>
            <button onClick={onDemo} className="mt-8 inline-flex items-center gap-1.5 text-sm text-zinc-300 hover:text-white">
              Quiero verlo con mi negocio <ArrowRight size={15} />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

const BEFORE_AFTER = [
  ['Clientes que escriben de noche y nadie contesta', 'Respuesta inmediata, a cualquier hora'],
  ['Copiar y pegar precios y horarios todo el día', 'La IA responde con tu información real'],
  ['Citas y pedidos anotados en papel o en la memoria', 'Todo queda en la agenda y en el panel'],
  ['Un solo celular para todo el equipo', 'Bandeja compartida: cada quien ve sus chats'],
];

function BeforeAfter() {
  return (
    <section className={`relative isolate overflow-hidden border-t ${LINE}`}>
      <Glow className="left-[-260px] top-10" speed={0.4} />
      <div className="max-w-[1200px] mx-auto px-6 py-28">
        <Reveal>
          <h2 data-speed="-0.06" className="will-change-transform max-w-3xl text-[2rem] sm:text-5xl leading-[1.08] font-medium tracking-[-0.03em]" style={TITLE_GRADIENT}>Antes y con Zenith</h2>
        </Reveal>
        <div className={`mt-12 grid md:grid-cols-2 rounded-2xl border ${LINE} overflow-hidden`}>
          <div className="p-8 bg-white/[0.01]">
            <p className="text-[13px] text-zinc-500 uppercase tracking-wider">Antes</p>
            <ul className="mt-6 space-y-4 text-[15px] text-zinc-500">
              {BEFORE_AFTER.map(([b]) => <li key={b} className="flex gap-3"><X size={16} className="shrink-0 mt-1 text-rose-400/70" />{b}</li>)}
            </ul>
          </div>
          <div className={`p-8 bg-white/[0.035] border-t md:border-t-0 md:border-l ${LINE}`}>
            <p className="text-[13px] text-[#FAB61E] uppercase tracking-wider">Con Zenith</p>
            <ul className="mt-6 space-y-4 text-[15px] text-zinc-200">
              {BEFORE_AFTER.map(([b, a]) => <li key={b} className="flex gap-3"><Check size={16} className="shrink-0 mt-1 text-[#FAB61E]" />{a}</li>)}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

function HowToStart({ trialDays, onDemo }) {
  const steps = [
    ['Solicita tu demo', 'Nos dejas tus datos y te mostramos Zenith funcionando con un negocio como el tuyo.'],
    ['Lo configuramos contigo', 'Cargamos tus precios, horarios y políticas, y conectamos tu WhatsApp. No necesitas saber de tecnología.'],
    [`${trialDays} días gratis`, 'Tu asistente empieza a atender. Pruébalo sin tarjeta; si te convence, eliges tu plan.'],
  ];
  return (
    <section className={`relative isolate overflow-hidden border-t ${LINE}`}>
      <Glow className="right-[-240px] top-40" speed={0.25} />
      <div className="max-w-[1200px] mx-auto px-6 py-28">
        <Reveal>
          <h2 data-speed="-0.06" className="will-change-transform max-w-3xl text-[2rem] sm:text-5xl leading-[1.08] font-medium tracking-[-0.03em]" style={TITLE_GRADIENT}>Empezar es sencillo</h2>
        </Reveal>
        <div className="mt-12 grid md:grid-cols-3 gap-6">
          {steps.map(([t, d], i) => (
            <div key={t} data-speed={[-0.03, -0.08, -0.13][i]} className="will-change-transform"><Reveal delay={i * 100} className={`h-full rounded-2xl border ${LINE} p-8 bg-white/[0.015]`}><div data-tilt className="transition-transform duration-200 ease-out">
              <span className="w-9 h-9 rounded-full border border-[#FAB61E]/40 text-[#FAB61E] flex items-center justify-center text-sm font-medium">{i + 1}</span>
              <h3 className="mt-6 text-[17px] font-medium text-zinc-100">{t}</h3>
              <p className="mt-2 text-[15px] text-zinc-500 leading-relaxed">{d}</p>
            </div></Reveal></div>
          ))}
        </div>
        <Reveal delay={300} className="mt-10">
          <button onClick={onDemo} className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-lg text-sm font-medium bg-[#f7f8f8] text-black hover:bg-white transition-colors">Solicitar mi demo</button>
        </Reveal>
      </div>
    </section>
  );
}

// Testimonios REALES de clientes. Mientras esté vacío se muestra la invitación a ser de los primeros negocios.
// Formato: { quote: '...', name: 'Nombre', business: 'Negocio', city: 'San Salvador', photo: '/testimonios/x.jpg' (opcional) }
const TESTIMONIALS = [];

function Testimonials({ onDemo }) {
  return (
    <section className={`relative isolate overflow-hidden border-t ${LINE}`}>
      <Glow className="left-1/3 top-0" speed={0.35} />
      <div className="max-w-[1200px] mx-auto px-6 py-28">
        {TESTIMONIALS.length ? (
          <>
            <Reveal>
              <h2 data-speed="-0.06" className="will-change-transform max-w-3xl text-[2rem] sm:text-5xl leading-[1.08] font-medium tracking-[-0.03em]" style={TITLE_GRADIENT}>Lo que dicen nuestros clientes</h2>
            </Reveal>
            <div className="mt-12 grid md:grid-cols-3 gap-6">
              {TESTIMONIALS.map((t, i) => (
                <Reveal key={t.name} delay={i * 100} className={`rounded-2xl border ${LINE} p-8 bg-white/[0.015] flex flex-col`}>
                  <p className="text-[15px] text-zinc-300 leading-relaxed flex-1">“{t.quote}”</p>
                  <div className="mt-6 flex items-center gap-3">
                    {t.photo
                      ? <img src={t.photo} alt="" className="w-10 h-10 rounded-full object-cover" />
                      : <span className="w-10 h-10 rounded-full bg-[#FAB61E]/15 text-[#FAB61E] flex items-center justify-center text-sm font-medium">{t.name[0]}</span>}
                    <div>
                      <p className="text-[14px] text-zinc-100">{t.name}</p>
                      <p className="text-[12px] text-zinc-500">{t.business} · {t.city}</p>
                    </div>
                  </div>
                </Reveal>
              ))}
            </div>
          </>
        ) : (
          <Reveal className={`rounded-2xl border border-[#FAB61E]/25 bg-[#FAB61E]/[0.05] p-8 sm:p-12 flex flex-col md:flex-row md:items-center justify-between gap-8`}>
            <div className="max-w-2xl">
              <p className="text-[13px] text-[#FAB61E] flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-[#FAB61E]" />Programa de primeros clientes</p>
              <h2 data-speed="-0.06" className="will-change-transform mt-4 text-3xl sm:text-[2.4rem] leading-[1.1] font-medium tracking-[-0.03em]" style={TITLE_GRADIENT}>Sé de los primeros negocios en usar Zenith</h2>
              <p className="mt-4 text-zinc-400 text-[16px] leading-relaxed">Te acompañamos de cerca en la configuración y escuchamos tus ideas para mejorar el producto.</p>
            </div>
            <button onClick={onDemo} className="shrink-0 inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-lg text-sm font-medium bg-[#f7f8f8] text-black hover:bg-white transition-colors">Quiero ser de los primeros</button>
          </Reveal>
        )}
      </div>
    </section>
  );
}

const GUARANTEES = [
  [ShieldCheck, 'Sin contrato', 'Cancela cuando quieras desde tu panel, sin penalidad.'],
  [Wrench, 'Te lo configuramos', 'Instalación asistida: dejamos tu asistente listo contigo.'],
  [MessageCircle, 'Soporte en español', 'Te atiende una persona por WhatsApp o correo.'],
  [Hand, 'Tú tienes el control', 'Revisa cada chat y toma la conversación cuando quieras.'],
];

function Guarantees() {
  return (
    <div className={`mt-12 grid sm:grid-cols-2 md:grid-cols-4 rounded-2xl border ${LINE} overflow-hidden`}>
      {GUARANTEES.map(([Icon, t, d], i) => (
        <div key={t} className={`p-6 bg-white/[0.01] ${i ? `border-t sm:border-t-0 ${i % 2 ? 'sm:border-l' : ''} md:border-l ${LINE}` : ''} ${i > 1 ? `sm:border-t md:border-t-0 ${LINE}` : ''}`}>
          <Icon size={18} className="text-[#FAB61E]" />
          <p className="mt-3 text-[14px] font-medium text-zinc-100">{t}</p>
          <p className="mt-1 text-[13px] text-zinc-500 leading-relaxed">{d}</p>
        </div>
      ))}
    </div>
  );
}

function RoiCalculator({ plans }) {
  const [lost, setLost] = useState(3);
  const [ticket, setTicket] = useState(15);
  const monthly = Math.round(lost * 4.3 * ticket);
  const plan = plans.find(p => p.featured) || plans[0];
  const cost = plan ? plan.monthly : 0;
  return (
    <section className={`relative isolate overflow-hidden border-t ${LINE}`}>
      <Glow className="right-[-200px] top-10" speed={0.4} />
      <div className="max-w-[1200px] mx-auto px-6 py-28 grid md:grid-cols-2 gap-12 items-center">
        <Reveal>
          <h2 data-speed="-0.06" className="will-change-transform text-[2rem] sm:text-5xl leading-[1.08] font-medium tracking-[-0.03em]" style={TITLE_GRADIENT}>¿Cuánto te cuesta no contestar a tiempo?</h2>
          <p className="mt-5 max-w-md text-zinc-400 text-[17px]">Cada mensaje sin respuesta es un cliente que le compra a otro. Haz la cuenta con tus números.</p>
        </Reveal>
        <Reveal delay={120} className={`rounded-2xl border ${LINE} bg-white/[0.02] p-8`}>
          <label className="block text-[14px] text-zinc-300">Clientes que pierdes por semana por no responder: <b className="text-zinc-100">{lost}</b>
            <input type="range" min={1} max={30} value={lost} onChange={e => setLost(Number(e.target.value))} className="mt-3 w-full accent-[#FAB61E]" />
          </label>
          <label className="mt-6 block text-[14px] text-zinc-300">Lo que gasta un cliente en promedio: <b className="text-zinc-100">${ticket}</b>
            <input type="range" min={5} max={200} step={5} value={ticket} onChange={e => setTicket(Number(e.target.value))} className="mt-3 w-full accent-[#FAB61E]" />
          </label>
          <div className={`mt-8 pt-6 border-t ${LINE} grid grid-cols-2 gap-4`}>
            <div>
              <p className="text-[12px] text-zinc-500">Ventas que se te van al mes</p>
              <p className="mt-1 text-3xl font-medium text-rose-300 tracking-tight">${monthly.toLocaleString('en-US')}</p>
            </div>
            {plan && (
              <div>
                <p className="text-[12px] text-zinc-500">Plan {plan.name} al mes</p>
                <p className="mt-1 text-3xl font-medium text-zinc-100 tracking-tight">${cost}</p>
              </div>
            )}
          </div>
          <p className="mt-4 text-[12px] text-zinc-600">Estimación con tus propios números; no es una garantía de resultados.</p>
        </Reveal>
      </div>
    </section>
  );
}

const FAQ = [
  ['¿Necesito cambiar mi número de WhatsApp?', 'No. Conectamos el número que ya usan tus clientes. En el plan Pro también puedes usar la API oficial de WhatsApp si la prefieres.'],
  ['¿Qué pasa si la IA no sabe responder algo?', 'El asistente solo usa la información que tú cargas (precios, horarios, políticas). Cuando un caso necesita a una persona, te pasa el chat. Puedes revisar cada conversación y tomar el control cuando quieras.'],
  ['¿Me pueden bloquear el número?', 'Zenith responde a quien te escribe; no sirve para enviar mensajes masivos ni spam, que es lo que WhatsApp castiga. Aun así, WhatsApp decide sobre sus números, por eso te recomendamos seguir sus políticas y, si mueves mucho volumen, usar la API oficial (plan Pro).'],
  ['¿Necesito saber de tecnología?', 'No. En la instalación asistida configuramos todo contigo y te enseñamos a usar el panel.'],
  ['¿Cómo funciona la prueba gratis?', 'Después de la demo activamos tu prueba de {dias} días, sin tarjeta y sin cobro. Al terminar, el panel se pausa hasta que elijas un plan y tu información se conserva.'],
  ['¿Cómo cancelo?', 'Cuando quieras, solo avísanos. No hay contrato de permanencia ni penalidad.'],
  ['¿Mis datos y los de mis clientes están seguros?', 'Tu información es tuya. La usamos solo para prestarte el servicio, no la vendemos ni la usamos para publicidad. Puedes pedir una copia cuando quieras.'],
  ['¿Emite facturas electrónicas?', 'Sí. El plan Pro incluye el módulo de facturación electrónica (DTE) para El Salvador.'],
  ['¿Cómo pago?', 'Mensual o anual; al terminar tu prueba te indicamos cómo pagar. Precios en USD.'],
];

function Faq({ trialDays }) {
  return (
    <section id="preguntas" className={`relative isolate overflow-hidden border-t ${LINE} scroll-mt-16`}>
      <Glow className="left-[-260px] top-1/3" speed={0.3} />
      <div className="max-w-[900px] mx-auto px-6 py-28">
        <Reveal>
          <h2 data-speed="-0.06" className="will-change-transform text-[2rem] sm:text-5xl leading-[1.08] font-medium tracking-[-0.03em]" style={TITLE_GRADIENT}>Preguntas frecuentes</h2>
        </Reveal>
        <div className={`mt-10 divide-y divide-white/[0.08] border-y ${LINE}`}>
          {FAQ.map(([q, a]) => (
            <details key={q} className="group py-5">
              <summary className="flex items-center justify-between gap-4 cursor-pointer list-none text-[16px] text-zinc-100">
                {q}
                <Plus size={18} className="shrink-0 text-zinc-500 transition-transform group-open:rotate-45" />
              </summary>
              <p className="mt-3 text-[15px] text-zinc-400 leading-relaxed">{a.replace('{dias}', trialDays)}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function AboutUs() {
  return (
    <section className={`relative isolate overflow-hidden border-t ${LINE}`}>
      <Glow className="right-[-200px] -top-20" speed={0.35} />
      <div className="max-w-[1200px] mx-auto px-6 py-20 grid md:grid-cols-2 gap-10 items-center">
        <Reveal>
          <p className="text-[13px] text-[#FAB61E] flex items-center gap-2"><MapPin size={14} />Hecho en El Salvador</p>
          <h2 data-speed="-0.06" className="will-change-transform mt-4 text-3xl sm:text-[2.4rem] leading-[1.1] font-medium tracking-[-0.03em]" style={TITLE_GRADIENT}>Un equipo local detrás de tu asistente</h2>
          <p className="mt-4 text-zinc-400 text-[16px] leading-relaxed max-w-md">
            Zenith es desarrollado por <a href="https://fantasmadigital.dev" target="_blank" rel="noopener noreferrer" className="text-zinc-200 underline">Fantasma Digital</a>, un equipo salvadoreño. Hablamos tu idioma, conocemos cómo venden los negocios de aquí y te atendemos de persona a persona.
          </p>
        </Reveal>
        <Reveal delay={120} className="flex flex-col gap-3">
          {SALES_WHATSAPP && (
            <a href={waLink('Hola, quiero información de Zenith')} target="_blank" rel="noopener noreferrer" className={`flex items-center gap-3 rounded-xl border ${LINE} bg-white/[0.02] px-5 py-4 text-[15px] text-zinc-200 hover:bg-white/[0.05]`}>
              <MessageCircle size={18} className="text-[#25D366]" /> Escríbenos por WhatsApp
            </a>
          )}
          {SALES_EMAIL && (
            <a href={`mailto:${SALES_EMAIL}`} className={`flex items-center gap-3 rounded-xl border ${LINE} bg-white/[0.02] px-5 py-4 text-[15px] text-zinc-200 hover:bg-white/[0.05]`}>
              <Mail size={18} className="text-zinc-400" /> {SALES_EMAIL}
            </a>
          )}
          <a href="https://fantasmadigital.dev" target="_blank" rel="noopener noreferrer" className={`flex items-center gap-3 rounded-xl border ${LINE} bg-white/[0.02] px-5 py-4 text-[15px] text-zinc-200 hover:bg-white/[0.05]`}>
            <Globe size={18} className="text-zinc-400" /> fantasmadigital.dev
          </a>
        </Reveal>
      </div>
    </section>
  );
}

function WhatsAppFab() {
  if (!SALES_WHATSAPP) return null;
  return (
    <a href={waLink('Hola, vi Zenith y quiero información')} target="_blank" rel="noopener noreferrer" aria-label="Escríbenos por WhatsApp"
      className="fixed bottom-5 right-5 z-40 w-14 h-14 rounded-full bg-[#25D366] text-white flex items-center justify-center shadow-lg shadow-black/40 hover:scale-105 transition-transform">
      <MessageCircle size={26} />
    </a>
  );
}

// ---------- Acceso para clientes ----------
function LoginPortal({ onClose, onUpgrade, upgradeError }) {
  const [slug, setSlug] = useState(() => {
    try { return localStorage.getItem('zenith_login_tenant') || ''; } catch { return ''; }
  });
  const clean = slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
  const go = (e) => { e.preventDefault(); if (clean) window.location.assign(`/auth/${clean}`); };
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true" aria-label="Ingresar a tu empresa" onClick={onClose}>
      <form onSubmit={go} onClick={e => e.stopPropagation()} style={INTER}
        className={`w-full sm:max-w-sm bg-[#0f1011] border ${LINE} rounded-t-2xl sm:rounded-2xl p-7 shadow-2xl`}>
        <div className="flex justify-between items-start">
          <ZenithLogo size={28} />
          <button type="button" onClick={onClose} aria-label="Cerrar" className="p-1 text-zinc-500 hover:text-white"><X size={18} /></button>
        </div>
        <h3 className="mt-5 text-xl font-medium text-zinc-100">Ingresa a Zenith</h3>
        <p className="mt-1 text-sm text-zinc-500">Escribe el identificador de tu empresa.</p>
        <div className={`mt-5 flex items-center h-11 bg-white/[0.03] border ${LINE} rounded-lg focus-within:border-white/30 overflow-hidden`}>
          <span className="pl-3 text-[13px] text-zinc-600 select-none">{window.location.host}/</span>
          <input autoFocus value={slug} onChange={e => setSlug(e.target.value)} placeholder="tu-empresa" aria-label="Identificador de tu empresa"
            autoCapitalize="none" spellCheck={false} className="flex-1 min-w-0 h-full bg-transparent pr-3 text-sm text-zinc-100 outline-none" />
        </div>
        <button type="submit" disabled={!clean} className="mt-4 w-full h-11 rounded-lg text-sm font-medium bg-[#f7f8f8] text-black hover:bg-white disabled:opacity-40">
          Continuar
        </button>
        <button type="button" onClick={() => onUpgrade(clean)} disabled={!clean} className="mt-4 w-full text-[13px] text-zinc-500 hover:text-zinc-200 disabled:opacity-40">
          ¿Tu prueba terminó? Suscribir esta empresa
        </button>
        {upgradeError && <p className="mt-2 text-[12px] text-rose-400 text-center">{upgradeError}</p>}
      </form>
    </div>
  );
}

export default function LandingScreen() {
  const [config, setConfig] = useState(FALLBACK);
  const [cycle, setCycle] = useState('monthly');
  const [checkout, setCheckout] = useState(null);
  const [portal, setPortal] = useState(() => window.location.pathname.toLowerCase().startsWith('/ingresar'));
  const [scrolled, setScrolled] = useState(false);
  const [menu, setMenu] = useState(false);
  const [tilt, setTilt] = useState(1);
  // Empresa en prueba que vuelve a suscribirse: /?suscribir=<identificador>
  const [upgrade, setUpgrade] = useState({ slug: '', trial: null, ends: '', error: '' });

  const checkUpgrade = (raw) => {
    const clean = (raw || '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
    if (!clean) return;
    fetch(`${API_BASE}/api/public/billing/trial-status?slug=${encodeURIComponent(clean)}`)
      .then(r => r.json())
      .then(d => {
        setUpgrade({ slug: clean, trial: Boolean(d.trial), ends: d.trial_ends || '', error: d.trial ? '' : 'Esa empresa no tiene una prueba pendiente de suscribir.' });
        if (d.trial) {
          setPortal(false);
          setTimeout(() => document.getElementById('planes')?.scrollIntoView({ behavior: 'smooth' }), 50);
        }
      })
      .catch(() => setUpgrade(u => ({ ...u, error: 'No se pudo comprobar la empresa.' })));
  };

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('suscribir');
    if (q) checkUpgrade(q);
  }, []);
  const upgradeSlug = upgrade.trial ? upgrade.slug : '';

  useEffect(() => { document.title = 'Zenith · Asistente de WhatsApp con IA para tu negocio'; }, []);
  useParallax();
  useEffect(() => {
    fetch(`${API_BASE}/api/public/billing/config`)
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (d && Array.isArray(d.plans) && d.plans.length) setConfig({ ...FALLBACK, ...d }); })
      .catch(() => {});
  }, []);
  // El menú se oscurece al bajar y la maqueta del hero se endereza con el scroll
  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 8);
      setTilt(Math.max(0, 1 - window.scrollY / 500));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const openPortal = () => { setPortal(true); window.history.replaceState(null, '', '/ingresar'); };
  const closePortal = () => { setPortal(false); if (window.location.pathname !== '/') window.history.replaceState(null, '', '/'); };

  const primaryBtn = 'inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-lg text-sm font-medium bg-[#f7f8f8] text-black hover:bg-white transition-colors';
  const ghostBtn = 'inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-lg text-sm font-medium text-zinc-200 bg-white/[0.04] border border-white/[0.08] hover:bg-white/[0.08] transition-colors';

  return (
    <div className="zenith-public min-h-screen text-zinc-200 antialiased overflow-x-clip" style={{ ...INTER, backgroundColor: PAGE_BG }}>
      <header className={`fixed top-0 inset-x-0 z-40 transition-all duration-300 ${scrolled ? `bg-[#08090a]/75 backdrop-blur-xl border-b ${LINE}` : 'border-b border-transparent'}`}>
        <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <a href="/" className="flex items-center gap-2">
            <ZenithLogo size={22} />
            <span className="text-[15px] font-semibold text-zinc-100 tracking-tight">Zenith</span>
          </a>
          <nav className="hidden md:flex items-center gap-7 text-[13px] text-zinc-400">
            <a href="#producto" className="hover:text-zinc-100 transition-colors">Producto</a>
            <a href="#funciones" className="hover:text-zinc-100 transition-colors">Funciones</a>
            <a href="#planes" className="hover:text-zinc-100 transition-colors">Planes</a>
            <a href="#preguntas" className="hover:text-zinc-100 transition-colors">Preguntas</a>
            <a href={contactHref('Hola, quiero información de Zenith')} className="hover:text-zinc-100 transition-colors">Contacto</a>
          </nav>
          <div className="flex items-center gap-1">
            <button onClick={openPortal} className="h-8 px-3 text-[13px] text-zinc-300 hover:text-white">Ingresar</button>
            <button onClick={() => setCheckout(true)} className="h-8 px-3.5 rounded-full text-[13px] font-medium bg-[#f7f8f8] text-black hover:bg-white">Solicitar demo</button>
            <button onClick={() => setMenu(v => !v)} aria-label={menu ? 'Cerrar menú' : 'Abrir menú'} aria-expanded={menu}
              className="md:hidden ml-1 w-9 h-9 -mr-2 flex items-center justify-center text-zinc-300 hover:text-white">
              {menu ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
        <nav className={`md:hidden overflow-hidden transition-[max-height,opacity] duration-300 ${menu ? 'max-h-80 opacity-100' : 'max-h-0 opacity-0'} bg-[#08090a]/95 backdrop-blur-xl border-b ${LINE}`}>
          <div className="px-6 py-3 flex flex-col text-[16px] text-zinc-300">
            {[['#producto', 'Producto'], ['#funciones', 'Funciones'], ['#planes', 'Planes'], ['#preguntas', 'Preguntas'], [contactHref('Hola, quiero información de Zenith'), 'Contacto']].map(([href, t]) => (
              <a key={t} href={href} onClick={() => setMenu(false)} className="py-3 border-b border-white/[0.05] last:border-0 hover:text-white">{t}</a>
            ))}
          </div>
        </nav>
      </header>

      <main>
        {/* HERO */}
        <section className="relative max-w-[1200px] mx-auto px-6 pt-36 sm:pt-44">
          <div aria-hidden="true" data-speed="0.4" className="pointer-events-none absolute -top-20 left-[calc(50%-550px)] w-[1100px] h-[700px] opacity-60"
            style={{ background: 'radial-gradient(ellipse 50% 40% at 50% 30%, rgba(255,255,255,0.035), transparent 70%)' }} />
          <Reveal>
            <h1 style={{ ...TITLE_GRADIENT, transform: `translateY(${(1 - tilt) * -60}px)`, opacity: 0.35 + tilt * 0.65 }} className="relative max-w-4xl text-[2.75rem] leading-[1.04] sm:text-[4.5rem] font-medium tracking-[-0.035em]">
              El sistema de atención con IA para negocios que viven de WhatsApp
            </h1>
          </Reveal>
          <Reveal delay={120}>
            <p className="relative mt-6 max-w-xl text-[17px] sm:text-lg text-zinc-400 leading-relaxed">
              Zenith responde, agenda y toma pedidos por ti las 24 horas, y le da a tu equipo un solo panel para todo lo demás.
            </p>
          </Reveal>
          <Reveal delay={220}>
            <div className="relative mt-9 flex flex-wrap items-center gap-3">
              <button onClick={() => setCheckout(true)} className={primaryBtn}>Solicitar una demo</button>
              <a href="#producto" className="inline-flex items-center gap-1.5 h-10 px-2 text-sm text-zinc-300 hover:text-white">
                Ver cómo funciona <ArrowRight size={15} />
              </a>
            </div>
          </Reveal>

          <Reveal delay={320} className="relative mt-2 md:hidden">
            <HeroChatStory />
          </Reveal>
        </section>

        <HeroStage />

        {/* CIFRAS */}
        <section className={`border-y ${LINE}`}>
          <div className="max-w-[1200px] mx-auto px-6 grid grid-cols-2 lg:grid-cols-4">
            {STATS.map(([v, l], i) => (
              <Reveal key={l} delay={i * 80} className={`py-8 sm:py-10 px-4 sm:px-6 md:px-8 ${LINE} ${i % 2 ? 'border-l' : ''} ${i >= 2 ? 'border-t lg:border-t-0' : ''} ${i === 2 ? 'lg:border-l' : ''} ${i % 2 === 0 ? 'pl-0 sm:pl-0 md:pl-0' : ''} ${i === 2 ? 'lg:pl-8' : ''}`}>
                <p className="text-[1.6rem] sm:text-4xl leading-tight font-medium text-zinc-100 tracking-tight">{v}</p>
                <p className="mt-2 text-[13px] leading-snug text-zinc-500">{l}</p>
              </Reveal>
            ))}
          </div>
        </section>

        {/* PRODUCTO */}
        <section id="producto" className="relative isolate max-w-[1200px] mx-auto px-6 pt-32 pb-24 scroll-mt-16">
          <Glow className="-left-60 top-10" speed={0.4} strength={0.07} />
          <Reveal>
            <h2 data-speed="-0.06" className="will-change-transform max-w-3xl text-[2rem] sm:text-5xl leading-[1.08] font-medium tracking-[-0.03em]" style={TITLE_GRADIENT}>
              Hecho para que ningún cliente se quede sin respuesta
            </h2>
          </Reveal>
          <Reveal delay={100}>
            <p className="mt-5 max-w-xl text-zinc-400 text-[17px]">
              Zenith une la conversación, el cliente y la operación de tu negocio. La IA atiende; tu equipo decide.
            </p>
          </Reveal>
          <div className={`mt-16 grid md:grid-cols-3 rounded-2xl border ${LINE} overflow-hidden`}>
            {CARDS.map((c, i) => (
              <Reveal key={c.key} delay={i * 100} className={`p-8 bg-white/[0.015] ${i ? `border-t md:border-t-0 md:border-l ${LINE}` : ''}`}>
                <div data-speed={[-0.05, -0.1, -0.15][i]} className="will-change-transform">{ILLUSTRATIONS[c.key]}</div>
                <h3 className="mt-6 text-[17px] font-medium text-zinc-100">{c.title}</h3>
                <p className="mt-2 text-[15px] text-zinc-500 leading-relaxed">{c.text}</p>
              </Reveal>
            ))}
          </div>
        </section>

        <Rubros onDemo={() => setCheckout(true)} />

        {/* FUNCIONES */}
        <section id="funciones" className="scroll-mt-16">
          <FeatureStage rows={FEATURE_ROWS} onDemo={() => setCheckout(true)} />
          <div className="lg:hidden">
            {FEATURE_ROWS.map((row, i) => <FeatureShowcase key={row.title} {...row} index={i} onDemo={() => setCheckout(true)} />)}
          </div>
        </section>

        <BeforeAfter />
        <HowToStart trialDays={config.trial_days} onDemo={() => setCheckout(true)} />
        <Testimonials onDemo={() => setCheckout(true)} />
        <RoiCalculator plans={config.plans} />

        {/* PLANES */}
        <section id="planes" className={`relative isolate overflow-hidden border-t ${LINE} scroll-mt-16`}>
          <Glow className="left-1/2 -translate-x-1/2 top-40" speed={0.3} strength={0.08} />
          <div className="max-w-[1200px] mx-auto px-6 py-28">
            <Reveal className="text-center">
              <h2 data-speed="-0.06" className="will-change-transform text-[2rem] sm:text-5xl font-medium tracking-[-0.03em]" style={TITLE_GRADIENT}>Planes</h2>
              <p className="mt-4 text-zinc-400">Precios en USD. Prueba de {config.trial_days} días gratis después de la demo, sin tarjeta ni contrato.</p>
            </Reveal>
            {upgradeSlug && (
              <div className="mt-6 max-w-xl mx-auto rounded-lg border border-[#FAB61E]/40 bg-[#FAB61E]/[0.08] px-4 py-3 text-sm text-zinc-200 text-center">
                Elige el plan para tu empresa <b>{upgradeSlug}</b>
                {upgrade.ends && (new Date(upgrade.ends) > new Date()
                  ? ` (tu prueba termina el ${new Date(upgrade.ends).toLocaleDateString('es-SV')})`
                  : ' (tu prueba ya terminó; se reactiva al suscribirte)')}.
              </div>
            )}
            <div className="mt-8 flex justify-center">
              <div className={`inline-flex p-1 rounded-full border ${LINE} bg-white/[0.02] text-[13px]`} role="tablist" aria-label="Ciclo de pago">
                {[['monthly', 'Mensual'], ['yearly', 'Anual · 2 meses gratis']].map(([id, label]) => (
                  <button key={id} role="tab" aria-selected={cycle === id} onClick={() => setCycle(id)}
                    className={`px-4 h-8 rounded-full font-medium transition-colors ${cycle === id ? 'bg-white/[0.1] text-zinc-100' : 'text-zinc-500 hover:text-zinc-200'}`}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className={`mt-12 grid md:grid-cols-3 rounded-2xl border ${LINE} overflow-hidden`}>
              {config.plans.map((p, i) => {
                const price = cycle === 'yearly' ? p.yearly : p.monthly;
                return (
                  <Reveal key={p.key} delay={i * 100} className={`relative p-8 flex flex-col ${p.featured ? 'bg-white/[0.035]' : 'bg-white/[0.01]'} ${i ? `border-t md:border-t-0 md:border-l ${LINE}` : ''}`}>
                    {p.featured && <div aria-hidden="true" className="absolute inset-x-0 top-0 h-px" style={{ background: 'linear-gradient(90deg, transparent, #FAB61E, transparent)' }} />}
                    <div className="flex items-center justify-between">
                      <h3 className="text-[15px] font-medium text-zinc-100">{p.name}</h3>
                      {p.featured && <span className="text-[11px] text-[#FAB61E]">Recomendado</span>}
                    </div>
                    <p className="mt-6">
                      <span className="text-[2.6rem] font-medium text-zinc-100 tracking-tight">${price}</span>
                      <span className="text-sm text-zinc-500"> {cycle === 'yearly' ? '/ año' : '/ mes'}</span>
                    </p>
                    <p className="text-xs text-zinc-500 h-4">{cycle === 'yearly' ? `$${(p.yearly / 12).toFixed(2)} al mes · instalación gratis` : `+ $${config.setup_fee} de instalación, una sola vez`}</p>
                    <button onClick={() => setCheckout(p)} className={`mt-6 ${p.featured ? primaryBtn : ghostBtn}`}>
                      {upgradeSlug ? `Suscribirme al ${p.name}` : 'Solicitar demo'}
                    </button>
                    <ul className="mt-8 space-y-3 text-[14px] text-zinc-400 flex-1">
                      {(p.items || []).map(it => <li key={it} className="flex gap-2.5"><Check size={15} className="shrink-0 mt-0.5 text-zinc-500" />{it}</li>)}
                    </ul>
                  </Reveal>
                );
              })}
            </div>
            <Guarantees />
            <p className="mt-6 max-w-2xl mx-auto text-center text-[13px] text-zinc-400">
              Al llegar al límite mensual de respuestas, el asistente deja de contestar hasta el mes siguiente o hasta que subas de plan; tus mensajes siguen llegando a la bandeja.{' '}
              <a href="/terminos#planes" target="_blank" rel="noopener noreferrer" className="underline text-zinc-200">Ver condiciones de cada plan</a>
            </p>
            <p className="mt-6 text-center text-xs text-zinc-600">La instalación (${config.setup_fee}) se cobra una sola vez, después de la prueba. Con el plan anual es gratis.</p>
          </div>
        </section>

        <Faq trialDays={config.trial_days} />
        <AboutUs />

        {/* CTA FINAL */}
        <section className={`border-t ${LINE} relative overflow-hidden`}>
          <div aria-hidden="true" data-speed="0.3" className="pointer-events-none absolute left-[calc(50%-450px)] -bottom-60 w-[900px] h-[500px]"
            style={{ background: 'radial-gradient(ellipse at center, rgba(255,255,255,0.04), transparent 65%)' }} />
          <div className="relative max-w-[1200px] mx-auto px-6 py-32 flex flex-col md:flex-row md:items-end md:justify-between gap-10">
            <Reveal>
              <h2 data-speed="-0.06" className="will-change-transform text-[2.2rem] sm:text-[3.4rem] leading-[1.05] font-medium tracking-[-0.035em] max-w-2xl" style={TITLE_GRADIENT}>
                Deja que Zenith conteste.<br />Tú atiende el negocio.
              </h2>
            </Reveal>
            <Reveal delay={120} className="flex flex-wrap gap-3">
              <button onClick={() => setCheckout(true)} className={primaryBtn}>Solicitar una demo</button>
              <button onClick={openPortal} className={ghostBtn}>Ya soy cliente</button>
            </Reveal>
          </div>
        </section>
      </main>

      <footer className={`border-t ${LINE}`}>
        <div className="max-w-[1200px] mx-auto px-6 py-10 flex flex-col md:flex-row md:items-center justify-between gap-6 text-[13px] text-zinc-500">
          <div className="flex items-center gap-2.5">
            <ZenithLogo size={18} />
            <span>Zenith · una app de <a href="https://fantasmadigital.dev" target="_blank" rel="noopener noreferrer" className="hover:text-zinc-300">Fantasma Digital</a> · © {new Date().getFullYear()}</span>
          </div>
          <LegalLinks />
        </div>
      </footer>

      <ImmersiveLayer />
      <WhatsAppFab />
      {portal && <LoginPortal onClose={closePortal} onUpgrade={checkUpgrade} upgradeError={upgrade.error} />}
      {checkout && !upgradeSlug && <DemoForm plan={checkout === true ? null : checkout} config={config} onClose={() => setCheckout(null)} />}
      {checkout && upgradeSlug && checkout !== true && <Checkout key={`${checkout.key}-${upgradeSlug}`} plan={checkout} cycle={cycle} config={config} upgradeSlug={upgradeSlug} onClose={() => setCheckout(null)} />}
    </div>
  );
}
