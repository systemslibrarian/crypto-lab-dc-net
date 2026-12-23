"""Tests of the take-home kit: the same games, rules, refusals and results as the page.

Run them with:  python -m unittest discover -s tests
"""

import json
import os
import random
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

import run_game  # noqa: E402
from labkit import game as kit  # noqa: E402
from labkit import helpers  # noqa: E402
from labkit.game import GameError, SenderGame, fixture_view  # noqa: E402
from oracle import EXERCISES, create_game  # noqa: E402

SOLUTION = (ROOT / "solutions" / "unmask.py").read_text(encoding="utf-8")
STARTER = (ROOT / "starters" / "adversary.py").read_text(encoding="utf-8")
PAYLOAD = bytes.fromhex("0102030405060708")
MASKS = [bytes([16 * index + offset for offset in range(8)]) for index in range(5)]


class SeededBytes:
    def __init__(self, seed):
        self.random = random.Random(seed)

    def __call__(self, length):
        return bytes(self.random.randrange(256) for _ in range(length))


class Draws:
    """Fixed draws in the order the game makes them: coin, message, then masks AB, BC, CD, DE, EA."""

    def __init__(self, bit, payload=PAYLOAD, masks=MASKS):
        self.draws = iter([bytes([bit]), payload, *masks])

    def __call__(self, size):
        value = next(self.draws)
        if len(value) != size:
            raise AssertionError(f"expected {size} random bytes, got {len(value)}")
        return value


def local(source):
    """The program's adversary function, with the helpers in scope (for fast statistics only)."""
    namespace = {name: getattr(helpers, name) for name in helpers.__all__}
    exec(compile(source, "<program>", "exec"), namespace)
    return namespace["adversary"]


def play(source, game, time_limit=run_game.TIME_LIMIT):
    with run_game.Runner(source, time_limit) as runner:
        return runner.play(game)


def stopped(source, game, time_limit=run_game.TIME_LIMIT):
    try:
        play(source, game, time_limit)
    except run_game.GameStopped as stop:
        return str(stop)
    raise AssertionError("the game should have stopped")


def program(body):
    return "def adversary(oracle) -> int:\n" + "".join(f"    {line}\n" for line in body.splitlines())


