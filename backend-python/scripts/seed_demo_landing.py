"""Crea empresas DEMO con datos ficticios para tomar capturas de la landing.

Uso (desde backend-python):  venv/Scripts/python.exe -m scripts.seed_demo_landing
Todos los nombres, teléfonos y conversaciones son inventados. Vuelve a correrlo para recrearlas.
Contraseña de acceso de ambas empresas: variable DEMO_PASSWORD o, por defecto, "demo-landing-2026".
"""
import os
import sys
from datetime import datetime, timedelta, timezone

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from services.tenant_service import tenant_registry, tenant_context, FEATURE_ARM  # noqa: E402
from services.db_service import db_service  # noqa: E402
from services.customer_service import customer_service  # noqa: E402
from modules.registry import module_registry  # noqa: E402

PASSWORD = os.getenv("DEMO_PASSWORD", "demo-landing-2026")
NOW = datetime.now(timezone.utc)


def iso(minutes_ago: float) -> str:
    return (NOW - timedelta(minutes=minutes_ago)).isoformat()


def fresh_tenant(slug: str, name: str, modules):
    if tenant_registry.get(slug):
        tenant_registry.delete(slug)
    tenant_registry.create(slug, name, PASSWORD, features=[FEATURE_ARM])
    with tenant_context(slug):
        for m in modules:
            module_registry.install(m, db_service)


def conversation(session: str, name: str, msgs, minutes_ago: float, facts=(), tags=()):
    """msgs: [(role, text)]; el último mensaje queda `minutes_ago` minutos atrás, cada anterior 1 min antes."""
    for role, text in msgs:
        customer_service.record_message(session, role, text, contact_name=name)
    for f in facts:
        customer_service.remember(session, fact=f)
    for t in tags:
        customer_service.remember(session, tag=t)
    with customer_service._conn() as run:
        rows = run.rows(run("SELECT id FROM conversation_messages WHERE session_id = ? ORDER BY id", (session,)))
        n = len(rows)
        for i, r in enumerate(rows):
            run("UPDATE conversation_messages SET created_at = ? WHERE id = ?", (iso(minutes_ago + (n - 1 - i)), r["id"]))
        run("UPDATE customers SET last_seen_at = ?, updated_at = ?, first_seen_at = ? WHERE session_id = ?",
            (iso(minutes_ago), iso(minutes_ago), iso(60 * 24 * 120), session))


def seed_salon():
    slug = "estudio-bella"
    fresh_tenant(slug, "Estudio Bella", ["services"])
    with tenant_context(slug):
        db_service.set_setting("COMPANY_NAME", "Estudio Bella")
        conversation("50370123456@s.whatsapp.net", "María López", [
            ("user", "Hola, ¿tienen cita para mañana en la tarde?"),
            ("assistant", "¡Hola María! Mañana tengo libre a las 2:00 y a las 4:30 p. m. ¿Cuál te queda mejor?"),
            ("user", "A las 4:30 porfa"),
            ("assistant", "Listo, quedaste agendada mañana a las 4:30 p. m. para corte y peinado ✅"),
            ("user", "Perfecto, nos vemos mañana a las 4:30"),
        ], 2, facts=["Prefiere citas por la tarde", "Siempre pide corte y peinado con Karla"], tags=["cita"])
        conversation("50371234567@s.whatsapp.net", "Carlos Rivas", [
            ("user", "Buenas, ¿cuánto cuesta el tinte completo?"),
            ("assistant", "¡Hola Carlos! El tinte completo cuesta $35 e incluye lavado y secado. ¿Te agendo?"),
            ("user", "¿Tienen el combo de tinte y corte?"),
        ], 5)
        conversation("50372345678@s.whatsapp.net", "Ana Martínez", [
            ("user", "¿Hacen uñas acrílicas?"),
            ("assistant", "Sí, Ana 💅 Las acrílicas cuestan $25. Tenemos espacio el sábado a las 10:00 a. m."),
            ("user", "Va, apártamelo"),
        ], 12, facts=["Le gustan los diseños en tonos nude"])
        conversation("50373456789@s.whatsapp.net", "José Hernández", [
            ("user", "Quiero hablar con una persona por un reclamo"),
            ("assistant", "Claro, José. Te paso con alguien del equipo en un momento 🙏"),
        ], 18)
        db_service.set_handoff(session_id="50373456789@s.whatsapp.net", transferred=True,
                               reason="Pidió hablar con una persona", tag="RECLAMO",
                               notes="Cliente quiere hablar con una persona por un reclamo.")
        conversation("50374567890@s.whatsapp.net", "Lucía Flores", [
            ("user", "Ya te mandé el comprobante de la transferencia"),
            ("assistant", "¡Gracias Lucía! Recibido, tu cita del viernes quedó confirmada."),
        ], 31)
        conversation("50375678901@s.whatsapp.net", "Pedro Castillo", [
            ("user", "¿A qué hora cierran hoy?"),
            ("assistant", "Hoy cerramos a las 7:00 p. m., Pedro. ¿Te gustaría agendar?"),
        ], 60)

        from modules.services.service import prof_services_service as svc  # noqa
        for s in [
            {"name": "Corte y peinado", "price": 18, "description": "Corte, lavado y peinado"},
            {"name": "Tinte completo", "price": 35, "description": "Incluye lavado y secado"},
            {"name": "Uñas acrílicas", "price": 25, "description": "Set completo con diseño"},
            {"name": "Cejas y pestañas", "price": 12, "description": "Diseño de cejas y lifting"},
        ]:
            try:
                svc.add_service(s)
            except Exception as e:
                print("servicio:", e)
        leads = [
            ("María López", "Corte y peinado", "reunion", "Mañana 4:30 p. m."),
            ("Ana Martínez", "Uñas acrílicas", "reunion", "Sábado 10:00 a. m."),
            ("Lucía Flores", "Tinte completo", "reunion", "Viernes 2:00 p. m."),
            ("Carlos Rivas", "Tinte + corte", "contactado", ""),
            ("Elena Guzmán", "Cejas y pestañas", "nuevo", ""),
        ]
        for name, interest, status, when in leads:
            lead = svc.add_lead({"name": name, "service_interest": interest, "status": status,
                                 "source": "whatsapp", "phone": "+503 7000 0000"})
            if when:
                svc.update_lead(lead["id"], {"status": status, "meeting_at": when})


