import { useEffect, useState, type ReactNode } from "react";
import { ApiError, api } from "../../api";
import { useAuth } from "../../auth";
import Modal from "../Modal";
import { TopLayer } from "../community/HorseShare";
import { useNotifications } from "../../notifications/NotificationsContext";
import SmsAlertHint from "../../notifications/SmsAlertHint";
import type { AlertLevel } from "../../notifications/notifyApi";
import { formFav, type IndexCode, type Overview, type OverviewRace } from "../stayblz-data/formfavApi";
import { virtualApi } from "../virtual/api";
import { raceWatch, type WatchHorse } from "./raceWatch";
import { horseShareLine, horseShareUrl, previewFromHorse, type HorseSharePreview } from "../../share/horseLinks";
import { recordHorseShare } from "../../share/recordHorseShare";
import type { ShareNetwork } from "../../share/links";
import { INVITE_BLURB, copyText, onboardingInviteUrl } from "./onboarding";
import { noteFollow } from "../../alerts/alertContract";
import { offerPushPrompt } from "../../alerts/alertPrompt";
import HorsePedigreeLine from "../../horses/HorsePedigreeLine";

const SHARE_CAMPAIGN = "onboarding_share";
const personal = virtualApi(api, "/api/my-racing/virtual");

function sharePreview(horse: WatchHorse): HorseSharePreview {
  return previewFromHorse({
    name: horse.name,
    trainer: horse.race?.trainer,
    communityHorseId: horse.lists.find((list) => list.kind === "owned")?.id ?? null,
    source: horse.lists.some((list) => list.kind === "owned") ? "community" : horse.raceData ? "formfav" : "manual",
    formfav: horse.raceData,
    starts: horse.race?.starts,
    wins: horse.race?.wins,
    places: horse.race?.places,
    logCount: horse.race?.recent.length,
  });
}

function SheetFrame({
  label,
  kicker,
  title,
  onClose,
  children,
}: {
  label: string;
  kicker: string;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <TopLayer>
      <Modal label={label} className="gx-layer ob-modal" onClose={onClose}>
        <div className="ob-sheet">
          <header className="ob-head">
            <div>
              <p className="ob-kicker">{kicker}</p>
              <h2>{title}</h2>
            </div>
            <button type="button" className="ob-close" onClick={onClose} aria-label="Close">
              ×
            </button>
          </header>
          {children}
        </div>
      </Modal>
    </TopLayer>
  );
}

const SOCIAL: { id: ShareNetwork; label: string }[] = [
  { id: "facebook", label: "Facebook" },
  { id: "x", label: "X" },
  { id: "linkedin", label: "LinkedIn" },
  { id: "whatsapp", label: "WhatsApp" },
];

function socialHref(network: ShareNetwork, horse: HorseSharePreview, sharerId: string): string {
  const page = encodeURIComponent(horseShareUrl(horse.id, sharerId, network, SHARE_CAMPAIGN));
  const line = encodeURIComponent(horseShareLine(horse, network, sharerId, SHARE_CAMPAIGN));
  if (network === "facebook") return `https://www.facebook.com/sharer/sharer.php?u=${page}`;
  if (network === "x") return `https://twitter.com/intent/tweet?url=${page}&text=${encodeURIComponent(horse.name)}`;
  if (network === "linkedin") return `https://www.linkedin.com/sharing/share-offsite/?url=${page}`;
  return `https://wa.me/?text=${line}`;
}

