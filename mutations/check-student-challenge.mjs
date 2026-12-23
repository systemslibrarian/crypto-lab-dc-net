/**
 * Student Challenge: every mutation below breaks the CHALLENGER or the
 * CHECKER (never the display), and each must be caught by a named owning
 * assertion in an executed test. Syntax, import and unrelated runtime failures
 * do not count. Adapted from crypto-lab-nonce-collision's runner of the same
 * name; the restored source must pass the same tests it passed before.
 *
 * Writes test-results/student-challenge-mutations.json as evidence.
 */
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const temporary = mkdtempSync(join(tmpdir(), "dc-net-challenge-mutations-"));
const C = "src/dcnet/sender-challenge.ts";
const TESTS = ["src/dcnet/sender-challenge.test.ts"];
const digest = (text) => createHash("sha256").update(text).digest("hex");
const originals = Object.fromEntries(
  [C].map((file) => [file, readFileSync(join(root, file), "utf8")]),
);
const lockedRunner = JSON.parse(
  readFileSync(join(root, "package-lock.json"), "utf8"),
).packages["node_modules/crypto-lab-hidden-bit"];

/** Each mutation names the test title that must fail with an assertion. */
const owners = {
  "inverted scorer":
    "runs a real DC-net round: the broadcasts XOR to the message, sent by the coin\u2019s candidate",
  "reversed worlds":
    "runs a real DC-net round: the broadcasts XOR to the message, sent by the coin\u2019s candidate",
  "fixed coin":
    "runs a real DC-net round: the broadcasts XOR to the message, sent by the coin\u2019s candidate",
  "worlds use different masks":
    "gives both worlds the same view shape and the same masks",
  "control coalition isolates C":
    "reveals exactly the masks incident to the coalition",
  "isolating coalition loses D":
    "isolates C exactly when the coalition disconnects it from E, per the lab\u2019s own graph code",
  "zero payload allowed":
    "runs a real DC-net round: the broadcasts XOR to the message, sent by the coin\u2019s candidate",
  "forgotten sticky failure":
    "refuses malformed calls and answers, and closes after finish",
  "game stays open after finish":
    "refuses malformed calls and answers, and closes after finish",
  "answer 2 accepted":
    "refuses malformed calls and answers, and closes after finish",
  "E's world gives D the message":
    "keeps both worlds identical for the observer and for B alone, but not for B and D",
  "view returned without a copy":
    "returns the same view on every valid call, and a changed copy does not change the game",
  "game randomness not from crypto":
    "draws the coin, message and masks with crypto.getRandomValues in every fresh game",
  "zero message kept": "draws the message again when it is all zero bytes",
  "outcome names the guess as the sender":
    "scores, explains and records each finished game",
  "every view call recorded": "scores, explains and records each finished game",
  "view() with no argument accepted":
    "refuses every view argument except None, refuses an unknown construction, and closes on dispose",
  "dispose keeps the game open":
    "refuses every view argument except None, refuses an unknown construction, and closes on dispose",
};

