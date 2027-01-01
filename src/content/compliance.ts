/** Public store-compliance copy: account deletion and support. Keep in step with the Privacy Notice. */
export const SUPPORT_EMAIL = "jason@stayblz.com";
export const COMPLIANCE_UPDATED = "28 December 2026";

export interface ComplianceSection {
  id: string;
  heading: string;
  paragraphs: string[];
}

/** Signed-in deletion copy. Used on /delete-account only when `accountDeletion` is on. */
export const deleteAccountInApp: ComplianceSection[] = [
  {
    id: "who",
    heading: "Who this page is for",
    paragraphs: [
      "This page is for Stayblz, the racing ledger at https://stayblz-app.com, operated by Stayblz LLC. It explains how to delete a Stayblz account and the personal data associated with that account.",
      "You can read this page without signing in. Google Play and the Apple App Store use it as the public account-deletion page for the Stayblz app. Only the signed-in account owner can start deletion of that account.",
    ],
  },
  {
    id: "how-to-request",
    heading: "How to delete your account",
    paragraphs: [
      "Sign in to Stayblz, open Account, then Delete account. Review what will be deleted and what is kept, type DELETE, and confirm with your current password or a sign-in from the last 15 minutes. Google sign-in and passkey users who do not use a password can sign in again and finish deletion within 15 minutes.",
      "Deletion finishes in that same request. There is no 30-day wait for the signed-in path. After deletion you are signed out, and signing in again with that account fails.",
      "If you cannot sign in, including a suspended account, email Stayblz LLC at jason@stayblz.com from the email address registered on that Stayblz account. Use a subject such as “Delete my Stayblz account”. A superadmin account cannot be deleted from the app.",
    ],
  },
  {
    id: "what-we-delete",
    heading: "What we delete",
    paragraphs: [
      "Stayblz LLC deletes or anonymizes the personal data tied to that account, including: the profile (name, email, phone, country, city, organisation, bio, racing and community roles, marketing opt-in, and avatar); Google link and passkeys; follows, watchlist, racing notes and preferences, push tokens, notification settings, and blocks; and every session.",
      "Horses that belong only to this account, with no accepted co-owner and no pending or active caretaker, are removed with their own records. Marketplace listings stay, with the seller shown as Deleted user. Chat messages stay in the other person's thread. The sender label becomes Deleted user. The message text is kept because the other person already received it.",
    ],
  },
  {
    id: "what-we-keep",
    heading: "What we keep",
    paragraphs: [
      "Stayblz LLC keeps billing, invoices, payments, refunds, payouts, ledger, and tax records. Invoice snapshots stay. Saved payment-method holder names are cleared and the methods are marked removed. Account activity logs stay, with the closed account id on those rows.",
      "Shared barns, partnerships, horses with a co-owner, and horses in someone else's care stay. Other people's messages, posts that others commented on, and care records on a kept horse also stay. If this person is the only owner of a barn that still has other active members, Stayblz hands the barn to a remaining manager, or to a remaining member if there is no manager.",
    ],
  },
  {
    id: "timeframe",
    heading: "How long deletion takes",
    paragraphs: [
      "Signed-in deletion finishes in the same request. Active, trialing, past-due, and incomplete Stayblz plans are canceled immediately so the closed account is not charged again.",
      "If a payment is still pending or processing, or a barn payout is still in progress, deletion waits until that finishes. If a shared barn has other members but none can take ownership, deletion stops and asks the person to hand the barn over first.",
    ],
  },
  {
    id: "related",
    heading: "Privacy, terms and help",
    paragraphs: [
      "How Stayblz LLC handles personal data is in the Privacy Notice. The rules for using Stayblz are in the Terms of Service. Short answers about accounts are in Help & FAQ. For any other question, email jason@stayblz.com or open the Support page.",
    ],
  },
];

export function deleteAccountSections(accountDeletion: boolean): ComplianceSection[] {
  return accountDeletion ? deleteAccountInApp : deleteAccount;
}

