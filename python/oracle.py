"""Public constructor and shared fixture adapter."""

from labkit.game import SenderGame, fixture_view


def create_game(mode="observer", random_bytes=None):
    """Create one fresh DC-net sender-anonymity game."""
    return SenderGame(mode) if random_bytes is None else SenderGame(mode, random_bytes)


__all__ = ["create_game", "fixture_view"]
