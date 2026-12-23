import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../auth";
import usePublicMotion from "../components/usePublicMotion";
import PublicHeader from "../components/PublicHeader";
import PublicFooter from "../components/PublicFooter";
import BackButton from "../components/ui/BackButton";
import FacebookSharePack from "../components/marketplace/FacebookSharePack";
import MarketDisclaimer from "../components/marketplace/MarketDisclaimer";
import { MessageSeller } from "../components/marketplace/ListingDetails";
import { loadPublicMarketplaceListing } from "../components/marketplace/publicListing";
import type { PublicMarketplaceListing as ListingView } from "../share/marketplacePublicParse";
import {
  BREEDS,
  COLORS,
  DISCIPLINES,
  GENDERS,
  TYPES,
  formatAge,
  formatHands,
  formatPrice,
  labelOf,
  type Listing,
} from "../components/marketplace/options";
import {
  foaledYearOf,
  isMarketplaceListingId,
  marketplaceListingPath,
  marketplaceLoginPath,
  pedigreeLine,
} from "../share/marketplaceShare";
import "../components/layout-glass.css";
import "./landing.css";
import "./faq.css";
import "./public-marketplace.css";

const SAVE_KEY = "stayblz.marketplace.saved";

function readSaved(): string[] {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}

function writeSaved(ids: string[]) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(ids.slice(0, 80)));
  } catch {
    /* Saving stays on this device only. */
  }
}

function asMemberListing(listing: ListingView): Listing {
  return {
    id: listing.id,
    name: listing.name,
    price: listing.price ?? 0,
    breed: listing.breed,
    discipline: listing.discipline,
    type: listing.type,
    gender: listing.gender,
    color: listing.color,
    age: listing.age,
    heightIn: listing.heightIn,
    location: listing.location,
    sellerName: listing.sellerName || "the seller",
    mine: !!listing.mine,
    createdAt: "",
    updatedAt: "",
    cover: null,
    photoCount: listing.photos.length,
    videoCount: 0,
    documentCount: listing.documents.length,
    description: listing.description,
  };
}

