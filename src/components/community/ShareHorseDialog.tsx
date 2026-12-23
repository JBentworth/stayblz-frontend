import { useState } from "react";
import { Link } from "react-router-dom";
import Modal from "../Modal";
import DialogHead from "../ui/DialogHead";
import { community, errorText, horseImageUrl, type Horse, type Visibility } from "./api";
import { Icon } from "./ui";
import { TopLayer } from "./HorseShare";
import ListingDraft, { ListingDraftMeta } from "../../ai/ListingDraft";
import { listingCueNotes } from "../../ai/listingDraftRules";
import type { AiResult } from "../../ai/contract";

/**
 * My horses → Share: posts one horse to the Feed with an optional caption. The post shows the
 * horse's name, breed and current photos and videos. A private horse is shared only after the
 * owner agrees to make it visible to everyone. The post itself can be shared with a public link.
 */
export default function ShareHorseDialog({
  horse,
  inventoryVisibility,
  onClose,
  onShared,
}: {
  horse: Horse;
  /** The owner's default, used when the horse follows it ("inherit"). */
  inventoryVisibility: Visibility;
  onClose: () => void;
  /** Called after the server saved the post; `madeVisible` when the horse was switched to Everyone. */
  onShared: (madeVisible: boolean) => void;
}) {
  const level: Visibility = !horse.visibility || horse.visibility === "inherit" ? inventoryVisibility : horse.visibility;
  const isPrivate = level === "private";
  const [body, setBody] = useState("");
  const [typedCue, setTypedCue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [draftResult, setDraftResult] = useState<AiResult | null>(null);

  async function share() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await community.shareHorse(horse.id, {
        body: body.trim(),
        visibility: "members",
        makeVisible: isPrivate || undefined,
      });
      setDone(true);
      onShared(isPrivate);
    } catch (e) {
      setError(errorText(e, "Your horse couldn't be shared. Try again."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <TopLayer>
    <Modal label={`Share ${horse.name} to the Feed`} className="gx-layer cm-share-dlg" onClose={onClose}>
      <DialogHead kicker="Share to Feed" title={horse.name} onClose={onClose} />
      {done ? (
        <div className="cm-share-done" role="status">
          <span className="cm-share-done-icon" aria-hidden="true"><Icon.Send /></span>
          <p><strong>{horse.name}</strong> is on the Feed.</p>
          <div className="cm-row-end">
            <button type="button" className="cm-btn cm-btn-ghost" onClick={onClose}>Close</button>
            <Link className="cm-btn cm-btn-primary" to="/community">View in Feed</Link>
          </div>
        </div>
      ) : (
        <div className="cm-share-form">
          <div className="cm-share-preview">
            {horse.coverImageId ? (
              <img src={horseImageUrl(horse.coverImageId)} alt="" />
            ) : (
              <span className="cm-horse-chip-icon" aria-hidden="true"><Icon.Horse /></span>
            )}
            <span>
              <strong>{horse.name}</strong>
              <small>{horse.breed || "Breed not added"}{horse.imageCount ? ` · ${horse.imageCount} photo${horse.imageCount === 1 ? "" : "s"} and videos` : ""}</small>
            </span>
          </div>

          {isPrivate && (
            <p className="cm-note" role="note">
              <Icon.Lock /> Only you can see this horse. Sharing it will make it visible to everyone on Stayblz.
            </p>
          )}

          <div className="cm-field">
            <div className="cm-share-caption-head">
              <label htmlFor="cm-share-caption">Caption (optional)</label>
              <ListingDraft
                label="Draft update with Stayblz AI"
                loadingLabel="Drafting update…"
                kind="syndicate"
                horse={horse.name}
                horseId={horse.id}
                facts={{
                  sire: horse.sire,
                  dam: horse.dam,
                  damSire: horse.damSire ?? undefined,
                  breed: horse.breed,
                  sex: horse.sex,
                  foaledYear: horse.foaledYear,
                  color: horse.color,
                  location: horse.location,
                  description: horse.description,
                  trainer: horse.trainer,
                  status: horse.status,
                  notes: listingCueNotes(typedCue),
                }}
                max={2000}
                disabled={busy}
                onDraft={(text) => setBody(text)}
                onResult={setDraftResult}
              />
            </div>
            <textarea
              id="cm-share-caption"
              value={body}
              maxLength={2000}
              rows={3}
              placeholder={`Say something about ${horse.name}…`}
              onChange={(e) => {
                setBody(e.target.value);
                setTypedCue(e.target.value);
              }}
              data-autofocus
            />
            <ListingDraftMeta result={draftResult} />
          </div>

          <p className="cm-hint">Posts can be shared with a public link.</p>

          {error && <p className="cm-error" role="alert">{error}</p>}

          <div className="cm-row-end">
            <button type="button" className="cm-btn cm-btn-ghost" onClick={onClose} disabled={busy}>Cancel</button>
            <button type="button" className="cm-btn cm-btn-primary" onClick={share} disabled={busy}>
              {busy ? "Sharing…" : isPrivate ? "Make visible to everyone & share" : "Share to Feed"}
            </button>
          </div>
        </div>
      )}
    </Modal>
    </TopLayer>
  );
}
