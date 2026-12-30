import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useFeatures } from "../features/flags";
import { loadHorseCatalogPage, saveHorseCatalogPage } from "./api";
import HorseCatalogPageModal from "./HorseCatalogPageModal";
import type { HorseCatalogPage } from "./model";
import "./catalog-page.css";

export default function HorseCatalogPageButton({
  horseId,
  signedIn = true,
  signInTo,
  className = "",
}: {
  horseId: string;
  signedIn?: boolean;
  signInTo?: string;
  className?: string;
}) {
  const flags = useFeatures();
  const catalogOn = flags.catalogAnyHorse;
  const [exists, setExists] = useState(false);
  const [page, setPage] = useState<HorseCatalogPage | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!catalogOn || !signedIn || !horseId) return;
    const controller = new AbortController();
    setExists(false);
    setPage(null);
    setError("");
    loadHorseCatalogPage(horseId, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setExists(result.exists);
        setPage(result.page);
      })
      .catch(() => {
        if (!controller.signal.aborted) setExists(false);
      });
    return () => controller.abort();
  }, [catalogOn, horseId, signedIn]);

  if (!catalogOn) return null;

  async function openPage() {
    if (busy) return;
    setError("");
    if (page) {
      setOpen(true);
      return;
    }
    setBusy(true);
    try {
      if (exists) {
        const latest = await loadHorseCatalogPage(horseId);
        if (latest.page) {
          setPage(latest.page);
          setExists(true);
          setOpen(true);
          return;
        }
      }
      const saved = await saveHorseCatalogPage(horseId);
      setPage(saved);
      setExists(true);
      setOpen(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The catalog page could not be opened.");
    } finally {
      setBusy(false);
    }
  }

  const label = exists ? "Catalog Page, on file" : "Catalog Page";
  const classes = `hcp-launch${exists ? " is-on-file" : ""}${className ? ` ${className}` : ""}`;

  if (!signedIn) {
    return (
      <Link className={classes} to={signInTo || "/login"}>
        Catalog Page
      </Link>
    );
  }

  return (
    <span className="hcp-launch-wrap">
      <button type="button" className={classes} onClick={() => void openPage()} disabled={busy} aria-label={label}>
        <span>Catalog Page</span>
        {exists ? <span className="hcp-on-file" title="On file" aria-hidden="true" /> : null}
      </button>
      {busy ? <span className="hcp-launch-status" role="status">Preparing catalog page…</span> : null}
      {error ? <span className="hcp-launch-error" role="alert">{error}</span> : null}
      {open && page ? (
        <HorseCatalogPageModal
          horseId={horseId}
          page={page}
          onClose={() => setOpen(false)}
          onPage={(next) => {
            setPage(next);
            setExists(true);
          }}
        />
      ) : null}
    </span>
  );
}
