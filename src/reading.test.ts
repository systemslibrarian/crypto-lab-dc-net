import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { EXHIBIT_NOTES, READING_LIST, withReading } from "./reading";

const sourceText = readdirSync(resolve("src/ui"))
  .filter((name) => name.endsWith(".ts"))
  .map((name) => readFileSync(resolve("src/ui", name), "utf8"))
  .concat(readFileSync(resolve("src/main.ts"), "utf8"))
  .join("\n");
const readme = readFileSync(resolve("README.md"), "utf8");
const page = readFileSync(resolve("index.html"), "utf8");
const worksheet = readFileSync(resolve("docs/attack-challenge.md"), "utf8");
const expectedDois = [
  "10.1007/bf00206326",
  "10.1007/3-540-46885-4_33",
  "10.1007/978-3-540-24676-3_27",
  "10.1145/1866307.1866346",
  "10.1145/2629621",
  "10.1007/978-3-662-54970-4_23",
];
const verdict =
  "https://www.usenix.org/conference/usenixsecurity13/technical-sessions/presentation/corrigan-gibbs";

/** The Challenge worksheet's own Further reading: the list as it stood before
 * the 2026-12-23 pass added the two Dissent papers to the page. */
const worksheetSources = [
  "doi:10.1007/bf00206326",
  "doi:10.1007/3-540-46885-4_33",
  "doi:10.1007/978-3-540-24676-3_27",
  verdict,
  "doi:10.1007/978-3-662-54970-4_23",
];

const marker = (entry: (typeof READING_LIST)[number]): string =>
  entry.doi ? `doi:${entry.doi}` : entry.officialSource!;

describe("Further reading data", () => {
  it("pins the reviewed DOI and official-source set in data order, on the page and in the README", () => {
    expect(READING_LIST.flatMap(({ doi }) => (doi ? [doi] : []))).toEqual(
      expectedDois,
    );
    expect(
      READING_LIST.flatMap(({ officialSource }) =>
        officialSource ? [officialSource] : [],
      ),
    ).toEqual([verdict]);
    for (const text of [page, readme]) {
      const start = text.indexOf("<!-- BEGIN GENERATED FURTHER READING -->");
      const end = text.indexOf("<!-- END GENERATED FURTHER READING -->");
      expect(start).toBeGreaterThan(-1);
      const block = text.slice(start, end);
      let previous = -1;
      for (const entry of READING_LIST) {
        const at = block.indexOf(marker(entry));
        expect(at, marker(entry)).toBeGreaterThan(previous);
        previous = at;
      }
    }
  });

  it("maps every note to a real exhibit, draws it from the list and keeps Challenge notes free of decimal fractions", () => {
    for (const id of Object.keys(EXHIBIT_NOTES)) {
      expect(sourceText).toContain(`id="${id}"`);
    }
    for (const entry of EXHIBIT_NOTES.challenge) {
      expect(entry.why).not.toMatch(/\b\d+\.\d+\b/);
      const record = READING_LIST.find(
        ({ catalogId }) => catalogId === entry.paper,
      );
      expect(record, entry.paper).toBeDefined();
    }
    const card = withReading("challenge", {
      construction: "",
      game: "",
      budget: "",
      predict: "",
    });
    expect(card.notes).toEqual(
      EXHIBIT_NOTES.challenge.map(({ paper, why }) => {
        const record = READING_LIST.find(
          ({ catalogId }) => catalogId === paper,
        );
        return `Read: ${record!.citation.replace(/\.$/, "")}. ${why}`;
      }),
    );
    expect(card.links).toEqual([
      {
        href: "https://doi.org/10.1007/bf00206326",
        label: "Chaum (Journal of Cryptology 1988), via its DOI",
      },
      {
        href: verdict,
        label:
          "Corrigan-Gibbs, Wolinsky and Ford (USENIX Security 2013), official source (no DOI)",
      },
    ]);
  });

  it("keeps the worksheet's own source list pinned", () => {
    const listed = READING_LIST.map(marker);
    for (const source of worksheetSources) {
      expect(worksheet).toContain(source);
      // The worksheet cites only papers that the Further reading list holds.
      expect(listed).toContain(source);
    }
    expect(worksheet.trim().split("\n").at(-1)).toContain(
      "doi:10.1007/978-3-662-54970-4_23",
    );
  });
});
