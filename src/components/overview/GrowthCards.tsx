import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../auth";
import { profileComplete } from "../../pages/Welcome";
import ProfileNudge from "../account/ProfileNudge";
import { dismissChecklist, loadGrowth, markVisit, type ChecklistStep, type GrowthSnapshot, type VisitItem } from "./growthApi";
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

export function SinceLastVisit() {
  const growth = useGrowth();
  const items = growth.items;
  return (
    <section className="gd-growth gx-glass" aria-labelledby="gd-since-title">
      <div className="gd-growth-head">
        <div>
          <span className="gd-growth-kicker">Since your last visit</span>
          <h2 id="gd-since-title">What's new</h2>
        </div>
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
  if (!growth.showChecklist) return <ProfileNudge />;
  const done = growth.steps.filter((step) => step.done).length;
  const total = growth.steps.length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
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
        <button type="button" className="gd-start-dismiss" disabled={growth.busy === "dismiss"} onClick={() => void growth.dismiss()}>
          Dismiss
        </button>
      </header>
      <ol className="gd-start-grid">
        {growth.steps.map((step) => {
          const className = step.done ? "is-done" : undefined;
          const inner = (
            <>
              <span className="gd-step-mark" aria-hidden="true">{step.done ? "✓" : ""}</span>
              <span>{step.label}</span>
            </>
          );
          return (
            <li key={step.key}>
              {step.href.startsWith("#") ? (
                <a className={className} href={step.href}>{inner}</a>
              ) : (
                <Link className={className} to={step.href}>{inner}</Link>
              )}
            </li>
          );
        })}
      </ol>
    </section>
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
