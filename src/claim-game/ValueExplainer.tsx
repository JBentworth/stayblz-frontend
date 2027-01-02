import { useId, useState } from "react";
import { CLAIM_GAME_FREE_COPY } from "./parse";

type Benefit = {
  title: string;
  body: string;
  tags: { label: string; muted?: boolean }[];
};

const BENEFITS: Benefit[] = [
  {
    title: "Daily US & Canada Entries & Results Scan",
    body: "Every upcoming claiming and optional-claiming card is scanned each morning and organized by claiming price tier.",
    tags: [
      { label: "$50k+" },
      { label: "$25k–$49k" },
      { label: "$10k–$24k" },
      { label: "Under $10k" },
    ],
  },
  {
    title: "Deep Pedigree & Broodmare Scouting",
    body: "Structured Sire × Dam and Dam Sire lines, black-type and sire-book context, stallion-cross checks, Equibase profile links, optional-claiming eligibility cautions, and re-entry flags.",
    tags: [
      { label: "Sire × Dam" },
      { label: "Dam Sire" },
      { label: "Black type" },
      { label: "Stallion cross" },
      { label: "Equibase" },
      { label: "Re-entry" },
    ],
  },
  {
    title: "Honest Verification Flags",
    body: "Nothing is guessed or padded. Every card marks what is verified and what is still Not checked, such as sales history or vet records.",
    tags: [{ label: "Verified" }, { label: "Not checked", muted: true }],
  },
  {
    title: "Barn Shortlist & Management Dashboard",
    body: "Filter by price tier, track, date, or pipeline status, and save private barn notes on any target.",
    tags: [
      { label: "New" },
      { label: "Shortlisted" },
      { label: "Watching" },
      { label: "Claimed" },
      { label: "Dismissed" },
    ],
  },
  {
    title: "One-Tap Virtual Stayblz Tracking",
    body: "Send any claim target straight into your Virtual Stayblz hub. Stayblz alerts you every time that horse is entered to run.",
    tags: [{ label: "Virtual Stayblz" }],
  },
];

export default function ValueExplainer({ price, showPrice = true, complimentary = false, free = true }: { price: string; showPrice?: boolean; complimentary?: boolean; free?: boolean }) {
  return (
    <section className="cg-value gx-glass" aria-labelledby="cg-value-title">
      <div className="cg-value-head">
        <p className="cg-micro">{free ? "Free while we refine it" : showPrice ? "Stayblz subscription" : "Included"}</p>
        <h2 id="cg-value-title">
          What's Included in Claim Game
          {showPrice ? <span className="cg-price">{free ? "Free" : price}</span> : null}
        </h2>
        {free ? (
          <p className="cg-copy">{CLAIM_GAME_FREE_COPY}</p>
        ) : showPrice ? (
          <p className="cg-copy">Cancel anytime. {price} is the full price, billed by Stayblz.</p>
        ) : complimentary ? (
          <p className="cg-copy">Included with complimentary access. No subscription charge on this account.</p>
        ) : (
          <p className="cg-copy">Included with your Claim Game access.</p>
        )}
      </div>
      <ol className="cg-value-list">
        {BENEFITS.map((item, index) => (
          <li key={item.title} className="cg-value-item">
            <span className="cg-num" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
            <div className="cg-value-body">
              <h3>{item.title}</h3>
              <p className="cg-value-copy">{item.body}</p>
              <ul className="cg-value-tags">
                {item.tags.map((tag) => (
                  <li key={tag.label} className={tag.muted ? "cg-chip is-muted" : "cg-chip"}>{tag.label}</li>
                ))}
              </ul>
            </div>
          </li>
        ))}
      </ol>
      <p className="cg-status">Cards list real entries only, when a race office publishes them.</p>
    </section>
  );
}

export function IncludedToggle({ price, complimentary, free = true }: { price: string; complimentary: boolean; free?: boolean }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <div className="cg-included">
      <button
        type="button"
        className="cg-included-btn"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((on) => !on)}
      >
        What's included
      </button>
      {open ? (
        <div id={panelId}>
          <ValueExplainer price={price} showPrice={false} complimentary={complimentary} free={free} />
        </div>
      ) : null}
    </div>
  );
}
