import { useRef, useState } from "react";

export default function MareThumb({
  name,
  src,
  size = 56,
  camera = false,
  onOpen,
  onUpload,
}: {
  name: string;
  src: string | null;
  size?: number;
  camera?: boolean;
  onOpen?: () => void;
  onUpload?: (file: File) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const showPhoto = !!src && failed !== src;
  const label = showPhoto ? `Photo of ${name}` : `Add a photo of ${name}`;

  const body = showPhoto ? (
    <img src={src} alt="" onError={() => setFailed(src)} />
  ) : (
    <span className="rp-mare-thumb-camera" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.2l1.1-1.6A1.5 1.5 0 0 1 10 3.7h4a1.5 1.5 0 0 1 1.2.7L16.3 6h1.2A2.5 2.5 0 0 1 20 8.5v8A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5v-8Z" />
        <circle cx="12" cy="12.2" r="3.1" />
      </svg>
    </span>
  );

  return (
    <span className="rp-mare-thumb-wrap" style={{ width: size, height: size }}>
      {onOpen ? (
        <button type="button" className={`rp-mare-thumb${showPhoto ? " has-photo" : ""}`} aria-label={label} onClick={onOpen}>
          {body}
        </button>
      ) : (
        <span className={`rp-mare-thumb${showPhoto ? " has-photo" : ""}`} aria-hidden={!showPhoto}>
          {body}
        </span>
      )}
      {camera && onUpload ? (
        <>
          <button
            type="button"
            className="rp-mare-thumb-cam"
            aria-label={`Upload or change photo of ${name}`}
            onClick={(event) => {
              event.stopPropagation();
              input.current?.click();
            }}
          >
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.2l1.1-1.6A1.5 1.5 0 0 1 10 3.7h4a1.5 1.5 0 0 1 1.2.7L16.3 6h1.2A2.5 2.5 0 0 1 20 8.5v8A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5v-8Z" />
              <circle cx="12" cy="12.2" r="3.1" />
            </svg>
          </button>
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            hidden
            aria-label={`Choose a photo of ${name}`}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) onUpload(file);
            }}
          />
        </>
      ) : null}
    </span>
  );
}
