import { describe, expect, it } from "vitest";
import {
  connectedComponents,
  FIVE_CYCLE_GRAPH,
  inducedGraph,
} from "./graph.js";
import { xorBytes, hexToBytes } from "./bytes.js";
import {
  COALITIONS,
  createSenderChallenge,
  type CoalitionMode,
  type SenderPlatform,
} from "./sender-challenge.js";
import { UNMASK_ATTACK } from "../student-challenge";

function seeded(seed: number): SenderPlatform {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) & 0xff;
  };
  return { randomBytes: (n) => Uint8Array.from({ length: n }, next) };
}
/** The first byte decides the coin; the rest come from a seeded stream. */
function withBit(bit: 0 | 1, seed = 1): SenderPlatform {
  const rest = seeded(seed);
  let first = true;
  return {
    randomBytes: (n) => {
      if (first && n === 1) {
        first = false;
        return Uint8Array.of(bit);
      }
      return rest.randomBytes(n);
    },
  };
}
type View = {
  coalition: string[];
  candidates: string[];
  edges: Record<string, string[]>;
  broadcasts: Record<string, string>;
  knownMasks: Record<string, string>;
  aggregate: string;
};
const compile = (src: string) =>
  new Function(`${src}\nreturn attack;`)() as (o: unknown) => Promise<0 | 1>;
async function wins(
  mode: CoalitionMode,
  games: number,
  seed0: number,
): Promise<number> {
  let w = 0;
  for (let i = 0; i < games; i++) {
    const game = await createSenderChallenge(mode, seeded(seed0 + i));
    if (
      (
        await game.finish(
          game.parseResult(await compile(UNMASK_ATTACK)(game.oracles)),
        )
      ).won
    )
      w++;
  }
  return w;
}

describe("sender challenger", () => {
  it("runs a real DC-net round: the broadcasts XOR to the message, sent by the coin’s candidate", async () => {
    for (const bit of [0, 1] as const) {
      const game = await createSenderChallenge("isolating", withBit(bit));
      const v = (await game.oracles.view(null)) as View;
      const all = xorBytes(...Object.values(v.broadcasts).map(hexToBytes));
      expect(v.aggregate).toBe(Buffer.from(all).toString("hex"));
      expect(all.some((b) => b !== 0)).toBe(true);
      const c = xorBytes(
        hexToBytes(v.broadcasts.C!),
        hexToBytes(v.knownMasks.BC!),
        hexToBytes(v.knownMasks.CD!),
      );
      expect(c.some((b) => b !== 0)).toBe(bit === 0);
      expect((await game.finish(bit)).won).toBe(true);
    }
  });

  it("reveals exactly the masks incident to the coalition", async () => {
    const expected: Record<CoalitionMode, string[]> = {
      observer: [],
      isolating: ["AB", "BC", "CD", "DE"],
      path: ["AB", "BC"],
    };
    for (const mode of ["observer", "isolating", "path"] as const) {
      const v = (await (
        await createSenderChallenge(mode, seeded(2))
      ).oracles.view(null)) as View;
      expect(Object.keys(v.knownMasks).sort()).toEqual(expected[mode]);
      expect(v.coalition).toEqual([...COALITIONS[mode]]);
    }
  });

  it("isolates C exactly when the coalition disconnects it from E, per the lab’s own graph code", () => {
    const together = (coalition: readonly string[]) => {
      return connectedComponents(
        inducedGraph(FIVE_CYCLE_GRAPH, new Set(coalition)),
      ).some((c) => c.includes("C") && c.includes("E"));
    };
    expect(together(COALITIONS.observer)).toBe(true);
    expect(together(COALITIONS.path)).toBe(true);
    expect(together(COALITIONS.isolating)).toBe(false);
  });

  it("gives both worlds the same view shape and the same masks", async () => {
    const v0 = (await (
      await createSenderChallenge("path", withBit(0, 3))
    ).oracles.view(null)) as View;
    const v1 = (await (
      await createSenderChallenge("path", withBit(1, 3))
    ).oracles.view(null)) as View;
    expect(v1.knownMasks).toEqual(v0.knownMasks);
    expect(Object.keys(v1)).toEqual(Object.keys(v0));
    expect(v1.aggregate).toBe(v0.aggregate);
  });

  it("refuses malformed calls and answers, and closes after finish", async () => {
    const g = await createSenderChallenge("observer", seeded(4));
    await expect(g.oracles.view(1)).rejects.toThrow("Call view(null).");
    await expect(g.oracles.view(null)).rejects.toThrow("Call view(null).");
    for (const bad of [2, "0", null]) {
      const g2 = await createSenderChallenge("observer", seeded(5));
      expect(() => g2.parseResult(bad)).toThrow(
        "Return exactly 0 (C sent) or 1 (E sent).",
      );
    }
    const g3 = await createSenderChallenge("observer", seeded(6));
    await g3.finish(0);
    await expect(g3.oracles.view(null)).rejects.toThrow(
      "This game is already closed.",
    );
  });
});

describe("worked program", () => {
  it("names the sender in every game when the coalition isolates C", async () => {
    expect(await wins("isolating", 40, 100)).toBe(40);
  });
  it("can unmask no one as an outsider or with B alone, so always answers 0", async () => {
    for (const mode of ["observer", "path"] as const) {
      for (const bit of [0, 1] as const) {
        const game = await createSenderChallenge(mode, withBit(bit, 7));
        expect(await compile(UNMASK_ATTACK)(game.oracles)).toBe(0);
      }
    }
  });
});
