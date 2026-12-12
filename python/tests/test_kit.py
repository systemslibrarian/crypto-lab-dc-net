import json
import random
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from labkit.game import GameError, SenderGame, fixture_view  # noqa: E402
from solutions.unmask import adversary as unmask  # noqa: E402


class SeededBytes:
    def __init__(self, seed):
        self.random = random.Random(seed)

    def __call__(self, length):
        return bytes(self.random.randrange(256) for _ in range(length))


def play(mode, program, seed):
    game = SenderGame(mode, SeededBytes(seed))
    return game.finish(program(game))


class KitTests(unittest.TestCase):
    def test_shared_browser_python_fixtures(self):
        cases = json.loads((ROOT / "fixtures" / "vectors.json").read_text(encoding="utf-8"))
        for case in cases:
            self.assertEqual(fixture_view(case), case["view"], case["name"])

    def test_contract_types_and_sticky_failure(self):
        game = SenderGame("observer", SeededBytes("invalid"))
        with self.assertRaisesRegex(GameError, r"view\(None\)"):
            game.view(0)
        with self.assertRaisesRegex(GameError, r"view\(None\)"):
            game.finish(0)
        for answer in (True, False, -1, 2, "0", None):
            invalid = SenderGame("observer", SeededBytes(repr(answer)))
            with self.assertRaisesRegex(GameError, "exactly 0"):
                invalid.finish(answer)

    def test_view_is_immutable_to_the_caller_and_repeatable(self):
        game = SenderGame("isolating", SeededBytes("view"))
        first = game.view(None)
        first["knownMasks"].clear()
        second = game.view(None)
        self.assertEqual(set(second["knownMasks"]), {"AB", "BC", "CD", "DE"})

    def test_every_trial_has_fresh_state(self):
        states = set()
        for trial in range(50):
            game = SenderGame("observer", SeededBytes(f"fresh/{trial}"))
            states.add((game.bit, game.payload, tuple(game.masks.values())))
        self.assertEqual(len(states), 50)
        self.assertEqual({bit for bit, _, _ in states}, {0, 1})

    def test_worked_program_matches_exact_and_chance_predictions(self):
        for trial in range(100):
            self.assertTrue(play("isolating", unmask, f"isolating/{trial}"))
        for mode in ("observer", "path"):
            wins = sum(play(mode, unmask, f"{mode}/{trial}") for trial in range(500))
            self.assertGreater(wins, 200)
            self.assertLess(wins, 300)


if __name__ == "__main__":
    unittest.main()
