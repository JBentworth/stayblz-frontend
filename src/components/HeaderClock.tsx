import { useEffect, useState } from "react";
import { ZONE_LABEL, fmt, zoneAbbr } from "../appTime";

/** A small live clock in the header, in Stayblz's one time zone (Utah). Ticks on the second; rests while the tab is hidden. */
export default function HeaderClock() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let timer = 0;
    const tick = () => {
      setNow(Date.now());
      timer = window.setTimeout(tick, 1000 - (Date.now() % 1000) + 5);
    };
    const start = () => {
      window.clearTimeout(timer);
      if (!document.hidden) tick();
    };
    start();
    document.addEventListener("visibilitychange", start);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", start);
    };
  }, []);
  const time = fmt(now, { hour: "numeric", minute: "2-digit", second: "2-digit" });
  const zone = zoneAbbr(now);
  return (
    <time className="gx-clock" dateTime={new Date(now).toISOString()} title={`${ZONE_LABEL} · ${fmt(now, { weekday: "long", month: "long", day: "numeric" })}`}>
      <span className="gx-clock-dot" aria-hidden="true" />
      <span className="gx-clock-time">{time}</span>
      <span className="gx-clock-zone">{zone}</span>
    </time>
  );
}
