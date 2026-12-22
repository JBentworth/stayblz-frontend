import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../auth";
import { profileComplete } from "../../pages/Welcome";
import ProfileNudge from "../account/ProfileNudge";
import { dismissChecklist, loadGrowth, markVisit, type ChecklistStep, type GrowthSnapshot, type VisitItem } from "./growthApi";
import { AlertsSheet, FollowHorseSheet, ShareInviteSheet } from "./OnboardingSheets";
import { onboardingAction, readOnboardingDone, rememberOnboardingDone, sameOnboardingStep, trackOnboardingEvent } from "./onboarding";
import { useRaceWatch } from "./raceWatch";
import "./growth.css";

const FALLBACK: ChecklistStep[] = [
  { key: "profile", label: "Finish profile", href: "/welcome", done: false },
  { key: "follow", label: "Follow a horse", href: "/my-racing", done: false },
  { key: "alerts", label: "Turn on alerts", href: "/account/notifications", done: false },
  { key: "invite", label: "Invite / Share", href: "#gd-invite", done: false },
];

const dismissKey = (id: string) => `stayblz.growth.checklist.${id}`;

function readDismissed(id: string): boolean {
  try {
    return localStorage.getItem(dismissKey(id)) === "1";
  } catch {
    return false;
  }
}

function writeDismissed(id: string) {
  try {
    localStorage.setItem(dismissKey(id), "1");
  } catch {
    /* The card still hides for this visit. */
  }
}

export function useGrowth() {
  const { user } = useAuth();
  const [data, setData] = useState<GrowthSnapshot | null>(null);
  const [caughtUp, setCaughtUp] = useState(false);
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    loadGrowth(controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) setData(next);
      })
      .catch(() => {
        if (!controller.signal.aborted) setData({ items: [], steps: null, dismissed: false, inviteUrl: null, joined: null, offline: true });
      });
    return () => controller.abort();
  }, [user?.id]);

  const steps = (data?.steps ?? FALLBACK).map((step) =>
    step.key === "profile" && user ? { ...step, done: step.done || profileComplete(user) } : step,
  );
  const locallyDismissed = !!user && readDismissed(user.id);
  const finished = steps.length > 0 && steps.every((step) => step.done);
  const showChecklist = !!user && !finished && !data?.dismissed && !locallyDismissed;

  async function caught() {
    if (busy) return;
    setBusy("visit");
    setNote("");
    try {
      await markVisit();
      setCaughtUp(true);
      setNote("Marked caught up.");
    } catch {
      setNote("That didn't save. Your list is still here.");
    } finally {
      setBusy("");
    }
  }

  async function dismiss() {
    if (!user || busy) return;
    setBusy("dismiss");
    writeDismissed(user.id);
    setData((current) => (current ? { ...current, dismissed: true } : current));
    try {
      await dismissChecklist();
    } catch {
      setNote("Dismissed on this device. It will sync when checklist updates are available.");
    } finally {
      setBusy("");
    }
  }

  return { data, items: caughtUp ? [] : data?.items ?? [], steps, showChecklist, busy, note, caught, dismiss, caughtUp };
}

const KIND_LABEL: Record<VisitItem["kind"], string> = { entry: "Entry", result: "Result", scratch: "Scratch" };

export function SinceLastVisit({ hideShown = false }: { hideShown?: boolean }) {
  const growth = useGrowth();
  const watch = useRaceWatch(0);
  const shown = new Set(
    (watch.data?.horses ?? []).flatMap((horse) => {
      const keys: string[] = [];
      if (horse.race?.nextEntry) keys.push(`entry:${horse.name.toLocaleLowerCase()}`);
      if (horse.race?.lastStart) keys.push(`result:${horse.name.toLocaleLowerCase()}`);
      return keys;
    }),
  );
  const items = hideShown
    ? growth.items.filter((item) => !shown.has(`${item.kind}:${item.horse.toLocaleLowerCase()}`))
    : growth.items;
  if (!items.length && !growth.note) return null;
  return (
    <section className="gd-growth gx-glass" aria-labelledby="gd-since-title">
      <div className="gd-growth-head">
        <div>
          <span className="gd-growth-kicker">Since your last visit</span>
          <h2 id="gd-since-title">What's new</h2>
        </div>
        {items.length > 0 ? <span className="gd-growth-count">{items.length}</span> : null}
        {items.length > 0 && (
          <button type="button" className="gd-btn" disabled={growth.busy === "visit"} onClick={() => void growth.caught()}>
            {growth.busy === "visit" ? "Saving…" : "Mark caught up"}
          </button>
        )}
      </div>
      {items.length === 0 ? (
        <p role="status">All caught up since your last visit.</p>
      ) : (
        <ul className="gd-growth-list">
          {items.map((item) => (
            <li key={item.id}>
              <span className="gd-kind">{KIND_LABEL[item.kind]}</span>
              {item.href ? <Link to={item.href}>{item.horse}</Link> : <span>{item.horse}</span>}
              {item.detail && <small>{item.detail}</small>}
            </li>
          ))}
        </ul>
      )}
      {growth.note && <p role="status">{growth.note}</p>}
    </section>
  );
}

