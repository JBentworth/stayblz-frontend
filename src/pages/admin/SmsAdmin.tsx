import { useState } from "react";
import { api } from "../../api";
import { useLoad } from "../../components/billing/useLoad";
import GlassSelect from "../../components/stallions/GlassSelect";
import "../../components/billing/stable/texting-setup.css";

type Owned = { from: string; stableId: string | null; assigned: boolean; reserved?: boolean };
type StableRow = { id: string; name: string };

/** Stayblz staff assign an owned Telnyx number to one barn. */
export default function SmsAdmin() {
  const numbers = useLoad(() => api.get<{ numbers: Owned[] }>("/api/admin/sms/numbers"), []);
  const stables = useLoad(() => api.get<{ stables: StableRow[] }>("/api/admin/stables"), []);
  const [stableId, setStableId] = useState("");
  const [from, setFrom] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  async function assign() {
    if (!stableId || !from || busy) return;
    setBusy(true);
    setError("");
    try {
      const saved = await api.put<{ from: string }>(`/api/admin/sms/stables/${stableId}`, { from });
      setNote(`Assigned ${saved.from}.`);
      await numbers.reload();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The number could not be assigned.");
    } finally {
      setBusy(false);
    }
  }

  const free = (numbers.data?.numbers ?? []).filter((row) => !row.assigned && !row.reserved);
  return (
    <section className="bl-card gx-glass txt-setup" aria-labelledby="sms-admin-h">
      <h1 id="sms-admin-h">Barn texting numbers</h1>
      <p className="bl-muted">Assign a number already on the Stayblz messaging profile. The account-alert number stays reserved. Assignment waits for an approved barn texting campaign.</p>
      {numbers.error && <p className="bl-error" role="alert">{numbers.error}</p>}
      <GlassSelect
        label="Barn"
        value={stableId}
        onChange={setStableId}
        options={[{ value: "", label: "Choose a barn" }, ...(stables.data?.stables ?? []).map((row) => ({ value: row.id, label: row.name }))]}
      />
      <GlassSelect
        label="Number"
        value={from}
        onChange={setFrom}
        options={[{ value: "", label: free.length ? "Choose an unassigned number" : "No unassigned number" }, ...free.map((row) => ({ value: row.from, label: row.from }))]}
      />
      <button type="button" className="txt-go" disabled={busy || !stableId || !from} onClick={() => void assign()}>
        {busy ? "Assigning…" : "Assign number"}
      </button>
      {note && <p role="status">{note}</p>}
      {error && <p className="bl-error" role="alert">{error}</p>}
      <ul className="bl-list">
        {(numbers.data?.numbers ?? []).map((row) => (
          <li key={row.from}>{row.from}{row.reserved ? " · reserved for Stayblz alerts" : row.assigned ? " · assigned" : " · available"}</li>
        ))}
      </ul>
    </section>
  );
}
