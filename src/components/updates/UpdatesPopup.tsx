import { useState } from "react";
import { Link } from "react-router-dom";
import BriefNotice from "../ui/BriefNotice";
import { useUpdates } from "./UpdatesContext";

/**
 * After sign-in, the newest unread post shows once as a small note in the corner ("New on Stayblz: …  Read"), only
 * inside the signed-in layout — never a dialog over the page (user, 2026-12-09: pop-ups were too distracting).
 * × marks it seen; people can turn these notes off for good.
 */
export default function UpdatesPopup() {
  const { unread, popupOn, markSeen, setPopup } = useUpdates();
  const [closed, setClosed] = useState(false);
  const post = unread.find((candidate) => candidate.popup);
  if (!post || !popupOn || closed) return null;
  const dismiss = () => {
    setClosed(true);
    void markSeen();
  };
  if (typeof navigator !== "undefined" && navigator.webdriver && sessionStorage.getItem("stayblz.screenshot") === "1") return null;
  return (
    <BriefNotice key={post.slug} inline seconds={8} title="New on Stayblz:" icon={<span>✦</span>} onClose={dismiss}>
      {post.title}{" "}
      <Link className="brief-notice-link" to={`/updates/${post.slug}`} onClick={dismiss}>
        Read
      </Link>
      {" · "}
      <button
        type="button"
        className="brief-notice-link"
        onClick={() => {
          setClosed(true);
          // One save: turning the notes off also marks every post seen.
          void setPopup(false);
        }}
      >
        Don't show these
      </button>
    </BriefNotice>
  );
}
