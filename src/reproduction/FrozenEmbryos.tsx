import { useMemo, useState } from "react";
import ReproSheet from "./ReproSheet";
import { stallionsApi } from "../components/stallions/api";
import type { MyStallion } from "../components/stallions/types";
import { useEffect } from "react";
import { useWorkspace } from "../workspace";
import BarnClientPicker, { useBarnClients } from "./BarnClientPicker";
import { moneyCents, showDay, tankLabel, todayDay } from "./format";
import { FROZEN_ORIGIN_LABEL, FROZEN_SEX_LABEL, FROZEN_STATUS_LABEL } from "./labels";
import type { FrozenEmbryo, FrozenOrigin, FrozenSex, FrozenStatus, Mare } from "./types";

const emptyDraft = () => ({
  ownership: "stable" as "stable" | "client",
  billingClientId: "",
  clientName: "",
  donorHorseId: "",
  donorMareName: "",
  stallionId: "",
  stallionName: "",
  origin: "icsi" as FrozenOrigin,
  grade: "",
  stage: "",
  sex: "unknown" as FrozenSex,
  freezeDate: todayDay(),
  labName: "",
  storageFacility: "",
  tankName: "",
  canister: "",
  caneCode: "",
  strawId: "",
  status: "in_storage" as FrozenStatus,
  acquisitionCost: "",
  notes: "",
});

