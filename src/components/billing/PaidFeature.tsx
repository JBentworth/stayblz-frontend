import { useCallback, useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { api, ApiError } from "../../api";
import { useWorkspace } from "../../workspace";
import Modal from "../Modal";
import DialogHead from "../ui/DialogHead";
import "./paid-feature.css";

export type PaidFeatureKey = "sms" | "bank_link" | "ai_collections" | "postgrid_mail" | "horse_web_lookup" | "barn_assistant";

export interface PaidFeatureOffer {
  featureKey: string;
  title: string;
  description: string;
  priceSummary: string;
  priceCents: number | null;
  billingUnit: string;
  termsVersion: string;
  approved: boolean;
  acceptedAt: string | null;
  acceptedByUserId: string | null;
}

interface ConsentList {
  hasPaymentMethod?: boolean;
  features?: PaidFeatureOffer[];
}

export const PAID_FEATURE_TITLES: Record<string, string> = {
  sms: "Stayblz Texting",
  bank_link: "Stayblz Bank & Profit Linking",
  ai_collections: "Stayblz Automated Collections",
  postgrid_mail: "Stayblz Mailed Checks & Notices",
  horse_web_lookup: "Stayblz Horse Web Lookup",
  barn_assistant: "Anna, Stayblz Barn Assistant",
  claim_game: "Claim Game",
};

const CONSENT_PATH = "/api/workspace/billing/feature-consents";

/** Billing methods URL that returns to the page that asked for a card or bank account. */
export function billingMethodsHref(returnTo: string, featureKey?: string) {
  const safe = safeReturnTo(returnTo) ?? "/billing";
  const params = new URLSearchParams({ returnTo: safe });
  if (featureKey) params.set("feature", featureKey);
  return `/billing/methods?${params.toString()}`;
}

async function loadFeatureConsents(stableId: string | null): Promise<ConsentList> {
  if (stableId) {
    return api.get<ConsentList>(CONSENT_PATH, { headers: { "X-Stayblz-Stable": stableId } });
  }
  const [body, overview] = await Promise.all([
    api.get<ConsentList>(CONSENT_PATH),
    api.get<{ methods?: unknown[] }>("/api/billing/overview").catch(() => ({ methods: [] })),
  ]);
  return {
    ...body,
    hasPaymentMethod: Array.isArray(overview.methods) && overview.methods.length > 0,
  };
}

async function saveFeatureConsent(feature: PaidFeatureOffer, stableId: string | null) {
  const body = {
    featureKey: feature.featureKey,
    accepted: true,
    termsVersion: feature.termsVersion,
  };
  if (stableId) return api.post(CONSENT_PATH, body, { headers: { "X-Stayblz-Stable": stableId } });
  return api.post(CONSENT_PATH, body);
}

export function safeReturnTo(value: string | null) {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("://") || value.includes("\\")) return null;
  return value;
}

export function approvedOn(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(0, 10);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Denver" });
}

export function PaidFeatureRecord({ feature }: { feature: PaidFeatureOffer | null }) {
  if (!feature?.approved || !feature.acceptedAt) return null;
  const who = feature.acceptedByUserId ? " · saved on this account" : "";
  return (
    <p className="paidf-record">
      Approved {approvedOn(feature.acceptedAt)}
      {who} · {feature.priceSummary}
    </p>
  );
}

interface Ask {
  feature: PaidFeatureOffer;
  hasPaymentMethod: boolean;
  resolve: (ok: boolean) => void;
}

let current: Ask | null = null;
const listeners = new Set<() => void>();

export function askPaidFeature(feature: PaidFeatureOffer, hasPaymentMethod: boolean) {
  return new Promise<boolean>((resolve) => {
    if (current) current.resolve(false);
    current = { feature, hasPaymentMethod, resolve };
    listeners.forEach((listener) => listener());
  });
}

export function paidFeatureBlock(error: unknown): { feature: PaidFeatureOffer; hasPaymentMethod: boolean } | null {
  if (!(error instanceof ApiError) || error.status !== 402) return null;
  if (error.code !== "FEATURE_CONSENT_REQUIRED" && error.code !== "PAYMENT_METHOD_REQUIRED") return null;
  const key = error.details.featureKey;
  if (typeof key !== "string" || !key) return null;
  const title = typeof error.details.title === "string" ? error.details.title : PAID_FEATURE_TITLES[key] ?? "Stayblz";
  const priceSummary = typeof error.details.priceSummary === "string" ? error.details.priceSummary : title;
  return {
    hasPaymentMethod: error.code !== "PAYMENT_METHOD_REQUIRED",
    feature: {
      featureKey: key,
      title,
      description: typeof error.details.description === "string" ? error.details.description : "",
      priceSummary,
      priceCents: typeof error.details.priceCents === "number" ? error.details.priceCents : null,
      billingUnit: typeof error.details.billingUnit === "string" ? error.details.billingUnit : "",
      termsVersion: typeof error.details.termsVersion === "string" ? error.details.termsVersion : "",
      approved: false,
      acceptedAt: null,
      acceptedByUserId: null,
    },
  };
}

