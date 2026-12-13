import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useFeatures } from "../../features/flags";
import { showDate } from "./format";
import { ExampleNote, ResultBadge } from "./parts";
import {
  catalogNamesSelf,
  confirmCatalogHip,
  dollars,
  loadHorseCatalog,
  type CatalogSuggestion,
  type SaleCatalogPage,
} from "./saleCatalog";
import "./saleCatalog.css";

type CatalogState = { pages: SaleCatalogPage[]; suggested: CatalogSuggestion[]; example: boolean };

/** One card per sale catalog, newest first. Suggested index matches appear when catalog lookup is on. */
export default function SaleCatalogSection({ horseId, horseName = "" }: { horseId: string; horseName?: string }) {
  const flags = useFeatures();
  const [state, setState] = useState<CatalogState | null>(null);
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setState(null);
    loadHorseCatalog(horseId, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setState(result);
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ pages: [], suggested: [], example: false });
      });
    return () => controller.abort();
  }, [horseId]);

  if (!state) return null;
  const pages = Array.isArray(state.pages) ? state.pages : [];
  const suggested = flags.catalogLookup
    ? (Array.isArray(state.suggested) ? state.suggested : []).filter((item) => !catalogNamesSelf(horseName, item.sire, item.dam))
    : [];
  if (pages.length === 0 && suggested.length === 0) return null;

  async function decide(item: CatalogSuggestion, accept: boolean) {
    if (busy) return;
    setBusy(item.id);
    setNote("");
    try {
      await confirmCatalogHip(item.id, accept);
      setState((cur) => {
        if (!cur) return cur;
        const next = accept
          ? cur.suggested.map((row) => (row.id === item.id ? { ...row, status: "confirmed" as const, canConfirm: false } : row))
          : cur.suggested.filter((row) => row.id !== item.id);
        return { ...cur, suggested: next };
      });
    } catch (error) {
      setNote(error instanceof Error ? error.message : "That match could not be saved.");
    } finally {
      setBusy("");
    }
  }

  return (
    <section className="sc-catalog-block" aria-labelledby="sc-section-title">
      <div className="sc-section-head">
        <h2 id="sc-section-title" className="rc-section-title">Sale catalog</h2>
        <p>Newest sale first. Each card opens the catalog page.</p>
      </div>
      {state.example && (
        <ExampleNote>
          Fixture catalog page. The sale service returned no catalog for this horse, so this sample shows the section. It is not this horse's sale.
        </ExampleNote>
      )}
      {note && <p className="form-error" role="alert">{note}</p>}
      <ul className="sc-cards">
        {suggested.map((item) => (
          <li key={item.id}>
            <SuggestionCard
              horseId={horseId}
              item={item}
              busy={busy === item.id}
              onConfirm={() => void decide(item, true)}
              onReject={() => void decide(item, false)}
            />
          </li>
        ))}
        {pages.map((page) => {
          const when = showDate(page.saleDate);
          return (
            <li key={page.id}>
              <Link className="sc-card" to={`/auction/catalog/${encodeURIComponent(horseId)}/${encodeURIComponent(page.id)}`}>
                <span className="sc-card-hip">Hip {page.hip}</span>
                <strong>{page.title}</strong>
                <span>{page.saleName}{when ? ` · ${when}` : ""}</span>
                <span>{page.consignor}</span>
                <ResultBadge status={page.result?.status} price={page.result?.price} currency={page.result?.currency} buyer={page.result?.buyer} />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function SuggestionCard({
  horseId,
  item,
  busy,
  onConfirm,
  onReject,
}: {
  horseId: string;
  item: CatalogSuggestion;
  busy: boolean;
  onConfirm: () => void;
  onReject: () => void;
}) {
  const price = dollars(item.priceCents, item.currency);
  const open = `/auction/catalog/hip/${encodeURIComponent(item.id)}?horse=${encodeURIComponent(horseId)}`;
  return (
    <article className="sc-suggest gx-glass">
      {item.status === "suggested" ? (
        <p className="sc-suggest-flag">Suggested match · Not verified</p>
      ) : item.purchased ? (
        <p className="sc-suggest-flag">Yours to keep</p>
      ) : null}
      <p className="sc-suggest-sale">{item.saleName}</p>
      <p className="sc-hip-badge">Hip {item.hip}</p>
      <p className="sc-suggest-cross">{item.sire} × {item.dam}</p>
      {item.year ? <p className="sc-suggest-year">{item.year}</p> : null}
      {item.status === "suggested" && item.canConfirm && (
        <div className="sc-suggest-actions">
          <button type="button" className="sc-tap" disabled={busy} onClick={onConfirm}>{busy ? "Saving…" : "Confirm"}</button>
          <button type="button" className="sc-tap is-quiet" disabled={busy} onClick={onReject}>Not this horse</button>
        </div>
      )}
      {price && !item.purchased ? (
        <>
          <Link className="sc-tap" to={open}>Unlock catalog page · {price}</Link>
          <p className="sc-pay-note">You're only charged if the page is found.</p>
        </>
      ) : (
        <Link className="sc-tap" to={open}>Open catalog page</Link>
      )}
      {item.officialCatalogUrl && (
        <a className="sc-tap is-quiet" href={item.officialCatalogUrl} target="_blank" rel="noreferrer">Official catalog</a>
      )}
    </article>
  );
}
