import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../auth";
import { useFeatures } from "../../features/flags";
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
import HipAiPaywall, { HipAiCardPrompt, freeLookLabel, type HipAiOffer } from "./HipAiPaywall";
import HipAiCheckoutSheet from "./HipAiCheckoutSheet";
import { approveHipAiPack, confirmHipAiCheckout, dismissHipAiCardPrompt, loadHipAiOffer, startHipAiCheckout, startHipAiSetup, unlockHipAi } from "./hipAiPaywallApi";
import { HipHero } from "./HipHero";
import HorsePedigreeLine from "../../horses/HorsePedigreeLine";
import { type HipAnalysisResult } from "./hipAnalysis";
import { hipAnalysisWaitError, runHipAnalysis } from "./hipAnalysisApi";
import { textOf } from "./format";
import { CatalogEntry } from "./CatalogEntry";
import { CatalogFilterChips, CatalogFilterSheet, CatalogToolbar } from "./CatalogFilterBar";
import {
  EMPTY_CATALOG_FILTERS,
  activeFilterCount,
  catalogFacets,
  clearCatalogFilters,
  coveringSireOf,
  filterCatalogHips,
  sortCatalogHips,
  type CatalogFilterState,
  type CatalogSort,
} from "./catalogFilters";
import {
  CATALOG_PAGE_SIZES,
  catalogPageCount,
  catalogPageSlice,
  catalogHydrateLabel,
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

function hipTitle(hip: SaleHip): string {
  const named = textOf(hip.horse_name);
  if (named) return named;
  const facts = [hip.foaling_year ? String(hip.foaling_year) : "", textOf(hip.color), textOf(hip.sex)].filter(Boolean).join(" ");
  return facts || "Unnamed";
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
  catalogHydrating = false,
  initialQuery = "",
  initialHipId = "",
  onQueryChange,
  onNeedCatalog,
}: {
  saleId: string;
  saleName?: string;
  hips: SaleHip[];
  catalogUrl?: string | null;
  listedCount?: number | null;
  catalogComplete?: boolean;
  catalogHydrating?: boolean;
  initialQuery?: string;
  initialHipId?: string;
  onQueryChange?: (query: string) => void;
  onNeedCatalog?: (need: number | "all") => void;
}) {
  const { user } = useAuth();
  const flags = useFeatures();
  const readable = flags.auctionCatalogReadable;
  const listReadable = flags.auctionListReadable;
  const hipGemini = flags.hipAnalysisGemini;
  const [phone, setPhone] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches);
  const navigate = useNavigate();
  const ai = useAiOptional();
  const userId = user?.id ?? null;
  const catalogRef = useRef<HTMLElement>(null);
  const listScroll = useRef(0);
  const [picks, setPicks] = useState<LightPick[]>([]);
  const [onlyStars, setOnlyStars] = useState(false);
  const [filters, setFilters] = useState<CatalogFilterState>(() => ({ ...EMPTY_CATALOG_FILTERS, q: initialQuery }));
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sort, setSort] = useState<CatalogSort>("hip");
  const [open, setOpen] = useState<SaleHip | null>(null);
  const [focusAnalyze, setFocusAnalyze] = useState(false);
  const openedQueryHip = useRef("");
  const [openMedia, setOpenMedia] = useState<HipMedia[]>([]);
  const [openDetail, setOpenDetail] = useState<HipDetail | null>(null);
  const [catalogPage, setCatalogPage] = useState<CatalogPageReady>({ text: "", pageNumber: "", bytes: null });
  const [analysisOpen, setAnalysisOpen] = useState(false);
  const [analysisBusy, setAnalysisBusy] = useState(false);
  const [analysisError, setAnalysisError] = useState("");
  const [analysisPending, setAnalysisPending] = useState("");
  const [analysisLocked, setAnalysisLocked] = useState(false);
  const [analysis, setAnalysis] = useState<HipAnalysisResult | null>(null);
  const [hipOffer, setHipOffer] = useState<HipAiOffer | null>(null);
  const [hipPayBusy, setHipPayBusy] = useState(false);
  const [hipUndo, setHipUndo] = useState(false);
  const [hipCheckout, setHipCheckout] = useState<{ publishableKey: string; clientSecret: string; stripeRef: string; label: string; savedWhere: string } | null>(null);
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
    const media = window.matchMedia("(max-width: 767px)");
    const sync = () => setPhone(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (!open || (readable && phone)) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const previousHtml = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.querySelector(".lc-pdf-full, .lc-photo-full")) setOpen(null);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      document.documentElement.style.overflow = previousHtml;
      document.removeEventListener("keydown", onKey);
      if (!(readable && phone)) window.scrollTo(0, listScroll.current);
    };
  }, [open, readable, phone]);

  useEffect(() => {
    if (open || !readable || !phone) return;
    window.scrollTo(0, listScroll.current);
  }, [open, readable, phone]);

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
      setFocusAnalyze(false);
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
    setOnlyStars(false);
    setFilters({ ...EMPTY_CATALOG_FILTERS, q: initialQuery });
    setFiltersOpen(false);
  }, [saleId, userId]);

  useEffect(() => {
    setFilters((current) => (current.q === initialQuery ? current : { ...current, q: initialQuery }));
  }, [initialQuery]);

  function toggle(hip: SaleHip) {
    const next = picks.some((row) => row.id === hip.id) ? picks.filter((row) => row.id !== hip.id) : [...picks, pickFromHip(hip)];
    setPicks(next);
    writeLightPicks(saleId, userId, next);
  }

  const starred = new Set(picks.map((row) => row.id));
  const live = new Map(hips.map((hip) => [hip.id, hip]));
  const source = (onlyStars ? picks.map(asPickView) : hips).map((hip) => {
    const fresh = live.get(hip.id);
    return fresh
      ? {
          ...hip,
          sex: fresh.sex,
          color: fresh.color || hip.color,
          foaling_year: fresh.foaling_year ?? hip.foaling_year,
          sire: fresh.sire || hip.sire,
          dam: fresh.dam || hip.dam,
          damsire: fresh.damsire || hip.damsire,
          covering_sire: fresh.covering_sire || hip.covering_sire,
          consignor: fresh.consignor || hip.consignor,
          session: fresh.session || hip.session,
          status: fresh.status || hip.status,
          price: fresh.price ?? hip.price,
          media: fresh.media ?? hip.media,
        }
      : hip;
  });
  const facets = useMemo(() => catalogFacets(hips), [hips]);
  const matched = filterCatalogHips(hips, filters);
  const shown = sortCatalogHips(filterCatalogHips(source, filters), sort);
  const pdf = catalogUrl && /\.pdf($|\?)/i.test(catalogUrl) ? catalogUrl : "";
  const filterCount = activeFilterCount(filters);
  const searching = Boolean(filters.q.trim() || filterCount || onlyStars);
  const filteredTotal = shown.length;
  const listTotal = searching || catalogComplete ? filteredTotal : Math.max(filteredTotal, listedCount ?? 0);
  const showingTotal = searching || catalogComplete ? filteredTotal : Math.max(filteredTotal, listTotal);
  const pageCount = catalogPageCount(Math.max(shown.length, showingTotal), pageSize);
  const currentPage = clampCatalogPage(page, pageCount);
  const pageRows = catalogPageSlice(shown, currentPage, pageSize);
  const nextBlocked = currentPage * pageSize >= shown.length && !catalogComplete && catalogHydrating;

  useEffect(() => {
    setPage(1);
  }, [filters, onlyStars, sort, pageSize, saleId]);

  useEffect(() => {
    if (catalogComplete || !onNeedCatalog) return;
    const needsAll = searching || onlyStars || sort !== "hip" || pageSize >= 1000 || filtersOpen;
    if (needsAll) {
      onNeedCatalog("all");
      return;
    }
    const need = currentPage * pageSize;
    if (need > hips.length) onNeedCatalog(need);
  }, [catalogComplete, currentPage, filtersOpen, hips.length, onNeedCatalog, onlyStars, pageSize, searching, sort]);

  function applyFilters(next: CatalogFilterState) {
    setFilters(next);
    if (next.q !== filters.q) onQueryChange?.(next.q);
  }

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

  useEffect(() => {
    const wanted = initialHipId.trim();
    if (!wanted || openedQueryHip.current === wanted) return;
    const hip = hips.find((row) => row.id === wanted);
    if (!hip) return;
    openedQueryHip.current = wanted;
    setOpen(hip);
    setFocusAnalyze(true);
  }, [hips, initialHipId]);

  useEffect(() => {
    if (!open || !focusAnalyze) return;
    const node = catalogRef.current?.querySelector(".lc-hip-analyze") ?? document.querySelector(".lc-hip-analyze");
    node?.scrollIntoView({ block: "center" });
    setFocusAnalyze(false);
  }, [focusAnalyze, open]);

  const coveringSire = (open ? coveringSireOf(open) : "") || textOf(openDetail?.in_foal_to);
  const originalPdf = textOf(open?.catalog_url) || textOf(openDetail?.source_url);
  const showAnalyze = Boolean(user) && ai?.live === true;

  async function buyPackAndOpen() {
    if (!open) return;
    setHipPayBusy(true);
    try {
      const { buyAppleProduct, usesApplePurchases } = await import("../../lib/appleIap");
      if (usesApplePurchases()) {
        await buyAppleProduct("hip_ai_pack10");
        await unlockHipAi(open.id, saleId);
        setHipOffer(null);
        await analyzeOpenHip();
        return;
      }
      const started = await startHipAiCheckout("pack");
      setHipCheckout({ publishableKey: started.publishableKey, clientSecret: started.clientSecret, stripeRef: started.paymentIntentId, label: "Pay for 10 hips", savedWhere: "wall" });
    } catch (reason) {
      setAnalysisError(reason instanceof Error ? reason.message : "The hip pack could not be bought.");
    } finally {
      setHipPayBusy(false);
    }
  }

  async function buyPassAndOpen() {
    if (!open) return;
    setHipPayBusy(true);
    try {
      const { buyAppleProduct, usesApplePurchases } = await import("../../lib/appleIap");
      if (usesApplePurchases()) {
        await buyAppleProduct("hip_ai_month");
        setHipOffer(null);
        await analyzeOpenHip();
        return;
      }
      const started = await startHipAiCheckout("month_pass");
      setHipCheckout({ publishableKey: started.publishableKey, clientSecret: started.clientSecret, stripeRef: started.paymentIntentId, label: "Pay for the monthly pass", savedWhere: "wall" });
    } catch (reason) {
      setAnalysisError(reason instanceof Error ? reason.message : "The sale pass could not be bought.");
    } finally {
      setHipPayBusy(false);
    }
  }

  async function approveSavedPack() {
    if (!open) return;
    setHipPayBusy(true);
    try {
      await approveHipAiPack();
      await unlockHipAi(open.id, saleId);
      setHipOffer(null);
      await analyzeOpenHip();
      setHipUndo(true);
    } catch (reason) {
      setAnalysisError(reason instanceof Error ? reason.message : "The saved card could not be charged.");
    } finally {
      setHipPayBusy(false);
    }
  }

  async function finishHipCheckout() {
    if (!open || !hipCheckout) return;
    await confirmHipAiCheckout(hipCheckout.stripeRef, hipCheckout.savedWhere);
    const paid = hipCheckout.label.startsWith("Pay");
    setHipCheckout(null);
    if (!paid) return;
    await unlockHipAi(open.id, saleId);
    setHipOffer(null);
    await analyzeOpenHip();
    setHipUndo(true);
  }

  async function saveHipCard(where: "after_third" | "near_end") {
    setHipPayBusy(true);
    try {
      const started = await startHipAiSetup(where);
      setHipCheckout({ publishableKey: started.publishableKey, clientSecret: started.clientSecret, stripeRef: started.setupIntentId, label: "Save card", savedWhere: where });
    } catch (reason) {
      setAnalysisError(reason instanceof Error ? reason.message : "The card could not be saved.");
    } finally {
      setHipPayBusy(false);
    }
  }

  async function analyzeOpenHip() {
    if (!open || analysisBusy) return;
    setAnalysisOpen(true);
    setAnalysisError("");
    setAnalysisPending("");
    setAnalysis(null);
    setHipOffer(null);
    setHipUndo(false);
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
      if (flags.hipAiPaywall) {
        const offer = await loadHipAiOffer(open.id, saleId);
        if (openIdRef.current !== hipId) return;
        setHipOffer(offer);
        if (offer.paywall && offer.balanceCents >= offer.priceCents) {
          await unlockHipAi(open.id, saleId);
          setHipUndo(true);
        } else if (offer.paywall) {
          setAnalysisBusy(false);
          return;
        }
      }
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
      }, {
        longWait: hipGemini,
        onUpdate: (partial) => {
          if (openIdRef.current !== hipId) return;
          setAnalysis(partial);
        },
      });
      if (openIdRef.current !== hipId) return;
      if (!next) setAnalysisPending("Stayblz AI returned no hip analysis. Nothing was added.");
      else {
        setAnalysis(next);
        ai?.noteUsage(next.usage);
        if (flags.hipAiPaywall) {
          const latest = await loadHipAiOffer(open.id, saleId).catch(() => null);
          if (latest && openIdRef.current === hipId) setHipOffer(latest);
        }
      }
    } catch (reason) {
      if (openIdRef.current !== hipId) return;
      if (paymentRequired(reason)) ai?.goToBilling();
      else if (isUnconfigured(reason)) setAnalysisPending(UNCONFIGURED_COPY);
      else if (isMissingRoute(reason)) setAnalysisPending(MISSING_WORKFLOW_COPY);
      else setAnalysisError(hipAnalysisWaitError(reason));
    } finally {
      if (openIdRef.current === hipId) setAnalysisBusy(false);
    }
  }

  function openFilters() {
    setFiltersOpen(true);
  }

  return (
    <section className={`${listReadable ? "lc is-list-readable" : "lc"}${readable && phone && open ? " is-detail-open" : ""}`} aria-label="Sale catalog" ref={catalogRef}>
      <div className="lc-layout">
        <div className="lc-main">
          {listReadable ? null : <p className="sl-kicker">Cataloged horses</p>}
          <CatalogToolbar
            query={filters.q}
            onQuery={(value) => applyFilters({ ...filters, q: value })}
            filterCount={filterCount}
            onOpenFilters={openFilters}
            shortlistOn={onlyStars}
            shortlistCount={picks.length}
            onShortlist={() => setOnlyStars((value) => !value)}
            sort={sort}
            onSort={setSort}
          />
          <CatalogFilterChips
            filters={filters}
            onChange={applyFilters}
            onClear={() => applyFilters(clearCatalogFilters(filters))}
          />
          {shown.length === 0 && onlyStars && <p className="auc-empty">Star a hip to keep it on your light shortlist for this sale.</p>}
          {!catalogComplete && catalogHydrating && hips.length > 0 && (
            <p className="lc-hydrate gx-glass" role="status">{catalogHydrateLabel(hips.length, listedCount)}</p>
          )}
          {!catalogComplete && !catalogHydrating && hips.length > 0 && currentPage * pageSize > shown.length && (
            <p className="lc-hydrate gx-glass" role="status">Loading more hips…</p>
          )}
          {shown.length > 0 && (
            <CatalogPagerBar
              showing={catalogShowingLabel(currentPage, pageSize, showingTotal || filteredTotal)}
              pageSize={pageSize}
              onPageSize={choosePageSize}
            />
          )}
          {shown.length === 0 && !onlyStars && hips.length > 0 && !catalogComplete && searching && (
            <p className="auc-empty" role="status">Still loading the rest of this catalog. No match in the hips loaded so far.</p>
          )}
          {shown.length === 0 && !onlyStars && hips.length > 0 && (catalogComplete || !searching) && (
            <p className="auc-empty">
              {filterCount ? "Nothing in this catalog matches that filter. Clear a filter chip to see the hips." : "No hips match that search."}
            </p>
          )}
          {shown.length === 0 && !onlyStars && hips.length === 0 && searching && catalogComplete && (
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
                const chips = [textOf(hip.sex), hip.foaling_year ? String(hip.foaling_year) : "", textOf(hip.color)].filter(Boolean);
                const on = starred.has(hip.id);
                return (
                  <li key={hip.id} className="lc-hip gx-glass">
                    <button type="button" className="lc-hip-main" onClick={() => { listScroll.current = window.scrollY; setOpen(hip); }}>
                      <span className="lc-hip-num">Hip {textOf(hip.hip) || "—"}</span>
                      <strong>{hipTitle(hip)}</strong>
                      <HorsePedigreeLine horse={hip} />
                      {listReadable ? (
                        <>
                          {chips.length ? (
                            <span className="lc-hip-chips">
                              {chips.map((chip) => <span key={chip}>{chip}</span>)}
                            </span>
                          ) : null}
                          <small className="lc-hip-consignor">{textOf(hip.consignor) || "Consignor not on file"}</small>
                        </>
                      ) : (
                        <>
                          {named && facts ? <small>{facts}</small> : null}
                          <small>{[textOf(hip.consignor) || "Consignor not on file", textOf(hip.session)].filter(Boolean).join(" · ")}</small>
                        </>
                      )}
                    </button>
                    <span className="lc-hip-actions">
                      <CatalogEntry
                        show={hip.catalog}
                        catalogPage={hip.catalogPage}
                        horse={{ name: textOf(hip.horse_name) || "Hip", sire: textOf(hip.sire), dam: textOf(hip.dam), year: hip.foaling_year, horseId: hip.horse_id || undefined }}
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
      </div>
      <CatalogFilterSheet
        open={filtersOpen}
        facets={facets}
        filters={filters}
        matchCount={matched.length}
        loading={!catalogComplete}
        onChange={applyFilters}
        onClose={() => setFiltersOpen(false)}
        readable={listReadable}
      />
      {open && readable && phone ? (
        <div className="lc-hip-page is-readable" role="dialog" aria-modal="true" aria-labelledby="lc-hip-title">
          <header className="sl-dialog-head lc-hip-head">
            <p className="sl-kicker" id="lc-hip-title">Hip Detail</p>
            <button type="button" className="sl-close" onClick={() => setOpen(null)}>Close</button>
          </header>
          <div className="lc-hip-page-body">
            <div className="lc-hip-split">
              <div className="lc-hip-info">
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
                    geminiUi={hipGemini}
                    onRetry={() => void analyzeOpenHip()}
                  />
                ) : null}
                {hipOffer && hipOffer.freeLeft > 0 && hipOffer.freeLeft <= 3 ? <p className="lc-hip-free-count">{freeLookLabel(hipOffer.freeLeft)}</p> : null}
                {hipOffer?.cardPrompt && analysis ? (
                  <HipAiCardPrompt busy={hipPayBusy} onSave={() => void saveHipCard(hipOffer.cardPrompt!)} onDismiss={() => void dismissHipAiCardPrompt(hipOffer.cardPrompt!)} />
                ) : null}
                {hipCheckout ? (
                  <HipAiCheckoutSheet
                    publishableKey={hipCheckout.publishableKey}
                    clientSecret={hipCheckout.clientSecret}
                    label={hipCheckout.label}
                    onPaid={() => void finishHipCheckout()}
                    onClose={() => setHipCheckout(null)}
                    onError={(message) => setAnalysisError(message)}
                  />
                ) : null}
                {hipOffer?.paywall && !analysis ? (
                  <HipAiPaywall
                    offer={hipOffer}
                    busy={hipPayBusy}
                    onBuyPack={() => void buyPackAndOpen()}
                    onBuyPass={() => void buyPassAndOpen()}
                    onApprove={() => void approveSavedPack()}
                  />
                ) : null}
                {hipUndo ? (
                  <p className="lc-hip-undo" role="status">Hip unlocked.</p>
                ) : null}
              </div>
              <CatalogPdfCard
                hipId={open.id}
                originalUrl={originalPdf}
                facts={[]}
                hideFacts
                hideOriginal
                fitPage
                onCatalogReady={onCatalogReady}
              />
            </div>
            <SalePhotos media={openMedia} />
          </div>
        </div>
      ) : null}
      {open && !(readable && phone) && createPortal(
        <div
          className={readable ? "sl-backdrop lc-hip-sheet gx-layer is-readable" : "sl-backdrop lc-hip-sheet gx-layer"}
          data-theme={document.querySelector(".gx-shell")?.getAttribute("data-theme") === "dark" ? "dark" : "light"}
          onMouseDown={() => setOpen(null)}
        >
          <div className="sl-dialog gx-glass" role="dialog" aria-modal="true" aria-labelledby="lc-hip-title" onMouseDown={(event) => event.stopPropagation()}>
            <header className="sl-dialog-head lc-hip-head">
              <p className="sl-kicker">Hip Detail</p>
              <button type="button" className="sl-close" onClick={() => setOpen(null)}>Close</button>
            </header>
            <div className="sl-dialog-body">
              {readable ? (
                <div className="lc-hip-split">
                  <div className="lc-hip-info">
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
                        geminiUi={hipGemini}
                        onRetry={() => void analyzeOpenHip()}
                      />
                    ) : null}
                    {hipOffer && hipOffer.freeLeft > 0 && hipOffer.freeLeft <= 3 ? <p className="lc-hip-free-count">{freeLookLabel(hipOffer.freeLeft)}</p> : null}
                    {hipOffer?.cardPrompt && analysis ? (
                      <HipAiCardPrompt busy={hipPayBusy} onSave={() => void saveHipCard(hipOffer.cardPrompt!)} onDismiss={() => void dismissHipAiCardPrompt(hipOffer.cardPrompt!)} />
                    ) : null}
                    {hipCheckout ? (
                      <HipAiCheckoutSheet publishableKey={hipCheckout.publishableKey} clientSecret={hipCheckout.clientSecret} label={hipCheckout.label} onPaid={() => void finishHipCheckout()} onClose={() => setHipCheckout(null)} onError={(message) => setAnalysisError(message)} />
                    ) : null}
                    {hipOffer?.paywall && !analysis ? (
                      <HipAiPaywall offer={hipOffer} busy={hipPayBusy} onBuyPack={() => void buyPackAndOpen()} onBuyPass={() => void buyPassAndOpen()} onApprove={() => void approveSavedPack()} />
                    ) : null}
                    {hipUndo ? (
                      <p className="lc-hip-undo" role="status">Hip unlocked.</p>
                    ) : null}
                  </div>
                  <CatalogPdfCard
                    hipId={open.id}
                    originalUrl={originalPdf}
                    facts={[]}
                    hideFacts
                    hideOriginal
                    fitPage
                    onCatalogReady={onCatalogReady}
                  />
                </div>
              ) : (
                <>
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
                      geminiUi={hipGemini}
                      onRetry={() => void analyzeOpenHip()}
                    />
                  ) : null}
                  {hipOffer && hipOffer.freeLeft > 0 && hipOffer.freeLeft <= 3 ? <p className="lc-hip-free-count">{freeLookLabel(hipOffer.freeLeft)}</p> : null}
                  {hipOffer?.cardPrompt && analysis ? (
                    <HipAiCardPrompt busy={hipPayBusy} onSave={() => void saveHipCard(hipOffer.cardPrompt!)} onDismiss={() => void dismissHipAiCardPrompt(hipOffer.cardPrompt!)} />
                  ) : null}
                  {hipCheckout ? (
                    <HipAiCheckoutSheet publishableKey={hipCheckout.publishableKey} clientSecret={hipCheckout.clientSecret} label={hipCheckout.label} onPaid={() => void finishHipCheckout()} onClose={() => setHipCheckout(null)} onError={(message) => setAnalysisError(message)} />
                  ) : null}
                  {hipOffer?.paywall && !analysis ? (
                    <HipAiPaywall offer={hipOffer} busy={hipPayBusy} onBuyPack={() => void buyPackAndOpen()} onBuyPass={() => void buyPassAndOpen()} onApprove={() => void approveSavedPack()} />
                  ) : null}
                  {hipUndo ? (
                    <p className="lc-hip-undo" role="status">Hip unlocked.</p>
                  ) : null}
                </>
              )}
              <SalePhotos media={openMedia} />
              {readable ? null : (
                <CatalogPdfCard
                  hipId={open.id}
                  originalUrl={originalPdf}
                  facts={[]}
                  hideFacts
                  hideOriginal
                  onCatalogReady={onCatalogReady}
                />
              )}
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
