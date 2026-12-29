import { Link } from "react-router-dom";
import { QB_IMPORT_PATH } from "./quickbooksImportPreview";

/** Compact Overview entry so the import is not buried in Setup checklist. */
export default function QuickbooksImportEntry() {
  return (
    <section className="bl-card gx-glass qb-import-entry" aria-labelledby="qb-import-entry-h">
      <h2 id="qb-import-entry-h">Coming from QuickBooks or Google Sheets?</h2>
      <p className="bl-muted">
        Bring open invoices over in one file move. Stayblz shows every invoice and warns if money would be left out. Nothing is
        saved until you confirm.
      </p>
      <Link className="btn btn-primary" to={QB_IMPORT_PATH}>
        Move invoices over
      </Link>
    </section>
  );
}