export function usePaidFeature(featureKey: PaidFeatureKey) {
  const { active } = useWorkspace();
  const [list, setList] = useState<ConsentList | null>(null);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const reload = useCallback(async () => {
    if (!active?.id && featureKey !== "horse_web_lookup") {
      setList(null);
      setLoadState("error");
      return null;
    }
    try {
      const body = await loadFeatureConsents(active?.id ?? null);
      if (Array.isArray(body.features)) {
        setList(body);
        setLoadState("ready");
        return body;
      }
      setList(null);
      setLoadState("error");
      return null;
    } catch {
      setList(null);
      setLoadState("error");
      return null;
    }
  }, [active?.id, featureKey]);
  useEffect(() => {
    setLoadState("loading");
    void reload();
  }, [reload]);
  const feature = list?.features?.find((item) => item.featureKey === featureKey) ?? null;
  async function ensure() {
    // Fail closed: a missing list or a missing feature row is never treated as approved.
    const current = list && loadState === "ready" ? list : await reload();
    if (!current) return false;
    const row = current.features?.find((item) => item.featureKey === featureKey) ?? null;
    if (!row) return false;
    if (row.approved) return true;
    const ok = await askPaidFeature(row, current.hasPaymentMethod === true);
    if (ok) await reload();
    return ok;
  }
  return {
    feature,
    hasPaymentMethod: list?.hasPaymentMethod === true,
    ensure,
    loadState,
    loadFailed: loadState === "error",
    retry: reload,
  };
}

/** Mount once inside the stable workspace. Opens the price approval before a paid feature runs. */
export default function PaidFeatureHost() {
  const { active } = useWorkspace();
  const location = useLocation();
  const [ask, setAsk] = useState<Ask | null>(null);
  const [checked, setChecked] = useState(false);
  const [hasMethod, setHasMethod] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const listener = () => {
      setAsk(current);
      setChecked(false);
      setError("");
      setHasMethod(current?.hasPaymentMethod === true);
      setBusy(false);
    };
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  useEffect(() => {
    if (!ask) return;
    if (!active?.id && ask.feature.featureKey !== "horse_web_lookup") return;
    let gone = false;
    loadFeatureConsents(active?.id ?? null).then((body) => {
      if (gone) return;
      if (body.hasPaymentMethod === true) setHasMethod(true);
    }).catch(() => undefined);
    return () => {
      gone = true;
    };
  }, [ask, active?.id]);

  if (!ask) return null;
  const feature = ask.feature;
  const returnTo = `${location.pathname}${location.search}`;
  const addCard = billingMethodsHref(returnTo, feature.featureKey);

  function close(ok: boolean) {
    const done = current;
    current = null;
    setAsk(null);
    done?.resolve(ok);
  }

  async function approve() {
    if (busy || !checked || !hasMethod) return;
    setBusy(true);
    setError("");
    try {
      await saveFeatureConsent(feature, active?.id ?? null);
      close(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The approval couldn't be saved.");
      setBusy(false);
    }
  }

  return (
    <Modal label={feature.title} onClose={busy ? () => undefined : () => close(false)} className="gx-layer gx-glass paidf-dialog">
      <DialogHead kicker="STAYBLZ BILLING" title={feature.title} onClose={busy ? undefined : () => close(false)} />
      <div className="dlg">
        <p className="paidf-price">{feature.priceSummary}</p>
        {feature.description ? <p className="paidf-copy">{feature.description}</p> : null}
        {hasMethod ? (
          <p className="paidf-copy">A card or bank account is already on file.</p>
        ) : (
          <>
            <p className="paidf-copy">Add a card or US bank account before Stayblz can bill this.</p>
            <p className="paidf-actions">
              <Link className="paidf-go" to={addCard}>Add card or bank account</Link>
            </p>
          </>
        )}
        <button type="button" className="paidf-check" role="checkbox" aria-checked={checked} onClick={() => setChecked((on) => !on)}>
          <span className="paidf-box" aria-hidden="true" />
          <span className="paidf-check-label">I understand this feature costs {feature.priceSummary} and approve Stayblz billing my payment method on file. This approval is saved to my account record.</span>
        </button>
        {error ? <p className="bl-error" role="alert">{error}</p> : null}
        <div className="paidf-actions">
          <button type="button" className="paidf-quiet" onClick={() => close(false)} disabled={busy}>Not now</button>
          <button type="button" className="paidf-go" onClick={() => void approve()} disabled={busy || !checked || !hasMethod}>
            {busy ? "Saving…" : "Approve & continue"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
