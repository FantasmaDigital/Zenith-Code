"""Cobro con PayPal: alta verificada contra PayPal, webhook y pausa automática (PayPal simulado)."""
from unittest.mock import patch

import services.password_reset_service as prs
from services.billing_service import billing_service
from services.security_middleware import rate_limiter
from services.tenant_service import tenant_registry
from services.user_service import user_service
from tests.test_tenants import TenantTestCase

PLAN_IDS = {"_product": "PROD-1", "negocio:monthly": "P-NEG-M", "negocio:yearly": "P-NEG-Y",
            "emprendedor:monthly": "P-EMP-M", "emprendedor:yearly": "P-EMP-Y", "pro:monthly": "P-PRO-M",
            "pro:yearly": "P-PRO-Y"}


class TestBilling(TenantTestCase):
    def setUp(self):
        super().setUp()
        rate_limiter.reset()
        self.paypal_status = "ACTIVE"
        self.patches = [
            patch.object(billing_service, "_plan_ids", lambda: PLAN_IDS),
            patch.object(billing_service, "get_subscription", self.fake_subscription),
            patch.object(billing_service, "verify_webhook", lambda headers, event: True),
            patch.object(billing_service, "is_configured", lambda: True),
            patch.object(prs, "send_in_background", lambda *a, **k: None),
        ]
        for p in self.patches:
            p.start()

    def tearDown(self):
        for p in self.patches:
            p.stop()

    def fake_subscription(self, sub_id):
        return {"id": sub_id, "status": self.paypal_status, "plan_id": "P-NEG-M",
                "billing_info": {"next_billing_time": "2099-01-01T00:00:00Z"}}

    def test_config_lists_plans_with_paypal_ids(self):
        cfg = self.anon.get("/api/public/billing/config").json()
        self.assertTrue(cfg["enabled"])
        self.assertEqual([p["key"] for p in cfg["plans"]], ["emprendedor", "negocio", "pro"])
        self.assertNotIn("secret", str(cfg).lower())

    def test_slug_check_before_paying(self):
        self.assertFalse(self.anon.get("/api/public/billing/slug", params={"slug": "acme"}).json()["available"])
        self.assertFalse(self.anon.get("/api/public/billing/slug", params={"slug": "auth"}).json()["available"])
        self.assertTrue(self.anon.get("/api/public/billing/slug", params={"slug": "taller-nuevo"}).json()["available"])

    def test_demo_request_creates_nothing(self):
        res = self.anon.post("/api/public/demo-request", json={
            "name": "Ana", "company": "Taller Demo", "email": "ana@taller.dev", "phone": "7000 0000", "plan": "pro"})
        self.assertEqual(res.status_code, 200, res.text)
        self.assertIsNone(tenant_registry.get("taller-demo"))
        # El público ya no puede crear pruebas ni empresas por su cuenta
        self.assertIn(self.anon.post("/api/billing/trial", json={
            "company": "X", "slug": "xx-yy", "email": "a@b.dev"}).status_code, (401, 403))
        items = self.anon.get("/api/billing/demo-requests", headers=self.superadmin()).json()["items"]
        self.assertTrue(any(i["company"] == "Taller Demo" for i in items))

    def test_demo_request_becomes_company_with_trial(self):
        self.anon.post("/api/public/demo-request", json={
            "name": "Luis", "company": "Café Luis", "email": "luis@cafe.dev", "phone": "7111 2222", "plan": "pro"})
        sa = self.superadmin()
        req = next(i for i in self.anon.get("/api/billing/demo-requests", headers=sa).json()["items"]
                   if i["company"] == "Café Luis")
        res = self.anon.post(f"/api/billing/demo-requests/{req['request_id']}/activate", headers=sa, json={})
        self.assertEqual(res.status_code, 200, res.text)
        self.assertEqual(res.json()["tenant"], "cafe-luis")
        self.assertTrue(tenant_registry.is_active("cafe-luis"))
        inv = user_service.list_invitations("cafe-luis")
        self.assertTrue(any(i["email"] == "luis@cafe.dev" and i["role"] == "admin" and i["name"] == "Luis" for i in inv), inv)
        self.assertEqual(billing_service.subscription_for_tenant("cafe-luis")["status"], "TRIAL")
        # Ajustar días: terminarla pausa la empresa; alargarla la reactiva
        trials = self.anon.get("/api/billing/trials", headers=sa).json()["items"]
        self.assertTrue(any(t["tenant"] == "cafe-luis" and t["days_left"] == 7 for t in trials))
        self.anon.post("/api/billing/trials/cafe-luis/days", headers=sa, json={"days": 0})
        self.assertFalse(tenant_registry.is_active("cafe-luis"))
        self.anon.post("/api/billing/trials/cafe-luis/days", headers=sa, json={"days": 30})
        self.assertTrue(tenant_registry.is_active("cafe-luis"))
        # No se puede convertir dos veces
        again = self.anon.post(f"/api/billing/demo-requests/{req['request_id']}/activate", headers=sa, json={})
        self.assertEqual(again.status_code, 400)

    def test_manual_trial_expires_and_subscribing_reactivates(self):
        sa = self.superadmin()
        res = self.anon.post("/api/billing/trial", headers=sa, json={
            "company": "Café Prueba", "slug": "cafe-prueba", "email": "dueno@cafe.dev", "plan": "negocio"})
        self.assertEqual(res.status_code, 200, res.text)
        self.assertTrue(tenant_registry.is_active("cafe-prueba"))
        # Vence la prueba -> se pausa
        billing_service._run("UPDATE zenith_subscriptions SET paid_until = '2000-01-01T00:00:00+00:00' "
                             "WHERE tenant = 'cafe-prueba'")
        billing_service.enforce("cafe-prueba")
        self.assertFalse(tenant_registry.is_active("cafe-prueba"))
        # Correo equivocado no puede adoptar la empresa
        bad = self.anon.post("/api/public/billing/activate", json={
            "subscription_id": "I-CAFE000001", "company": "Café", "slug": "cafe-prueba", "email": "otro@x.dev"})
        self.assertEqual(bad.status_code, 400)
        ok = self.anon.post("/api/public/billing/activate", json={
            "subscription_id": "I-CAFE000002", "company": "Café", "slug": "cafe-prueba", "email": "dueno@cafe.dev"})
        self.assertEqual(ok.status_code, 200, ok.text)
        self.assertTrue(tenant_registry.is_active("cafe-prueba"))

    def test_activate_cannot_create_new_company(self):
        res = self.anon.post("/api/public/billing/activate", json={
            "subscription_id": "I-NUEVA00001", "company": "Nueva", "slug": "empresa-nueva", "email": "n@n.dev"})
        self.assertEqual(res.status_code, 400)
        self.assertIsNone(tenant_registry.get("empresa-nueva"))

    def test_webhook_pauses_and_reactivates(self):
        self.anon.post("/api/billing/trial", headers=self.superadmin(), json={
            "company": "Pupusería Ana", "slug": "pupuseria-ana", "email": "ana@pupuseria.dev"})
        res = self.anon.post("/api/public/billing/activate", json={
            "subscription_id": "I-ABC123456", "company": "Pupusería Ana", "slug": "pupuseria-ana",
            "email": "ana@pupuseria.dev"})
        self.assertEqual(res.status_code, 200, res.text)
        self.assertTrue(tenant_registry.is_active("pupuseria-ana"))
        self.assertTrue(any(i["role"] == "admin" for i in user_service.list_invitations("pupuseria-ana")))
        # Repetir la activación no crea otra empresa
        again = self.anon.post("/api/public/billing/activate", json={
            "subscription_id": "I-ABC123456", "company": "Otra", "slug": "otra", "email": "ana@pupuseria.dev"})
        self.assertTrue(again.json().get("already"), again.text)

        self.paypal_status = "SUSPENDED"
        hook = self.anon.post("/webhook/paypal", json={"event_type": "BILLING.SUBSCRIPTION.SUSPENDED",
                                                       "resource": {"id": "I-ABC123456"}})
        self.assertEqual(hook.status_code, 200)
        self.assertFalse(tenant_registry.is_active("pupuseria-ana"))

        self.paypal_status = "ACTIVE"
        self.anon.post("/webhook/paypal", json={"event_type": "BILLING.SUBSCRIPTION.ACTIVATED",
                                                "resource": {"id": "I-ABC123456"}})
        self.assertTrue(tenant_registry.is_active("pupuseria-ana"))

    def test_unpaid_subscription_rejected(self):
        self.paypal_status = "CANCELLED"
        res = self.anon.post("/api/public/billing/activate", json={
            "subscription_id": "I-NOPAGO1234", "company": "No Pago", "slug": "no-pago", "email": "x@y.dev"})
        self.assertEqual(res.status_code, 400)
        self.assertIsNone(tenant_registry.get("no-pago"))

    def test_bad_webhook_signature_rejected(self):
        with patch.object(billing_service, "verify_webhook", lambda headers, event: False):
            res = self.anon.post("/webhook/paypal", json={"event_type": "X", "resource": {"id": "I-1"}})
        self.assertEqual(res.status_code, 400)
