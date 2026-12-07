import {
  mountStudentWorkspace,
  type StudentExercise,
} from "crypto-lab-hidden-bit/experiments";
import "crypto-lab-hidden-bit/experiments/style.css";
import {
  createSenderChallenge,
  type CoalitionMode,
} from "./dcnet/sender-challenge";

/** Unmask any candidate whose every pairwise mask the coalition holds. */
export const UNMASK_ATTACK = `async function attack(oracle) {
  const v = await oracle.view(null);
  const hex = (h) => Uint8Array.from(h.match(/../g), (x) => parseInt(x, 16));
  for (const [index, who] of v.candidates.entries()) {
    const masks = v.edges[who];
    if (!masks.every((e) => e in v.knownMasks)) continue;       // cannot unmask this one
    // input = broadcast XOR every incident mask
    const input = masks.reduce((acc, e) => acc.map((b, i) => b ^ hex(v.knownMasks[e])[i]), hex(v.broadcasts[who]));
    const sent = input.some((b) => b !== 0);
    return sent ? index : 1 - index;
  }
  return 0;   // no candidate can be unmasked: a guess
}`;

const starter = `async function attack(oracle) {
  // await oracle.view(null) → { coalition, candidates: ['C', 'E'], edges, broadcasts, knownMasks, aggregate }.
  // edges[p] lists the masks p uses; knownMasks holds those your coalition shares (hex).
  // Return 0 if C sent the message, 1 if E did.
  const v = await oracle.view(null);
  return 0;   // replace with your own test
}`;

const apiHint =
  "async function attack(oracle) → 0 (C sent) or 1 (E sent). await oracle.view(null) → { coalition, candidates, edges, broadcasts, knownMasks, aggregate }.";

function exercise(
  id: string,
  mode: CoalitionMode,
  label: string,
  description: string,
  worked: StudentExercise<0 | 1>["worked"],
): StudentExercise<0 | 1> {
  return {
    id,
    label,
    description,
    apiHint,
    starter,
    worked,
    inputHint:
      "Each game: one round on the five-cycle A–B–C–D–E–A with fresh masks. C or E, by a fair coin, sends an 8-byte message. You see every broadcast and the masks your coalition shares.",
    metric: { kind: "distinguishing" },
    createGame: () => createSenderChallenge(mode),
  };
}

export const senderExercises: readonly StudentExercise<0 | 1>[] = [
  exercise(
    "dc-observer",
    "observer",
    "Outside observer: broadcasts only",
    "No coalition. You see the five broadcasts and their XOR, which is the message.",
    {
      source: UNMASK_ATTACK,
      title: "Try to unmask a candidate",
      prediction:
        "Success exactly 1/2. Without any mask, every broadcast is uniformly random in both worlds, so no program can do better than a coin; this one always answers 0.",
      explanation:
        "Each broadcast is hidden by masks the observer does not hold. Their XOR reveals the message, but nothing about which participant contributed it.",
    },
  ),
  exercise(
    "dc-isolating",
    "isolating",
    "Coalition {B, D}: both of C’s neighbours",
    "B and D collude and pool their masks: AB, BC, CD and DE. Together they hold both masks C uses.",
    {
      source: UNMASK_ATTACK,
      title: "Unmask C",
      prediction:
        "Success 1. C’s broadcast XOR BC XOR CD is C’s input, so the coalition sees directly whether C sent. Removing B and D splits the honest participants into {C} and {E, A}.",
      explanation:
        "A DC-net hides a sender only among the honest participants it stays connected to once the coalition is removed. C’s set has shrunk to itself.",
    },
  ),
  exercise(
    "dc-path",
    "path",
    "Control: coalition {B} alone",
    "B alone holds AB and BC. Removing B leaves the honest path C–D–E–A connected.",
    {
      source: UNMASK_ATTACK,
      title: "The same program with one colluder",
      prediction:
        "Success exactly 1/2. Neither C nor E can be unmasked: C’s mask CD and both of E’s masks stay unknown. Because C and E remain connected through D, the two worlds give identical views.",
      explanation:
        "This is the control, and the guarantee here is information-theoretic: any program, however clever, scores 1/2. Compare the coalition panel above.",
    },
  ),
];

export function mountSenderChallenge(main: HTMLElement): void {
  const panel = document.createElement("section");
  panel.id = "attack-challenge";
  panel.setAttribute("aria-label", "Student Attack Challenge");
  main.append(panel);
  mountStudentWorkspace(panel, {
    exercises: senderExercises,
    heading: "Attack Challenge: who sent the message?",
    kicker: "WRITE, PREDICT, TEST",
    intro:
      "Write your own sender-tracing attack in JavaScript. Each game runs one DC-net round in which C or E sends; your program sees what its coalition sees. Predict how often it names the sender, then see what the coalition’s shape changes.",
    rules:
      "Each game flips a fair coin for the sender and draws fresh masks. Your program returns 0 or 1. The score is the distinguishing success rate; 1/2 is a coin flip. A malformed answer, an exception or a timeout aborts the batch.",
    classroom: {
      title: "A classroom experiment",
      steps: [
        "Run one round in the panels above and check that the XOR of the broadcasts is the message.",
        "Predict the success of an outside observer, then of the coalition {B, D}, and run both.",
        "Run the coalition {B} and explain why it learns nothing about the sender.",
        "Name the smallest coalition that could isolate E, and say why.",
      ],
      handIn:
        "Submit your program, predictions, exported JSON, batch history and Wilson intervals, and a paragraph on why a DC-net’s anonymity set is a connected component, not the whole group.",
      link: {
        href: "https://github.com/systemslibrarian/crypto-lab-dc-net/blob/main/docs/attack-challenge.md",
        label: "Instructor and student worksheet",
      },
    },
    defaultTrials: 50,
    maxTrials: 500,
    exportFilename: "dc-net-sender-experiment.json",
  });
}
