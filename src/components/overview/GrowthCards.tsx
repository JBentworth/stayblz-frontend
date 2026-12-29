import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../auth";
import { claimApi } from "../../claim-game/api";
import { useFeatures } from "../../features/flags";
import { useNotifications } from "../../notifications/NotificationsContext";
import { profileComplete } from "../../pages/Welcome";
import { validateRealPersonName } from "../../realPersonName";
import type { User } from "../../types";
import ProfileNudge from "../account/ProfileNudge";
import { community } from "../community/api";
import { inviteCardJoinUrl } from "../../invite/memberInvite";
import { dismissChecklist, loadGrowth, markVisit, type ChecklistStep, type GrowthSnapshot, type VisitItem } from "./growthApi";
import { AlertsSheet, FollowHorseSheet } from "./OnboardingSheets";
import {
  onboardingAction,
  readOnboardingCollapsed,
  readOnboardingDone,
  rememberOnboardingDone,
  sameOnboardingStep,
  trackOnboardingEvent,
  writeOnboardingCollapsed,
} from "./onboarding";
import { raceWatch, type WatchHorse } from "./raceWatch";
import { afterShellIdle } from "../../shellIdle";
import { isRacingFanRole } from "../../onboarding/racingFan";
import "./growth.css";

const FALLBACK: ChecklistStep[] = [
  { key: "profile", label: "Complete your profile", hint: "Name, photo, role, and location", href: "/account", done: false },
  { key: "horse", label: "Add a horse", hint: "My Horses or Virtual Stayblz", href: "/account/horses?edit=new", done: false },
  { key: "follow", label: "Follow a horse", hint: "Watch entries and results", href: "/stayblz-data", done: false },
  { key: "community", label: "Connect with members", hint: "Find people in Community", href: "/community?tab=members", done: false },
  { key: "alerts", label: "Turn on alerts", hint: "Entries, chat, and results", href: "/account/notifications", done: false },
  { key: "claim", label: "Explore Claim Game", hint: "Weekly value picks", href: "/claim-game", done: false },
];

const FAN_FALLBACK: ChecklistStep[] = [
  { key: "profile", label: "Finish your profile", hint: "Name, photo, role, and location", href: "/account", done: false },
  { key: "enable_alerts", label: "Turn on alerts", hint: "Entries, chat, and results", href: "/account/notifications", done: false },
  { key: "share_or_invite", label: "Share a race or invite someone", hint: "No barn and no horse setup", href: "/dashboard", done: false },
];

function profileAnchored(user: User | null): boolean {
  if (!user || !profileComplete(user)) return false;
  const first = user.profile?.firstName ?? "";
  const last = user.profile?.lastName ?? "";
  return !validateRealPersonName(first, last);
}

function hasOwnedHorse(horses: WatchHorse[]): boolean {
  return horses.some((horse) => horse.lists.some((list) => list.kind === "owned"));
}

function hasFollowedHorse(horses: WatchHorse[]): boolean {
  return horses.some((horse) => horse.lists.some((list) => list.kind === "personal" || list.kind === "stable"));
}

function apiStepDone(steps: ChecklistStep[] | null, key: string): boolean {
  return !!steps?.some((step) => sameOnboardingStep(step.key, key) && step.done);
}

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

