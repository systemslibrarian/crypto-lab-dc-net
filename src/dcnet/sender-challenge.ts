/**
 * Sender-anonymity game for the student Python Challenge.
 *
 * One honest participant, C or E, sends an 8-byte message in a DC-net round on
 * this lab's five-cycle A–B–C–D–E–A; which one is a fair coin. The program sees
 * every broadcast and the pairwise masks its coalition holds, and guesses the
 * sender (0 for C, 1 for E).
 *
 *   observer   no coalition: broadcasts only
 *   isolating  coalition {B, D}: holds both of C's masks (BC and CD)
 *   path       coalition {B}: removing B leaves C–D–E–A connected
 */
import type {
  StudentGame,
  StudentQuery,
  WireValue,
} from "crypto-lab-hidden-bit/experiments";
import {
  bytesToHex,
  isZeroBytes,
  sampleBytes,
  type RandomBytes,
} from "./bytes.js";
import { FIVE_CYCLE_GRAPH, incidentEdges } from "./graph.js";
import { makeSingleSenderInputs, runRound } from "./round.js";

export type CoalitionMode = "observer" | "isolating" | "path";
export const MODES: readonly CoalitionMode[] = [
  "observer",
  "isolating",
  "path",
];
export const COALITIONS: Record<CoalitionMode, readonly string[]> = {
  observer: [],
  isolating: ["B", "D"],
  path: ["B"],
};
export const CANDIDATES = ["C", "E"] as const;
export const WIDTH = 8;

export interface SenderPlatform {
  randomBytes(length: number): Uint8Array;
}
const webPlatform: SenderPlatform = {
  randomBytes: (n) => crypto.getRandomValues(new Uint8Array(n)),
};

/** A nonzero 8-byte message, so the round always carries one. */
export function samplePayload(rng: RandomBytes): Uint8Array {
  for (;;) {
    const payload = sampleBytes(WIDTH, rng);
    if (!isZeroBytes(payload)) return payload;
  }
}

export async function createSenderChallenge(
  mode: CoalitionMode,
  platform: SenderPlatform = webPlatform,
): Promise<StudentGame<0 | 1>> {
  if (!MODES.includes(mode)) throw new TypeError("Unknown construction.");
  const rng: RandomBytes = (n) => platform.randomBytes(n);
  const bit = (sampleBytes(1, rng)[0]! & 1) as 0 | 1;
  const payload = samplePayload(rng);
  const graph = FIVE_CYCLE_GRAPH;
  // Both worlds run on the same masks; only the sender differs.
  const round0 = runRound({
    graph,
    inputs: makeSingleSenderInputs(graph, CANDIDATES[0], payload),
    rng,
  });
  const round1 = runRound({
    graph,
    inputs: makeSingleSenderInputs(graph, CANDIDATES[1], payload),
    edgeMasks: round0.edgeMasks,
  });
  const round = bit === 1 ? round1 : round0;
  const coalition = COALITIONS[mode];
  const known = new Set(
    coalition.flatMap((p) => incidentEdges(graph, p).map((e) => e.id)),
  );
  const view: WireValue = {
    coalition: [...coalition],
    candidates: [...CANDIDATES],
    edges: Object.fromEntries(
      graph.participants.map((p) => [
        p,
        incidentEdges(graph, p).map((e) => e.id),
      ]),
    ),
    broadcasts: Object.fromEntries(
      graph.participants.map((p) => [p, bytesToHex(round.broadcasts.get(p)!)]),
    ),
    knownMasks: Object.fromEntries(
      graph.edges
        .filter((e) => known.has(e.id))
        .map((e) => [e.id, bytesToHex(round.edgeMasks.get(e.id)!)]),
    ),
    aggregate: bytesToHex(round.aggregate),
  };
  const transcript: StudentQuery[] = [];
  let viewed = false;
  let closed = false;
  let failure: Error | undefined;
  const fail = (cause: unknown): never => {
    failure ??=
      cause instanceof Error ? cause : new Error("The oracle failed.");
    throw failure;
  };
  const checkOpen = (): void => {
    if (failure) throw failure;
    if (closed) throw new Error("This game is already closed.");
  };
  const parseResult = (raw: unknown): 0 | 1 => {
    checkOpen();
    if (raw !== 0 && raw !== 1)
      return fail(new TypeError("Return exactly 0 (C sent) or 1 (E sent)."));
    return raw;
  };
  return {
    oracles: Object.freeze({
      view: async (arg: unknown) => {
        checkOpen();
        if (arg !== null) return fail(new TypeError("Call view(None)."));
        if (!viewed) {
          viewed = true;
          transcript.push({
            method: "view",
            input: coalition.length
              ? `coalition ${coalition.join(", ")}`
              : "observer",
            output: `${Object.keys(view.knownMasks as object).length} masks known`,
          });
        }
        return structuredClone(view);
      },
    }),
    parseResult,
    finish: (answer: 0 | 1) => {
      const guess = parseResult(answer);
      closed = true;
      return {
        won: guess === bit,
        title: guess === bit ? "Correct guess" : "Incorrect guess",
        detail: `Your guess was ${guess} (${CANDIDATES[guess]}); the sender was ${CANDIDATES[bit]}.`,
        queries: transcript.map((q) => ({ ...q })),
        distinguishing: { bit, guess },
        record: { construction: mode },
      };
    },
    dispose: () => {
      closed = true;
    },
  };
}
