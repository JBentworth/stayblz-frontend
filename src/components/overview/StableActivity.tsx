import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useWorkspace, useStableApi, StableGate } from "../../workspace";
import type { BarnInventory } from "../../barnInventory";
import type {
  ConversationPreview,
  InventoryItem,
  TrackedHorse,
} from "../../types";
import { barnStatus, isInTraining, isRaceReady, isRecovering } from "../../barnStatus";
import { OverviewSection } from "./RacingSections";
import { useAuth } from "../../auth";
import { accountDraftKey, useDraft } from "../ui/useDraft";
import { fmtDate } from "../../appTime";
import HorsePedigreeLine from "../../horses/HorsePedigreeLine";
import { api as accountApi } from "../../api";
import { raceWatch, type WatchHorse } from "./raceWatch";

interface Post {
  id: string;
  author: string;
  role: string;
  body: string;
  createdAt: string;
}
function list<T>(value: T[] | undefined): T[] {
  if (!Array.isArray(value)) throw new Error("Invalid stable response.");
  return value;
}
export default function StableActivity({ barn }: { barn: BarnInventory }) {
  const { active: stable } = useWorkspace();
  const api = useStableApi();
  const hasStable = !!stable;
  const [posts, setPosts] = useState<Post[]>([]);
  const [messages, setMessages] = useState<(ConversationPreview & { href: string })[]>([]);
  const inventory = barn.items as InventoryItem[] | null;
  const [horses, setHorses] = useState<TrackedHorse[] | null>(null);
  const [watched, setWatched] = useState<WatchHorse[] | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [loading, setLoading] = useState(hasStable);
  const [retry, setRetry] = useState(0);
  const { user } = useAuth();
  // The feed post being written is kept per stable on this device until it's posted.
  const [draft, setDraft] = useDraft(stable?.id ? accountDraftKey(user?.id, `feed.${stable.id}`) : null, "");
  const [posting, setPosting] = useState(false);
  const [postError, setPostError] = useState("");
  useEffect(() => {
    if (!hasStable) return;
    const controller = new AbortController();
    setLoading(true);
    setErrors([]);
    const requests = [
      api
        .get<{ posts: Post[] }>("/api/feed", { signal: controller.signal, background: true })
        .then((d) => {
          if (!controller.signal.aborted) setPosts(list(d.posts));
        }),
      Promise.all([
        api
          .get<{ conversations: ConversationPreview[] }>("/api/team-messages", {
            signal: controller.signal,
            background: true,
          })
          .then((d) => list(d.conversations).map((row) => ({ ...row, href: `/team-messages/${row.id}` }))),
        accountApi
          .get<{ conversations: ConversationPreview[] }>("/api/messages", {
            signal: controller.signal,
            background: true,
          })
          .then((d) => list(d.conversations).map((row) => ({ ...row, href: `/messages/${row.id}` })))
          .catch(() => [] as (ConversationPreview & { href: string })[]),
      ]).then(([team, personal]) => {
        if (controller.signal.aborted) return;
        const seen = new Set<string>();
        const merged = [...team, ...personal].filter((row) => {
          if (seen.has(row.id)) return false;
          seen.add(row.id);
          return true;
        });
        setMessages(merged);
      }),
      api
        .get<{ horses: TrackedHorse[] }>("/api/horses", {
          signal: controller.signal,
          background: true,
        })
        .then((d) => {
          if (!controller.signal.aborted) setHorses(list(d.horses));
        }),
      raceWatch(controller.signal, false, true)
        .then((body) => {
          if (!controller.signal.aborted) setWatched(Array.isArray(body.horses) ? body.horses : []);
        })
        .catch(() => {
          if (!controller.signal.aborted) setWatched([]);
        }),
    ];
    void Promise.allSettled(requests).then((results) => {
      if (controller.signal.aborted) return;
      const names = ["Stable feed", "Messages", "Horse tracker", "Race watch"];
      setErrors(
        results.flatMap((r, i) =>
          r.status === "rejected" ? [`${names[i]} could not be loaded.`] : [],
        ),
      );
      setLoading(false);
    });
    return () => controller.abort();
  }, [hasStable, api, retry]);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!draft.trim() || posting) return;
    setPosting(true);
    setPostError("");
    try {
      const d = await api.post<{ post: Post }>("/api/feed", {
        body: draft.trim(),
      });
      setPosts((old) => [d.post, ...old]);
      setDraft("");
    } catch (reason) {
      setPostError(
        reason instanceof Error
          ? reason.message
          : "Your update could not be saved.",
      );
    } finally {
      setPosting(false);
    }
  }
  return (
    <OverviewSection
      id="stable-activity"
      number="01"
      title="Stable updates"
      subtitle="People, horses & the day’s work"
    >
      {!hasStable ? (
        <StableGate>
          <span />
        </StableGate>
      ) : (
        <>
          <div className="ov-stable-stats">
            {[
              ["Horses in stable", inventory?.length, "/inventory"],
              [
                "Race ready",
                inventory?.filter((item) => isRaceReady(barnStatus(item.status, horses?.find((horse) => horse.id === item.id)?.status))).length,
                "/tracker",
              ],
              [
                "In training",
                inventory?.filter((item) => isInTraining(barnStatus(item.status, horses?.find((horse) => horse.id === item.id)?.status))).length,
                "/tracker",
              ],
              [
                "Recovering",
                inventory?.filter((item) => isRecovering(barnStatus(item.status, horses?.find((horse) => horse.id === item.id)?.status))).length,
                "/tracker",
              ],
            ].map(([label, value, to]) => (
              <Link key={label} to={String(to)}>
                <strong>{value ?? "—"}</strong>
                <span>{label}</span>
              </Link>
            ))}
          </div>
          {(errors.length > 0 || barn.error) && (
            <div className="ov-load-error">
              <p role="status">{[barn.error ? "Inventory could not be loaded." : "", ...errors].filter(Boolean).join(" ")}</p>
              <button
                className="ws-button"
                disabled={loading || barn.loading}
                onClick={() => {
                  barn.reload();
                  setRetry((n) => n + 1);
                }}
              >
                Retry stable data
              </button>
            </div>
          )}
          <div className="ov-stable-grid">
            <div>
              <h3>Stable feed</h3>
              <form className="ov-composer" onSubmit={submit}>
                <textarea
                  disabled={posting}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  maxLength={500}
                  aria-label="Write a feed post"
                  placeholder="Share an update with the stable…"
                />
                <div>
                  <span>{draft.length}/500</span>
                  <button
                    className="ws-button"
                    disabled={posting || !draft.trim()}
                  >
                    {posting ? "Posting…" : "Post"}
                  </button>
                </div>
              </form>
              {postError && (
                <p className="form-error" role="alert">
                  {postError}
                </p>
              )}
              {posts.slice(0, 5).map((p) => (
                <article className="ov-post" key={p.id}>
                  <div>
                    <strong>{p.author}</strong>
                    <span>{p.role}</span>
                  </div>
                  <p>{p.body}</p>
                  <time>
                    {Number.isFinite(Date.parse(p.createdAt))
                      ? fmtDate(p.createdAt)
                      : ""}
                  </time>
                </article>
              ))}
              {!posts.length && (
                <p className="ov-footnote">
                  {loading
                    ? "Loading updates…"
                    : errors.includes("Stable feed could not be loaded.")
                      ? "Feed unavailable."
                      : "No updates yet."}
                </p>
              )}
              {posts.length > 5 && (
                <details className="ov-older-posts">
                  <summary>Older updates ({posts.length - 5})</summary>
                  {posts.slice(5).map((p) => (
                    <article className="ov-post" key={p.id}>
                      <strong>{p.author}</strong>
                      <p>{p.body}</p>
                    </article>
                  ))}
                </details>
              )}
            </div>
            <div>
              <h3>
                Messages <Link to="/team-messages">Open ↗</Link>
              </h3>
              {messages.slice(0, 3).map((m) => (
                <Link className="ov-message" key={`${m.href}-${m.id}`} to={m.href}>
                  <strong>
                    {m.title}
                    {m.unread && <span>New</span>}
                  </strong>
                  <p>{m.lastMessage}</p>
                </Link>
              ))}
              {!messages.length && (
                <p className="ov-footnote">
                  {loading
                    ? "Loading messages…"
                    : errors.includes("Messages could not be loaded.")
                      ? "Messages unavailable."
                      : "No conversations yet."}
                </p>
              )}
              <p className="ov-footnote">
                Private conversations are visible only to their participants.
              </p>
              <h3 className="ov-engagement-heading">Upcoming races</h3>
              {(() => {
                const entered = (watched ?? [])
                  .filter((horse) => horse.race?.nextEntry)
                  .map((horse) => ({
                    key: horse.key,
                    name: horse.name,
                    detail: [horse.race?.nextEntry?.track, horse.race?.nextEntry?.raceNumber ? `Race ${horse.race.nextEntry.raceNumber}` : ""]
                      .filter(Boolean)
                      .join(" · "),
                    horse,
                  }));
                const barnUpcoming = (horses ?? [])
                  .filter((horse) => horse.nextRace)
                  .filter((horse) => !entered.some((row) => row.name === horse.name))
                  .map((horse) => ({
                    key: horse.id,
                    name: horse.name,
                    detail: horse.nextRace ?? "",
                    horse,
                  }));
                const upcoming = [...entered, ...barnUpcoming].slice(0, 4);
                const ready = watched !== null || horses !== null;
                return (
                  <>
                    {upcoming.map((row) => (
                      <Link key={row.key} className="ov-message" to="/tracker">
                        <strong>{row.name}</strong>
                        <HorsePedigreeLine horse={row.horse} />
                        <p>{row.detail}</p>
                      </Link>
                    ))}
                    {ready && upcoming.length === 0 && (
                      <p className="ov-footnote">No upcoming races added.</p>
                    )}
                  </>
                );
              })()}
            </div>
          </div>
        </>
      )}
    </OverviewSection>
  );
}
