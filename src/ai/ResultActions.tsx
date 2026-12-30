import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { pickFromHip, readLightPicks, writeLightPicks } from "../components/auction/lightShortlist";
import type { SaleHip } from "../components/auction/types";
import { useStableBilling } from "../components/billing/stable/stableBillingApi";
import type { AiLine, AiResult, StallionMatch } from "./contract";
import SaddleTowel from "../components/SaddleTowel";
import HorsePedigreeLine from "../horses/HorsePedigreeLine";
import { formatHorsePedigree } from "../horses/horsePedigree";
import { stallionsApi } from "../components/stallions/api";
import {
  hasBloodstock,
  hasConnections,
  RACE_BRIEF_DISCLOSURE,
  type BloodstockFamily,
  type BriefRunner,
  type Consideration,
  type StructuredRaceBriefing,
} from "./raceBriefing";

function dollars(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

export function InvoiceLines({ lines }: { lines: AiLine[] }) {
  const total = lines.reduce((sum, line) => sum + line.lineCents, 0);
  return (
    <>
      <ul className="ai-lines">
        {lines.map((line) => (
          <li key={`${line.description}-${line.unitCents}`}>
            <span>{line.description}</span>
            <span className="ai-num">{`× ${line.quantity} · ${dollars(line.unitCents)} · ${dollars(line.lineCents)}`}</span>
          </li>
        ))}
      </ul>
      <p className="ai-copy">
        Total <span className="ai-num">{dollars(total)}</span>
      </p>
    </>
  );
}

export function CreateDraftInvoice({ lines, note }: { lines: AiLine[]; note: string }) {
  const billing = useStableBilling();
  const [clients, setClients] = useState<{ id: string; name: string }[] | null>(null);
  const [clientId, setClientId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [savedId, setSavedId] = useState("");

  useEffect(() => {
    if (!billing.stableId) {
      setClients([]);
      return;
    }
    let gone = false;
    billing
      .clients()
      .then((body) => {
        if (gone) return;
        const rows = (body.clients ?? []).map((client) => ({ id: client.id, name: client.name || "Client" }));
        setClients(rows);
        setClientId((current) => current || rows[0]?.id || "");
      })
      .catch(() => {
        if (!gone) setClients([]);
      });
    return () => {
      gone = true;
    };
  }, [billing]);

  async function create() {
    if (!clientId || busy || !lines.length) return;
    setBusy(true);
    setError("");
    try {
      const saved = await billing.createInvoice({
        clientId,
        memo: note.slice(0, 500),
        dueOn: null,
        taxRateBps: 0,
        allowCard: true,
        allowBank: true,
        lines: lines.map((line) => ({
          category: "other",
          description: line.description,
          quantity: Number(line.quantity) || 1,
          unitCents: line.unitCents,
          taxable: false,
        })),
      });
      setSavedId(saved.invoice.id);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The draft invoice couldn't be saved.");
    } finally {
      setBusy(false);
    }
  }

  if (!billing.stableId) return <p className="ai-status">Open a barn workspace to save a draft invoice. Nothing is sent.</p>;
  if (clients === null) return <p className="ai-status" role="status">Loading clients…</p>;
  if (!clients.length) {
    return (
      <p className="ai-status">
        Add a client in barn billing before a draft invoice can be saved. <Link to="/workspace/billing/clients">Open clients</Link>
      </p>
    );
  }

  return (
    <div className="ai-actions">
      <p className="ai-micro">Bill to</p>
      <div className="ai-guide" role="list">
        {clients.map((client) => (
          <button key={client.id} type="button" className="ai-guide-card" aria-pressed={clientId === client.id} onClick={() => setClientId(client.id)}>
            <strong>{client.name}</strong>
          </button>
        ))}
      </div>
      <button type="button" className="ai-go" disabled={!clientId || busy} onClick={() => void create()}>
        {busy ? "Saving draft…" : "Create Draft Invoice"}
      </button>
      <p className="ai-status">This saves a draft only. Nothing is sent to a client.</p>
      {savedId ? (
        <Link className="ai-quiet" to={`/workspace/billing/invoices/${savedId}`}>
          Open draft invoice
        </Link>
      ) : null}
      {error ? <p className="ai-alert" role="alert">{error}</p> : null}
    </div>
  );
}

export function StallionMatchCards({ matches, summary }: { matches: StallionMatch[]; summary: string }) {
  const [saved, setSaved] = useState<string[]>([]);
  const [saving, setSaving] = useState("");
  const [error, setError] = useState("");
  async function save(match: StallionMatch) {
    setSaving(match.stallionId);
    setError("");
    try {
      await stallionsApi.save(match.stallionId, true);
      setSaved((current) => [...current, match.stallionId]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : `${match.name} could not be saved.`);
    } finally {
      setSaving("");
    }
  }
  if (!matches.length) return summary ? <p className="ai-copy">{summary}</p> : <p className="ai-status">No stallion matches came back. Nothing was invented.</p>;
  return (
    <div className="ai-guide">
      {matches.map((match) => (
        <article key={`${match.stallionId}-${match.name}`} className="ai-match gx-glass">
          <p className="ai-micro">Stallion</p>
          <h3>{match.name}</h3>
          <p className="ai-copy">{[match.farm, match.studFee ? `Stud fee ${match.studFee}` : "", match.fitScore ? `Fit ${match.fitScore}` : ""].filter(Boolean).join(" · ") || "Farm and fee were not on this match."}</p>
          {match.reasoning.length ? (
            <ul className="ai-points">
              {match.reasoning.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          ) : summary ? (
            <p className="ai-copy">{summary}</p>
          ) : null}
          <div className="ai-result-actions">
            {match.stallionId ? (
              <>
                <Link className="ai-quiet" to={`/stallions/${encodeURIComponent(match.stallionId)}`}>
                  Open Stallion
                </Link>
                {saved.includes(match.stallionId) ? (
                  <Link className="ai-quiet" to="/stallions?saved=1">
                    Saved. See your saved stallions
                  </Link>
                ) : (
                  <button type="button" className="ai-quiet" disabled={saving === match.stallionId} onClick={() => void save(match)}>
                    {saving === match.stallionId ? "Saving…" : "Save stallion"}
                  </button>
                )}
              </>
            ) : null}
          </div>
        </article>
      ))}
      {error ? <p className="ai-alert" role="alert">{error}</p> : null}
    </div>
  );
}

export function HipScoutActions({ hip, saleId, note }: { hip: SaleHip | null; saleId: string; note: string }) {
  const { user } = useAuth();
  const [status, setStatus] = useState("");
  if (!hip || !saleId) return null;
  return (
    <div className="ai-result-actions">
      <button
        type="button"
        className="ai-quiet"
        onClick={() => {
          const picks = readLightPicks(saleId, user?.id ?? null);
          if (!picks.some((row) => row.id === hip.id)) writeLightPicks(saleId, user?.id ?? null, [...picks, pickFromHip(hip)]);
          setStatus("Added to the shortlist for this sale.");
        }}
      >
        Add to Shortlist
      </button>
      <button
        type="button"
        className="ai-quiet"
        onClick={() => {
          void api
            .post("/api/my-racing/notes", { title: hip.horse_name || `Hip ${hip.hip ?? ""}`.trim(), body: note })
            .then(() => setStatus("Note saved to your account."))
            .catch((reason: unknown) => setStatus(reason instanceof Error ? reason.message : "The note couldn't be saved."));
        }}
      >
        Save Note
      </button>
      {status ? <p className="ai-status" role="status">{status}</p> : null}
    </div>
  );
}

export function RaceBriefView({ result }: { result: AiResult }) {
  if (result.briefing?.structured) return <StructuredBrief briefing={result.briefing} />;
  const race = result.race;
  if (!race) return null;
  const empty = !race.keyContenders.length && !race.paceScenario && !race.valueAngles.length && !race.watchouts.length;
  return (
    <div className="ai-race-brief">
      {race.pending ? <p className="ai-status">{race.pending}</p> : null}
      {empty && !race.pending ? <p className="ai-status">Past performances aren't on file for this race.</p> : null}
      <RaceBlock label="Key contenders" lines={race.keyContenders} />
      {race.paceScenario ? (
        <div>
          <p className="ai-micro">Pace scenario</p>
          <p className="ai-copy">{race.paceScenario}</p>
        </div>
      ) : null}
      <RaceBlock label="Value angles" lines={race.valueAngles} />
      <RaceBlock label="Watchouts" lines={race.watchouts} />
    </div>
  );
}

export function RaceBriefDisclosure({ result }: { result: AiResult }) {
  const line = result.briefing?.disclosure || RACE_BRIEF_DISCLOSURE;
  return <p className="ai-brief-disclosure">{line}</p>;
}

function StructuredBrief({ briefing }: { briefing: StructuredRaceBriefing }) {
  const overview = briefing.overview;
  const paceSection = briefing.extraSections.find((section) => /^pace setup$/i.test(section.label));
  const pace = overview.pace || paceSection?.body || "";
  const otherSections = briefing.extraSections.filter((section) => !/^(pace setup|value angles|watchouts)$/i.test(section.label));
  const order = briefing.projectedOrder.slice(0, 4);
  return (
    <div className="ai-brief">
      {briefing.fallbackNote ? <p className="ai-status" role="status">{briefing.fallbackNote}</p> : null}
      {briefing.postTimeLocal ? <p className="ai-status">Post {briefing.postTimeLocal}</p> : null}
      {overview.setup || overview.angle ? (
        <section className="ai-brief-card gx-glass" aria-labelledby="ai-brief-overview">
          <p className="ai-micro" id="ai-brief-overview">Race overview</p>
          {overview.setup ? <p className="ai-copy">{overview.setup}</p> : null}
          {overview.angle ? (
            <p className="ai-brief-angle is-fresh">
              <span className="ai-micro">Key angle</span>
              {overview.angle}
            </p>
          ) : null}
        </section>
      ) : null}
      {pace ? (
        <section className="ai-brief-card gx-glass" aria-labelledby="ai-brief-pace">
          <p className="ai-micro" id="ai-brief-pace">Pace setup</p>
          <p className="ai-copy">{pace}</p>
        </section>
      ) : null}
      {order.length ? (
        <section className="ai-brief-block" aria-labelledby="ai-brief-order">
          <p className="ai-micro" id="ai-brief-order">Projected order</p>
          <ol className="ai-brief-order">
            {order.map((row) => (
              <li key={`${row.place}-${row.horseName}-${row.program}`} className="ai-brief-card gx-glass">
                <div className="ai-brief-horse">
                  <span className="ai-brief-place ai-num">{row.place}</span>
                  {row.program ? <SaddleTowel program={row.program} /> : null}
                  <strong>{row.horseName || "Horse"}</strong>
                  {row.role ? <span className="ai-pill ai-brief-role">{row.role}</span> : null}
                </div>
                {row.why ? <p className="ai-copy">{row.why}</p> : null}
              </li>
            ))}
          </ol>
        </section>
      ) : null}
      {briefing.runners.length ? (
        <section className="ai-brief-block" aria-labelledby="ai-brief-runners">
          <p className="ai-micro" id="ai-brief-runners">Runners</p>
          <div className="ai-brief-runners">
            {briefing.runners.map((runner) => (
              <RunnerBriefCard key={`${runner.program}-${runner.horseName}`} runner={runner} />
            ))}
          </div>
        </section>
      ) : null}
      {briefing.valueAngles.length ? (
        <section className="ai-brief-card gx-glass" aria-labelledby="ai-brief-angles">
          <p className="ai-micro" id="ai-brief-angles">Value angles</p>
          <ul className="ai-points">
            {briefing.valueAngles.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>
      ) : null}
      {briefing.betStructures.length ? (
        <section className="ai-brief-block" aria-labelledby="ai-brief-bets">
          <p className="ai-micro" id="ai-brief-bets">Bet structures</p>
          <div className="ai-brief-bets">
            {briefing.betStructures.map((bet) => (
              <article key={`${bet.kind}-${bet.ticket}`} className="ai-brief-card gx-glass">
                <div className="ai-brief-horse">
                  <p className="ai-micro">{bet.kind}</p>
                  {bet.riskLevel ? <span className="ai-pill ai-brief-role">{bet.riskLevel}</span> : null}
                </div>
                {bet.ticket ? <p className="ai-brief-ticket ai-num">{bet.ticket}</p> : null}
                {bet.rationale ? <p className="ai-copy">{bet.rationale}</p> : null}
              </article>
            ))}
          </div>
        </section>
      ) : null}
      {briefing.watchouts.length ? (
        <section className="ai-brief-card gx-glass" aria-labelledby="ai-brief-watchouts">
          <p className="ai-micro" id="ai-brief-watchouts">Watchouts</p>
          <ul className="ai-points">
            {briefing.watchouts.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>
      ) : null}
      {otherSections.map((section) => (
        <section key={section.label} className="ai-brief-card gx-glass">
          <p className="ai-micro">{section.label}</p>
          <p className="ai-copy ai-keep-lines">{section.body}</p>
        </section>
      ))}
      {briefing.trackRecord ? <TrackRecordStrip record={briefing.trackRecord} /> : null}
    </div>
  );
}

function TrackRecordStrip({ record }: { record: NonNullable<StructuredRaceBriefing["trackRecord"]> }) {
  return (
    <aside className="ai-brief-record gx-glass" aria-label="Model track record">
      <p className="ai-micro">Model track record</p>
      <ul>
        {record.topPickWinPct ? (
          <li>
            <span className="ai-micro">Top pick win</span>
            <strong className="ai-num">{record.topPickWinPct}</strong>
          </li>
        ) : null}
        {record.top3ItmPct ? (
          <li>
            <span className="ai-micro">Top 3 ITM</span>
            <strong className="ai-num">{record.top3ItmPct}</strong>
          </li>
        ) : null}
        <li>
          <span className="ai-micro">Graded races</span>
          <strong className="ai-num">{record.gradedRaces}</strong>
        </li>
      </ul>
    </aside>
  );
}

function uniqueFacts(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    const line = value.trim();
    if (!line || seen.has(line.toLowerCase())) continue;
    seen.add(line.toLowerCase());
    out.push(line);
  }
  return out;
}

function normalizeFact(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function alreadyShown(note: string, shown: string[]): boolean {
  const needle = normalizeFact(note);
  if (!needle) return true;
  return shown.some((item) => {
    const hay = normalizeFact(item);
    return Boolean(hay) && (hay.includes(needle) || needle.includes(hay));
  });
}

function badgeLine(label: string, detail: string): string {
  if (!detail) return label;
  const left = normalizeFact(label);
  const right = normalizeFact(detail);
  if (!right || left.includes(right) || right.includes(left)) return label;
  const words = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter((word) => word.length > 2);
  const labelWords = new Set(words(label));
  const detailWords = words(detail);
  if (detailWords.length && detailWords.every((word) => labelWords.has(word) || word === "won" || word === "win" || word === "start" || word === "last")) return label;
  return `${label}: ${detail}`;
}

function carriedWeight(runner: BriefRunner): string {
  const text = [runner.formRead, ...runner.considerations.map((item) => item.note)].join(" ");
  const match = /Carries\s+(\d+(?:\.\d+)?)\s*(lb|kg)\b/i.exec(text);
  return match ? `Carries ${match[1]} ${match[2].toLowerCase()}` : "";
}

function RunnerBriefCard({ runner }: { runner: BriefRunner }) {
  const pedigree = formatHorsePedigree(runner);
  const connections = [runner.jockey, runner.trainer].filter(Boolean).join(" · ");
  const identity = [runner.age ? `${runner.age}yo` : "", runner.sex].filter(Boolean).join(" ");
  const formShown = Boolean(runner.form && normalizeFact(runner.formRead).includes(normalizeFact(runner.form)));
  const speedNote = runner.considerations.find((item) => item.applied && /speed/i.test(item.name))?.note ?? "";
  const carried = carriedWeight(runner);
  const pills = uniqueFacts([
    runner.history.record ? `Record ${runner.history.record}` : "",
    runner.form && !formShown ? `Form ${runner.form}` : "",
    runner.history.lastStarts ? `Last starts ${runner.history.lastStarts}` : "",
    runner.last20 && !normalizeFact(runner.formRead).includes(normalizeFact(runner.last20)) ? `Last 20 ${runner.last20}` : "",
    carried ? "" : runner.weight ? `Weight ${runner.weight}` : "",
    runner.runningStyle ? runner.runningStyle : "",
    speedNote,
    runner.morningLine ? `Morning line ${runner.morningLine}` : "",
    runner.history.earnings ? `Earnings ${runner.history.earnings}` : "",
    runner.history.blackType,
    runner.history.sales,
    runner.history.classDrop,
    runner.history.fitness,
    runner.history.workouts ? `Workouts ${runner.history.workouts}` : "",
  ]);
  const badges = runner.badgeDetails
    .map((badge) => badgeLine(badge.label, badge.detail))
    .filter((line) => line && !alreadyShown(line, [runner.formRead, ...pills]));
  const shown = [runner.formRead, connections, pedigree, ...pills, ...badges];
  const considerations = runner.considerations.filter((item) => item.applied && item.note && !alreadyShown(item.note, shown));
  return (
    <article className="ai-brief-card gx-glass">
      <div className="ai-brief-horse">
        {runner.program ? <SaddleTowel program={runner.program} /> : null}
        <strong>{runner.horseName}</strong>
        {identity ? <span className="ai-status">{identity}</span> : null}
      </div>
      <HorsePedigreeLine horse={runner} />
      {connections ? <p className="ai-status">{connections}</p> : null}
      {runner.formRead ? <p className="ai-copy">{runner.formRead}</p> : null}
      {pills.length ? (
        <ul className="ai-brief-pills">
          {pills.map((pill) => {
            const start = pill.startsWith("Last starts ") ? /^(.*)(finished \S+(?:, .+)?)$/.exec(pill) : null;
            return (
              <li key={pill} className={pill.startsWith("Last starts ") ? "is-start" : undefined}>
                {start ? <>{start[1]}<span className="ai-brief-nowrap">{start[2]}</span></> : pill}
              </li>
            );
          })}
        </ul>
      ) : null}
      {badges.length ? (
        <ul className="ai-brief-pills">
          {badges.map((badge) => (
            <li key={badge}>{badge}</li>
          ))}
        </ul>
      ) : null}
      {considerations.length ? <ConsiderationList items={considerations} /> : null}
      {hasConnections(runner.connections) ? <ConnectionsStrip connections={runner.connections} /> : null}
      {hasBloodstock(runner.bloodstock) ? <BloodstockBlock bloodstock={runner.bloodstock!} horseName={runner.horseName} /> : null}
    </article>
  );
}

function ConsiderationList({ items }: { items: Consideration[] }) {
  return (
    <div className="ai-brief-consider">
      <p className="ai-micro">Considerations</p>
      <ul>
        {items.map((item) => (
          <li key={item.name}>
            <span className="ai-micro">{item.name}</span>
            <p className="ai-copy">{item.note}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function BloodstockBlock({ bloodstock, horseName }: { bloodstock: BloodstockFamily; horseName: string }) {
  const rows = [
    bloodstock.sireLine && !/^not on file\.?$/i.test(bloodstock.sireLine) ? { label: bloodstock.studFee ? "Sire & stud fee" : "Sire", value: bloodstock.sireLine } : null,
    bloodstock.salesData && !/^not on file\.?$/i.test(bloodstock.salesData) ? { label: "Sales history", value: bloodstock.salesData } : null,
    bloodstock.blackTypeFamily && !/^not on file\.?$/i.test(bloodstock.blackTypeFamily) ? { label: "Black-type family", value: bloodstock.blackTypeFamily } : null,
    bloodstock.highEarningFamily && !/^not on file\.?$/i.test(bloodstock.highEarningFamily) ? { label: "High-earning family", value: bloodstock.highEarningFamily } : null,
    bloodstock.firstDamHistory && !/^not on file\.?$/i.test(bloodstock.firstDamHistory) ? { label: "1st dam race history & production", value: bloodstock.firstDamHistory } : null,
    bloodstock.secondDamHistory && !/^not on file\.?$/i.test(bloodstock.secondDamHistory) ? { label: "2nd dam race history & production", value: bloodstock.secondDamHistory } : null,
  ].filter((row): row is { label: string; value: string } => row !== null);
  if (!rows.length) return null;
  return (
    <div className="ai-brief-family">
      <p className="ai-micro">Breeding & Family</p>
      <dl aria-label={`Breeding and family for ${horseName}`}>
        {rows.map((row) => (
          <div key={row.label}>
            <dt className="ai-micro">{row.label}</dt>
            <dd>{row.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function ConnectionsStrip({ connections }: { connections: BriefRunner["connections"] }) {
  const stats = [
    connections.trainerWinPct ? { label: "Trainer win", value: connections.trainerWinPct } : null,
    connections.trainerItmPct ? { label: "Trainer ITM", value: connections.trainerItmPct } : null,
    connections.jockeyWinPct ? { label: "Jockey win", value: connections.jockeyWinPct } : null,
    connections.jockeyItmPct ? { label: "Jockey ITM", value: connections.jockeyItmPct } : null,
  ].filter((row): row is { label: string; value: string } => row !== null);
  return (
    <div className="ai-brief-connect">
      <p className="ai-micro">Connections</p>
      {stats.length ? (
        <ul className="ai-brief-stats">
          {stats.map((stat) => (
            <li key={stat.label}>
              <span className="ai-micro">{stat.label}</span>
              <strong className="ai-num">{stat.value}</strong>
            </li>
          ))}
        </ul>
      ) : null}
      {connections.comboNote ? <p className="ai-copy">{connections.comboNote}</p> : null}
      {connections.notes ? <p className="ai-status">{connections.notes}</p> : null}
    </div>
  );
}

function RaceBlock({ label, lines }: { label: string; lines: string[] }) {
  if (!lines.length) return null;
  return (
    <div>
      <p className="ai-micro">{label}</p>
      <ul className="ai-points">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </div>
  );
}