export const deleteAccount: ComplianceSection[] = [
  {
    id: "who",
    heading: "Who this page is for",
    paragraphs: [
      "This page is for Stayblz, the racing ledger at https://stayblz-app.com, operated by Stayblz LLC. It explains how to ask Stayblz LLC to delete a Stayblz account and the personal data associated with that account.",
      "You can read this page without signing in. Google Play and the Apple App Store use it as the public account-deletion page for the Stayblz app.",
    ],
  },
  {
    id: "how-to-request",
    heading: "How to request deletion",
    paragraphs: [
      "Stayblz does not currently offer a delete-account control inside the signed-in app. To request deletion of your Stayblz account and associated personal data, email Stayblz LLC at jason@stayblz.com from the email address registered on that Stayblz account.",
      "Use a subject such as “Delete my Stayblz account”. Include the account email address and the name on the account so we can find it. We may reply to that same address to confirm the request before we delete the account.",
      "If you cannot send mail from the registered address, email jason@stayblz.com anyway and say so. We will ask for enough information to confirm that you own the account before we delete it.",
    ],
  },
  {
    id: "what-we-delete",
    heading: "What we delete",
    paragraphs: [
      "When we complete a deletion request, Stayblz LLC deletes the personal data tied to that account, including: the account profile (name, email, country, and optional city, organisation, bio and racing roles); follows, notes, personal messages and photos or files you sent in Stayblz Chat; friends and blocked people; personal settings and notification preferences; and security records kept only to protect that account.",
      "Stable, horse, Marketplace, Stallions and similar records that belong only to the deleted account are removed with it, except where another member still needs a copy they already received, or where the law requires us to keep a record.",
    ],
  },
  {
    id: "what-we-keep",
    heading: "What we may keep",
    paragraphs: [
      "Stayblz LLC may keep transaction, billing, invoice, payment and tax records, and related accounting logs, when we must keep them for legal, tax, accounting, fraud-prevention or dispute-handling reasons. Those records are kept only as long as those rules require, and they are not used to keep a Stayblz account open.",
      "We may also keep information that no longer identifies you, and records we must keep because of a legal hold, a security investigation, or another duty under law.",
    ],
  },
  {
    id: "timeframe",
    heading: "How long deletion takes",
    paragraphs: [
      "After we confirm that the request came from the account owner, Stayblz LLC deletes the account and the associated personal data within 30 days.",
      "If a payment is still going through, or a billing or legal hold applies, we finish deleting personal data that is not required for that hold, and we delete the rest when the hold ends.",
    ],
  },
  {
    id: "related",
    heading: "Privacy, terms and help",
    paragraphs: [
      "How Stayblz LLC handles personal data is in the Privacy Notice. The rules for using Stayblz are in the Terms of Service. Short answers about accounts are in Help & FAQ. For any other question, email jason@stayblz.com or open the Support page.",
    ],
  },
];

export const support: ComplianceSection[] = [
  {
    id: "contact",
    heading: "Support email",
    paragraphs: [
      "Stayblz is operated by Stayblz LLC. For support, account help, privacy questions, or a request to delete a Stayblz account, email jason@stayblz.com.",
      "That address is the working support contact for Stayblz on the website and in the Stayblz apps.",
    ],
  },
  {
    id: "what-to-include",
    heading: "What to include",
    paragraphs: [
      "Write from the email address on your Stayblz account when you can. Say what you need help with, and include the account email if you are writing from a different address.",
      "For account deletion, follow the steps on the Delete account page and email jason@stayblz.com from the registered address.",
    ],
  },
  {
    id: "self-help",
    heading: "Help, privacy and terms",
    paragraphs: [
      "Help & FAQ answers common questions about accounts, racing records, calls and chat. The Privacy Notice explains what Stayblz LLC collects and how to ask for a copy or deletion of your data. The Terms of Service are the rules for using Stayblz.",
    ],
  },
];
