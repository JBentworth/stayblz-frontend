import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import Brand from "../Brand";
import Modal from "../Modal";
import DialogHead from "../ui/DialogHead";
import { followsApi } from "../racing/follows";
import { money, showDate } from "./format";
import { ExampleNote, ResultBadge } from "./parts";
import { createCatalogHorse, loadCatalogPage, type CatalogDam, type CatalogEntry, type CatalogHorse, type SaleCatalogPage } from "./saleCatalog";
import "./saleCatalog.css";

type Load = { page: SaleCatalogPage | null; example: boolean; missing: boolean; error: string };

/** Classic sale-catalog sheet, Stayblz masthead, one page. */
export default function SaleCatalogRoute() {
  const { horseId = "", pageId = "" } = useParams();
  const [state, setState] = useState<Load>({ page: null, example: false, missing: false, error: "" });
  const [attempt, setAttempt] = useState(0);
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setState({ page: null, example: false, missing: false, error: "" });
    loadCatalogPage(horseId, pageId, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setState(result);
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        setState({ page: null, example: false, missing: false, error: error instanceof Error ? error.message : "This catalog page could not be loaded." });
      });
    return () => controller.abort();
  }, [horseId, pageId, attempt]);

  if (!state.page && !state.error && !state.missing) {
    return (
      <div className="sc-page">
        <p className="sc-status" role="status">Loading sale catalog…</p>
      </div>
    );
  }

  if (state.missing || (!state.page && !state.error)) {
    return (
      <div className="sc-page">
        <h1>Sale catalog</h1>
        <p>That catalog page isn't on file.</p>
        <Link className="sc-text-btn" to="/auctions">Auctions</Link>
      </div>
    );
  }

  if (!state.page) {
    return (
      <div className="sc-page">
        <h1>Sale catalog</h1>
        <p className="form-error" role="alert">
          {state.error}{" "}
          <button type="button" className="sc-text-btn" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
        </p>
      </div>
    );
  }

  const page = state.page;
  const description = `${page.title}, hip ${page.hip}. ${page.consignor}. ${page.saleName}.`;
  return (
    <article className="sc-page">
      <SaleCatalogSheet page={page} example={state.example} onShare={() => setSharing(true)} />
      {sharing && (
        <CatalogShare
          title={`${page.title} | Stayblz`}
          description={description}
          path={`/auction/catalog/${horseId}/${pageId}`}
          onClose={() => setSharing(false)}
        />
      )}
    </article>
  );
}

