import { useState } from "react";
import { money } from "./format";
import SlotTransferModal from "./SlotTransferModal";
import StallionSwapModal from "./StallionSwapModal";
import type { MyStallionSlot } from "./types";
import { waveLabel } from "./wavePricing";

export default function MyStallionSlots({
  slots,
  onChanged,
}: {
  slots: MyStallionSlot[];
  onChanged: () => void;
}) {
  const [swapSlot, setSwapSlot] = useState<MyStallionSlot | null>(null);
  const [transferSlotRow, setTransferSlotRow] = useState<MyStallionSlot | null>(null);

  return (
    <section className="sq-panel sq-span-all" aria-label="My Stallion Program Slots">
      <h2>My Stallion Program Slots</h2>
      <p className="sq-pool-sub">
        Each enrolled slot is a transferable stallion program slot. Founding slots keep their locked renewal fee.
      </p>
      {slots.length ? (
        <ul className="sq-my-slots">
          {slots.map((slot) => (
            <li key={slot.slotId} className="sq-my-slot">
              <div>
                <strong>
                  {slot.wave === "early_founding" || slot.wave === "founding_tier2" || slot.wave === "founding_tier3"
                    ? `Founding Slot #${slot.slotNumber}`
                    : `${waveLabel(slot.wave)} Slot #${slot.slotNumber}`}
                </strong>
                <p className="sq-pool-sub">
                  {slot.stallionName}
                  {slot.breed ? ` · ${slot.breed}` : ""} · locked renewal {money(slot.lockedRenewalFee)} · swaps used {slot.swapsUsed} /{" "}
                  {slot.swapsAllowed} this season
                </p>
              </div>
              <div className="sq-choice-row">
                <button
                  type="button"
                  className="sq-choice"
                  disabled={slot.swapsUsed >= slot.swapsAllowed}
                  onClick={() => setSwapSlot(slot)}
                >
                  Swap Stallion
                </button>
                <button type="button" className="sq-choice" onClick={() => setTransferSlotRow(slot)}>
                  Transfer Slot
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="sq-pool-sub">No transferable stallion program slots are enrolled on this account yet.</p>
      )}
      {swapSlot ? (
        <StallionSwapModal
          slot={swapSlot}
          onClose={() => setSwapSlot(null)}
          onSwapped={() => {
            setSwapSlot(null);
            onChanged();
          }}
        />
      ) : null}
      {transferSlotRow ? (
        <SlotTransferModal
          slot={transferSlotRow}
          onClose={() => setTransferSlotRow(null)}
          onTransferred={() => {
            setTransferSlotRow(null);
            onChanged();
          }}
        />
      ) : null}
    </section>
  );
}
