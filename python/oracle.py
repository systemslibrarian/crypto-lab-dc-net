"""The games of this kit: create_game() makes one fresh game, as the page does for every game.

run_game.py calls create_game() and keeps the game in its own process. Your
program only gets an oracle with one method, view.
"""

from labkit.game import COALITIONS, GameError, SenderGame, fixture_view

EXERCISES = tuple(COALITIONS)


def create_game(mode="observer", random_bytes=None):
    """Create one fresh game: new fair bit, new nonzero 8-byte message, five new masks."""
    return SenderGame(mode) if random_bytes is None else SenderGame(mode, random_bytes)


__all__ = ["EXERCISES", "GameError", "SenderGame", "create_game", "fixture_view"]
