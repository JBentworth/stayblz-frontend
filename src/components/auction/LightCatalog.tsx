import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../auth";
import { useAiOptional } from "../../ai/context";
import {
  MISSING_WORKFLOW_COPY,
  UNCONFIGURED_COPY,
  hasSuite,
  isMissingRoute,
  isUnconfigured,
  paymentRequired,
} from "../../ai/contract";
import { extractCatalogPageText } from "./catalogPageExtract";
import { HipAnalysisPanel } from "./HipAnalysisPanel";
import { HipHero } from "./HipHero";
import { type HipAnalysisResult } from "./hipAnalysis";
import { runHipAnalysis } from "./hipAnalysisApi";
import { textOf } from "./format";
import { CatalogEntry } from "./CatalogEntry";
import {
  CATALOG_PAGE_SIZES,
  catalogPageCount,
  catalogPageSlice,
  catalogShowingLabel,
  clampCatalogPage,
  readCatalogPageSize,
  writeCatalogPageSize,
  type CatalogPageSize,
} from "./hipsPage";
import { pickFromHip, readLightPicks, writeLightPicks, type LightPick } from "./lightShortlist";
import { CatalogPdfCard, type CatalogPageReady } from "./CatalogPdfCard";
import { SalePhotos } from "./SalePhotos";
import { auctionApi } from "./api";
import { mergeSaleMedia } from "./saleMedia";
import type { HipDetail, HipMedia, SaleHip } from "./types";
import "./shortlist.css";

type SortKey = "hip" | "sire" | "price";

function hipTitle(hip: SaleHip): string {
  const named = textOf(hip.horse_name);
  if (named) return named;
  const facts = [hip.foaling_year ? String(hip.foaling_year) : "", textOf(hip.color), textOf(hip.sex)].filter(Boolean).join(" ");
  return facts || "Unnamed";
}

function pedigree(row: { sire?: string | null; dam?: string | null; damsire?: string | null }) {
  const sire = textOf(row.sire);
  const dam = textOf(row.dam);
  const damsire = textOf(row.damsire);
  const line = [sire, dam].filter(Boolean).join(" × ");
  return damsire ? `${line || "Parentage not on file"} o/o ${damsire}` : line;
}

function asPickView(pick: LightPick): SaleHip {
  return {
    id: pick.id,
    hip: pick.hip,
    horse_name: pick.horseName,
    color: pick.color,
    foaling_year: pick.year ? Number(pick.year) : null,
    sire: pick.sire,
    dam: pick.dam,
    damsire: pick.damsire,
    consignor: pick.consignor,
    session: pick.session,
    barn: pick.barn,
    catalog_url: pick.catalogUrl,
    status: pick.status,
    price: pick.price,
  };
}

