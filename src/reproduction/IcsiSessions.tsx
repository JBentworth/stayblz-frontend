import { useMemo, useState } from "react";
import BarnClientPicker from "./BarnClientPicker";
import { intOrNull, showDay, todayDay } from "./format";
import { ICSI_STATUS_LABEL } from "./labels";
import ReproSheet from "./ReproSheet";
import { ServiceFields, ServicePills } from "./ServiceMode";
import { matchesServiceFilter, servicePayload, type BarnClient } from "./service";
import StallionPicker from "./StallionPicker";
import { actualStallionName, stallionPayload } from "./stallionName";
import type { IcsiSession, IcsiStatus, Mare, ServiceMode } from "./types";

const emptyDraft = () => ({
  donorHorseId: "",
  donorMareName: "",
  stallionId: "",
  stallionName: "",
  aspirationDate: todayDay(),
  clinicName: "",
  labName: "",
  serviceMode: "outsourced" as ServiceMode,
  providerName: "",
  locationName: "",
  status: "scheduled" as IcsiStatus,
  oocytesCollected: "",
  oocytesMatured: "",
  oocytesCleaved: "",
  embryosProduced: "",
  ownership: "stable" as "stable" | "client",
  billingClientId: "",
  clientName: "",
  notes: "",
});

const emptyFreeze = () => ({
  count: "1",
  storageFacility: "",
  tankName: "",
  canister: "",
  caneCode: "",
  strawId: "",
  grade: "1",
});

function draftFrom(session: IcsiSession) {
  return {
    donorHorseId: session.donorHorseId ?? "",
    donorMareName: session.donorMareName,
    stallionId: session.stallionId ?? "",
    stallionName: actualStallionName(session.stallionName),
    aspirationDate: session.aspirationDate ?? todayDay(),
    clinicName: session.clinicName,
    labName: session.labName,
    serviceMode: session.serviceMode,
    providerName: session.providerName ?? session.clinicName ?? "",
    locationName: session.locationName ?? "",
    status: session.status,
    oocytesCollected: session.oocytesCollected == null ? "" : String(session.oocytesCollected),
    oocytesMatured: session.oocytesMatured == null ? "" : String(session.oocytesMatured),
    oocytesCleaved: session.oocytesCleaved == null ? "" : String(session.oocytesCleaved),
    embryosProduced: session.embryosProduced == null ? "" : String(session.embryosProduced),
    ownership: session.ownership,
    billingClientId: session.billingClientId ?? "",
    clientName: session.clientName,
    notes: session.notes,
  };
}

function payloadFrom(draft: ReturnType<typeof emptyDraft>) {
  const providerName = draft.providerName || draft.clinicName || draft.labName;
  return {
    donorHorseId: draft.donorHorseId || null,
    donorMareName: draft.donorMareName,
    ...stallionPayload(draft.stallionId, draft.stallionName),
    aspirationDate: draft.aspirationDate || null,
    clinicName: draft.clinicName,
    labName: draft.labName,
    ...servicePayload({
      serviceMode: draft.serviceMode,
      providerName,
      locationName: draft.locationName,
    }),
    status: draft.status,
    oocytesCollected: intOrNull(draft.oocytesCollected),
    oocytesMatured: intOrNull(draft.oocytesMatured),
    oocytesCleaved: intOrNull(draft.oocytesCleaved),
    embryosProduced: intOrNull(draft.embryosProduced),
    ownership: draft.ownership,
    billingClientId: draft.ownership === "client" ? draft.billingClientId || null : null,
    clientName: draft.ownership === "client" ? draft.clientName : "",
    notes: draft.notes,
  };
}