export default function FrozenEmbryos({
  items,
  mares,
  recips,
  inStorageCount,
  onSave,
  onTransfer,
}: {
  items: FrozenEmbryo[];
  mares: Mare[];
  recips: Mare[];
  inStorageCount: number;
  onSave: (body: Record<string, unknown>, id?: string) => Promise<void>;
  onTransfer: (id: string, body: { recipHorseId: string; transferDate: string; notes?: string }) => Promise<void>;
}) {
  const [ownership, setOwnership] = useState("all");
  const [origin, setOrigin] = useState("all");
  const [status, setStatus] = useState("in_storage");
  const [editing, setEditing] = useState<FrozenEmbryo | null>(null);
  const [draft, setDraft] = useState(emptyDraft);
  const [formOpen, setFormOpen] = useState(false);
  const [transferId, setTransferId] = useState<string | null>(null);
  const [recipHorseId, setRecipHorseId] = useState("");
  const [transferDate, setTransferDate] = useState(todayDay());
  const [transferNotes, setTransferNotes] = useState("");
  const [stallions, setStallions] = useState<MyStallion[]>([]);
  const [busy, setBusy] = useState(false);
  const { active } = useWorkspace();
  const clients = useBarnClients(active?.id ?? "");

  useEffect(() => {
    stallionsApi.mine().then((body) => setStallions(body.stallions ?? [])).catch(() => setStallions([]));
  }, []);

  const shown = useMemo(
    () =>
      items.filter((item) => {
        if (ownership !== "all" && item.ownership !== ownership) return false;
        if (origin !== "all" && item.origin !== origin) return false;
        if (status !== "all" && item.status !== status) return false;
        return true;
      }),
    [items, ownership, origin, status],
  );

  const openForm = (item?: FrozenEmbryo) => {
    setEditing(item ?? null);
    setDraft(
      item
        ? {
            ownership: item.ownership,
            billingClientId: item.billingClientId ?? "",
            clientName: item.clientName,
            donorHorseId: item.donorHorseId ?? "",
            donorMareName: item.donorMareName,
            stallionId: item.stallionId ?? "",
            stallionName: item.stallionName,
            origin: item.origin,
            grade: item.grade ?? "",
            stage: item.stage,
            sex: item.sex,
            freezeDate: item.freezeDate ?? todayDay(),
            labName: item.labName,
            storageFacility: item.storageFacility,
            tankName: item.tankName,
            canister: item.canister,
            caneCode: item.caneCode,
            strawId: item.strawId,
            status: item.status,
            acquisitionCost: item.acquisitionCostCents == null ? "" : String(item.acquisitionCostCents / 100),
            notes: item.notes,
          }
        : emptyDraft(),
    );
    setFormOpen(true);
  };

  const save = async () => {
    setBusy(true);
    try {
      const dollars = Number(draft.acquisitionCost);
      await onSave(
        {
          ownership: draft.ownership,
          billingClientId: draft.ownership === "client" ? draft.billingClientId || null : null,
          clientName: draft.ownership === "client" ? draft.clientName : "",
          donorHorseId: draft.donorHorseId || null,
          donorMareName: draft.donorMareName,
          stallionId: draft.stallionId || null,
          stallionName: draft.stallionName,
          origin: draft.origin,
          grade: draft.grade || null,
          stage: draft.stage,
          sex: draft.sex,
          freezeDate: draft.freezeDate || null,
          labName: draft.labName,
          storageFacility: draft.storageFacility,
          tankName: draft.tankName,
          canister: draft.canister,
          caneCode: draft.caneCode,
          strawId: draft.strawId,
          status: draft.status,
          acquisitionCostCents: Number.isFinite(dollars) && draft.acquisitionCost.trim() ? Math.round(dollars * 100) : null,
          notes: draft.notes,
        },
        editing?.id,
      );
      setFormOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const availableRecips = recips.filter((mare) => mare.recipStatus === "available" || mare.recipStatus === "synced" || !mare.recipStatus);

  return (
    <>
      <section className="rp-card gx-glass">
        <div className="rp-actions">
          <div>
            <h2>ICSI & frozen embryos</h2>
            <p className="rp-muted">{inStorageCount} embryo{inStorageCount === 1 ? "" : "s"} in storage</p>
          </div>
          <button type="button" className="rp-btn is-primary" onClick={() => openForm()}>Add embryo</button>
        </div>
      </section>
      <div className="rp-filters">
        <select aria-label="Ownership" value={ownership} onChange={(e) => setOwnership(e.target.value)}>
          <option value="all">All ownership</option>
          <option value="stable">Owned</option>
          <option value="client">Client</option>
        </select>
        <select aria-label="Origin" value={origin} onChange={(e) => setOrigin(e.target.value)}>
          <option value="all">All origins</option>
          {Object.entries(FROZEN_ORIGIN_LABEL).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
        <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">All statuses</option>
          {Object.entries(FROZEN_STATUS_LABEL).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </div>
      <ul className="rp-list">
        {shown.map((item) => (
          <li key={item.id} className="rp-card gx-glass">
            <div className="rp-row">
              <div>
                <h3>{item.donorMareName || "Donor"} × {item.stallionName || "Stallion"}</h3>
                <p className="rp-muted">
                  {item.ownership === "client" ? item.clientName || "Client" : "Stable-owned"} · {FROZEN_ORIGIN_LABEL[item.origin]} · {FROZEN_STATUS_LABEL[item.status]}
                </p>
                <div className="rp-pills">
                  {item.grade ? <span className="rp-pill">Grade {item.grade}</span> : null}
                  {item.stage ? <span className="rp-pill">{item.stage}</span> : null}
                  <span className="rp-pill">{FROZEN_SEX_LABEL[item.sex]}</span>
                </div>
                <p className="rp-muted">
                  {item.labName || "Lab not set"} · {tankLabel(item.tankName)} · Canister {item.canister || "—"} · Cane {item.caneCode || "—"} · Straw {item.strawId || "—"}
                </p>
                <p className="rp-muted">Frozen {showDay(item.freezeDate)}{item.acquisitionCostCents != null ? ` · ${moneyCents(item.acquisitionCostCents)}` : ""}</p>
              </div>
              <div className="rp-actions">
                <button type="button" className="rp-btn" onClick={() => openForm(item)}>Edit</button>
                {item.status === "in_storage" ? (
                  <button type="button" className="rp-btn is-primary" onClick={() => { setTransferId(item.id); setRecipHorseId(""); setTransferDate(todayDay()); setTransferNotes(""); }}>
                    Thaw & Transfer to Recip
                  </button>
                ) : null}
              </div>
            </div>
          </li>
        ))}
      </ul>
      {formOpen ? (
        <ReproSheet title={editing ? "Edit frozen embryo" : "Add frozen embryo"} onClose={() => setFormOpen(false)} wide>
          <div className="rp-form">
            <div className="rp-fields">
              <div className="rp-field">
                <label htmlFor="fe-own">Ownership</label>
                <select id="fe-own" value={draft.ownership} onChange={(e) => setDraft({ ...draft, ownership: e.target.value as "stable" | "client" })}>
                  <option value="stable">Owned</option>
                  <option value="client">Client</option>
                </select>
              </div>
              {draft.ownership === "client" ? (
                <BarnClientPicker
                  id="fe-client"
                  clients={clients}
                  billingClientId={draft.billingClientId}
                  clientName={draft.clientName}
                  onPick={(billingClientId, clientName) => setDraft({ ...draft, billingClientId, clientName })}
                  onName={(clientName) => setDraft({ ...draft, clientName, billingClientId: "" })}
                />
              ) : null}
              <div className="rp-field">
                <label htmlFor="fe-donor">Donor mare</label>
                <select
                  id="fe-donor"
                  value={draft.donorHorseId}
                  onChange={(e) => {
                    const id = e.target.value;
                    const mare = mares.find((item) => item.memberHorseId === id);
                    setDraft({ ...draft, donorHorseId: id, donorMareName: mare?.horseName ?? draft.donorMareName });
                  }}
                >
                  <option value="">External donor</option>
                  {mares.map((mare) => <option key={mare.memberHorseId} value={mare.memberHorseId}>{mare.horseName}</option>)}
                </select>
              </div>
              <div className="rp-field">
                <label htmlFor="fe-donor-name">Donor name</label>
                <input id="fe-donor-name" value={draft.donorMareName} onChange={(e) => setDraft({ ...draft, donorMareName: e.target.value })} />
              </div>
              <div className="rp-field">
                <label htmlFor="fe-stallion">Stayblz stallion</label>
                <select
                  id="fe-stallion"
                  value={draft.stallionId}
                  onChange={(e) => {
                    const id = e.target.value;
                    const found = stallions.find((item) => item.id === id);
                    setDraft({ ...draft, stallionId: id, stallionName: found?.name ?? draft.stallionName });
                  }}
                >
                  <option value="">External stallion</option>
                  {stallions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              </div>
              <div className="rp-field">
                <label htmlFor="fe-sire">Stallion name</label>
                <input id="fe-sire" value={draft.stallionName} onChange={(e) => setDraft({ ...draft, stallionName: e.target.value })} />
              </div>
              <div className="rp-field">
                <label htmlFor="fe-origin">Origin</label>
                <select id="fe-origin" value={draft.origin} onChange={(e) => setDraft({ ...draft, origin: e.target.value as FrozenOrigin })}>
                  {Object.entries(FROZEN_ORIGIN_LABEL).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select>
              </div>
              <div className="rp-field">
                <label htmlFor="fe-grade">Grade</label>
                <select id="fe-grade" value={draft.grade} onChange={(e) => setDraft({ ...draft, grade: e.target.value })}>
                  <option value="">Not graded</option>
                  {["1", "2", "3", "4"].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>
              <div className="rp-field"><label htmlFor="fe-stage">Stage</label><input id="fe-stage" value={draft.stage} onChange={(e) => setDraft({ ...draft, stage: e.target.value })} /></div>
              <div className="rp-field">
                <label htmlFor="fe-sex">Sex</label>
                <select id="fe-sex" value={draft.sex} onChange={(e) => setDraft({ ...draft, sex: e.target.value as FrozenSex })}>
                  {Object.entries(FROZEN_SEX_LABEL).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select>
              </div>
              <div className="rp-field"><label htmlFor="fe-freeze">Freeze date</label><input id="fe-freeze" type="date" value={draft.freezeDate} onChange={(e) => setDraft({ ...draft, freezeDate: e.target.value })} /></div>
              <div className="rp-field"><label htmlFor="fe-lab">Lab</label><input id="fe-lab" value={draft.labName} onChange={(e) => setDraft({ ...draft, labName: e.target.value })} /></div>
              <div className="rp-field"><label htmlFor="fe-store">Storage facility</label><input id="fe-store" value={draft.storageFacility} onChange={(e) => setDraft({ ...draft, storageFacility: e.target.value })} /></div>
              <div className="rp-field"><label htmlFor="fe-tank">Tank</label><input id="fe-tank" value={draft.tankName} onChange={(e) => setDraft({ ...draft, tankName: e.target.value })} /></div>
              <div className="rp-field"><label htmlFor="fe-can">Canister</label><input id="fe-can" value={draft.canister} onChange={(e) => setDraft({ ...draft, canister: e.target.value })} /></div>
              <div className="rp-field"><label htmlFor="fe-cane">Cane</label><input id="fe-cane" value={draft.caneCode} onChange={(e) => setDraft({ ...draft, caneCode: e.target.value })} /></div>
              <div className="rp-field"><label htmlFor="fe-straw">Straw</label><input id="fe-straw" value={draft.strawId} onChange={(e) => setDraft({ ...draft, strawId: e.target.value })} /></div>
              <div className="rp-field">
                <label htmlFor="fe-status">Status</label>
                <select id="fe-status" value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value as FrozenStatus })}>
                  {Object.entries(FROZEN_STATUS_LABEL).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select>
              </div>
              <div className="rp-field"><label htmlFor="fe-cost">Acquisition cost ($)</label><input id="fe-cost" inputMode="decimal" value={draft.acquisitionCost} onChange={(e) => setDraft({ ...draft, acquisitionCost: e.target.value })} /></div>
              <div className="rp-field is-wide"><label htmlFor="fe-notes">Notes</label><textarea id="fe-notes" value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} /></div>
            </div>
            <div className="rp-actions">
              <button type="button" className="rp-btn is-primary" disabled={busy || !draft.donorMareName} onClick={() => void save()}>Save embryo</button>
              <button type="button" className="rp-btn" onClick={() => setFormOpen(false)}>Close</button>
            </div>
          </div>
        </ReproSheet>
      ) : null}
      {transferId ? (
        <ReproSheet title="Thaw & Transfer to Recip" onClose={() => setTransferId(null)}>
          <div className="rp-form">
            <div className="rp-field">
              <label htmlFor="fe-recip">Recipient mare</label>
              <select id="fe-recip" value={recipHorseId} onChange={(e) => setRecipHorseId(e.target.value)}>
                <option value="">Choose a recip</option>
                {availableRecips.map((mare) => <option key={mare.memberHorseId} value={mare.memberHorseId}>{mare.horseName}</option>)}
              </select>
            </div>
            <div className="rp-field">
              <label htmlFor="fe-tdate">Transfer date</label>
              <input id="fe-tdate" type="date" value={transferDate} onChange={(e) => setTransferDate(e.target.value)} />
            </div>
            <div className="rp-field">
              <label htmlFor="fe-tnotes">Notes</label>
              <textarea id="fe-tnotes" value={transferNotes} onChange={(e) => setTransferNotes(e.target.value)} />
            </div>
            <div className="rp-actions">
              <button
                type="button"
                className="rp-btn is-primary"
                disabled={!recipHorseId || !transferDate || busy}
                onClick={() => {
                  setBusy(true);
                  void onTransfer(transferId, { recipHorseId, transferDate, notes: transferNotes || undefined }).finally(() => {
                    setBusy(false);
                    setTransferId(null);
                  });
                }}
              >
                Transfer
              </button>
              <button type="button" className="rp-btn" onClick={() => setTransferId(null)}>Cancel</button>
            </div>
          </div>
        </ReproSheet>
      ) : null}
    </>
  );
}
