import { useState } from "react";
import { zoneDateInput } from "../appTime";
import { useStableApi } from "../workspace";
import BarnClientPicker from "./BarnClientPicker";
import {
  clientMareDraftError,
  clientMareEnrollBody,
  clientMareInventoryBody,
  inventoryItemId,
} from "./clientMare";
import { reproError } from "./errors";
import type { BarnClient } from "./service";
import type { useReproApi } from "./api";

export type SavedClientMare = {
  horseId: string;
  horseName: string;
  billingClientId: string;
  clientName: string;
};

export default function AddClientMare({
  id,
  clients,
  stableName,
  api,
  createdHorseId,
  initialName = "",
  initialClientName = "",
  initialBillingClientId = "",
  requireBillingClient = false,
  onCreated,
  onSaved,
  onCancel,
}: {
  id: string;
  clients: BarnClient[];
  stableName: string;
  api: ReturnType<typeof useReproApi>;
  createdHorseId: string;
  initialName?: string;
  initialClientName?: string;
  initialBillingClientId?: string;
  requireBillingClient?: boolean;
  onCreated: (horseId: string, draft: Omit<SavedClientMare, "horseId">) => void;
  onSaved: (saved: SavedClientMare) => void | Promise<void>;
  onCancel?: () => void;
}) {
  const stableApi = useStableApi();
  const [horseName, setHorseName] = useState(initialName);
  const [billingClientId, setBillingClientId] = useState(initialBillingClientId);
  const [clientName, setClientName] = useState(initialClientName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const save = async () => {
    if (busy) return;
    const draft = {
      horseName,
      clientName,
      billingClientId,
      stableName,
      acquiredAt: zoneDateInput(),
    };
    const problem = clientMareDraftError(draft, { requireBillingClient: requireBillingClient && clients.length > 0 });
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError("");
    try {
      let horseId = createdHorseId;
      if (!horseId) {
        const created = await stableApi.post<unknown>("/api/inventory", clientMareInventoryBody(draft));
        horseId = inventoryItemId(created);
        if (!horseId) throw new Error("The mare was saved, but her record id was missing. Try again.");
        onCreated(horseId, {
          horseName: horseName.trim() || initialName.trim(),
          billingClientId,
          clientName: clientName.trim(),
        });
      }
      await api.enroll(clientMareEnrollBody({ memberHorseId: horseId, billingClientId, clientName }));
      await onSaved({
        horseId,
        horseName: horseName.trim() || initialName.trim(),
        billingClientId,
        clientName: clientName.trim(),
      });
    } catch (reason) {
      setError(reproError(reason, "The client mare couldn't be saved. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rp-add-mare">
      <p className="rp-muted">Add a client mare to inventory and enroll her here.</p>
      {createdHorseId ? (
        <p className="rp-muted" role="status">
          This mare is already in inventory. Save again to enroll her.
        </p>
      ) : null}
      <div className="rp-fields">
        <div className="rp-field">
          <label htmlFor={`${id}-name`}>Mare name</label>
          <input
            id={`${id}-name`}
            value={horseName}
            maxLength={120}
            disabled={busy || !!createdHorseId}
            onChange={(event) => setHorseName(event.target.value)}
          />
        </div>
        {requireBillingClient && clients.length ? (
          <div className="rp-field">
            <label htmlFor={`${id}-client`}>Barn Office client</label>
            <select
              id={`${id}-client`}
              value={billingClientId}
              disabled={busy}
              onChange={(event) => {
                const next = event.target.value;
                const found = clients.find((client) => client.id === next);
                setBillingClientId(next);
                setClientName(found?.name ?? "");
              }}
            >
              <option value="">Choose a Barn Office client</option>
              {clients.map((client) => (
                <option key={client.id} value={client.id}>
                  {client.name}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <BarnClientPicker
            id={`${id}-client`}
            clients={clients}
            billingClientId={billingClientId}
            clientName={clientName}
            onPick={(nextId, name) => {
              setBillingClientId(nextId);
              setClientName(name);
            }}
            onName={(name) => {
              setClientName(name);
              setBillingClientId("");
            }}
          />
        )}
      </div>
      {error ? <p className="rp-add-mare-error" role="alert">{error}</p> : null}
      <div className="rp-add-mare-actions">
        <button type="button" className="rp-btn is-primary" disabled={busy} onClick={() => void save()}>
          {busy ? "Saving…" : createdHorseId ? "Enroll mare" : "Save client mare"}
        </button>
        {onCancel ? (
          <button type="button" className="rp-btn" disabled={busy} onClick={onCancel}>
            Cancel
          </button>
        ) : null}
      </div>
    </div>
  );
}
