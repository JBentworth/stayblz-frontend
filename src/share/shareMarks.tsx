import type { ShareNetwork } from "./links";

/**
 * Official network marks, drawn here (no CDN). Colors are each brand's own, not recolored
 * to Stayblz green: Facebook #0866FF, LinkedIn #0A66C2, WhatsApp #25D366. The X mark stays
 * black on a light page and white on a dark page, which is the allowed lockup. Text, email,
 * and copy use the same 18px slot in the Stayblz stroke style.
 */
export function ShareMark({ id }: { id: ShareNetwork | "native" | "chat" }) {
  if (id === "facebook") return <Facebook />;
  if (id === "x") return <XMark />;
  if (id === "linkedin") return <LinkedIn />;
  if (id === "whatsapp") return <WhatsApp />;
  if (id === "sms") return <TextMark />;
  if (id === "email") return <EmailMark />;
  if (id === "chat") return <ChatMark />;
  return <CopyMark />;
}

const box = { width: 18, height: 18, viewBox: "0 0 24 24", "aria-hidden": true as const };

function Facebook() {
  return (
    <svg {...box}>
      <circle cx="12" cy="12" r="12" fill="#0866FF" />
      <path
        fill="#fff"
        d="M13.55 19.2v-5.05h1.7l.25-1.97h-1.95V10.9c0-.57.16-.96.97-.96h1.04V8.15c-.18-.02-.8-.08-1.52-.08-1.5 0-2.53.92-2.53 2.6v1.51H9.7v1.97h1.81v5.05h2.04z"
      />
    </svg>
  );
}

function XMark() {
  return (
    <svg className="cm-share-x" {...box} viewBox="0 0 24 24">
      <path fill="currentColor" d="M14.23 10.16 22.98 0h-2.07l-7.59 8.82L7.1 0H.26l9.17 13.34L.26 24h2.07l8.01-9.32L16.44 24h6.84L14.23 10.16Zm-2.84 3.3-.93-1.33L3.08 1.56h3.18l5.96 8.53.93 1.33 7.75 11.08h-3.18l-6.33-9.04Z" />
    </svg>
  );
}

function LinkedIn() {
  return (
    <svg {...box}>
      <rect width="24" height="24" rx="3" fill="#0A66C2" />
      <path
        fill="#fff"
        d="M6.7 9.4H4.4V19h2.3V9.4zM5.54 4.6a1.34 1.34 0 1 0 .02 2.68 1.34 1.34 0 0 0-.02-2.68zM19.6 19h-2.3v-4.66c0-1.11-.02-2.54-1.55-2.54-1.55 0-1.79 1.21-1.79 2.46V19h-2.3V9.4h2.2v1.31h.04c.31-.58 1.06-1.2 2.18-1.2 2.33 0 2.76 1.53 2.76 3.53V19z"
      />
    </svg>
  );
}

function WhatsApp() {
  return (
    <svg {...box}>
      <path
        fill="#25D366"
        d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.08-.3-.15-1.26-.46-2.39-1.48-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.14.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51-.17-.01-.37-.01-.57-.01-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.87 1.21 3.07.15.2 2.1 3.2 5.08 4.49.71.3 1.26.49 1.69.62.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35m-5.42 7.4h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.23-.37a9.86 9.86 0 0 1-1.51-5.26c0-5.45 4.44-9.88 9.89-9.88 2.64 0 5.12 1.03 6.99 2.9a9.82 9.82 0 0 1 2.89 6.99c0 5.45-4.43 9.88-9.88 9.88m8.41-18.3A11.82 11.82 0 0 0 12.05 0C5.5 0 .16 5.34.16 11.89c0 2.1.55 4.14 1.59 5.95L.06 24l6.3-1.65a11.88 11.88 0 0 0 5.69 1.45h.0c6.55 0 11.89-5.34 11.9-11.9a11.82 11.82 0 0 0-3.48-8.41z"
      />
    </svg>
  );
}

function TextMark() {
  return (
    <svg {...box} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="7" y="2.5" width="10" height="19" rx="2.2" />
      <path d="M10 18.5h4" />
    </svg>
  );
}

function EmailMark() {
  return (
    <svg {...box} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="5" width="18" height="14" rx="2.2" />
      <path d="m4 7 8 6 8-6" />
    </svg>
  );
}

function ChatMark() {
  return (
    <svg {...box} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 6.5A2.5 2.5 0 0 1 7.5 4h9A2.5 2.5 0 0 1 19 6.5v6A2.5 2.5 0 0 1 16.5 15H11l-4 3.5V15H7.5A2.5 2.5 0 0 1 5 12.5z" />
    </svg>
  );
}

function CopyMark() {
  return (
    <svg {...box} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="8" y="8" width="11" height="12" rx="2" />
      <path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4H5.5A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8" />
    </svg>
  );
}
