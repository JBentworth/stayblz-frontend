import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ApiError } from "../api";
import { isFeatureOff, isSchemaPending } from "./errors";
import { showWhen } from "./format";
import ReproSheet from "./ReproSheet";
import CameraFrame from "./CameraFrame";
import SparePhoneCam from "./SparePhoneCam";
import { useReproApi } from "./api";
import {
  BRAND_CHOICES,
  EVENT_TYPE_LABEL,
  SENSITIVITY_LABEL,
  WATCH_MODE_LABEL,
  aiStateLabel,
  cameraError,
  cameraSchemaMessage,
  cameraUnavailableMessage,
  cameraStatusLabel,
  cameraTitle,
  cameraWriteFromDraft,
  channelSummary,
  draftFromCamera,
  emptyCameraDraft,
  indicatorLabel,
  isSparePhone,
  statusTone,
  urgentUnackedEvents,
  watchWindowLabel,
} from "./cameras";
import type {
  AlertSensitivity,
  CameraBrandOption,
  CameraDraft,
  CameraEvent,
  FoalingCamera,
  RecommendedCamera,
  WatchMode,
} from "./cameraTypes";
import type { Mare } from "./types";

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

export function FoalingAlertBanner({
  events,
  cameras,
  stableId,
  busyId,
  heading,
  onAck,
}: {
  events: CameraEvent[];
  cameras: FoalingCamera[];
  stableId: string;
  busyId: string;
  heading: string;
  onAck: (eventId: string) => void;
}) {
  const urgent = urgentUnackedEvents(events);
  if (urgent.length === 0 && !heading) return null;
  const event = urgent[0];
  const camera = event ? cameras.find((item) => item.id === event.cameraId) : undefined;
  return (
    <section className={`rp-foal-alert${event ? "" : " is-acked"}`} role="alert">
      {event ? (
        <>
          <div className="rp-foal-alert-copy">
            <p className="rp-kicker">Foaling Watch alert</p>
            <h2>
              {event.mareName || camera?.mareName || camera?.name || "A mare"} may be foaling
              {camera?.collarNumber ? ` · Collar ${camera.collarNumber}` : ""}
            </h2>
            <p>{event.summary}</p>
            {event.indicators?.length ? (
              <p className="rp-foal-alert-signs">{event.indicators.map(indicatorLabel).join(" · ")}</p>
            ) : null}
            {urgent.length > 1 ? <p>{urgent.length} stalls need someone now.</p> : null}
          </div>
          {event.cameraId ? (
            <CameraFrame
              stableId={stableId}
              cameraId={event.cameraId}
              lastFrameAt={camera?.lastFrameAt}
              alt={`${event.mareName || "Stall"} latest frame`}
              className="rp-foal-alert-frame"
            />
          ) : null}
          <button
            type="button"
            className="rp-btn rp-foal-alert-go"
            disabled={busyId === event.id}
            onClick={() => onAck(event.id)}
          >
            I'm Heading to the Barn
          </button>
        </>
      ) : (
        <p className="rp-foal-alert-copy">{heading}</p>
      )}
    </section>
  );
}

