import React from "react";
import ReactDOM from "react-dom/client";
import { HipAnalysisPanel } from "../src/components/auction/HipAnalysisPanel";
import { parseHipAnalysis } from "../src/components/auction/hipAnalysis";
import "../src/styles.css";
import "../src/components/auction/shortlist.css";
import "../src/ai/ai.css";

const sales = Array.from({ length: 8 }, (_, index) => ({
  horse: `Sale horse ${index + 1}`,
  relation: "half-sibling",
  sale: "KEEJAN",
  year: 2020 + index,
  price: `$${(index + 1) * 10},000`,
  sourced: true,
}));

const result = parseHipAnalysis({
  source: "gemini",
  pedigreeRundown: "Hip 6 by Jackie's Warrior out of Heavenly Tap.",
  raceRecord: "Unraced (2026 foal). Heavenly Tap is unraced.",
  sireAndFee: "Jackie's Warrior stands with a stud fee of $25,000 on file in Stayblz.",
  dams: "1st dam Heavenly Tap. 2nd dam Enhancing.",
  estimatedValue: {
    range: "$110K–$185K",
    confidence: "med",
    why: ["Fee supports the range.", "Family sales.", "Tapit page.", "Fourth reason.", "Fifth stays off."],
  },
  familySalesHistory: sales,
  sources: [{ label: "Keeneland", url: "https://www.keeneland.com/" }],
});

ReactDOM.createRoot(document.getElementById("root")!).render(
  <HipAnalysisPanel busy={false} error="" pending="" locked={false} result={result} geminiUi onRetry={() => undefined} />,
);
