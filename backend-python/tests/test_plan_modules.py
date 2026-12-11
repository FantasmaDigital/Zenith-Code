"""Módulos según el plan: Emprendedor ninguno, Negocio uno a elegir, Pro todos."""
from main import app
from modules.registry import module_registry
from services.billing_service import billing_service
from services.db_service import db_service
from services.tenant_service import tenant_context, tenant_registry
from tests.test_tenants import TenantTestCase

ALL = ("restaurant", "services", "loyalty", "inventory", "finance", "invoicing", "iot_printing")


class TestPlanModules(TenantTestCase):
    SLUG = "con-modulos"

    def setUp(self):
        super().setUp()
        billing_service.ensure()
        if not tenant_registry.get(self.SLUG):
            tenant_registry.create(self.SLUG, "Con Módulos", "clave-modulos-123", features=["arm", "loyalty"])
        self.context = tenant_context(self.SLUG)
        self.context.__enter__()
        self.addCleanup(self.context.__exit__, None, None, None)
        # Cada prueba empieza sin módulos instalados
        self.set_plan("pro")
        for module_id in reversed(list(module_registry._loaded)):
            db_service.mark_module_uninstalled(module_id)
        module_registry._loaded_by_tenant.pop(self.SLUG, None)

    def set_plan(self, plan_key):
        billing_service._run("DELETE FROM zenith_subscriptions WHERE tenant = ?", (self.SLUG,))
        billing_service._run(
            "INSERT INTO zenith_subscriptions (subscription_id, tenant, plan_key, cycle, status, created_at) "
            "VALUES ('TRIAL-con-modulos', ?, ?, 'monthly', 'TRIAL', '2026-01-01')", (self.SLUG, plan_key))

    def install(self, module_id):
        module_registry.install(module_id, db_service, app)

    def allowed(self):
        return {m["id"] for m in module_registry.get_modules_with_status(db_service) if m["in_plan"]}

    def test_emprendedor_has_no_modules(self):
        self.set_plan("emprendedor")
        self.assertEqual(self.allowed(), set())
        for module_id in ALL:
            with self.assertRaisesRegex(ValueError, "no incluye módulos"):
                self.install(module_id)

    def test_pro_has_every_module(self):
        self.assertEqual(self.allowed(), set(ALL))
        self.install("restaurant")
        self.install("inventory")
        self.install("loyalty")

    def test_negocio_picks_one_of_three(self):
        self.set_plan("negocio")
        self.assertEqual(self.allowed(), {"restaurant", "services", "loyalty"})
        with self.assertRaisesRegex(ValueError, "requiere el plan Pro"):
            self.install("finance")
        self.install("loyalty")
        self.assertEqual(self.allowed(), {"loyalty"})
        with self.assertRaisesRegex(ValueError, "un solo módulo"):
            self.install("restaurant")
        # Al desinstalarlo puede elegir otro
        module_registry.uninstall("loyalty", db_service)
        self.install("restaurant")
        self.assertEqual(self.allowed(), {"restaurant"})

    def test_downgrade_turns_modules_off_without_uninstalling(self):
        self.install("restaurant")
        self.install("finance")
        self.install("loyalty")
        self.set_plan("negocio")
        self.assertTrue(module_registry.is_loaded("restaurant"))  # se queda el primero que eligió
        self.assertFalse(module_registry.is_loaded("loyalty"))
        self.assertFalse(module_registry.is_loaded("finance"))
        self.set_plan("emprendedor")
        self.assertFalse(module_registry.is_loaded("restaurant"))
        self.assertIn("restaurant", module_registry.get_installed(db_service))
        self.set_plan("pro")
        self.assertTrue(module_registry.is_loaded("finance"))

    def test_blocked_module_routes_are_rejected(self):
        self.install("finance")
        headers = self.login(self.SLUG, "clave-modulos-123")
        path = "/api/finance/shifts"
        self.assertEqual(self.anon.get(path, headers=headers).status_code, 200)
        self.set_plan("emprendedor")
        self.assertEqual(self.anon.get(path, headers=headers).status_code, 403)

    def test_companies_without_a_plan_are_not_restricted(self):
        billing_service._run("DELETE FROM zenith_subscriptions WHERE tenant = ?", (self.SLUG,))
        self.assertEqual(self.allowed(), set(ALL))