export function SinceLastVisit() {
  const growth = useGrowth();
  const items = growth.items;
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

/** Getting started stays at the top of Overview until every step is done. Collapse tucks it into a slim bar. */
export function GettingStarted() {
  const growth = useGrowth();
  const { user } = useAuth();
  const flags = useFeatures();
  const notifications = useNotifications();
  const [localDone, setLocalDone] = useState<Set<string>>(() => new Set());
  const [sheet, setSheet] = useState<"follow" | "alerts" | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [anchors, setAnchors] = useState({ horses: false, follows: false, members: false, watching: false });
  const viewed = useRef(false);
  const workflow = flags.nominationsCalendar
    ? { key: "nominations", label: "Explore Nominations", hint: "Upcoming stakes and fees", href: "/nominations" }
    : { key: "claim", label: "Explore Claim Game", hint: "Weekly value picks", href: "/claim-game" };
  const racingFan = isRacingFanRole(user?.profile?.racingRole);
  const apiSteps = growth.data?.steps ?? null;
  const catalog = racingFan
    ? apiSteps && !apiSteps.some((step) => step.key === "follow" || step.key === "follow_horse" || step.key === "horse")
      ? apiSteps
      : FAN_FALLBACK
    : FALLBACK.map((step) => (step.key === "claim" ? { ...step, ...workflow } : step));
  const horses = anchors.horses;
  const follows = anchors.follows;
  const steps = catalog.map((step) => {
    const stored = localDone.has(step.key) || [...localDone].some((key) => sameOnboardingStep(key, step.key));
    const fromApi = apiStepDone(growth.data?.steps ?? null, step.key);
    let done = step.done || stored || fromApi;
    if (step.key === "profile") done = done || profileAnchored(user);
    if (step.key === "horse") done = done || horses;
    if (step.key === "follow" || step.key === "follow_horse") done = done || follows;
    if (step.key === "community") done = done || anchors.members;
    if (step.key === "alerts" || step.key === "enable_alerts") done = done || notifications.settings?.enabled === true;
    if (step.key === "claim" || step.key === "nominations") done = done || anchors.watching;
    return { ...step, done };
  });
  const done = steps.filter((step) => step.done).length;
  const total = steps.length;
  const finished = total > 0 && done >= total;

  useEffect(() => {
    setLocalDone(user ? readOnboardingDone(user.id) : new Set());
    if (!user) {
      setCollapsed(false);
      return;
    }
    const saved = readOnboardingCollapsed(user.id);
    setCollapsed(saved ?? readDismissed(user.id));
  }, [user?.id]);

  useEffect(() => {
    if (!user) return;
    const controller = new AbortController();
    const stopIdle = afterShellIdle(() => {
      Promise.all([
        raceWatch(controller.signal, false, true).catch(() => null),
        community.me({ background: true }).catch(() => null),
        claimApi.watchlist({ background: true }).catch(() => null),
      ]).then(([watch, mine, watchlist]) => {
        if (controller.signal.aborted) return;
        const list = watch?.horses ?? [];
        setAnchors({
          horses: hasOwnedHorse(list) || (mine?.person?.horses ?? 0) > 0,
          follows: hasFollowedHorse(list),
          members: (mine?.person?.followingCount ?? 0) > 0,
          watching: Array.isArray(watchlist) && watchlist.length > 0,
        });
      });
    });
    return () => {
      stopIdle();
      controller.abort();
    };
  }, [user?.id]);

  useEffect(() => {
    if (!user || !growth.data || viewed.current) return;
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
    const completedCount = steps.filter((step) => step.done || stored.has(step.key)).length;
    trackOnboardingEvent("onboarding_strip_viewed", { completedCount });
  }, [growth.data, user]);

  useEffect(() => {
    if (!user || !finished) return;
    if (readOnboardingCollapsed(user.id) !== null || readDismissed(user.id)) return;
    setCollapsed(true);
    writeOnboardingCollapsed(user.id, true);
  }, [finished, user]);

  if (!user) return <ProfileNudge />;

  function countWith(stepKey?: string) {
    return steps.filter((step) => step.done || (stepKey ? sameOnboardingStep(step.key, stepKey) : false)).length;
  }

  function mark(stepKey: string, channel: string, event: "onboarding_alerts_enabled" | "onboarding_horse_followed") {
    if (user) {
      rememberOnboardingDone(user.id, stepKey);
      setLocalDone(readOnboardingDone(user.id));
    }
    const completedCount = countWith(stepKey);
    trackOnboardingEvent(event, { stepKey, channel, completedCount });
    trackOnboardingEvent("onboarding_step_completed", { stepKey, channel, completedCount });
  }

  function open(step: ChecklistStep, action: "follow" | "alerts") {
    trackOnboardingEvent("onboarding_step_clicked", { stepKey: step.key, completedCount: done });
    setSheet(action);
  }

  function visit(step: ChecklistStep) {
    trackOnboardingEvent("onboarding_step_clicked", { stepKey: step.key, completedCount: done });
    if ((step.key === "claim" || step.key === "nominations" || step.key === "claim_game") && user) {
      rememberOnboardingDone(user.id, step.key);
      setLocalDone(readOnboardingDone(user.id));
      trackOnboardingEvent("onboarding_step_completed", { stepKey: step.key, channel: "visit", completedCount: countWith(step.key) });
    }
  }

  function toggleCollapsed() {
    if (!user) return;
    const next = !collapsed;
    setCollapsed(next);
    writeOnboardingCollapsed(user.id, next);
  }

  const pct = total ? Math.round((done / total) * 100) : 0;
  const active = steps.find((step) => onboardingAction(step) === sheet);
  return (
    <>
      {!finished && (
        <section className={`gd-start gx-glass${collapsed ? " is-collapsed" : ""}`} aria-labelledby="gd-start-title">
          <header className="gd-start-head">
            <div className="gd-start-lead">
              <h2 id="gd-start-title">
                <span>Getting started</span>
                <b>{done} of {total} completed</b>
              </h2>
              <div
                className="gd-progress"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={total}
                aria-valuenow={done}
                aria-label={`${done} of ${total} completed`}
              >
                <span style={{ width: `${pct}%` }} />
              </div>
            </div>
            <button
              type="button"
              className="gd-start-dismiss"
              aria-expanded={!collapsed}
              aria-controls="gd-start-steps"
              onClick={toggleCollapsed}
            >
              {collapsed ? "Expand" : "Minimize"}
            </button>
          </header>
          {!collapsed && (
            <ol className="gd-start-grid" id="gd-start-steps">
              {steps.map((step) => {
                const className = step.done ? "is-done" : undefined;
                const action = onboardingAction(step);
                const inner = (
                  <>
                    <span className="gd-step-mark" aria-hidden="true">{step.done ? "✓" : ""}</span>
                    <span className="gd-step-copy">
                      <strong>{step.label}</strong>
                      {step.hint ? <small>{step.hint}</small> : null}
                    </span>
                  </>
                );
                return (
                  <li key={step.key}>
                    {action === "follow" || action === "alerts" ? (
                      <button type="button" className={className} onClick={() => open(step, action)}>
                        {inner}
                      </button>
                    ) : (
                      <Link className={className} to={step.href || "/account"} onClick={() => visit(step)}>
                        {inner}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      )}
      {finished && !profileAnchored(user) ? <ProfileNudge /> : null}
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

  const url = data?.inviteUrl ? inviteCardJoinUrl(data.inviteUrl, window.location.origin) : "";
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
