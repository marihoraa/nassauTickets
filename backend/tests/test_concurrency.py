import sys
import tempfile
import threading
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app import create_app
from models import Desk, User, db
from services.auth_service import hash_password
from services.ticket_service import call_next_ticket, emit_ticket


class TestConcurrencyControl(unittest.TestCase):
    def setUp(self):
        self.tmp_dir = tempfile.TemporaryDirectory()
        db_file = Path(self.tmp_dir.name) / "concurrency_test.db"
        self.app = create_app(
            {
                "TESTING": True,
                "SQLALCHEMY_DATABASE_URI": f"sqlite:///{db_file}",
                "SKIP_SEED": True,
                "TESTING_SKIP_ACCESS_LOG": True,
            }
        )
        with self.app.app_context():
            db.session.add_all([
                User(
                    id="u-aa-1",
                    name="Atendente 1",
                    email="a1@lab.com",
                    password_hash=hash_password("123456"),
                    role="ATENDENTE",
                    active=True,
                ),
                Desk(number=1, label="Guichê 01", active=True),
                Desk(number=2, label="Guichê 02", active=True),
                Desk(number=3, label="Guichê 03", active=True),
                Desk(number=4, label="Guichê 04", active=True),
            ])
            db.session.commit()
            for tp in ("SP", "SE", "SG", "SP"):
                emit_ticket(tp)

    def tearDown(self):
        with self.app.app_context():
            db.session.remove()
            db.engine.dispose()
        self.tmp_dir.cleanup()

    def test_simultaneous_calls_never_assign_same_ticket_to_two_desks(self):
        barrier = threading.Barrier(4)
        assigned = []
        errors = []
        lock = threading.Lock()

        def worker(desk_num):
            with self.app.app_context():
                attendant = User.query.get("u-aa-1")
                barrier.wait(timeout=5)
                try:
                    tkt, _ = call_next_ticket(attendant, desk_num)
                    if tkt:
                        with lock:
                            assigned.append((desk_num, tkt.code))
                except Exception as exc:
                    with lock:
                        errors.append(str(exc))

        threads = [threading.Thread(target=worker, args=(d,)) for d in (1, 2, 3, 4)]
        for th in threads:
            th.start()
        for th in threads:
            th.join()

        self.assertEqual(errors, [])
        self.assertEqual(len(assigned), 4)
        codes = [code for _, code in assigned]
        self.assertEqual(len(codes), len(set(codes)), f"Duplicidade detectada: {assigned}")

    def test_idempotency_key_prevents_duplicate_call_on_retry(self):
        with self.app.app_context():
            attendant = User.query.get("u-aa-1")
            t1, _ = call_next_ticket(attendant, 1, idempotency_key="retry-key-999")
            t2, _ = call_next_ticket(attendant, 1, idempotency_key="retry-key-999")
            self.assertIsNotNone(t1)
            self.assertEqual(t1.id, t2.id)
            self.assertEqual(t1.code, t2.code)


if __name__ == "__main__":
    unittest.main()
