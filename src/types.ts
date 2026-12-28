export interface User {
  id: string;
  username: string;
  displayName: string;
  /** The role in use now (after any "View as" choice): member | admin | superadmin. */
  role: string;
  /** The account's real role. */
  platformRole?: string;
  actingRole?: string | null;
  accountStatus?: string;
  email?: string;
  emailVerified?: boolean;
  passwordSetupRequired?: boolean;
  mfa?: { enabled: boolean; verified: boolean };
  /** 2-step login is on and this session still needs the code. */
  mfaPending?: boolean;
  profile?: {
    firstName: string;
    lastName: string;
    country: string;
    racingRole: string;
    communityRoles?: string[];
    organisation?: string;
    city?: string;
    bio?: string;
  };
  preferences?: { marketingOptIn: boolean; updatesSeenAt: string; updatesPopup: boolean };
  /** On the Team tasks board: admins, or someone an admin added (QA, bosses). */
  teamTasks?: boolean;
}

/** Chat list rows from /api/messages and /api/team-messages. */
export type { ChatPreview as ConversationPreview } from "./components/messenger/types";

export interface InventoryItem {
  id: string;
  saddlecloth: number;
  silksColor: string;
  coatColor: string;
  maneColor: string;
  blaze: boolean;
  horseName: string;
  breed: string;
  age: number;
  sex: string;
  status: string;
  stable: string;
  valueUsd: number;
  acquiredAt: string;
  /** "client" = a client's horse in this stable (older records: the stable's own). */
  ownership?: "stable" | "client";
  /** The client who owns it (only for client horses; may be empty). For a linked client: their name on the team. */
  clientName?: string;
  /** Set when the client is someone on this stable's team (their account id). Null: a typed name, or they've left. */
  clientUserId?: string | null;
  /** Barn Office billing client, when the horse is linked to one. */
  billingClientId?: string | null;
  /** Set when the horse has a photo: read it from stablePhotoUrl(id, photoVersion). */
  photoVersion?: string | null;
  /** Set when an owner sent this horse into the barn. */
  ownerHorseId?: string | null;
  ownerClaim?: "unverified" | "claim_pending" | "held" | "registry_documented" | "rejected" | "verified" | "claimed_pending" | null;
  /** Present when the barn record knows the pedigree. Older lists omit these. */
  sire?: string;
  dam?: string;
  damSire?: string;
}

export interface TrackedHorse {
  id: string;
  saddlecloth: number;
  silksColor: string;
  coatColor: string;
  maneColor: string;
  blaze: boolean;
  name: string;
  breed: string;
  age: number;
  sire?: string;
  dam?: string;
  damSire?: string;
  trainer: string;
  jockey: string;
  status: string;
  condition: number;
  form: string;
  lastWorkout: string;
  nextRace: string | null;
  location: string;
  ownership?: "stable" | "client";
  clientName?: string;
  clientUserId?: string | null;
  photoVersion?: string | null;
}
