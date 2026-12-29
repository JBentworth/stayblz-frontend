import { Link } from "react-router-dom";
import { useFeatures } from "../../../features/flags";
import { QB_IMPORT_PATH } from "./quickbooksImportPreview";

/** Empty Invoices and Clients states point here so a trainer can find the one-time file move. */
export default function QuickbooksImportLink({ label = "Bring invoices over from QuickBooks or Google Sheets" }: { label?: string }) {
  const flags = useFeatures();
  if (!flags.quickbooksImport) return null;
  return (
    <Link className="btn btn-quiet" to={QB_IMPORT_PATH}>
      {label}
    </Link>
  );
}
