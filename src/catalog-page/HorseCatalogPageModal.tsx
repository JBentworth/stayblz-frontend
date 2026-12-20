import { useState } from "react";
import Modal from "../components/Modal";
import DialogHead from "../components/ui/DialogHead";
import { StayblzCatalogSheet } from "../components/auction/StayblzCatalogView";
import "../components/auction/saleCatalog.css";
import { saveHorseCatalogPage } from "./api";
import type { HorseCatalogPage } from "./model";
import "./catalog-page.css";

export default function HorseCatalogPageModal({
  horseId,
  page,
  onClose,
  onPage,
}: {
  horseId: string;
  page: HorseCatalogPage;
  onClose: () => void;
  onPage: (page: HorseCatalogPage) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function refresh() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const next = await saveHorseCatalogPage(horseId, { refresh: true });
      onPage(next);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The catalog page could not be refreshed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal onClose={onClose} label={`${page.name || "Horse"} catalog page`} className="gx-layer hcp-modal">
      <DialogHead kicker="Stayblz catalog" title="Catalog Page" onClose={onClose} />
      <div className="hcp-toolbar">
        <button type="button" className="hcp-btn hcp-btn-primary" onClick={() => window.print()}>
          Print / Save PDF
        </button>
        {page.officialPdfUrl ? (
          <a className="hcp-btn" href={page.officialPdfUrl} target="_blank" rel="noopener noreferrer">
            Open Official Sale PDF
          </a>
        ) : null}
        <button type="button" className="hcp-btn" onClick={() => void refresh()} disabled={busy}>
          {busy ? "Refreshing…" : "Refresh data"}
        </button>
      </div>
      {error ? <p className="hcp-error" role="alert">{error}</p> : null}
      <div className="hcp-stage">
        {page.built ? <StayblzCatalogSheet built={page.built} links={false} bookLine bookSheet /> : null}
      </div>
    </Modal>
  );
}
