import type { RefObject } from "react";
import CardFields, { emptyCard, type CardValue, type FieldsHandle } from "./CardFields";
import { billingApi, methodLabel, workingMethods, type Method } from "./billingApi";
import { takesBanks, useProcessor } from "./processor/processor";

/** Pick a saved card / bank account, or add a new one (saved to the account, so renewals can use it). */
export type MethodChoice = { mode: "saved"; id: string } | { mode: "new"; value: CardValue };

export const initialChoice = (methods: Method[], defaultId: string | null | undefined, allow: { card: boolean; bank: boolean } = { card: true, bank: true }): MethodChoice => {
  const usable = workingMethods(methods).filter((m) => (m.type === "card" ? allow.card : allow.bank));
  const preferred = usable.find((m) => m.id === defaultId) ?? usable[0];
  return preferred ? { mode: "saved", id: preferred.id } : { mode: "new", value: emptyCard(allow.card ? "card" : "bank") };
};

/** After a refused payment and a fresh list: the same choice while it can still pay, otherwise the form for a new one.
 *  Never another saved card by itself: the person picks what is charged. */
export const choiceAfter = (choice: MethodChoice, methods: Method[], allow: { card: boolean; bank: boolean } = { card: true, bank: true }): MethodChoice =>
  choice.mode === "saved" && !workingMethods(methods).some((m) => m.id === choice.id) ? { mode: "new", value: emptyCard(allow.card ? "card" : "bank") } : choice;

/** Plain words about what to fix in the card form; `field` = which field to mark. */
export class FieldsError extends Error {
  constructor(
    message: string,
    readonly field?: string,
  ) {
    super(message);
  }
}

/** A new card/bank from the form, saved to the account (processor setup step included). Returns its id. */
export async function saveNewMethod(fields: FieldsHandle | null, extra: Record<string, unknown> = {}): Promise<string> {
  if (!fields) throw new FieldsError("The card form isn't ready yet. Try again in a moment.");
  const r = await fields.collect({ purpose: "save", startSetup: (type) => billingApi.startSetup(type) });
  if (!r.payload) throw new FieldsError(r.error, r.field);
  const { method } = await billingApi.addMethod({ ...r.payload, ...extra });
  return method.id;
}

/** Turns the choice into a saved method id (saving the new card first). Throws FieldsError / ApiError with plain words. */
export async function methodIdFor(choice: MethodChoice, fields: RefObject<FieldsHandle>): Promise<string> {
  if (choice.mode === "saved") return choice.id;
  return saveNewMethod(fields.current);
}

const expired = (m: Method) => {
  if (m.type !== "card" || !m.expMonth || !m.expYear) return false;
  const now = new Date();
  return m.expYear < now.getFullYear() || (m.expYear === now.getFullYear() && m.expMonth < now.getMonth() + 1);
};

export default function MethodPicker({
  methods,
  choice,
  onChange,
  allowCard = true,
  allowBank = true,
  disabled = false,
  errorField,
  defaultId,
  fieldsRef,
}: {
  methods: Method[];
  choice: MethodChoice;
  onChange: (c: MethodChoice) => void;
  allowCard?: boolean;
  allowBank?: boolean;
  disabled?: boolean;
  errorField?: string;
  defaultId?: string | null;
  /** Read the new card's form through this (methodIdFor). */
  fieldsRef: RefObject<FieldsHandle>;
}) {
  const processor = useProcessor();
  const usable = methods.filter((m) => (m.type === "card" ? allowCard : allowBank));
  /** What can be added here. Empty = only a bank account would do and the processor can't take one: the form says so. */
  const addable = [allowCard && "card", allowBank && takesBanks(processor) && "bank account"].filter(Boolean).join(" or ");
  return (
    <fieldset className="bl-picker" disabled={disabled}>
      <legend>Pay with</legend>
      {usable.map((m) => (
        <label key={m.id} className={`bl-pick${choice.mode === "saved" && choice.id === m.id ? " is-on" : ""}${expired(m) || m.blocked ? " is-expired" : ""}`}>
          <input type="radio" name="bl-method" checked={choice.mode === "saved" && choice.id === m.id} disabled={m.blocked} onChange={() => onChange({ mode: "saved", id: m.id })} />
          <span className="bl-pick-main">
            <strong>{methodLabel(m)}</strong>
            <small>
              {m.blocked ? "Can't be used: the last payment from it didn't go through" : m.type === "card" ? (expired(m) ? "Expired" : `Expires ${String(m.expMonth).padStart(2, "0")}/${String(m.expYear).slice(-2)}`) : "Bank transfer"}
              {m.id === defaultId ? " · Default" : ""}
            </small>
          </span>
        </label>
      ))}
      {addable && (
        <label className={`bl-pick${choice.mode === "new" ? " is-on" : ""}`}>
          <input
            type="radio"
            name="bl-method"
            checked={choice.mode === "new"}
            onChange={() => onChange({ mode: "new", value: emptyCard(allowCard ? "card" : "bank") })}
          />
          <span className="bl-pick-main">
            <strong>{`${usable.length ? "Use a new" : "Add a"} ${addable}`}</strong>
            <small>Saved to your account so renewals and autopay can use it</small>
          </span>
        </label>
      )}
      {choice.mode === "new" && (
        <div className="bl-pick-new">
          <CardFields ref={fieldsRef} value={choice.value} onChange={(value) => onChange({ mode: "new", value })} allowBank={allowBank} allowCard={allowCard} errorField={errorField} disabled={disabled} />
        </div>
      )}
    </fieldset>
  );
}
