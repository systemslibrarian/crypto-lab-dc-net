import "./style.css";

import { readingSectionMarkup } from "./reading";
import { initializeApp, type PanelId } from "./ui/app";
import { createUiModel } from "./ui/model-adapter";

let challengeMounted = false;
function ensureChallenge(): void {
  if (challengeMounted) return;
  challengeMounted = true;
  const panel = document.getElementById("challenge");
  if (!panel) throw new Error("Challenge panel is missing.");
  void import("./student-challenge").then(({ mountSenderChallenge }) =>
    mountSenderChallenge(panel),
  );
}

const selectPanel = initializeApp(createUiModel(), (panel: PanelId) => {
  if (panel === "challenge") ensureChallenge();
});

const reading = document.getElementById("lecture-reading");
if (!reading) throw new Error("Further reading section is missing.");
const readingDocument = new DOMParser().parseFromString(
  `<body>${readingSectionMarkup()}</body>`,
  "text/html",
);
reading.replaceChildren(...Array.from(readingDocument.body.childNodes));

const challengeHashes = new Set([
  "#challenge",
  "#attack-challenge",
  "#student-adversary",
]);
function activateChallengeHash(): void {
  const sharedProgram = location.hash.startsWith("#share=");
  if (!sharedProgram && !challengeHashes.has(location.hash)) return;
  if (!sharedProgram && location.hash !== "#challenge") {
    history.replaceState(null, "", "#challenge");
  }
  selectPanel("challenge");
  requestAnimationFrame(() =>
    document.getElementById("challenge")?.scrollIntoView({ block: "start" }),
  );
}

document
  .querySelector<HTMLAnchorElement>(".challenge-callout a")
  ?.addEventListener("click", () => selectPanel("challenge"));
activateChallengeHash();
window.addEventListener("hashchange", activateChallengeHash);
