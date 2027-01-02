import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../auth";
import { canUse } from "../components/account/roles";
import { community, errorText, isTopEarner, money, type Person, type Post } from "../components/community/api";
import { exampleFeedPost, shareExamplesOn } from "../share/examples";
import { Avatar, Composer, Empty, FollowButton, Icon, PersonCard, PostCard, Skeletons, type ComposerHorse } from "../components/community/ui";
import { StayblzLoading } from "../components/StartupLoader";
import LoadNotice from "../components/load/LoadNotice";
import { runTimed, useTimedLoad } from "../components/load/useTimedLoad";
import { afterShellIdle } from "../shellIdle";
import { onAccountChange } from "../accountMemory";

type Scope = "all" | "following";
const SORTS = [
  { value: "followers", label: "Most followed" },
  { value: "active", label: "Recently active" },
  { value: "horses", label: "Most horses" },
  { value: "earnings", label: "Top earnings" },
  { value: "new", label: "Newest members" },
];

type FeedCache = { posts: Post[]; next: string | null };
const feedMemory = new Map<Scope, FeedCache>();
onAccountChange(() => feedMemory.clear());
const feedStoreKey = (scope: Scope) => `stayblz.load.community-feed.${scope}`;

function readFeedCache(scope: Scope): FeedCache | null {
  const held = feedMemory.get(scope);
  if (held) return held;
  try {
    const raw = sessionStorage.getItem(feedStoreKey(scope));
    if (!raw) return null;
    const value = JSON.parse(raw) as FeedCache;
    if (!Array.isArray(value?.posts)) return null;
    feedMemory.set(scope, value);
    return value;
  } catch {
    return null;
  }
}

function writeFeedCache(scope: Scope, value: FeedCache) {
  feedMemory.set(scope, value);
  try {
    sessionStorage.setItem(feedStoreKey(scope), JSON.stringify(value));
  } catch {
    /* A full session store still keeps the value for this visit. */
  }
}

