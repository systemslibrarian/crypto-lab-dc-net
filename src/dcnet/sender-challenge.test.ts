import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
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
/** Fixed draws in the game's order: coin, message, then masks AB, BC, CD, DE, EA. */
const PAYLOAD = Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8]);
const MASKS = [0, 1, 2, 3, 4].map((edge) =>
  Uint8Array.from({ length: 8 }, (_, index) => 16 * edge + index),
);
function draws(
  first: readonly Uint8Array[],
  masks: readonly Uint8Array[] = MASKS,
): SenderPlatform {
  const queue = [...first, ...masks];
  return {
    randomBytes: (n) => {
      const next = queue.shift();
      if (!next || next.length !== n)
        throw new Error(`unexpected draw of ${n} bytes`);
      return next;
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

async function unmaskAttack(
  oracles: Readonly<Record<string, (argument: unknown) => Promise<unknown>>>,
): Promise<0 | 1> {
  const view = (await oracles.view!(null)) as View;
  for (const [index, who] of view.candidates.entries()) {
    const edges = view.edges[who]!;
    if (!edges.every((edge) => edge in view.knownMasks)) continue;
    const input = xorBytes(
      hexToBytes(view.broadcasts[who]!),
      ...edges.map((edge) => hexToBytes(view.knownMasks[edge]!)),
    );
    return input.some((byte) => byte !== 0)
      ? (index as 0 | 1)
      : ((1 - index) as 0 | 1);
  }
  return 0;
}

async function wins(
  mode: CoalitionMode,
  games: number,
  seed0: number,
): Promise<number> {
  let w = 0;
  for (let i = 0; i < games; i++) {
    const game = await createSenderChallenge(mode, seeded(seed0 + i));
    if (
      (await game.finish(game.parseResult(await unmaskAttack(game.oracles))))
        .won
    )
      w++;
  }
  return w;
}

describe("sender challenger", () => {
  it("reproduces the shared browser and Python fixtures", async () => {
    const fixtures = JSON.parse(
      readFileSync(resolve("python/fixtures/vectors.json"), "utf8"),
    ) as Array<{
      name: string;
      mode: CoalitionMode;
      random: string[];
      view: View;
    }>;
    for (const fixture of fixtures) {
      const chunks = fixture.random.map(hexToBytes);
      let cursor = 0;
      const platform: SenderPlatform = {
        randomBytes(length) {
          const chunk = chunks[cursor++];
          if (!chunk || chunk.length !== length) {
            throw new Error(
              `fixture ${fixture.name} requested ${length} bytes`,
            );
          }
          return chunk;
        },
      };
      const game = await createSenderChallenge(fixture.mode, platform);
      expect(await game.oracles.view(null), fixture.name).toEqual(fixture.view);
      expect(cursor, fixture.name).toBe(chunks.length);
    }
  });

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
    await expect(g.oracles.view(1)).rejects.toThrow("Call view(None).");
    await expect(g.oracles.view(null)).rejects.toThrow("Call view(None).");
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

describe("sender challenger rules", () => {
  it("keeps both worlds identical for the observer and for B alone, but not for B and D", async () => {
    // Changing CD and DE by the message turns "C sent" into "E sent" with the
    // same broadcasts. The change is a one-to-one map of the five masks, so
    // the two worlds' views have the same distribution unless a changed mask
    // is known.
    const stream = seeded(12);
    for (let trial = 0; trial < 20; trial++) {
      const payload = stream.randomBytes(8);
      payload[0] |= 1;
      const masks = [0, 1, 2, 3, 4].map(() => stream.randomBytes(8));
      const shifted = [
        masks[0]!,
        masks[1]!,
        xorBytes(masks[2]!, payload),
        xorBytes(masks[3]!, payload),
        masks[4]!,
      ];
      const view = async (
        mode: CoalitionMode,
        bit: 0 | 1,
        used: Uint8Array[],
      ) =>
        (
          await createSenderChallenge(
            mode,
            draws([Uint8Array.of(bit), payload], used),
          )
        ).oracles.view(null);
      for (const mode of ["observer", "path"] as const) {
        expect(await view(mode, 1, shifted), mode).toEqual(
          await view(mode, 0, masks),
        );
      }
      const c = (await view("isolating", 0, masks)) as View;
      const e = (await view("isolating", 1, shifted)) as View;
      expect(e.broadcasts).toEqual(c.broadcasts);
      expect(e.knownMasks).not.toEqual(c.knownMasks);
    }
  });

  it("returns the same view on every valid call, and a changed copy does not change the game", async () => {
    const game = await createSenderChallenge("isolating", seeded(8));
    const first = (await game.oracles.view(null)) as View;
    const kept = structuredClone(first);
    first.knownMasks = {};
    first.broadcasts.C = "00".repeat(8);
    expect(await game.oracles.view(null)).toEqual(kept);
  });

  it("draws the coin, message and masks with crypto.getRandomValues in every fresh game", async () => {
    const spy = vi.spyOn(globalThis.crypto, "getRandomValues");
    try {
      const bits = new Set<number>();
      const messages = new Set<string>();
      for (let game = 0; game < 64; game++) {
        spy.mockClear();
        const challenge = await createSenderChallenge("observer");
        expect(spy.mock.calls.length).toBeGreaterThanOrEqual(7);
        messages.add(((await challenge.oracles.view(null)) as View).aggregate);
        bits.add((await challenge.finish(0)).distinguishing!.bit);
      }
      expect([...bits].sort()).toEqual([0, 1]);
      expect(messages.size).toBe(64);
    } finally {
      spy.mockRestore();
    }
  });

  it("draws the message again when it is all zero bytes", async () => {
    const game = await createSenderChallenge(
      "observer",
      draws([Uint8Array.of(0), new Uint8Array(8), PAYLOAD]),
    );
    expect(((await game.oracles.view(null)) as View).aggregate).toBe(
      "0102030405060708",
    );
  });

  it("scores, explains and records each finished game", async () => {
    for (const bit of [0, 1] as const) {
      for (const guess of [0, 1] as const) {
        const game = await createSenderChallenge("isolating", withBit(bit, 9));
        await game.oracles.view(null);
        await game.oracles.view(null);
        const outcome = await game.finish(guess);
        expect(outcome.won).toBe(guess === bit);
        expect(outcome.title).toBe(
          guess === bit ? "Correct guess" : "Incorrect guess",
        );
        expect(outcome.detail).toBe(
          `Your guess was ${guess} (${"CE"[guess]}); the sender was ${"CE"[bit]}.`,
        );
        expect(outcome.distinguishing).toEqual({ bit, guess });
        expect(outcome.record).toEqual({ construction: "isolating" });
        expect(outcome.queries).toEqual([
          { method: "view", input: "coalition B, D", output: "4 masks known" },
        ]);
      }
    }
    const observer = await createSenderChallenge("observer", seeded(13));
    await observer.oracles.view(null);
    expect((await observer.finish(0)).queries).toEqual([
      { method: "view", input: "observer", output: "0 masks known" },
    ]);
  });

  it("refuses every view argument except None, refuses an unknown construction, and closes on dispose", async () => {
    for (const bad of [1, 0, false, undefined, [], [null], "null", {}]) {
      const game = await createSenderChallenge("observer", seeded(10));
      await expect(game.oracles.view(bad)).rejects.toThrow("Call view(None).");
      await expect(game.oracles.view(null)).rejects.toThrow("Call view(None).");
      expect(() => game.parseResult(0)).toThrow("Call view(None).");
    }
    await expect(
      createSenderChallenge("everyone" as CoalitionMode),
    ).rejects.toThrow("Unknown construction.");
    const game = await createSenderChallenge("observer", seeded(11));
    game.dispose!();
    await expect(game.oracles.view(null)).rejects.toThrow(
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
        expect(await unmaskAttack(game.oracles)).toBe(0);
      }
    }
  });
});
