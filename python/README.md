# DC-net Challenge kit

The same three games as the Challenge tab on the page, for your own computer.
You need Python 3.11 or newer and nothing else.

## Start here

```bash
python run_game.py starters/adversary.py
python run_game.py solutions/unmask.py --mode isolating
python run_game.py solutions/unmask.py --mode path --trials 200
python -m unittest discover -s tests
```

Write your program in a copy of `starters/adversary.py`. It must define
`def adversary(oracle) -> int:` and return `0` if you think C sent or `1` if
you think E sent (`True` and `False` count as 1 and 0, as on the page).

## The games

Every game runs one round of the DC-net on the ring A–B–C–D–E–A. A hidden bit
decides who sends: bit 0 means C sends, bit 1 means E sends. The sender's input
is a new nonzero 8-byte message; every other input is 8 zero bytes. The five
masks AB, BC, CD, DE and EA are 8 new random bytes each. Every broadcast is the
participant's input XOR the two masks it uses.

| `--mode`             | On the page                       | Masks your program knows |
| -------------------- | --------------------------------- | ------------------------ |
| `observer` (default) | Outside observer: broadcasts only | none                     |
| `isolating`          | Coalition {B, D}: C is isolated   | AB, BC, CD, DE           |
| `path`               | Control: coalition {B} alone      | AB, BC                   |

`oracle.view(None)` returns a dict:

```text
{"coalition": list[str], "candidates": ["C", "E"], "edges": dict[str, list[str]],
 "broadcasts": dict[str, str], "knownMasks": dict[str, str], "aggregate": str}
```

`edges["C"]` names the two masks that C uses. Every hex string is 8 bytes.
The aggregate is the XOR of all five broadcasts. Every call returns the same
view, so one call is enough.

## Rules, as on the page

- Your program runs in a separate Python process. Its oracle has one method,
  `view`, and nothing else. The hidden bit, the message and the unknown masks
  stay in the `run_game.py` process.
- Your program starts again from the beginning in every game. One game may take
  at most 4 seconds and at most 1,024 oracle calls.
- `view` takes exactly one argument, `None`. `view()`, `view(1)` or two
  arguments break a rule.
- The first broken rule (a wrong call, a wrong return value, an error, a time
  out) stops the game and the whole batch, even when your program catches the
  error. A stopped game is never counted as a loss.

## How to win

A guess is correct when it names the real sender. `run_game.py` prints the
success rate, the signed advantage (2 × success rate − 1) with its Wilson 95%
interval, and your guesses in each world, as the page does.

Predictions for the worked program in `solutions/unmask.py`:

- `isolating`: success rate exactly 1. B and D know both masks that C uses.
- `observer` and `path`: success rate exactly 1/2 for every program. C and E
  stay connected by masks that the coalition does not know, so both worlds look
  the same. A finite run lands near 1/2, not exactly on it.

## What is in the kit

- `starters/adversary.py`: the page's starter.
- `solutions/unmask.py`: the page's worked solution.
- `run_game.py`: plays fresh games and prints the results.
- `oracle.py` and `labkit/game.py`: the games.
- `labkit/helpers.py`: the helpers that are in scope in your program, the same
  file the page loads: `hex`, `xor`, `blocks`, `concat`, `equal`,
  `complement` and `fill`. `hex(text)` turns hex text into bytes.
- `fixtures/vectors.json`: fixed games that the page's tests and this kit's
  tests both reproduce.
- `tests/test_kit.py`: tests of every rule above.

The kit writes no hidden bit, mask or random value to a file or a link.
