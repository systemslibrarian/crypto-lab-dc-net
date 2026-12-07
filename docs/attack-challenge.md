# Attack Challenge: who sent the message?

Worksheet for instructors and students. The challenge is the **Attack Challenge**
section at the end of the live page. It runs in the shared Crypto Lab student
runner (`crypto-lab-hidden-bit`), pinned at a reviewed commit.

## The game

1. Each game runs one round of this lab's DC-net on the five-cycle
   A–B–C–D–E–A, with fresh pairwise masks.
2. A fair coin picks the sender, C or E, of a random nonzero 8-byte message.
   Both worlds use the same masks; only the sender differs.
3. The program sees every broadcast, the aggregate, and the masks its
   coalition holds. It answers 0 for C or 1 for E.

| Exercise  | Coalition | Honest components once it is removed |
| --------- | --------- | ------------------------------------ |
| Observer  | none      | {A, B, C, D, E}                      |
| Isolating | {B, D}    | {C} and {E, A}                       |
| Control   | {B}       | {C, D, E, A}                         |

## Predictions, worked out before the code

The worked program unmasks any candidate whose every mask the coalition holds:
input = broadcast XOR its masks.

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
