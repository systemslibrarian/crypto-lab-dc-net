import "./style.css";

import { initializeApp } from "./ui/app";
import { createUiModel } from "./ui/model-adapter";
import { mountSenderChallenge } from "./student-challenge";

initializeApp(createUiModel());
mountSenderChallenge(document.getElementById("main-content")!);
