import { forwardRef, useImperativeHandle } from "react";
import TestCardFields, { type TestCardFieldsProps } from "./TestCardFields";
import { HOSTED_FIELDS, type CollectContext, type FieldsHandle } from "./processor/hosted";
import { useProcessor } from "./processor/processor";

export { cardPayload, emptyCard, type CardPayload, type CardValue } from "./TestCardFields";
export type { FieldsHandle } from "./processor/hosted";

/**
 * The card / bank account form every money screen uses. It shows the fields of the processor the server uses:
 * the Stayblz test processor's own fields, or a real processor's hosted fields (processor/hosted.ts). Dialogs read
 * what was entered through the ref: `await ref.current.collect({ purpose })` → a token or plain words.
 * `purpose="pay"` = used once, for this bill only (the same word goes to `collect`).
 * `askEmail` = a real processor's form also asks where to send the receipt (the test processor sends none).
 * `value` / `onChange` only matter for the test fields (a real processor keeps what's typed inside its own frame).
 */
const CardFields = forwardRef<FieldsHandle, TestCardFieldsProps & { purpose?: CollectContext["purpose"]; askEmail?: boolean }>(function CardFields({ purpose = "save", askEmail = false, ...props }, ref) {
  const config = useProcessor();
  const Hosted = config.provider === "test" ? null : (HOSTED_FIELDS[config.provider] ?? null);
  if (config.provider === "test") return <TestCardFields ref={ref} {...props} />;
  if (Hosted)
    return <Hosted ref={ref} config={config} purpose={purpose} allowCard={props.allowCard ?? true} allowBank={props.allowBank ?? true} disabled={props.disabled ?? false} askEmail={askEmail} errorField={props.errorField} />;
  return <NotConnected ref={ref} label={config.label} />;
});
export default CardFields;

/** The server uses a processor this version of the app can't draw fields for (an old tab after a release). */
const NotConnected = forwardRef<FieldsHandle, { label: string }>(function NotConnected({ label }, ref) {
  useImperativeHandle(ref, () => ({ collect: async () => ({ error: "Refresh the page to pay: Stayblz has been updated." }) }), []);
  return (
    <p className="bl-error" role="alert">
      Card payments through {label} need the latest version of Stayblz. Refresh the page.
    </p>
  );
});
