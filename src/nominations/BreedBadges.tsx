import { breedBadges } from "./breeds";

export function BreedBadges({ breeds }: { breeds: string[] }) {
  const badges = breedBadges(breeds);
  if (!badges.length) return null;
  return (
    <span className="nom-breed-pills">
      {badges.map((badge) => (
        <span key={badge.id} className={`nom-breed-pill is-${badge.id}${badge.small ? " is-small" : ""}`}>{badge.label}</span>
      ))}
    </span>
  );
}
