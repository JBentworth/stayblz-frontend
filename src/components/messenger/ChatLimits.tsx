import Modal from "../Modal";
import DialogHead from "../ui/DialogHead";
import { CHAT_NAME } from "./brand";
import { chatLimits } from "./files";
import { fileSize } from "./format";

/** What you can send in chat and how much room you have. Opened from Chat settings and Chat info. */
export function ChatLimitsDialog({ onClose }: { onClose: () => void }) {
  const limits = chatLimits();
  return (
    <Modal label="Files and storage in chat" onClose={onClose} className="modal-sm mx-dialog mx-layer gx-layer">
      <DialogHead kicker="Good to know" title={`Files and storage in ${CHAT_NAME}`} onClose={onClose} />
      <div className="dlg">
        <div className="dlg-text mx-about">
          <ul>
            <li>
              <strong>What you can send.</strong> Photos (made smaller before sending), videos, voice clips up to 2 minutes,
              and PDF, Word, Excel, PowerPoint, text or Markdown files.
            </li>
            <li>
              <strong>How much.</strong> Up to {fileSize(limits.fileBytes)} for each file and {fileSize(limits.quotaBytes)} in
              total for each person. Unsending a file gives its space back.
            </li>
            <li>
              <strong>Live.</strong> While Stayblz is open, messages, "typing…", "Delivered" and "Seen" show up within a second
              or two. Turn on notifications to hear about messages when Stayblz is closed.
            </li>
            <li>
              <strong>Nothing lost while sending.</strong> If a message can't be sent, it stays on this device with a{" "}
              <strong>Retry</strong> button.
            </li>
          </ul>
        </div>
        <div className="dlg-actions">
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Got it
          </button>
        </div>
      </div>
    </Modal>
  );
}
