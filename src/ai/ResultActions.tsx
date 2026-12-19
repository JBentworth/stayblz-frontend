import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { pickFromHip, readLightPicks, writeLightPicks } from "../components/auction/lightShortlist";
import type { SaleHip } from "../components/auction/types";
import { useStableBilling } from "../components/billing/stable/stableBillingApi";
import type { AiLine, AiResult, StallionMatch } from "./contract";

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
  const [saved, setSaved] = useState("");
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
              <Link className="ai-quiet" to={`/stallions/${encodeURIComponent(match.stallionId)}`}>
                Open Stallion
              </Link>
            ) : null}
            <button
              type="button"
              className="ai-quiet"
              onClick={() => {
                const key = "stayblz.ai.matches.v1";
                const prior = JSON.parse(localStorage.getItem(key) || "[]") as unknown[];
                localStorage.setItem(key, JSON.stringify([{ ...match, savedAt: new Date().toISOString() }, ...(Array.isArray(prior) ? prior : [])].slice(0, 40)));
                setSaved(`Saved ${match.name}.`);
              }}
            >
              Save Match
            </button>
          </div>
        </article>
      ))}
      {saved ? <p className="ai-status" role="status">{saved}</p> : null}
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
