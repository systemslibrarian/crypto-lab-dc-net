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
    for index, who in enumerate(view["candidates"]):  # index 0 is C, index 1 is E
        edges = view["edges"][who]
        # You can unmask a candidate only if you know every mask it uses.
        if not all(edge in view["knownMasks"] for edge in edges):
            continue
        # broadcast = input XOR mask XOR mask, so XOR both masks away again.
        candidate_input = hex(view["broadcasts"][who])
        for edge in edges:
            candidate_input = xor(candidate_input, hex(view["knownMasks"][edge]))
        # The sender's input is the nonzero message; every other input is zero.
        sent = any(candidate_input)
        return index if sent else 1 - index
    # No candidate can be unmasked: any answer is a coin flip.
    return 0
`;

export const PYTHON_STARTER = `def adversary(oracle) -> int:
    view = oracle.view(None)
    # view is a dict. Try print(view) once to see all of it.
    # view["broadcasts"]["C"]   C's broadcast, as hex text
    # view["edges"]["C"]        the names of the two masks that C uses
    # view["knownMasks"]        only the masks that your coalition knows, as hex text
    # hex(text) turns hex text into bytes; xor(a, b) XORs two byte strings.
    # TODO: decide who sent. Return 0 for C or 1 for E.
    return 0
`;

const pythonApiHint =
  'def adversary(oracle) -> int: return 0 for C or 1 for E. oracle.view(None) returns a dict {"coalition": list[str], "candidates": ["C", "E"], "edges": dict[str, list[str]], "broadcasts": dict[str, str], "knownMasks": dict[str, str], "aggregate": str}. Each hex string is 8 bytes. Every call returns the same view.';

function exercise(
  id: string,
  mode: CoalitionMode,
  label: string,
  description: string,
  question: string,
  prediction: string,
  explanation: string,
): StudentExercise<0 | 1> {
  return {
    id,
    label,
    description,
    inputHint:
      "Each game runs one round on the ring A–B–C–D–E–A with five new random masks. A hidden bit decides whether C or E sends a new nonzero 8-byte message. The view shows every broadcast, but only the masks that this coalition knows.",
    apiHint:
      "async function attack(oracle) returns 0 for C or 1 for E. await oracle.view(null) returns the coalition view; every call returns the same view.",
    metric: {
      kind: "distinguishing",
      explanation:
        "Success rate is the share of games in which your guess was right. Signed advantage is 2 × success rate − 1: 0 means no better than a coin flip, 1 means always right, and a short run can give a negative value. The Wilson 95% interval shows which advantages fit the games you ran.",
    },
    card: withReading("challenge", {
      construction: label,
      game: "You get one coalition’s view of a new DC-net round in which C or E sent the message. Return who sent: 0 for C, 1 for E.",
      budget:
        "One call is enough: every call to oracle.view(None) returns the same view. A call with anything other than None stops the batch.",
      predict: question,
    }),
    starter:
      "async function attack(oracle) {\n  const view = await oracle.view(null);\n  void view;\n  return 0;\n}",
    python: { starter: PYTHON_STARTER, apiHint: pythonApiHint },
    worked: {
      source:
        "async function attack(oracle) {\n  const view = await oracle.view(null);\n  void view;\n  return 0;\n}",
      pythonSource: PYTHON_UNMASK_ATTACK,
      title: "Unmask every candidate whose masks are all known",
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
    "The observer sees every broadcast and the aggregate (the XOR of all broadcasts), but knows no mask.",
    "Can any program that sees only the broadcasts do better than a coin flip (success rate 1/2)?",
    "Success rate exactly 1/2 and advantage 0, for every program. Without masks, the view when C sent and the view when E sent have exactly the same distribution.",
    "The aggregate shows the message, but not who sent it. Every broadcast includes masks that the observer does not know, so each one looks random.",
  ),
  exercise(
    "dc-isolating",
    "isolating",
    "Coalition {B, D}: C is isolated",
    "B and D share their masks AB, BC, CD and DE. These include both masks that C uses, BC and CD.",
    "B and D know both masks that C uses. What success rate can your program reach?",
    "Success rate exactly 1 and advantage 1. C’s broadcast XOR BC XOR CD is C’s input: the message if C sent, and zero bytes if E sent.",
    "Remove B and D from the ring: C is left alone, and E stays connected only to A. The coalition knows every mask that C uses, so it can remove them and read C’s input directly.",
  ),
  exercise(
    "dc-path",
    "path",
    "Control: coalition {B} alone",
    "B knows only AB and BC. C and E stay connected through the honest path C–D–E–A.",
    "B alone knows the masks AB and BC. Can any program do better than a coin flip here?",
    "Success rate exactly 1/2 and advantage 0, for every program. Neither candidate can be unmasked, and the two views have exactly the same distribution.",
    "Removing B leaves the path C–D–E–A, so masks that B does not know still connect C and E. The same program that always wins against B and D is only a coin flip here.",
  ),
];

export function mountSenderChallenge(panel: HTMLElement): void {
  mountStudentWorkspace(panel, {
    exercises: senderExercises,
    kind: "Distinguish",
    level: "Intermediate",
    goal: "Write a Python program that guesses who sent the message, and measure how well each coalition can do it.",
    heading: "Challenge",
    kicker: "STUDENT-WRITTEN PYTHON",
    intro:
      "In each game, C or E sends one message in a round of this lab’s DC-net. Your program sees what one observer or coalition sees: every broadcast, and only the masks that the coalition knows. It must say who sent. Compare the three choices to see when the sender stays hidden.",
    rules:
      "Each game draws a new hidden bit, a new nonzero 8-byte message and five new random masks. Your program calls oracle.view(None) and must return the number 0 for C or 1 for E. A wrong call, a wrong return value, an error or a timeout stops the whole batch.",
    worlds: [
      {
        label: "b = 0",
        title: "C sends",
        description: "C’s input is the message. All other inputs are zero.",
      },
      {
        label: "b = 1",
        title: "E sends",
        description: "E’s input is the message. All other inputs are zero.",
      },
    ],
    runtimeHint:
      "Your program starts again from the beginning in every game, with a new hidden bit, message and masks. Python runs in a separate worker. If one game takes longer than 4 seconds, the worker is stopped, and the next Run starts it again.",
    traceHint:
      "The record of the last game shows the coalition and how many masks it knew. It shows the sender only after your answer has been scored.",
    languages: ["python"],
    classroom: {
      title: "A classroom experiment",
      steps: [
        "Before running any code, explain why the outside observer cannot tell C from E.",
        "Use the masks that B and D know to rebuild C’s input, then check the predicted success rate.",
        "Run the same program against B alone and explain why C and E stay connected.",
        "Name the smallest coalition that would isolate E, and explain your answer with the ring.",
      ],
      handIn:
        "Hand in your Python programs, your predictions, the batch results with their intervals, and one paragraph on why the set of possible senders depends on the key graph.",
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
