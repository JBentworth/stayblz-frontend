import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import AuthLayout from "../components/auth/AuthLayout";
import { ApiError, api } from "../api";
import { formFav, type IndexCode, type Overview, type OverviewRace } from "../components/stayblz-data/formfavApi";
import { virtualApi, type AddInput } from "../components/virtual/api";
import { noteFollow } from "../alerts/alertContract";
import { fetchInvitePreview, storedJoinRef } from "../invite/memberInvite";
import { useAuth } from "../auth";
import { isRacingFanRole, loadStoredPersona } from "../onboarding/racingFan";
import { paperTicketCoachOpen } from "../paper-tickets/access";
import { useFeatures } from "../features/flags";
import "../invite/invite.css";
import "../onboarding/racing-fan.css";

const personal = virtualApi(api, "/api/my-racing/virtual");
const MAX_PICKS = 3;

type Pick =
  | { key: string; kind: "inviter"; name: string; detail: string; input: AddInput }
  | { key: string; kind: "today"; name: string; detail: string; input: AddInput };

function whereOf(race: OverviewRace) {
  if (race.raceNumber === null) return null;
  return { date: race.date, code: race.code, tz: race.timezone, track: race.slug, race: race.raceNumber, country: race.country };
}

function todaysRace(data: Overview): OverviewRace | null {
  const upcoming = [...(data.stakes?.upcoming ?? []), ...(data.upcoming ?? [])];
  return upcoming.find((race) => race.date === data.today && race.raceNumber !== null) ?? null;
}

/** Today's runners (or in-form horses) from the live race index. Names come only from that response. */
async function todaysHorses(signal: AbortSignal): Promise<{ picks: Pick[]; tracks: string[] }> {
  const overview = await formFav.overview({}, signal);
  const tracks = (overview.tracks ?? []).map((track) => track.name || track.slug).filter(Boolean).slice(0, 8);
  const race = todaysRace(overview);
  const where = race ? whereOf(race) : null;
  let picks: Pick[] = [];
  if (where && race) {
    try {
      const detail = await formFav.race(where);
      const track = detail.form?.track || race.track || "";
      picks = (detail.form?.runners ?? [])
        .filter((runner) => runner.name && !runner.scratched)
        .map((runner) => {
          const name = runner.name!.trim();
          return {
            key: `today|${race.code}|${name.toLowerCase()}`,
            kind: "today" as const,
            name,
            detail: [track, race.raceNumber ? `Race ${race.raceNumber}` : null].filter(Boolean).join(" · "),
            input: { source: "formfav", formfavName: name, formfavCode: race.code } as AddInput,
          };
        });
    } catch {
      picks = [];
    }
  }
  if (!picks.length) {
    picks = (overview.inForm ?? []).map((horse) => ({
      key: `today|${horse.code}|${horse.name.toLowerCase()}`,
      kind: "today" as const,
      name: horse.name,
      detail: [horse.trainer, "In form"].filter(Boolean).join(" · "),
      input: { source: "formfav", formfavName: horse.name, formfavCode: horse.code as IndexCode } as AddInput,
    }));
  }
  const seen = new Set<string>();
  picks = picks.filter((pick) => {
    if (!pick.name || seen.has(pick.key)) return false;
    seen.add(pick.key);
    return true;
  });
  return { picks: picks.slice(0, 9), tracks };
}

/**
 * /join/start: the 60-second hook right after a member joins from /join.
 * Pick up to 3 horses to follow (the inviter's horses and today's runners), or skip. Always skippable.
 */
