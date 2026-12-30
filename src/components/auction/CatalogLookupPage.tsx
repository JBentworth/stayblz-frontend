import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import StayblzBriefLoader from "../../ai/StayblzBriefLoader";
import { useAuth } from "../../auth";
import { catalogScreensOn, useFeatureGate } from "../../features/flags";
import CatalogCheckout from "./CatalogCheckout";
import { CatalogGiveUp, CatalogWait } from "./CatalogStatus";
import { SaleCatalogSheet } from "./SaleCatalogPage";
import { StayblzCatalogSheet } from "./StayblzCatalogView";
import {
  dollars,
  fetchCatalogHipPage,
  loadCatalogHip,
  settleCatalogHip,
  startCatalogUnlock,
  type CatalogSuggestion,
  type SaleCatalogPage,
  type StayblzBuiltPage,
  type UnlockQuote,
} from "./saleCatalog";
import "./saleCatalog.css";
import "../../ai/ai.css";
import HorsePedigreeLine from "../../horses/HorsePedigreeLine";

type Phase = "preview" | "loading" | "building" | "authorizing" | "finding" | "ready" | "failed";

/** On-demand catalog page. Free or owned pages open at once. Chargeable pages show a purchase card. */
export default function CatalogLookupPage() {
  const { hipId = "" } = useParams();
  const { user } = useAuth();
  const { flags, ready, failed, retry } = useFeatureGate();
  const [hip, setHip] = useState<CatalogSuggestion | null>(null);
  const [hipError, setHipError] = useState("");
  const [phase, setPhase] = useState<Phase>("loading");
  const [page, setPage] = useState<SaleCatalogPage | null>(null);
  const [built, setBuilt] = useState<StayblzBuiltPage | null>(null);
  const [failure, setFailure] = useState({ message: "", afterPay: false, withheld: false, officialUrl: "" });
  const [quote, setQuote] = useState<UnlockQuote | null>(null);
  const [sheet, setSheet] = useState(false);
  const [payError, setPayError] = useState("");
  const [kept, setKept] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [waited, setWaited] = useState<"" | "short" | "long">("");
  const [priceCents, setPriceCents] = useState<number | null>(null);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    if (!catalogScreensOn(flags)) return;
    const controller = new AbortController();
    setHip(null);
    setHipError("");
    setPage(null);
    setBuilt(null);
    setQuote(null);
    setSheet(false);
    setKept(false);
    setPayError("");
    setPriceCents(null);
    setFailure({ message: "", afterPay: false, withheld: false, officialUrl: "" });
    loadCatalogHip(hipId, controller.signal)
      .then((preview) => {
        if (controller.signal.aborted) return;
        if (preview) {
          setHip(preview);
          if (preview.purchased) setKept(true);
          if (preview.priceCents != null) setPriceCents(preview.priceCents);
        } else setHipError("This catalog hip could not be loaded.");
      })
      .catch((error) => {
        if (!controller.signal.aborted) setHipError(error instanceof Error ? error.message : "This catalog hip could not be loaded.");
      });
    return () => controller.abort();
  }, [flags.catalogLookup, flags.catalogAnyHorse, hipId]);

  useEffect(() => {
    if (!ready || failed || !catalogScreensOn(flags)) return;
    const controller = new AbortController();
    let stopped = false;
    let short = 0;
    let long = 0;
    const start = window.setTimeout(() => {
      if (stopped) return;
      setPhase("loading");
      setWaited("");
      short = window.setTimeout(() => setWaited("short"), 8000);
      long = window.setTimeout(() => setWaited("long"), 12_000);
      void (async () => {
        try {
          for (;;) {
            const result = await fetchCatalogHipPage(hipId, controller.signal);
            if (stopped || controller.signal.aborted) return;
            if (result.ok) {
              setPage(result.page);
              setBuilt(result.built);
              setKept(!!hip?.purchased);
              setPhase("ready");
              return;
            }
            if (result.preview) {
              if (result.priceCents != null) setPriceCents(result.priceCents);
              setPhase("preview");
              return;
            }
            if (result.pending) {
              setPhase("building");
              await new Promise((resolve) => window.setTimeout(resolve, result.waitMs ?? 1500));
              continue;
            }
            setFailure({
              message: result.message,
              afterPay: false,
              withheld: !!result.withheld,
              officialUrl: result.officialUrl || "",
            });
            setPhase("failed");
            return;
          }
        } catch (error) {
          if (stopped || controller.signal.aborted) return;
          setFailure({ message: error instanceof Error ? error.message : "We couldn't open this catalog page.", afterPay: false, withheld: false, officialUrl: "" });
          setPhase("failed");
        }
      })();
    }, 0);
    return () => {
      stopped = true;
      window.clearTimeout(start);
      window.clearTimeout(short);
      window.clearTimeout(long);
      controller.abort();
    };
  }, [ready, failed, flags.catalogLookup, flags.catalogAnyHorse, hipId, attempt]);

  async function openPage() {
    const result = await fetchCatalogHipPage(hipId);
    if (result.ok) {
      setPage(result.page);
      setBuilt(result.built);
      setPhase("ready");
      return true;
    }
    return false;
  }

  async function openSheet() {
    setPayError("");
    if (!user) return;
    setStarting(true);
    try {
      const { buyAppleProduct, usesApplePurchases } = await import("../../lib/appleIap");
      if (usesApplePurchases()) {
        await buyAppleProduct("catalog_page", hipId);
        await finishPaid();
        return;
      }
      const started = await startCatalogUnlock(hipId);
      if (started.kind === "page") {
        const opened = await openPage();
        if (!opened) setAttempt((n) => n + 1);
        return;
      }
      setQuote(started.quote);
      setPriceCents(started.quote.priceCents);
      setSheet(true);
    } catch (error) {
      setPayError(error instanceof Error ? error.message : "Checkout could not start. You were not charged. Try again.");
    } finally {
      setStarting(false);
    }
  }

  async function finishPaid() {
    setPhase("finding");
    setWaited("");
    setSheet(true);
    await settleCatalogHip(hipId);
    const result = await fetchCatalogHipPage(hipId);
    setSheet(false);
    if (result.ok) {
      setPage(result.page);
      setBuilt(result.built);
      setKept(true);
      setPhase("ready");
    } else if (result.pending) {
      setPhase("building");
      setAttempt((n) => n + 1);
    } else if (result.preview) {
      setPhase("preview");
      setPayError("The payment did not finish. You were not charged. Try again.");
    } else {
      setFailure({ message: "No charge. This catalog page didn't open.", afterPay: true, withheld: false, officialUrl: "" });
      setPhase("failed");
    }
  }

  async function payMock() {
    setPhase("authorizing");
    setSheet(true);
    await settleCatalogHip(hipId);
    await finishPaid();
  }

  if (!ready) {
    return (
      <div className="sc-page">
        <CatalogWait detail="Opening this catalog page." />
      </div>
    );
  }

  if (failed) {
    return (
      <div className="sc-page">
        <CatalogGiveUp message="Stayblz couldn't check catalog pages. This usually clears when you try again." onRetry={retry} />
      </div>
    );
  }

  if (!catalogScreensOn(flags)) {
    return (
      <div className="sc-page">
        <h1>Sale catalog</h1>
        <p>Catalog lookup isn't available on this account yet.</p>
      </div>
    );
  }

  const price = dollars(priceCents ?? hip?.priceCents ?? quote?.priceCents ?? null, hip?.currency || quote?.currency);
  const unlockLabel = price ? `Unlock for ${price}` : "Unlock this catalog page";
  const here = `/auction/catalog/hip/${encodeURIComponent(hipId)}`;

  return (
    <article className={`sc-page${phase === "failed" ? " is-stage" : ""}`}>
      <p className="sc-back"><Link to="/auctions">All auctions</Link></p>
      {phase === "loading" && waited !== "long" && (
        <>
          <CatalogWait slow={waited === "short"} />
          {hip && (
            <section className="sc-lookup gx-glass">
              <PreviewFacts hip={hip} />
            </section>
          )}
        </>
      )}

      {phase === "preview" && hip && (
        <section className="sc-lookup sc-buy gx-glass" aria-labelledby="sc-lookup-title">
          <p className="sc-kicker">Sale catalog</p>
          <h1 id="sc-lookup-title">Buy this catalog page</h1>
          <PreviewFacts hip={hip} />
          <p className="sc-buy-copy">
            The official sale catalog page for this hip: the pedigree page, consignor, and sale results if they are on file.
          </p>
          {price ? <p className="sc-buy-price">{price}</p> : null}
          {starting ? <StayblzBriefLoader compact compactLabel="Opening checkout…" /> : null}
          {!user ? (
            <Link className="sc-tap" to="/login" state={{ destination: here }}>
              Sign in to unlock{price ? ` for ${price}` : ""}
            </Link>
          ) : (
            <button type="button" className="sc-tap" disabled={starting} onClick={() => void openSheet()}>
              {payError ? "Try again" : unlockLabel}
            </button>
          )}
          <p className="sc-pay-note">Only charged if the page is found.</p>
          {payError && (
            <div className="sc-notice" role="status">
              <p>{payError}</p>
            </div>
          )}
        </section>
      )}

      {phase === "preview" && !hip && !hipError && <CatalogWait detail="Opening this catalog page." />}

      {phase === "preview" && !hip && hipError && (
        <section className="sc-lookup gx-glass" role="status">
          <h1>Sale catalog</h1>
          <p>{hipError}</p>
          <button type="button" className="sc-tap" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
        </section>
      )}

      {(phase === "authorizing" || phase === "finding") && !sheet && waited !== "long" && (
        <section className="sc-lookup gx-glass" aria-live="polite">
          <p className="sc-lookup-status" role="status">{phase === "authorizing" ? "Authorizing…" : "Finding catalog page…"}</p>
          {phase === "finding" && <p>{waited === "short" ? "This is taking longer than usual." : "This usually takes a few seconds."}</p>}
        </section>
      )}

      {phase === "building" && (
        <section className="sc-lookup gx-glass" aria-live="polite">
          <p className="sc-lookup-status" role="status">Building catalog page…</p>
          <p>Stayblz is writing this page from the catalog. This usually takes a few seconds.</p>
        </section>
      )}

      {waited === "long" && (phase === "loading" || phase === "finding") && (
        <CatalogGiveUp message="This catalog page is taking too long to open." officialUrl={hip?.officialCatalogUrl || ""} onRetry={() => setAttempt((n) => n + 1)} />
      )}

      {phase === "failed" && failure.withheld && <HipOnFile hip={hip} onRetry={() => setAttempt((n) => n + 1)} />}

      {phase === "failed" && !failure.withheld && (
        <CatalogGiveUp message={failure.message || "This catalog page didn't open."} officialUrl={failure.officialUrl || hip?.officialCatalogUrl || ""} onRetry={() => setAttempt((n) => n + 1)} />
      )}

      {phase === "ready" && built && <StayblzCatalogSheet built={built} sire={hip?.sire || ""} dam={hip?.dam || ""} />}

      {phase === "ready" && page && (
        <>
          {kept && flags.catalogPaywall && (
            <section className="sc-kept gx-glass" aria-label="My purchases">
              <h2>My purchases</h2>
              <p>Yours to keep. {page.saleName} · Hip {page.hip}</p>
            </section>
          )}
          <SaleCatalogSheet page={page} example={false} onShare={() => undefined} />
        </>
      )}

      {sheet && quote && (
        <CatalogCheckout
          quote={quote}
          phase={phase === "authorizing" ? "authorizing" : phase === "finding" ? "finding" : "ready"}
          onAuthorizing={() => setPhase("authorizing")}
          onPay={() => void payMock()}
          onPaid={() => void finishPaid()}
          onError={(message) => {
            setPayError(message);
            setPhase("preview");
            setSheet(false);
          }}
          onClose={() => {
            setSheet(false);
            if (phase === "authorizing" || phase === "finding") setPhase("preview");
          }}
        />
      )}
    </article>
  );
}

