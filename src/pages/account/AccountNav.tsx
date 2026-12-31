import { Link } from "react-router-dom";
import SectionNav from "../../components/SectionNav";
import { useAuth } from "../../auth";
import { roleLabel } from "../../components/account/roles";
import { useFeatures } from "../../features/flags";
import "../../components/account/account.css";

const links = [
  { to: "/account", label: "Profile" },
  { to: "/account/horses", label: "My horses" },
  { to: "/account/security", label: "Security" },
  { to: "/account/notifications", label: "Notifications" },
  { to: "/account/preferences", label: "Preferences" },
  { to: "/account/payment", label: "Payment method" },
];

/** Shared heading and section bar for the three account pages. */
export default function AccountHeader({ title, intro }: { title: string; intro: string }) {
  const { user } = useAuth();
  const flags = useFeatures();
  const stallRentals = flags.stallRentals;
  const deleteTo = flags.accountDeletion ? "/account/delete" : "/delete-account";
  return (
    <>
      <header className="page-head">
        <div className="eyebrow">Your account</div>
        <h1>{title}</h1>
        <p className="sub">
          {user?.email} {user?.emailVerified ? "· Email verified" : ""}{" "}
          <span className="acct-badge">{roleLabel(user?.platformRole ?? user?.role)} account</span>
        </p>
        <p className="sub">{intro}</p>
      </header>
      <SectionNav label="Account sections" links={links} />
      <p className="acct-related">
        <Link to="/billing">Billing</Link>
        {stallRentals && <Link to="/stall-rentals">Stall rentals</Link>}
        <Link to="/updates">Updates</Link>
        <Link to="/faq">Help &amp; FAQ</Link>
        <Link to="/support">Support</Link>
        <Link to="/terms">Terms of Service</Link>
        <Link to="/privacy">Privacy Notice</Link>
        <Link to={deleteTo}>Delete account</Link>
      </p>
    </>
  );
}