export function SaleCatalogSheet({ page, example, onShare }: { page: SaleCatalogPage; example: boolean; onShare: () => void }) {
  const when = showDate(page.saleDate);
  const [more, setMore] = useState(false);
  const [following, setFollowing] = useState(false);
  const [followNote, setFollowNote] = useState("");
  useCatalogPreview(`${page.title} | Stayblz`, `${page.title}, hip ${page.hip}. ${page.consignor}. ${page.saleName}.`);
  function printPage() {
    setMore(false);
    window.print();
  }
  async function follow() {
    if (following) return;
    setFollowNote("");
    try {
      const horseId = page.horseId || (await createCatalogHorse(page.id));
      await followsApi.set("horse", horseId, true);
      setFollowing(true);
      setFollowNote("Following this horse.");
    } catch (error) {
      setFollowNote(error instanceof Error ? error.message : "That follow could not be saved.");
    }
  }
  return (
    <>
      {example && (
        <ExampleNote>
          Fixture catalog page, copied from the Hip 155 yearling page (Omaha Beach x Blenheim Palace). The names and the race record on this sample are not this horse's record.
        </ExampleNote>
      )}
      <div className="sc-tools sc-no-print">
        <ResultBadge status={page.result?.status} price={page.result?.price} currency={page.result?.currency} buyer={page.result?.buyer} />
        {page.officialCatalogUrl && (
          <a className="sc-text-btn sc-tool-catalog" href={page.officialCatalogUrl} target="_blank" rel="noreferrer" aria-label="View official catalog"><span className="sc-long">View official catalog</span><span className="sc-short">Catalog</span></a>
        )}
        <button type="button" className="sc-text-btn sc-tool-share" aria-label="Share this catalog" onClick={onShare}><span className="sc-long">Share this catalog</span><span className="sc-short">Share</span></button>
        <button type="button" className="sc-text-btn sc-print" onClick={printPage}>Print</button>
        <div className="sc-overflow">
          <button type="button" className="sc-text-btn sc-more-btn" aria-label="More actions" aria-expanded={more} aria-haspopup="menu" onClick={() => setMore((open) => !open)}>•••</button>
          {more && (
            <div className="sc-more-menu" role="menu">
              <button type="button" role="menuitem" onClick={printPage}>Print</button>
            </div>
          )}
        </div>
      </div>
      <button type="button" className="sc-follow sc-no-print" aria-pressed={following} onClick={() => void follow()}>
        {following ? "Following" : "Follow"}
      </button>
      {followNote && <p className="sc-follow-note sc-no-print" role="status">{followNote}</p>}
      <div className="sc-frame gx-glass">
        <div className="sc-paper">
          <header className="sc-mast">
            <Brand />
            <div>
              <p className="sc-word">STAYBLZ<span className="sc-dot">.</span></p>
              <p className="sc-ledger">THE RACING LEDGER</p>
              {(page.saleName || when) && (
                <p className="sc-sale">Sale: {page.saleName}{when ? ` · ${when}` : ""}</p>
              )}
            </div>
          </header>
          <div className="sc-id">
            <p className="sc-barn">{page.barn}</p>
            <p className="sc-consignor">{page.consignor}</p>
            <p className="sc-hipno">
              <span>Hip No.</span>
              <strong>{page.hip}</strong>
            </p>
          </div>
          <h1 className="sc-title">{page.title}</h1>
          <MobilePedigree page={page} />
          <PedigreeBracket page={page} />
          {page.sireParagraph && <SireParagraph text={page.sireParagraph} />}
          {page.dams.map((dam) => (
            <DamBlock key={dam.label} dam={dam} />
          ))}
          <footer className="sc-foot">
            {page.footerFlags.map((flag) => (
              <p key={flag}>{flag}</p>
            ))}
            {page.dateCode && <p className="sc-datecode">{page.dateCode}</p>}
          </footer>
        </div>
      </div>
      {page.racingAs?.record && <RacingCard page={page} example={example} />}
    </>
  );
}

function MobilePedigree({ page }: { page: SaleCatalogPage }) {
  const ped = page.pedigree;
  const foaled = showDate(page.foalingDate);
  return (
    <div className="sc-stack" role="group" aria-label="Three-generation pedigree">
      <p className="sc-stack-subject">
        <strong>{ped.subject || page.title}</strong>
        {foaled ? <span>{foaled}</span> : null}
      </p>
      <StackSide label="Sire" horse={ped.sire} parentSire={ped.ss} parentDam={ped.sd} greats={[ped.sss, ped.ssd, ped.sds, ped.sdd]} />
      <StackSide label="Dam" horse={ped.dam} parentSire={ped.ds} parentDam={ped.dd} greats={[ped.dss, ped.dsd, ped.dds, ped.ddd]} />
    </div>
  );
}

function StackSide({
  label,
  horse,
  parentSire,
  parentDam,
  greats,
}: {
  label: string;
  horse: CatalogHorse;
  parentSire: CatalogHorse;
  parentDam: CatalogHorse;
  greats: CatalogHorse[];
}) {
  return (
    <section className="sc-stack-side">
      <p className="sc-gen">{label}</p>
      <HorseName horse={horse} />
      <div className="sc-stack-rule">
        <p className="sc-gen">Sire</p>
        <HorseName horse={parentSire} />
        <div className="sc-stack-rule">
          <HorseName horse={greats[0]} />
          <HorseName horse={greats[1]} />
        </div>
        <p className="sc-gen">Dam</p>
        <HorseName horse={parentDam} />
        <div className="sc-stack-rule">
          <HorseName horse={greats[2]} />
          <HorseName horse={greats[3]} />
        </div>
      </div>
    </section>
  );
}

