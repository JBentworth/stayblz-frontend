import { useState } from "react";
import { Link } from "react-router-dom";
import { fmtDateTime } from "../appTime";
import { timeAgo } from "../components/community/api";
import { Avatar, Icon, Lightbox } from "../components/community/ui";
import type { PublicPost } from "./ogDocument";
import HorsePedigreeLine from "../horses/HorsePedigreeLine";

/** One public post, in the same card the feed uses. Guests get counts, not buttons. */
export function PublicPostCard({ post, linked }: { post: PublicPost; linked: boolean }) {
  const [viewer, setViewer] = useState<number | null>(null);
  const when = post.createdAt && !Number.isNaN(Date.parse(post.createdAt)) ? post.createdAt : "";
  const urls = post.images;
  return (
    <article className={`cm-post gx-glass${post.example ? " is-example" : ""}`}>
      {post.example && <p className="cm-example-flag">Example — sample post for review, not a real one</p>}
      <header className="cm-post-head">
        <div className="cm-post-author">
          {post.author.avatarUrl ? (
            <img className="cm-avatar" src={post.author.avatarUrl} alt="" width={42} height={42} />
          ) : (
            <Avatar id={post.id} name={post.author.name} size={42} />
          )}
          <span>
            <strong>{post.author.name}</strong>
            <small>
              {post.author.type && <>{post.author.type} · </>}
              {when && (
                <time dateTime={when} title={fmtDateTime(when, { dateStyle: "medium", timeStyle: "short" })}>
                  {timeAgo(when)}
                </time>
              )}
              {" · "}
              <Icon.Globe /> Public
            </small>
          </span>
        </div>
      </header>
      {post.text && <p className="cm-post-body">{post.text}</p>}
      {urls.length > 0 && (
        <div className={`cm-photos is-${Math.min(urls.length, 4)}`}>
          {urls.map((url, index) => (
            <button type="button" key={url} onClick={() => setViewer(index)} aria-label={`Open photo ${index + 1} of ${urls.length}`}>
              <img src={url} alt="" />
            </button>
          ))}
        </div>
      )}
      {post.horse &&
        (linked ? (
          <Link to={`/community/horses/${post.horse.id}`} className="cm-horse-chip">
            <span className="cm-horse-chip-icon"><Icon.Horse /></span>
            <span>
              <strong>{post.horse.name}</strong>
              <HorsePedigreeLine horse={post.horse} />
              <small>{post.horse.breed}</small>
            </span>
            <Icon.Arrow />
          </Link>
        ) : (
          <div className="cm-horse-chip">
            <span className="cm-horse-chip-icon"><Icon.Horse /></span>
            <span>
              <strong>{post.horse.name}</strong>
              <HorsePedigreeLine horse={post.horse} />
              <small>{post.horse.breed}</small>
            </span>
          </div>
        ))}
      <footer className="cm-post-actions" aria-label="Reactions">
        <span className="cm-action" aria-label={`${post.counts.likes} likes`}><Icon.Heart /> <span aria-hidden="true">{post.counts.likes}</span></span>
        <span className="cm-action" aria-label={`${post.counts.comments} comments`}><Icon.Comment /> <span aria-hidden="true">{post.counts.comments}</span></span>
        <span className="cm-action" aria-label={`${post.counts.shares} shares`}><Icon.Share /> <span aria-hidden="true">{post.counts.shares}</span></span>
      </footer>
      {viewer !== null && <Lightbox urls={urls} start={viewer} onClose={() => setViewer(null)} />}
    </article>
  );
}
