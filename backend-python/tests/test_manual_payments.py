"""Pagos cobrados por fuera: activan el plan hasta una fecha y cobran la instalación una sola vez."""
from datetime import datetime, timedelta, timezone

from services.billing_service import SETUP_FEE, _add_period, billing_service
from services.tenant_service import tenant_registry
from tests.test_tenants import TenantTestCase


def date(value):
    return datetime.fromisoformat(value)


class TestManualPayments(TenantTestCase):
    SLUG = "paga-directo"

    def setUp(self):
        super().setUp()
        billing_service.ensure()
        if not tenant_registry.get(self.SLUG):
            tenant_registry.create(self.SLUG, "Paga Directo", "clave-directo-123")
        tenant_registry.update(self.SLUG, active=True)
        for table in ("zenith_subscriptions", "zenith_payments"):
            billing_service._run(f"DELETE FROM {table} WHERE tenant = ?", (self.SLUG,))

    def trial(self, days):
        ends = (datetime.now(timezone.utc) + timedelta(days=days)).isoformat(timespec="seconds")
        billing_service._run(
            "INSERT INTO zenith_subscriptions (subscription_id, tenant, plan_key, cycle, status, paid_until, created_at) "
            "VALUES ('TRIAL-paga-directo', ?, 'negocio', 'monthly', 'TRIAL', ?, '2026-01-01')", (self.SLUG, ends))
        billing_service.enforce(self.SLUG)
        return ends

    def test_month_arithmetic(self):
        jan31 = datetime(2027, 1, 31, tzinfo=timezone.utc)
        self.assertEqual(_add_period(jan31, "monthly").strftime("%Y-%m-%d"), "2027-02-28")
        self.assertEqual(_add_period(jan31, "yearly").strftime("%Y-%m-%d"), "2028-01-31")
        dec = datetime(2026, 12, 15, tzinfo=timezone.utc)
        self.assertEqual(_add_period(dec, "monthly").strftime("%Y-%m-%d"), "2027-01-15")

    def test_installation_only_on_first_monthly_payment(self):
        first = billing_service.register_payment(self.SLUG, "negocio", "monthly")
        self.assertEqual((first["price"], first["setup_fee"], first["total"]), (39, SETUP_FEE, 39 + SETUP_FEE))
        second = billing_service.register_payment(self.SLUG, "negocio", "monthly")
        self.assertEqual((second["setup_fee"], second["total"]), (0, 39))

    def test_yearly_never_pays_installation_even_if_later_monthly(self):
        self.assertEqual(billing_service.register_payment(self.SLUG, "pro", "yearly")["total"], 790)
        self.assertEqual(billing_service.register_payment(self.SLUG, "pro", "monthly")["setup_fee"], 0)

    def test_paying_during_the_trial_keeps_the_remaining_days(self):
        ends = self.trial(5)
        paid = billing_service.register_payment(self.SLUG, "negocio", "monthly")
        self.assertEqual(paid["starts"], ends)
        self.assertEqual(date(paid["paid_until"]), _add_period(date(ends), "monthly"))
        again = billing_service.register_payment(self.SLUG, "negocio", "monthly")
        self.assertEqual(again["starts"], paid["paid_until"])  # pagar por adelantado suma, no pisa
        sub = billing_service.subscription_for_tenant(self.SLUG)
        self.assertEqual((sub["status"], sub["paid_until"]), ("ACTIVE", again["paid_until"]))
        self.assertEqual(billing_service.list_trials(), [t for t in billing_service.list_trials() if t["tenant"] != self.SLUG])

    def test_payment_reactivates_an_expired_trial_and_changes_the_plan(self):
        self.trial(-1)
        self.assertFalse(tenant_registry.is_active(self.SLUG))
        billing_service.register_payment(self.SLUG, "pro", "monthly")
        self.assertTrue(tenant_registry.is_active(self.SLUG))
        self.assertEqual(billing_service.plan_of(self.SLUG)["name"], "Pro")
        self.assertEqual(billing_service.plan_limit(self.SLUG, "users"), 15)

    def test_pauses_after_grace_period_without_a_new_payment(self):
        billing_service.register_payment(self.SLUG, "negocio", "monthly")
        for days_late, active in ((3, True), (6, False)):
            until = (datetime.now(timezone.utc) - timedelta(days=days_late)).isoformat(timespec="seconds")
            billing_service._run("UPDATE zenith_subscriptions SET paid_until = ? WHERE tenant = ?", (until, self.SLUG))
            billing_service.enforce(self.SLUG)
            self.assertEqual(tenant_registry.is_active(self.SLUG), active, days_late)

    def test_cancel_does_not_call_paypal_and_keeps_paid_time(self):
        billing_service.register_payment(self.SLUG, "negocio", "monthly")
        self.assertEqual(billing_service.cancel(self.SLUG)["status"], "CANCELLED")
        self.assertTrue(tenant_registry.is_active(self.SLUG))

    def test_only_superadmin_can_register_payments(self):
        url = f"/api/billing/payments/{self.SLUG}"
        body = {"plan": "negocio", "cycle": "monthly"}
        owner = self.login(self.SLUG, "clave-directo-123")
        self.assertIn(self.anon.post(url, json=body, headers=owner).status_code, (401, 403))
        self.assertIn(self.anon.post(url, json=body).status_code, (401, 403))
        sa = self.superadmin()
        self.assertEqual(self.anon.get(url, headers=sa).json()["total"], 39 + SETUP_FEE)
        self.assertEqual(self.anon.post(url, json=body, headers=sa).status_code, 200)
        self.assertEqual(self.anon.post(url, json={"plan": "x", "cycle": "monthly"}, headers=sa).status_code, 400)
        self.assertEqual(self.anon.post("/api/billing/payments/default", json=body, headers=sa).status_code, 400)