function PedigreeBracket({ page }: { page: SaleCatalogPage }) {
  const ped = page.pedigree;
  const foaled = showDate(page.foalingDate);
  return (
    <div className="sc-ped-scroll">
      <div className="sc-ped" role="group" aria-label="Three-generation pedigree">
        <div className="sc-subject">
          <strong>{ped.subject || page.title}</strong>
          {foaled && <span>{foaled}</span>}
        </div>
        <Brace row="1 / span 8" col={2} />
        <Cell horse={ped.sire} row="1 / span 4" col={3} />
        <Cell horse={ped.dam} row="5 / span 4" col={3} />
        <Brace row="1 / span 4" col={4} />
        <Brace row="5 / span 4" col={4} />
        <Cell horse={ped.ss} row="1 / span 2" col={5} />
        <Cell horse={ped.sd} row="3 / span 2" col={5} />
        <Cell horse={ped.ds} row="5 / span 2" col={5} />
        <Cell horse={ped.dd} row="7 / span 2" col={5} />
        <Brace row="1 / span 2" col={6} />
        <Brace row="3 / span 2" col={6} />
        <Brace row="5 / span 2" col={6} />
        <Brace row="7 / span 2" col={6} />
        <Cell horse={ped.sss} row="1 / span 1" col={7} />
        <Cell horse={ped.ssd} row="2 / span 1" col={7} />
        <Cell horse={ped.sds} row="3 / span 1" col={7} />
        <Cell horse={ped.sdd} row="4 / span 1" col={7} />
        <Cell horse={ped.dss} row="5 / span 1" col={7} />
        <Cell horse={ped.dsd} row="6 / span 1" col={7} />
        <Cell horse={ped.dds} row="7 / span 1" col={7} />
        <Cell horse={ped.ddd} row="8 / span 1" col={7} />
      </div>
    </div>
  );
}

function Brace({ row, col }: { row: string; col: number }) {
  return (
    <div className="sc-brace" style={{ gridRow: row, gridColumn: col }} aria-hidden="true">
      <svg viewBox="0 0 20 100" preserveAspectRatio="none">
        <path d="M15 2 C15 28 5 28 5 50 C5 72 15 72 15 98" fill="none" stroke="currentColor" strokeWidth="1.75" vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  );
}

function horseLabel(horse: CatalogHorse): string {
  if (!horse.name) return "—";
  if (!horse.year || horse.name.includes(horse.year)) return horse.name;
  return `${horse.name} (${horse.year})`;
}

function HorseName({ horse }: { horse: CatalogHorse }) {
  const label = horseLabel(horse);
  const id = horse.href?.split("#")[1];
  if (horse.href?.startsWith("/")) return <Link className="sc-name" to={horse.href} id={id}>{label}</Link>;
  if (horse.href) return <a className="sc-name" href={horse.href} id={id} target="_blank" rel="noreferrer">{label}</a>;
  return <span className="sc-name">{label}</span>;
}

function Cell({ horse, row, col }: { horse: CatalogHorse; row: string; col: number }) {
  return (
    <div className="sc-cell" style={{ gridRow: row, gridColumn: col }}>
      <HorseName horse={horse} />
    </div>
  );
}

function SireParagraph({ text }: { text: string }) {
  const match = text.match(/^(By\s+\S+(?:\s+\S+)*?\s*\([^)]*\))/);
  if (!match) return <p className="sc-sire"><GradeText text={text} /></p>;
  return (
    <p className="sc-sire">
      <strong>{match[1]}</strong>
      <GradeText text={text.slice(match[1].length)} />
    </p>
  );
}

function DamBlock({ dam }: { dam: CatalogDam }) {
  return (
    <section className="sc-dam-block" aria-label={dam.label}>
      <h2>{dam.label}</h2>
      <p className="sc-dam">
        {dam.name && <span className={dam.blackType ? "sc-bt" : "sc-dam-name"}>{dam.name}</span>}
        {dam.by ? <>, by {dam.by}</> : null}
        {dam.detail ? <>{dam.name || dam.by ? ". " : ""}<GradeText text={dam.detail} /></> : null}
      </p>
      {dam.entries.length > 0 && (
        <ul className="sc-entries">
          {dam.entries.map((entry) => (
            <EntryLine key={`${entry.indent}-${entry.name}`} entry={entry} />
          ))}
        </ul>
      )}
    </section>
  );
}

function EntryLine({ entry }: { entry: CatalogEntry }) {
  const className = entry.blackType ? "sc-bt" : "sc-entry-name";
  const id = entry.href?.split("#")[1];
  const name = entry.href?.startsWith("/") ? (
    <Link className={className} to={entry.href} id={id}>{entry.name}</Link>
  ) : (
    <span className={className}>{entry.name}</span>
  );
  return (
    <li className={`sc-entry${entry.updated ? " is-updated" : ""}`} style={{ ["--indent" as string]: String(entry.indent) }}>
      <span className="sc-tick">{entry.updated ? "Updated" : ""}</span>
      <p>
        {name}
        {entry.sexSire ? <>, {entry.sexSire}</> : null}
        {entry.detail ? <>. <GradeText text={entry.detail} /></> : null}
        {" "}
        <Earnings entry={entry} />
      </p>
    </li>
  );
}

