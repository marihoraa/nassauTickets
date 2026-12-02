import random
import sys
import unittest
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from services.rules import (
    TICKET_STATES,
    build_ticket_code,
    get_priority_order,
    is_within_business_hours,
)
from services.simulation_service import (
    build_audio_announcement_payload,
    sample_simulated_duration_seconds,
    should_simulate_no_show,
)
from services.state_machine import (
    ALL_STATES,
    InvalidStateTransitionError,
    can_transition,
    validate_transition,
)
from services.validation import (
    validate_desk_number,
    validate_email,
    validate_period,
)


class TestBusinessRulesAndStateMachine(unittest.TestCase):
    def test_ticket_numbering_yymmdd_ppsq(self):
        ref = datetime(2026, 11, 26, 9, 30)
        self.assertEqual(build_ticket_code("SP", 1, ref), "261126-SP001")
        self.assertEqual(build_ticket_code("SE", 15, ref), "261126-SE015")
        self.assertEqual(build_ticket_code("SG", 120, ref), "261126-SG120")
        with self.assertRaises(ValueError):
            build_ticket_code("XX", 1, ref)

    def test_priority_alternation_cycle(self):
        # [SP] -> [SE|SG] -> [SP] -> [SE|SG]
        self.assertEqual(get_priority_order(None), ["SP", "SE", "SG"])
        self.assertEqual(get_priority_order("SG"), ["SP", "SE", "SG"])
        self.assertEqual(get_priority_order("SE"), ["SP", "SE", "SG"])
        self.assertEqual(get_priority_order("SP"), ["SE", "SG", "SP"])

    def test_business_hours_07_to_17(self):
        self.assertFalse(is_within_business_hours("real", datetime(2026, 11, 26, 6, 59)))
        self.assertTrue(is_within_business_hours("real", datetime(2026, 11, 26, 7, 0)))
        self.assertTrue(is_within_business_hours("real", datetime(2026, 11, 26, 16, 59)))
        self.assertFalse(is_within_business_hours("real", datetime(2026, 11, 26, 17, 0)))
        self.assertTrue(is_within_business_hours("simulated_open", datetime(2026, 11, 26, 22, 0)))
        self.assertFalse(is_within_business_hours("simulated_closed", datetime(2026, 11, 26, 10, 0)))

    def test_state_machine_has_seven_states_and_validates_transitions(self):
        self.assertEqual(len(ALL_STATES), 7)

        # Fluxo feliz direto
        validate_transition(TICKET_STATES["EMITIDA"], TICKET_STATES["AGUARDANDO"])
        validate_transition(TICKET_STATES["AGUARDANDO"], TICKET_STATES["CHAMADA"])
        validate_transition(TICKET_STATES["CHAMADA"], TICKET_STATES["EM_ATENDIMENTO"])
        validate_transition(TICKET_STATES["EM_ATENDIMENTO"], TICKET_STATES["ATENDIDA"])

        # Fluxo com 2ª chamada e ausência
        validate_transition(TICKET_STATES["CHAMADA"], TICKET_STATES["CHAMADA_NOVAMENTE"])
        validate_transition(TICKET_STATES["CHAMADA_NOVAMENTE"], TICKET_STATES["NAO_COMPARECEU"])
        validate_transition(TICKET_STATES["CHAMADA_NOVAMENTE"], TICKET_STATES["EM_ATENDIMENTO"])

        # Transições inválidas devem ser rejeitadas
        invalid_pairs = [
            (TICKET_STATES["AGUARDANDO"], TICKET_STATES["ATENDIDA"]),
            (TICKET_STATES["CHAMADA"], TICKET_STATES["NAO_COMPARECEU"]),  # exige 2 chamadas
            (TICKET_STATES["CHAMADA"], TICKET_STATES["ATENDIDA"]),        # exige iniciar antes
            (TICKET_STATES["ATENDIDA"], TICKET_STATES["CHAMADA"]),        # terminal
            (TICKET_STATES["NAO_COMPARECEU"], TICKET_STATES["EM_ATENDIMENTO"]),  # terminal
            (TICKET_STATES["CHAMADA_NOVAMENTE"], TICKET_STATES["CHAMADA_NOVAMENTE"]),
        ]
        for cur, nxt in invalid_pairs:
            self.assertFalse(can_transition(cur, nxt))
            with self.assertRaises(InvalidStateTransitionError):
                validate_transition(cur, nxt)

    def test_simulated_tm_distributions_and_abandonment(self):
        rng = random.Random(2026)
        sp_samples = [sample_simulated_duration_seconds("SP", rng) for _ in range(500)]
        sg_samples = [sample_simulated_duration_seconds("SG", rng) for _ in range(500)]
        se_samples = [sample_simulated_duration_seconds("SE", rng) for _ in range(1000)]

        # SP: 10..20 min (600..1200s)
        self.assertTrue(all(600 <= s <= 1200 for s in sp_samples))
        self.assertAlmostEqual(sum(sp_samples) / len(sp_samples), 900, delta=45)

        # SG: 2..8 min (120..480s)
        self.assertTrue(all(120 <= s <= 480 for s in sg_samples))
        self.assertAlmostEqual(sum(sg_samples) / len(sg_samples), 300, delta=25)

        # SE: 60s (95%) ou 300s (5%)
        self.assertTrue(all(s in (60, 300) for s in se_samples))
        ratio_1min = sum(1 for s in se_samples if s == 60) / len(se_samples)
        self.assertGreater(ratio_1min, 0.91)
        self.assertLess(ratio_1min, 0.99)

        # Abandono ~5%
        no_shows = sum(1 for _ in range(2000) if should_simulate_no_show(rng, 0.05))
        self.assertGreater(no_shows / 2000, 0.03)
        self.assertLess(no_shows / 2000, 0.07)

    def test_audio_announcement_payload(self):
        first = build_audio_announcement_payload("SP", 7, 3, is_last_call=False)
        self.assertEqual(first["sequence"], "007")
        self.assertEqual(first["deskNumber"], 3)
        self.assertFalse(first["isLastCall"])
        self.assertNotIn("Última chamada", first["text"])

        second = build_audio_announcement_payload("SE", 12, 2, is_last_call=True)
        self.assertTrue(second["isLastCall"])
        self.assertEqual(second["prefix"], "Última chamada")
        self.assertTrue(second["text"].startswith("Última chamada."))

    def test_input_validators(self):
        self.assertEqual(validate_email("  Gestor@NassauTickets.com "), "gestor@nassautickets.com")
        with self.assertRaises(ValueError):
            validate_email("invalido")
        self.assertEqual(validate_desk_number("3"), 3)
        with self.assertRaises(ValueError):
            validate_desk_number(0)
        self.assertEqual(validate_period("monthly"), "monthly")
        with self.assertRaises(ValueError):
            validate_period("yearly")


if __name__ == "__main__":
    unittest.main()