/** [name, [[file, before, after], ...]] — each anchor must occur exactly once. */
const mutations = [
  ["inverted scorer", [[C, "won: guess === bit,", "won: guess !== bit,"]]],
  [
    "reversed worlds",
    [
      [
        C,
        "const round = bit === 1 ? round1 : round0;",
        "const round = bit === 0 ? round1 : round0;",
      ],
    ],
  ],
  [
    "fixed coin",
    [
      [
        C,
        "const bit = (sampleBytes(1, rng)[0]! & 1) as 0 | 1;",
        "const bit = ((sampleBytes(1, rng)[0]! & 0) + 1) as 0 | 1;",
      ],
    ],
  ],
  [
    "worlds use different masks",
    [[C, "    edgeMasks: round0.edgeMasks,\n", "    rng,\n"]],
  ],
  ["control coalition isolates C", [[C, 'path: ["B"],', 'path: ["B", "D"],']]],
  [
    "isolating coalition loses D",
    [[C, 'isolating: ["B", "D"],', 'isolating: ["B", "A"],']],
  ],
  [
    "zero payload allowed",
    [
      [
        C,
        "if (!isZeroBytes(payload)) return payload;",
        "return payload.map(() => 0);",
      ],
    ],
  ],
  [
    "forgotten sticky failure",
    [[C, "if (failure) throw failure;", "if (false) throw failure;"]],
  ],
  [
    "game stays open after finish",
    [
      [
        C,
        'if (closed) throw new Error("This game is already closed.");',
        'if (closed && failure) throw new Error("This game is already closed.");',
      ],
    ],
  ],
  [
    "answer 2 accepted",
    [
      [
        C,
        "if (raw !== 0 && raw !== 1)\n",
        "if (raw !== 0 && raw !== 1 && raw !== 2)\n",
      ],
      [C, "    return raw;\n", "    return raw as 0 | 1;\n"],
    ],
  ],
  [
    "E's world gives D the message",
    [
      [
        C,
        "inputs: makeSingleSenderInputs(graph, CANDIDATES[1], payload),",
        'inputs: makeSingleSenderInputs(graph, "D", payload),',
      ],
    ],
  ],
  [
    "view returned without a copy",
    [[C, "return structuredClone(view);", "return view;"]],
  ],
  [
    "game randomness not from crypto",
    [
      [
        C,
        "randomBytes: (n) => crypto.getRandomValues(new Uint8Array(n)),",
        "randomBytes: (n) => Uint8Array.from({ length: n }, () => Math.floor(Math.random() * 256)),",
      ],
    ],
  ],
  [
    "zero message kept",
    [[C, "if (!isZeroBytes(payload)) return payload;", "return payload;"]],
  ],
  [
    "outcome names the guess as the sender",
    [
      [
        C,
        "the sender was ${CANDIDATES[bit]}",
        "the sender was ${CANDIDATES[guess]}",
      ],
    ],
  ],
  [
    "every view call recorded",
    [[C, "if (!viewed) {", "if (viewed || !viewed) {"]],
  ],
  [
    "view() with no argument accepted",
    [[C, "if (arg !== null)", "if (arg !== null && !Array.isArray(arg))"]],
  ],
  [
    "dispose keeps the game open",
    [
      [
        C,
        "dispose: () => {\n      closed = true;\n    },",
        "dispose: () => {},",
      ],
    ],
  ],
];

const evidence = {
  recordedAt: new Date().toISOString(),
  baselinePassed: 0,
  baselineBuildPassed: false,
  baselineBundle: undefined,
  validationCommand: "npm run build",
  sources: Object.fromEntries(
    Object.entries(originals).map(([file, text]) => [file, digest(text)]),
  ),
  testsSha256: Object.fromEntries(
    TESTS.map((file) => [file, digest(readFileSync(join(root, file), "utf8"))]),
  ),
  runnerSha256: digest(readFileSync(fileURLToPath(import.meta.url), "utf8")),
  sharedRunner: {
    resolved: lockedRunner.resolved,
    integrity: lockedRunner.integrity,
  },
  mutations: [],
  restoredPassed: 0,
  restored: false,
  allKilled: false,
};

function productionBundle() {
  const dist = join(temporary, "dist");
  const files = [];
  const walk = (directory) => {
    for (const name of readdirSync(directory).sort()) {
      const absolute = join(directory, name);
      if (statSync(absolute).isDirectory()) walk(absolute);
      else if (!name.endsWith(".map")) files.push(absolute);
    }
  };
  walk(dist);
  const bundleHash = createHash("sha256");
  for (const file of files) {
    bundleHash.update(file.slice(dist.length + 1));
    bundleHash.update("\0");
    bundleHash.update(readFileSync(file));
    bundleHash.update("\0");
  }
  const entry = files
    .map((file) => file.slice(dist.length + 1))
    .find((file) => /^assets\/index-[A-Za-z0-9_-]+\.js$/.test(file));
  if (!entry) throw new Error("Production build has no index-<hash>.js entry.");
  return {
    sha256: bundleHash.digest("hex"),
    entry,
    files: files.map((file) => file.slice(dist.length + 1)),
  };
}

function requireBuild(label) {
  const result = spawnSync("npm", ["run", "build"], {
    cwd: temporary,
    encoding: "utf8",
    timeout: 300_000,
    maxBuffer: 16 * 1024 * 1024,
  });
  if (result.error || result.status !== 0)
    throw new Error(
      `${label} did not typecheck and build: ${result.error ?? result.stdout + result.stderr}`,
    );
  return productionBundle();
}

function runTests() {
  const reportPath = join(temporary, "mutation-test-report.json");
  rmSync(reportPath, { force: true });
  const result = spawnSync(
    process.execPath,
    [
      join(root, "node_modules/vitest/vitest.mjs"),
      "run",
      ...TESTS,
      "--reporter=json",
      `--outputFile=${reportPath}`,
      "--maxWorkers=2",
    ],
    {
      cwd: temporary,
      encoding: "utf8",
      timeout: 600_000,
      maxBuffer: 16 * 1024 * 1024,
    },
  );
  if (result.error) throw result.error;
  let report;
  try {
    report = JSON.parse(readFileSync(reportPath, "utf8"));
  } catch {
    throw new Error(
      `Vitest did not return a test report: ${result.stderr}\n${result.stdout.slice(-1500)}`,
    );
  }
  const failedAssertions = report.testResults.flatMap((file) =>
    file.assertionResults
      .filter((test) => test.status === "failed")
      .map((test) => ({ name: test.fullName, messages: test.failureMessages })),
  );
  return { code: result.status, report, failedAssertions };
}

