import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const panel = readFileSync(resolve("src/student-challenge.ts"), "utf8");
const pageText = (name: string): string => {
  const match = new RegExp(`export const ${name} = \`([^\`]*)\`;`).exec(panel);
  if (!match) throw new Error(`${name} is missing from the panel`);
  return match[1]!;
};
const kit = (path: string): string =>
  readFileSync(resolve("python", path), "utf8");

// The kit's own tests need Python 3.11 or newer and nothing else. Where that
// is missing, the last test below is reported as skipped.
const python = spawnSync(
  "python3",
  ["-c", "import sys; sys.exit(0 if sys.version_info >= (3, 11) else 1)"],
  { encoding: "utf8" },
);
const pythonReady = !python.error && python.status === 0;

describe("Python kit", () => {
  it("ships the page's own starter and worked solution", () => {
    expect(kit("starters/adversary.py")).toBe(pageText("PYTHON_STARTER"));
    expect(kit("solutions/unmask.py")).toBe(pageText("PYTHON_UNMASK_ATTACK"));
  });

  it("ships the exact helper file that the page's Python editor loads", () => {
    expect(kit("labkit/helpers.py")).toBe(
      readFileSync(
        resolve("node_modules/crypto-lab-hidden-bit/python/labkit/helpers.py"),
        "utf8",
      ),
    );
  });

  it("uses the page's refusal texts", () => {
    const game = kit("labkit/game.py");
    const challenger = readFileSync(
      resolve("src/dcnet/sender-challenge.ts"),
      "utf8",
    );
    for (const text of [
      "Call view(None).",
      "Return exactly 0 (C sent) or 1 (E sent).",
      "This game is already closed.",
      "Unknown construction.",
    ]) {
      expect(game).toContain(text);
      expect(challenger).toContain(text);
    }
  });

  it.skipIf(!pythonReady)(
    "passes its own tests (python -m unittest)",
    () => {
      const run = spawnSync(
        "python3",
        ["-m", "unittest", "discover", "-s", "tests"],
        {
          cwd: resolve("python"),
          encoding: "utf8",
          timeout: 120_000,
          env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1" },
        },
      );
      expect(run.status, run.stderr.slice(-3000)).toBe(0);
      expect(run.stderr).toMatch(/Ran \d+ tests/);
    },
    150_000,
  );
});
