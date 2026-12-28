import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../auth";
import usePublicMotion from "../components/usePublicMotion";
import PublicHeader from "../components/PublicHeader";
import PublicFooter from "../components/PublicFooter";
import FacebookSharePack from "../components/marketplace/FacebookSharePack";
import MarketDisclaimer from "../components/marketplace/MarketDisclaimer";
import CatalogGallery from "../components/marketplace/CatalogGallery";
import { MessageSeller } from "../components/marketplace/ListingDetails";
import { loadPublicMarketplaceListing } from "../components/marketplace/publicListing";
import {
  PAPERS_ON_FILE,
  breedingLabel,
  catalogFromListing,
  documentKindLabel,
  formatStat,
  honestPapersCopy,
  offerTermsLabel,
  pedigreeSlots,
  raceHasRecord,
} from "../components/marketplace/catalogParse";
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
} from "../share/marketplaceShare";
import HorsePedigreeLine from "../horses/HorsePedigreeLine";
import "../components/layout-glass.css";
import "./landing.css";
import "./faq.css";
import "../components/marketplace/catalog.css";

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

function fact(label: string, value: string) {
  return value ? { label, value } : null;
}

export default function PublicMarketplaceListing() {
  const { user } = useAuth();
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const [listing, setListing] = useState<ListingView | null>(null);
  const [phase, setPhase] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [message, setMessage] = useState("");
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
  const catalog = useMemo(
    () =>
      listing
        ? catalogFromListing({
            ...listing,
            ...(listing.catalog ?? {}),
            description: listing.description,
            photoUrl: listing.photoUrl,
            photos: listing.photos,
            media: listing.media ?? listing.photos,
            documents: listing.documents,
          })
        : null,
    [listing],
  );
  const year = listing ? catalog?.foaledYear ?? foaledYearOf(listing) : null;
  const pedigreeHorse = listing
    ? {
        sire: catalog?.pedigree.sire || listing.sire,
        dam: catalog?.pedigree.dam || listing.dam,
        damSire: catalog?.pedigree.damSire || "",
      }
    : null;

  const facts = useMemo(() => {
    if (!listing || !catalog) return [];
    return [
      fact("Sex", labelOf(GENDERS, listing.gender)),
      fact("Color", labelOf(COLORS, listing.color)),
      fact("Height", listing.heightIn ? formatHands(listing.heightIn) : ""),
      fact("Foaled", year ? String(year) : formatAge(listing.age)),
      fact("Breed", labelOf(BREEDS, listing.breed)),
      fact("Location", listing.location),
      fact("Registration", catalog.registration),
      fact("Tattoo", catalog.tattoo),
      fact("Microchip", catalog.microchip),
      fact("Consignor", catalog.consignor || listing.sellerName || ""),
      fact("Barn", catalog.barn),
      fact("Discipline", listing.discipline ? labelOf(DISCIPLINES, listing.discipline) : ""),
      fact("Type", listing.type ? labelOf(TYPES, listing.type) : ""),
    ].filter((item): item is { label: string; value: string } => !!item);
  }, [listing, catalog, year]);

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

  const slots = catalog ? pedigreeSlots(catalog.pedigree) : [];
  const raceReady = catalog ? raceHasRecord(catalog.race) : false;
  const papersLine = catalog?.repository.papersOnFile
    ? PAPERS_ON_FILE
    : (listing?.verified ?? []).map(honestPapersCopy).find((item) => /papers/i.test(item)) || "";
  const askingPrice =
    listing && typeof listing.price === "number" && Number.isFinite(listing.price) && listing.price > 0
      ? formatPrice(listing.price)
      : "";
  const glance = listing
    ? [
        fact("Foaled", year ? String(year) : formatAge(listing.age)),
        fact("Sex", labelOf(GENDERS, listing.gender)),
        fact("Color", labelOf(COLORS, listing.color)),
        fact("Breed", labelOf(BREEDS, listing.breed)),
        fact("Location", listing.location),
        fact("Consignor", catalog?.consignor || listing.sellerName || ""),
      ].filter((item): item is { label: string; value: string } => !!item)
    : [];
  const listingType = listing?.type ? labelOf(TYPES, listing.type) : "";
  const backTo = user ? "/marketplace" : "/";

  const body = (
    <div className={`pm mc mc-page${user ? " pm-signed-in gx-layer" : ""}`}>
      <Link className="mc-back" to={backTo}>
        Marketplace
      </Link>
      {phase === "loading" && (
        <p className="mc-note" role="status">
          Loading this listing…
        </p>
      )}
      {(phase === "missing" || phase === "error") && (
        <section className="mc-card gx-glass">
          <p className="mc-kicker">Marketplace catalog</p>
          <h1>{phase === "missing" ? "This listing isn't available" : "This listing couldn't be loaded"}</h1>
          <p className="mc-note">{message || "The link may be old, or the horse is no longer listed."}</p>
          {user ? (
            <Link className="mc-btn" to="/marketplace">
              Back to Marketplace
            </Link>
          ) : (
            <Link className="mc-btn" to="/login">
              Sign in
            </Link>
          )}
        </section>
      )}
      {phase === "ready" && listing && catalog && (
        <>
          <article className="mc-card gx-glass">
            <div className="mc-hero">
              <CatalogGallery name={listing.name} media={catalog.media} />
              <div className="mc-title">
                <div className="mc-title-top">
                  <p className="mc-kicker">Marketplace catalog</p>
                  <div className="mc-badges">
                    {listingType ? <span className="mc-badge">{listingType}</span> : null}
                    {catalog.stateBred ? <span className="mc-badge">{catalog.stateBred}-bred</span> : null}
                  </div>
                </div>
                <h1>{listing.name}</h1>
                {pedigreeHorse ? <HorsePedigreeLine horse={pedigreeHorse} wrap /> : null}
                <p className={`mc-price${askingPrice ? "" : " is-inquiry"}`}>
                  {askingPrice || "Price on inquiry"}
                  {askingPrice && catalog.offerTerms ? <span> · {offerTermsLabel(catalog.offerTerms)}</span> : null}
                </p>
                {glance.length ? (
                  <dl className="mc-glance">
                    {glance.map((item) => (
                      <div key={item.label}>
                        <dt>{item.label}</dt>
                        <dd>{item.value}</dd>
                      </div>
                    ))}
                  </dl>
                ) : null}
                <div className="mc-actions">
                  {!listing.mine && (
                    <button
                      type="button"
                      className="mc-btn mc-btn-primary"
                      onClick={() => (user ? setInquire(true) : requireAccount())}
                    >
                      Message seller
                    </button>
                  )}
                  <button type="button" className="mc-btn" onClick={saveListing}>
                    {saved ? "Saved" : "Save"}
                  </button>
                  {!listing.mine && (
                    <button type="button" className="mc-btn" onClick={() => (user ? setInquire(true) : requireAccount())}>
                      Make offer / Inquire
                    </button>
                  )}
                  <button type="button" className="mc-btn" onClick={() => setShareOpen(true)}>
                    Share to Facebook
                  </button>
                </div>
                <aside className="mc-consignor">
                  <p className="mc-kicker">Consignor</p>
                  <strong>{catalog.consignor || listing.sellerName || "Listed on Stayblz"}</strong>
                  {papersLine ? <p className="mc-note">{papersLine}</p> : <p className="mc-note">Ask the seller for papers and viewing details.</p>}
                </aside>
              </div>
            </div>
          </article>

          {facts.length ? (
            <section className="mc-card gx-glass" aria-labelledby="mc-facts">
              <p className="mc-kicker">Catalog header</p>
              <h2 id="mc-facts">Horse facts</h2>
              <dl className="mc-facts">
                {facts.map((item) => (
                  <div key={item.label}>
                    <dt>{item.label}</dt>
                    <dd>{item.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ) : null}

          {slots.length || catalog.pedigree.family ? (
            <section className="mc-card gx-glass" aria-labelledby="mc-pedigree">
              <p className="mc-kicker">3-generation pedigree</p>
              <h2 id="mc-pedigree">Pedigree</h2>
              <div className="mc-bracket">
                <div className="mc-bracket-row">
                  {slots.slice(0, 2).map((slot) => (
                    <div className="mc-slot" key={slot.label}>
                      <span className="mc-kicker">{slot.label}</span>
                      <strong>{slot.value}</strong>
                    </div>
                  ))}
                </div>
                {slots.length > 2 ? (
                  <div className="mc-bracket-row is-three">
                    {slots.slice(2).map((slot) => (
                      <div className="mc-slot" key={slot.label}>
                        <span className="mc-kicker">{slot.label}</span>
                        <strong>{slot.value}</strong>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
              {catalog.pedigree.family ? <p className="mc-copy">{catalog.pedigree.family}</p> : null}
            </section>
          ) : null}

          <section className="mc-card gx-glass" aria-labelledby="mc-race">
            <p className="mc-kicker">Race record, PPs & works</p>
            <h2 id="mc-race">Performance</h2>
            {raceReady ? (
              <>
                <div className="mc-stats">
                  {[
                    ["Starts", formatStat(catalog.race.starts)],
                    ["Wins", formatStat(catalog.race.wins)],
                    ["Places", formatStat(catalog.race.places)],
                    ["Shows", formatStat(catalog.race.shows)],
                    ["Earnings", catalog.race.earnings || "—"],
                    ["Top Speed Index", catalog.race.topSpeed || "—"],
                  ].map(([label, value]) => (
                    <div className="mc-stat" key={label}>
                      <span>{label}</span>
                      <strong>{value}</strong>
                    </div>
                  ))}
                </div>
                {catalog.race.stakes.length ? (
                  <div className="mc-stakes" aria-label="Stakes and black type">
                    {catalog.race.stakes.map((item) => (
                      <span className="mc-badge" key={item}>
                        {item}
                      </span>
                    ))}
                  </div>
                ) : null}
                {catalog.race.lines.length ? (
                  <ul className="mc-lines">
                    {catalog.race.lines.map((line, index) => (
                      <li key={`${line.date}-${line.track}-${index}`}>
                        <strong>
                          {[line.date, line.track, line.race].filter(Boolean).join(" · ") || "Race line"}
                        </strong>
                        <span className="mc-note">{[line.finish ? `Finished ${line.finish}` : "", line.note].filter(Boolean).join(" · ")}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {catalog.race.workouts.length ? (
                  <ul className="mc-works">
                    {catalog.race.workouts.map((work, index) => (
                      <li key={`${work.date}-${work.track}-${index}`}>
                        <strong>{[work.date, work.track, work.distance, work.time].filter(Boolean).join(" · ") || "Workout"}</strong>
                        {work.note ? <span className="mc-note">{work.note}</span> : null}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {catalog.race.training || catalog.race.soundness ? (
                  <p className="mc-copy">
                    {[catalog.race.training ? `Training: ${catalog.race.training}` : "", catalog.race.soundness ? `Soundness: ${catalog.race.soundness}` : ""]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                ) : null}
              </>
            ) : (
              <p className="mc-note">
                This horse is unraced or has no stored race record, past performances, or timed workouts on this listing yet.
              </p>
            )}
          </section>

          <section className="mc-card gx-glass" aria-labelledby="mc-about">
            <p className="mc-kicker">Catalog description</p>
            <h2 id="mc-about">About this horse</h2>
            <p className="mc-copy">{catalog.description || "The seller hasn't added a catalog description."}</p>
          </section>

          <section className="mc-card gx-glass" aria-labelledby="mc-repo">
            <p className="mc-kicker">Digital repository</p>
            <h2 id="mc-repo">Papers and veterinary file</h2>
            {papersLine ||
            catalog.repository.coggins ||
            catalog.repository.ppe ||
            catalog.repository.xrays ||
            catalog.repository.scope ||
            catalog.repository.breeding ||
            catalog.documents.length ? (
              <dl className="mc-repo">
                {papersLine ? (
                  <div>
                    <dt>Registry</dt>
                    <dd>{PAPERS_ON_FILE}</dd>
                  </div>
                ) : null}
                {catalog.repository.coggins ? (
                  <div>
                    <dt>Coggins</dt>
                    <dd>On file</dd>
                  </div>
                ) : null}
                {catalog.repository.ppe ? (
                  <div>
                    <dt>PPE / vet report</dt>
                    <dd>On file</dd>
                  </div>
                ) : null}
                {catalog.repository.xrays ? (
                  <div>
                    <dt>Radiographs / X-rays</dt>
                    <dd>On file</dd>
                  </div>
                ) : null}
                {catalog.repository.scope ? (
                  <div>
                    <dt>Scope report</dt>
                    <dd>On file</dd>
                  </div>
                ) : null}
                {catalog.repository.breeding ? (
                  <div>
                    <dt>Breeding status</dt>
                    <dd>
                      {[
                        breedingLabel(catalog.repository.breeding),
                        catalog.repository.coveringSire ? `Covering sire ${catalog.repository.coveringSire}` : "",
                        catalog.repository.lastService ? `Last service ${catalog.repository.lastService}` : "",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </dd>
                  </div>
                ) : null}
              </dl>
            ) : (
              <p className="mc-note">No registry papers, Coggins, or vet reports are listed for this horse yet.</p>
            )}
            {user && catalog.documents.length ? (
              <ul className="mc-docs">
                {catalog.documents.map((doc) => (
                  <li key={doc.id}>
                    <strong>{documentKindLabel(doc.kind)}</strong>
                    <a href={`/api/marketplace/media/${doc.id}`} download={doc.name}>
                      {doc.name}
                    </a>
                  </li>
                ))}
              </ul>
            ) : catalog.documents.length || papersLine ? (
              <p className="mc-note">Sign in to open the private document files. The listing stays open to read.</p>
            ) : null}
          </section>

          {user && inquire && !listing.mine && (
            <section className="mc-card gx-glass">
              <MessageSeller listing={asMemberListing(listing)} autoFocus />
            </section>
          )}

          {!user && (
            <aside className="mc-card gx-glass">
              <p className="mc-kicker">Free account</p>
              <h2>Message the seller on Stayblz</h2>
              <p className="mc-note">Sign in to message, save, or inquire. The listing stays open to read.</p>
              <Link className="mc-btn" to={login} state={{ destination: marketplaceListingPath(id), intent: "inquire about this listing" }}>
                Sign in to inquire
              </Link>
            </aside>
          )}
          <MarketDisclaimer className="mc-note" />
        </>
      )}
      {shareOpen && listing && (
        <FacebookSharePack
          listing={{
            ...listing,
            sire: catalog?.pedigree.sire || listing.sire,
            dam: catalog?.pedigree.dam || listing.dam,
            description: catalog?.description || listing.description,
          }}
          onClose={() => setShareOpen(false)}
        />
      )}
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
    <p className="mc-note" role="status">
      Opening this listing…
    </p>
  );
}
