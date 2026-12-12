"""Native mirror of the DC-net sender-anonymity distinguishing games."""

import copy
import secrets

PARTICIPANTS = ("A", "B", "C", "D", "E")
EDGES = (
    ("AB", "A", "B"),
    ("BC", "B", "C"),
    ("CD", "C", "D"),
    ("DE", "D", "E"),
    ("EA", "E", "A"),
)
EDGE_NAMES = tuple(edge[0] for edge in EDGES)
INCIDENT = {
    participant: [name for name, left, right in EDGES if participant in (left, right)]
    for participant in PARTICIPANTS
}
COALITIONS = {
    "observer": (),
    "isolating": ("B", "D"),
    "path": ("B",),
}
CANDIDATES = ("C", "E")
WIDTH = 8


class GameError(Exception):
    """A fail-closed game contract violation."""


def _xor(*parts):
    if not parts or any(len(part) != len(parts[0]) for part in parts):
        raise GameError("All XOR inputs must have the same nonzero width.")
    output = bytearray(len(parts[0]))
    for part in parts:
        for index, value in enumerate(part):
            output[index] ^= value
    return bytes(output)


class SenderGame:
    """One fair-bit game with an immutable coalition view."""

    def __init__(self, mode="observer", random_bytes=None):
        if mode not in COALITIONS:
            raise GameError("Unknown construction.")
        self.mode = mode
        self._random_bytes = random_bytes or secrets.token_bytes
        self.bit = self._fresh(1)[0] & 1
        self.payload = b""
        while not any(self.payload):
            self.payload = self._fresh(WIDTH)
        self.masks = {name: self._fresh(WIDTH) for name in EDGE_NAMES}
        sender = CANDIDATES[self.bit]
        inputs = {
            participant: self.payload if participant == sender else bytes(WIDTH)
            for participant in PARTICIPANTS
        }
        broadcasts = {
            participant: _xor(inputs[participant], *(self.masks[edge] for edge in INCIDENT[participant]))
            for participant in PARTICIPANTS
        }
        coalition = COALITIONS[mode]
        known = {
            edge
            for participant in coalition
            for edge in INCIDENT[participant]
        }
        self._view = {
            "coalition": list(coalition),
            "candidates": list(CANDIDATES),
            "edges": {participant: list(INCIDENT[participant]) for participant in PARTICIPANTS},
            "broadcasts": {participant: value.hex() for participant, value in broadcasts.items()},
            "knownMasks": {name: self.masks[name].hex() for name in EDGE_NAMES if name in known},
            "aggregate": _xor(*(broadcasts[participant] for participant in PARTICIPANTS)).hex(),
        }
        self._closed = False
        self._failure = None

    def _fresh(self, length):
        value = self._random_bytes(length)
        if not isinstance(value, (bytes, bytearray)) or len(value) != length:
            raise GameError("Random source returned an invalid byte string.")
        return bytes(value)

    def _fail(self, error):
        if self._failure is None:
            self._failure = error if isinstance(error, GameError) else GameError(str(error))
        raise self._failure

    def _check_open(self):
        if self._failure is not None:
            raise self._failure
        if self._closed:
            raise GameError("This game is already closed.")

    def view(self, argument):
        self._check_open()
        if argument is not None:
            self._fail(GameError("Call view(None)."))
        return copy.deepcopy(self._view)

    def finish(self, answer):
        self._check_open()
        if type(answer) is not int or answer not in (0, 1):
            self._fail(GameError("Return exactly 0 (C sent) or 1 (E sent)."))
        self._closed = True
        return answer == self.bit


class _FixtureBytes:
    def __init__(self, chunks):
        self.chunks = [bytes.fromhex(chunk) for chunk in chunks]
        self.cursor = 0

    def __call__(self, length):
        if self.cursor >= len(self.chunks):
            raise GameError("Fixture random source was exhausted.")
        value = self.chunks[self.cursor]
        self.cursor += 1
        if len(value) != length:
            raise GameError(f"Fixture supplied {len(value)} bytes where {length} were requested.")
        return value


def fixture_view(case):
    """Run one shared deterministic browser/Python fixture."""
    source = _FixtureBytes(case["random"])
    game = SenderGame(case["mode"], source)
    if source.cursor != len(source.chunks):
        raise GameError("Fixture left random chunks unused.")
    return game.view(None)
