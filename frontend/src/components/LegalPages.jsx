import React, { useEffect, useState } from 'react';
import { ArrowLeft, Cookie, FileText, ShieldCheck, X } from 'lucide-react';

// Datos del responsable, configurables en el build (nada personal fijo en el código)
const LEGAL = {
  company: import.meta.env.VITE_LEGAL_NAME || 'Fantasma Digital',
  product: 'Zenith',
  email: import.meta.env.VITE_PRIVACY_EMAIL || import.meta.env.VITE_SALES_EMAIL || '',
  country: 'El Salvador',
  updated: '12 de noviembre de 2026',
};

export const LEGAL_ROUTES = { privacidad: 'privacy', cookies: 'cookies', terminos: 'terms' };
const TERMS_UPDATED = '11 de diciembre de 2026';
export const getLegalPage = () => {
  const first = (window.location.pathname.split('/').filter(Boolean)[0] || '').toLowerCase();
  return LEGAL_ROUTES[first] || null;
};

const contact = LEGAL.email
  ? <a className="text-zinc-100 underline" href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>
  : 'los canales de contacto publicados en nuestro sitio';

function Section({ id, title, children }) {
  return (
    <section id={id} className="space-y-2 scroll-mt-6">
      <h2 className="text-base font-semibold text-zinc-100">{title}</h2>
      <div className="space-y-2 text-[14px] leading-relaxed text-zinc-300">{children}</div>
    </section>
  );
}

function List({ items }) {
  return <ul className="list-disc pl-5 space-y-1">{items.map(i => <li key={i}>{i}</li>)}</ul>;
}

// Debe coincidir con PLANS en backend-python/services/billing_service.py, que es lo que se aplica
const PLAN_TERMS = [
  ['Emprendedor', '1,000', '2', 'Ninguno'],
  ['Negocio', '3,000', '5', 'Uno: pedidos, citas/CRM o fidelidad'],
  ['Pro', '8,000', '15', 'Todos'],
];

