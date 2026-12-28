import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { barnViewError, useBarnViewApi } from "./api";
import { CAMERA_MODELS, normalizePairingCode, sparePhonePath } from "./copy";
import QrCode from "./QrCode";
import type { BarnCamera, BarnHorseOption, FoundCamera } from "./types";

type PathId = "spare" | "box" | "reolink";

export default function AddCameraWizard({
  stableId,
  horses,
  onClose,
  onAdded,
}: {
  stableId?: string;
  horses: BarnHorseOption[];
  onClose: () => void;
  onAdded: (camera: BarnCamera | null) => void;
}) {
  const api = useBarnViewApi(stableId);
  const [path, setPath] = useState<PathId | "">("");
  const [step, setStep] = useState(1);
  const [stall, setStall] = useState("");
  const [horseId, setHorseId] = useState(horses[0]?.id ?? "");
  const [modelId, setModelId] = useState<(typeof CAMERA_MODELS)[number]["id"]>(CAMERA_MODELS[0].id);
  const [code, setCode] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [found, setFound] = useState<FoundCamera[]>([]);
  const [foundId, setFoundId] = useState("");
  const [advanced, setAdvanced] = useState(false);
  const [cameraAddress, setCameraAddress] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<BarnCamera | null>(null);
  const model = CAMERA_MODELS.find((item) => item.id === modelId) ?? CAMERA_MODELS[0];
  const horse = horses.find((item) => item.id === horseId);
  const spareLink = created ? `${window.location.origin}${sparePhonePath(created.id, created.uploadToken)}` : "";
  const uploadLink = created?.uploadUrl || (created ? `${window.location.origin}/api/barn-view/cameras/${created.id}/frame${created.uploadToken ? `?t=${encodeURIComponent(created.uploadToken)}` : ""}` : "");

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.body.classList.add("bv-wizard-open");
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      document.body.classList.remove("bv-wizard-open");
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      setError("Copy didn't work. Select the text and copy it yourself.");
    }
  };

  const saveSpare = async () => {
    setBusy(true);
    setError("");
    try {
      const camera = await api.createCamera({
        name: stall.trim() || `${horse?.name ?? "Spare"} phone camera`,
        stallLabel: stall.trim(),
        connectionType: "spare_phone",
        horseIds: horseId ? [horseId] : [],
        watchMode: "foaling",
        sampleIntervalSec: 45,
      });
      setCreated(camera);
      setStep(3);
      onAdded(camera);
    } catch (reason) {
      setError(barnViewError(reason, "The spare phone camera could not be added."));
    } finally {
      setBusy(false);
    }
  };

  const pairBox = async () => {
    setBusy(true);
    setError("");
    try {
      const bridge = await api.pairBridge(code);
      const cameras = bridge.discoveredCameras ?? [];
      setFound(cameras);
      setFoundId(cameras[0]?.id ?? "");
      setStep(3);
    } catch (reason) {
      setError(barnViewError(reason, "Stayblz could not find that Barn Box. Check the code on the box."));
    } finally {
      setBusy(false);
    }
  };

  const saveBox = async () => {
    setBusy(true);
    setError("");
    try {
      const picked = found.find((item) => item.id === foundId);
      const camera = await api.createCamera({
        name: stall.trim() || picked?.name || `${model.brand} ${model.model}`,
        stallLabel: stall.trim(),
        brand: model.brand,
        model: model.model,
        connectionType: "barn_bridge",
        pairingCode: code,
        horseIds: horseId ? [horseId] : [],
        username: username.trim() || undefined,
        password: password || undefined,
        cameraAddress: cameraAddress.trim() || undefined,
        watchMode: "stall_safety",
        sampleIntervalSec: 45,
      });
      onAdded(camera);
      onClose();
    } catch (reason) {
      setError(barnViewError(reason, "The barn camera could not be added."));
    } finally {
      setBusy(false);
    }
  };

  const saveReolink = async () => {
    setBusy(true);
    setError("");
    try {
      const camera = await api.createCamera({
        name: stall.trim() || `${horse?.name ?? "Reolink"} snapshots`,
        stallLabel: stall.trim(),
        brand: "Reolink",
        connectionType: "snapshot_upload",
        horseIds: horseId ? [horseId] : [],
        watchMode: "foaling",
        sampleIntervalSec: 45,
      });
      setCreated(camera);
      setStep(2);
      onAdded(camera);
    } catch (reason) {
      setError(barnViewError(reason, "The Reolink camera could not be added."));
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div className="bv-sheet-overlay" onClick={onClose}>
      <div className="bv-sheet" role="dialog" aria-modal="true" aria-labelledby="bv-add-title" onClick={(event) => event.stopPropagation()}>
        <header className="bv-sheet-head">
          <div>
            <p className="bv-kicker">Add camera</p>
            <h2 id="bv-add-title">{path === "spare" ? "Use an extra phone or iPad" : path === "box" ? "Connect a barn camera" : path === "reolink" ? "Quick Reolink photos" : "How do you want to watch the stall?"}</h2>
          </div>
          <button type="button" className="bv-btn" onClick={onClose}>
            Close
          </button>
        </header>

        {!path ? (
          <div className="bv-path-grid">
            <button type="button" className="bv-path" onClick={() => { setPath("spare"); setStep(1); }}>
              <strong>Fastest — 60 seconds</strong>
              <span>Use an extra phone or iPad</span>
              <small>No new camera to buy. Mount a spare phone and Stayblz watches the stall.</small>
            </button>
            <button type="button" className="bv-path" onClick={() => { setPath("box"); setStep(1); }}>
              <strong>Barn camera</strong>
              <span>Connect a Reolink or Tapo camera</span>
              <small>Plug in the Stayblz Barn Box, enter the code on the box, and pick the camera it finds.</small>
            </button>
            <button type="button" className="bv-path" onClick={() => { setPath("reolink"); setStep(1); }}>
              <strong>Quick Reolink photos</strong>
              <span>Send stall photos to Stayblz</span>
              <small>Three plain steps. Stayblz AI Watch can check the photos even without live video.</small>
            </button>
          </div>
        ) : null}

        {path === "spare" && step < 3 ? (
          <form
            className="bv-form"
            onSubmit={(event) => {
              event.preventDefault();
              void saveSpare();
            }}
          >
            <p>Step 1 of 2 · Pick the stall and horse</p>
            <label className="bv-field">
              Stall name
              <input value={stall} onChange={(event) => setStall(event.target.value)} placeholder="Stall 4" />
            </label>
            <label className="bv-field">
              Horse in this stall
              <select value={horseId} onChange={(event) => setHorseId(event.target.value)}>
                <option value="">No horse yet</option>
                {horses.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className="bv-btn is-primary" disabled={busy}>
              {busy ? "Saving…" : "Show the phone link"}
            </button>
          </form>
        ) : null}

        {path === "spare" && step === 3 && created ? (
          <div className="bv-done">
            <p>Step 2 of 2 · Open this on the spare phone</p>
            <div className="bv-qr">{spareLink ? <QrCode text={spareLink} /> : null}</div>
            <p className="bv-link">{spareLink}</p>
            <div className="bv-actions">
              <button type="button" className="bv-btn is-primary" onClick={() => void copy(spareLink)}>
                Copy link
              </button>
              <a className="bv-btn" href={sparePhonePath(created.id, created.uploadToken)}>
                Open on this phone
              </a>
            </div>
            <p>Leave the spare phone plugged in, pointed at the stall, with this page open.</p>
          </div>
        ) : null}

        {path === "box" && step === 1 ? (
          <div className="bv-form">
            <p>Step 1 of 3 · Pick your camera</p>
            <div className="bv-model-grid">
              {CAMERA_MODELS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={modelId === item.id ? "is-on" : undefined}
                  onClick={() => setModelId(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <button type="button" className="bv-btn is-primary" onClick={() => setStep(2)}>
              Next
            </button>
          </div>
        ) : null}

        {path === "box" && step === 2 ? (
          <form
            className="bv-form"
            onSubmit={(event) => {
              event.preventDefault();
              void pairBox();
            }}
          >
            <p>Step 2 of 3 · Enter the code from your Stayblz Barn Box</p>
            <label className="bv-field">
              Barn Box code
              <input
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                maxLength={8}
                value={code}
                onChange={(event) => setCode(normalizePairingCode(event.target.value))}
                placeholder="K7QM2X9P"
                required
              />
            </label>
            <button type="submit" className="bv-btn is-primary" disabled={busy || code.length !== 8}>
              {busy ? "Looking…" : "Find my camera"}
            </button>
          </form>
        ) : null}

        {path === "box" && step === 3 ? (
          <form
            className="bv-form"
            onSubmit={(event) => {
              event.preventDefault();
              void saveBox();
            }}
          >
            <p>Step 3 of 3 · Pick the camera Stayblz found</p>
            {found.length ? (
              <div className="bv-model-grid">
                {found.map((item) => (
                  <button key={item.id} type="button" className={foundId === item.id ? "is-on" : undefined} onClick={() => setFoundId(item.id)}>
                    {item.name}
                  </button>
                ))}
              </div>
            ) : (
              <p>Stayblz did not see a camera yet. Enter the camera username and password, or try again in a minute.</p>
            )}
            <label className="bv-field">
              Stall name
              <input value={stall} onChange={(event) => setStall(event.target.value)} placeholder="Stall 4" />
            </label>
            <label className="bv-field">
              Horse in this stall
              <select value={horseId} onChange={(event) => setHorseId(event.target.value)}>
                <option value="">No horse yet</option>
                {horses.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="bv-field">
              Camera username
              <input value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="off" />
            </label>
            <label className="bv-field">
              Camera password
              <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" />
            </label>
            <button type="button" className="bv-advanced-toggle" onClick={() => setAdvanced((open) => !open)}>
              {advanced ? "Hide advanced setup" : "Advanced setup"}
            </button>
            {advanced ? (
              <label className="bv-field">
                Camera address
                <input value={cameraAddress} onChange={(event) => setCameraAddress(event.target.value)} placeholder="Only if Stayblz asks for it" />
              </label>
            ) : null}
            <button type="submit" className="bv-btn is-primary" disabled={busy}>
              {busy ? "Saving…" : "Done"}
            </button>
          </form>
        ) : null}

        {path === "reolink" && step === 1 ? (
          <form
            className="bv-form"
            onSubmit={(event) => {
              event.preventDefault();
              void saveReolink();
            }}
          >
            <p>First, tell Stayblz which stall this camera watches.</p>
            <label className="bv-field">
              Stall name
              <input value={stall} onChange={(event) => setStall(event.target.value)} placeholder="Stall 4" />
            </label>
            <label className="bv-field">
              Horse in this stall
              <select value={horseId} onChange={(event) => setHorseId(event.target.value)}>
                <option value="">No horse yet</option>
                {horses.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className="bv-btn is-primary" disabled={busy}>
              {busy ? "Saving…" : "Show the 3 steps"}
            </button>
          </form>
        ) : null}

        {path === "reolink" && step === 2 && created ? (
          <ol className="bv-checklist">
            <li>
              <strong>Open the Reolink app</strong>
              <span>Tap the stall camera, then Settings.</span>
            </li>
            <li>
              <strong>Turn on photo uploads</strong>
              <span>Copy the camera upload link, then paste it into the photo upload box.</span>
              <button type="button" className="bv-btn is-primary" onClick={() => void copy(uploadLink)}>
                Copy Camera Upload Link
              </button>
            </li>
            <li>
              <strong>Point the camera at the stall</strong>
              <span>Stayblz will start checking the photos. You can close this when the first photo shows up in Barn View.</span>
            </li>
          </ol>
        ) : null}

        {error ? <p role="alert">{error}</p> : null}
        {path ? (
          <button
            type="button"
            className="bv-btn"
            onClick={() => {
              setPath("");
              setStep(1);
              setCreated(null);
              setError("");
            }}
          >
            Back
          </button>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
