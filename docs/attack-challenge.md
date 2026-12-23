# Challenge: who sent the message?

Worksheet for instructors and students. The **Challenge** is the last tab on
the live page. It runs Python in the shared Crypto Lab runner
(`crypto-lab-hidden-bit`), pinned at an immutable reviewed commit. Download the
kit from the panel to play the same games without a browser.

## The game

1. Each game runs one round of this lab's DC-net on the ring A–B–C–D–E–A, with
   five new random masks.
2. A hidden bit picks the sender, C (bit 0) or E (bit 1), of a new nonzero
   8-byte message. Both worlds use the same masks; only the sender differs.
3. The program sees every broadcast, the aggregate, and only the masks that its
   coalition knows. `def adversary(oracle) -> int:` returns 0 for C or 1 for E.
4. Every call to `oracle.view(None)` returns the same view. A call with
   anything other than `None` stops the game and the batch, even if the
   program catches the error.

| Exercise  | Coalition | Honest groups once the coalition is removed |
| --------- | --------- | ------------------------------------------- |
| Observer  | none      | {A, B, C, D, E}                             |
| Isolating | {B, D}    | {C} and {E, A}                              |
| Control   | {B}       | {C, D, E, A}                                |

## Predictions, worked out before the code

The worked Python program unmasks a candidate when the coalition knows both of
its masks: input = broadcast XOR its two masks.

| Exercise  | Predicted success rate                                                                                                |
| --------- | --------------------------------------------------------------------------------------------------------------------- |
| Observer  | exactly 1/2: no candidate can be unmasked, so the program always answers 0                                            |
| Isolating | 1: C's two masks, BC and CD, are both known                                                                           |
| Control   | exactly 1/2: C and E stay connected through D, so the two worlds' views have the same distribution, for every program |

Why every program is a coin flip in the Observer and Control games: change the
unknown masks CD and DE by the message. That turns the round in which C sent
into a round in which E sent, with exactly the same broadcasts. The change is a
one-to-one map of the masks, so both worlds give the same view with the same
probability.

## How the checker is tested

`src/dcnet/sender-challenge.test.ts` covers the following:

- **The round.** It is a real round of the lab's `runRound`: the broadcasts
  XOR to the message, and unmasking C shows whether C sent.
- **The masks revealed.** They are exactly the masks of the coalition.
- **The isolating coalition.** It matches the lab's own `connectedComponents`
  over the honest graph that remains.
- **Both worlds.** They share the masks and the view shape, and the mask map
  above gives identical views for the observer and for B alone.
- **Fresh randomness.** Every game draws its bit, message and masks with
  `crypto.getRandomValues`; an all-zero message is drawn again.
- **The rules.** Every view argument except `None` is refused, wrong answers
  are refused, a refused game stays closed, and a finished or disposed game is
  closed. Each finished game reports its result texts and record.
- **The worked program.** It meets the predictions.

`npm run test:student-mutations` applies 18 mutations to the challenger. Each
must be caught by its named owning assertion. The evidence is in
`docs/evidence/student-challenge-mutations.json` and in each CI run's artifact.

The Python kit has its own tests (`npm run test:python`): the fixtures, every
rule and refusal above, the page's value conversions, the 4-second and
1,024-call limits, and that the student program cannot reach the game.

## Further reading

Read these sources in exhibit order. The live notes say what to look for in
each one; the DOI metadata below was verified on 11 December 2026.

- **Fresh masks, anonymity graph and one-use boundary.** David Chaum, “The dining cryptographers problem: Unconditional sender and recipient untraceability,” _Journal of Cryptology_ 1(1), 1988, pp. 65–75; [doi:10.1007/bf00206326](https://doi.org/10.1007/bf00206326). Library ID CL17461.
- **Disrupter detection.** Jurjen Bos and Bert den Boer, “Detection of Disrupters in the DC Protocol,” _Lecture Notes in Computer Science_, 1990, pp. 320–327; [doi:10.1007/3-540-46885-4_33](https://doi.org/10.1007/3-540-46885-4_33). Library ID CL18823.
- **Disruption resistance and accountability.** Philippe Golle and Ari Juels, “Dining Cryptographers Revisited,” _Lecture Notes in Computer Science_, 2004, pp. 456–473; [doi:10.1007/978-3-540-24676-3_27](https://doi.org/10.1007/978-3-540-24676-3_27). Library ID CL16358.
- **Verifiable contributions comparison.** Henry Corrigan-Gibbs, David Isaac Wolinsky and Bryan Ford, “Proactively Accountable Anonymous Messaging in Verdict,” _22nd USENIX Security Symposium_, 2013, pp. 147–162; [official USENIX publication](https://www.usenix.org/conference/usenixsecurity13/technical-sessions/presentation/corrigan-gibbs) (no DOI). Library ID ARX-1209.4819v3.
- **Scheduling boundary.** Anna Krasnova, Moritz Neikes and Peter Schwabe, “Footprint Scheduling for Dining-Cryptographer Networks,” _Lecture Notes in Computer Science_, 2017, pp. 385–402; [doi:10.1007/978-3-662-54970-4_23](https://doi.org/10.1007/978-3-662-54970-4_23)
