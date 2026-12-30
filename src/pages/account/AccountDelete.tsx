import { Navigate } from "react-router-dom";
import { useFeatureGate } from "../../features/flags";
import AccountHeader from "./AccountNav";
import DeleteAccount from "./DeleteAccount";

/** Dedicated account-settings page for signed-in deletion. Hidden when the flag is off. */
export default function AccountDelete() {
  const { flags, settled } = useFeatureGate();
  if (!settled) {
    return (
      <>
        <AccountHeader title="Delete account" intro="Close this Stayblz account. Review what is deleted and kept, then confirm." />
        <p>Loading account deletion…</p>
      </>
    );
  }
  if (!flags.accountDeletion) return <Navigate to="/delete-account" replace />;
  return (
    <>
      <AccountHeader title="Delete account" intro="Close this Stayblz account. Review what is deleted and kept, then confirm." />
      <div className="acct-sections">
        <DeleteAccount />
      </div>
    </>
  );
}
