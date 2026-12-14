import { toBlob } from "html-to-image";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import Brand from "../Brand";
import Modal from "../Modal";
import DialogHead from "../ui/DialogHead";
import { followsApi } from "../racing/follows";
import { money, resultPhrase, showDate } from "./format";
import { ExampleNote, ResultBadge } from "./parts";
import { CatalogGiveUp, CatalogWait, ProvenanceLine } from "./CatalogStatus";
import { createCatalogHorse, loadCatalogPage, type CatalogBlock, type CatalogDam, type CatalogHorse, type CatalogRun, type SaleCatalogPage } from "./saleCatalog";
import "./saleCatalog.css";

type Load = { page: SaleCatalogPage | null; example: boolean; missing: boolean; error: string };

/** Classic sale-catalog sheet, Stayblz masthead, one page. */
export default function SaleCatalogRoute() {
  const { horseId = "", pageId = "" } = useParams();
  const [state, setState] = useState<Load>({ page: null, example: false, missing: false, error: "" });
  const [attempt, setAttempt] = useState(0);
  const [sharing, setSharing] = useState(false);

  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let settled = false;
    setState({ page: null, example: false, missing: false, error: "" });
    setSlow(false);
    const hint = window.setTimeout(() => setSlow(true), 8000);
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      controller.abort();
      setState({ page: null, example: false, missing: false, error: "This catalog page is taking too long to open." });
    }, 15_000);
    loadCatalogPage(horseId, pageId, controller.signal)
      .then((result) => {
        if (settled || controller.signal.aborted) return;
        settled = true;
        setState(result);
      })
      .catch((error) => {
        if (settled || controller.signal.aborted) return;
        settled = true;
        setState({ page: null, example: false, missing: false, error: error instanceof Error ? error.message : "This catalog page could not be loaded." });
      });
    return () => {
      settled = true;
      window.clearTimeout(hint);
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [horseId, pageId, attempt]);

  if (!state.page && !state.error && !state.missing) {
    return (
      <div className="sc-page">
        <CatalogWait slow={slow} />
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
        <CatalogGiveUp message={state.error} onRetry={() => setAttempt((n) => n + 1)} />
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
          page={page}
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
        <div className="sc-note-top sc-no-print">
          <ExampleNote>
            Fixture catalog page, copied from the Hip 155 yearling page (Omaha Beach x Blenheim Palace). The names and the race record on this sample are not this horse's record.
          </ExampleNote>
        </div>
      )}
      <div className="sc-actions sc-no-print">
        <div className="sc-result-top">
          <ResultBadge status={page.result?.status} price={page.result?.price} currency={page.result?.currency} buyer={page.result?.buyer} />
        </div>
        <div className="sc-tools gx-glass">
          <button type="button" className="sc-follow" aria-pressed={following} onClick={() => void follow()}>
            {following ? "Following" : "Follow"}
          </button>
          {page.officialCatalogUrl && (
            <a className="sc-text-btn sc-tool-catalog" href={page.officialCatalogUrl} target="_blank" rel="noreferrer" aria-label="View official catalog"><span className="sc-long">View official catalog</span><span className="sc-short">View catalog</span></a>
          )}
          <button type="button" className="sc-text-btn sc-tool-share" aria-label="Share this catalog" onClick={onShare}>Share</button>
          <div className="sc-overflow">
            <button type="button" className="sc-text-btn sc-more-btn" aria-label="More actions" aria-expanded={more} aria-haspopup="menu" onClick={() => setMore((open) => !open)}>•••</button>
            {more && (
              <div className="sc-more-menu" role="menu">
                <button type="button" role="menuitem" onClick={printPage}>Print</button>
              </div>
            )}
          </div>
        </div>
        {followNote && <p className="sc-follow-note" role="status">{followNote}</p>}
      </div>
      <div className="sc-brand">
        <Brand />
        <div>
          <p className="sc-word">STAYBLZ<span className="sc-dot">.</span></p>
          {(page.saleName || when) && <p className="sc-sale">{page.saleName}{when ? ` · ${when}` : ""}</p>}
        </div>
      </div>
      <div className="sc-paper">
        {page.emphasis === "unknown" && (
          <p className="sc-unknown">
            Black type styling isn't available for this catalog.{" "}
            {page.officialCatalogUrl ? (
              <a href={page.officialCatalogUrl} target="_blank" rel="noreferrer">View the official catalog for stakes formatting.</a>
            ) : (
              "View the official catalog for stakes formatting."
            )}
          </p>
        )}
        <header className="sc-id">
          <p className="sc-sheet-mark">
            <Brand />
            <span className="sc-word">STAYBLZ<span className="sc-dot">.</span></span>
          </p>
          <p className="sc-barn">{page.barn}</p>
          <p className="sc-hipno">
            <span>Hip No.</span>
            <strong>{page.hip}</strong>
          </p>
          <p className="sc-consignor">{consignorLine(page.consignor)}</p>
          <h1 className="sc-title">{page.title}</h1>
        </header>
        <MobilePedigree page={page} />
        <PedigreeBracket page={page} />
        {page.sireParagraph.runs.length > 0 && <Runs block={page.sireParagraph} className="sc-sire" />}
        {page.dams.map((dam, index) => (
          <DamBlock key={dam.label} dam={dam} className={index > 0 ? "sc-later" : ""} />
        ))}
        <footer className="sc-foot">
          <ProvenanceLine company={page.saleCompany} sale={page.saleName} hip={page.hip} sourceDate={page.sourceDate || page.saleDate} url={page.officialCatalogUrl} />
          <div className="sc-flags">
            {page.footerFlags.map((flag) => (
              <p key={flag}>{flag}</p>
            ))}
          </div>
          <p className="sc-site">stayblz-app.com</p>
          {page.dateCode && <p className="sc-datecode">{page.dateCode}</p>}
        </footer>
      </div>
      <PhoneUnder page={page} example={example} />
      {page.dams.length > 1 && (
        <details className="sc-family gx-glass sc-phone-only">
          <summary>
            <span>Full family · 2nd & 3rd dam</span>
            {page.dams.slice(1).some((dam) => dam.paragraphs.some((block) => block.updatedMarker)) && (
              <span className="sc-family-flag" aria-label="Updated since the sale">▸</span>
            )}
            <span className="sc-chevron" aria-hidden="true" />
          </summary>
          <div className="sc-family-body">
            {page.dams.slice(1).map((dam) => (
              <DamBlock key={dam.label} dam={dam} />
            ))}
          </div>
        </details>
      )}
      {page.emphasis !== "unknown" && <details className="sc-key gx-glass sc-no-print">
        <summary>
          <span>How to read this page</span>
          <span className="sc-chevron" aria-hidden="true" />
        </summary>
        <ul className="sc-legend">
          <li>
            <span className="sc-legend-sample is-caps">Winner</span>
            <span className="sc-legend-label">Stakes winner</span>
          </li>
          <li>
            <span className="sc-legend-sample">Placed</span>
            <span className="sc-legend-label">Stakes placed</span>
          </li>
          <li>
            <span className="sc-legend-sample">[G1]</span>
            <span className="sc-legend-label">Grade 1</span>
          </li>
          <li>
            <span className="sc-legend-sample sc-legend-updated">
              <svg className="sc-legend-mark" viewBox="0 0 16 16" aria-hidden="true">
                <path d="M3 8h8M8 4.5 11.5 8 8 11.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <s>$100</s> <span className="sc-legend-new">$120</span>
            </span>
            <span className="sc-legend-label">Updated since the sale</span>
          </li>
        </ul>
      </details>}
      {page.racingAs?.record && <RacingCard page={page} example={example} />}
    </>
  );
}

