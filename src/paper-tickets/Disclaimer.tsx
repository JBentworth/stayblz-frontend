import { MODULE_DISCLAIMER, RESPONSIBLE_GAMING_HREF, RESPONSIBLE_GAMING_PHONE, RESPONSIBLE_GAMING_TEL } from "./copy";

/** Persistent disclaimer and responsible-gaming link on every paper-ticket screen. */
export default function PaperTicketDisclaimer() {
  return (
    <aside className="pt-disclaimer gx-glass" data-testid="paper-ticket-disclaimer">
      <p>{MODULE_DISCLAIMER}</p>
      <p className="pt-rg">
        If gambling is a problem, call{" "}
        <a href={RESPONSIBLE_GAMING_TEL}>{RESPONSIBLE_GAMING_PHONE}</a> or visit{" "}
        <a href={RESPONSIBLE_GAMING_HREF} target="_blank" rel="noreferrer">
          ncpgambling.org
        </a>
        .
      </p>
    </aside>
  );
}
