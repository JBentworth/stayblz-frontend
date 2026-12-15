import { useCallback, useEffect, useRef, useState } from "react";
import { isIOS } from "../../install/installState";
import { saveFile, type Invoice } from "./billingApi";

/**
 * Where `window.print()` can't be relied on: iPhone and iPad (it does nothing once Stayblz is on the Home Screen, or
 * inside another app such as Messenger or Gmail) and pages shown inside another Android app ("; wv"). Those get a real
 * PDF instead.
 */
const printsHere = () => typeof window.print === "function" && !isIOS() && !/; wv\)/.test(navigator.userAgent);

/**
 * "Print or save as PDF" on an invoice. Computers and Android browsers open their own print window. iPhone and iPad get
 * the invoice as a PDF in the share sheet (Print, Save to Files, Mail…). It's made as soon as the invoice is on screen,
 * because the share sheet only opens straight from a tap, not after a wait.
 */
export default function PrintInvoice({ invoice }: { invoice: Invoice }) {
  const [native] = useState(printsHere);
  const made = useRef<{ invoice: Invoice; file: Promise<File> } | null>(null);
  const [ready, setReady] = useState<{ invoice: Invoice; file: File } | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  const make = useCallback(() => {
    if (made.current?.invoice === invoice) return made.current.file;
    const file = import("./invoicePdf").then((m) => m.invoicePdf(invoice));
    made.current = { invoice, file };
    file.then(
      (done) => made.current?.invoice === invoice && setReady({ invoice, file: done }),
      () => {
        if (made.current?.invoice === invoice) made.current = null; // the next tap tries again
      },
    );
    return file;
  }, [invoice]);

  useEffect(() => {
    setNote("");
    if (!native) void make().catch(() => undefined);
  }, [native, make]);

  /** `waited` = the PDF wasn't ready when the button was tapped. */
  async function send(file: File, waited: boolean) {
    // Only the file: with a title or text, iPhones save that as a second file.
    const data = { files: [file] };
    if (navigator.canShare?.(data)) {
      try {
        await navigator.share(data);
        return;
      } catch (e) {
        const name = e instanceof Error ? e.name : "";
        if (name === "AbortError" || name === "InvalidStateError") return; // closed the share sheet, or it's open already
        if (name === "NotAllowedError" && waited) {
          setNote("Your PDF is ready. Tap the button again to print or save it.");
          return;
        }
      }
    }
    saveFile(file, file.name);
    setNote("The PDF was sent to your downloads. If it isn't there, open this page in Safari or Chrome and try again.");
  }

  async function open() {
    if (native) return window.print();
    if (busy) return;
    setNote("");
    if (ready?.invoice === invoice) return send(ready.file, false);
    setBusy(true);
    try {
      await send(await make(), true);
    } catch {
      setNote("The PDF couldn't be made. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => void open()}>
        {busy ? "Preparing the PDF…" : "Print or save as PDF"}
      </button>
      {!native && (
        <p className="bl-hint bl-print-note" role="status">
          {note}
        </p>
      )}
    </>
  );
}
