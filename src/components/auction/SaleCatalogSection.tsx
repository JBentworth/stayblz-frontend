import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { api } from "../../api";
import { useFeatures } from "../../features/flags";
import { showDate } from "./format";
import { ExampleNote, ResultBadge } from "./parts";
import {
  catalogHitPath,
  catalogNamesSelf,
  confirmCatalogHip,
  dollars,
  loadHorseCatalog,
  searchCatalogQuery,
  type CatalogQuery,
  type CatalogSearchHit,
  type CatalogSuggestion,
  type SaleCatalogPage,
} from "./saleCatalog";
import "./saleCatalog.css";

type CatalogState = { pages: SaleCatalogPage[]; suggested: CatalogSuggestion[]; example: boolean };

/** One card per sale catalog, newest first. Suggested index matches appear when catalog lookup is on. */
const COVERED_SALES = [
  { name: "Fasig-Tipton", href: "https://www.fasigtipton.com/catalogs" },
  { name: "Keeneland", href: "https://www.keeneland.com/sales" },
  { name: "OBS", href: "https://obssales.com/catalogs" },
];

export default function SaleCatalogSection({
  horseId,
  horseName = "",
  sire = "",
  dam = "",
  year = "",
}: {
  horseId: string;
  horseName?: string;
  sire?: string;
  dam?: string;
  year?: string;
}) {
  const flags = useFeatures();
  const [state, setState] = useState<CatalogState | null>(null);
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");
  const [findOpen, setFindOpen] = useState(false);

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
  if (!flags.catalogLookup && pages.length === 0 && suggested.length === 0) return null;
  const lookupEmpty = flags.catalogLookup && suggested.length === 0;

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
    <section className="sc-catalog-block cm-card gx-glass" aria-labelledby="sc-section-title">
      <div className="sc-section-head">
        <h2 id="sc-section-title" className="rc-section-title">Sale catalog</h2>
        <p>{lookupEmpty && pages.length === 0 ? "Pull a past-sale page for this horse." : "Newest sale first. Each card opens the catalog page."}</p>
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
      {lookupEmpty && (
        <button type="button" className="sc-tap" onClick={() => setFindOpen(true)}>Find catalog page</button>
      )}
      {findOpen && (
        <FindCatalogSheet
          name={horseName}
          sire={sire}
          dam={dam}
          year={year}
          onClose={() => setFindOpen(false)}
        />
      )}
    </section>
  );
}