/** /community — the social hub: everyone's posts, the Following feed, and the Members directory. */
export default function Feeds() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "members" ? "members" : "feed";
  const scope: Scope = params.get("scope") === "following" ? "following" : "all";
  const [me, setMe] = useState<Person | null>(null);
  const [myHorses, setMyHorses] = useState<ComposerHorse[]>([]);
  const [feedReady, setFeedReady] = useState(false);
  const [sideReady, setSideReady] = useState(false);

  useEffect(() => {
    setFeedReady(false);
    setSideReady(false);
  }, [scope, tab]);

  useEffect(() => {
    if (!feedReady) return;
    return afterShellIdle(() => setSideReady(true), 240);
  }, [feedReady]);

  useEffect(() => {
    let live = true;
    community
      .me()
      .then((r) => {
        if (live) setMe(r.person);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  // Composer horse tags wait until the feed has painted, so /horses cannot hold the skeleton.
  useEffect(() => {
    if (!sideReady || !me) return;
    let live = true;
    community
      .personHorses(me.id)
      .then((h) => {
        if (!live) return;
        setMyHorses(
          h.horses.map((x) => ({
            id: x.id,
            name: x.name,
            sire: x.sire,
            dam: x.dam,
            damSire: x.damSire,
            breed: x.breed,
            sex: x.sex,
            foaledYear: x.foaledYear,
            color: x.color,
            location: x.location,
            description: x.description,
            trainer: x.trainer,
            status: x.status,
          })),
        );
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [sideReady, me]);

  const setTab = (t: "feed" | "members") => setParams(t === "feed" ? {} : { tab: t });
  const setScope = (s: Scope) => setParams(s === "all" ? {} : { scope: s }, { replace: true });

  return (
    <div className="cm cm-feeds">
      <header className="cm-hero gx-glass">
        <div className="cm-hero-main">
          <span className="cm-kicker"><span className="cm-pulse" aria-hidden="true" /> Stayblz community</span>
          <h1>{tab === "members" ? "Members" : "Community"}<span>.</span></h1>
          <p>Horse updates, race results and news from owners and trainers across Stayblz. Follow people to keep up with their stable.</p>
        </div>
        <nav className="cm-seg cm-hero-tabs" aria-label="Community sections">
          <button type="button" aria-pressed={tab === "feed"} onClick={() => setTab("feed")}><Icon.Comment /> Feed</button>
          <button type="button" aria-pressed={tab === "members"} onClick={() => setTab("members")}><Icon.Users /> Members</button>
        </nav>
      </header>

      {tab === "feed" ? (
        <div className="cm-feed-layout">
          <main className="cm-feed-main">
            <div className="cm-seg cm-scope" role="group" aria-label="Which posts">
              <button type="button" aria-pressed={scope === "all"} onClick={() => setScope("all")}>Everyone</button>
              <button type="button" aria-pressed={scope === "following"} onClick={() => setScope("following")}>Following</button>
            </div>
            <FeedList
              key={scope}
              scope={scope}
              onReady={() => setFeedReady(true)}
              renderComposer={(onPosted) =>
                user && (
                  <Composer
                    me={{ id: user.id, name: user.displayName }}
                    horses={myHorses}
                    isStaff={canUse(user, "admin")}
                    onPosted={onPosted}
                  />
                )
              }
            />
          </main>
          <aside className="cm-feed-side" aria-label="Your community">
            <MeCard me={me} />
            {sideReady ? (
              <>
                <TopOwners title="People to follow" sort="followers" />
                <TopOwners title="Top earners" sort="earnings" showEarnings />
              </>
            ) : (
              <>
                <section className="cm-card gx-glass">
                  <Skeletons count={1} />
                </section>
                <section className="cm-card gx-glass">
                  <Skeletons count={1} />
                </section>
              </>
            )}
          </aside>
        </div>
      ) : (
        <Members />
      )}
    </div>
  );
}

/* ============================== Feed list ============================== */

function FeedList({
  scope,
  renderComposer,
  onReady,
}: {
  scope: Scope;
  renderComposer: (onPosted: (p: Post) => void) => React.ReactNode;
  onReady?: () => void;
}) {
  const cached = readFeedCache(scope);
  const [posts, setPosts] = useState<Post[] | null>(cached?.posts ?? null);
  const [next, setNext] = useState<string | null>(cached?.next ?? null);
  const [error, setError] = useState("");
  const [loadingMore, setLoadingMore] = useState(false);
  const [fresh, setFresh] = useState(0);
  const newest = useRef<string | null>(cached?.posts.find((item) => !item.example)?.createdAt ?? cached?.posts[0]?.createdAt ?? null);
  const sentinel = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const examples = shareExamplesOn();
    const withExample = (list: Post[]) => {
      if (!examples) return list;
      const sample = exampleFeedPost();
      return [sample, ...list.filter((item) => item.id !== sample.id)];
    };
    try {
      const r = await runTimed((signal) => community.feed(scope, null, signal));
      const posts = withExample(r.posts);
      setPosts(posts);
      setNext(r.next);
      writeFeedCache(scope, { posts, next: r.next });
      setFresh(0);
      newest.current = posts.find((item) => !item.example)?.createdAt ?? posts[0]?.createdAt ?? new Date().toISOString();
      setError("");
    } catch (e) {
      if (examples) {
        setPosts([exampleFeedPost()]);
        setNext(null);
        setError("");
        return;
      }
      setError(e instanceof Error && e.message ? e.message : errorText(e, "The feed couldn't be loaded."));
    }
  }, [scope]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (posts !== null || error) onReady?.();
  }, [posts, error, onReady]);

  // Every minute, check for newer posts and offer them (instead of moving the page under the reader).
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState !== "visible" || !newest.current) return;
      community.newCount(scope, newest.current).then((r) => setFresh(r.count)).catch(() => undefined);
    }, 60_000);
    return () => window.clearInterval(id);
  }, [scope]);

  const more = useCallback(async () => {
    if (!next || loadingMore) return;
    setLoadingMore(true);
    try {
      const r = await community.feed(scope, next);
      setPosts((p) => [...(p ?? []), ...r.posts.filter((x) => !(p ?? []).some((y) => y.id === x.id))]);
      setNext(r.next);
    } catch {
      /* the button stays for a retry */
    } finally {
      setLoadingMore(false);
    }
  }, [next, loadingMore, scope]);

  // Infinite scroll, with a button as a fallback.
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !next) return;
    const io = new IntersectionObserver((entries) => entries[0]?.isIntersecting && void more(), { rootMargin: "600px" });
    io.observe(el);
    return () => io.disconnect();
  }, [next, more]);

  return (
    <div className="cm-stack">
      {renderComposer((p) => setPosts((l) => [p, ...(l ?? [])]))}
      {fresh > 0 && (
        <button type="button" className="cm-fresh" onClick={() => { window.scrollTo({ top: 0, behavior: "smooth" }); void load(); }}>
          ↑ {fresh} new post{fresh === 1 ? "" : "s"}
        </button>
      )}
      <LoadNotice loading={posts === null && !error} error={posts === null ? error : ""} hasData={!!posts?.length} loadingText="Loading the feed…" onRetry={() => void load()} />
      {error && posts && posts.length > 0 && <LoadNotice loading={false} error={error} hasData loadingText="Loading the feed…" onRetry={() => void load()} />}
      {posts === null ? null : posts.length ? (
        <>
          {posts.map((p) => (
            <PostCard key={p.id} post={p} onRemoved={(id) => setPosts((l) => (l ?? []).filter((x) => x.id !== id))} />
          ))}
          <div ref={sentinel} />
          {next ? (
            <button type="button" className="cm-btn cm-more" onClick={() => void more()} disabled={loadingMore}>{loadingMore ? "Loading…" : "Show more"}</button>
          ) : posts.some((item) => !item.example) ? (
            <p className="cm-end">You're all caught up.</p>
          ) : null}
        </>
      ) : scope === "following" ? (
        <Empty icon={<Icon.Users />} title="Your Following feed is empty">
          <p>Follow owners to see their posts, new horses and race results here.</p>
          <Link className="cm-btn cm-btn-primary" to="/community?tab=members">Find people to follow</Link>
        </Empty>
      ) : (
        <Empty icon={<Icon.Comment />} title="No posts yet">
          <p>Be the first to share a horse update with the community.</p>
        </Empty>
      )}
    </div>
  );
}

