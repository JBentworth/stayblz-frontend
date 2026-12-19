import { Link } from "react-router-dom";
import { useFeatures } from "../../features/flags";

export default function BreedingPeek() {
  const flags = useFeatures();
  const links = [
    { to: "/stallions", label: "Stallions", show: true },
    { to: "/account/horses", label: "My horses", show: true },
    { to: "/account/horses", label: "Registry papers on file", show: flags.registryFilings || flags.filingWizard || flags.registryDocumentCenter },
    { to: "/nominations?tab=shop", label: "Nominations shop", show: flags.nominationsCalendar },
  ].filter((item) => item.show);

  return (
    <div className="gd-empty gd-breed-peek">
      <p>Stallion pages, mare records, and registry filings stay on their own screens. Nothing is invented here when a list is empty.</p>
      <div className="gd-yh-empty-links">
        {links.map((item) => (
          <Link key={item.label} className="gd-btn" to={item.to}>
            {item.label}
          </Link>
        ))}
      </div>
    </div>
  );
}
