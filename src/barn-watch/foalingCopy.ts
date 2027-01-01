import type { MareWatch } from "./types";

export function foalingBarLabel(mare: MareWatch | null, cameraName: string, mode: string, foalingListEmpty: boolean) {
  if (mare?.mareName) {
    const day = mare.gestationDay != null ? `Day ${mare.gestationDay}` : "";
    const due =
      mare.daysUntilDue == null
        ? ""
        : mare.daysUntilDue > 1
          ? `due in ${mare.daysUntilDue} days`
          : mare.daysUntilDue === 1
            ? "due in 1 day"
            : mare.daysUntilDue === 0
              ? "due today"
              : `${Math.abs(mare.daysUntilDue)} days past due`;
    return [mare.mareName, day, due, mare.postureLabel].filter(Boolean).join(" · ");
  }
  if (mode === "foaling") {
    return foalingListEmpty ? "Add a mare to your foaling list" : "Assign a mare from your foaling list";
  }
  return cameraName;
}

export function foalingListPath(mare?: MareWatch | null) {
  if (mare?.foalingRecordPath) return mare.foalingRecordPath;
  if (mare?.memberHorseId) return `/workspace/reproduction/mares/${mare.memberHorseId}`;
  if (mare?.pregnancyId) return `/workspace/reproduction?tab=foaling&pregnancy=${encodeURIComponent(mare.pregnancyId)}`;
  return "/workspace/reproduction?tab=foaling";
}
