import { useNameTag } from "../../design/Silks";

/** Hangs this person's name (and their silk) on the wall. Goes inside <AuthLayout>. */
export default function NameTag({ name }: { name: string | null }) {
  useNameTag(name);
  return null;
}