def seed_restaurant():
    slug = "pupuseria-la-esquina"
    fresh_tenant(slug, "Pupusería La Esquina", ["restaurant"])
    with tenant_context(slug):
        db_service.set_setting("COMPANY_NAME", "Pupusería La Esquina")
        from modules.restaurant.service import restaurant_service as rs  # noqa
        from modules.restaurant.models import OrderCreate, OrderItemIn, MenuItemCreate  # noqa
        menu = {}
        for item in [
            {"name": "Pupusa revuelta", "price": 1.0, "category": "Pupusas"},
            {"name": "Pupusa de queso con loroco", "price": 1.1, "category": "Pupusas"},
            {"name": "Pupusa de frijol con queso", "price": 0.9, "category": "Pupusas"},
            {"name": "Horchata", "price": 1.25, "category": "Bebidas"},
            {"name": "Combo familiar (12 pupusas + 4 bebidas)", "price": 15.0, "category": "Combos"},
        ]:
            try:
                created = rs.add_menu_item(MenuItemCreate(**item))
                menu[item["name"]] = created["id"]
            except Exception as e:
                print("menú:", e)
        orders = [
            ("50376000001@s.whatsapp.net", "Carlos Rivas", [("Combo familiar (12 pupusas + 4 bebidas)", 1)], "delivery", "confirmed"),
            ("50376000002@s.whatsapp.net", "Sofía Ramírez", [("Pupusa revuelta", 4), ("Horchata", 2)], "pickup", "preparing"),
            ("50376000003@s.whatsapp.net", "Diego Morales", [("Pupusa de queso con loroco", 6)], "delivery", "ready"),
            ("50376000004@s.whatsapp.net", "Karla Méndez", [("Pupusa de frijol con queso", 3), ("Horchata", 1)], "pickup", "pending"),
        ]
        for session, name, items, otype, status in orders:
            customer_service.note_contact(session, name)
            try:
                o = rs.create_order(OrderCreate(session_id=session, customer_name=name, order_type=otype,
                                                delivery_address="Col. Escalón, San Salvador" if otype == "delivery" else "",
                                                items=[OrderItemIn(menu_item_id=menu[n], quantity=q) for n, q in items]))
                if status != "pending":
                    rs.update_order_status(o["id"], status)
            except Exception as e:
                print("pedido:", e)
        conversation("50376000002@s.whatsapp.net", "Sofía Ramírez", [
            ("user", "Quiero 4 pupusas revueltas y 2 horchatas para llevar"),
            ("assistant", "¡Con gusto Sofía! 4 revueltas ($4.00) + 2 horchatas ($2.50). Total $6.50. ¿Pasas por ellas en 20 min?"),
            ("user", "Sí, ahí llego"),
            ("assistant", "Perfecto 🫓 Tu pedido ya está en cocina."),
        ], 3)


if __name__ == "__main__":
    seed_salon()
    seed_restaurant()
    print("Listo: empresas estudio-bella y pupuseria-la-esquina creadas.")