/** Share a horse you keep, or send your personal invite. Stays on /dashboard. */
export function ShareInviteSheet({ onClose, onCompleted }: { onClose: () => void; onCompleted: (channel: string) => void }) {
  const { user } = useAuth();
  const [tab, setTab] = useState<"horse" | "invite">("horse");
  const [horses, setHorses] = useState<HorseSharePreview[] | null>(null);
  const [picked, setPicked] = useState("");
  const [note, setNote] = useState("");
  const [copied, setCopied] = useState(false);
  const sharerId = user?.id ?? "";
  const inviteUrl = onboardingInviteUrl(sharerId);
  const horse = horses?.find((item) => item.id === picked) ?? horses?.[0] ?? null;
  const native = typeof navigator !== "undefined" && typeof navigator.share === "function";

  useEffect(() => {
    const controller = new AbortController();
    raceWatch(controller.signal)
      .then((found) => {
        if (controller.signal.aborted) return;
        const list = (found.horses ?? []).map(sharePreview).filter((item) => item.name && item.id);
        setHorses(list);
        setPicked(list[0]?.id ?? "");
        if (!list.length) setTab("invite");
      })
      .catch(() => {
        if (!controller.signal.aborted) setHorses([]);
      });
    return () => controller.abort();
  }, []);

  async function copy(value: string, channel: string, horseId?: string) {
    const ok = await copyText(value);
    setCopied(ok);
    setNote(ok ? "Link copied" : "Couldn't copy the link.");
    if (!ok) return;
    if (horseId) recordHorseShare(horseId, channel);
    onCompleted(channel);
  }

  async function nativeShare(title: string, text: string, url: string, channelHorse?: string) {
    if (!navigator.share) {
      await copy(url, "copy", channelHorse);
      return;
    }
    try {
      await navigator.share({ title, text, url });
      if (channelHorse) recordHorseShare(channelHorse, "native");
      setNote("Shared");
      onCompleted("native");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      await copy(url, "copy", channelHorse);
    }
  }

  const horseUrl = horse ? horseShareUrl(horse.id, sharerId, "copy", SHARE_CAMPAIGN) : "";

  return (
    <SheetFrame label="Share & Invite" kicker="Getting started" title="Share & Invite" onClose={onClose}>
      <div className="ob-tabs" role="tablist" aria-label="Share or invite">
        <button type="button" role="tab" id="ob-tab-horse" aria-selected={tab === "horse"} aria-controls="ob-panel-horse" onClick={() => setTab("horse")}>
          Share a horse
        </button>
        <button type="button" role="tab" id="ob-tab-invite" aria-selected={tab === "invite"} aria-controls="ob-panel-invite" onClick={() => setTab("invite")}>
          Invite someone
        </button>
      </div>

      {tab === "horse" ? (
        <div role="tabpanel" id="ob-panel-horse" aria-labelledby="ob-tab-horse" className="ob-panel">
          {horses === null ? (
            <p role="status">Loading your horses…</p>
          ) : horses.length === 0 ? (
            <p>No horses to share yet. Invite someone, or follow a horse first.</p>
          ) : (
            <>
              <div className="ob-chips" role="listbox" aria-label="Your horses">
                {horses.map((item) => (
                  <button
                    type="button"
                    key={item.id}
                    role="option"
                    aria-selected={item.id === horse?.id}
                    className={item.id === horse?.id ? "is-on" : undefined}
                    onClick={() => {
                      setPicked(item.id);
                      setCopied(false);
                      setNote("");
                    }}
                  >
                    {item.name}
                    <HorsePedigreeLine horse={item} />
                  </button>
                ))}
              </div>
              {horse && (
                <>
                  <p className="ob-url">{horseUrl}</p>
                  {native ? (
                    <button type="button" className="ob-primary" onClick={() => void nativeShare(horse.name, `${horse.name} on Stayblz`, horseShareUrl(horse.id, sharerId, "native", SHARE_CAMPAIGN), horse.id)}>
                      Share
                    </button>
                  ) : (
                    <button type="button" className="ob-primary" onClick={() => void copy(horseUrl, "copy", horse.id)}>
                      {copied ? "Copied" : "Copy link"}
                    </button>
                  )}
                  <div className="ob-row">
                    {native && (
                      <button type="button" className="ob-glass" onClick={() => void copy(horseUrl, "copy", horse.id)}>
                        {copied ? "Copied" : "Copy link"}
                      </button>
                    )}
                    <a className="ob-glass" href={`sms:?&body=${encodeURIComponent(horseShareLine(horse, "sms", sharerId, SHARE_CAMPAIGN))}`} onClick={() => { recordHorseShare(horse.id, "sms"); onCompleted("sms"); }}>
                      Text
                    </a>
                  </div>
                  <div className="ob-grid" role="group" aria-label="Share to social media">
                    {SOCIAL.map((item) => (
                      <a
                        key={item.id}
                        className="ob-glass"
                        href={socialHref(item.id, horse, sharerId)}
                        target="_blank" rel="noopener noreferrer"
                        onClick={() => {
                          recordHorseShare(horse.id, item.id);
                          onCompleted(item.id);
                        }}
                      >
                        {item.label}
                      </a>
                    ))}
                  </div>
                </>
              )}
            </>
          )}
        </div>
      ) : (
        <div role="tabpanel" id="ob-panel-invite" aria-labelledby="ob-tab-invite" className="ob-panel">
          <p>{INVITE_BLURB}</p>
          <p className="ob-url">{inviteUrl}</p>
          {native ? (
            <button type="button" className="ob-primary" onClick={() => void nativeShare("Stayblz", INVITE_BLURB, inviteUrl)}>
              Share
            </button>
          ) : (
            <button type="button" className="ob-primary" onClick={() => void copy(inviteUrl, "copy")}>
              {copied ? "Copied" : "Copy link"}
            </button>
          )}
          <div className="ob-row">
            {native && (
              <button type="button" className="ob-glass" onClick={() => void copy(inviteUrl, "copy")}>
                {copied ? "Copied" : "Copy link"}
              </button>
            )}
            <a
              className="ob-glass"
              href={`sms:?&body=${encodeURIComponent(`${INVITE_BLURB} ${inviteUrl}`)}`}
              onClick={() => onCompleted("sms")}
            >
              Text
            </a>
          </div>
        </div>
      )}
      {note && <p className="ob-note" role="status">{note}</p>}
    </SheetFrame>
  );
}

