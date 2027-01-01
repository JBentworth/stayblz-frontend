import { useEffect, useMemo, useState } from "react";
import { ApiError } from "../api";
import { addDiscoveredCamera, listDiscoveredCameras, listWatchDevices, requestPairingCode } from "./api";
import { KIT_PRICE_NOTE, kitForCameraCount, money } from "./kit";
import { formatCountdown } from "./playback";
import ModePicker from "./ModePicker";
import WatchSheet from "./WatchSheet";
import type { DiscoveredCamera, MonitorMode, PairingCode, WatchDevice } from "./types";

const STEPS = ["Get the gear", "Plug in", "Pair", "Add cameras"] as const;

function secondsLeft(expiresAt: string, now: number) {
  const expires = Date.parse(expiresAt);
  if (!Number.isFinite(expires)) return 0;
  return Math.max(0, Math.ceil((expires - now) / 1000));
}

export default function SetupBarnWatch({
  barnId,
  onDone,
  onClose,
}: {
  barnId: string;
  onDone: () => void;
  onClose?: () => void;
}) {
  const [step, setStep] = useState(0);
  const [count, setCount] = useState(4);
  const [ups, setUps] = useState(false);
  const [cat6, setCat6] = useState(false);
  const kit = useMemo(() => kitForCameraCount(count, { ups, cat6 }), [count, ups, cat6]);
  const [pairing, setPairing] = useState<PairingCode | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [devices, setDevices] = useState<WatchDevice[]>([]);
  const [found, setFound] = useState<DiscoveredCamera[]>([]);
  const [drafts, setDrafts] = useState<Record<string, { name: string; mode: MonitorMode; password: string }>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const boxOnline = devices.some((device) => device.online);

  useEffect(() => {
    if (!pairing) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [pairing]);

  useEffect(() => {
    if (step !== 2 || !pairing) return;
    const controller = new AbortController();
    const poll = () => {
      void listWatchDevices(barnId, controller.signal)
        .then((rows) => {
          if (!controller.signal.aborted) setDevices(rows);
        })
        .catch(() => undefined);
    };
    poll();
    const timer = window.setInterval(poll, 2000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [barnId, pairing, step]);

  useEffect(() => {
    if (step !== 3) return;
    const controller = new AbortController();
    void listDiscoveredCameras(barnId, controller.signal)
      .then((rows) => {
        if (controller.signal.aborted) return;
        setFound(rows);
        setDrafts(
          Object.fromEntries(rows.map((row) => [row.id, { name: row.name, mode: "foaling" as MonitorMode, password: "" }])),
        );
      })
      .catch((caught) => {
        if (!controller.signal.aborted) setError(caught instanceof ApiError ? caught.message : "Cameras could not be found.");
      });
    return () => controller.abort();
  }, [barnId, step]);

  const getCode = async () => {
    setBusy("code");
    setError("");
    try {
      setPairing(await requestPairingCode(barnId));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "The pairing code could not be created.");
    } finally {
      setBusy("");
    }
  };

  const addCamera = async (camera: DiscoveredCamera) => {
    const draft = drafts[camera.id];
    if (!draft?.name.trim()) {
      setError("Give this camera a name.");
      return;
    }
    if (camera.needsCredentials && !draft.password) {
      setError("Enter the camera password.");
      return;
    }
    setBusy(camera.id);
    setError("");
    try {
      await addDiscoveredCamera(barnId, camera.id, {
        name: draft.name.trim(),
        mode: draft.mode,
        ...(camera.needsCredentials ? { password: draft.password } : {}),
      });
      setFound((rows) => rows.filter((row) => row.id !== camera.id));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "The camera could not be added.");
    } finally {
      setBusy("");
    }
  };

  const left = pairing ? secondsLeft(pairing.expiresAt, now) : 0;

  return (
    <WatchSheet
      kicker="Set up Barn Watch"
      title={STEPS[step] ?? "Set up Barn Watch"}
      onClose={onClose ?? onDone}
      testId="barn-watch-setup"
      footer={
        <div className="bw-setup-foot">
          {step === 0 ? (
            <p className="bw-kit-total" data-testid="barn-watch-kit-total">
              Kit total {money(kit.total)}. {KIT_PRICE_NOTE}.
            </p>
          ) : null}
          <div className="bw-setup-nav">
            <button type="button" className="bw-btn-quiet" disabled={step === 0} onClick={() => setStep((n) => Math.max(0, n - 1))}>
              Back
            </button>
            {step < 3 ? (
              <button type="button" className="bw-btn" disabled={step === 2 && !boxOnline} onClick={() => setStep((n) => Math.min(3, n + 1))}>
                Next
              </button>
            ) : (
              <button type="button" className="bw-btn" onClick={onDone}>
                Done
              </button>
            )}
          </div>
        </div>
      }
    >
    <section className="bw-setup">
      <ol className="bw-setup-steps">
        {STEPS.map((label, index) => (
          <li key={label} className={index === step ? "is-on" : ""}>
            {index + 1}. {label}
          </li>
        ))}
      </ol>
      {error ? (
        <p className="bw-error-text" role="alert">
          {error}
        </p>
      ) : null}

      {step === 0 && (
        <div className="bw-setup-body" data-testid="barn-watch-setup-gear">
          <label className="bw-count">
            How many cameras?
            <input type="range" min={1} max={16} value={count} onChange={(event) => setCount(Number(event.target.value))} />
            <strong>{count}</strong>
          </label>
          <div className="bw-kit">
            {kit.lines.map((line) => (
              <article key={line.id} className={`bw-kit-card${line.id === "box" ? " is-box" : ""}`} data-testid={line.id === "box" ? "barn-watch-kit-box" : undefined}>
                {line.id === "box" ? <p className="bw-kicker">Barn box</p> : null}
                <h3>
                  {line.qty > 1 ? `${line.qty} × ` : ""}
                  {line.name}
                </h3>
                {line.note ? <p className="bw-muted">{line.note}</p> : null}
                <p>{money(line.lineTotal)}</p>
                <a className="bw-btn-quiet" href={line.href} target="_blank" rel="noopener">
                  View on Amazon
                </a>
              </article>
            ))}
          </div>
          <label className="bw-toggle">
            <input type="checkbox" checked={ups} onChange={(event) => setUps(event.target.checked)} />
            Optional: APC BE600M1 UPS · {money(83.99)}
          </label>
          <label className="bw-toggle">
            <input type="checkbox" checked={cat6} onChange={(event) => setCat6(event.target.checked)} />
            Optional: outdoor Cat6 100ft · {money(53.98)} each
          </label>
        </div>
      )}

      {step === 1 && (
        <div className="bw-setup-body" data-testid="barn-watch-setup-plug">
          <ol className="bw-plug">
            <li>
              <span className="bw-plug-art" aria-hidden="true">
                Cam → Switch
              </span>
              Plug each camera into the PoE switch.
            </li>
            <li>
              <span className="bw-plug-art" aria-hidden="true">
                Switch + Box → Router
              </span>
              Plug the switch and the barn box into the barn router.
            </li>
            <li>
              <span className="bw-plug-art" aria-hidden="true">
                Power on
              </span>
              Turn on the switch, the barn box, and the cameras.
            </li>
          </ol>
        </div>
      )}

      {step === 2 && (
        <div className="bw-setup-body" data-testid="barn-watch-setup-pair">
          <p>On the barn box, enter this code.</p>
          {!pairing ? (
            <button type="button" className="bw-btn" disabled={busy === "code"} onClick={() => void getCode()}>
              {busy === "code" ? "Getting code…" : "Get code"}
            </button>
          ) : (
            <>
              <p className="bw-pair-code" data-testid="barn-watch-pair-code">
                {pairing.code}
              </p>
              <p className="bw-muted">{left > 0 ? `Code expires in ${formatCountdown(left)}` : "This code has expired. Get a new one."}</p>
              {left === 0 ? (
                <button type="button" className="bw-btn" onClick={() => void getCode()}>
                  Get code
                </button>
              ) : null}
              <p className={`bw-device ${boxOnline ? "is-online" : "is-offline"}`}>{boxOnline ? "Barn box online" : "Waiting for the barn box…"}</p>
            </>
          )}
        </div>
      )}

      {step === 3 && (
        <div className="bw-setup-body" data-testid="barn-watch-setup-add">
          <p className="bw-muted">In-app, text, email, and phone call alerts start on. You can turn any of them off on the Alerts tab.</p>
          {found.length === 0 ? <p className="bw-muted">No new cameras found yet. You can finish and add them later.</p> : null}
          {found.map((camera) => {
            const draft = drafts[camera.id] ?? { name: camera.name, mode: "foaling" as MonitorMode, password: "" };
            return (
              <article key={camera.id} className="bw-found">
                <label>
                  Camera name
                  <input
                    value={draft.name}
                    onChange={(event) => setDrafts((current) => ({ ...current, [camera.id]: { ...draft, name: event.target.value } }))}
                  />
                </label>
                <ModePicker
                  value={draft.mode}
                  onChange={(mode) => setDrafts((current) => ({ ...current, [camera.id]: { ...draft, mode } }))}
                />
                {camera.needsCredentials ? (
                  <label>
                    Camera password
                    <input
                      type="password"
                      value={draft.password}
                      onChange={(event) => setDrafts((current) => ({ ...current, [camera.id]: { ...draft, password: event.target.value } }))}
                    />
                  </label>
                ) : null}
                <button type="button" className="bw-btn" disabled={busy === camera.id} onClick={() => void addCamera(camera)}>
                  {busy === camera.id ? "Adding…" : "Add"}
                </button>
              </article>
            );
          })}
        </div>
      )}

    </section>
    </WatchSheet>
  );
}
