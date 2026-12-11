"""Topes de cada plan: respuestas IA al mes y usuarios."""
import time
from unittest.mock import patch

import services.password_reset_service as prs
from services.ai_service import ai_service
from services.billing_service import PLANS, billing_service
from services.lead_service import lead_service
from services.metrics_service import metrics_service
from services.tenant_service import DEFAULT_TENANT, tenant_context, tenant_registry
from services.user_service import user_service
from tests.test_tenants import TenantTestCase


class TestPlanLimits(TenantTestCase):
    SLUG = "limitada"

    def setUp(self):
        super().setUp()
        patcher = patch.object(prs, "send_in_background", lambda *a, **k: None)
        patcher.start()
        self.addCleanup(patcher.stop)
        billing_service.ensure()
        user_service.ensure()
        if not tenant_registry.get(self.SLUG):
            tenant_registry.create(self.SLUG, "Limitada", "clave-limitada-123")
        for table in ("zenith_users", "zenith_invitations", "zenith_subscriptions"):
            billing_service._run(f"DELETE FROM {table} WHERE tenant = ?", (self.SLUG,))
        billing_service._run(
            "INSERT INTO zenith_subscriptions (subscription_id, tenant, plan_key, cycle, status, created_at) "
            "VALUES ('TRIAL-limitada', ?, 'emprendedor', 'monthly', 'TRIAL', '2026-01-01')", (self.SLUG,))
        with tenant_context(self.SLUG):
            metrics_service._ensure()
            with metrics_service._conn() as run:
                run("DELETE FROM agent_runs")

    def use_replies(self, n, outcome="ok"):
        with tenant_context(self.SLUG):
            for _ in range(n):
                metrics_service.record_run("50370000000", "gemini", "m", time.monotonic(), outcome)

    def invite(self, email):
        return user_service.create_invitation(self.SLUG, "agent", email)

    def accept(self, invite):
        return user_service.accept_invitation(invite["token"], "Persona", "clave-segura-123")

    def test_limits_follow_the_plan(self):
        self.assertEqual(billing_service.plan_limit(self.SLUG, "users"), PLANS["emprendedor"]["users"])
        self.assertIsNone(billing_service.plan_limit(DEFAULT_TENANT, "users"))
        self.assertIsNone(billing_service.plan_limit("acme", "ai_replies"))  # sin plan registrado

    def test_ai_goes_silent_when_quota_is_spent_but_keeps_the_message(self):
        with patch.dict(PLANS["emprendedor"], {"ai_replies": 3}):
            self.use_replies(2)
            self.use_replies(5, outcome="error")  # los errores no gastan cupo
            self.assertFalse(billing_service.ai_quota_exhausted(self.SLUG))
            self.use_replies(1, outcome="fallback")
            self.assertTrue(billing_service.ai_quota_exhausted(self.SLUG))
            with tenant_context(self.SLUG), patch.object(ai_service, "_call_engine") as engine, \
                    patch.object(lead_service, "add_message") as add:
                self.assertEqual(ai_service.generate_reply("50370000000", "¿Tienen horchata?"), "")
            engine.assert_not_called()
            add.assert_called_once_with("50370000000", "user", "¿Tienen horchata?")

    def test_last_month_replies_do_not_count(self):
        self.use_replies(3)
        with tenant_context(self.SLUG):
            with metrics_service._conn() as run:
                run("UPDATE agent_runs SET created_at = '2020-01-15T12:00:00+00:00'")
            self.assertEqual(metrics_service.replies_this_month(), 0)

    def test_pending_invitations_take_a_seat(self):
        self.accept(self.invite("uno@limitada.test"))
        self.invite("dos@limitada.test")
        with self.assertRaisesRegex(ValueError, "permite 2 usuarios"):
            self.invite("tres@limitada.test")
        # Reenviar a la misma persona reemplaza su invitación: no ocupa otro puesto
        self.invite("dos@limitada.test")
        self.assertEqual(user_service.seats_used(self.SLUG), 2)

    def test_cannot_reactivate_a_user_without_a_free_seat(self):
        first = self.accept(self.invite("uno@limitada.test"))
        user_service.update_user(self.SLUG, first["id"], active=False)
        self.accept(self.invite("dos@limitada.test"))
        self.accept(self.invite("tres@limitada.test"))
        with self.assertRaisesRegex(ValueError, "permite 2 usuarios"):
            user_service.update_user(self.SLUG, first["id"], active=True)
        self.assertFalse(user_service.get_user(self.SLUG, first["id"])["active"])

    def test_invitation_cannot_be_accepted_after_downgrade(self):
        self.accept(self.invite("uno@limitada.test"))
        pending = self.invite("dos@limitada.test")
        with patch.dict(PLANS["emprendedor"], {"users": 1}):
            with self.assertRaisesRegex(ValueError, "permite 1 usuarios"):
                self.accept(pending)

    def test_panel_shows_usage(self):
        self.use_replies(4)
        self.invite("uno@limitada.test")
        headers = self.login(self.SLUG, "clave-limitada-123")
        usage = self.anon.get("/api/billing/me", headers=headers).json()["usage"]
        self.assertEqual(usage["ai_replies"], {"used": 4, "limit": 1000})
        self.assertEqual(usage["users"], {"used": 1, "limit": 2})
