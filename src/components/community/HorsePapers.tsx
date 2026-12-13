import { useEffect, useRef, useState } from "react";
import Modal from "../Modal";
import DialogHead from "../ui/DialogHead";
import { useConfirm } from "../ui/Confirm";
import { useBackToClose } from "../ui/useBackToClose";
import { fmtDay } from "../../appTime";
import { TopLayer } from "./HorseShare";
import { Icon } from "./ui";
import { errorText } from "./api";
import PaperDialog, { PaperIcon } from "./PaperDialog";
import { KINDS, KIND_ORDER, expiryState, fileSize, paperFileUrl, papers, type HorsePaper, type PaperKind } from "./papers";
import "./horse-papers.css";

const DownloadIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 4v11m-5-5 5 5 5-5M5 20h14" />
  </svg>
);

/** The photo of a paper, big enough to read. Back (phones, installed app), Escape and × all close it. */
function PaperViewer({ horseId, horseName, paper, onClose }: { horseId: string; horseName: string; paper: HorsePaper; onClose: () => void }) {
  const close = useBackToClose(onClose, "stayblzPaperViewer");
  const name = paper.label || KINDS[paper.kind].name;
  return (
    <TopLayer>
      <Modal label={`${name} photo`} className="gx-layer cm-paper-viewer" onClose={close}>
        <DialogHead kicker={horseName} title={name} onClose={close} />
        <div className="cm-paper-viewer-body">
          <img src={paperFileUrl(horseId, paper.id, false, paper.updatedAt)} alt={`${name} for ${horseName}`} />
        </div>
        <div className="cm-row-end cm-paper-viewer-actions">
          <a className="cm-btn cm-btn-sm" href={paperFileUrl(horseId, paper.id, true)} download={paper.file?.name}>
            <DownloadIcon /> Download
          </a>
        </div>
      </Modal>
    </TopLayer>
  );
}

/** Problems first (expired, then expiring soon), then the usual order of kinds, oldest first within a kind. */
function sorted(list: HorsePaper[]) {
  const rank = (p: HorsePaper) => {
    const tone = expiryState(p.expiresOn)?.tone;
    return tone === "expired" ? 0 : tone === "soon" ? 1 : 2;
  };
  return [...list].sort(
    (a, b) => rank(a) - rank(b) || KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.createdAt.localeCompare(b.createdAt),
  );
}

/**
 * Horse profile → "Papers & ID" (owners only): the horse's microchip / ID, Coggins, health certificate,
 * registration papers and other papers, with expiry warnings and the photo or PDF of each.
 */
