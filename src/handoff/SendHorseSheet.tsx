import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { community, horseImageUrl } from "../components/community/api";
import { deliveryText, errorMessage, handoffs, type HandoffRole, type OwnerHandoff } from "./api";
import "./handoff.css";

type Pick = { id: string; name: string; coverImageId: string | null; sub: string };

/** One-screen "Send horse": current horse pre-selected, check others, pick role, contact, Send. */
export default function SendHorseSheet({ horseId, onClose, onSent }: { horseId?: string | null; onClose: () => void; onSent?: (h: OwnerHandoff) => void }) {
  const [horses, setHorses] = useState<Pick[] | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set(horseId ? [horseId] : []));
  const [role, setRole] = useState<HandoffRole>("trainer");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState<OwnerHandoff | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let live = true;
    community
      .me()
      .then(async (me) => (me.person ? (await community.personHorses(me.person.id)).horses : []))
      .then((r) => {
        if (!live) return;
        const list = r
          .filter((h) => h.mine !== false)
          .map((h) => ({ id: h.id, name: h.name, coverImageId: h.coverImageId, sub: [h.breed, h.sex].filter(Boolean).join(" · ") }));
        list.sort((a, b) => (a.id === horseId ? -1 : b.id === horseId ? 1 : a.name.localeCompare(b.name)));
        setHorses(list);
        if (!horseId && list.length === 1) setSelected(new Set([list[0].id]));
      })
      .catch(() => live && setHorses([]));
    return () => {
      live = false;
    };
  }, [horseId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const count = selected.size;
  const canSend = count > 0 && name.trim() && (phone.trim() || email.trim()) && !busy;
  const chosen = useMemo(() => (horses ?? []).filter((h) => selected.has(h.id)).map((h) => h.name), [horses, selected]);

  async function send() {
    setBusy(true);
    setError("");
    try {
      const r = await handoffs.create({
        horseIds: [...selected],
        recipientRole: role,
        recipientName: name.trim(),
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
        note: note.trim() || undefined,
      });
      setSent(r.handoff);
      onSent?.(r.handoff);
    } catch (err) {
      setError(errorMessage(err, "That handoff couldn't be sent. Try again."));
    } finally {
      setBusy(false);
    }
  }

  return createPortal(
    <div className="ho-backdrop gx-layer" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="ho-sheet" role="dialog" aria-modal="true" aria-labelledby="ho-send-title">
        <header className="ho-sheet-head">
          <div>
            <p className="ho-kicker-sm">Stayblz · Horse handoff</p>
            <h2 id="ho-send-title">{sent ? "Handoff sent" : "Send horse"}</h2>
          </div>
          <button type="button" className="ho-x" onClick={onClose} aria-label="Close">×</button>
        </header>

        {sent ? (
          <div className="ho-sent" role="status">
            <span className={`ho-badge is-${sent.display.key}`}>{sent.display.label}</span>
            <p>
              <strong>{chosen.join(" and ") || sent.horses.map((h) => h.name).join(" and ")}</strong> sent to {sent.recipientName} ({sent.recipientRoleLabel}).
            </p>
            <p className="ho-muted">{deliveryText(sent.delivery)}. We'll follow up with {sent.recipientName} until they accept.</p>
            <label className="ho-field">
              <span>Shareable link</span>
              <input readOnly value={sent.shareUrl} onFocus={(e) => e.currentTarget.select()} />
            </label>
            <div className="ho-actions">
              <button
                type="button"
                className="ho-btn"
                onClick={() => {
                  navigator.clipboard?.writeText(sent.shareUrl).then(() => setCopied(true)).catch(() => undefined);
                }}
              >
                {copied ? "Copied" : "Copy link"}
              </button>
              <a className="ho-btn" href="/account/horses#handoffs">See status</a>
              <button type="button" className="ho-btn ho-primary" onClick={onClose}>Done</button>
            </div>
          </div>
        ) : (
          <form
            className="ho-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (canSend) void send();
            }}
          >
            <fieldset className="ho-horses">
              <legend>Horses {count > 1 ? `· ${count} selected` : ""}</legend>
              {horses === null ? (
                <p className="ho-muted">Loading your horses…</p>
              ) : !horses.length ? (
                <p className="ho-muted">Add a horse first.</p>
              ) : (
                <ul>
                  {horses.map((h) => (
                    <li key={h.id}>
                      <label className={`ho-horse${selected.has(h.id) ? " is-on" : ""}`}>
                        <input
                          type="checkbox"
                          checked={selected.has(h.id)}
                          onChange={(e) => {
                            const next = new Set(selected);
                            if (e.target.checked) next.add(h.id);
                            else next.delete(h.id);
                            setSelected(next);
                          }}
                        />
                        {h.coverImageId ? <img src={horseImageUrl(h.coverImageId)} alt="" /> : <span className="ho-thumb" aria-hidden="true" />}
                        <span className="ho-horse-text">
                          <strong>{h.name}</strong>
                          {h.sub ? <small>{h.sub}</small> : null}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </fieldset>

            <div className="ho-seg" role="radiogroup" aria-label="Send to">
              <button type="button" role="radio" aria-checked={role === "trainer"} onClick={() => setRole("trainer")}>Trainer</button>
              <button type="button" role="radio" aria-checked={role === "breeding_farm"} onClick={() => setRole("breeding_farm")}>Breeding Farm</button>
            </div>

            <label className="ho-field">
              <span>{role === "breeding_farm" ? "Breeding farm name" : "Trainer name"}</span>
              <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={120} required />
            </label>
            <div className="ho-two">
              <label className="ho-field">
                <span>Phone (text)</span>
                <input value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" inputMode="tel" autoComplete="tel" placeholder="(602) 555-0142" />
              </label>
              <label className="ho-field">
                <span>Email</span>
                <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" inputMode="email" autoComplete="email" />
              </label>
            </div>
            <label className="ho-field">
              <span>Note (optional)</span>
              <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
            </label>
            {error ? <p className="ho-error" role="alert">{error}</p> : null}
            <button type="submit" className="ho-btn ho-primary ho-send" disabled={!canSend}>
              {busy ? "Sending…" : count > 1 ? `Send ${count} horses` : "Send"}
            </button>
            <p className="ho-muted ho-fine">We text and/or email the link for you. You'll see Sent, Pending acceptance, and Accepted here.</p>
          </form>
        )}
      </div>
    </div>,
    document.body,
  );
}