function FindCatalogSheet({
  name: initialName,
  sire: initialSire,
  dam: initialDam,
  year: initialYear,
  onClose,
}: {
  name: string;
  sire: string;
  dam: string;
  year: string;
  onClose: () => void;
}) {
  const [name, setName] = useState(initialName);
  const [sire, setSire] = useState(initialSire);
  const [dam, setDam] = useState(initialDam);
  const [hits, setHits] = useState<CatalogSearchHit[] | null>(null);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [alerted, setAlerted] = useState("");
  const [alertError, setAlertError] = useState("");

  async function search(next: CatalogQuery, signal?: AbortSignal) {
    const text = [next.name, next.sire, next.dam, next.q].map((part) => part?.trim() ?? "").join("");
    if (text.length < 2) {
      setHits([]);
      setSuggestions([]);
      return;
    }
    setBusy(true);
    setAlerted("");
    try {
      const found = await searchCatalogQuery(next, signal);
      if (signal?.aborted) return;
      setHits(found.results);
      setSuggestions(found.suggestions);
    } catch {
      if (signal?.aborted) return;
      setHits([]);
      setSuggestions([]);
    } finally {
      if (!signal?.aborted) setBusy(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    void search({ name: initialName, sire: initialSire, dam: initialDam, year: initialYear }, controller.signal);
    return () => controller.abort();
    // The sheet searches this horse once, as soon as it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialName, initialSire, initialDam, initialYear]);

  async function watch() {
    const q = name.trim() || [sire, dam].map((part) => part.trim()).filter(Boolean).join(" x ");
    if (q.length < 2) return;
    setAlertError("");
    try {
      await api.post("/api/search/alerts", { q });
      setAlerted("We'll tell you when a page shows up.");
    } catch {
      setAlertError("That alert could not be saved.");
    }
  }

  function searchDam() {
    setName("");
    setSire("");
    void search({ dam, year: initialYear });
  }

  function searchSuggestion(next: string) {
    setName(next);
    setSire("");
    setDam("");
    void search({ name: next });
  }

  const yearOf = (hit: CatalogSearchHit) => hit.foalingYear || (/^\d{4}/.test(hit.saleDate) ? hit.saleDate.slice(0, 4) : "");
  const theme = document.querySelector(".gx-shell")?.getAttribute("data-theme") === "dark" ? "dark" : "light";
  return createPortal(
    <div className="sc-find-layer gx-layer" data-theme={theme}>
      <button type="button" className="sc-find-backdrop" aria-label="Close catalog search" onClick={onClose} />
      <div className="sc-find-sheet gx-glass" role="dialog" aria-labelledby="sc-find-title">
        <div className="sc-find-head">
          <h3 id="sc-find-title">Find catalog page</h3>
          <button type="button" className="sc-tap is-quiet sc-find-close" onClick={onClose}>Close</button>
        </div>
        <p className="sc-find-lead">Finds a sale page from the name, sire, and dam. A match is a suggestion, not a confirmed pedigree.</p>
        <form
          className="sc-find-form"
          onSubmit={(event) => {
            event.preventDefault();
            void search({ name, sire, dam, year: initialYear });
          }}
        >
          <label className="sc-find-field">
            <span>Name</span>
            <input value={name} autoComplete="off" onChange={(event) => setName(event.target.value)} />
          </label>
          <label className="sc-find-field">
            <span>Sire</span>
            <input value={sire} autoComplete="off" onChange={(event) => setSire(event.target.value)} />
          </label>
          <label className="sc-find-field">
            <span>Dam</span>
            <input value={dam} autoComplete="off" onChange={(event) => setDam(event.target.value)} />
          </label>
          <button type="submit" className="sc-tap" disabled={busy}>{busy ? "Searching…" : "Search"}</button>
        </form>
        {busy && hits === null && <p role="status">Searching the indexed sales…</p>}
        {hits && hits.length > 0 && (
          <ul className="sc-find-list">
            {hits.map((hit) => (
              <li key={hit.catalogPageId}>
                <Link className="sc-find-row" to={catalogHitPath(hit)}>
                  <span className="sc-suggest-flag">Suggested match · Not verified</span>
                  <strong>{hit.sale || "Sale"}</strong>
                  <span>Hip {hit.hip}</span>
                  <span>{[hit.sire, hit.dam].filter(Boolean).join(" × ") || hit.displayName}</span>
                  {yearOf(hit) ? <span>{yearOf(hit)}</span> : null}
                </Link>
              </li>
            ))}
          </ul>
        )}
        {hits && hits.length === 0 && !busy && (
          <div className="sc-find-empty">
            <p>Nothing in the Fasig-Tipton, Keeneland, or OBS catalogs matches. Check the spelling, or search by the dam. Quarter Horse sales are not in Stayblz yet.</p>
            {dam.trim() && (name.trim() || sire.trim()) ? (
              <button type="button" className="sc-tap" onClick={searchDam}>Search by dam</button>
            ) : null}
            {suggestions.length > 0 && (
              <div className="sc-find-links">
                <p>Close names on Stayblz. These are not confirmed as this horse.</p>
                {suggestions.map((item) => (
                  <button key={item} type="button" className="sc-tap is-quiet" onClick={() => searchSuggestion(item)}>{item}</button>
                ))}
              </div>
            )}
            <div className="sc-find-links">
              {COVERED_SALES.map((sale) => (
                <a key={sale.name} className="sc-tap is-quiet" href={sale.href} target="_blank" rel="noreferrer">{sale.name} catalogs</a>
              ))}
            </div>
            <button type="button" className="sc-tap" onClick={() => void watch()}>Alert me when found</button>
            {alerted && <p role="status">{alerted}</p>}
            {alertError && <p className="form-error" role="alert">{alertError}</p>}
          </div>
        )}
      </div>
    </div>,
    document.body,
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
