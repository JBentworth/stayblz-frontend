import { useEffect, useState } from "react";
import { useReproApi } from "./api";

export default function PrivateImage({
  stableId,
  mediaId,
  alt,
}: {
  stableId: string;
  mediaId: string;
  alt: string;
}) {
  const api = useReproApi(stableId);
  const [src, setSrc] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let gone = false;
    let objectUrl = "";
    setFailed(false);
    setSrc("");
    api
      .mediaBlob(mediaId)
      .then((blob) => {
        if (gone) return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      })
      .catch(() => {
        if (!gone) setFailed(true);
      });
    return () => {
      gone = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [api, mediaId]);

  if (failed) return <span className="rp-muted">Image unavailable</span>;
  if (!src) return <span className="rp-muted">Loading image…</span>;
  return <img src={src} alt={alt} />;
}
