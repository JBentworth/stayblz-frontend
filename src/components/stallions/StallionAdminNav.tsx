import { NavLink } from "react-router-dom";
import { useFeatures } from "../../features/flags";

const LINKS = [
  { to: "/stallions/admin/unclaimed", label: "Unclaimed listings" },
  { to: "/stallions/admin/claims", label: "Claims" },
  { to: "/stallions/admin/import", label: "Import" },
  { to: "/stallions/admin/breeding-reports", label: "Breeding reports", flag: true },
];

/** Admin tools for unclaimed stallions and breeding-report agents. The route already checks the role. */
export default function StallionAdminNav() {
  const flags = useFeatures();
  const links = LINKS.filter((link) => !link.flag || flags.stallionBreedingReport);
  return (
    <nav className="st-subnav" aria-label="Stallion admin">
      {links.map((link) => (
        <NavLink key={link.to} to={link.to} end>
          {link.label}
        </NavLink>
      ))}
    </nav>
  );
}
