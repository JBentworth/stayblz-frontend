import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import Modal from "./Modal";
import { useStableApi, useWorkspace, type Teammate } from "../workspace";
import type { InventoryItem, TrackedHorse } from "../types";
import { zoneDateInput } from "../appTime";
import PublicFactsFillLoader from "../horses/PublicFactsFillLoader";
import { FindHorseButton, PublicLookupNotice } from "../horses/PublicLookupNotice";
import { ageFromYear, sexCode } from "../horses/publicProfile";
import { usePublicHorseLookup } from "../horses/usePublicHorseLookup";
import { SEX_LABELS, type HorseSex } from "./community/api";
import { useBarnClients } from "../reproduction/BarnClientPicker";
import BarnHorseStatusField from "../inventory/BarnHorseStatusField";
import { BARN_HORSE_STATUSES, matchBarnStatus, tidyBarnStatus } from "../inventory/barnHorseStatus";

type ClientMode = "name" | "member" | "billing";
type Members = { status: "idle" | "loading" | "ready" | "error"; list: Teammate[]; error: string };
const roleNote = (m: Teammate) => (m.role === "owner" ? " (owner)" : m.role === "manager" ? " (manager)" : "");
export default function HorseEditor({
  item,
  tracking,
  onClose,
  onSaved,
}: {
  item?: InventoryItem;
  tracking?: TrackedHorse;
  onClose: () => void;
  onSaved: () => void;
}) {
  const api = useStableApi();
  const { active } = useWorkspace();
  const mode = !!tracking;
  const initial: Record<string, string | number> = tracking
    ? {
        status: tracking.status,
        condition: tracking.condition,
        trainer: tracking.trainer,
        jockey: tracking.jockey,
        form: tracking.form,
        lastWorkout: tracking.lastWorkout,
        nextRace: tracking.nextRace ?? "",
        location: tracking.location,
      }
    : {
        horseName: item?.horseName ?? "",
        breed: item?.breed ?? "Thoroughbred",
        age: item?.age ? item.age : "",
        sex: item?.sex?.trim() ? item.sex : "Not recorded",
        status: item?.status ?? "Active",
        // Boss, 2026-11-29: label a horse in the stable as a client's horse.
        ownership: item?.ownership ?? "stable",
        clientName: item?.clientName ?? "",
        // User, 2026-12-01: the client can also be someone on the team ("" = a typed name).
        clientUserId: item?.clientUserId ?? "",
        billingClientId: item?.billingClientId ?? "",
        stable: item?.stable ?? active?.name ?? "",
        valueUsd: item?.valueUsd ?? 0,
        acquiredAt: item?.acquiredAt ?? zoneDateInput(),
        saddlecloth: item?.saddlecloth ? item.saddlecloth : "",
      };
  const [values, setValues] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [clientMode, setClientMode] = useState<ClientMode>(item?.billingClientId ? "billing" : item?.clientUserId ? "member" : "name");
  const barnClients = useBarnClients(!mode && values.ownership === "client" ? active?.id ?? "" : "");
  const [clientError, setClientError] = useState("");
  const [members, setMembers] = useState<Members>({ status: "idle", list: [], error: "" });
  const [membersAttempt, setMembersAttempt] = useState(0);
  const memberSelect = useRef<HTMLSelectElement>(null);
  const breedTouched = useRef(false);
  const adding = !tracking && !item;
  const lookup = usePublicHorseLookup({
    enabled: adding,
    name: String(values.horseName ?? ""),
    hints: () => ({
      breed: breedTouched.current ? String(values.breed ?? "") : "",
      sex: String(values.sex ?? "") === "Not recorded" ? "" : String(values.sex ?? ""),
    }),
    slots: [
      {
        id: "breed",
        label: "Breed",
        blank: () => {
          const breed = String(values.breed ?? "");
          return (!breedTouched.current && (breed === "Thoroughbred" || !breed.trim())) || !breed.trim();
        },
        read: () => String(values.breed ?? ""),
        write: (value) => setValues((current) => ({ ...current, breed: value })),
        pick: (profile) => profile.fields.breed || "",
      },
      {
        id: "sex",
        label: "Sex",
        blank: () => {
          const sex = String(values.sex ?? "");
          return !sex.trim() || sex === "Not recorded";
        },
        read: () => String(values.sex ?? ""),
        write: (value) => setValues((current) => ({ ...current, sex: value })),
        pick: (profile) => {
          const code = sexCode(profile.fields.sex || "");
          return code ? SEX_LABELS[code as HorseSex] : profile.fields.sex || "";
        },
      },
      {
        id: "age",
        label: "Age",
        blank: () => !Number(values.age),
        read: () => (values.age ? String(values.age) : ""),
        write: (value) => setValues((current) => ({ ...current, age: Number(value) })),
        pick: (profile) => ageFromYear(profile.fields.foalingYear || profile.fields.foalingDate || ""),
      },
    ],
  });
  const wantsMembers = !mode && values.ownership === "client" && clientMode === "member";

  // The team is only loaded once someone picks "Someone on this team" (or the horse is already linked).
  useEffect(() => {
    if (!wantsMembers) return;
    const controller = new AbortController();
    setMembers((m) => ({ ...m, status: "loading", error: "" }));
    api
      .get<{ members: Teammate[] }>("/api/workspaces/members", { signal: controller.signal })
      .then((d) => {
        if (!Array.isArray(d.members)) throw Error("The team list couldn't be read.");
        if (!controller.signal.aborted) setMembers({ status: "ready", list: d.members, error: "" });
      })
      .catch((e) => {
        if (!controller.signal.aborted)
          setMembers({ status: "error", list: [], error: e instanceof Error ? e.message : "The team list couldn't be loaded." });
      });
    return () => controller.abort();
  }, [api, wantsMembers, membersAttempt]);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError("");
    setClientError("");
    if (!tracking && !String(values.horseName ?? "").trim()) {
      setError("Enter a horse name.");
      return;
    }
    // A stable's own horse never keeps a client; a typed name is never linked to anyone.
    let body: Record<string, unknown> = {
      ...values,
      age: values.age === "" || values.age == null ? 0 : Number(values.age),
      saddlecloth: values.saddlecloth === "" || values.saddlecloth == null ? 0 : Number(values.saddlecloth),
    };
    if (!tracking) body.status = matchBarnStatus(String(values.status ?? ""), [...BARN_HORSE_STATUSES, tidyBarnStatus(String(item?.status ?? ""))]) || "Active";
    if (!tracking) {
      if (values.ownership !== "client") body = { ...body, clientName: "", clientUserId: null, billingClientId: null };
      else if (clientMode === "billing") {
        const picked = barnClients.find((client) => client.id === values.billingClientId);
        if (!values.billingClientId) {
          setClientError("Choose a Barn Office client, or type the client's name.");
          return;
        }
        body = { ...values, billingClientId: values.billingClientId, clientName: picked?.name ?? values.clientName, clientUserId: null };
      } else if (clientMode === "member") {
        const picked = members.list.find((m) => m.id === values.clientUserId);
        if (!values.clientUserId) {
          setClientError("Choose someone on the team, or type the client's name.");
          memberSelect.current?.focus();
          return;
        }
        body = { ...values, clientName: picked?.displayName ?? values.clientName, billingClientId: null };
      } else body = { ...values, clientUserId: null, billingClientId: null };
    }
    setBusy(true);
    try {
      if (tracking) await api.patch(`/api/horses/${tracking.id}`, body);
      else if (item) await api.patch(`/api/inventory/${item.id}`, body);
      else await api.post("/api/inventory", body);
      onSaved();
      onClose();
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Horse details could not be saved.",
      );
    } finally {
      setBusy(false);
    }
  }
  const labels: Record<string, string> = {
    horseName: "Horse name",
    breed: "Breed",
    age: "Age",
    sex: "Sex",
    status: "Status",
    ownership: "Whose horse",
    clientName: "Client (owner) name",
    stable: "Barn / location label",
    valueUsd: "Estimated value (USD)",
    acquiredAt: "Acquired date",
    saddlecloth: "Saddlecloth",
    condition: "Condition (0–100)",
    trainer: "Trainer",
    jockey: "Jockey",
    form: "Recent form",
    lastWorkout: "Last workout",
    nextRace: "Next race",
    location: "Location",
  };
  return (
    <Modal
      label={
        mode ? "Update horse tracking" : item ? "Edit horse" : "Add a horse"
      }
      onClose={onClose}
      className="gx-layer"
    >
      <form className="horse-editor" onSubmit={save}>
        <h2>
          {mode ? "Update tracking" : item ? "Edit horse" : "Add a horse"}
        </h2>
        <p>Saved to {active?.name}. Stable members can view these records.</p>
        {item?.ownerHorseId ? <PublicFactsFillLoader horseId={item.ownerHorseId} /> : null}
        <div className="horse-editor-fields">
          {Object.entries(values)
            .filter(([key]) => key !== "clientUserId" && key !== "billingClientId" && (key !== "clientName" || values.ownership === "client"))
            .map(([key, value]) => key === "clientName" ? (
            <fieldset className="horse-editor-client" key={key} disabled={busy}>
              <legend>Client</legend>
              <div className="hec-choice">
                {(
                  [
                    ...(barnClients.length ? ([["billing", "Barn Office client"]] as const) : []),
                    ["name", "Type a name"],
                    ["member", "Someone on this team"],
                  ] as const
                ).map(([m, text]) => (
                  <label key={m} className="hec-option">
                    <input
                      type="radio"
                      name="client-mode"
                      checked={clientMode === m}
                      onChange={() => {
                        setClientMode(m);
                        setClientError("");
                      }}
                    />
                    <span>{text}</span>
                  </label>
                ))}
              </div>
              {clientMode === "billing" ? (
                <label>
                  Barn Office client
                  <select
                    value={String(values.billingClientId ?? "")}
                    aria-invalid={!!clientError}
                    onChange={(e) => {
                      const id = e.target.value;
                      const picked = barnClients.find((client) => client.id === id);
                      setClientError("");
                      setValues((v) => ({ ...v, billingClientId: id, clientName: picked?.name ?? v.clientName }));
                    }}
                  >
                    <option value="">Choose a Barn Office client</option>
                    {barnClients.map((client) => (
                      <option key={client.id} value={client.id}>
                        {client.name}
                      </option>
                    ))}
                  </select>
                </label>
              ) : clientMode === "name" ? (
                <label>
                  {labels.clientName}
                  <input
                    value={value}
                    maxLength={120}
                    onChange={(e) => setValues((v) => ({ ...v, clientName: e.target.value }))}
                  />
                </label>
              ) : members.status === "error" ? (
                <p className="hec-note" role="alert">
                  {members.error}{" "}
                  <button type="button" className="ws-button" onClick={() => setMembersAttempt((a) => a + 1)}>
                    Retry
                  </button>
                </p>
              ) : members.status !== "ready" ? (
                <p className="hec-note" role="status">Loading your team…</p>
              ) : !members.list.length ? (
                <p className="hec-note">
                  No one else is on this team yet. Invite them from <Link to="/stables">My stables &amp; team</Link>.
                </p>
              ) : (
                <label>
                  Team member
                  <select
                    ref={memberSelect}
                    value={values.clientUserId}
                    aria-invalid={!!clientError}
                    onChange={(e) => {
                      const id = e.target.value;
                      setClientError("");
                      setValues((v) => ({ ...v, clientUserId: id }));
                    }}
                  >
                    <option value="">Choose someone</option>
                    {members.list.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.displayName}
                        {roleNote(m)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {clientMode === "member" && (
                <p className="hec-hint">Only people on {active?.name ?? "this team"} can be picked. Their name updates if they change it.</p>
              )}
              {clientError && (
                <p className="form-error" role="alert">
                  {clientError}
                </p>
              )}
            </fieldset>
          ) : key === "status" && !mode ? (
            <BarnHorseStatusField
              key={key}
              value={String(value)}
              disabled={busy}
              onChange={(status) => setValues((v) => ({ ...v, status }))}
            />
          ) : (
            key === "horseName" && adding ? (
            <div className="pf-name-block" key={key}>
              <label htmlFor="inv-horse-name">{labels.horseName}</label>
              <div className="pf-name-row">
                <input
                  id="inv-horse-name"
                  disabled={busy}
                  value={value}
                  required
                  maxLength={120}
                  onChange={(e) => setValues((current) => ({ ...current, horseName: e.target.value }))}
                  onBlur={lookup.onBlur}
                />
                <FindHorseButton disabled={lookup.busy || String(value).trim().length < 3} onClick={() => void lookup.run(true)} />
              </div>
              <PublicLookupNotice busy={lookup.busy} note={lookup.note} found={lookup.found} onUndo={lookup.undo} />
            </div>
          ) : (
            <label key={key}>
              {labels[key]}
              {key === "ownership" ? (
                <select
                  disabled={busy}
                  value={value}
                  onChange={(e) => setValues((v) => ({ ...v, ownership: e.target.value }))}
                >
                  <option value="stable">The stable's own horse</option>
                  <option value="client">A client's horse</option>
                </select>
              ) : key === "sex" ? (
                <select
                  disabled={busy}
                  value={String(value || "Not recorded")}
                  onChange={(e) => setValues((v) => ({ ...v, sex: e.target.value }))}
                >
                  {["Not recorded", "Colt", "Filly", "Mare", "Stallion", "Gelding", "Ridgling"].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              ) : key === "status" ? (
                <select
                  disabled={busy}
                  value={value}
                  onChange={(e) =>
                    setValues((v) => ({ ...v, [key]: e.target.value }))
                  }
                >
                  {[
                    "Race ready",
                    "In training",
                    "Recovering",
                    "Entered",
                    "Resting",
                  ].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              ) : (
                <input
                  disabled={busy}
                  value={value}
                  type={
                    typeof value === "number" || key === "age" || key === "saddlecloth" || key === "valueUsd" || key === "condition"
                      ? "number"
                      : key === "acquiredAt"
                        ? "date"
                        : "text"
                  }
                  min={typeof value === "number" || key === "age" || key === "saddlecloth" || key === "valueUsd" || key === "condition" ? 0 : undefined}
                  max={
                    key === "condition"
                      ? 100
                      : key === "age"
                        ? 50
                        : key === "saddlecloth"
                          ? 99
                          : undefined
                  }
                  required={["horseName", "breed", "acquiredAt"].includes(key)}
                  maxLength={
                    key === "nextRace" || key === "lastWorkout" ? 200 : 120
                  }
                  onChange={(e) => {
                    if (key === "breed") breedTouched.current = true;
                    setValues((v) => ({
                      ...v,
                      [key]:
                        key === "age" || key === "saddlecloth"
                          ? e.target.value === ""
                            ? ""
                            : Number(e.target.value)
                          : typeof value === "number"
                            ? Number(e.target.value)
                            : e.target.value,
                    }));
                  }}
                />
              )}
            </label>
          )))}
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="horse-editor-actions">
          <button className="ws-button" type="button" onClick={onClose}>
            Cancel
          </button>
          <button className="ws-button sg-primary" disabled={busy || (!tracking && !String(values.horseName ?? "").trim())}>
            {busy ? "Saving…" : "Save horse"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
