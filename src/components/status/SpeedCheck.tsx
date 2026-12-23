import { useCallback, useRef, useState } from "react";
import {
  connectionHint,
  measure,
  rateDatabase,
  rateDownload,
  rateServer,
  rateSite,
  rateTypical,
  serverShare,
  verdictFor,
  visitTimings,
  type Measured,
  type Rating,
  type ServerSide,
} from "./speedMeasure";
import { fmtTime } from "../../appTime";

const ms = (value: number | null) => (value === null ? "No answer" : value < 1000 ? `${value} ms` : `${(value / 1000).toFixed(1)} s`);
const WORD: Record<Rating, string> = { good: "Fast", ok: "OK", slow: "Slow", none: "" };
const TONE: Record<Rating, string> = { good: "is-good", ok: "is-ok", slow: "is-bad", none: "" };
const STEP = { site: "Timing your connection…", server: "Timing the Stayblz server…", download: "Measuring download speed…" };

const VERDICT = {
  good: ["good", "Your internet and Stayblz are both fast right now", "If a page still feels slow, reload it once, or try \"Refresh the app\" below."],
  you: [
    "warn",
    "It looks like your connection",
    "Stayblz's server is answering quickly, but the path from this device is slow. Move closer to your Wi-Fi, switch between Wi-Fi and mobile data, or close downloads and video on this network.",
  ],
  us: ["bad", "It looks like Stayblz", "Your connection is fine, but our server is answering slowly right now. You don't need to change anything; it's on us."],
  both: ["bad", "Both look slow right now", "Your connection is slow, and our server is answering slowly too. Try again in a few minutes."],
  offline: ["bad", "You're offline", "This device has no internet connection, so there's nothing to measure yet."],
  unreachable: ["bad", "Stayblz can't be reached from this device", "Neither the website nor the server answered. Check your internet first; if other sites work, it's us."],
} as const;

function Row({ label, hint, value, rating }: { label: string; hint: string; value: string; rating: Rating }) {
  return (
    <div className="spd-row">
      <dt>
        {label}
        <small>{hint}</small>
      </dt>
      <dd className={TONE[rating]}>
        <b>{value}</b>
        {WORD[rating] && <span className="spd-chip">{WORD[rating]}</span>}
      </dd>
    </div>
  );
}

/**
 * "Is it my internet or Stayblz?" Times this device's connection, the download speed and the Stayblz server, puts
 * the server's own numbers beside them, and says in one line whose side is slow. Starts only when Check speed is pressed.
 */
export default function SpeedCheck({ online, server, serverKnown }: { online: boolean; server: ServerSide; serverKnown: boolean }) {
  const [result, setResult] = useState<Measured | null>(null);
  const [step, setStep] = useState<keyof typeof STEP | null>(null);
  const [at, setAt] = useState(0);
  const latest = useRef(0);
  const visit = visitTimings();
  const hint = connectionHint();

  const run = useCallback(async () => {
    const id = ++latest.current;
    setStep("site");
    const measured = await measure((next) => id === latest.current && setStep(next));
    if (id !== latest.current) return;
    setResult(measured);
    setAt(Date.now());
    setStep(null);
  }, []);

  const verdict = result ? verdictFor(online, result, server) : null;
  const [tone, title, text] = verdict
    ? VERDICT[verdict]
    : step
      ? (["wait", "Measuring…", "This takes a few seconds."] as const)
      : (["wait", "Not measured yet", "Run the check when you want a reading. It is not automatic."] as const);
  const share = result ? serverShare(result) : null;

  return (
    <section className={`svc-card spd is-${tone}`} aria-labelledby="spd-title">
      <h2 id="spd-title">Speed check: is it my internet or Stayblz?</h2>
      <div className="svc-verdict spd-verdict" role="status" aria-live="polite">
        <span className="svc-light" aria-hidden="true" />
        <div>
          <h3>{step && !result ? STEP[step] : title}</h3>
          <p>{step && !result ? "This takes a few seconds." : text}</p>
        </div>
      </div>

      <div className="spd-groups">
        <div>
          <h3 className="spd-group">Your side</h3>
          <dl className="spd-rows">
            <Row
              label="Your connection"
              hint="A round trip from this device to Stayblz's website"
              value={result ? ms(result.siteMs) : "…"}
              rating={result ? rateSite(result.siteMs) : "none"}
            />
            <Row
              label="Download speed"
              hint="How fast this device receives data from Stayblz"
              value={result ? (result.downMbps === null ? "Couldn't measure" : result.downMbps > 100 ? "Over 100 Mbps" : `${result.downMbps} Mbps`) : "…"}
              rating={result ? rateDownload(result.downMbps) : "none"}
            />
          </dl>
          {hint && <p className="spd-note">{hint}</p>}
        </div>
        <div>
          <h3 className="spd-group">Stayblz's side</h3>
          <dl className="spd-rows">
            <Row
              label="Stayblz server"
              hint={result?.apiMs != null ? `Its own share of a ${ms(result.apiMs)} answer` : "How long our server takes to answer"}
              value={result ? ms(share) : "…"}
              rating={result ? (result.apiMs === null ? "slow" : rateServer(result)) : "none"}
            />
            <Row
              label="Database"
              hint="How long the server waits for saved data"
              value={!serverKnown ? "…" : server.database === "down" ? "Not answering" : ms(server.databaseMs)}
              rating={!serverKnown ? "none" : server.database === "down" ? "slow" : rateDatabase(server.databaseMs)}
            />
            <Row
              label="Recent answers"
              hint={
                server.typicalMs === null
                  ? "Typical time for a request in the last 5 minutes"
                  : `Typical request in the last 5 minutes${server.slowMs !== null ? ` (slowest 1 in 20: ${ms(server.slowMs)})` : ""}`
              }
              value={!serverKnown ? "…" : server.typicalMs === null ? "Quiet" : ms(server.typicalMs)}
              rating={!serverKnown ? "none" : rateTypical(server.typicalMs)}
            />
          </dl>
          {serverKnown && server.errorPercent !== null && server.errorPercent > 2 && (
            <p className="spd-note is-bad">{server.errorPercent}% of recent requests failed on our side.</p>
          )}
        </div>
      </div>

      {visit && (
        <p className="spd-note">
          This visit: Stayblz's first answer took {ms(visit.firstByteMs)}, and the app was ready after {ms(visit.readyMs)}.
        </p>
      )}
      <div className="svc-foot">
        <span>{at ? `Measured at ${fmtTime(at, { hour: "numeric", minute: "2-digit", second: "2-digit", timeZoneName: "short" })}` : "Not measured yet"}</span>
        <button type="button" className="btn btn-quiet" onClick={() => void run()} disabled={!!step}>
          {step ? STEP[step] : result ? "Run again" : "Check speed"}
        </button>
      </div>
    </section>
  );
}