export default function FoalingCameras({
  stableId,
  mares,
  cameras,
  events,
  schemaPending,
  loadError,
  onReload,
}: {
  stableId: string;
  mares: Mare[];
  cameras: FoalingCamera[];
  events: CameraEvent[];
  schemaPending: false | "pending" | "missing";
  loadError: string;
  onReload: () => void;
}) {
  const api = useReproApi(stableId);
  const [params, setParams] = useSearchParams();
  const selectedCameraId = params.get("camera") ?? "";
  const selectedEventId = params.get("event") ?? "";
  const [recommended, setRecommended] = useState<RecommendedCamera[]>([]);
  const [brands, setBrands] = useState<CameraBrandOption[]>([]);
  const [wizard, setWizard] = useState<{ mode: "add" | "edit"; camera?: FoalingCamera; brand?: string } | null>(null);
  const [recommendOpen, setRecommendOpen] = useState(false);
  const [viewId, setViewId] = useState("");
  const [spareId, setSpareId] = useState("");
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const [severity, setSeverity] = useState("all");
  const [cameraFilter, setCameraFilter] = useState(selectedCameraId);
  const enrolled = mares.filter((mare) => mare.reproductiveStatus !== "archived");

  useEffect(() => {
    api.recommendedCameras().then((body) => {
      setRecommended(body.cameras ?? []);
      setBrands(body.brands ?? []);
    }).catch(() => {
      setRecommended([]);
    });
  }, [api]);

  useEffect(() => {
    if (selectedCameraId) {
      setCameraFilter(selectedCameraId);
      window.requestAnimationFrame(() => {
        document.getElementById(`rp-cam-${selectedCameraId}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      });
    }
  }, [selectedCameraId]);

  useEffect(() => {
    if (!selectedEventId) return;
    window.requestAnimationFrame(() => {
      document.getElementById(`rp-event-${selectedEventId}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }, [selectedEventId, events.length]);

  const shownEvents = useMemo(
    () =>
      events.filter((event) => {
        if (severity !== "all" && event.severity !== severity) return false;
        if (cameraFilter && event.cameraId !== cameraFilter) return false;
        return true;
      }),
    [events, severity, cameraFilter],
  );

  const run = async (id: string, work: () => Promise<void>) => {
    setBusy(id);
    setNotice("");
    try {
      await work();
    } catch (reason) {
      setNotice(cameraError(reason));
    } finally {
      setBusy("");
    }
  };

  if (schemaPending) {
    return (
      <>
        <section className="rp-alert is-warn" role="alert">
          <h2>Foaling camera watch is not ready yet</h2>
          <p>{schemaPending === "missing" ? cameraUnavailableMessage() : cameraSchemaMessage()}</p>
        </section>
        <RecommendedList
          cameras={recommended}
          onSetup={(item) => setWizard({ mode: "add", brand: item.brand })}
        />
        {wizard ? (
          <CameraWizard
            mares={enrolled}
            brands={brands}
            initialBrand={wizard.brand}
            camera={wizard.camera}
            onClose={() => setWizard(null)}
            onSaved={() => {
              setWizard(null);
              onReload();
            }}
            api={api}
          />
        ) : null}
      </>
    );
  }

  const viewing = cameras.find((camera) => camera.id === viewId) ?? null;
  const spare = cameras.find((camera) => camera.id === spareId) ?? null;

  return (
    <>
      <section className="rp-quick" aria-label="Foaling Watch actions">
        <button type="button" className="rp-btn is-primary" onClick={() => setWizard({ mode: "add" })}>
          Add stall camera
        </button>
        <button type="button" className="rp-btn" onClick={() => setRecommendOpen(true)}>
          Recommended barn cameras
        </button>
      </section>
      {loadError ? <p role="alert">{loadError}</p> : null}
      {notice ? <p role="alert">{notice}</p> : null}
      {cameras.length === 0 ? (
        <section className="rp-card gx-glass">
          <h2>No stall cameras yet</h2>
          <p>Add a barn camera or a spare phone so Foaling Watch can check mares overnight.</p>
        </section>
      ) : (
        <div className="rp-cam-grid">
          {cameras.map((camera) => (
            <article
              key={camera.id}
              id={`rp-cam-${camera.id}`}
              className={`rp-cam-card gx-glass${camera.id === selectedCameraId ? " is-focus" : ""}`}
            >
              <CameraFrame
                stableId={stableId}
                cameraId={camera.id}
                lastFrameAt={camera.lastFrameAt}
                alt={`${cameraTitle(camera)} stall`}
              />
              <div className="rp-cam-card-body">
                <div className="rp-cam-card-head">
                  <h2>{cameraTitle(camera)}</h2>
                  <span className={`rp-pill rp-cam-status is-${statusTone(camera.status)}`}>
                    {cameraStatusLabel(camera.status)}
                  </span>
                </div>
                <p className="rp-muted">
                  {camera.stallLabel || camera.name}
                  {camera.mareName ? ` · ${camera.mareName}` : " · Mare not assigned"}
                  {camera.collarNumber ? ` · Collar ${camera.collarNumber}` : ""}
                </p>
                <p>
                  <strong>{aiStateLabel(camera.lastAiState)}</strong>
                  {camera.lastFrameAt ? ` · ${showWhen(camera.lastFrameAt)}` : ""}
                </p>
                {camera.lastAiSummary ? <p className="rp-muted">{camera.lastAiSummary}</p> : null}
                {camera.lastError ? <p className="rp-muted">{camera.lastError}</p> : null}
                <p className="rp-muted">
                  {WATCH_MODE_LABEL[(camera.watchMode as WatchMode) || "overnight"]} · {watchWindowLabel(camera.watchStartHour, camera.watchEndHour)} · {SENSITIVITY_LABEL[(camera.alertSensitivity as AlertSensitivity) || "high"]}
                </p>
                <div className="rp-actions">
                  <button type="button" className="rp-btn" onClick={() => setViewId(camera.id)}>View Stall</button>
                  <button
                    type="button"
                    className="rp-btn is-primary"
                    disabled={busy === `check-${camera.id}`}
                    onClick={() =>
                      void run(`check-${camera.id}`, async () => {
                        const result = await api.analyzeCameraFrame(camera.id);
                        setNotice(result.vision?.summary || "Stall checked.");
                        onReload();
                      })
                    }
                  >
                    Check Stall Now
                  </button>
                  <button
                    type="button"
                    className="rp-btn"
                    disabled={busy === `alert-${camera.id}`}
                    onClick={() =>
                      void run(`alert-${camera.id}`, async () => {
                        await api.testCameraAlert(camera.id);
                        setNotice("Test alert sent to the barn team.");
                        onReload();
                      })
                    }
                  >
                    Test Alert
                  </button>
                  <button type="button" className="rp-btn" onClick={() => setWizard({ mode: "edit", camera })}>Edit</button>
                  {isSparePhone(camera) ? (
                    <button type="button" className="rp-btn is-primary" onClick={() => setSpareId(camera.id)}>
                      Start Spare Phone Stall Cam
                    </button>
                  ) : null}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <section className="rp-card gx-glass">
        <h2>Overnight event timeline</h2>
        <div className="rp-filters">
          <select aria-label="Event severity" value={severity} onChange={(e) => setSeverity(e.target.value)}>
            <option value="all">All alerts</option>
            <option value="critical">Critical</option>
            <option value="urgent">Urgent</option>
            <option value="watch">Watch</option>
            <option value="info">Info</option>
          </select>
          <select aria-label="Stall camera" value={cameraFilter} onChange={(e) => setCameraFilter(e.target.value)}>
            <option value="">All stalls</option>
            {cameras.map((camera) => (
              <option key={camera.id} value={camera.id}>{cameraTitle(camera)}</option>
            ))}
          </select>
        </div>
        {shownEvents.length === 0 ? <p className="rp-muted">No Foaling Watch events yet.</p> : (
          <ul className="rp-list">
            {shownEvents.map((event) => {
              const camera = cameras.find((item) => item.id === event.cameraId);
              const channels = channelSummary(event.alertChannels);
              return (
                <li
                  key={event.id}
                  id={`rp-event-${event.id}`}
                  className={`rp-row${event.id === selectedEventId ? " is-focus" : ""}`}
                >
                  <div>
                    <strong>{event.mareName || camera?.mareName || camera?.name || "Stall"} · {EVENT_TYPE_LABEL[event.eventType] ?? event.eventType}</strong>
                    <p>{event.summary}</p>
                    <p className="rp-muted">
                      {showWhen(event.createdAt)} · {aiStateLabel(event.aiState)} · {event.severity}
                      {event.alertDispatched ? ` · Alerted ${event.alertRecipientsNotified} teammate${event.alertRecipientsNotified === 1 ? "" : "s"}` : ""}
                      {channels ? ` · ${channels}` : ""}
                    </p>
                    {event.acknowledgedAt ? (
                      <p>{event.headingToBarn || "A teammate"} is heading to the barn · {showWhen(event.acknowledgedAt)}</p>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {recommendOpen ? (
        <ReproSheet title="Recommended barn cameras" onClose={() => setRecommendOpen(false)} wide>
          <RecommendedList
            cameras={recommended}
            onSetup={(item) => {
              setRecommendOpen(false);
              setWizard({ mode: "add", brand: item.brand });
            }}
          />
        </ReproSheet>
      ) : null}

      {wizard ? (
        <CameraWizard
          mares={enrolled}
          brands={brands}
          initialBrand={wizard.brand}
          camera={wizard.camera}
          onClose={() => setWizard(null)}
          onSaved={() => {
            setWizard(null);
            onReload();
          }}
          api={api}
        />
      ) : null}

      {viewing ? (
        <ReproSheet title={cameraTitle(viewing)} onClose={() => {
          setViewId("");
          if (params.get("camera")) {
            const next = new URLSearchParams(params);
            next.delete("camera");
            setParams(next);
          }
        }} wide>
          <CameraFrame
            stableId={stableId}
            cameraId={viewing.id}
            lastFrameAt={viewing.lastFrameAt}
            alt={`${cameraTitle(viewing)} stall`}
          />
          <p><strong>{aiStateLabel(viewing.lastAiState)}</strong> · {cameraStatusLabel(viewing.status)}</p>
          {viewing.lastAiSummary ? <p>{viewing.lastAiSummary}</p> : null}
          <p className="rp-muted">{viewing.stallLabel || viewing.name}{viewing.collarNumber ? ` · Collar ${viewing.collarNumber}` : ""}</p>
        </ReproSheet>
      ) : null}

      {spare ? (
        <SparePhoneCam
          stableId={stableId}
          camera={spare}
          onClose={() => setSpareId("")}
          onUploaded={onReload}
        />
      ) : null}
    </>
  );
}

function RecommendedList({
  cameras,
  onSetup,
}: {
  cameras: RecommendedCamera[];
  onSetup: (camera: RecommendedCamera) => void;
}) {
  if (cameras.length === 0) {
    return <p className="rp-muted">Recommended barn cameras will show here when the list loads.</p>;
  }
  return (
    <div className="rp-cam-recs">
      {cameras.map((camera) => (
        <article key={camera.id} className="rp-card gx-glass">
          <p className="rp-kicker">{camera.badge}</p>
          <h3>{camera.name}</h3>
          <p className="rp-muted">{camera.category} · {camera.priceRange}</p>
          <p>{camera.why}</p>
          <p className="rp-muted">Night vision: {camera.nightVision}</p>
          <p className="rp-muted">Weather: {camera.weatherRating}</p>
          <p className="rp-muted">{camera.connectionType}</p>
          <ol className="rp-cam-steps">
            {camera.setupSteps.map((step) => <li key={step}>{step}</li>)}
          </ol>
          <button type="button" className="rp-btn is-primary" onClick={() => onSetup(camera)}>
            Set Up This Camera
          </button>
        </article>
      ))}
    </div>
  );
}

function CameraWizard({
  mares,
  brands,
  initialBrand,
  camera,
  onClose,
  onSaved,
  api,
}: {
  mares: Mare[];
  brands: CameraBrandOption[];
  initialBrand?: string;
  camera?: FoalingCamera;
  onClose: () => void;
  onSaved: () => void;
  api: ReturnType<typeof useReproApi>;
}) {
  const [step, setStep] = useState(camera || initialBrand ? 2 : 1);
  const [draft, setDraft] = useState<CameraDraft>(() =>
    camera ? draftFromCamera(camera) : emptyCameraDraft(initialBrand || "reolink"),
  );
  const [saved, setSaved] = useState<FoalingCamera | null>(camera ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [testOk, setTestOk] = useState("");
  const brandChoices = brands.length
    ? brands.map((brand) => ({
        id: brand.id,
        label: brand.label,
        hint: BRAND_CHOICES.find((item) => item.id === brand.id)?.hint ?? "",
      }))
    : BRAND_CHOICES;
  const spare = draft.brand === "spare_phone";

  const patch = (next: Partial<CameraDraft>) => setDraft((current) => ({ ...current, ...next }));

  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const body = cameraWriteFromDraft(draft);
      const result = camera ? await api.patchCamera(camera.id, body) : await api.createCamera(body);
      setSaved(result.camera);
      setStep(3);
    } catch (reason) {
      if (isSchemaPending(reason)) setError(cameraSchemaMessage());
      else if (isFeatureOff(reason)) setError(cameraUnavailableMessage());
      else setError(cameraError(reason, "This stall camera couldn't be saved."));
    } finally {
      setBusy(false);
    }
  };

  const test = async () => {
    if (!saved) return;
    setBusy(true);
    setError("");
    setTestOk("");
    try {
      if (isSparePhone(saved) || spare) {
        setTestOk("This spare phone uploads stall photos from Stayblz. Save it, then tap Start Spare Phone Stall Cam on the mounted phone.");
        return;
      }
      const result = await api.testCameraConnection(saved.id);
      setTestOk(result.message || "Stayblz captured a live stall frame from this camera.");
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 502) setError(cameraError(reason));
      else setError(cameraError(reason, "Stayblz could not reach this camera."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ReproSheet title={camera ? "Edit stall camera" : "Add stall camera"} onClose={onClose} wide>
      <p className="rp-muted">Step {step} of 3</p>
      {step === 1 ? (
        <div className="rp-cam-brands">
          {brandChoices.map((brand) => (
            <button
              key={brand.id}
              type="button"
              className={`rp-cam-brand${draft.brand === brand.id ? " is-on" : ""}`}
              onClick={() => {
                patch({
                  brand: brand.id,
                  useDirectUrl: brand.id === "hls" || brand.id === "generic_rtsp" || brand.id === "mjpeg_snapshot" || brand.id === "ubiquiti_unifi",
                  name: draft.name || (brand.id === "spare_phone" ? "Spare phone stall cam" : ""),
                });
                setStep(2);
              }}
            >
              <strong>{brand.label}</strong>
              {brand.hint ? <span>{brand.hint}</span> : null}
            </button>
          ))}
        </div>
      ) : null}
      {step === 2 ? (
        <div className="rp-form">
          <div className="rp-fields">
            <div className="rp-field">
              <label htmlFor="rp-cam-mare">Mare in this stall</label>
              <select id="rp-cam-mare" value={draft.mareId} onChange={(e) => patch({ mareId: e.target.value })}>
                <option value="">Choose mare</option>
                {mares.map((mare) => (
                  <option key={mare.id} value={mare.id}>{mare.horseName}</option>
                ))}
              </select>
            </div>
            <div className="rp-field">
              <label htmlFor="rp-cam-stall">Stall name</label>
              <input id="rp-cam-stall" value={draft.stallLabel} onChange={(e) => patch({ stallLabel: e.target.value, name: draft.name || e.target.value })} placeholder="Foaling stall 1" />
            </div>
            <div className="rp-field">
              <label htmlFor="rp-cam-name">Camera name</label>
              <input id="rp-cam-name" value={draft.name} onChange={(e) => patch({ name: e.target.value })} placeholder="North foaling stall" />
            </div>
            {spare ? (
              <p className="rp-field is-wide rp-muted">
                Mount an old phone or iPad high in the stall. After saving, tap Start Spare Phone Stall Cam on that device and leave the screen on.
              </p>
            ) : (
              <>
                <div className="rp-field is-wide">
                  <label>
                    <input type="checkbox" checked={draft.useDirectUrl} onChange={(e) => patch({ useDirectUrl: e.target.checked })} />
                    {" "}I already have a camera link
                  </label>
                </div>
                {draft.useDirectUrl ? (
                  <>
                    <div className="rp-field is-wide">
                      <label htmlFor="rp-cam-url">Camera link</label>
                      <input id="rp-cam-url" value={draft.streamUrl} onChange={(e) => patch({ streamUrl: e.target.value })} placeholder="Paste the camera link from the camera app" />
                      <p className="rp-muted">Copy the live camera link from the camera app. Stayblz keeps the password hidden after you save.</p>
                    </div>
                    <div className="rp-field is-wide">
                      <label htmlFor="rp-cam-snap">Still photo link (optional)</label>
                      <input id="rp-cam-snap" value={draft.snapshotUrl} onChange={(e) => patch({ snapshotUrl: e.target.value })} placeholder="Optional still-photo link" />
                    </div>
                  </>
                ) : (
                  <>
                    <div className="rp-field">
                      <label htmlFor="rp-cam-host">Camera address on the barn network</label>
                      <input id="rp-cam-host" value={draft.host} onChange={(e) => patch({ host: e.target.value })} placeholder="192.168.1.40" />
                      <p className="rp-muted">This is the camera IP from the camera app, like 192.168.1.40.</p>
                    </div>
                    <div className="rp-field">
                      <label htmlFor="rp-cam-user">Camera username</label>
                      <input id="rp-cam-user" value={draft.username} onChange={(e) => patch({ username: e.target.value })} autoComplete="off" />
                    </div>
                    <div className="rp-field">
                      <label htmlFor="rp-cam-pass">Camera password</label>
                      <input id="rp-cam-pass" type="password" value={draft.password} onChange={(e) => patch({ password: e.target.value })} autoComplete="new-password" />
                      {camera?.hasCredentials ? <p className="rp-muted">Leave blank to keep the saved password.</p> : null}
                    </div>
                  </>
                )}
              </>
            )}
            <div className="rp-field">
              <label htmlFor="rp-cam-mode">Night Watch</label>
              <select id="rp-cam-mode" value={draft.watchMode} onChange={(e) => patch({ watchMode: e.target.value as WatchMode, nightWatchEnabled: e.target.value !== "manual" })}>
                <option value="overnight">Overnight</option>
                <option value="always_24_7">Watch all day and night</option>
                <option value="manual">Only when I check</option>
              </select>
            </div>
            <div className="rp-field">
              <label htmlFor="rp-cam-start">Watch starts</label>
              <select id="rp-cam-start" value={draft.watchStartHour} onChange={(e) => patch({ watchStartHour: Number(e.target.value) })}>
                {HOURS.map((hour) => <option key={hour} value={hour}>{formatHourOption(hour)}</option>)}
              </select>
            </div>
            <div className="rp-field">
              <label htmlFor="rp-cam-end">Watch ends</label>
              <select id="rp-cam-end" value={draft.watchEndHour} onChange={(e) => patch({ watchEndHour: Number(e.target.value) })}>
                {HOURS.map((hour) => <option key={hour} value={hour}>{formatHourOption(hour)}</option>)}
              </select>
              <p className="rp-muted">Default is 8:00 PM – 6:00 AM Mountain Time.</p>
            </div>
            <div className="rp-field">
              <label htmlFor="rp-cam-sens">Alert sensitivity</label>
              <select id="rp-cam-sens" value={draft.alertSensitivity} onChange={(e) => patch({ alertSensitivity: e.target.value as AlertSensitivity })}>
                <option value="standard">Standard</option>
                <option value="high">High</option>
                <option value="maximum">Maximum</option>
              </select>
            </div>
            <div className="rp-field is-wide">
              <label>
                <input type="checkbox" checked={draft.alertAllTeam} onChange={(e) => patch({ alertAllTeam: e.target.checked })} />
                {" "}Alert Whole Barn Team
              </label>
            </div>
          </div>
          {error ? <p role="alert">{error}</p> : null}
          <div className="rp-actions">
            {!camera ? <button type="button" className="rp-btn" onClick={() => setStep(1)}>Back</button> : null}
            <button type="button" className="rp-btn is-primary" disabled={busy || !(draft.name.trim() || draft.stallLabel.trim())} onClick={() => void save()}>
              Save stall camera
            </button>
          </div>
        </div>
      ) : null}
      {step === 3 ? (
        <div className="rp-form">
          <p>Camera saved. Test the connection so overnight watch can see this stall.</p>
          {testOk ? <p className="rp-cam-ok" role="status">{testOk}</p> : null}
          {error ? <p role="alert">{error}</p> : null}
          <div className="rp-actions">
            <button type="button" className="rp-btn is-primary" disabled={busy} onClick={() => void test()}>
              Test Connection
            </button>
            <button type="button" className="rp-btn" onClick={onSaved}>Done</button>
          </div>
        </div>
      ) : null}
    </ReproSheet>
  );
}

function formatHourOption(hour: number) {
  const suffix = hour >= 12 ? "PM" : "AM";
  const twelve = hour % 12 === 0 ? 12 : hour % 12;
  return `${twelve}:00 ${suffix}`;
}

export function useFoalingWatch(stableId: string, enabled: boolean) {
  const api = useReproApi(stableId);
  const [cameras, setCameras] = useState<FoalingCamera[]>([]);
  const [events, setEvents] = useState<CameraEvent[]>([]);
  const [schemaPending, setSchemaPending] = useState<false | "pending" | "missing">(false);
  const [loadError, setLoadError] = useState("");
  const [ackBusy, setAckBusy] = useState("");
  const [heading, setHeading] = useState("");

  const reload = useCallback(() => {
    if (!stableId || !enabled) return;
    let pending: false | "pending" | "missing" = false;
    Promise.all([
      api.cameras().catch((reason) => {
        if (isSchemaPending(reason)) {
          pending = "pending";
          return { cameras: [] as FoalingCamera[] };
        }
        if (isFeatureOff(reason)) {
          pending = "missing";
          return { cameras: [] as FoalingCamera[] };
        }
        throw reason;
      }),
      api.cameraEvents({ limit: 40 }).catch((reason) => {
        if (isSchemaPending(reason)) {
          pending = pending || "pending";
          return { events: [] as CameraEvent[] };
        }
        if (isFeatureOff(reason)) {
          pending = pending || "missing";
          return { events: [] as CameraEvent[] };
        }
        throw reason;
      }),
    ])
      .then(([cameraBody, eventBody]) => {
        setCameras(cameraBody.cameras ?? []);
        setEvents(eventBody.events ?? []);
        setLoadError("");
        setSchemaPending(pending);
      })
      .catch((reason) => {
        if (isSchemaPending(reason)) setSchemaPending("pending");
        else if (isFeatureOff(reason)) setSchemaPending("missing");
        else setLoadError(cameraError(reason, "Foaling Watch couldn't be loaded just now."));
      });
  }, [api, enabled, stableId]);

  useEffect(() => {
    reload();
    if (!stableId || !enabled) return;
    const timer = window.setInterval(reload, 20_000);
    return () => window.clearInterval(timer);
  }, [enabled, reload, stableId]);

  const acknowledge = async (eventId: string) => {
    setAckBusy(eventId);
    try {
      const result = await api.acknowledgeCameraEvent(eventId);
      setHeading(result.message);
      setEvents((current) =>
        current.map((event) =>
          event.id === eventId
            ? { ...event, acknowledgedAt: result.event.acknowledgedAt ?? new Date().toISOString(), headingToBarn: result.headingToBarn, acknowledgedBy: result.acknowledgedBy }
            : event,
        ),
      );
      reload();
    } catch (reason) {
      setLoadError(cameraError(reason, "The barn alert couldn't be acknowledged."));
    } finally {
      setAckBusy("");
    }
  };

  return { cameras, events, schemaPending, loadError, ackBusy, heading, reload, acknowledge };
}
