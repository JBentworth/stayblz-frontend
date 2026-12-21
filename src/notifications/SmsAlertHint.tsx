import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useFeatures } from "../features/flags";
import { parseSmsAlerts, smsRouteMissing } from "./smsAlerts";
import { smsAlertsApi } from "./smsAlertsApi";
import "./notifications.css";

/**
 * One quiet line for racing and tune-in alerts. Hidden unless texting is on.
 * Does not send a text.
 */
export default function SmsAlertHint() {
  const flags = useFeatures();
  const [state, setState] = useState<"off" | "setup" | "on">("off");

  useEffect(() => {
    if (!flags.sms) {
      setState("off");
      return;
    }
    const controller = new AbortController();
    smsAlertsApi
      .get(controller.signal)
      .then((body) => {
        if (controller.signal.aborted) return;
        const sms = parseSmsAlerts(body);
        const racingOn = sms.types.find((item) => item.key === "racing")?.enabled !== false;
        const tuneOn = sms.types.find((item) => item.key === "tune_in")?.enabled !== false;
        setState(sms.enabled && sms.optedIn && sms.phone && (racingOn || tuneOn) ? "on" : "setup");
      })
      .catch((reason) => {
        if (controller.signal.aborted) return;
        setState(smsRouteMissing(reason) || flags.sms ? "setup" : "off");
      });
    return () => controller.abort();
  }, [flags.sms]);

  if (!flags.sms || state === "off") return null;
  return (
    <p className="nt-sms-hint">
      {state === "on" ? (
        <>
          Racing and tune-in alerts can also arrive by text, with a link back to Stayblz. Change that in{" "}
          <Link to="/account/notifications">Notifications</Link>.
        </>
      ) : (
        <>
          Racing and tune-in alerts can also arrive by text. Add a mobile number in{" "}
          <Link to="/account/notifications">Notifications</Link>.
        </>
      )}
    </p>
  );
}