function PrivacyContent() {
  return (
    <>
      <Section title="1. Quién es el responsable">
        <p>{LEGAL.company} opera {LEGAL.product}, una plataforma que permite a negocios atender a sus clientes por WhatsApp con un asistente de inteligencia artificial y administrar su operación desde un panel. Para cualquier consulta sobre privacidad escríbenos a {contact}.</p>
        <p>Cuando un negocio usa {LEGAL.product} para atender a sus propios clientes, ese negocio decide qué datos trata y para qué; {LEGAL.company} los trata por cuenta del negocio y siguiendo sus instrucciones.</p>
      </Section>
      <Section title="2. Qué datos tratamos">
        <p><b className="text-zinc-100">Usuarios del panel</b> (dueños y equipo de cada negocio):</p>
        <List items={[
          'Nombre, correo electrónico y/o número de WhatsApp, rol y empresa a la que pertenecen.',
          'Contraseña, que se guarda únicamente cifrada con un algoritmo de un solo sentido (nunca en texto legible).',
          'Registros técnicos de acceso: fecha del último inicio de sesión, dirección IP e intentos fallidos, para proteger la cuenta.',
        ]} />
        <p><b className="text-zinc-100">Clientes de los negocios</b> que escriben por WhatsApp o por el chat web:</p>
        <List items={[
          'Número de teléfono, nombre y foto de perfil de WhatsApp (si su configuración de privacidad lo permite).',
          'Mensajes, notas de voz e imágenes que envían, y las respuestas del asistente o del equipo.',
          'Datos que el propio cliente comparte en la conversación (pedidos, direcciones, citas, preferencias) y una ficha con un resumen generado a partir de la conversación.',
        ]} />
        <p><b className="text-zinc-100">Visitantes de este sitio</b>: no usamos herramientas de analítica ni publicidad. Solo se guarda en tu navegador lo indispensable para que el sitio funcione (ver la Política de cookies).</p>
      </Section>
      <Section title="3. Para qué los usamos">
        <List items={[
          'Prestar el servicio: responder a los clientes, registrar pedidos, citas, prospectos y la ficha de cada cliente.',
          'Permitir el acceso seguro al panel y que cada empresa vea solo su propia información.',
          'Mantener la seguridad: detectar accesos indebidos, bloquear intentos repetidos y resolver incidentes.',
          'Atender solicitudes de soporte y cumplir obligaciones legales.',
        ]} />
        <p>No vendemos datos personales ni los usamos para publicidad. Tampoco usamos las conversaciones de un negocio para atender a otro.</p>
      </Section>
      <Section title="4. Base para tratarlos">
        <p>Tratamos los datos para cumplir el contrato con cada negocio, con el consentimiento de las personas cuando corresponde, por interés legítimo en mantener la seguridad del servicio, y cuando la ley nos lo exige.</p>
      </Section>
      <Section title="5. Con quién se comparten">
        <p>Solo con proveedores necesarios para prestar el servicio, que tratan los datos por nuestra cuenta:</p>
        <List items={[
          'Proveedores de inteligencia artificial (Google Gemini y, si el negocio lo configura, OpenAI) para generar respuestas, transcribir notas de voz y resumir conversaciones.',
          'WhatsApp (Meta) como canal de mensajería.',
          'Proveedores de alojamiento y base de datos donde corre la plataforma.',
          'Hacienda u otros organismos, cuando el negocio emite facturación electrónica o la ley lo exige.',
        ]} />
        <p>Algunos de estos proveedores procesan datos fuera de {LEGAL.country}. Elegimos proveedores con medidas de seguridad reconocidas.</p>
      </Section>
      <Section title="6. Cuánto tiempo los guardamos">
        <p>Mientras el negocio mantenga activa su cuenta. Si una empresa se da de baja, sus datos se apartan y se eliminan en un plazo razonable, salvo lo que la ley obligue a conservar (por ejemplo, documentos tributarios). Cada negocio puede pedir antes la eliminación de conversaciones o fichas concretas.</p>
      </Section>
      <Section title="7. Cómo los protegemos">
        <List items={[
          'Conexiones cifradas (HTTPS) y cabeceras de seguridad que impiden incrustar el panel en otros sitios.',
          'Contraseñas cifradas, sesiones que vencen a las 12 horas y bloqueo temporal tras varios intentos fallidos.',
          'Separación de datos por empresa y permisos por rol dentro de cada equipo.',
          'Claves de servicios externos guardadas en el servidor y nunca mostradas completas en el panel.',
        ]} />
      </Section>
      <Section title="8. Tus derechos">
        <p>Puedes pedir acceso a tus datos, su corrección, su eliminación, oponerte a su uso o solicitar una copia, conforme a la legislación de {LEGAL.country}. Si eres cliente de un negocio que usa {LEGAL.product}, puedes dirigirte a ese negocio o escribirnos a {contact} y lo canalizaremos. En WhatsApp puedes escribir «no quiero recibir mensajes» para que el asistente no te contacte por iniciativa propia.</p>
      </Section>
      <Section title="9. Menores de edad">
        <p>El panel está dirigido a negocios y no a menores de edad. Si crees que un menor nos dio datos sin autorización, escríbenos para eliminarlos.</p>
      </Section>
      <Section title="10. Cambios">
        <p>Si cambiamos esta política publicaremos la nueva versión en esta página con su fecha de actualización.</p>
      </Section>
    </>
  );
}