export default function IcsiSessions({
  sessions,
  loadError = "",
  schemaPending = false,
  loading = false,
  onRetry,
  mares,
  clients,
  onSave,
  onDelete,
  onFreeze,
}: {
  sessions: IcsiSession[];
  /** Why the ICSI sessions list could not be loaded, or "" when it loaded. */
  loadError?: string;
  schemaPending?: boolean;
  loading?: boolean;
  onRetry?: () => void;
  mares: Mare[];
  clients: BarnClient[];
  onSave: (body: Record<string, unknown>, id?: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onFreeze: (id: string, body: Record<string, unknown>) => Promise<void>;
}) {
  const [status, setStatus] = useState("all");
  const [service, setService] = useState("all");
  const [editing, setEditing] = useState<IcsiSession | null>(null);
  const [draft, setDraft] = useState(emptyDraft);
  const [formOpen, setFormOpen] = useState(false);
  const [freezeId, setFreezeId] = useState<string | null>(null);
  const [freeze, setFreeze] = useState(emptyFreeze);
  const [busy, setBusy] = useState(false);

  const shown = useMemo(
    () =>
      sessions.filter((session) => {
        if (status !== "all" && session.status !== status) return false;
        if (!matchesServiceFilter(session.serviceMode, service)) return false;
        return true;
      }),
    [sessions, status, service],
  );

  const openForm = (session?: IcsiSession) => {
    setEditing(session ?? null);
    setDraft(session ? draftFrom(session) : emptyDraft());
    setFormOpen(true);
  };

  const save = async () => {
    setBusy(true);
    try {
      await onSave(payloadFrom(draft), editing?.id);
      setFormOpen(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <section className="rp-card gx-glass">
        <div className="rp-actions">
          <div>
            <h2>ICSI sessions</h2>
            <p className="rp-muted">Track outsourced aspirations through the lab, then freeze embryos into inventory.</p>
          </div>
          <button type="button" className="rp-btn is-primary" onClick={() => openForm()} disabled={schemaPending}>
            New ICSI session
          </button>
        </div>
      </section>
      <div className="rp-filters">
        <select aria-label="ICSI status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">All statuses</option>
          {Object.entries(ICSI_STATUS_LABEL).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
        <select aria-label="ICSI service" value={service} onChange={(e) => setService(e.target.value)}>
          <option value="all">All service</option>
          <option value="in_house">In-house</option>
          <option value="outsourced">Outsourced</option>
        </select>
      </div>
      {loadError ? (
        <section className="rp-alert is-warn rp-icsi-error" role="alert" data-testid="icsi-load-error">
          <h3>{schemaPending ? "ICSI sessions aren't available yet" : "ICSI sessions couldn't be loaded"}</h3>
          {schemaPending ? (
            <p>ICSI session tracking isn't enabled for your barn yet. Try again shortly, or contact Stayblz support if you need access.</p>
          ) : (
            <p>{loadError}</p>
          )}
          {onRetry ? (
            <button type="button" className="rp-btn" disabled={loading} onClick={() => onRetry()}>
              {loading ? "Retrying…" : "Retry"}
            </button>
          ) : null}
        </section>
      ) : loading && sessions.length === 0 ? (
        <p className="rp-muted" role="status">Loading ICSI sessions…</p>
      ) : sessions.length === 0 ? (
        <section className="rp-card gx-glass rp-icsi-empty" data-testid="icsi-empty">
          <h3>No ICSI sessions yet</h3>
          <p className="rp-muted">Start one with <strong>New ICSI session</strong> to track an aspiration through the lab and freeze embryos into inventory.</p>
        </section>
      ) : shown.length === 0 ? (
        <section className="rp-card gx-glass rp-icsi-empty" data-testid="icsi-empty-filtered">
          <p className="rp-muted">No ICSI sessions match these filters.</p>
        </section>
      ) : null}
      <ul className="rp-list">
        {shown.map((session) => (
          <li key={session.id} className="rp-card gx-glass">
            <div className="rp-row">
              <div>
                <h3>
                  {session.donorMareName || "Donor"} × {actualStallionName(session.stallionName) || "Stallion"}
                </h3>
                <p className="rp-muted">
                  {session.ownership === "client" ? session.clientName || "Client" : "Stable-owned"} · Aspirated {showDay(session.aspirationDate)} ·{" "}
                  {session.clinicName || session.labName || "Clinic / lab not set"}
                </p>
                <div className="rp-pills">
                  <span className="rp-pill">{ICSI_STATUS_LABEL[session.status]}</span>
                </div>
                <ServicePills serviceMode={session.serviceMode} providerName={session.providerName} locationName={session.locationName} />
                <p className="rp-muted">
                  Oocytes {session.oocytesCollected ?? "—"} collected · {session.oocytesMatured ?? "—"} matured · {session.oocytesCleaved ?? "—"} cleaved ·{" "}
                  {session.embryosProduced ?? "—"} embryos
                </p>
              </div>
              <div className="rp-actions">
                <button type="button" className="rp-btn" onClick={() => openForm(session)}>
                  Edit
                </button>
                {session.status !== "embryos_frozen" && session.status !== "canceled" && session.status !== "failed" ? (
                  <button
                    type="button"
                    className="rp-btn is-primary"
                    onClick={() => {
                      setFreezeId(session.id);
                      setFreeze({
                        ...emptyFreeze(),
                        count: String(session.embryosProduced && session.embryosProduced > 0 ? session.embryosProduced : 1),
                      });
                    }}
                  >
                    Freeze into Embryos
                  </button>
                ) : null}
                <button type="button" className="rp-btn" onClick={() => void onDelete(session.id)}>
                  Delete
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>
      {formOpen ? (
        <ReproSheet title={editing ? "Edit ICSI session" : "New ICSI session"} onClose={() => setFormOpen(false)} wide>
          <div className="rp-form">
            <div className="rp-fields">
              <ServiceFields
                id="icsi"
                serviceMode={draft.serviceMode}
                providerName={draft.providerName}
                locationName={draft.locationName}
                onMode={(serviceMode) => setDraft({ ...draft, serviceMode })}
                onProvider={(providerName) => setDraft({ ...draft, providerName, clinicName: draft.clinicName || providerName })}
                onLocation={(locationName) => setDraft({ ...draft, locationName })}
              />
              <div className="rp-field">
                <label htmlFor="icsi-donor">Donor mare</label>
                <select
                  id="icsi-donor"
                  value={draft.donorHorseId}
                  onChange={(e) => {
                    const id = e.target.value;
                    const mare = mares.find((item) => item.memberHorseId === id);
                    setDraft({ ...draft, donorHorseId: id, donorMareName: mare?.horseName ?? draft.donorMareName });
                  }}
                >
                  <option value="">External donor</option>
                  {mares.map((mare) => (
                    <option key={mare.memberHorseId} value={mare.memberHorseId}>
                      {mare.horseName}
                    </option>
                  ))}
                </select>
              </div>
              <div className="rp-field">
                <label htmlFor="icsi-donor-name">Donor name</label>
                <input id="icsi-donor-name" value={draft.donorMareName} onChange={(e) => setDraft({ ...draft, donorMareName: e.target.value })} />
              </div>
              <StallionPicker
                id="icsi-sire"
                stallionId={draft.stallionId}
                stallionName={draft.stallionName}
                onChange={({ stallionId, stallionName }) => setDraft({ ...draft, stallionId, stallionName })}
              />
              <div className="rp-field">
                <label htmlFor="icsi-date">Aspiration date</label>
                <input id="icsi-date" type="date" value={draft.aspirationDate} onChange={(e) => setDraft({ ...draft, aspirationDate: e.target.value })} />
              </div>
              <div className="rp-field">
                <label htmlFor="icsi-clinic">Clinic</label>
                <input id="icsi-clinic" value={draft.clinicName} onChange={(e) => setDraft({ ...draft, clinicName: e.target.value })} />
              </div>
              <div className="rp-field">
                <label htmlFor="icsi-lab">Lab</label>
                <input id="icsi-lab" value={draft.labName} onChange={(e) => setDraft({ ...draft, labName: e.target.value })} />
              </div>
              <div className="rp-field">
                <label htmlFor="icsi-status">Status</label>
                <select id="icsi-status" value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value as IcsiStatus })}>
                  {Object.entries(ICSI_STATUS_LABEL).map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="rp-field">
                <label htmlFor="icsi-collected">Oocytes collected</label>
                <input id="icsi-collected" inputMode="numeric" value={draft.oocytesCollected} onChange={(e) => setDraft({ ...draft, oocytesCollected: e.target.value })} />
              </div>
              <div className="rp-field">
                <label htmlFor="icsi-matured">Oocytes matured</label>
                <input id="icsi-matured" inputMode="numeric" value={draft.oocytesMatured} onChange={(e) => setDraft({ ...draft, oocytesMatured: e.target.value })} />
              </div>
              <div className="rp-field">
                <label htmlFor="icsi-cleaved">Oocytes cleaved</label>
                <input id="icsi-cleaved" inputMode="numeric" value={draft.oocytesCleaved} onChange={(e) => setDraft({ ...draft, oocytesCleaved: e.target.value })} />
              </div>
              <div className="rp-field">
                <label htmlFor="icsi-embryos">Embryos produced</label>
                <input id="icsi-embryos" inputMode="numeric" value={draft.embryosProduced} onChange={(e) => setDraft({ ...draft, embryosProduced: e.target.value })} />
              </div>
              <div className="rp-field">
                <label htmlFor="icsi-own">Ownership</label>
                <select
                  id="icsi-own"
                  value={draft.ownership}
                  onChange={(e) => setDraft({ ...draft, ownership: e.target.value as "stable" | "client" })}
                >
                  <option value="stable">Stable</option>
                  <option value="client">Client</option>
                </select>
              </div>
              {draft.ownership === "client" ? (
                <BarnClientPicker
                  id="icsi-client"
                  clients={clients}
                  billingClientId={draft.billingClientId}
                  clientName={draft.clientName}
                  onPick={(billingClientId, clientName) => setDraft({ ...draft, billingClientId, clientName })}
                  onName={(clientName) => setDraft({ ...draft, clientName, billingClientId: "" })}
                />
              ) : null}
              <div className="rp-field is-wide">
                <label htmlFor="icsi-notes">Notes</label>
                <textarea id="icsi-notes" value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} />
              </div>
            </div>
            <div className="rp-actions">
              <button type="button" className="rp-btn is-primary" disabled={busy || !draft.donorMareName || !actualStallionName(draft.stallionName)} onClick={() => void save()}>
                Save ICSI session
              </button>
              <button type="button" className="rp-btn" onClick={() => setFormOpen(false)}>
                Close
              </button>
            </div>
          </div>
        </ReproSheet>
      ) : null}
      {freezeId ? (
        <ReproSheet title="Freeze into Embryos" onClose={() => setFreezeId(null)}>
          <div className="rp-form">
            <div className="rp-fields">
              <div className="rp-field">
                <label htmlFor="icsi-freeze-count">Embryo count</label>
                <input id="icsi-freeze-count" inputMode="numeric" value={freeze.count} onChange={(e) => setFreeze({ ...freeze, count: e.target.value })} />
              </div>
              <div className="rp-field">
                <label htmlFor="icsi-freeze-grade">Grade</label>
                <select id="icsi-freeze-grade" value={freeze.grade} onChange={(e) => setFreeze({ ...freeze, grade: e.target.value })}>
                  {["1", "2", "3", "4"].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>
              <div className="rp-field">
                <label htmlFor="icsi-freeze-store">Storage facility</label>
                <input id="icsi-freeze-store" value={freeze.storageFacility} onChange={(e) => setFreeze({ ...freeze, storageFacility: e.target.value })} />
              </div>
              <div className="rp-field">
                <label htmlFor="icsi-freeze-tank">Tank</label>
                <input id="icsi-freeze-tank" value={freeze.tankName} onChange={(e) => setFreeze({ ...freeze, tankName: e.target.value })} />
              </div>
              <div className="rp-field">
                <label htmlFor="icsi-freeze-can">Canister</label>
                <input id="icsi-freeze-can" value={freeze.canister} onChange={(e) => setFreeze({ ...freeze, canister: e.target.value })} />
              </div>
              <div className="rp-field">
                <label htmlFor="icsi-freeze-cane">Cane</label>
                <input id="icsi-freeze-cane" value={freeze.caneCode} onChange={(e) => setFreeze({ ...freeze, caneCode: e.target.value })} />
              </div>
              <div className="rp-field">
                <label htmlFor="icsi-freeze-straw">Straw</label>
                <input id="icsi-freeze-straw" value={freeze.strawId} onChange={(e) => setFreeze({ ...freeze, strawId: e.target.value })} />
              </div>
            </div>
            <div className="rp-actions">
              <button
                type="button"
                className="rp-btn is-primary"
                disabled={busy || !intOrNull(freeze.count)}
                onClick={() => {
                  setBusy(true);
                  void onFreeze(freezeId, {
                    count: intOrNull(freeze.count),
                    storageFacility: freeze.storageFacility,
                    tankName: freeze.tankName,
                    canister: freeze.canister,
                    caneCode: freeze.caneCode,
                    strawId: freeze.strawId,
                    grade: freeze.grade || null,
                  }).finally(() => {
                    setBusy(false);
                    setFreezeId(null);
                  });
                }}
              >
                Freeze into Embryos
              </button>
              <button type="button" className="rp-btn" onClick={() => setFreezeId(null)}>
                Cancel
              </button>
            </div>
          </div>
        </ReproSheet>
      ) : null}
    </>
  );
}
