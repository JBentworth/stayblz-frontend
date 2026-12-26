import { useEffect, useState } from "react";
import { useReproApi } from "./api";

export default function CameraFrame({
  stableId,
  cameraId,
  lastFrameAt,
  alt,
  className,
}: {
  stableId: string;
  cameraId: string;
  lastFrameAt?: string | null;
  alt: string;
  className?: string;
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
      .cameraFrameBlob(cameraId)
      .then((blob) => {
        if (gone) return;
        if (blob.type && !blob.type.startsWith("image/")) {
          setFailed(true);
          return;
        }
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
  }, [api, cameraId, lastFrameAt]);

  if (failed) return <span className={`rp-cam-frame is-empty ${className ?? ""}`}>No stall photo yet</span>;
  if (!src) return <span className={`rp-cam-frame is-empty ${className ?? ""}`}>Loading stall photo…</span>;
  return <img className={`rp-cam-frame ${className ?? ""}`} src={src} alt={alt} />;
}