function TermsContent() {
  return (
    <>
      <Section title="1. Aceptación">
        <p>Estos Términos regulan el uso de {LEGAL.product}, servicio operado por {LEGAL.company} («nosotros»). Al crear una cuenta, iniciar una prueba gratis o suscribirte a un plan, el negocio que se registra («el Cliente») y la persona que lo registra en su nombre aceptan estos Términos y la <a href="/privacidad" className="underline text-zinc-100">Política de privacidad</a>. Quien acepta declara ser mayor de edad y tener facultades para obligar al negocio.</p>
      </Section>
      <Section title="2. El servicio">
        <p>{LEGAL.product} es un software como servicio que permite atender clientes por WhatsApp con un asistente de inteligencia artificial y administrar la operación del negocio (bandeja, clientes, pedidos, citas, inventario, caja, fidelidad y facturación, según el plan). Podemos mejorar, cambiar o retirar funciones; si un cambio reduce de forma importante lo contratado, lo avisaremos con anticipación razonable.</p>
      </Section>
      <Section title="3. Prueba gratis de 7 días">
        <List items={[
          'Las cuentas se crean después de solicitar una demo. Tras la demo, y a nuestro criterio, activamos una prueba gratis de 7 días naturales, una sola vez por negocio.',
          'La prueba no requiere tarjeta y no genera ningún cobro. Al terminar, el panel se pausa hasta que el Cliente se suscriba; la información se conserva al menos 30 días para que pueda continuar donde la dejó.',
          'Para continuar después de la prueba, el Cliente elige el plan mensual o anual y coordina el pago con nosotros; el servicio se reactiva al confirmarlo.',
          'Podemos negar o terminar una prueba si detectamos abuso (por ejemplo, solicitudes repetidas para encadenar pruebas).',
        ]} />
      </Section>
      <Section title="4. Planes, precios y pagos">
        <List items={[
          'Los precios se publican en este sitio en dólares de los Estados Unidos (USD). El precio publicado es el total a pagar.',
          'Las suscripciones son mensuales o anuales y se pagan por adelantado, por los medios de pago que indiquemos al Cliente.',
          'La instalación cuesta USD 49 y se cobra una sola vez, al terminar la prueba gratis, junto con el primer pago mensual. Después solo se cobra la mensualidad.',
          'Quien paga el plan anual no paga instalación.',
          'Cada plan tiene límites de uso y módulos incluidos, descritos en la sección 5. No se cobra ningún extra sin que el Cliente lo acepte.',
          'Si un pago no se recibe a tiempo, el panel puede pausarse hasta regularizarlo.',
          'Podemos cambiar los precios con al menos 30 días de aviso por correo; el nuevo precio aplica desde la siguiente renovación. Si el Cliente no está de acuerdo puede cancelar antes de esa fecha.',
        ]} />
      </Section>
      <Section id="planes" title="5. Límites y módulos de cada plan">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="text-zinc-100 border-b border-[#333]">
                <th className="py-2 pr-3 font-semibold">Plan</th>
                <th className="py-2 pr-3 font-semibold">Respuestas de IA al mes</th>
                <th className="py-2 pr-3 font-semibold">Usuarios</th>
                <th className="py-2 font-semibold">Módulos</th>
              </tr>
            </thead>
            <tbody>
              {PLAN_TERMS.map(([plan, replies, users, modules]) => (
                <tr key={plan} className="border-b border-[#222] align-top">
                  <td className="py-2 pr-3 text-zinc-100">{plan}</td>
                  <td className="py-2 pr-3">{replies}</td>
                  <td className="py-2 pr-3">{users}</td>
                  <td className="py-2">{modules}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p><b className="text-zinc-100">Respuestas de IA</b></p>
        <List items={[
          'El conteo es por mes calendario (hora de El Salvador), también en los planes anuales y durante la prueba gratis. Se reinicia el día 1 y las respuestas no usadas no se acumulan.',
          'Al llegar al límite, el asistente deja de responder automáticamente hasta el mes siguiente o hasta que el Cliente pase a un plan superior. El cliente final no recibe ningún aviso.',
          'Los mensajes que lleguen en ese tiempo siguen entrando a la bandeja, y el equipo del Cliente puede contestarlos a mano.',
          'El Cliente puede ver cuántas respuestas lleva en la sección «Suscripción» de su panel y es responsable de revisarlo.',
        ]} />
        <p><b className="text-zinc-100">Usuarios</b></p>
        <List items={[
          'Cuentan los usuarios activos y las invitaciones pendientes. Con el cupo lleno no se puede invitar ni reactivar a nadie hasta liberar un puesto o cambiar de plan.',
        ]} />
        <p><b className="text-zinc-100">Módulos y cambio de plan</b></p>
        <List items={[
          'El plan Negocio incluye un solo módulo a elegir entre pedidos, citas/CRM y fidelidad. Para cambiarlo, el Cliente debe solicitarlo.',
          'Al bajar de plan, los módulos que el nuevo plan no incluye se desactivan; si el nuevo plan es Negocio y había varios de los elegibles, queda activo el primero que se instaló. La información no se borra y vuelve a estar disponible al subir de plan.',
          'Al bajar de plan no se elimina ningún usuario, pero no se pueden agregar más mientras se supere el nuevo cupo.',
        ]} />
      </Section>
      <Section title="6. Cancelación y reembolsos">
        <List items={[
          'El Cliente puede cancelar en cualquier momento avisándonos. No hay contrato de permanencia ni penalidad.',
          'Al cancelar, el servicio sigue disponible hasta el final del periodo ya pagado (más 5 días de gracia) y después se pausa.',
          'Los pagos ya realizados no son reembolsables, salvo cuando la ley aplicable lo exija o cuando el servicio haya fallado por causas atribuibles a nosotros de forma que no pudo usarse; en ese caso se reembolsa la parte proporcional.',
          'Los planes anuales cancelados durante los primeros 14 días después del primer cobro se reembolsan completos.',
        ]} />
      </Section>
      <Section title="7. Obligaciones del Cliente">
        <List items={[
          'Mantener seguras sus contraseñas y responder por lo que hagan los usuarios que invite.',
          'Proporcionar información veraz sobre su negocio y revisar la que carga para que use el asistente (precios, horarios, políticas).',
          'Contar con la base legal para escribir a sus clientes y respetar las solicitudes de no recibir mensajes.',
          'Cumplir las Condiciones y Políticas de WhatsApp y de Meta. El Cliente es responsable del número que conecta; WhatsApp puede restringir o bloquear números por su propia decisión, sin responsabilidad nuestra.',
          'No usar el servicio para spam, mensajes masivos no solicitados, fraude, contenido ilegal, suplantación ni actividades que vulneren derechos de terceros.',
        ]} />
        <p>Podemos suspender una cuenta que incumpla estas obligaciones, avisando cuando sea posible.</p>
      </Section>
      <Section title="8. Inteligencia artificial">
        <p>Las respuestas del asistente se generan automáticamente y pueden contener errores. El Cliente es responsable de configurar y supervisar su asistente y de lo que este comunica en su nombre; el panel le permite revisar conversaciones y tomar el control en cualquier momento. No garantizamos que el asistente cierre ventas ni resultados comerciales concretos.</p>
      </Section>
      <Section title="9. Datos e información del Cliente">
        <p>La información que el Cliente y sus clientes cargan o generan en {LEGAL.product} pertenece al Cliente. La tratamos por su cuenta y solo para prestar el servicio, según la Política de privacidad. El Cliente puede solicitar una copia de sus datos mientras su cuenta esté activa o dentro de los 30 días posteriores a la pausa; después podemos eliminarlos, salvo lo que la ley obligue a conservar.</p>
      </Section>
      <Section title="10. Propiedad intelectual">
        <p>El software, la marca {LEGAL.product} y sus contenidos son de {LEGAL.company}. La suscripción otorga una licencia de uso no exclusiva e intransferible mientras esté vigente. No está permitido copiar, revender, descompilar ni ofrecer el servicio a terceros sin autorización escrita.</p>
      </Section>
      <Section title="11. Disponibilidad y responsabilidad">
        <p>Trabajamos para mantener el servicio disponible y seguro, pero puede haber interrupciones por mantenimiento o por fallas de terceros (WhatsApp/Meta, proveedores de IA, alojamiento o internet). El servicio se ofrece «tal cual». En la medida permitida por la ley, no respondemos por daños indirectos, lucro cesante ni pérdida de ventas, y nuestra responsabilidad total frente al Cliente se limita al monto que este pagó en los 3 meses anteriores al hecho que la origina.</p>
      </Section>
      <Section title="12. Cambios a estos Términos">
        <p>Podemos actualizar estos Términos. Publicaremos la nueva versión en esta página y, si el cambio es relevante, avisaremos por correo con al menos 15 días de anticipación. Seguir usando el servicio después de esa fecha implica aceptarla.</p>
      </Section>
      <Section title="13. Ley aplicable y contacto">
        <p>Estos Términos se rigen por las leyes de la República de {LEGAL.country}, incluida la Ley de Protección al Consumidor cuando sea aplicable. Cualquier controversia se intentará resolver primero de forma directa; de no lograrse, se someterá a los tribunales competentes de San Salvador. Para dudas, soporte o reclamos escríbenos a {contact}.</p>
      </Section>
    </>
  );
}

function CookiesContent() {
  return (
    <>
      <Section title="Resumen">
        <p>{LEGAL.product} <b className="text-zinc-100">no usa cookies de publicidad ni de analítica</b>, y no te rastrea entre sitios. Solo guarda en tu navegador lo indispensable para que el sitio funcione.</p>
      </Section>
      <Section title="Qué guardamos en tu navegador">
        <p>En lugar de cookies usamos el almacenamiento local del navegador (localStorage), con estos fines estrictamente necesarios:</p>
        <List items={[
          'Sesión: el token que te mantiene dentro del panel; vence a las 12 horas o al cerrar sesión.',
          'Empresa y usuario usados por última vez, para no escribirlos cada vez.',
          'Apariencia: logo, nombre y color de la empresa, para mostrar la pantalla de acceso al instante.',
          'Preferencias de la interfaz y el aviso de cookies que ya cerraste.',
        ]} />
        <p>Nada de esto se comparte con terceros ni se usa para perfilarte. Puedes borrarlo en cualquier momento desde la configuración de tu navegador; si lo haces, tendrás que volver a iniciar sesión.</p>
      </Section>
      <Section title="Servicios de terceros">
        <p>Para mostrar la tipografía, el navegador descarga fuentes desde Google Fonts, lo que permite a Google ver tu dirección IP. Google Fonts no instala cookies. Los enlaces a WhatsApp o al correo solo se abren si tú los pulsas.</p>
      </Section>
      <Section title="Contacto">
        <p>Si tienes preguntas escríbenos a {contact}.</p>
      </Section>
    </>
  );
}

export function LegalPage({ page }) {
  const isPrivacy = page === 'privacy';
  const isTerms = page === 'terms';
  const title = isTerms ? 'Términos y condiciones' : isPrivacy ? 'Política de privacidad' : 'Política de cookies';
  useEffect(() => {
    document.title = `${title} · ${LEGAL.product}`;
    const target = window.location.hash && document.getElementById(window.location.hash.slice(1));
    if (target) target.scrollIntoView(); else window.scrollTo(0, 0);
  }, [title]);
  const back = () => (window.history.length > 1 ? window.history.back() : window.location.assign('/'));

  return (
    <div className="min-h-screen bg-[#121212] text-zinc-100 font-sans">
      <header className="max-w-3xl mx-auto px-4 h-16 flex items-center justify-between">
        <button onClick={back} className="inline-flex items-center gap-1.5 text-sm text-zinc-400 hover:text-white">
          <ArrowLeft size={16} /> Volver
        </button>
        <a href="/" className="text-sm font-semibold">{LEGAL.product}</a>
      </header>
      <main className="max-w-3xl mx-auto px-4 pb-16">
        <div className="flex items-center gap-2 text-zinc-400 text-sm">
          {isTerms ? <FileText size={16} /> : isPrivacy ? <ShieldCheck size={16} /> : <Cookie size={16} />} {LEGAL.company}
        </div>
        <h1 className="mt-2 text-2xl sm:text-3xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-1 text-sm text-zinc-500">Última actualización: {isTerms ? TERMS_UPDATED : LEGAL.updated}</p>
        <div className="mt-8 space-y-8">{isTerms ? <TermsContent /> : isPrivacy ? <PrivacyContent /> : <CookiesContent />}</div>
        <nav className="mt-12 pt-6 border-t border-[#222] flex flex-wrap gap-4 text-sm text-zinc-400">
          <a href="/terminos" className="hover:text-white">Términos y condiciones</a>
          <a href="/privacidad" className="hover:text-white">Política de privacidad</a>
          <a href="/cookies" className="hover:text-white">Política de cookies</a>
        </nav>
      </main>
    </div>
  );
}

export function LegalLinks({ className = '' }) {
  return (
    <nav className={`flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-zinc-500 ${className}`}>
      <a href="/terminos" className="hover:text-zinc-300">Términos</a>
      <a href="/privacidad" className="hover:text-zinc-300">Privacidad</a>
      <a href="/cookies" className="hover:text-zinc-300">Cookies</a>
    </nav>
  );
}

const NOTICE_KEY = 'zenith_cookie_notice_v1';

// Aviso informativo: solo hay almacenamiento estrictamente necesario, así que no se pide aceptar nada
export function CookieNotice() {
  const [open, setOpen] = useState(() => {
    try { return !localStorage.getItem(NOTICE_KEY); } catch { return false; }
  });
  if (!open) return null;
  const close = () => {
    try { localStorage.setItem(NOTICE_KEY, '1'); } catch { /* sin almacenamiento */ }
    setOpen(false);
  };
  return (
    <div role="region" aria-label="Aviso de cookies"
      className="fixed inset-x-3 bottom-3 sm:left-auto sm:right-4 sm:bottom-4 sm:max-w-sm z-[100] bg-[#1c1c1c] border border-[#2e2e2e] rounded-lg shadow-2xl p-4 text-[13px] text-zinc-300">
      <div className="flex items-start gap-3">
        <Cookie size={18} className="shrink-0 mt-0.5 text-zinc-400" />
        <p className="flex-1">
          Solo usamos el almacenamiento del navegador imprescindible para que el sitio funcione. Sin publicidad ni rastreo.{' '}
          <a href="/cookies" className="text-zinc-100 underline">Más información</a>
        </p>
        <button onClick={close} aria-label="Cerrar aviso" className="text-zinc-500 hover:text-white"><X size={16} /></button>
      </div>
      <button onClick={close} className="mt-3 w-full h-9 rounded-md bg-[#2e2e2e] hover:bg-[#3a3a3a] text-zinc-100 font-medium">Entendido</button>
    </div>
  );
}