export function LightCatalog({
  saleId,
  saleName,
  hips,
  catalogUrl,
  listedCount,
  catalogComplete = true,
  resetKey = "",
  searching,
  sex,
  onSex,
  onUpgrade,
  onPicksChange,
}: {
  saleId: string;
  saleName?: string;
  hips: SaleHip[];
  catalogUrl?: string | null;
  listedCount?: number | null;
  catalogComplete?: boolean;
  resetKey?: string;
  searching?: boolean;
  sex: string;
  onSex: (sex: string) => void;
  onUpgrade: () => void;
  onPicksChange?: (ids: string[]) => void;
}) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const ai = useAiOptional();
  const userId = user?.id ?? null;
  const catalogRef = useRef<HTMLElement>(null);
  const [picks, setPicks] = useState<LightPick[]>([]);
  const [onlyStars, setOnlyStars] = useState(false);
  const [session, setSession] = useState("");
  const [sexChoices, setSexChoices] = useState<string[]>([]);
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState<SortKey>("hip");
  const [open, setOpen] = useState<SaleHip | null>(null);
  const [openMedia, setOpenMedia] = useState<HipMedia[]>([]);
  const [openDetail, setOpenDetail] = useState<HipDetail | null>(null);
  const [catalogPage, setCatalogPage] = useState<CatalogPageReady>({ text: "", pageNumber: "", bytes: null });
  const [analysisOpen, setAnalysisOpen] = useState(false);
  const [analysisBusy, setAnalysisBusy] = useState(false);
  const [analysisError, setAnalysisError] = useState("");
  const [analysisPending, setAnalysisPending] = useState("");
  const [analysisLocked, setAnalysisLocked] = useState(false);
  const [analysis, setAnalysis] = useState<HipAnalysisResult | null>(null);
  const [pageSize, setPageSize] = useState<CatalogPageSize>(() => readCatalogPageSize());
  const [page, setPage] = useState(1);
  const catalogPageRef = useRef(catalogPage);
  catalogPageRef.current = catalogPage;
  const openIdRef = useRef(open?.id ?? "");
  openIdRef.current = open?.id ?? "";

  const onCatalogReady = useCallback((info: CatalogPageReady) => {
    setCatalogPage((current) => {
      const sameBytes = Boolean(info.bytes && current.bytes && info.bytes === current.bytes);
      return {
        text: info.text || (sameBytes ? current.text : info.bytes ? "" : current.text),
        pageNumber: info.pageNumber || (sameBytes || !info.bytes ? current.pageNumber : ""),
        bytes: info.bytes ?? (info.text ? current.bytes : null),
      };
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.querySelector(".lc-pdf-full, .lc-photo-full")) setOpen(null);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!open) {
      setOpenMedia([]);
      setOpenDetail(null);
      setCatalogPage({ text: "", pageNumber: "", bytes: null });
      setAnalysisOpen(false);
      setAnalysisBusy(false);
      setAnalysisError("");
      setAnalysisPending("");
      setAnalysisLocked(false);
      setAnalysis(null);
      return;
    }
    setOpenMedia(open.media ?? []);
    setOpenDetail(null);
    setCatalogPage({ text: "", pageNumber: textOf(open.catalog_page_number), bytes: null });
    setAnalysisOpen(false);
    setAnalysisBusy(false);
    setAnalysisError("");
    setAnalysisPending("");
    setAnalysisLocked(false);
    setAnalysis(null);
    const controller = new AbortController();
    auctionApi
      .hip(open.id, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setOpenDetail(result.hip);
        setOpenMedia(mergeSaleMedia(open.media, result.hip?.media));
      })
      .catch(() => {
        /* Keep any photos already on the hip row. */
      });
    return () => controller.abort();
  }, [open]);

  useEffect(() => {
    const next = readLightPicks(saleId, userId);
    setPicks(next);
    onPicksChange?.(next.map((row) => row.id));
    setOnlyStars(false);
    setSession("");
    setStatus("");
    setSexChoices([]);
  }, [saleId, userId, onPicksChange]);

  function toggle(hip: SaleHip) {
    const next = picks.some((row) => row.id === hip.id) ? picks.filter((row) => row.id !== hip.id) : [...picks, pickFromHip(hip)];
    setPicks(next);
    writeLightPicks(saleId, userId, next);
    onPicksChange?.(next.map((row) => row.id));
  }

  useEffect(() => {
    if (sex) return;
    const next = hips.map((hip) => textOf(hip.sex)).filter(Boolean);
    if (!next.length) return;
    setSexChoices((current) => [...new Set([...current, ...next])]);
  }, [hips, sex]);
  const sexes = sexChoices;
  const sessions = useMemo(() => [...new Set(hips.map((hip) => textOf(hip.session)).filter(Boolean))], [hips]);
  const statuses = useMemo(() => [...new Set(hips.map((hip) => textOf(hip.status)).filter(Boolean))], [hips]);
  const starred = new Set(picks.map((row) => row.id));
  const live = new Map(hips.map((hip) => [hip.id, hip]));
  const source = (onlyStars ? picks.map(asPickView) : hips).map((hip) => {
    const fresh = live.get(hip.id);
    return fresh ? { ...hip, sex: fresh.sex, color: fresh.color || hip.color, foaling_year: fresh.foaling_year ?? hip.foaling_year, media: fresh.media ?? hip.media } : hip;
  });
  const shown = [...source]
    .filter((hip) => !sex || textOf(hip.sex).toLowerCase() === sex.toLowerCase())
    .filter((hip) => !session || textOf(hip.session).toLowerCase() === session.toLowerCase())
    .filter((hip) => !status || textOf(hip.status).toLowerCase() === status.toLowerCase())
    .sort((a, b) => {
      if (sort === "sire") return textOf(a.sire).localeCompare(textOf(b.sire));
      if (sort === "price") return (b.price ?? -1) - (a.price ?? -1);
      return textOf(a.hip).localeCompare(textOf(b.hip), undefined, { numeric: true });
    });
  const pdf = catalogUrl && /\.pdf($|\?)/i.test(catalogUrl) ? catalogUrl : "";
  const clientFilter = onlyStars || Boolean(session || status);
  const filteredTotal = shown.length;
  const listTotal = clientFilter || searching || catalogComplete
    ? filteredTotal
    : Math.max(filteredTotal, listedCount ?? 0);
  const showingTotal = clientFilter || searching || catalogComplete ? filteredTotal : Math.max(filteredTotal, listTotal);
  const pageCount = catalogPageCount(Math.max(shown.length, showingTotal), pageSize);
  const currentPage = clampCatalogPage(page, pageCount);
  const pageRows = catalogPageSlice(shown, currentPage, pageSize);
  const nextBlocked = currentPage * pageSize >= shown.length && !catalogComplete;

  useEffect(() => {
    setPage(1);
  }, [sex, session, status, onlyStars, sort, pageSize, resetKey]);

  function goToPage(next: number) {
    const target = clampCatalogPage(next, pageCount);
    setPage(target);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    catalogRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }

  function choosePageSize(next: CatalogPageSize) {
    setPageSize(next);
    writeCatalogPageSize(next);
  }

  const coveringSire = textOf(open?.covering_sire) || textOf(openDetail?.in_foal_to);
  const originalPdf = textOf(open?.catalog_url) || textOf(openDetail?.source_url);
  const showAnalyze = Boolean(user) && ai?.live === true;

  async function analyzeOpenHip() {
    if (!open || analysisBusy) return;
    setAnalysisOpen(true);
    setAnalysisError("");
    setAnalysisPending("");
    setAnalysis(null);
    if (!user) {
      setAnalysisLocked(true);
      return;
    }
    if (!hasSuite(ai?.status ?? null)) {
      setAnalysisLocked(true);
      return;
    }
    setAnalysisLocked(false);
    if (ai?.status?.configured === false) {
      setAnalysisPending(UNCONFIGURED_COPY);
      return;
    }
    setAnalysisBusy(true);
    const hipId = open.id;
    try {
      let pageText = catalogPageRef.current.text;
      if (!pageText && catalogPageRef.current.bytes) {
        pageText = await extractCatalogPageText(catalogPageRef.current.bytes);
        if (pageText && openIdRef.current === hipId) setCatalogPage((current) => ({ ...current, text: pageText }));
      }
      if (openIdRef.current !== hipId) return;
      const next = await runHipAnalysis({
        saleId,
        hipId: open.id,
        hipNumber: textOf(open.hip),
        horseName: textOf(open.horse_name) || hipTitle(open),
        sire: textOf(open.sire) || textOf(openDetail?.sire),
        dam: textOf(open.dam) || textOf(openDetail?.dam),
        damsire: textOf(open.damsire) || textOf(openDetail?.damsire),
        consignor: textOf(open.consignor) || textOf(openDetail?.consignor),
        year: open.foaling_year ? String(open.foaling_year) : "",
        sex: textOf(open.sex) || textOf(openDetail?.sex),
        color: textOf(open.color) || textOf(openDetail?.color),
        coveringSire,
        catalogPageUrl: originalPdf || `/api/auction/hips/${encodeURIComponent(open.id)}/catalog-page.pdf`,
        catalogPageNumber: catalogPageRef.current.pageNumber || textOf(open.catalog_page_number),
        catalogPageText: pageText,
        saleName: textOf(saleName),
      });
      if (openIdRef.current !== hipId) return;
      if (!next) setAnalysisPending("Stayblz AI returned no hip analysis. Nothing was added.");
      else {
        setAnalysis(next);
        ai?.noteUsage(next.usage);
      }
    } catch (reason) {
      if (openIdRef.current !== hipId) return;
      if (paymentRequired(reason)) ai?.goToBilling();
      else if (isUnconfigured(reason)) setAnalysisPending(UNCONFIGURED_COPY);
      else if (isMissingRoute(reason)) setAnalysisPending(MISSING_WORKFLOW_COPY);
      else setAnalysisError(reason instanceof Error ? reason.message : "Stayblz AI could not run.");
    } finally {
      if (openIdRef.current === hipId) setAnalysisBusy(false);
    }
  }

  return (
    <section className="lc" aria-label="Sale catalog" ref={catalogRef}>
      <div className="lc-layout">
        <div className="lc-main">
          <p className="sl-kicker">Cataloged horses</p>
          <div className="sl-pills" aria-label="Catalog filters">
            <button type="button" className={!onlyStars && !sex && !session && !status ? "is-on" : undefined} onClick={() => { setOnlyStars(false); onSex(""); setSession(""); setStatus(""); }}>All hips</button>
            <button type="button" className={onlyStars ? "is-on" : undefined} onClick={() => setOnlyStars((value) => !value)}>Light Shortlist ({picks.length})</button>
            {sexes.map((item) => (
              <button key={item} type="button" className={sex === item ? "is-on" : undefined} onClick={() => onSex(sex === item ? "" : item)}>{item}</button>
            ))}
            {sessions.map((item) => (
              <button key={item} type="button" className={session === item ? "is-on" : undefined} onClick={() => setSession(session === item ? "" : item)}>{item}</button>
            ))}
            {statuses.map((item) => (
              <button key={item} type="button" className={status === item ? "is-on" : undefined} onClick={() => setStatus(status === item ? "" : item)}>{item}</button>
            ))}
          </div>
          <div className="sl-pills" aria-label="Sort">
            <button type="button" className={sort === "hip" ? "is-on" : undefined} onClick={() => setSort("hip")}>Hip #</button>
            <button type="button" className={sort === "sire" ? "is-on" : undefined} onClick={() => setSort("sire")}>Sire</button>
            <button type="button" className={sort === "price" ? "is-on" : undefined} onClick={() => setSort("price")}>Hammer Price</button>
          </div>
          {shown.length === 0 && onlyStars && <p className="auc-empty">Star a hip to keep it on your light shortlist for this sale.</p>}
          {shown.length > 0 && (
            <CatalogPagerBar
              showing={catalogShowingLabel(currentPage, pageSize, showingTotal || filteredTotal)}
              pageSize={pageSize}
              onPageSize={choosePageSize}
            />
          )}
          {shown.length === 0 && !onlyStars && hips.length > 0 && <p className="auc-empty">Nothing in this catalog matches that filter. Clear the sex or status chip to see the hips.</p>}
          {shown.length === 0 && !onlyStars && hips.length === 0 && searching && (
            <p className="auc-empty">No hips match that search.</p>
          )}
          {shown.length === 0 && !onlyStars && hips.length === 0 && !searching && (
            <p className="auc-empty">
              {listedCount && listedCount > 0
                ? `This sale lists ${listedCount.toLocaleString("en-US")} horses. The hip rows are not on Stayblz yet, so this catalog stays empty until those hips are published.`
                : "No hip rows are published for this sale yet. Sample horses are not shown."}
            </p>
          )}
          {pageRows.length > 0 && (
            <ul className="lc-hips">
              {pageRows.map((hip) => {
                const named = textOf(hip.horse_name);
                const facts = [hip.foaling_year ? String(hip.foaling_year) : "", textOf(hip.sex), textOf(hip.color)].filter(Boolean).join(" · ");
                const on = starred.has(hip.id);
                return (
                  <li key={hip.id} className="lc-hip gx-glass">
                    <button type="button" className="lc-hip-main" onClick={() => setOpen(hip)}>
                      <span className="lc-hip-num">Hip {textOf(hip.hip) || "—"}</span>
                      <strong>{hipTitle(hip)}</strong>
                      {named && facts ? <small>{facts}</small> : null}
                      <span>{pedigree(hip) || "Parentage not on file"}</span>
                      <small>{[textOf(hip.consignor) || "Consignor not on file", textOf(hip.session)].filter(Boolean).join(" · ")}</small>
                    </button>
                    <span className="lc-hip-actions">
                      <CatalogEntry
                        show={hip.catalog}
                        horse={{ name: textOf(hip.horse_name) || "Hip", sire: textOf(hip.sire), dam: textOf(hip.dam), year: hip.foaling_year }}
                        from={`/auctions/${saleId}`}
                        label={`Hip ${textOf(hip.hip) || "—"}`}
                      />
                      <button type="button" className="lc-star" aria-pressed={on} onClick={() => toggle(hip)}>{on ? "Starred" : "Star"}</button>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          {shown.length > 0 && (
            <nav className="lc-pager" aria-label="Catalog pages">
              <button type="button" className="lc-pager-btn" disabled={currentPage <= 1} onClick={() => goToPage(currentPage - 1)}>Previous</button>
              <p className="lc-pager-status">Page {currentPage.toLocaleString("en-US")} of {pageCount.toLocaleString("en-US")}</p>
              <button type="button" className="lc-pager-btn" disabled={currentPage >= pageCount || nextBlocked} onClick={() => goToPage(currentPage + 1)}>{nextBlocked ? "Loading…" : "Next"}</button>
            </nav>
          )}
          {!hips.length && pdf && (
            <CatalogPdfCard
              originalUrl={pdf}
              kicker="Sale catalog"
              facts={[
                { label: "Sale", value: textOf(saleName) },
                { label: "Catalog", value: "This sale published one catalog file. The hips are not broken out on Stayblz yet." },
              ]}
            />
          )}
        </div>
        <aside className="lc-upgrade gx-glass">
          <p className="sl-kicker">Free on this page</p>
          <ul>
            <li>Look up hip, horse, sire, dam, and consignor</li>
            <li>Star hips into a light shortlist for this sale</li>
            <li>Open the catalog page when the sale published one</li>
          </ul>
          <p className="sl-kicker">Full workbook · $49</p>
          <ul>
            <li>Multi-tab .xlsx you can print or take to the ring</li>
            <li>Session and hip order for the barns</li>
            <li>Max bid and hammer columns</li>
            <li>Pedigree from the catalog. A performance line is filled in only when the catalog printed one.</li>
          </ul>
          {user ? (
            <button type="button" className="btn btn-primary" onClick={onUpgrade}>Build Full Shortlist ($49)</button>
          ) : (
            <Link className="btn btn-primary" to="/login" state={{ destination: `/auctions/${encodeURIComponent(saleId)}` }}>Build Full Shortlist ($49)</Link>
          )}
        </aside>
      </div>
      {open && createPortal(
        <div
          className="sl-backdrop lc-hip-sheet gx-layer"
          data-theme={document.querySelector(".gx-shell")?.getAttribute("data-theme") === "dark" ? "dark" : "light"}
          onMouseDown={() => setOpen(null)}
        >
          <div className="sl-dialog gx-glass" role="dialog" aria-modal="true" aria-labelledby="lc-hip-title" onMouseDown={(event) => event.stopPropagation()}>
            <header className="sl-dialog-head lc-hip-head">
              <p className="sl-kicker">Hip Detail</p>
              <button type="button" className="sl-close" onClick={() => setOpen(null)}>Close</button>
            </header>
            <div className="sl-dialog-body">
              <HipHero
                hip={open}
                horseName={hipTitle(open)}
                coveringSire={coveringSire}
                starred={starred.has(open.id)}
                analyzing={analysisBusy}
                showAnalyze={showAnalyze || !user}
                originalUrl={originalPdf}
                onStar={() => toggle(open)}
                onAnalyze={() => {
                  if (!user) {
                    navigate("/login", { state: { destination: `/auctions/${encodeURIComponent(saleId)}` } });
                    return;
                  }
                  void analyzeOpenHip();
                }}
              />
              {analysisOpen ? (
                <HipAnalysisPanel
                  busy={analysisBusy}
                  error={analysisError}
                  pending={analysisPending}
                  locked={analysisLocked}
                  result={analysis}
                  onRetry={() => void analyzeOpenHip()}
                />
              ) : null}
              <SalePhotos media={openMedia} />
              <CatalogPdfCard
                hipId={open.id}
                originalUrl={originalPdf}
                facts={[]}
                hideFacts
                hideOriginal
                onCatalogReady={onCatalogReady}
              />
            </div>
          </div>
        </div>,
        document.body,
      )}
    </section>
  );
}

function CatalogPagerBar({
  showing,
  pageSize,
  onPageSize,
}: {
  showing: string;
  pageSize: CatalogPageSize;
  onPageSize: (size: CatalogPageSize) => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const listId = useId();

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="lc-pager-bar">
      <p className="lc-showing" role="status">{showing}</p>
      <div className={`lc-page-size${open ? " is-open" : ""}`} ref={root}>
        <span className="lc-page-size-label" id={`${listId}-label`}>Per page</span>
        <button
          type="button"
          className="lc-page-size-btn"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={listId}
          aria-labelledby={`${listId}-label ${listId}-value`}
          onClick={() => setOpen((value) => !value)}
        >
          <span id={`${listId}-value`}>{pageSize.toLocaleString("en-US")}</span>
        </button>
        {open && (
          <ul id={listId} className="lc-page-size-menu gx-glass" role="listbox" aria-label="Hips per page">
            {CATALOG_PAGE_SIZES.map((size) => (
              <li key={size}>
                <button
                  type="button"
                  role="option"
                  aria-selected={size === pageSize}
                  onClick={() => {
                    onPageSize(size);
                    setOpen(false);
                  }}
                >
                  {size.toLocaleString("en-US")}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
