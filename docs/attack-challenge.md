# Challenge: who sent the message?

Worksheet for instructors and students. The **Challenge** is the last tab on
the live page. It runs Python in the shared Crypto Lab worker runner
(`crypto-lab-hidden-bit`), pinned at an immutable reviewed commit. Download the
kit from the panel to run the same game without a browser.

## The game

1. Each game runs one round of this lab's DC-net on the five-cycle
   A–B–C–D–E–A, with fresh pairwise masks.
2. A fair coin picks the sender, C or E, of a random nonzero 8-byte message.
   Both worlds use the same masks; only the sender differs.
3. The program sees every broadcast, the aggregate, and only the masks its
   coalition holds. `def adversary(oracle) -> int:` returns 0 for C or 1 for E.
4. Repeated valid `oracle.view(None)` calls return the same immutable snapshot.
   An invalid call fails the trial closed, even if student code catches the
   exception.

| Exercise  | Coalition | Honest components once it is removed |
| --------- | --------- | ------------------------------------ |
| Observer  | none      | {A, B, C, D, E}                      |
| Isolating | {B, D}    | {C} and {E, A}                       |
| Control   | {B}       | {C, D, E, A}                         |

## Predictions, worked out before the code

The worked Python program unmasks any candidate whose every mask the coalition
holds: input = broadcast XOR its incident masks.

| Exercise  | Predicted success                                                                                                       |
| --------- | ----------------------------------------------------------------------------------------------------------------------- |
| Observer  | exactly 1/2: no candidate can be unmasked, so the program always answers 0                                              |
| Isolating | 1: C's two masks, BC and CD, are both known                                                                             |
| Control   | exactly 1/2: C and E stay connected through D, so the two worlds' views have identical distributions, for every program |

## How the checker is tested

`src/dcnet/sender-challenge.test.ts` covers the following:

- **The round.** It is a real round of the lab's `runRound`: the broadcasts
  XOR to the message, and unmasking C shows whether C sent.
- **The masks revealed.** They are exactly the coalition's incident masks.
- **The isolating coalition.** It matches the lab's own `connectedComponents`
  over the induced honest graph.
- **Both worlds.** They share the masks and the view shape.
- **The rules.** Malformed calls and answers are refused, and a finished game
  is closed.
- **The worked program.** It meets the predictions.

`npm run test:student-mutations` applies 9 mutations to the challenger. Each
must be caught by its named owning assertion. The evidence is in
`docs/evidence/student-challenge-mutations.json` and in each CI run's artifact.

## Further reading

Read these sources in exhibit order. The live notes say what to look for in
each one; the DOI metadata below was verified on 11 December 2026.

- **Fresh masks, anonymity graph and one-use boundary.** David Chaum, “The dining cryptographers problem: Unconditional sender and recipient untraceability,” _Journal of Cryptology_ 1(1), 1988, pp. 65–75; [doi:10.1007/bf00206326](https://doi.org/10.1007/bf00206326). Library ID CL17461.
- **Disrupter detection.** Jurjen Bos and Bert den Boer, “Detection of Disrupters in the DC Protocol,” _Lecture Notes in Computer Science_, 1990, pp. 320–327; [doi:10.1007/3-540-46885-4_33](https://doi.org/10.1007/3-540-46885-4_33). Library ID CL18823.
- **Disruption resistance and accountability.** Philippe Golle and Ari Juels, “Dining Cryptographers Revisited,” _Lecture Notes in Computer Science_, 2004, pp. 456–473; [doi:10.1007/978-3-540-24676-3_27](https://doi.org/10.1007/978-3-540-24676-3_27). Library ID CL16358.
- **Verifiable contributions comparison.** Henry Corrigan-Gibbs, David Isaac Wolinsky and Bryan Ford, “Proactively Accountable Anonymous Messaging in Verdict,” _22nd USENIX Security Symposium_, 2013, pp. 147–162; [official USEN publication](https://www.usenix.org/conference/usenixsecurity13/technical-sessions/presentation/corrigan-gibbs) (no DOI). Library ID ARX-1209.4819v3.
- **Scheduling boundary.** Anna Krasnova, Moritz Neikes and Peter Schwabe, “Footprint Scheduling for Dining-Cryptographer Networks,” _Lecture Notes in Computer Science_, 2017, pp. 385–402; [doi:10.1007/978-3-662-54970-4_23](https://doi.org/10.1007/978-3-662-54970-4_23)
