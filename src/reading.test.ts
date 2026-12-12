import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  readingEntries,
  renderReadingSection,
} from "crypto-lab-hidden-bit/experiments";
import { READING_DATA } from "./reading";

const sourceText = readdirSync(resolve("src/ui"))
  .filter((name) => name.endsWith(".ts"))
  .map((name) => readFileSync(resolve("src/ui", name), "utf8"))
  .concat(readFileSync(resolve("src/main.ts"), "utf8"))
  .join("\n");
const readme = readFileSync(resolve("README.md"), "utf8");
const worksheet = readFileSync(resolve("docs/attack-challenge.md"), "utf8");
const expectedDois = [
  "10.1007/bf00206326",
  "10.1007/3-540-46885-4_33",
  "10.1007/978-3-540-24676-3_27",
  "10.1007/978-3-662-54970-4_23",
];

describe("Further reading data", () => {
  it("pins the reviewed DOI and official-source set in rendered order", () => {
    const papers = readingEntries(READING_DATA).map((entry) => entry.paper);
    expect(papers.flatMap((paper) => (paper.doi ? [paper.doi] : []))).toEqual(
      expectedDois,
    );
    expect(papers.flatMap((paper) => (paper.url ? [paper.url] : []))).toEqual([
      "https://www.usenix.org/conference/usenixsecurity13/technical-sessions/presentation/corrigan-gibbs",
    ]);
    const markup = renderReadingSection(READING_DATA);
    let previous = -1;
    for (const paper of papers) {
      const marker = paper.doi ? `doi:${paper.doi}` : paper.url!;
      const at = markup.indexOf(marker);
      expect(at).toBeGreaterThan(previous);
      previous = at;
    }
  });

  it("maps every note to a real exhibit and keeps Challenge notes free of decimal fractions", () => {
    for (const id of Object.keys(READING_DATA.exhibits)) {
      expect(sourceText).toContain(`id="${id}"`);
    }
    for (const entry of READING_DATA.exhibits.challenge) {
      expect(entry.why).not.toMatch(/\b\d+\.\d+\b/);
    }
  });

  it("keeps README and worksheet source lists synchronized with the data module", () => {
    for (const entry of readingEntries(READING_DATA)) {
      const marker = entry.paper.doi
        ? `doi:${entry.paper.doi}`
        : entry.paper.url!;
      expect(readme).toContain(marker);
      expect(worksheet).toContain(marker);
    }
    expect(worksheet.trim().split("\n").at(-1)).toContain(
      "doi:10.1007/978-3-662-54970-4_23",
    );
  });
});
