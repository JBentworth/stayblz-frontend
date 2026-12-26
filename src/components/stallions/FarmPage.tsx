import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useAuth } from "../../auth";
import { canUse } from "../account/roles";
import ClaimDialog, { ClaimOffer } from "./ClaimDialog";
import StallionCard from "./StallionCard";
import StallionPricingDisclaimer from "./StallionPricingDisclaimer";
import StallionsNav, { StallionsDisclaimer, useCompare } from "./StallionsNav";
import { stallionsApi } from "./api";
import { isKnownBreed } from "./breeds";
import { rememberStallionCards } from "./stallionPreview";
import { FarmContactList, ListedByBadge, claimConflictMessage } from "./listing";
import { regionLabel } from "./options";
import type { FarmPage as Farm, StallionCard as Card, StallionClaim } from "./types";

/** One farm: contact details, its published stallions (60 a page), and a claim. */
export default function FarmPage({ signedIn }: { signedIn: boolean }) {
  const { id = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isAdmin = canUse(user, "admin");
  const qh = useCompare("quarter_horse");
  const tb = useCompare("thoroughbred");
  const other = useCompare("other");
  const [state, setState] = useState<{ loading: boolean; error: string; missing: boolean; farm: Farm | null; list: Card[] }>({
    loading: true,
    error: "",
    missing: false,
    farm: null,
    list: [],
  });
  const [page, setPage] = useState(0);
  const [claiming, setClaiming] = useState(false);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const c = new AbortController();
    setState((st) => ({ ...st, loading: true, error: "" }));
    stallionsApi
      .farm(id, page, c.signal)
      .then((farm) => {
        if (c.signal.aborted) return;
        rememberStallionCards(farm.stallions);
        setState((st) => ({
          loading: false,
          error: "",
          missing: false,
          farm,
          list: page === 0 ? farm.stallions : [...st.list, ...farm.stallions.filter((s) => !st.list.some((have) => have.id === s.id))],
        }));
      })
      .catch((e) => {
        if (c.signal.aborted) return;
        const status = (e as { status?: number }).status;
        setState((st) => ({ ...st, loading: false, missing: status === 404, error: e instanceof Error ? e.message : "This farm couldn't be loaded." }));
      });
    return () => c.abort();
  }, [id, page, version]);

  const farm = state.farm;
  useEffect(() => {
    if (farm && params.get("claim") === "1" && signedIn && !farm.claimed && !farm.claimPending) setClaiming(true);
  }, [farm, params, signedIn]);

  if (state.loading && !farm)
    return (
      <div className="st-page">
        <p className="st-count-line" role="status">
          Loading…
        </p>
      </div>
    );
  if (!farm)
    return (
      <div className="st-page">
        <div className="st-empty gx-glass" role="alert">
          <h2>{state.missing ? "This farm isn't listed." : "This farm couldn't be loaded."}</h2>
          <p>{state.missing ? "The link may be out of date." : state.error}</p>
          <Link to="/stallions" className="btn btn-primary">
            Browse stallions
          </Link>
        </div>
      </div>
    );

  const tray = (breed: string) => (breed === "quarter_horse" ? qh : breed === "thoroughbred" ? tb : other);
  const picked = qh.ids.length + tb.ids.length + other.ids.length;
  const closeClaim = () => {
    setClaiming(false);
    if (params.get("claim")) {
      params.delete("claim");
      setParams(params, { replace: true });
    }
  };

  async function toggleSave(s: Card) {
    if (saving) return;
    setSaving(s.id);
    const on = !s.saved;
    const patch = (fn: (x: Card) => Card) => setState((st) => ({ ...st, list: st.list.map((x) => (x.id === s.id ? fn(x) : x)) }));
    patch((x) => ({ ...x, saved: on, saves: Math.max(0, x.saves + (on ? 1 : -1)) }));
    try {
      const r = await stallionsApi.save(s.id, on);
      patch((x) => ({ ...x, saved: r.saved, saves: r.saves }));
    } catch (e) {
      patch((x) => ({ ...x, saved: s.saved, saves: s.saves }));
      setNotice(e instanceof Error ? e.message : "That didn't save. Try again.");
    } finally {
      setSaving(null);
    }
  }

  async function withdraw() {
    const mine = farm?.mine;
    if (!mine) return;
    setBusy(true);
    setNotice("");
    try {
      await stallionsApi.withdrawClaim(mine.id);
      setNotice("Claim withdrawn.");
      setPage(0);
      setVersion((v) => v + 1);
    } catch (e) {
      setNotice(claimConflictMessage(e, "That claim couldn't be withdrawn."));
    } finally {
      setBusy(false);
    }
  }

  function sent(claim: StallionClaim) {
    setClaiming(false);
    setNotice(claim.status === "pending" ? "Claim sent. Stayblz will review it." : "Claim sent.");
    setPage(0);
    setVersion((v) => v + 1);
    closeClaim();
  }

  const place = [farm.location, regionLabel(farm.region)].filter(Boolean).join(" · ");

  return (
    <div className="st-page">
      <StallionsNav
        signedIn={signedIn}
        title={
          <>
            {farm.name}
            <ListedByBadge listedBy={farm.listedBy} className="st-title-tag" />
          </>
        }
        lead={place || "Stallions standing at this farm."}
      />
      {notice && (
        <p className="st-alert is-ok" role="status">
          {notice}{" "}
          <button type="button" className="st-link" onClick={() => setNotice("")}>
            Dismiss
          </button>
        </p>
      )}
      <section className="st-panel gx-glass" aria-label="Farm contact">
        <h2 className="st-panel-title">Contact</h2>
        {farm.listedBy === "stayblz" && <p className="st-muted">Listed by Stayblz from public farm information. Stayblz does not own or manage this farm.</p>}
        {editing ? (
          <FarmEditor
            farm={farm}
            allowName={isAdmin && !farm.claimed}
            onCancel={() => setEditing(false)}
            onSaved={(next) => {
              setState((st) => ({ ...st, farm: next }));
              setEditing(false);
              setNotice("Contact details saved.");
            }}
          />
        ) : (
          <>
            <FarmContactList contact={{ id: farm.id, name: farm.name, phone: farm.phone, email: farm.email, website: farm.website, location: farm.location, region: farm.region, claimed: farm.claimed }} />
            {!farm.phone && !farm.email && !farm.website && !farm.location && <p className="st-muted">No phone, email or website is listed yet.</p>}
            {farm.canEdit && (
              <button type="button" className="btn btn-quiet" onClick={() => setEditing(true)}>
                Edit contact
              </button>
            )}
          </>
        )}
        {!farm.claimed && (
          <ClaimOffer
            signedIn={signedIn}
            loginTo={`/stallions/farms/${farm.id}?claim=1`}
            pending={farm.claimPending === true}
            mine={farm.mine}
            busy={busy}
            label="Claim this farm"
            onClaim={() => setClaiming(true)}
            onWithdraw={() => void withdraw()}
          >
            {!!farm.unclaimedStallions && (
              <p className="st-muted">
                {farm.unclaimedStallions === 1 ? "1 published stallion here is still unclaimed." : `${farm.unclaimedStallions} published stallions here are still unclaimed.`}
              </p>
            )}
          </ClaimOffer>
        )}
      </section>

      {state.list.length === 0 && !state.loading ? (
        <div className="st-empty gx-glass">
          <h2>No published stallions at {farm.name} yet.</h2>
          <p>Drafts stay off this page until they are published.</p>
        </div>
      ) : (
        <>
          <p className="st-count-line" role="status">
            {state.loading ? "Loading…" : <strong>{farm.total.toLocaleString("en-US")} {farm.total === 1 ? "stallion" : "stallions"}</strong>}
          </p>
          <StallionPricingDisclaimer variant="banner" />
          <ul className={`st-grid${state.loading ? " is-loading" : ""}`}>
            {state.list.map((s) => {
              const compare = tray(isKnownBreed(s.breed) ? s.breed : "other");
              return (
                <li key={s.id}>
                  <StallionCard
                    stallion={s}
                    compared={compare.ids.includes(s.id)}
                    compareFull={compare.full}
                    onCompare={() => compare.toggle(s.id)}
                    onSave={signedIn ? () => void toggleSave(s) : undefined}
                    saving={saving === s.id}
                  />
                </li>
              );
            })}
          </ul>
          {farm.more && (
            <div className="st-more">
              <button type="button" className="btn btn-quiet" disabled={state.loading} onClick={() => setPage((n) => n + 1)}>
                {state.loading ? "Loading…" : "Show more stallions"}
              </button>
            </div>
          )}
        </>
      )}
      <StallionsDisclaimer />
      {picked > 0 && (
        <div className="st-tray gx-glass" role="region" aria-label="Compare stallions">
          <span>
            <strong>{picked}</strong> picked to compare
          </span>
          <button
            type="button"
            className="btn btn-primary"
            disabled={qh.ids.length < 2 && tb.ids.length < 2 && other.ids.length < 2}
            onClick={() => {
              const breed = qh.ids.length >= 2 ? "quarter_horse" : tb.ids.length >= 2 ? "thoroughbred" : "other";
              const ids = tray(breed).ids;
              navigate(`/stallions/compare?breed=${encodeURIComponent(breed === "other" ? "" : breed)}&ids=${ids.join(",")}`);
            }}
          >
            Compare
          </button>
        </div>
      )}
      {claiming && (
        <ClaimDialog
          title={farm.name}
          farmWide
          chooseScope={false}
          draftKey={`stallions.claim.farm.${farm.id}`}
          onSubmit={(body) => stallionsApi.claimFarm(farm.id, body)}
          onClose={closeClaim}
          onSent={sent}
        />
      )}
    </div>
  );
}