type FollowPick = { name: string; code: IndexCode; detail: string };

function whereOf(race: OverviewRace) {
  if (race.raceNumber === null) return null;
  return { date: race.date, code: race.code, tz: race.timezone, track: race.slug, race: race.raceNumber, country: race.country };
}

function todaysRace(data: Overview): OverviewRace | null {
  const upcoming = [...(data.stakes?.upcoming ?? []), ...(data.upcoming ?? [])];
  return upcoming.find((race) => race.date === data.today && race.raceNumber !== null) ?? null;
}

function dedupe(rows: FollowPick[]): FollowPick[] {
  const seen = new Set<string>();
  const out: FollowPick[] = [];
  for (const row of rows) {
    const key = `${row.code}|${row.name.toLocaleLowerCase()}`;
    if (!row.name || seen.has(key)) continue;
    seen.add(key);
    out.push(row);
  }
  return out.slice(0, 8);
}

/** Today's runners from the live race card. Names come only from that response. */
export function FollowHorseSheet({ onClose, onFollowed }: { onClose: () => void; onFollowed: () => void }) {
  const [rows, setRows] = useState<FollowPick[] | null>(null);
  const [source, setSource] = useState<"card" | "form">("card");
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState("");
  const [done, setDone] = useState<Set<string>>(new Set());
  const [note, setNote] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setError("");
    setRows(null);
    (async () => {
      try {
        const overview = await formFav.overview({}, controller.signal);
        if (controller.signal.aborted) return;
        const race = todaysRace(overview);
        const where = race ? whereOf(race) : null;
        let picks: FollowPick[] = [];
        let from: "card" | "form" = "card";
        if (where && race) {
          const detail = await formFav.race(where);
          if (controller.signal.aborted) return;
          const track = detail.form?.track || race.track || "";
          picks = (detail.form?.runners ?? [])
            .filter((runner) => runner.name && !runner.scratched)
            .map((runner) => ({
              name: runner.name!.trim(),
              code: race.code,
              detail: [track, race.raceNumber ? `Race ${race.raceNumber}` : null, runner.trainer].filter(Boolean).join(" · "),
            }));
        }
        if (!picks.length) {
          from = "form";
          picks = (overview.inForm ?? []).map((horse) => ({
            name: horse.name,
            code: horse.code,
            detail: [horse.trainer, "In form"].filter(Boolean).join(" · "),
          }));
        }
        setSource(from);
        setRows(dedupe(picks));
      } catch (reason) {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Today's horses couldn't be loaded.");
      }
    })();
    return () => controller.abort();
  }, [attempt]);

  async function follow(row: FollowPick) {
    if (busy) return;
    const key = `${row.code}|${row.name}`;
    setBusy(key);
    setNote("");
    try {
      await personal.add({ source: "formfav", formfavName: row.name, formfavCode: row.code });
      setDone((current) => new Set(current).add(key));
      setNote(`Following ${row.name}.`);
      onFollowed();
      noteFollow();
      offerPushPrompt({ reason: "follow", horseName: row.name });
    } catch (reason) {
      if (reason instanceof ApiError && reason.code === "already_added") {
        setDone((current) => new Set(current).add(key));
        setNote(`Following ${row.name}.`);
        onFollowed();
      } else {
        setNote(reason instanceof Error ? reason.message : "That follow didn't save.");
      }
    } finally {
      setBusy("");
    }
  }

  return (
    <SheetFrame label="Follow a horse" kicker="Getting started" title="Follow a horse" onClose={onClose}>
      {rows && <p className="ob-kicker">{source === "card" ? "Running today" : "In form"}</p>}
      {rows === null && !error && <p role="status">Loading today's horses…</p>}
      {error && (
        <p role="alert">
          {error}{" "}
          <button type="button" className="ob-glass" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
        </p>
      )}
      {rows && rows.length === 0 && !error && <p>No horses on today's card yet.</p>}
      {rows && rows.length > 0 && (
        <ul className="ob-horses">
          {rows.map((row) => {
            const key = `${row.code}|${row.name}`;
            const following = done.has(key);
            return (
              <li key={key}>
                <span>
                  <strong>{row.name}</strong>
                  <HorsePedigreeLine horse={row} />
                  {row.detail && <small>{row.detail}</small>}
                </span>
                <button type="button" className="ob-glass" aria-label={following ? `Following ${row.name}` : `Follow ${row.name}`} aria-pressed={following} disabled={busy === key || following} onClick={() => void follow(row)}>
                  {busy === key ? "Saving…" : following ? "Following" : "Follow"}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {note && <p className="ob-note" role="status">{note}</p>}
    </SheetFrame>
  );
}

type DrawKey = "entries" | "results" | "stakes" | "community";

const DRAWS: { key: DrawKey; label: string; hint: string }[] = [
  { key: "entries", label: "Race-day entries & post times", hint: "When a horse you follow is entered, and the post time." },
  { key: "results", label: "Race results for followed horses", hint: "Official results for horses you follow." },
  { key: "stakes", label: "Stakes & workout alerts", hint: "Workouts, and stakes races, for horses you follow." },
  { key: "community", label: "Community & follower activity", hint: "Likes, comments, and a prompt when someone follows a horse you might too." },
];

type RacingPrefs = {
  entry_alerts: boolean;
  workout_alerts: boolean;
  result_alerts: boolean;
  email_enabled: boolean;
};

/** Web push plus the draws that bring someone back. Saved on the notification routes that already send them. */
export function AlertsSheet({ onClose, onEnabled }: { onClose: () => void; onEnabled: (channel: string) => void }) {
  const n = useNotifications();
  const [draws, setDraws] = useState<Record<DrawKey, boolean>>({ entries: true, results: true, stakes: true, community: true });
  const [email, setEmail] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    api
      .get<{ preferences: RacingPrefs }>("/api/my-racing/preferences", { signal: controller.signal })
      .then((row) => {
        const prefs = row?.preferences;
        if (!prefs || controller.signal.aborted) return;
        setEmail(prefs.email_enabled === true);
        setDraws((current) => ({
          ...current,
          entries: prefs.entry_alerts !== false,
          results: prefs.result_alerts !== false,
          stakes: prefs.workout_alerts !== false,
        }));
      })
      .catch(() => undefined)
      .finally(() => {
        if (!controller.signal.aborted) setReady(true);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!n.categories.length) return;
    const community = n.categories.find((item) => item.key === "community");
    const discovery = n.categories.find((item) => item.key === "horse_discovery");
    if (!community && !discovery) return;
    const on = (community ? community.level !== "off" : true) && (discovery ? discovery.level !== "off" : true);
    setDraws((current) => ({ ...current, community: on }));
  }, [n.categories]);

  async function saveDraws(next: Record<DrawKey, boolean>) {
    const preferences: RacingPrefs = {
      entry_alerts: next.entries,
      result_alerts: next.results,
      workout_alerts: next.stakes,
      email_enabled: email,
    };
    await api.patch("/api/my-racing/preferences", preferences);
    const racing: AlertLevel = next.entries || next.results || next.stakes ? "all" : "off";
    const community: AlertLevel = next.community ? "all" : "off";
    await n.save({ categories: { racing, community, horse_discovery: community } });
  }

  async function toggle(key: DrawKey) {
    if (!ready || busy) return;
    const previous = draws;
    const next = { ...draws, [key]: !draws[key] };
    setDraws(next);
    setBusy(key);
    setNote("");
    try {
      await saveDraws(next);
    } catch (reason) {
      setDraws(previous);
      setNote(reason instanceof Error ? reason.message : "That didn't save.");
    } finally {
      setBusy("");
    }
  }

  async function turnOn() {
    if (!ready || busy) return;
    setBusy("push");
    setNote("");
    let saved = true;
    try {
      await saveDraws(draws);
    } catch {
      saved = false;
    }
    try {
      const answer = await n.enable();
      onEnabled(answer === "granted" ? "push" : "bell");
      offerPushPrompt({ reason: "getting-started" });
      setNote(saved
        ? answer === "granted"
          ? "Alerts are on for this browser."
          : "Alerts are on in Stayblz. This browser didn't allow system notifications."
        : "Alerts are on. One of the choices didn't save — try that switch again.");
    } catch (reason) {
      setNote(reason instanceof Error ? reason.message : "Alerts couldn't be turned on.");
    } finally {
      setBusy("");
    }
  }

  return (
    <SheetFrame label="Turn on alerts" kicker="Getting started" title="Turn on alerts" onClose={onClose}>
      <p>Race-day notes and results can bring you back, in the browser and in the bell.</p>
      <SmsAlertHint />
      <button type="button" className="ob-primary" disabled={!ready || busy === "push"} onClick={() => void turnOn()}>
        {busy === "push" ? "Turning on…" : "Turn on alerts"}
      </button>
      <ul className="ob-draws">
        {DRAWS.map((draw) => (
          <li key={draw.key}>
            <button type="button" className={`ob-switch${draws[draw.key] ? " is-on" : ""}`} aria-pressed={draws[draw.key]} disabled={!ready || !!busy} onClick={() => void toggle(draw.key)}>
              <span>
                <strong>{draw.label}</strong>
                <small>{draw.hint}</small>
              </span>
              <span className="ob-knob" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      {!ready && <p role="status">Loading your alerts…</p>}
      {note && <p className="ob-note" role="status">{note}</p>}
    </SheetFrame>
  );
}