function consignorLine(value: string): string {
  const text = value.trim();
  if (!text) return "";
  return /^consigned by\b/i.test(text) ? text : `Consigned by ${text}`;
}

/** Catalog subjects are "Dark Bay/Br. Filly", never a stray " ." after the sex. */
function pedigreeSubject(value: string): string {
  return value.replace(/(?:\s+\.)+$/, "").trim();
}

function horseLabel(horse: CatalogHorse): string {
  if (!horse.name) return "—";
  if (!horse.year || horse.name.includes(horse.year)) return horse.name;
  return horse.name;
}

function PedName({ horse }: { horse: CatalogHorse }) {
  return (
    <span className="sc-ped-horse">
      <span className="sc-ped-line">
        <span className="sc-ped-name">{horseLabel(horse)}</span>
        <span className="sc-dots" aria-hidden="true" />
      </span>
      {horse.year ? <span className="sc-ped-year">({horse.year})</span> : null}
    </span>
  );
}

function MobilePedigree({ page }: { page: SaleCatalogPage }) {
  const ped = page.pedigree;
  const foaled = showDate(page.foalingDate);
  const subject = pedigreeSubject(ped.subject);
  return (
    <div className="sc-stack" role="group" aria-label="Three-generation pedigree">
      <p className="sc-ped-subject"><strong>{subject}</strong>{foaled ? <span>{foaled}</span> : null}</p>
      <PhoneSide title="Sire side" horse={ped.sire} lines={[[ped.ss, ped.sss, ped.ssd], [ped.sd, ped.sds, ped.sdd]]} />
      <PhoneSide title="Dam side" horse={ped.dam} lines={[[ped.ds, ped.dss, ped.dsd], [ped.dd, ped.dds, ped.ddd]]} />
    </div>
  );
}

