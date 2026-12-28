import React from "react";
import ReactDOM from "react-dom/client";
import { HipAnalysisPanel } from "../src/components/auction/HipAnalysisPanel";
import { parseHipAnalysis } from "../src/components/auction/hipAnalysis";
import "../src/styles.css";
import "../src/components/layout-glass.css";
import "../src/components/auction/shortlist.css";
import "../src/ai/ai.css";

const sales = [
  { horse: "Heavenly Tap", relation: "dam", sale: "Keeneland November", year: 2022, price: "$180,000", sourced: true },
  { horse: "Treaty Obligation", relation: "half-sibling", sale: "Keeneland September", year: 2021, price: "$90,000", sourced: true },
  ...Array.from({ length: 6 }, (_, index) => ({
    horse: `Sale horse ${index + 1}`,
    relation: "half-sibling",
    sale: "KEEJAN",
    year: 2020 + index,
    price: `$${(index + 1) * 10},000`,
    sourced: true,
  })),
];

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

const theme = new URLSearchParams(location.search).get("theme") === "light" ? "light" : "dark";
const running = new URLSearchParams(location.search).get("running") === "1";
document.documentElement.setAttribute("data-theme", theme);
const shown = running
  ? parseHipAnalysis({
      source: "gemini",
      jobId: "job-phone",
      jobStatus: "running",
      pendingSections: ["raceRecord", "dams", "familySales", "estimatedValue"],
      pedigreeRundown: "Hip 6 by Jackie's Warrior out of Heavenly Tap.",
      sireAndFee: "Jackie's Warrior stands with a stud fee of $25,000 on file in Stayblz.",
    })
  : result;

ReactDOM.createRoot(document.getElementById("root")!).render(
  <div className="gx-layer" data-theme={theme} style={{ padding: 12, background: "var(--gx-bg-solid)", minHeight: "100vh" }}>
    <HipAnalysisPanel busy={running} error="" pending="" locked={false} result={shown} geminiUi onRetry={() => undefined} />
  </div>,
);
