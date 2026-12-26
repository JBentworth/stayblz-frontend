import type { ReactNode } from "react";
import Modal from "../components/Modal";

function sheetTheme(): "dark" | "light" {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

export default function ReproSheet({
  title,
  label,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  label?: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <Modal
      onClose={onClose}
      label={label ?? title}
      className={`gx-layer rp-modal${wide ? " modal-wide" : ""}`}
    >
      <div className="rp-sheet" data-theme={sheetTheme()}>
        <header className="rp-sheet-head">
          <h2>{title}</h2>
          <button type="button" className="rp-sheet-close" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </header>
        <div className="rp-sheet-body">{children}</div>
      </div>
    </Modal>
  );
}