function HipOnFile({ hip, onRetry }: { hip: CatalogSuggestion | null; onRetry: () => void }) {
  const title = hip?.horseName || (hip?.hip && hip.hip !== "—" ? `Hip ${hip.hip}` : "Catalog page");
  const where = [hip?.saleName, hip?.year].filter(Boolean).join(" · ");
  return (
    <section className="sc-frame gx-glass" aria-labelledby="sc-hip-on-file">
      <div className="sc-paper">
        <header className="sc-id">
          <h1 id="sc-hip-on-file">{title}</h1>
        </header>
        {hip ? <HorsePedigreeLine horse={hip} wrap /> : null}
        {hip?.hip && hip.hip !== "—" ? <p><strong>Hip {hip.hip}</strong></p> : null}
        {where ? <p>{where}</p> : null}
        {!hip && <p>This catalog page is not on file yet.</p>}
        {hip?.officialCatalogUrl ? (
          <p><a className="sc-hit" href={hip.officialCatalogUrl} target="_blank" rel="noreferrer">Official catalog</a></p>
        ) : null}
        <button type="button" className="sc-tap" onClick={onRetry}>Try again</button>
      </div>
    </section>
  );
}

function PreviewFacts({ hip }: { hip: CatalogSuggestion }) {
  return (
    <div className="sc-preview-facts">
      <p>{hip.saleName}</p>
      <p><strong>Hip {hip.hip}</strong></p>
      <HorsePedigreeLine horse={hip} />
      {hip.year && <p>{hip.year}</p>}
    </div>
  );
}