/* ============================== Side cards ============================== */

function MeCard({ me }: { me: Person | null }) {
  if (!me)
    return (
      <section className="cm-card gx-glass cm-me">
        <Skeletons count={1} />
      </section>
    );
  return (
    <section className="cm-card gx-glass cm-me">
      <Link to={`/community/people/${me.id}`} className="cm-me-id">
        <Avatar id={me.id} name={me.name} size={48} />
        <span>
          <strong>{me.name}</strong>
          <small>{me.headline || "Add a headline in My horses"}</small>
        </span>
      </Link>
      <dl className="cm-me-stats">
        <div><dt>Horses</dt><dd>{me.horses}</dd></div>
        <div><dt>Followers</dt><dd>{me.followers}</dd></div>
        <div><dt>Following</dt><dd>{me.followingCount}</dd></div>
      </dl>
      <div className="cm-me-earn">
        <span>Your earnings</span>
        <strong>{money(me.earningsCents)}</strong>
      </div>
      <Link className="cm-btn cm-btn-primary cm-block" to="/account/horses"><Icon.Horse /> Manage my horses</Link>
    </section>
  );
}

async function loadTopEarners(signal: AbortSignal) {
  const listed = await community.people({ sort: "earnings", page: 1 }, signal);
  return listed.people
    .filter((person) => !person.me && isTopEarner(person.earningsCents))
    .sort((a, b) => (b.earningsCents ?? 0) - (a.earningsCents ?? 0))
    .slice(0, 5);
}