export default function PublicMarketplaceListing() {
  const { user } = useAuth();
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const [listing, setListing] = useState<ListingView | null>(null);
  const [phase, setPhase] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [message, setMessage] = useState("");
  const [photo, setPhoto] = useState(0);
  const [shareOpen, setShareOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const [inquire, setInquire] = useState(false);

  useEffect(() => {
    if (!isMarketplaceListingId(id)) {
      setPhase("missing");
      setListing(null);
      return;
    }
    const controller = new AbortController();
    setPhase("loading");
    setMessage("");
    loadPublicMarketplaceListing(id, { signedIn: !!user, signal: controller.signal })
      .then((next) => {
        if (controller.signal.aborted) return;
        setListing(next);
        setPhoto(0);
        setSaved(readSaved().includes(next.id));
        setPhase("ready");
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setListing(null);
        setMessage(error instanceof Error ? error.message : "This listing couldn't be loaded.");
        setPhase(/no longer available|isn't available/i.test(error instanceof Error ? error.message : "") ? "missing" : "error");
      });
    return () => controller.abort();
  }, [id, user]);

  const login = marketplaceLoginPath(id);
  const year = listing ? foaledYearOf(listing) : null;
  const pedigree = listing ? pedigreeLine(listing) : "";
  const photos = listing?.photos ?? [];
  const current = photos[Math.min(photo, Math.max(photos.length - 1, 0))];

  const facts = useMemo(() => {
    if (!listing) return [];
    return [
      { label: "Breed", value: labelOf(BREEDS, listing.breed) },
      { label: "Sex", value: labelOf(GENDERS, listing.gender) },
      { label: "Color", value: labelOf(COLORS, listing.color) },
      { label: "Age", value: formatAge(listing.age) },
      { label: "Foaled", value: year ? String(year) : "—" },
      { label: "Location", value: listing.location || "—" },
      { label: "Discipline", value: listing.discipline ? labelOf(DISCIPLINES, listing.discipline) : "—" },
      { label: "Type", value: listing.type ? labelOf(TYPES, listing.type) : "—" },
      { label: "Height", value: listing.heightIn ? formatHands(listing.heightIn) : "—" },
    ];
  }, [listing, year]);

  function requireAccount() {
    navigate(login, { state: { destination: marketplaceListingPath(id), intent: "inquire about this listing" } });
  }

  function saveListing() {
    if (!user) return requireAccount();
    if (!listing) return;
    const next = new Set(readSaved());
    if (next.has(listing.id)) next.delete(listing.id);
    else next.add(listing.id);
    writeSaved([...next]);
    setSaved(next.has(listing.id));
  }

  const verified = listing
    ? [
        ...(listing.verified ?? []),
        listing.documents.length ? `${listing.documents.length} document${listing.documents.length === 1 ? "" : "s"} on file` : "",
        listing.photos.length ? `${listing.photos.length} photo${listing.photos.length === 1 ? "" : "s"}` : "",
        pedigree ? "Pedigree listed" : "",
      ].filter(Boolean)
    : [];

  const body = (
    <div className={`pm${user ? " pm-signed-in gx-layer" : ""}`}>
      {phase === "loading" && (
        <p className="pm-note" role="status">
          Loading this listing…
        </p>
      )}
      {(phase === "missing" || phase === "error") && (
        <section className="pm-card gx-glass">
          <p className="pm-kicker">Marketplace</p>
          <h1>{phase === "missing" ? "This listing isn't available" : "This listing couldn't be loaded"}</h1>
          <p className="pm-note">{message || "The link may be old, or the horse is no longer listed."}</p>
          {user ? (
            <Link className="pm-btn" to="/marketplace">
              Back to Marketplace
            </Link>
          ) : (
            <Link className="pm-btn" to="/login">
              Sign in
            </Link>
          )}
        </section>
      )}
      {phase === "ready" && listing && (
        <>
          <article className="pm-card gx-glass">
            <div className="pm-hero">
              <div>
                <div className={`pm-stage${current ? "" : " is-empty"}`}>
                  {current ? <img src={current.url} alt={`${listing.name} photo ${photo + 1}`} /> : <span>Stayblz</span>}
                </div>
                {photos.length > 1 && (
                  <div className="pm-thumbs" role="tablist" aria-label="Listing photos">
                    {photos.map((item, index) => (
                      <button
                        type="button"
                        key={`${item.url}-${index}`}
                        className={`pm-thumb${index === photo ? " is-active" : ""}`}
                        role="tab"
                        aria-selected={index === photo}
                        aria-label={`Photo ${index + 1}`}
                        onClick={() => setPhoto(index)}
                      >
                        <img src={item.url} alt="" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="pm-title">
                <p className="pm-kicker">Marketplace listing</p>
                <h1>{listing.name}</h1>
                {pedigree ? <p className="pm-pedigree">{pedigree}</p> : <p className="pm-pedigree">Pedigree not listed</p>}
                <p className="pm-meta">
                  {[labelOf(BREEDS, listing.breed), year ? `Foaled ${year}` : formatAge(listing.age), listing.location]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {user && typeof listing.price === "number" && listing.price > 0 && (
                  <p className="pm-meta">{formatPrice(listing.price)}</p>
                )}
                <div className="pm-actions">
                  {!listing.mine && (
                    <button
                      type="button"
                      className="pm-btn pm-btn-primary"
                      onClick={() => (user ? setInquire(true) : requireAccount())}
                    >
                      Message seller
                    </button>
                  )}
                  <button type="button" className="pm-btn" onClick={saveListing}>
                    {saved ? "Saved" : "Save"}
                  </button>
                  {!listing.mine && (
                    <button type="button" className="pm-btn" onClick={() => (user ? setInquire(true) : requireAccount())}>
                      Make offer / Inquire
                    </button>
                  )}
                  <button type="button" className="pm-btn" onClick={() => setShareOpen(true)}>
                    Share to Facebook
                  </button>
                </div>
              </div>
            </div>
          </article>

          <section className="pm-card gx-glass" aria-labelledby="pm-facts">
            <p className="pm-kicker">Details</p>
            <h2 id="pm-facts">Horse facts</h2>
            <dl className="pm-facts">
              {facts.map((fact) => (
                <div key={fact.label}>
                  <dt>{fact.label}</dt>
                  <dd>{fact.value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="pm-card gx-glass" aria-labelledby="pm-about">
            <p className="pm-kicker">Description</p>
            <h2 id="pm-about">About this horse</h2>
            <p className="pm-copy">{listing.description || "The seller hasn't added a description."}</p>
          </section>

          <section className="pm-card gx-glass" aria-labelledby="pm-verified">
            <p className="pm-kicker">Verified details</p>
            <h2 id="pm-verified">What this listing includes</h2>
            {verified.length ? (
              <ul className="pm-verified">
                {verified.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            ) : (
              <p className="pm-note">No extra verified details are listed yet.</p>
            )}
            {listing.documents.length > 0 && (
              <ul className="pm-verified">
                {listing.documents.map((doc) => (
                  <li key={doc.id}>{doc.name}</li>
                ))}
              </ul>
            )}
          </section>

          {user && inquire && !listing.mine && (
            <section className="pm-card gx-glass">
              <MessageSeller listing={asMemberListing(listing)} autoFocus />
            </section>
          )}

          {!user && (
            <aside className="pm-card gx-glass pm-join">
              <p className="pm-kicker">Free account</p>
              <h2>Message the seller on Stayblz</h2>
              <p className="pm-note">Sign in to message, save, or inquire. The listing stays open to read.</p>
              <Link className="pm-btn pm-btn-primary" to={login} state={{ destination: marketplaceListingPath(id), intent: "inquire about this listing" }}>
                Sign in to inquire
              </Link>
            </aside>
          )}
          <MarketDisclaimer className="pm-note" />
        </>
      )}
      {shareOpen && listing && <FacebookSharePack listing={listing} onClose={() => setShareOpen(false)} />}
    </div>
  );

  if (user) return body;
  return <GuestShell>{body}</GuestShell>;
}

function GuestShell({ children }: { children: ReactNode }) {
  const pageRef = usePublicMotion();
  return (
    <div className="landing gx-layer gx-public" id="top" ref={pageRef}>
      <a className="ld-skip" href="#listing-main">
        Skip to the listing
      </a>
      <PublicHeader />
      <main className="faq-main" id="listing-main">
        <BackButton className="legal-back public-back" signedIn={false} />
        {children}
      </main>
      <PublicFooter />
    </div>
  );
}

export function MarketplaceShareRedirect() {
  const { id = "" } = useParams();
  const to = isMarketplaceListingId(id) ? marketplaceListingPath(id) : "/marketplace";
  return <NavigateReplace to={to} />;
}

function NavigateReplace({ to }: { to: string }) {
  const navigate = useNavigate();
  useEffect(() => {
    navigate(to, { replace: true });
  }, [navigate, to]);
  return (
    <p className="pm-note" role="status">
      Opening this listing…
    </p>
  );
}