/** Getting started, or the profile nudge once the list is done or dismissed. */
export function GettingStarted() {
  const growth = useGrowth();
  const { user } = useAuth();
  const [localDone, setLocalDone] = useState<Set<string>>(() => new Set());
  const [sheet, setSheet] = useState<"share" | "follow" | "alerts" | null>(null);
  const viewed = useRef(false);
  const steps = growth.steps.map((step) => ({ ...step, done: step.done || localDone.has(step.key) }));
  const done = steps.filter((step) => step.done).length;
  const total = steps.length;
  const finished = total > 0 && done === total;

  useEffect(() => {
    setLocalDone(user ? readOnboardingDone(user.id) : new Set());
  }, [user?.id]);

  useEffect(() => {
    if (!growth.showChecklist || !user || !growth.data || viewed.current) return;
    const key = `stayblz.onboarding.viewed.${user.id}`;
    try {
      if (sessionStorage.getItem(key) === "1") {
        viewed.current = true;
        return;
      }
      sessionStorage.setItem(key, "1");
    } catch {
      /* Count this visit anyway. */
    }
    viewed.current = true;
    const stored = readOnboardingDone(user.id);
    const completedCount = growth.steps.filter((step) => step.done || stored.has(step.key)).length;
    trackOnboardingEvent("onboarding_strip_viewed", { completedCount });
  }, [growth.showChecklist, growth.data, growth.steps, user]);

  if (!growth.showChecklist || finished) return <ProfileNudge />;

  function countWith(stepKey?: string) {
    return steps.filter((step) => step.done || (stepKey ? sameOnboardingStep(step.key, stepKey) : false)).length;
  }

  function mark(stepKey: string, channel: string, event: "onboarding_share_completed" | "onboarding_alerts_enabled" | "onboarding_horse_followed") {
    if (user) {
      rememberOnboardingDone(user.id, stepKey);
      setLocalDone(readOnboardingDone(user.id));
    }
    const completedCount = countWith(stepKey);
    trackOnboardingEvent(event, { stepKey, channel, completedCount });
    trackOnboardingEvent("onboarding_step_completed", { stepKey, channel, completedCount });
  }

  function open(step: ChecklistStep, action: "share" | "follow" | "alerts") {
    trackOnboardingEvent("onboarding_step_clicked", { stepKey: step.key, completedCount: done });
    setSheet(action);
  }

  const pct = total ? Math.round((done / total) * 100) : 0;
  const active = steps.find((step) => onboardingAction(step) === sheet);
  return (
    <>
      <section className="gd-start gx-glass" aria-labelledby="gd-start-title">
        <header className="gd-start-head">
          <div className="gd-start-lead">
            <h2 id="gd-start-title">
              <span>Getting started</span>
              <b>{done} of {total}</b>
            </h2>
            <div className="gd-progress" aria-hidden="true">
              <span style={{ width: `${pct}%` }} />
            </div>
          </div>
          <button
            type="button"
            className="gd-start-dismiss"
            disabled={growth.busy === "dismiss"}
            onClick={() => {
              trackOnboardingEvent("onboarding_dismissed", { completedCount: done });
              void growth.dismiss();
            }}
          >
            Dismiss
          </button>
        </header>
        <ol className="gd-start-grid">
          {steps.map((step) => {
            const className = step.done ? "is-done" : undefined;
            const action = onboardingAction(step);
            const inner = (
              <>
                <span className="gd-step-mark" aria-hidden="true">{step.done ? "✓" : ""}</span>
                <span>{step.label}</span>
              </>
            );
            return (
              <li key={step.key}>
                {action === "share" || action === "follow" || action === "alerts" ? (
                  <button type="button" className={className} onClick={() => open(step, action)}>
                    {inner}
                  </button>
                ) : (
                  <Link className={className} to={step.href || "/welcome"} onClick={() => trackOnboardingEvent("onboarding_step_clicked", { stepKey: step.key, completedCount: done })}>
                    {inner}
                  </Link>
                )}
              </li>
            );
          })}
        </ol>
      </section>
      {sheet === "share" && active && (
        <ShareInviteSheet onClose={() => setSheet(null)} onCompleted={(channel) => mark(active.key, channel, "onboarding_share_completed")} />
      )}
      {sheet === "follow" && active && (
        <FollowHorseSheet onClose={() => setSheet(null)} onFollowed={() => mark(active.key, "follow", "onboarding_horse_followed")} />
      )}
      {sheet === "alerts" && active && (
        <AlertsSheet onClose={() => setSheet(null)} onEnabled={(channel) => mark(active.key, channel, "onboarding_alerts_enabled")} />
      )}
    </>
  );
}

export function InviteShareCard() {
  const { user } = useAuth();
  const [data, setData] = useState<GrowthSnapshot | null>(null);
  const [copied, setCopied] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    loadGrowth(controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) setData(next);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [user?.id]);

  const url = data?.inviteUrl ? (data.inviteUrl.startsWith("http") ? data.inviteUrl : `${window.location.origin}${data.inviteUrl}`) : "";
  const joined = data?.joined;

  async function copy() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setNote("Link copied");
    } catch {
      setCopied(false);
      setNote("Couldn't copy the link.");
    }
  }

  async function share() {
    if (!url || !navigator.share) {
      await copy();
      return;
    }
    try {
      await navigator.share({ title: "Stayblz", text: "Come see the horses I follow on Stayblz.", url });
      setNote("Shared");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      await copy();
    }
  }

  return (
    <section className="gd-card gx-glass" id="gd-invite" aria-labelledby="gd-invite-title">
      <span className="gd-kicker">Invite & share</span>
      <h2 id="gd-invite-title">Invite & Share Stayblz</h2>
      {url ? <p className="gd-invite-url">{url}</p> : <p>Your personal invite link will show here when it's ready.</p>}
      <p className="gd-joined">
        {joined == null ? "Joined friends will be counted here." : joined === 1 ? "1 friend has joined" : `${joined} friends have joined`}
      </p>
      <div className="gd-growth-actions">
        <button type="button" className="gd-btn" disabled={!url} onClick={() => void copy()}>{copied ? "Copied" : "Copy link"}</button>
        <button type="button" className="gd-btn gd-btn-ghost" disabled={!url} onClick={() => void share()}>Share</button>
      </div>
      {note && <p role="status">{note}</p>}
    </section>
  );
}