function PhoneSide({ title, horse, lines }: { title: string; horse: CatalogHorse; lines: [CatalogHorse, CatalogHorse, CatalogHorse][] }) {
  const shown = lines.filter(([mid, left, right]) => mid.name || left.name || right.name);
  return (
    <section className="sc-side" aria-label={title}>
      <p className="sc-side-kicker">{title}</p>
      <p className="sc-side-root">
        <span className="sc-side-name">{horse.name}</span>
        {horse.year ? <span className="sc-ped-year">({horse.year})</span> : null}
      </p>
      {shown.length > 0 && (
        <div className="sc-side-kids">
          {shown.map(([mid, left, right]) => (
            <p key={mid.name || left.name || right.name}>
              {mid.name && <span className="sc-side-mid">{mid.name}</span>}
              {(left.name || right.name) && <span className="sc-side-greats">{mid.name ? " — " : ""}{left.name}{left.name && right.name ? " / " : ""}{right.name}</span>}
            </p>
          ))}
        </div>
      )}
    </section>
  );
}

function PedigreeBracket({ page }: { page: SaleCatalogPage }) {
  const ped = page.pedigree;
  const foaled = showDate(page.foalingDate);
  const subject = pedigreeSubject(ped.subject);
  return (
    <div className="sc-ped-scroll">
      <div className="sc-ped" role="group" aria-label="Three-generation pedigree">
        <div className="sc-subject">
          <strong>{subject}</strong>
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
        <path d="M16 4 C16 28 6 28 6 50 C6 72 16 72 16 96" fill="none" stroke="currentColor" strokeWidth="1.25" vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  );
}

function Cell({ horse, row, col }: { horse: CatalogHorse; row: string; col: number }) {
  return (
    <div className="sc-cell" style={{ gridRow: row, gridColumn: col }}>
      <PedName horse={horse} />
    </div>
  );
}

function Gutters({ level, children }: { level: number; children: ReactNode }) {
  if (level <= 0) return children;
  return (
    <div className="sc-gutter">
      <Gutters level={level - 1}>{children}</Gutters>
    </div>
  );
}

function Runs({ block, className }: { block: CatalogBlock; className?: string }) {
  return (
    <div className={`sc-line${block.updatedMarker ? " is-updated" : ""}`}>
      {block.updatedMarker && <span className="sc-arrow" aria-label="Updated since the sale">▸</span>}
      <Gutters level={block.indentLevel}>
        <p className={`sc-runs${className ? ` ${className}` : ""}`}>
          {block.runs.map((run, index) => (
            <Run key={index} run={run} />
          ))}
        </p>
      </Gutters>
    </div>
  );
}

function Run({ run }: { run: CatalogRun }) {
  const style: CSSProperties = {};
  if (run.bold) style.fontWeight = 700;
  if (run.italic) style.fontStyle = "italic";
  if (run.caps) style.textTransform = "uppercase";
  if (run.updated) style.color = "#c4161c";
  return (
    <span className={`sc-run${run.strike ? " sc-old" : ""}${run.updated ? " sc-new" : ""}`} style={style} data-bold={run.bold ? "true" : "false"} data-caps={run.caps ? "true" : "false"}>
      {run.text}
    </span>
  );
}

function PhoneUnder({ page, example }: { page: SaleCatalogPage; example: boolean }) {
  const sold = page.result ? resultPhrase(page.result.status, page.result.price, page.result.currency, page.result.buyer) : "";
  if (!example && !sold) return null;
  return (
    <p className="sc-under sc-no-print">
      {example ? "Sample catalog." : ""}{example && sold ? " " : ""}{sold}
    </p>
  );
}

