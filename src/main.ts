import "./style.css";

import { mountSenderChallenge } from "./student-challenge";
import { initializeApp, type PanelId } from "./ui/app";
import { createUiModel } from "./ui/model-adapter";

let challengeMounted = false;
function ensureChallenge(): void {
  if (challengeMounted) return;
  challengeMounted = true;
  const panel = document.getElementById("challenge");
  if (!panel) throw new Error("Challenge panel is missing.");
  mountSenderChallenge(panel);
}

const selectPanel = initializeApp(createUiModel(), (panel: PanelId) => {
  if (panel === "challenge") ensureChallenge();
});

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
