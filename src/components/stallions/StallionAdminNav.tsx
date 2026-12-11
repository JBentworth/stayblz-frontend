import { NavLink } from "react-router-dom";

const LINKS = [
  { to: "/stallions/admin/unclaimed", label: "Unclaimed listings" },
  { to: "/stallions/admin/claims", label: "Claims" },
  { to: "/stallions/admin/import", label: "Import" },
];

/** The three admin tools for unclaimed stallions. The route already checks the role. */
export default function StallionAdminNav() {
  return (
    <nav className="st-subnav" aria-label="Stallion admin">
      {LINKS.map((link) => (
        <NavLink key={link.to} to={link.to} end>
          {link.label}
        </NavLink>
      ))}
    </nav>
  );
}
