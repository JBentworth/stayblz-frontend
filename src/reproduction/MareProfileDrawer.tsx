import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import HorsePedigreeLine from "../horses/HorsePedigreeLine";
import { myHorseProfilePath } from "./marePhoto";
import { recipSubjectId } from "./marePhotoStore";
import MareThumb from "./MareThumb";
import { useMarePhotos } from "./MarePhotos";
import ReproSheet from "./ReproSheet";
import { ROLE_LABEL, STATUS_LABEL } from "./labels";
import type { Mare, ReproStatus } from "./types";
import type { RecipIdentity } from "./recipLabel";

export type MareDrawerTarget = {
  horseId: string;
  recip?: RecipIdentity | null;
};

export default function MareProfileDrawer({
  target,
  mare,
  onClose,
}: {
  target: MareDrawerTarget;
  mare: Mare | null;
  onClose: () => void;
}) {
  const photos = useMarePhotos();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const recip = target.recip ?? null;
  const recipMare = recip?.horseId ? photos.mareById(recip.horseId) : null;
  const collarSubject = recip ? recipSubjectId(recip.horseId, recip.label) : "";
  const [collar, setCollar] = useState(() => (collarSubject ? photos.collarFor(collarSubject) || recip?.label || "" : ""));

  useEffect(() => {
    setCollar(collarSubject ? photos.collarFor(collarSubject) || recip?.label || "" : "");
  }, [collarSubject, photos, recip?.label]);

  const name = mare?.horseName ?? "Mare";
  const myHorse = myHorseProfilePath(mare?.ownerHorseId);
  const recipMyHorse = myHorseProfilePath(recipMare?.ownerHorseId);

  const run = async (label: string, work: () => Promise<void>) => {
    setBusy(label);
    setError("");
    try {
      await work();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "That photo couldn't be saved.");
    } finally {
      setBusy("");
    }
  };

  return (
    <ReproSheet title={name} label="Mare profile" onClose={onClose} wide>
      <div className="rp-mare-drawer">
        <div className="rp-mare-drawer-hero">
          <MareThumb
            name={name}
            src={photos.photoFor(target.horseId, mare)}
            size={88}
            camera
            onUpload={(file) => {
              if (!mare) return;
              void run("mare", () => photos.uploadMarePhoto(mare, file));
            }}
          />
          <div>
            <HorsePedigreeLine horse={mare ?? { horseName: name }} wrap />
            <p className="rp-muted">
              {mare ? `${ROLE_LABEL[mare.role]} · ${STATUS_LABEL[mare.reproductiveStatus as ReproStatus]}` : "Mare profile"}
              {mare?.ownership === "client" && mare.clientName ? ` · ${mare.clientName}` : ""}
            </p>
            {recip ? <span className="rp-pill is-recip">{recip.badge}</span> : null}
          </div>
        </div>
        {busy ? <p className="rp-muted" role="status">Saving photo…</p> : null}
        {error ? <p role="alert">{error}</p> : null}
        <div className="rp-actions">
          <Link className="rp-btn is-primary" to={`/workspace/reproduction/mares/${target.horseId}`}>View full mare record</Link>
          {myHorse ? <Link className="rp-btn" to={myHorse}>My Horse profile</Link> : null}
          <Link className="rp-btn" to={`/inventory/${target.horseId}`}>Barn inventory</Link>
        </div>
        {recip ? (
          <section className="rp-recip-panel">
            <h3>Recipient mare</h3>
            <p className="rp-muted">The foal is carried by this recip. Keep her photo and collar number with the genetic dam so stall staff can match the right mare.</p>
            <div className="rp-mare-drawer-hero">
              <MareThumb
                name={recipMare?.horseName ?? recip.label}
                src={photos.recipPhotoFor(recip.horseId, recip.label)}
                size={72}
                camera
                onUpload={(file) => void run("recip", () => photos.uploadRecipPhoto(recip.horseId, recip.label, file, recipMare))}
              />
              <div>
                <strong>{recipMare?.horseName ?? recip.label}</strong>
                <p className="rp-muted">{recip.badge}</p>
              </div>
            </div>
            <div className="rp-field">
              <label htmlFor="rp-recip-collar">Collar #</label>
              <input
                id="rp-recip-collar"
                value={collar}
                onChange={(event) => setCollar(event.target.value)}
                placeholder="573 (#22)"
              />
            </div>
            <div className="rp-actions">
              <button
                type="button"
                className="rp-btn is-primary"
                onClick={() => collarSubject && void photos.saveCollar(collarSubject, collar)}
              >
                Save collar #
              </button>
              {recip.horseId ? (
                <Link className="rp-btn" to={`/workspace/reproduction/mares/${recip.horseId}`}>View recip mare</Link>
              ) : null}
              {recipMyHorse ? <Link className="rp-btn" to={recipMyHorse}>Recip My Horse profile</Link> : null}
            </div>
          </section>
        ) : null}
      </div>
    </ReproSheet>
  );
}
