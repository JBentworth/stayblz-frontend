import { useEffect, useState } from "react";
import { api } from "../api";
import { barnClientsFrom, type BarnClient } from "./service";

export function useBarnClients(stableId: string) {
  const [clients, setClients] = useState<BarnClient[]>([]);

  useEffect(() => {
    if (!stableId) {
      setClients([]);
      return;
    }
    const controller = new AbortController();
    api
      .get<unknown>("/api/workspace/billing/clients", {
        headers: { "X-Stayblz-Stable": stableId },
        signal: controller.signal,
      })
      .then((body) => {
        if (controller.signal.aborted) return;
        const next = barnClientsFrom(body);
        setClients((current) => (
          current.length === next.length && current.every((client, index) => (
            client.id === next[index]?.id
            && client.name === next[index]?.name
            && (client.email ?? "") === (next[index]?.email ?? "")
            && (client.phone ?? "") === (next[index]?.phone ?? "")
          ))
            ? current
            : next
        ));
      })
      .catch(() => {
        if (!controller.signal.aborted) setClients((current) => (current.length ? [] : current));
      });
    return () => controller.abort();
  }, [stableId]);

  return clients;
}

export default function BarnClientPicker({
  id,
  clients,
  billingClientId,
  clientName,
  onPick,
  onName,
}: {
  id: string;
  clients: BarnClient[];
  billingClientId: string;
  clientName: string;
  onPick: (id: string, name: string) => void;
  onName: (name: string) => void;
}) {
  if (!clients.length) {
    return (
      <div className="rp-field">
        <label htmlFor={`${id}-name`}>Client name</label>
        <input id={`${id}-name`} value={clientName} onChange={(e) => onName(e.target.value)} />
      </div>
    );
  }
  return (
    <>
      <div className="rp-field">
        <label htmlFor={id}>Barn Office client</label>
        <select
          id={id}
          value={billingClientId}
          onChange={(e) => {
            const next = e.target.value;
            const found = clients.find((client) => client.id === next);
            onPick(next, found?.name ?? clientName);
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
      {!billingClientId ? (
        <div className="rp-field">
          <label htmlFor={`${id}-name`}>Or type a client name</label>
          <input id={`${id}-name`} value={clientName} onChange={(e) => onName(e.target.value)} />
        </div>
      ) : null}
    </>
  );
}