export default function JoinStart() {
  const { user } = useAuth();
  const flags = useFeatures();
  const [racingFan, setRacingFan] = useState(isRacingFanRole(user?.profile?.racingRole));
  const [picks, setPicks] = useState<Pick[] | null>(null);
  const [tracks, setTracks] = useState<string[]>([]);
  const [inviterName, setInviterName] = useState("");
  const [followed, setFollowed] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void loadStoredPersona(controller.signal).then((stored) => {
      if (!controller.signal.aborted && (stored?.persona === "racing_fan" || isRacingFanRole(stored?.racingRole))) setRacingFan(true);
    });
    (async () => {
      const ref = storedJoinRef();
      const [preview, today] = await Promise.all([
        ref ? fetchInvitePreview(ref, controller.signal) : Promise.resolve({ valid: false } as const),
        todaysHorses(controller.signal).catch(() => ({ picks: [] as Pick[], tracks: [] as string[] })),
      ]);
      if (controller.signal.aborted) return;
      const inviter: Pick[] =
        preview.valid
          ? preview.horses.map((horse) => ({
              key: `inviter|${horse.id}`,
              kind: "inviter" as const,
              name: horse.name,
              detail: `${preview.displayName}'s horse`,
              input: { source: "community", communityHorseId: horse.id } as AddInput,
            }))
          : [];
      if (preview.valid) setInviterName(preview.displayName);
      const names = new Set(inviter.map((pick) => pick.name.toLowerCase()));
      setPicks([...inviter, ...today.picks.filter((pick) => !names.has(pick.name.toLowerCase()))]);
      setTracks(today.tracks);
    })();
    return () => controller.abort();
  }, []);

  async function follow(pick: Pick) {
    if (busy || followed.has(pick.key)) return;
    if (followed.size >= MAX_PICKS) {
      setNote(`You can pick up to ${MAX_PICKS} here. Follow more any time from Stayblz Data.`);
      return;
    }
    setBusy(pick.key);
    setNote("");
    try {
      await personal.add(pick.input);
      setFollowed((current) => new Set(current).add(pick.key));
      noteFollow();
    } catch (reason) {
      if (reason instanceof ApiError && reason.code === "already_added") {
        setFollowed((current) => new Set(current).add(pick.key));
      } else {
        setNote(reason instanceof Error ? reason.message : "That follow didn't save. Try another horse.");
      }
    } finally {
      setBusy("");
    }
  }

  const count = followed.size;

  return (
    <AuthLayout className="mi-join-page">
      <section className="au-solo is-wide gx-glass mi-start" aria-labelledby="join-start-title" data-testid="join-start">
        <p className="mi-kicker">Welcome to Stayblz</p>
        <h1 id="join-start-title">{racingFan ? "You're here as a Racing Fan" : "Pick 1–3 horses to follow"}</h1>
        <p className="au-lede">
          {racingFan
            ? "No barn and no horse setup. Watch races, open Racing Challenge, and use paper-ticket coaching when it is on."
            : `${inviterName ? `${inviterName}'s horses and ` : ""}Today's runners. Follow a few and your feed and alerts start working right away.`}
        </p>
        {tracks.length > 0 && (
          <p className="mi-tracks" data-testid="join-tracks">
            <span className="mi-label">Racing today:</span> {tracks.join(", ")}
          </p>
        )}

        {racingFan ? (
          <div className="rf-next" data-testid="racing-fan-join-next">
            <Link className="rf-primary" to="/stayblz-data">Watch races</Link>
            <Link className="rf-glass" to="/challenge">Racing Challenge</Link>
            {paperTicketCoachOpen(flags) ? <Link className="rf-glass" to="/paper-tickets">Paper-ticket coach</Link> : null}
            <Link className="rf-glass" to="/tv">Watch Stayblz TV</Link>
          </div>
        ) : picks === null ? (
          <p role="status">Loading horses…</p>
        ) : picks.length === 0 ? (
          <p>No horses to suggest right now. You can follow horses any time from Stayblz Data.</p>
        ) : (
          <ul className="mi-picks" aria-label="Horses to follow">
            {picks.map((pick) => {
              const on = followed.has(pick.key);
              return (
                <li key={pick.key}>
                  <button
                    type="button"
                    className={`mi-pick${on ? " is-on" : ""}`}
                    aria-pressed={on}
                    disabled={busy === pick.key}
                    onClick={() => void follow(pick)}
                  >
                    <span className="mi-pick-name">{pick.name}</span>
                    {pick.detail && <small>{pick.detail}</small>}
                    <span className="mi-pick-state">{on ? "Following ✓" : busy === pick.key ? "Saving…" : "Follow"}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {!racingFan && <p className="mi-note" role="status">{note || (count ? `Following ${count} ${count === 1 ? "horse" : "horses"}.` : "")}</p>}

        <div className="mi-next" aria-label="What's next">
          <Link className="mi-primary" to="/tv">Watch Stayblz TV (Free)</Link>
          <Link className="mi-glass" to="/claim-game">Play Claim Game</Link>
          <Link className="mi-glass" to="/dashboard">Go to Dashboard</Link>
        </div>
        <Link className="mi-skip" to="/dashboard">Skip for now</Link>
      </section>
    </AuthLayout>
  );
}