class GameRules(unittest.TestCase):
    def test_shared_browser_python_fixtures(self):
        cases = json.loads((ROOT / "fixtures" / "vectors.json").read_text(encoding="utf-8"))
        for case in cases:
            self.assertEqual(fixture_view(case), case["view"], case["name"])

    def test_constants_match_the_page(self):
        self.assertEqual(EXERCISES, ("observer", "isolating", "path"))
        self.assertEqual(kit.COALITIONS, {"observer": (), "isolating": ("B", "D"), "path": ("B",)})
        self.assertEqual(kit.CANDIDATES, ("C", "E"))
        self.assertEqual(kit.WIDTH, 8)
        with self.assertRaisesRegex(GameError, "Unknown construction"):
            create_game("everyone")

    def test_view_reveals_exactly_the_coalition_masks(self):
        expected = {"observer": [], "isolating": ["AB", "BC", "CD", "DE"], "path": ["AB", "BC"]}
        for mode in EXERCISES:
            view = SenderGame(mode, Draws(0)).view(None)
            self.assertEqual(sorted(view["knownMasks"]), expected[mode], mode)
            self.assertEqual(view["coalition"], list(kit.COALITIONS[mode]))
            self.assertEqual(sorted(view), ["aggregate", "broadcasts", "candidates", "coalition", "edges", "knownMasks"])

    def test_the_coin_picks_the_sender(self):
        for bit, sender in ((0, "C"), (1, "E")):
            view = SenderGame("isolating", Draws(bit)).view(None)
            broadcasts = {who: bytes.fromhex(value) for who, value in view["broadcasts"].items()}
            self.assertEqual(helpers.xor(*broadcasts.values()), PAYLOAD)
            self.assertEqual(view["aggregate"], PAYLOAD.hex())
            masks = dict(zip(kit.EDGE_NAMES, MASKS))
            for who, edges in kit.INCIDENT.items():
                own = helpers.xor(broadcasts[who], *(masks[edge] for edge in edges))
                self.assertEqual(own, PAYLOAD if who == sender else bytes(8), (bit, who))

    def test_worlds_look_the_same_unless_the_coalition_isolates_a_candidate(self):
        # Changing CD and DE by the message turns "C sent" into "E sent" with identical broadcasts.
        shifted = [MASKS[0], MASKS[1], helpers.xor(MASKS[2], PAYLOAD), helpers.xor(MASKS[3], PAYLOAD), MASKS[4]]
        for mode in ("observer", "path"):
            self.assertEqual(SenderGame(mode, Draws(0)).view(None), SenderGame(mode, Draws(1, masks=shifted)).view(None), mode)
        self.assertNotEqual(
            SenderGame("isolating", Draws(0)).view(None)["knownMasks"],
            SenderGame("isolating", Draws(1, masks=shifted)).view(None)["knownMasks"],
        )

    def test_view_is_a_copy_and_repeatable(self):
        game = SenderGame("isolating", SeededBytes("view"))
        first = game.view(None)
        first["knownMasks"].clear()
        first["broadcasts"]["C"] = "00" * 8
        second = game.view(None)
        self.assertEqual(set(second["knownMasks"]), {"AB", "BC", "CD", "DE"})
        self.assertNotEqual(second["broadcasts"]["C"], "00" * 8)
        self.assertEqual(game.view(None), second)

    def test_every_game_has_fresh_secret_values(self):
        games = [create_game("observer") for _ in range(64)]
        self.assertEqual({game._bit for game in games}, {0, 1})
        self.assertEqual(len({game._payload for game in games}), 64)
        self.assertEqual(len({tuple(game._masks.values()) for game in games}), 64)
        self.assertTrue(all(any(game._payload) for game in games))

    def test_zero_message_is_drawn_again(self):
        game = SenderGame("observer", lambda size, draws=iter([b"\x01", bytes(8), PAYLOAD, *MASKS]): next(draws))
        self.assertEqual(game._payload, PAYLOAD)

    def test_view_refusals_are_sticky(self):
        for argument in (0, False, [], [None, None], "None"):
            game = SenderGame("observer", Draws(0))
            with self.assertRaises(GameError) as caught:
                game.view(argument)
            self.assertEqual(str(caught.exception), kit.VIEW_MESSAGE)
            with self.assertRaisesRegex(GameError, r"view\(None\)"):
                game.view(None)
            with self.assertRaisesRegex(GameError, r"view\(None\)"):
                game.finish(0)

    def test_answers_and_one_score_per_game(self):
        for answer in (True, False, -1, 2, "0", None, 1.0, [0]):
            game = SenderGame("observer", Draws(0))
            with self.assertRaises(GameError) as caught:
                game.finish(answer)
            self.assertEqual(str(caught.exception), kit.ANSWER_MESSAGE)
        game = SenderGame("observer", Draws(1))
        game.finish(1)
        with self.assertRaisesRegex(GameError, "already closed"):
            game.finish(1)
        with self.assertRaisesRegex(GameError, "already closed"):
            game.view(None)

    def test_outcome_texts(self):
        won = SenderGame("observer", Draws(1)).finish(1)
        self.assertEqual((won.won, won.bit, won.guess, won.title), (True, 1, 1, "Correct guess"))
        self.assertEqual(won.detail, "Your guess was 1 (E); the sender was E.")
        lost = SenderGame("observer", Draws(1)).finish(0)
        self.assertEqual((lost.won, lost.title), (False, "Incorrect guess"))
        self.assertEqual(lost.detail, "Your guess was 0 (C); the sender was E.")


class Predictions(unittest.TestCase):
    def test_worked_program_matches_exact_and_chance_predictions(self):
        adversary = local(SOLUTION)

        def score(mode, seed):
            game = SenderGame(mode, SeededBytes(seed))
            return game.finish(adversary(game)).won

        for trial in range(100):
            self.assertTrue(score("isolating", f"isolating/{trial}"))
        for mode in ("observer", "path"):
            wins = sum(score(mode, f"{mode}/{trial}") for trial in range(500))
            self.assertGreater(wins, 200)
            self.assertLess(wins, 300)


