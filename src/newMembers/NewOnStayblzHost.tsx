import { useEffect, useState } from "react";
import Modal from "../components/Modal";
import DialogHead from "../components/ui/DialogHead";
import { newMemberNotificationsOn, useFeatures } from "../features/flags";
import NewOnStayblzList from "./NewOnStayblzList";
import type { NewMember } from "./contract";
import "./new-members.css";

export const NEW_MEMBERS_OPEN = "stayblz:new-members";

export function openNewMembersList(members?: NewMember[]) {
  window.dispatchEvent(new CustomEvent(NEW_MEMBERS_OPEN, { detail: members ?? null }));
}

/** Sheet opened by a batched "3 new members joined" notification. */
export default function NewOnStayblzHost() {
  const flags = useFeatures();
  const [open, setOpen] = useState(false);
  const [members, setMembers] = useState<NewMember[] | null>(null);

  useEffect(() => {
    const onOpen = (event: Event) => {
      if (!newMemberNotificationsOn() && !flags.newMemberNotifications) return;
      const detail = (event as CustomEvent<NewMember[] | null>).detail;
      setMembers(Array.isArray(detail) && detail.length ? detail : null);
      setOpen(true);
    };
    window.addEventListener(NEW_MEMBERS_OPEN, onOpen);
    return () => window.removeEventListener(NEW_MEMBERS_OPEN, onOpen);
  }, [flags.newMemberNotifications]);

  if (!open) return null;
  return (
    <Modal onClose={() => setOpen(false)} label="New on Stayblz" className="gx-layer nm-sheet">
      <DialogHead kicker="Community" title="New on Stayblz" onClose={() => setOpen(false)} />
      <div className="nm-sheet-body">
        <NewOnStayblzList members={members} />
      </div>
    </Modal>
  );
}
