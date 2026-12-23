import {
  withReadingNotes,
  type ReadingData,
  type ReadingPaper,
  type StudentExerciseCard,
} from "crypto-lab-hidden-bit/experiments";
import readingList from "./reading.json";

/** One record of src/reading.json, the page's Further reading list. That list
 * is written into index.html and README.md by scripts/reading-sync.mjs
 * (npm run reading:write). */
export interface ReadingRecord {
  readonly label: string;
  readonly citation: string;
  readonly doi: string | null;
  readonly catalogId: string | null;
  readonly checkedUtc: string;
  readonly officialSource?: string;
  readonly linkLabel?: string;
  readonly noDoiReason?: string;
  readonly note: string;
}

export const READING_LIST: readonly ReadingRecord[] = readingList;

/** The Challenge card also points at papers from inside its own panel. It
 * names each paper by its catalog id in the Further reading list, with the
 * short name and the sentence the card shows. Relevant library sections were
 * read before these notes were written. */
const SHORT_NAMES: Readonly<Record<string, string>> = {
  CL17461: "Chaum (Journal of Cryptology 1988)",
  "ARX-1209.4819v3": "Corrigan-Gibbs, Wolinsky and Ford (USENIX Security 2013)",
};

export const EXHIBIT_NOTES = {
  challenge: [
    {
      paper: "CL17461",
      why: "Read how the key-sharing graph decides what a coalition can learn. Your measured result holds only for this five-person ring and this game with two possible senders.",
    },
    {
      paper: "ARX-1209.4819v3",
      why: "Verdict adds checks that catch participants who send bad data. This Challenge has no such checks; read Verdict only to compare.",
    },
  ],
} as const;

function paperFromList(catalogId: string): ReadingPaper {
  const record = READING_LIST.find((entry) => entry.catalogId === catalogId);
  const short = SHORT_NAMES[catalogId];
  if (!record || !short)
    throw new Error(
      `An exhibit cites ${catalogId}, which is not in src/reading.json.`,
    );
  return {
    ...(record.doi ? { doi: record.doi } : { url: record.officialSource }),
    cite: record.citation.replace(/\.$/, ""),
    short,
    library: catalogId,
    checkedUtc: record.checkedUtc,
  };
}

const EXHIBIT_READING: ReadingData = {
  papers: Object.fromEntries(
    Object.keys(SHORT_NAMES).map((id) => [id, paperFromList(id)]),
  ),
  exhibits: EXHIBIT_NOTES,
  labels: {},
};

export function withReading(
  id: keyof typeof EXHIBIT_NOTES,
  card: StudentExerciseCard,
): StudentExerciseCard {
  return withReadingNotes(EXHIBIT_READING, id, card);
}
