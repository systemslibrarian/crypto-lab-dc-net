import {
  mountStudentWorkspace,
  type StudentExercise,
} from "crypto-lab-hidden-bit/experiments";
import "crypto-lab-hidden-bit/experiments/style.css";
import {
  createSenderChallenge,
  type CoalitionMode,
} from "./dcnet/sender-challenge";
import { withReading } from "./reading";

export const PYTHON_UNMASK_ATTACK = `def adversary(oracle) -> int:
    view = oracle.view(None)
    for index, who in enumerate(view["candidates"]):
        edges = view["edges"][who]
        if not all(edge in view["knownMasks"] for edge in edges):
            continue
        candidate_input = hex(view["broadcasts"][who])
        for edge in edges:
            candidate_input = xor(candidate_input, hex(view["knownMasks"][edge]))
        sent = any(candidate_input)
        return index if sent else 1 - index
    return 0
`;

export const PYTHON_STARTER = `def adversary(oracle) -> int:
    # The immutable view contains candidates C/E, broadcasts, graph edges,
    # the coalition's known masks, and the public aggregate.
    view = oracle.view(None)
    # TODO: return 0 if C sent or 1 if E sent.
    _ = view
    return 0
`;

const pythonApiHint =
  'def adversary(oracle) -> int returns exactly 0 for C or 1 for E. oracle.view(None) returns {"coalition": list[str], "candidates": ["C", "E"], "edges": dict[str, list[str]], "broadcasts": dict[str, str], "knownMasks": dict[str, str], "aggregate": str}. Hex strings encode exactly eight bytes.';

function exercise(
  id: string,
  mode: CoalitionMode,
  label: string,
  description: string,
  prediction: string,
  explanation: string,
): StudentExercise<0 | 1> {
  return {
    id,
    label,
    description,
    inputHint:
      "Each trial runs the five-cycle A–B–C–D–E–A with fresh ideal masks. A fair bit chooses C or E to send one fresh nonzero eight-byte message. The immutable view reveals every broadcast and only the masks held by the named coalition.",
    apiHint:
      "async function attack(oracle) returns 0 for C or 1 for E. await oracle.view(null) returns the coalition view; repeated valid calls return the same snapshot.",
    metric: {
      kind: "distinguishing",
      explanation:
        "Success is the fraction of correct sender guesses; signed advantage is twice that rate minus one, retaining negative finite-sample estimates. The interval is Wilson’s success interval transformed to the advantage scale.",
    },
    card: withReading("challenge", {
      construction: label,
      game: "Receive only one coalition’s view of a fresh fair-bit DC-net round and return which candidate sent.",
      budget:
        "The view is immutable. Repeated valid view calls return the same data and no additional randomness; malformed calls fail the trial closed.",
      predict: prediction,
    }),
    starter:
      "async function attack(oracle) {\n  const view = await oracle.view(null);\n  void view;\n  return 0;\n}",
    python: { starter: PYTHON_STARTER, apiHint: pythonApiHint },
    worked: {
      source:
        "async function attack(oracle) {\n  const view = await oracle.view(null);\n  void view;\n  return 0;\n}",
      pythonSource: PYTHON_UNMASK_ATTACK,
      title: "Unmask any candidate whose incident masks are all known",
      prediction,
      explanation,
    },
    createGame: () => createSenderChallenge(mode),
  };
}

export const senderExercises: readonly StudentExercise<0 | 1>[] = [
  exercise(
    "dc-observer",
    "observer",
    "Outside observer: broadcasts only",
    "The observer sees every broadcast and their public XOR, but holds no pairwise mask.",
    "Success exactly 1/2, advantage 0: the candidates remain in the same honest component, so the two fair-bit views have identical distributions.",
    "The public aggregate reveals the message, not which compatible participant contributed it.",
  ),
  exercise(
    "dc-isolating",
    "isolating",
    "Coalition {B, D}: C is isolated",
    "B and D pool masks AB, BC, CD and DE, including both masks incident to C.",
    "Success exactly 1, advantage 1: C’s broadcast XOR BC XOR CD is C’s input, so the coalition directly learns whether C sent.",
    "Removing B and D leaves C alone while E remains connected to A. The coalition can therefore distinguish the two candidate senders in every valid trial.",
  ),
  exercise(
    "dc-path",
    "path",
    "Control: coalition {B} alone",
    "B holds AB and BC, while C and E stay connected through the honest path C–D–E–A.",
    "Success exactly 1/2, advantage 0: neither candidate can be unmasked and the two fair-bit views have identical distributions.",
    "A coalition narrows anonymity through the honest graph it leaves behind. Here one colluder does not separate C from E.",
  ),
];

export function mountSenderChallenge(panel: HTMLElement): void {
  mountStudentWorkspace(panel, {
    exercises: senderExercises,
    kind: "Distinguish",
    level: "Intermediate",
    goal: "Write a Python sender-tracing attack and measure what each coalition can actually distinguish.",
    heading: "Challenge",
    kicker: "STUDENT-WRITTEN PYTHON",
    intro:
      "Play an observer or coalition against one fresh DC-net round. The hidden sender is C or E, and your program receives only the selected coalition’s view before naming which candidate sent. Comparing connected and isolated candidates makes the lab’s sender-anonymity boundary measurable.",
    rules:
      "Each independent trial samples a fair hidden bit, a fresh nonzero eight-byte message and fresh pairwise masks. Your program may inspect the immutable view and must return the integer 0 for C or 1 for E. A malformed call, wrong return type, exception or timeout aborts the batch.",
    worlds: [
      {
        label: "b = 0",
        title: "C sends",
        description: "Only C contributes the fresh nonzero message.",
      },
      {
        label: "b = 1",
        title: "E sends",
        description: "Only E contributes the same fresh nonzero message.",
      },
    ],
    runtimeHint:
      "Every trial gets a fresh Python namespace, hidden bit, payload and masks. Python runs in a dedicated worker with an external deadline; a timeout terminates that worker and a later Run starts clean.",
    traceHint:
      "The transcript records the selected coalition and the number of masks in its public view. It never exports the hidden bit, unused masks or random state before scoring.",
    languages: ["python"],
    classroom: {
      title: "A classroom experiment",
      steps: [
        "Derive why the outside observer cannot distinguish C from E before running code.",
        "Use B and D’s known masks to reconstruct C’s input, then test the exact prediction.",
        "Run the same program with B alone and explain why C and E remain connected.",
        "Name the smallest coalition that isolates E and justify it from the key graph.",
      ],
      handIn:
        "Submit your Python programs, predictions, batch history and Wilson intervals, plus a paragraph explaining why the anonymity set is graph-dependent.",
      link: {
        href: "https://github.com/systemslibrarian/crypto-lab-dc-net/blob/main/docs/attack-challenge.md",
        label: "Instructor and student worksheet",
      },
    },
    defaultTrials: 100,
    maxTrials: 1000,
    pythonKit: {
      href: "dc-net-python-kit.zip",
      label: "Download the Python kit",
    },
    exportFilename: "dc-net-sender-experiment.json",
  });
}
