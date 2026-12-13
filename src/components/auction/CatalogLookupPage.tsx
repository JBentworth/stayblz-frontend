import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useFeatures } from "../../features/flags";
import CatalogCheckout from "./CatalogCheckout";
import { SaleCatalogSheet } from "./SaleCatalogPage";
import {
  dollars,
  fetchCatalogHipPage,
  loadCatalogHip,
  settleCatalogHip,
  unlockCatalogHip,
  type CatalogSuggestion,
  type SaleCatalogPage,
  type UnlockQuote,
} from "./saleCatalog";
import "./saleCatalog.css";

type Phase = "preview" | "loading" | "authorizing" | "finding" | "ready" | "failed";

/** On-demand catalog page. Paywalled hips show a free preview until the page is purchased. */
export default function CatalogLookupPage() {
  const { hipId = "" } = useParams();
  const [search] = useSearchParams();
  const horseId = search.get("horse") || "";
  const flags = useFeatures();
  const [hip, setHip] = useState<CatalogSuggestion | null>(null);
  const [hipError, setHipError] = useState("");
  const [phase, setPhase] = useState<Phase>("loading");
  const [page, setPage] = useState<SaleCatalogPage | null>(null);
  const [failure, setFailure] = useState({ message: "", officialCatalogUrl: "", afterPay: false });
  const [quote, setQuote] = useState<UnlockQuote | null>(null);
  const [sheet, setSheet] = useState(false);
  const [payError, setPayError] = useState("");
  const [kept, setKept] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setHip(null);
    setHipError("");
    setPage(null);
    setQuote(null);
    setSheet(false);
    setKept(false);
    setFailure({ message: "", officialCatalogUrl: "", afterPay: false });
    loadCatalogHip(hipId, controller.signal)
      .then((preview) => {
        if (controller.signal.aborted) return;
        setHip(preview);
      })
      .catch((error) => {
        if (!controller.signal.aborted) setHipError(error instanceof Error ? error.message : "This catalog hip could not be loaded.");
      });
    return () => controller.abort();
  }, [hipId]);

  useEffect(() => {
    if (!flags.catalogLookup) return;
    if (hip === null && !hipError) return;
    const paywalled = flags.catalogPaywall && hip != null && !hip.purchased;
    if (paywalled) {
      setPhase("preview");
      return;
    }
    const controller = new AbortController();
    setPhase("loading");
    fetchCatalogHipPage(hipId, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        if (result.ok) {
          setPage(result.page);
          setKept(!!hip?.purchased);
          setPhase("ready");
        } else {
          setFailure({ message: result.message, officialCatalogUrl: result.officialCatalogUrl || hip?.officialCatalogUrl || "", afterPay: false });
          setPhase("failed");
        }
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        setFailure({ message: error instanceof Error ? error.message : "We couldn't open this catalog page.", officialCatalogUrl: hip?.officialCatalogUrl || "", afterPay: false });
        setPhase("failed");
      });
    return () => controller.abort();
  }, [flags.catalogLookup, flags.catalogPaywall, hip, hipError, hipId]);

  async function openSheet() {
    setPayError("");
    try {
      const next = await unlockCatalogHip(hipId);
      setQuote(next);
      setSheet(true);
    } catch (error) {
      setPayError(error instanceof Error ? error.message : "Stayblz could not start this unlock.");
    }
  }

  async function finishPaid() {
    setPhase("finding");
    setSheet(true);
    const result = await fetchCatalogHipPage(hipId);
    setSheet(false);
    if (result.ok) {
      setPage(result.page);
      setKept(true);
      setPhase("ready");
    } else {
      setFailure({ message: "No charge. Here's the official catalog.", officialCatalogUrl: result.officialCatalogUrl || hip?.officialCatalogUrl || "", afterPay: true });
      setPhase("failed");
    }
  }

  async function payMock() {
    setPhase("authorizing");
    setSheet(true);
    await settleCatalogHip(hipId);
    await finishPaid();
  }

  if (!flags.catalogLookup) {
    return (
      <div className="sc-page">
        <h1>Sale catalog</h1>
        <p>Catalog lookup isn't available on this account yet.</p>
        <Link className="sc-text-btn" to={horseId ? `/community/horses/${horseId}` : "/auctions"}>Back</Link>
      </div>
    );
  }

  const price = dollars(hip?.priceCents ?? quote?.priceCents ?? null, hip?.currency || quote?.currency);
  const back = horseId ? `/racing/horses/${horseId}` : "/auctions";

  return (
    <article className={`sc-page${phase === "failed" ? " is-stage" : ""}`}>
      {phase === "loading" && (
        <section className="sc-lookup gx-glass" aria-live="polite">
          <p className="sc-lookup-status" role="status">Finding catalog page…</p>
          {hip && <PreviewFacts hip={hip} />}
        </section>
      )}

      {phase === "preview" && hip && (
        <section className="sc-lookup gx-glass" aria-labelledby="sc-lookup-title">
          <h1 id="sc-lookup-title">Sale catalog</h1>
          <PreviewFacts hip={hip} />
          {hip.officialCatalogUrl && (
            <a className="sc-official" href={hip.officialCatalogUrl} target="_blank" rel="noreferrer">Official catalog</a>
          )}
          <button type="button" className="sc-tap" onClick={() => void openSheet()}>
            Unlock catalog page{price ? ` · ${price}` : ""}
          </button>
          <p className="sc-pay-note">You're only charged if the page is found.</p>
          {payError && <p className="form-error" role="alert">{payError}</p>}
        </section>
      )}

      {phase === "preview" && !hip && (
        <section className="sc-lookup gx-glass" role="alert">
          <h1>Sale catalog</h1>
          <p>{hipError || "We couldn't open this catalog page."}</p>
          <Link className="sc-text-btn" to={back}>Back</Link>
        </section>
      )}

      {(phase === "authorizing" || phase === "finding") && !sheet && (
        <section className="sc-lookup gx-glass" aria-live="polite">
          <p className="sc-lookup-status" role="status">{phase === "authorizing" ? "Authorizing…" : "Finding catalog page…"}</p>
        </section>
      )}

      {phase === "failed" && (
        <section className="sc-lookup gx-glass" role="alert">
          <h1>We couldn't open this catalog page</h1>
          <p>{failure.afterPay ? "No charge. Here's the official catalog." : (failure.message || "The official catalog is still available.")}</p>
          {(failure.officialCatalogUrl || hip?.officialCatalogUrl) && (
            <a className="sc-tap is-quiet" href={failure.officialCatalogUrl || hip?.officialCatalogUrl} target="_blank" rel="noreferrer">Official catalog</a>
          )}
          <Link className="sc-text-btn" to={back}>Back</Link>
        </section>
      )}

      {phase === "ready" && page && (
        <>
          {kept && (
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

function PreviewFacts({ hip }: { hip: CatalogSuggestion }) {
  return (
    <div className="sc-preview-facts">
      <p>{hip.saleName}</p>
      <p><strong>Hip {hip.hip}</strong></p>
      <p>{hip.sire} × {hip.dam}</p>
      {hip.year && <p>{hip.year}</p>}
    </div>
  );
}
