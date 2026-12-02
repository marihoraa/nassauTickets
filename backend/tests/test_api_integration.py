import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app import create_app
from models import Desk, Ticket, User, db
from services.auth_service import hash_password


class TestApiIntegration(unittest.TestCase):
    def setUp(self):
        self.app = create_app(
            {
                "TESTING": True,
                "SQLALCHEMY_DATABASE_URI": "sqlite:///:memory:",
                "SKIP_SEED": True,
            }
        )
        self.client = self.app.test_client()

        with self.app.app_context():
            db.session.add_all([
                User(
                    id="u-gestor",
                    name="Gestor Teste",
                    email="gestor@lab.com",
                    password_hash=hash_password("gestor123"),
                    role="GESTOR",
                    active=True,
                ),
                User(
                    id="u-aa",
                    name="Atendente Teste",
                    email="aa@lab.com",
                    password_hash=hash_password("aa123456"),
                    role="ATENDENTE",
                    active=True,
                ),
                Desk(number=1, label="Guichê 01", active=True),
                Desk(number=2, label="Guichê 02", active=True),
            ])
            db.session.commit()

    def tearDown(self):
        with self.app.app_context():
            db.session.remove()
            db.drop_all()

    def _login(self, email, password):
        res = self.client.post("/api/v1/auth/login", json={"email": email, "password": password})
        self.assertEqual(res.status_code, 200)
        return res.get_json()["token"]

    def test_health_openapi_and_security_headers(self):
        res = self.client.get("/api/v1/health")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.get_json()["status"], "ok")
        self.assertEqual(res.headers.get("X-Content-Type-Options"), "nosniff")
        self.assertEqual(res.headers.get("X-Frame-Options"), "DENY")
        self.assertIsNotNone(res.headers.get("X-Request-ID"))

        spec_res = self.client.get("/api/v1/openapi.json")
        self.assertEqual(spec_res.status_code, 200)
        self.assertEqual(spec_res.get_json()["openapi"], "3.0.3")

        docs_res = self.client.get("/api/docs")
        self.assertEqual(docs_res.status_code, 200)

    def test_rbac_protects_gestor_reports_and_allows_anonymous_totem(self):
        # Totem anônimo (sem token) deve funcionar (LGPD)
        emit = self.client.post("/api/v1/tickets", json={"type": "SP"})
        self.assertEqual(emit.status_code, 201)

        # AA comum não pode acessar relatórios de gestor (403)
        aa_token = self._login("aa@lab.com", "aa123456")
        rep_aa = self.client.get(
            "/api/v1/reports/summary?period=daily",
            headers={"Authorization": f"Bearer {aa_token}"},
        )
        self.assertEqual(rep_aa.status_code, 403)

        # Gestor pode acessar relatórios (200)
        gestor_token = self._login("gestor@lab.com", "gestor123")
        rep_gestor = self.client.get(
            "/api/v1/reports/summary?period=daily",
            headers={"Authorization": f"Bearer {gestor_token}"},
        )
        self.assertEqual(rep_gestor.status_code, 200)

    def test_full_lifecycle_alternation_and_invalid_state_transitions(self):
        aa_token = self._login("aa@lab.com", "aa123456")
        auth = {"Authorization": f"Bearer {aa_token}"}

        # Emite SP, SE, SG, SP
        for tp in ("SP", "SE", "SG", "SP"):
            r = self.client.post("/api/v1/tickets", json={"type": tp})
            self.assertEqual(r.status_code, 201)

        # 1ª chamada -> deve ser SP
        c1 = self.client.post("/api/v1/tickets/call-next", json={"deskNumber": 1}, headers=auth)
        self.assertEqual(c1.status_code, 200)
        t1 = c1.get_json()["ticket"]
        self.assertEqual(t1["type"], "SP")
        self.assertFalse(c1.get_json()["audioAnnouncement"]["isLastCall"])

        # Transição inválida: tentar finalizar antes de iniciar (409)
        bad_finish = self.client.post(f"/api/v1/tickets/{t1['id']}/finish", headers=auth)
        self.assertEqual(bad_finish.status_code, 409)

        # Transição inválida: tentar marcar ausente com apenas 1 chamada (409)
        bad_noshow = self.client.post(f"/api/v1/tickets/{t1['id']}/no-show", headers=auth)
        self.assertEqual(bad_noshow.status_code, 409)

        # Iniciar e finalizar com TM simulado
        s1 = self.client.post(f"/api/v1/tickets/{t1['id']}/start", headers=auth)
        self.assertEqual(s1.status_code, 200)
        f1 = self.client.post(
            f"/api/v1/tickets/{t1['id']}/finish",
            json={"simulateTm": True},
            headers=auth,
        )
        self.assertEqual(f1.status_code, 200)
        self.assertEqual(f1.get_json()["ticket"]["status"], "ATENDIDA")
        self.assertGreaterEqual(f1.get_json()["ticket"]["durationSeconds"], 600)

        # 2ª chamada -> após SP, deve chamar SE (prioridade operacional especial)
        c2 = self.client.post("/api/v1/tickets/call-next", json={"deskNumber": 1}, headers=auth)
        t2 = c2.get_json()["ticket"]
        self.assertEqual(t2["type"], "SE")

        # Chamar novamente ("Última chamada") -> depois NÃO_COMPARECEU
        rec2 = self.client.post(f"/api/v1/tickets/{t2['id']}/recall", headers=auth)
        self.assertEqual(rec2.status_code, 200)
        self.assertTrue(rec2.get_json()["audioAnnouncement"]["isLastCall"])
        ns2 = self.client.post(f"/api/v1/tickets/{t2['id']}/no-show", headers=auth)
        self.assertEqual(ns2.status_code, 200)
        self.assertEqual(ns2.get_json()["ticket"]["status"], "NÃO_COMPARECEU")

        # 3ª chamada -> após SE, deve voltar para SP
        c3 = self.client.post("/api/v1/tickets/call-next", json={"deskNumber": 1}, headers=auth)
        self.assertEqual(c3.get_json()["ticket"]["type"], "SP")

        # 4ª chamada -> no guichê 2, após SP sem SE, chama SG
        c4 = self.client.post("/api/v1/tickets/call-next", json={"deskNumber": 2}, headers=auth)
        self.assertEqual(c4.get_json()["ticket"]["type"], "SG")

    def test_panel_returns_only_5_last_calls_and_never_next_ticket(self):
        aa_token = self._login("aa@lab.com", "aa123456")
        auth = {"Authorization": f"Bearer {aa_token}"}

        for _ in range(7):
            self.client.post("/api/v1/tickets", json={"type": "SG"})

        for _ in range(6):
            c = self.client.post("/api/v1/tickets/call-next", json={"deskNumber": 1}, headers=auth)
            tid = c.get_json()["ticket"]["id"]
            self.client.post(f"/api/v1/tickets/{tid}/start", headers=auth)
            self.client.post(f"/api/v1/tickets/{tid}/finish", headers=auth)

        panel = self.client.get("/api/v1/tickets/panel").get_json()
        self.assertEqual(len(panel["recentCalls"]), 5)
        self.assertNotIn("nextTicket", panel)

    def test_outage_reconciliation_removes_offline_called_tickets_from_queue(self):
        gestor_token = self._login("gestor@lab.com", "gestor123")
        auth = {"Authorization": f"Bearer {gestor_token}"}

        t1 = self.client.post("/api/v1/tickets", json={"type": "SP"}).get_json()["ticket"]
        t2 = self.client.post("/api/v1/tickets", json={"type": "SG"}).get_json()["ticket"]

        # Simula reconciliação pós-queda onde t1 foi chamada durante a inatividade
        rec_res = self.client.post(
            "/api/v1/tickets/reconcile-outage",
            json={
                "batchId": "batch-test-001",
                "calledTickets": [
                    {
                        "id": t1["id"],
                        "code": t1["code"],
                        "type": t1["type"],
                        "sequence": t1["sequence"],
                        "status": "CHAMADA",
                        "deskNumber": 1,
                        "attendantName": "Atendente Teste",
                    }
                ],
                "emittedTickets": [],
                "lastCalledPriority": "SP",
            },
            headers=auth,
        )
        self.assertEqual(rec_res.status_code, 200)
        rec = rec_res.get_json()["reconciliation"]
        self.assertEqual(rec["removedFromQueueCount"], 1)
        self.assertIn(t1["code"], rec["removedTicketCodes"])

        # Fila agora só deve conter t2 (t1 foi retirada definitivamente)
        q = self.client.get("/api/v1/tickets/queue-summary").get_json()
        self.assertEqual(q["counts"]["total"], 1)
        self.assertEqual(q["counts"]["SG"], 1)
        self.assertEqual(q["counts"]["SP"], 0)

        # Idempotência: reenviar o mesmo batchId não duplica
        rec_again = self.client.post(
            "/api/v1/tickets/reconcile-outage",
            json={"batchId": "batch-test-001", "calledTickets": []},
            headers=auth,
        )
        self.assertTrue(rec_again.get_json()["alreadyReconciled"])

    def test_shift_close_discards_waiting_but_allows_finishing_active(self):
        gestor_token = self._login("gestor@lab.com", "gestor123")
        auth = {"Authorization": f"Bearer {gestor_token}"}

        self.client.post("/api/v1/tickets", json={"type": "SP"})
        self.client.post("/api/v1/tickets", json={"type": "SG"})

        # Inicia atendimento da 1ª senha
        called = self.client.post("/api/v1/tickets/call-next", json={"deskNumber": 1}, headers=auth).get_json()["ticket"]
        self.client.post(f"/api/v1/tickets/{called['id']}/start", headers=auth)

        # Encerra expediente (17h) -> descarta 1 senha restante
        shift = self.client.patch(
            "/api/v1/settings/shift",
            json={"shiftMode": "simulated_closed"},
            headers=auth,
        )
        self.assertEqual(shift.status_code, 200)
        self.assertEqual(shift.get_json()["discardedCount"], 1)

        # Nova emissão deve ser bloqueada (403)
        blocked_emit = self.client.post("/api/v1/tickets", json={"type": "SP"})
        self.assertEqual(blocked_emit.status_code, 403)

        # Atendimento em curso AINDA pode ser finalizado!
        fin = self.client.post(f"/api/v1/tickets/{called['id']}/finish", headers=auth)
        self.assertEqual(fin.status_code, 200)
        self.assertEqual(fin.get_json()["ticket"]["status"], "ATENDIDA")


if __name__ == "__main__":
    unittest.main()