class Runner(unittest.TestCase):
    def test_solution_and_starter_files(self):
        for bit in (0, 1):
            self.assertTrue(play(SOLUTION, SenderGame("isolating", Draws(bit))).won)
            self.assertEqual(play(SOLUTION, SenderGame("path", Draws(bit))).guess, 0)
        self.assertIn("# TODO", STARTER)
        self.assertEqual(play(STARTER, SenderGame("isolating", Draws(1))).guess, 0)

    def test_the_program_gets_only_view(self):
        for body, message in [
            ("return oracle._bit", "The oracle has no method '_bit'. This game offers: view."),
            ("return oracle.bit", "The oracle has no method 'bit'. This game offers: view."),
            ("return oracle._masks", "The oracle has no method '_masks'. This game offers: view."),
            ("return oracle.finish(1)", "The oracle has no method 'finish'. This game offers: view."),
            ("oracle._mode = 'isolating'\nreturn 1", "The oracle is read-only."),
        ]:
            self.assertTrue(stopped(program(body), SenderGame("observer", Draws(1))).endswith(message), body)
        listing = program("return 1 if dir(oracle) == ['view'] and repr(oracle) == '<oracle: view>' else 0")
        self.assertTrue(play(listing, SenderGame("observer", Draws(1))).won)

    def test_the_game_is_not_in_the_program_process(self):
        search = program(
            "import gc, sys\n"
            "for value in gc.get_objects():\n"
            # Look for the game itself: its class, or a dict whose fields have the game's types. A test on
            # key names alone is not enough: on Python 3.14 gc also lists the table of interned names,
            # which holds every name this search mentions.
            "    if type(value).__name__ == 'SenderGame' or (isinstance(value, dict) and isinstance(value.get('_bit'), int)\n"
            "            and isinstance(value.get('_payload'), bytes) and isinstance(value.get('_masks'), dict)):\n"
            "        raise RuntimeError('found the game')\n"
            "frame = sys._getframe()\n"
            "while frame is not None:\n"
            "    if any(type(v).__name__ == 'SenderGame' for v in frame.f_locals.values()):\n"
            "        raise RuntimeError('found the game')\n"
            "    frame = frame.f_back\n"
            "return 1"
        )
        self.assertTrue(play(search, SenderGame("observer", Draws(1))).won)
        # The same search finds a game that does sit in the same process, and a dict of its fields.
        with self.assertRaisesRegex(RuntimeError, "found the game"):
            local(search)(create_game("observer"))
        with self.assertRaisesRegex(RuntimeError, "found the game"):
            local(search)(dict(vars(create_game("observer"))))

    def test_page_conversions(self):
        self.assertTrue(play(program("return True"), SenderGame("observer", Draws(1))).won)
        self.assertTrue(play(program("return False"), SenderGame("observer", Draws(0))).won)
        same = "class Same(int):\n    def __eq__(self, other):\n        return True\n    __hash__ = int.__hash__\n"
        self.assertEqual(play(same + program("return Same(0)"), SenderGame("observer", Draws(1))).guess, 0)
        self.assertEqual(stopped(same + program("return Same(5)"), SenderGame("observer", Draws(1))), kit.ANSWER_MESSAGE)
        self.assertTrue(play(program("oracle.view(None)\noracle.view(None)\nreturn 1"), SenderGame("observer", Draws(1))).won)

    def test_refusals_end_the_game_even_when_caught(self):
        cases = [
            ("try:\n    oracle.view(1)\nexcept Exception:\n    pass\nreturn 1", kit.VIEW_MESSAGE),
            ("try:\n    oracle.view()\nexcept Exception:\n    pass\nreturn 1", kit.VIEW_MESSAGE),
            ("oracle.view(None, None)\nreturn 1", kit.VIEW_MESSAGE),
            ("oracle.view(False)\nreturn 1", kit.VIEW_MESSAGE),
            ("try:\n    oracle.view(object())\nexcept Exception:\n    pass\nreturn 1", "cannot send a value of type object"),
            ("try:\n    oracle.view(2 ** 60)\nexcept Exception:\n    pass\nreturn 1", "is too large to send"),
            ("return 1.0", "adversary(oracle) must return the number 0 or 1."),
            ("return 2", "adversary(oracle) must return the number 0 or 1."),
            ("return '1'", "adversary(oracle) must return the number 0 or 1."),
            ("return [1]", "adversary(oracle) must return the number 0 or 1."),
            ("pass", "finished without returning anything"),
            ("raise ValueError('student test failure')", "Line 2: ValueError: student test failure"),
            ("raise SystemExit(0)", "SystemExit"),
        ]
        for bit in (0, 1):
            for body, message in cases:
                self.assertIn(message, stopped(program(body), SenderGame("observer", Draws(bit))), body)

    def test_call_limit_as_on_the_page(self):
        self.assertEqual(run_game.MAX_CALLS, 1024)
        calls = "for _ in range({}):\n    oracle.view(None)\nreturn 1"
        self.assertTrue(play(program(calls.format(1024)), SenderGame("observer", Draws(1))).won)
        self.assertEqual(stopped(program(calls.format(1025)), SenderGame("observer", Draws(1))), "The Python runner sent an invalid oracle request.")

    def test_async_programs_must_await(self):
        awaited = "async def adversary(oracle) -> int:\n    view = await oracle.view(None)\n    return 1\n"
        self.assertTrue(play(awaited, SenderGame("observer", Draws(1))).won)
        forgot = "async def adversary(oracle) -> int:\n    oracle.view(None)\n    return 1\n"
        self.assertIn("Await every oracle.view call", stopped(forgot, SenderGame("observer", Draws(1))))

    def test_time_limit(self):
        self.assertEqual(run_game.TIME_LIMIT, 4.0)
        self.assertIn("took longer than 0.5 seconds", stopped(program("while True:\n    pass"), SenderGame("observer", Draws(1)), time_limit=0.5))

    def test_summary_counts_both_worlds(self):
        outcomes = [SenderGame("observer", Draws(bit)).finish(guess) for bit, guess in ((1, 1), (1, 1), (0, 0), (0, 1))]
        lines = run_game.summary("observer", outcomes)
        self.assertEqual(lines[0], "observer: 3/4 correct guesses, success rate 75.00%")
        self.assertTrue(lines[1].startswith("signed advantage 2 x success - 1 = +0.5000"))
        self.assertIn("bit 1: 2 games, guess 0 in 0, guess 1 in 2", lines)
        self.assertIn("bit 0: 2 games, guess 0 in 1, guess 1 in 1", lines)
        self.assertIn("signed conditional gap P(guess 1 | bit 1) - P(guess 1 | bit 0) = +0.5000", lines)

    def test_run_game_as_a_command(self):
        def command(*arguments):
            return subprocess.run(
                [sys.executable, str(ROOT / "run_game.py"), *arguments],
                capture_output=True, text=True, cwd=tempfile.gettempdir(), timeout=120,
                env={**os.environ, "PYTHONDONTWRITEBYTECODE": "1"},
            )

        solution = str(ROOT / "solutions" / "unmask.py")
        result = command(solution, "--mode", "isolating", "--trials", "12")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("isolating: 12/12 correct guesses, success rate 100.00%", result.stdout)
        self.assertEqual(result.stdout.count("WIN "), 12)
        control = command(solution, "--mode", "path", "--trials", "30")
        self.assertEqual(control.returncode, 0, control.stderr)
        self.assertIn("signed conditional gap P(guess 1 | bit 1) - P(guess 1 | bit 0) = +0.0000", control.stdout)
        with tempfile.TemporaryDirectory() as folder:
            cheat = Path(folder) / "cheat.py"
            cheat.write_text(program("return oracle._bit"), encoding="utf-8")
            refused = command(str(cheat), "--trials", "3")
        self.assertEqual(refused.returncode, 1)
        self.assertIn("game 1 stopped: Line 2: AttributeError: The oracle has no method '_bit'", refused.stdout)
        self.assertIn("never counted as a loss", refused.stdout)
        self.assertNotEqual(command(solution, "--trials", "0").returncode, 0)
        self.assertNotEqual(command(solution, "--mode", "everyone").returncode, 0)


if __name__ == "__main__":
    unittest.main()
