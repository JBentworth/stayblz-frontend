import { Link } from "react-router-dom";
import { api } from "../../api";
import LoadNotice from "../load/LoadNotice";
import { useTimedLoad } from "../load/useTimedLoad";
import { useSilentRetry } from "../load/useSilentRetry";
import { OverviewSection } from "./RacingSections";

type AccountSummary = { following: number; notes: number; conversations: number };

export default function MyRacingPanel({ number, compact = false }: { number: string; compact?: boolean }) {
  const load = useTimedLoad("overview-account", async (signal) => {
    const found = await api.get<AccountSummary>("/api/my-racing/summary", { signal, timeoutMs: 8_000 });
    if (!found || !["following", "notes", "conversations"].every((key) => typeof found[key as keyof AccountSummary] === "number")) {
      throw new Error("Your account summary couldn't be loaded.");
    }
    return found;
  }, []);
  const data = load.data;
  useSilentRetry(compact && !!load.error && !data, load.retry);
  if (compact && !data) return null;
  return (
    <OverviewSection
      id="my-racing"
      number={number}
      title="My account"
      subtitle="Saved horses, notes and messages"
      link="/my-racing"
    >
      {compact ? null : <LoadNotice loading={load.loading} error={load.error} hasData={!!data} loadingText="Loading your account…" onRetry={load.retry} />}
      {data && <div className="ov-personal-grid">
        {[
          [
            "Virtual Stayblz",
            data?.following,
            "/my-racing",
            "Horses, families & people",
          ],
          [
            "My notes",
            data?.notes,
            "/my-racing?tab=notes",
            "Notes only you can see",
          ],
          [
            "Messages",
            data?.conversations,
            "/messages",
            "Private conversations",
          ],
        ].map(([label, count, path, detail]) => (
          <Link key={label} to={String(path)}>
            <span>{label} ↗</span>
            <strong>{typeof count === "number" ? count : "–"}</strong>
            <small>{detail}</small>
          </Link>
        ))}
      </div>}
      {compact ? null : (
      <p className="ov-footnote">
        Your saved items are linked to your account. You do not need to join a stable.
      </p>
      )}
    </OverviewSection>
  );
}
