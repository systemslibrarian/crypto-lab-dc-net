import {
  readingEntries,
  renderReadingSection,
  withReadingNotes,
  type ReadingData,
  type StudentExerciseCard,
} from "crypto-lab-hidden-bit/experiments";

/** Relevant library sections were read before these notes were written.
 * DOI metadata was verified on 11 December 2026. */
export const READING_DATA = {
  papers: {
    chaum: {
      doi: "10.1007/bf00206326",
      cite: "David Chaum, “The dining cryptographers problem: Unconditional sender and recipient untraceability,” Journal of Cryptology 1(1), 1988, pp. 65–75",
      short: "Chaum (Journal of Cryptology 1988)",
      library: "CL17461",
      checkedUtc: "2026-12-11",
    },
    bosDenBoer: {
      doi: "10.1007/3-540-46885-4_33",
      cite: "Jurjen Bos and Bert den Boer, “Detection of Disrupters in the DC Protocol,” Lecture Notes in Computer Science, 1990, pp. 320–327",
      short: "Bos and den Boer (1990)",
      library: "CL18823",
      checkedUtc: "2026-12-11",
    },
    golleJuels: {
      doi: "10.1007/978-3-540-24676-3_27",
      cite: "Philippe Golle and Ari Juels, “Dining Cryptographers Revisited,” Lecture Notes in Computer Science, 2004, pp. 456–473",
      short: "Golle and Juels (2004)",
      library: "CL16358",
      checkedUtc: "2026-12-11",
    },
    verdict: {
      url: "https://www.usenix.org/conference/usenixsecurity13/technical-sessions/presentation/corrigan-gibbs",
      cite: "Henry Corrigan-Gibbs, David Isaac Wolinsky and Bryan Ford, “Proactively Accountable Anonymous Messaging in Verdict,” 22nd USENIX Security Symposium, 2013, pp. 147–162",
      short: "Corrigan-Gibbs, Wolinsky and Ford (USENIX Security 2013)",
      library: "ARX-1209.4819v3",
      checkedUtc: "2026-12-11",
    },
    footprint: {
      doi: "10.1007/978-3-662-54970-4_23",
      cite: "Anna Krasnova, Moritz Neikes and Peter Schwabe, “Footprint Scheduling for Dining-Cryptographer Networks,” Lecture Notes in Computer Science, 2017, pp. 385–402",
      short: "Krasnova, Neikes and Schwabe (2017)",
      library: "EP2015-1213",
      checkedUtc: "2026-12-11",
    },
  },
  exhibits: {
    "panel-round": [
      {
        paper: "chaum",
        why: "Sections 1.1–1.4 give the pairwise-mask cancellation construction and state its sender-untraceability assumptions.",
      },
    ],
    "panel-views": [
      {
        paper: "chaum",
        why: "The generalized key-sharing graph explains why the compatible sender set depends on which honest participants remain connected.",
      },
    ],
    "panel-disruption": [
      {
        paper: "bosDenBoer",
        why: "The opening disruption discussion adds detection machinery beyond the basic anonymous-broadcast round shown here.",
      },
      {
        paper: "golleJuels",
        why: "The construction revisits disruption resistance and accountability; compare its added protocol work with this lab’s deliberately insufficient hash commitment.",
      },
      {
        paper: "verdict",
        why: "The early protocol checks and verification modes show why proactively verifiable contributions are not inherited by this basic DC-net model.",
      },
      {
        paper: "footprint",
        why: "The scheduling model addresses collision and slot assignment rather than changing the one-round XOR identity demonstrated here.",
      },
    ],
    "panel-reuse": [
      {
        paper: "chaum",
        why: "The one-time shared-key requirement is the boundary behind the lab’s mask-reuse and later-disclosure failures.",
      },
    ],
    challenge: [
      {
        paper: "chaum",
        why: "Read how the key-sharing graph decides what a coalition can learn. Your measured result holds only for this five-person ring and this game with two possible senders.",
      },
      {
        paper: "verdict",
        why: "Verdict adds checks that catch participants who send bad data. This Challenge has no such checks; read Verdict only to compare.",
      },
    ],
  },
  labels: {
    "panel-round": "Fresh masks cancel",
    "panel-views": "Who remains possible?",
    "panel-disruption": "Collision, disruption and accountability boundaries",
    "panel-reuse": "Reuse and later disclosure",
    challenge: "Challenge",
  },
} as const satisfies ReadingData;

export function withReading(
  id: string,
  card: StudentExerciseCard,
): StudentExerciseCard {
  return withReadingNotes(READING_DATA, id, card);
}

export function readingSectionMarkup(): string {
  return renderReadingSection(READING_DATA);
}

export function readingSources() {
  return readingEntries(READING_DATA);
}