function Earnings({ entry }: { entry: CatalogEntry }) {
  if (entry.updated) {
    return (
      <>
        <span className="sc-pill">Updated</span>
        <s className="sc-old">{entry.updated.old}</s>{" "}
        <mark className="sc-new">{entry.updated.new}</mark>
      </>
    );
  }
  if (!entry.earnings) return null;
  return <span className="sc-earn">{entry.earnings}</span>;
}

function GradeText({ text }: { text: string }) {
  const bits = text.split(/(\[[^\]\n]+\])/g);
  return (
    <>
      {bits.map((bit, index) => (bit.startsWith("[") ? <strong key={index}>{bit}</strong> : <span key={index}>{bit}</span>))}
    </>
  );
}

function RacingCard({ page, example }: { page: SaleCatalogPage; example: boolean }) {
  const racing = page.racingAs;
  const record = racing?.record;
  if (!racing || !record) return null;
  const line = [record.starts != null ? `${record.starts} starts` : "", [record.wins, record.places, record.shows].every((n) => n != null) ? `${record.wins}-${record.places}-${record.shows}` : "", record.earnings != null ? money(record.earnings, record.currency) : ""].filter(Boolean).join(" · ");
  return (
    <section className="sc-racing gx-glass" aria-labelledby="sc-racing-title">
      <h2 id="sc-racing-title">
        Now racing as{" "}
        {racing.href ? <Link to={racing.href}>{racing.name}</Link> : racing.name}
      </h2>
      <p>{line}</p>
      <p className="sc-record-note">
        {example
          ? "Fixture race record on this sample page. Stayblz does not load Equibase."
          : "Race record sent with this catalog page. Stayblz does not load Equibase."}
      </p>
    </section>
  );
}

function useCatalogPreview(title: string, description: string) {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = title;
    const image = `${window.location.origin}/icons/icon-512.png`;
    const restore = [
      setMeta('meta[property="og:title"]', title),
      setMeta('meta[property="og:description"]', description),
      setMeta('meta[name="description"]', description),
      setMeta('meta[property="og:url"]', window.location.href),
      setMeta('meta[property="og:site_name"]', "Stayblz"),
      setMeta('meta[property="og:image"]', image),
      setMeta('meta[property="og:image:alt"]', "The Stayblz horse crest"),
    ];
    return () => {
      document.title = previousTitle;
      restore.forEach((fn) => fn());
    };
  }, [title, description]);
}

function setMeta(selector: string, value: string): () => void {
  const el = document.head.querySelector(selector);
  if (!el) return () => undefined;
  const previous = el.getAttribute("content") ?? "";
  el.setAttribute("content", value);
  return () => el.setAttribute("content", previous);
}

function CatalogShare({ title, description, path, onClose }: { title: string; description: string; path: string; onClose: () => void }) {
  const [notice, setNotice] = useState("");
  const url = `${window.location.origin}${path}`;
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setNotice("Link copied.");
    } catch {
      setNotice("Copy the link from the address bar.");
    }
  }
  async function systemShare() {
    try {
      if (navigator.share) await navigator.share({ title, text: description, url });
      else await copy();
    } catch {
      /* The share sheet was closed. */
    }
  }
  return (
    <Modal onClose={onClose} label="Share on Stayblz" className="sc-share-modal">
      <DialogHead kicker="Stayblz" title="Share" onClose={onClose} />
      <div className="sc-preview">
        <img src="/icons/icon-512.png" alt="The Stayblz horse crest" width="96" height="96" />
        <div>
          <strong>{title}</strong>
          <p>{description}</p>
        </div>
      </div>
      <div className="sc-share-actions">
        <button type="button" className="sc-copy" onClick={() => void copy()}>Copy link</button>
        <button type="button" className="sc-share-secondary" onClick={() => void systemShare()}>Share</button>
      </div>
      {notice && <p className="sc-notice" role="status">{notice}</p>}
    </Modal>
  );
}
