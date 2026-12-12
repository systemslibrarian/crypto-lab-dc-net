# DC-net Challenge kit

This dependency-free Python 3.11+ kit mirrors the browser’s outside-observer,
isolating-coalition and one-member path sender-anonymity games.

```bash
python run_game.py solutions/unmask.py --mode observer --trials 100
python run_game.py solutions/unmask.py --mode isolating --trials 100
python run_game.py solutions/unmask.py --mode path --trials 100
python -m unittest discover -s tests
```

Write `def adversary(oracle) -> int:`. Call `oracle.view(None)` to receive the
selected coalition’s immutable view. Return `0` if you think C sent or `1` for
E. Repeated valid view calls return the same snapshot and no extra randomness.

Every trial draws a fresh fair bit, nonzero eight-byte message and five fresh
pairwise masks. The isolating-coalition solution has exact success 1. The same
program has success 1/2 for the outside observer and the one-member path
control; finite runs fluctuate around that value.

The helpers `hex`, `bytes`, `xor`, `blocks`, `concat`, `equal`, and
`complement` are in scope (`bytes` is Python’s built-in constructor). The kit
never writes hidden bits, unused masks, randomness or secret-bearing results to
links or persistent storage.