function DamBlock({ dam, className }: { dam: CatalogDam; className?: string }) {
  return (
    <section className={`sc-dam-block${className ? ` ${className}` : ""}`} aria-label={dam.label}>
      <h2>{dam.label}</h2>
      {dam.paragraphs.map((block, index) => (
        <Runs key={index} block={block} />
      ))}
    </section>
  );
}

function RacingCard({ page, example }: { page: SaleCatalogPage; example: boolean }) {
  const racing = page.racingAs;
  const record = racing?.record;
  if (!racing || !record) return null;
  const line = [record.starts != null ? `${record.starts} starts` : "", [record.wins, record.places, record.shows].every((n) => n != null) ? `${record.wins}-${record.places}-${record.shows}` : "", record.earnings != null ? money(record.earnings, record.currency) : ""].filter(Boolean).join(" · ");
  return (
    <section className="sc-racing gx-glass sc-no-print" aria-labelledby="sc-racing-title">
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

function CatalogShare({ page, title, description, path, onClose }: { page: SaleCatalogPage; title: string; description: string; path: string; onClose: () => void }) {
  const [notice, setNotice] = useState("");
  const exportRef = useRef<HTMLDivElement>(null);
  const url = `${window.location.origin}${path}`;
  async function saveImage() {
    const node = exportRef.current;
    if (!node) return;
    setNotice("");
    try {
      const sire = node.querySelector(".sc-sire");
      if (sire && sire.scrollHeight > sire.clientHeight + 2 && sire.parentElement && !sire.parentElement.querySelector(".sc-export-ellipsis")) {
        sire.parentElement.classList.add("is-clamped");
        const mark = document.createElement("span");
        mark.className = "sc-export-ellipsis";
        mark.textContent = "…";
        sire.parentElement.appendChild(mark);
      }
      const blob = await toBlob(node, { width: 1080, height: 1350, pixelRatio: 1, cacheBust: true });
      if (!blob) throw new Error("empty");
      const file = new File([blob], "stayblz-catalog.png", { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title, text: url });
        setNotice("Image ready to share.");
        return;
      }
      const href = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = href;
      link.download = "stayblz-catalog.png";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(href);
      setNotice("Image saved.");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setNotice(error instanceof Error ? error.message : "That image could not be saved.");
    }
  }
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
        <button type="button" className="sc-save-image" onClick={() => void saveImage()}>Save as image</button>
      </div>
      {notice && <p className="sc-notice" role="status">{notice}</p>}
      <div className="sc-export-host" aria-hidden="true">
        <div className="sc-export" ref={exportRef}>
          <CompactExport page={page} />
        </div>
      </div>
    </Modal>
  );
}

function CompactExport({ page }: { page: SaleCatalogPage }) {
  const when = showDate(page.saleDate);
  const first = page.dams[0];
  return (
    <>
      <div className="sc-export-strip">
        <Brand />
        <div>
          <p className="sc-word">STAYBLZ<span className="sc-dot">.</span></p>
          {(page.saleName || when) && <p className="sc-export-sale">{page.saleName}{when ? ` · ${when}` : ""}</p>}
        </div>
      </div>
      <div className="sc-export-sheet">
        <header className="sc-id">
          <p className="sc-sheet-mark">
            <Brand />
            <span className="sc-word">STAYBLZ<span className="sc-dot">.</span></span>
          </p>
          <p className="sc-barn">{page.barn}</p>
          <p className="sc-hipno"><span>Hip No.</span><strong>{page.hip}</strong></p>
          <p className="sc-consignor">{consignorLine(page.consignor)}</p>
          <h1 className="sc-title">{page.title}</h1>
        </header>
        <MobilePedigree page={page} />
        {page.sireParagraph.runs.length > 0 && <Runs block={page.sireParagraph} className="sc-sire" />}
        {first && <DamBlock dam={first} />}
        <footer className="sc-foot">
          <ProvenanceLine company={page.saleCompany} sale={page.saleName} hip={page.hip} sourceDate={page.sourceDate || page.saleDate} url={page.officialCatalogUrl} />
          <div className="sc-flags">
            {page.footerFlags.map((flag) => <p key={flag}>{flag}</p>)}
          </div>
          <p className="sc-site">stayblz-app.com</p>
          {page.dateCode && <p className="sc-datecode">{page.dateCode}</p>}
        </footer>
      </div>
    </>
  );
}
