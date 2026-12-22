import { useEffect, useState } from "react";
import { api } from "../../api";

type ArmRow = {
  arm: string;
  priceCents: number;
  shown: number;
  purchaseStarted: number;
  purchased: number;
  freeUsed: number;
  revenueCents: number;
};

export default function HipAiPaywallAdmin() {
  const [rows, setRows] = useState<ArmRow[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get<{ arms: ArmRow[] }>("/api/admin/hip-ai-paywall")
      .then((body) => setRows(body.arms ?? []))
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "The price test could not be loaded."));
  }, []);

  return (
    <div className="as-page">
      <header className="page-head">
        <div className="eyebrow">Admin</div>
        <h1>Hip AI price test</h1>
        <p className="sub">Conversion and revenue by arm.</p>
      </header>
      {error ? <p role="alert">{error}</p> : null}
      <table>
        <thead>
          <tr>
            <th>Arm</th>
            <th>Shown</th>
            <th>Started</th>
            <th>Purchased</th>
            <th>Free looks</th>
            <th>Revenue</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.arm}>
              <td>{row.arm}</td>
              <td>{row.shown}</td>
              <td>{row.purchaseStarted}</td>
              <td>{row.purchased}</td>
              <td>{row.freeUsed}</td>
              <td>${(row.revenueCents / 100).toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
