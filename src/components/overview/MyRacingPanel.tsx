import { Link } from "react-router-dom";
import { api } from "../../api";
import LoadNotice from "../load/LoadNotice";
import { useTimedLoad } from "../load/useTimedLoad";

type AccountSummary = { following: number; notes: number; conversations: number };

/** Overview's "My account" section body: counts of what this person keeps. The
 *  numbered glass heading around it comes from the Overview page itself. */
export default function MyRacingPanel() {
  const load = useTimedLoad("overview-account", async (signal) => {
    const found = await api.get<AccountSummary>("/api/my-racing/summary", { signal, timeoutMs: 8_000, background: true });
    if (!found || !["following", "notes", "conversations"].every((key) => typeof found[key as keyof AccountSummary] === "number")) {
      throw new Error("Your account summary couldn't be loaded.");
    }
    return found;
  }, []);
  const data = load.data;
  const tiles: [string, number | undefined, string, string][] = [
    ["Virtual Stayblz", data?.following, "/my-racing", "Horses, families & people"],
    ["My notes", data?.notes, "/my-racing?tab=notes", "Notes only you can see"],
    ["Messages", data?.conversations, "/messages", "Private conversations"],
  ];
  return (
    <>
      <LoadNotice loading={load.loading} error={load.error} hasData={!!data} loadingText="Loading your account…" onRetry={load.retry} />
      {data && (
        <div className="gd-account-grid">
          {tiles.map(([label, count, path, detail]) => (
            <Link key={label} className="gd-account-tile" to={path}>
              <span className="gd-account-label">{label}</span>
              <strong>{typeof count === "number" ? count : "–"}</strong>
              <small>{detail}</small>
            </Link>
          ))}
        </div>
      )}
      <p className="gd-footnote">Your saved items are linked to your account. You do not need to join a stable.</p>
    </>
  );
}
