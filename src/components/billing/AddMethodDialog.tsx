import { useRef, useState } from "react";
import Modal from "../Modal";
import DialogHead from "../ui/DialogHead";
import CardFields, { emptyCard, type FieldsHandle } from "./CardFields";
import { FieldsError, saveNewMethod } from "./MethodPicker";
import { takesBanks, useProcessor } from "./processor/processor";
import TestModeNotice from "./TestModeNotice";
import { useFeatures } from "../../features/flags";
import "./billing.css";

/** Add a card or bank account to your account (the processor's own fields; test mode: Stayblz test numbers only). */
export default function AddMethodDialog({ onClose, onAdded, first }: { onClose: () => void; onAdded: () => void; first: boolean }) {
  const [value, setValue] = useState(emptyCard());
  const [kind, setKind] = useState<"card" | "bank">("card");
  const [makeDefault, setMakeDefault] = useState(first);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [field, setField] = useState<string>();
  const fields = useRef<FieldsHandle>(null);
  const processor = useProcessor();
  const plansOn = useFeatures().billingPlans;

  async function save() {
    if (busy) return;
    setBusy(true);
    setError("");
    setField(undefined);
    try {
      await saveNewMethod(fields.current, { makeDefault });
      onAdded();
    } catch (e) {
      if (e instanceof FieldsError) setField(e.field);
      setError(e instanceof Error ? e.message : "It couldn't be added.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal label="Add a payment method" onClose={busy ? () => undefined : onClose} className="modal-wide gx-layer bl-dialog bl-method-sheet">
      <DialogHead kicker="PAYMENT METHODS" title={plansOn ? "Add a payment method" : takesBanks(processor) ? "Add a card or bank account" : "Add a card"} onClose={busy ? undefined : onClose} />
      {plansOn ? <p className="bl-hint">Apple Pay, Google Pay, Link, cards, and US bank accounts can all be saved here.</p> : null}
      <form
        className="dlg bl-checkout"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <TestModeNotice compact />
        {processor.provider === "stripe" && takesBanks(processor) && !plansOn && (
          <div className="bl-seg bl-pay-kind" role="group" aria-label="Payment method">
            <button type="button" aria-pressed={kind === "card"} className={kind === "card" ? "is-on" : ""} onClick={() => setKind("card")}>
              Card
            </button>
            <button type="button" aria-pressed={kind === "bank"} className={kind === "bank" ? "is-on" : ""} onClick={() => setKind("bank")}>
              US bank account
            </button>
          </div>
        )}
        <CardFields ref={fields} value={value} onChange={setValue} errorField={field} disabled={busy} allowCard={processor.provider === "stripe" ? (plansOn ? true : kind === "card") : true} allowBank={processor.provider === "stripe" ? (plansOn ? true : kind === "bank") : true} />
        <button type="button" className={`btn btn-quiet${makeDefault ? " is-on" : ""}`} aria-pressed={makeDefault} disabled={busy || first} onClick={() => setMakeDefault((on) => !on)}>
          {makeDefault ? "Default for plans and bills" : "Use for plans and bills by default"}
        </button>
        <p className="bl-hint">
          {(processor.provider === "stripe" ? kind === "bank" : value.kind === "bank")
            ? "ACH debits the US bank account you connect. Stayblz keeps the bank name and the last 4 digits. The full account number is never stored."
            : "Stayblz keeps only the last 4 digits and the expiry. The full card number is never stored."}
        </p>
        {error && <p className="bl-error" role="alert">{error}</p>}
        <div className="dlg-actions">
          <button type="button" className="btn btn-quiet" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Saving…" : processor.provider === "stripe" && kind === "bank" ? "Connect bank account" : value.kind === "card" ? "Save card" : "Save bank account"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
