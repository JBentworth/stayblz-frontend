import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { api, ApiError } from "../api";
import { useAuth } from "../auth";
import { allowedDestination } from "../authDestination";
import usePublicMotion from "../components/usePublicMotion";
import PublicHeader from "../components/PublicHeader";
import PublicFooter from "../components/PublicFooter";
import BackButton from "../components/ui/BackButton";
import { errorText, type Post } from "../components/community/api";
import { Empty, Icon, PostCard, Skeletons } from "../components/community/ui";
import { examplePublicPost, EXAMPLE_POST_ID, shareExamplesOn } from "../share/examples";
import { attributionSearch, POST_ID } from "../share/links";
import { parsePublicPost, type PublicPost } from "../share/ogDocument";
import { PublicPostCard } from "../share/PublicPostCard";
import HorsePastRaces from "../races/HorsePastRaces";
import "./landing.css";
import "./faq.css";
import "./public-post.css";

/**
 * /p/:id — the page a shared link opens.
 * Signed out: the post and a join / sign-in pair that keeps ref and utm_*.
 * Signed in: the usual post, with a link back to Feeds.
 */
export default function PublicPost() {
  const { user } = useAuth();
  const { id = "" } = useParams();
  const location = useLocation();
  const [post, setPost] = useState<PublicPost | null>(null);
  const [memberPost, setMemberPost] = useState<Post | null>(null);
  const [phase, setPhase] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [message, setMessage] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setPhase("loading");
    setPost(null);
    setMemberPost(null);
    setMessage("");
    const sample = shareExamplesOn() && id === EXAMPLE_POST_ID ? { ...examplePublicPost(), example: true } : null;
    if (!POST_ID.test(id)) {
      setPhase("missing");
      return () => controller.abort();
    }
    const publicCall = sample
      ? Promise.resolve(sample)
      : api
          .get<unknown>(`/api/public/posts/${encodeURIComponent(id)}`, { signal: controller.signal })
          .then((body) => parsePublicPost(body))
          .catch((error: unknown) => {
            if (controller.signal.aborted) return null;
            if (error instanceof ApiError && error.status === 404) return null;
            throw error;
          });
    const memberCall = user
      ? api
          .get<{ post?: Post }>(`/api/community/posts/${encodeURIComponent(id)}`, { signal: controller.signal })
          .then((body) => body.post ?? null)
          .catch(() => null)
      : Promise.resolve(null);
    Promise.all([publicCall, memberCall])
      .then(([shared, member]) => {
        if (controller.signal.aborted) return;
        if (member) setMemberPost(shared ? { ...member, shareable: true, public: true } : member);
        if (shared) setPost(shared);
        setPhase(shared || member ? "ready" : "missing");
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setMessage(errorText(error, "This post couldn't be loaded."));
        setPhase("error");
      });
    return () => controller.abort();
  }, [id, user]);

  const search = attributionSearch(location.search);
  const back = `/p/${id}${search}`;
  const destination = allowedDestination(back) ? back : "/dashboard";
  const accountState = { destination, intent: "read a shared post" };

  const body = (
    <div className="pp-column">
      {phase === "loading" && (
        <div className="cm">
          <Skeletons count={1} />
        </div>
      )}
      {phase === "error" && (
        <div className="cm">
          <Empty icon={<Icon.Lock />} title="This post couldn't be loaded">
            <p>{message}</p>
          </Empty>
        </div>
      )}
      {phase === "missing" && (
        <div className="cm">
          <Empty icon={<Icon.Lock />} title="This post isn't available">
            <p>It may have been removed, or it isn't shared publicly.</p>
          </Empty>
        </div>
      )}
      {phase === "ready" && user && memberPost && (
        <div className="cm">
          <Link className="pp-feed-link" to="/community">Back to Feeds</Link>
          <PostCard post={memberPost} />
          {memberPost.horse?.name ? <HorsePastRaces horseId={memberPost.horse.id} name={memberPost.horse.name} breed={memberPost.horse.breed} /> : null}
        </div>
      )}
      {phase === "ready" && (!user || !memberPost) && post && (
        <div className="cm">
          {user && <Link className="pp-feed-link" to="/community">Back to Feeds</Link>}
          <PublicPostCard post={post} linked={!!user} />
          {post.horse?.name ? <HorsePastRaces horseId={post.horse.id} name={post.horse.name} breed={post.horse.breed} /> : null}
        </div>
      )}
      {!user && phase !== "loading" && (
        <aside className="pp-join gx-glass" aria-labelledby="pp-join-title">
          <p className="pp-join-kicker">Free account</p>
          <h2 id="pp-join-title">Join Stayblz free</h2>
          <p>Follow horses and the people around them, post your own updates, and keep a stable in one place.</p>
          <Link className="ld-button ld-button-gold pp-join-cta" to={{ pathname: "/signup", search }} state={accountState}>
            Join Stayblz free
          </Link>
          <p className="pp-join-sign">
            Already on Stayblz?{" "}
            <Link to={{ pathname: "/login", search }} state={accountState}>
              Sign in
            </Link>
          </p>
        </aside>
      )}
    </div>
  );

  if (user) return <div className="pp-signed-in">{body}</div>;
  return <GuestShell>{body}</GuestShell>;
}

function GuestShell({ children }: { children: ReactNode }) {
  const pageRef = usePublicMotion();
  return (
    <div className="landing gx-layer gx-public" id="top" ref={pageRef}>
      <a className="ld-skip" href="#post-main">Skip to the post</a>
      <PublicHeader />
      <main className="faq-main" id="post-main">
        <BackButton className="legal-back public-back" signedIn={false} />
        {children}
      </main>
      <PublicFooter />
    </div>
  );
}