export default function HorsePapers({ horseId, horseName }: { horseId: string; horseName: string }) {
  const confirm = useConfirm();
  const [list, setList] = useState<HorsePaper[] | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [dialog, setDialog] = useState<{ paper?: HorsePaper; kind?: PaperKind } | null>(null);
  const [viewing, setViewing] = useState<HorsePaper | null>(null);
  const [removing, setRemoving] = useState("");
  const [actionError, setActionError] = useState("");
  const section = useRef<HTMLElement>(null);
  const scrolled = useRef(false);

  useEffect(() => {
    let live = true;
    setLoading(true);
    setError("");
    papers
      .list(horseId)
      .then((r) => {
        if (!live) return;
        setList(Array.isArray(r?.papers) ? r.papers : []);
      })
      .catch((e) => live && setError(errorText(e, "The papers couldn't be loaded.")))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [horseId, attempt]);

  // A "new papers" alert links to #papers: bring the card into view once it has loaded.
  useEffect(() => {
    if (scrolled.current || list === null || window.location.hash !== "#papers") return;
    scrolled.current = true;
    section.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [list]);

  function saved(paper: HorsePaper) {
    setList((l) => {
      const current = l ?? [];
      return current.some((p) => p.id === paper.id) ? current.map((p) => (p.id === paper.id ? paper : p)) : [...current, paper];
    });
  }

  async function remove(paper: HorsePaper) {
    const name = paper.label || KINDS[paper.kind].name;
    const ok = await confirm({
      title: `Delete ${name}?`,
      message: `The details${paper.file ? " and the file" : ""} will be deleted for every owner of ${horseName}. This can't be undone.`,
      confirmLabel: "Delete paper",
      tone: "danger",
    });
    if (!ok) return;
    setRemoving(paper.id);
    setActionError("");
    try {
      await papers.remove(horseId, paper.id);
      setList((l) => (l ?? []).filter((p) => p.id !== paper.id));
    } catch (e) {
      setActionError(errorText(e, "That paper couldn't be deleted. Try again."));
    } finally {
      setRemoving("");
    }
  }

  const shown = list ? sorted(list) : [];
  const problems = shown.filter((p) => expiryState(p.expiresOn)?.tone === "expired").length;

  return (
    <section className="cm-card gx-glass cm-papers" id="papers" ref={section} aria-labelledby="cm-papers-title">
      <div className="cm-card-head">
        <div className="cm-papers-title">
          <h2 id="cm-papers-title">Papers &amp; ID</h2>
          <small className="cm-muted"><Icon.Lock /> Only the owners see these</small>
        </div>
        {list !== null && list.length > 0 && (
          <button type="button" className="cm-btn cm-btn-sm" onClick={() => setDialog({})}>
            <Icon.Plus /> Add
          </button>
        )}
      </div>

      {problems > 0 && (
        <p className="cm-papers-alert" role="status">
          {problems === 1 ? "1 paper has expired." : `${problems} papers have expired.`} Add the new one so it's ready when you need it.
        </p>
      )}
      {actionError && <p className="cm-error" role="alert">{actionError}</p>}

      {loading && list === null ? (
        <div className="cm-papers-loading" aria-busy="true" aria-label="Loading papers">
          <span /><span />
        </div>
      ) : error && list === null ? (
        <div className="cm-papers-error">
          <p className="cm-error" role="alert">{error}</p>
          <button type="button" className="cm-btn cm-btn-sm" onClick={() => setAttempt((n) => n + 1)} disabled={loading}>
            {loading ? "Trying…" : "Try again"}
          </button>
        </div>
      ) : shown.length === 0 ? (
        <div className="cm-papers-empty">
          <p className="cm-muted">
            Keep {horseName}'s microchip number, Coggins, health certificate and registration papers here, so they're
            on hand at the barn, the track or the vet. Add a number, a photo or a PDF.
          </p>
          <div className="cm-papers-starts">
            {(["microchip", "coggins", "health", "registration"] as PaperKind[]).map((k) => (
              <button key={k} type="button" className="cm-btn cm-btn-sm" onClick={() => setDialog({ kind: k })}>
                <Icon.Plus /> {KINDS[k].name}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <ul className="cm-papers-list">
          {shown.map((p) => {
            const state = expiryState(p.expiresOn);
            const words = KINDS[p.kind];
            const isImage = !!p.file && p.file.type.startsWith("image/");
            return (
              <li key={p.id} className={`cm-paper${state ? ` is-${state.tone}` : ""}`}>
                {isImage ? (
                  <button type="button" className="cm-paper-thumb" onClick={() => setViewing(p)} aria-label={`Open the photo of ${p.label || words.name}`}>
                    <img src={paperFileUrl(horseId, p.id, false, p.updatedAt)} alt="" loading="lazy" />
                  </button>
                ) : (
                  <span className="cm-paper-thumb is-icon" aria-hidden="true"><PaperIcon /></span>
                )}
                <div className="cm-paper-body">
                  <div className="cm-paper-top">
                    <span className="cm-paper-tag">{words.tag}</span>
                    <strong>{p.label || words.name}</strong>
                    {state && <span className={`cm-paper-state is-${state.tone}`}>{state.words}</span>}
                  </div>
                  {p.number && (
                    <p className="cm-paper-number">
                      <span className="cm-sr">{words.number}: </span>
                      <span className="is-mono">{p.number}</span>
                    </p>
                  )}
                  {(p.issuedOn || p.expiresOn) && (
                    <p className="cm-paper-dates">
                      {p.issuedOn && <span>{words.issued} {fmtDay(p.issuedOn)}</span>}
                      {p.expiresOn && <span>{words.expires ?? "Valid until"} {fmtDay(p.expiresOn)}</span>}
                    </p>
                  )}
                  {p.notes && <p className="cm-paper-notes">{p.notes}</p>}
                  <div className="cm-paper-actions">
                    {p.file &&
                      (isImage ? (
                        <button type="button" className="cm-btn cm-btn-sm cm-btn-ghost" onClick={() => setViewing(p)}>
                          <Icon.Photo /> View photo
                        </button>
                      ) : (
                        <a className="cm-btn cm-btn-sm cm-btn-ghost" href={paperFileUrl(horseId, p.id, true)} download={p.file.name}>
                          <DownloadIcon /> PDF · {fileSize(p.file.size)}
                        </a>
                      ))}
                    <button type="button" className="cm-btn cm-btn-sm cm-btn-ghost" onClick={() => setDialog({ paper: p })} aria-label={`Change ${p.label || words.name}`}>
                      <Icon.Edit /> Change
                    </button>
                    {p.canRemove && (
                      <button
                        type="button"
                        className="cm-btn cm-btn-sm cm-btn-ghost cm-paper-delete"
                        onClick={() => void remove(p)}
                        disabled={removing === p.id}
                        aria-label={`Delete ${p.label || words.name}`}
                      >
                        <Icon.Trash /> {removing === p.id ? "Deleting…" : "Delete"}
                      </button>
                    )}
                  </div>
                  {p.addedBy && !p.addedBy.me && <small className="cm-paper-by">Added by {p.addedBy.name}</small>}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {dialog && (
        <PaperDialog
          horseId={horseId}
          horseName={horseName}
          paper={dialog.paper}
          startKind={dialog.kind}
          onSaved={saved}
          onClose={() => setDialog(null)}
        />
      )}
      {viewing?.file && <PaperViewer horseId={horseId} horseName={horseName} paper={viewing} onClose={() => setViewing(null)} />}
    </section>
  );
}
