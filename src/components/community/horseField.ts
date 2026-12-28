/** Profile fields a nomination suggestion can open in one tap. */
const ALIASES: Record<string, string> = {
  foalingState: "foalingState",
  foaling_state: "foalingState",
  stateBred: "foalingState",
  state_bred: "foalingState",
  state: "foalingState",
  foaledState: "foalingState",
  inFoal: "inFoalTo",
  inFoalTo: "inFoalTo",
  in_foal_to: "inFoalTo",
  coverDate: "coverDate",
  cover_date: "coverDate",
  foaledYear: "foaledYear",
  foaled_year: "foaledYear",
  year: "foaledYear",
  sex: "sex",
  breed: "breed",
  sire: "sire",
  dam: "dam",
  color: "color",
  colour: "color",
  location: "location",
  trainer: "trainer",
  name: "name",
  description: "description",
  about: "description",
};

export function horseFieldDomId(field: string): string {
  return `horse-field-${ALIASES[field] ?? field}`;
}

export function horseFieldHref(horseId: string, field: string): string {
  return `/account/horses?edit=${encodeURIComponent(horseId)}&field=${encodeURIComponent(field)}`;
}
