"""Instalación: una sola vez con el primer pago mensual después de la prueba; gratis en el plan anual."""
import unittest
from unittest.mock import patch

from services.billing_service import PLANS, SETUP_FEE, billing_service


def amounts(cycles):
    return [(c["tenure_type"], c["frequency"]["interval_unit"], c["total_cycles"],
             c.get("pricing_scheme", {}).get("fixed_price", {}).get("value")) for c in cycles]


class TestSetupFee(unittest.TestCase):
    def test_monthly_charges_installation_once_after_the_trial(self):
        cycles = billing_service._billing_cycles(PLANS["negocio"], "monthly")
        self.assertEqual(amounts(cycles), [
            ("TRIAL", "DAY", 1, None),
            ("TRIAL", "MONTH", 1, f"{39 + SETUP_FEE:.2f}"),
            ("REGULAR", "MONTH", 0, "39.00"),
        ])
        self.assertEqual([c["sequence"] for c in cycles], [1, 2, 3])

    def test_yearly_has_no_installation(self):
        cycles = billing_service._billing_cycles(PLANS["negocio"], "yearly")
        self.assertEqual(amounts(cycles), [("TRIAL", "DAY", 1, None), ("REGULAR", "YEAR", 0, "390.00")])

    def test_old_monthly_plans_are_replaced_but_still_recognized(self):
        stored = {"_product": "PROD-1"}
        for key in PLANS:
            stored[f"{key}:monthly"], stored[f"{key}:yearly"] = f"P-OLD-{key}", f"P-YEAR-{key}"
        created = []

        def fake_api(method, path, body=None):
            created.append(body["name"])
            return {"id": f"P-NEW-{len(created)}"}

        def save(ids):
            snapshot = dict(ids)
            stored.clear()
            stored.update(snapshot)

        with patch.object(billing_service, "_plan_ids", lambda: dict(stored)), \
                patch.object(billing_service, "_save_plan_ids", save), \
                patch.object(billing_service, "_api", fake_api):
            billing_service.setup_plans()
            billing_service.setup_plans()  # repetirlo no crea nada más
            self.assertEqual(len(created), len(PLANS))  # solo los mensuales
            self.assertTrue(stored["negocio:monthly"].startswith("P-NEW-"))
            self.assertEqual(stored["negocio:yearly"], "P-YEAR-negocio")
            self.assertEqual(billing_service._plan_for_paypal_id("P-OLD-negocio"), ("negocio", "monthly"))