function FarmEditor({
  farm,
  allowName,
  onCancel,
  onSaved,
}: {
  farm: Farm;
  allowName: boolean;
  onCancel: () => void;
  onSaved: (farm: Farm) => void;
}) {
  const [form, setForm] = useState({ name: farm.name, phone: farm.phone, email: farm.email, website: farm.website, location: farm.location });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (key: keyof typeof form, value: string) => setForm((f) => ({ ...f, [key]: value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const next = await stallionsApi.updateFarm(farm.id, {
        phone: form.phone.trim(),
        email: form.email.trim(),
        website: form.website.trim(),
        location: form.location.trim(),
        ...(allowName && form.name.trim() && form.name.trim() !== farm.name ? { name: form.name.trim() } : {}),
      });
      onSaved(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Those details couldn't be saved.");
      setBusy(false);
    }
  }

  return (
    <form className="st-form" onSubmit={(e) => void submit(e)} noValidate>
      {allowName && (
        <label className="st-field">
          <span>Farm name</span>
          <input value={form.name} maxLength={80} disabled={busy} onChange={(e) => set("name", e.target.value)} />
        </label>
      )}
      <div className="st-grid-2">
        <label className="st-field">
          <span>Phone</span>
          <input value={form.phone} maxLength={30} disabled={busy} onChange={(e) => set("phone", e.target.value)} />
        </label>
        <label className="st-field">
          <span>Email</span>
          <input type="email" value={form.email} maxLength={120} disabled={busy} onChange={(e) => set("email", e.target.value)} />
        </label>
        <label className="st-field">
          <span>Website</span>
          <input value={form.website} maxLength={300} disabled={busy} onChange={(e) => set("website", e.target.value)} />
        </label>
        <label className="st-field">
          <span>Location</span>
          <input value={form.location} maxLength={80} disabled={busy} onChange={(e) => set("location", e.target.value)} />
        </label>
      </div>
      {error && (
        <p className="st-alert is-error" role="alert">
          {error}
        </p>
      )}
      <div className="st-actions">
        <button type="button" className="btn btn-quiet" disabled={busy} onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? "Saving…" : "Save contact"}
        </button>
      </div>
    </form>
  );
}