const restoreAll = () => {
  for (const [file, text] of Object.entries(originals))
    writeFileSync(join(temporary, file), text);
};
const SKIP = new Set([
  "node_modules",
  ".git",
  "dist",
  "test-results",
  "playwright-report",
]);

try {
  cpSync(root, temporary, {
    recursive: true,
    filter: (src) => !SKIP.has(src.slice(root.length + 1).split(/[\\/]/)[0]),
  });
  symlinkSync(
    join(root, "node_modules"),
    join(temporary, "node_modules"),
    "dir",
  );
  evidence.baselineBundle = requireBuild("Baseline");
  evidence.baselineBuildPassed = true;
  const baseline = runTests();
  if (baseline.code !== 0 || baseline.report.numPassedTests < 1)
    throw new Error("Baseline tests must pass before checking mutations.");
  evidence.baselinePassed = baseline.report.numPassedTests;
  console.info(`Baseline: ${baseline.report.numPassedTests} tests passed.`);
  for (const [name, edits] of mutations) {
    restoreAll();
    for (const [file, before, after] of edits) {
      const current = readFileSync(join(temporary, file), "utf8");
      if (current.split(before).length !== 2)
        throw new Error(`Mutation anchor must occur exactly once: ${name}`);
      writeFileSync(join(temporary, file), current.replace(before, after));
    }
    const mutatedBundle = requireBuild(`Mutation ${name}`);
    if (mutatedBundle.sha256 === evidence.baselineBundle.sha256) {
      throw new Error(`Mutation did not change the production bundle: ${name}`);
    }
    const result = runTests();
    if (result.code === 0) throw new Error(`SURVIVED: ${name}`);
    const owner = result.failedAssertions.find((test) =>
      test.name.endsWith(owners[name]),
    );
    if (
      !owner ||
      !owner.messages.some((message) =>
        /AssertionError|promise resolved .*instead of rejecting|expected .* to (throw|be|equal)/s.test(
          message,
        ),
      )
    ) {
      throw new Error(
        `Mutation ${name} did not fail its named owning assertion (${owners[name]}); failures were: ${result.failedAssertions.map((t) => t.name).join(" | ")}`,
      );
    }
    evidence.mutations.push({
      name,
      owner: owner.name,
      failureMessages: owner.messages.map((m) => m.slice(0, 600)),
      otherFailures: result.failedAssertions
        .filter((t) => t !== owner)
        .map((t) => t.name),
      typecheckPassed: true,
      buildPassed: true,
      bundle: mutatedBundle,
      bundleChanged: true,
      mutatedSha256: Object.fromEntries(
        edits.map(([file]) => [
          file,
          digest(readFileSync(join(temporary, file), "utf8")),
        ]),
      ),
      killed: true,
    });
    console.info(`KILLED: ${name} (${owner.name}).`);
  }
  restoreAll();
  const restoredBundle = requireBuild("Restoration");
  const restored = runTests();
  evidence.restoredPassed = restored.report.numPassedTests;
  evidence.restored =
    restored.code === 0 &&
    evidence.restoredPassed === evidence.baselinePassed &&
    restoredBundle.sha256 === evidence.baselineBundle.sha256 &&
    Object.entries(originals).every(
      ([file, text]) =>
        digest(readFileSync(join(temporary, file), "utf8")) === digest(text) &&
        digest(readFileSync(join(root, file), "utf8")) === digest(text),
    );
  evidence.restoredBundle = restoredBundle;
  if (!evidence.restored)
    throw new Error(
      "The restored tests or original source integrity check failed.",
    );
  evidence.allKilled = evidence.mutations.length === mutations.length;
  console.info(
    `All ${mutations.length} challenger and checker mutations were detected by executed tests; restored source passes ${evidence.restoredPassed} tests.`,
  );
} finally {
  mkdirSync(join(root, "test-results"), { recursive: true });
  writeFileSync(
    join(root, "test-results/student-challenge-mutations.json"),
    JSON.stringify(evidence, null, 2) + "\n",
  );
  rmSync(temporary, { recursive: true, force: true });
}
