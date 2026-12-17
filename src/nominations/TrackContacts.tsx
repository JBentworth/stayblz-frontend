import type { HubContact } from "./api";

const GROUPS: { key: string; label: string; match: string[] }[] = [
  { key: "racing-office", label: "Racing office", match: ["racing office", "racingoffice"] },
  { key: "stakes", label: "Stakes/nominations", match: ["stakes", "stakes/nominations", "stakes nominations", "nominations"] },
  { key: "stall", label: "Stall superintendent", match: ["stall superintendent", "stallsuperintendent", "stalls"] },
  { key: "horsemen", label: "Horsemen's office/bookkeeper", match: ["horsemen", "horsemen's office", "horsemens office", "bookkeeper", "horsemen's office/bookkeeper", "horsemens office/bookkeeper"] },
  { key: "hbpa", label: "HBPA/association", match: ["hbpa", "association", "hbpa/association"] },
  { key: "track-office", label: "Track office", match: ["track office", "trackoffice"] },
  { key: "backstretch", label: "Backstretch/security", match: ["backstretch", "security", "backstretch/security"] },
  { key: "vet", label: "Vet/commission", match: ["vet", "commission", "veterinarian", "vet/commission"] },
];

type ContactGroup = { key: string; label: string; people: HubContact[] };

function normRole(role: string): string {
  return role.toLowerCase().replace(/[_-]+/g, " ").replace(/[^a-z0-9/ ]+/g, "").replace(/\s+/g, " ").trim();
}

function groupLabel(role: string): { key: string; label: string } {
  const norm = normRole(role);
  const known = GROUPS.find((group) => group.match.includes(norm));
  if (known) return { key: known.key, label: known.label };
  const label = role.trim().replace(/[-_]+/g, " ").replace(/\s+/g, " ").replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
  return { key: norm || "contact", label: label || "Contact" };
}

export function contactGroups(contacts: HubContact[]): ContactGroup[] {
  const order: ContactGroup[] = [];
  for (const contact of contacts) {
    const { key, label } = groupLabel(contact.role);
    const existing = order.find((group) => group.key === key);
    if (existing) existing.people.push(contact);
    else order.push({ key, label, people: [contact] });
  }
  const rank = new Map(GROUPS.map((group, index) => [group.key, index]));
  return order
    .map((group, index) => ({ group, index }))
    .sort((a, b) => (rank.get(a.group.key) ?? 100) - (rank.get(b.group.key) ?? 100) || a.index - b.index)
    .map((item) => item.group);
}

function dial(value: string): string | null {
  const digits = value.replace(/\D/g, "");
  if (digits.length < 7) return null;
  return value.trim().startsWith("+") ? `tel:+${digits}` : `tel:${digits}`;
}

function mail(value: string): string | null {
  const text = value.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text) ? `mailto:${text}` : null;
}

function mapHref(address: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
}

/** Contacts under the quick links. An older payload with no `contacts` is one line. */
export default function TrackContacts({ contacts }: { contacts: HubContact[] | null | undefined }) {
  const groups = contactGroups(contacts ?? []);
  return (
    <section className="nom-contacts" data-reveal="" aria-labelledby="track-contacts">
      <h2 id="track-contacts">Contacts</h2>
      {groups.length ? (
        groups.map((group) => (
          <div key={group.key} className="nom-contact-group">
            <h3>{group.label}</h3>
            {group.people.map((person, index) => (
              <ContactCard key={`${group.key}-${index}`} person={person} />
            ))}
          </div>
        ))
      ) : (
        <p className="nom-fine">No contact details are listed for this track yet.</p>
      )}
    </section>
  );
}

function ContactCard({ person }: { person: HubContact }) {
  const call = person.phone ? dial(person.phone) : null;
  const fax = person.fax ? dial(person.fax) : null;
  const email = person.email ? mail(person.email) : null;
  const who = person.name || person.role || "this desk";
  return (
    <article className="nom-contact">
      {person.name ? <strong>{person.name}</strong> : null}
      {person.hours ? <p className="nom-contact-hours">{person.hours}</p> : null}
      {person.address ? <p className="nom-contact-address">{person.address}</p> : null}
      {person.phone && !call ? <p>{person.phone}</p> : null}
      {person.email && !email ? <p>{person.email}</p> : null}
      {person.fax && !fax ? <p>{person.fax}</p> : null}
      {call || email || fax || person.address ? (
        <div className="nom-contact-actions">
          {call && person.phone ? (
            <a href={call} aria-label={`Call ${who} ${person.phone}`}>
              <ActionIcon kind="phone" />
              <span>Call</span>
            </a>
          ) : null}
          {email && person.email ? (
            <a href={email} aria-label={`Email ${who}`}>
              <ActionIcon kind="mail" />
              <span>Email</span>
            </a>
          ) : null}
          {fax && person.fax ? (
            <a href={fax} aria-label={`Fax ${who} ${person.fax}`}>
              <ActionIcon kind="fax" />
              <span>Fax</span>
            </a>
          ) : null}
          {person.address ? (
            <a href={mapHref(person.address)} target="_blank" rel="noreferrer" aria-label={`Map ${person.address}`}>
              <ActionIcon kind="pin" />
              <span>Map</span>
            </a>
          ) : null}
        </div>
      ) : null}
      {person.sourceUrl ? (
        <a className="nom-contact-source" href={person.sourceUrl} target="_blank" rel="noreferrer">Source</a>
      ) : null}
    </article>
  );
}

function ActionIcon({ kind }: { kind: "phone" | "mail" | "pin" | "fax" }) {
  const path = {
    phone: "M7 3h4l1 4-2 1a12 12 0 0 0 6 6l1-2 4 1v4a2 2 0 0 1-2 2A16 16 0 0 1 5 5a2 2 0 0 1 2-2z",
    mail: "M4 6h16v12H4zM4 7l8 6 8-6",
    pin: "M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z",
    fax: "M7 3h10v6H7zM5 9h14v11H5zM8 13h4",
  }[kind];
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <path d={path} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