function TopOwners({ title, sort, showEarnings }: { title: string; sort: string; showEarnings?: boolean }) {
  const load = useTimedLoad(
    `people:${sort}:${showEarnings ? "earn-v2" : "follow"}`,
    (signal) =>
      showEarnings
        ? loadTopEarners(signal)
        : community.people({ sort, page: 1 }, signal).then((r) => r.people.filter((p) => !p.me && !p.isFollowing).slice(0, 5)),
    [sort, showEarnings],
  );
  const people = load.data;
  if (people && !people.length && !load.error) return null;
  const showList = !!people?.length && !load.error;
  const showError = !!load.error && !showList;
  if (!showEarnings && showError && !load.loading) {
    return (
      <section className="cm-card gx-glass">
        <div className="cm-card-head">
          <h2>{title}</h2>
        </div>
        <LoadNotice loading={false} error={load.error} hasData={false} loadingText={`Loading ${title.toLowerCase()}…`} onRetry={load.retry} />
      </section>
    );
  }
  return (
    <section className="cm-card gx-glass">
      <div className="cm-card-head">
        <h2>{title}</h2>
        <Link className="cm-link" to={`/community?tab=members&sort=${sort}`}>See all</Link>
      </div>
      {showList ? null : (
        <LoadNotice loading={load.loading} error={showError ? load.error : ""} hasData={false} loadingText={`Loading ${title.toLowerCase()}…`} onRetry={load.retry} />
      )}
      {showList ? (
        <ol className="cm-rank">
          {people!.map((p, i) => (
            <li key={p.id}>
              <span className="cm-rank-n">{i + 1}</span>
              <Link to={`/community/people/${p.id}`} className="cm-rank-id">
                <Avatar id={p.id} name={p.name} size={34} />
                <span>
                  <strong>{p.name}</strong>
                  <small>{showEarnings ? money(p.earningsCents, true) : sort === "followers" ? `${p.followers} follower${p.followers === 1 ? "" : "s"}` : `${p.horses} horse${p.horses === 1 ? "" : "s"}`}</small>
                </span>
              </Link>
              <FollowButton personId={p.id} isFollowing={p.isFollowing} size="sm" />
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  );
}

/* ============================== Members directory ============================== */

function Members() {
  const [params, setParams] = useSearchParams();
  const sort = SORTS.some((s) => s.value === params.get("sort")) ? params.get("sort")! : "followers";
  const urlQ = params.get("q") ?? "";
  const rawPage = Number(params.get("page") ?? 1);
  const page = Number.isSafeInteger(rawPage) && rawPage >= 1 && rawPage <= 500 ? rawPage : 1;
  const [q, setQ] = useState(urlQ);
  const [people, setPeople] = useState<Person[] | null>(null);
  const [hasNext, setHasNext] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const topRef = useRef<HTMLElement>(null);

  // Typing waits for a pause before searching; the search lives in the address. A new search starts at page 1.
  useEffect(() => {
    if (q.trim() === urlQ) return;
    const t = window.setTimeout(() => {
      const nextParams = new URLSearchParams(params);
      if (q.trim()) nextParams.set("q", q.trim());
      else nextParams.delete("q");
      nextParams.delete("page");
      setParams(nextParams, { replace: true });
    }, 300);
    return () => window.clearTimeout(t);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const c = new AbortController();
    setPeople(null);
    community
      .people({ q: urlQ, sort, page }, c.signal)
      .then((r) => {
        setPeople(r.people);
        setHasNext(r.hasNext);
        setError("");
      })
      .catch((e) => {
        if (c.signal.aborted) return;
        setError(errorText(e, "Members couldn't be loaded."));
        setPeople([]);
        setHasNext(false);
      });
    return () => c.abort();
  }, [urlQ, sort, page, attempt]);

  function goTo(p: number) {
    const n = new URLSearchParams(params);
    if (p > 1) n.set("page", String(p));
    else n.delete("page");
    setParams(n);
    topRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }

  return (
    <section className="cm-members" aria-label="Members" ref={topRef}>
      <div className="cm-toolbar gx-glass">
        <label className="cm-search">
          <Icon.Search />
          <input type="search" value={q} maxLength={60} placeholder="Search owners by name or headline" aria-label="Search members" onChange={(e) => setQ(e.target.value)} />
        </label>
        <label className="cm-select">
          <span>Sort</span>
          <select
            value={sort}
            onChange={(e) => {
              const n = new URLSearchParams(params);
              n.set("sort", e.target.value);
              n.delete("page");
              setParams(n, { replace: true });
            }}
          >
            {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </label>
      </div>
      {error && (
        <div className="cm-error" role="alert">
          <p>{error}</p>
          <button type="button" className="cm-btn" onClick={() => setAttempt((n) => n + 1)}>Retry</button>
        </div>
      )}
      {people === null ? (
        <StayblzLoading label="Searching members…" />
      ) : people.length ? (
        <div className="cm-grid">
          {people.map((p) => (
            <PersonCard key={p.id} person={p} onFollow={(u) => setPeople((l) => (l ?? []).map((x) => (x.id === u.id ? u : x)))} />
          ))}
        </div>
      ) : error ? null : page > 1 ? (
        <Empty icon={<Icon.Users />} title="No members on this page" />
      ) : (
        <Empty icon={<Icon.Search />} title={urlQ ? `No members match “${urlQ}”` : "No members to show yet"} />
      )}
      {(page > 1 || hasNext) && (
        <nav className="cm-pager" aria-label="Members pages">
          <button type="button" className="cm-btn" onClick={() => goTo(page - 1)} disabled={page <= 1 || people === null}>← Previous</button>
          <span aria-current="page">Page {page}</span>
          <button type="button" className="cm-btn" onClick={() => goTo(page + 1)} disabled={!hasNext || people === null}>Next →</button>
        </nav>
      )}
    </section>
  );
}
