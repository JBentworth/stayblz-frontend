// Plain-language Terms of Service (Terms of Use) and Privacy Notice.
// When these change in a way people must agree to again, bump TERMS_VERSION here AND in
// stayblz-backend/src/lib/profileInput.ts, and post an Update.
// TERMS_VERSION stays 2026-12-03 until the backend accepts a new version. Signup still sends this value.
export const TERMS_VERSION = "2026-12-03";
// 25 December 2026: Terms of Service expanded with intellectual-property, anti-copying, anti-bot,
// internal-use, enforcement, disclaimer, and contact sections. Version bump waits on the backend.
// 28 December 2026: contact email and public account-deletion page added for store listings.
export const TERMS_UPDATED = "28 December 2026";

export interface LegalSection {
  id: string;
  heading: string;
  paragraphs: string[];
}

export const terms: LegalSection[] = [
  {
    id: "about",
    heading: "Acceptance of these terms",
    paragraphs: [
      "These Terms of Service (also called the Terms of Use) are the agreement between you and Stayblz. They apply when you use Stayblz in any way: the public website, customer-facing pages, sign-in and sign-up, your account, Stayblz Chat, Paddock, Marketplace, Stallions, and any stable workspace or other signed-in surface you open.",
      "By visiting Stayblz, creating an account, logging in, or otherwise using the service, you agree to these terms and to the Privacy Notice. If you do not agree, do not use Stayblz.",
      "You must be 18 or older to create an account. If you use Stayblz for a stable, farm, or other organisation, you confirm that you are allowed to accept these terms for that organisation.",
      "Stayblz is a development preview. Features can change, break or be removed, and some information may be missing or wrong while we build. Please don't rely on Stayblz for decisions that involve money, horse welfare or safety.",
    ],
  },
  {
    id: "scope",
    heading: "Who and what these terms cover",
    paragraphs: [
      "These terms cover every person who uses Stayblz, including guests on public pages, members with an account, stable staff, and anyone who opens a shared link, pay link, catalog, or other Stayblz surface.",
      "They cover the customer-facing web experience and the internal, authenticated app: dashboards, workspaces, inventory, billing, admin tools, APIs that the app calls, and any data or screens shown after you sign in.",
      "A feature, preview, or shared page may show extra rules. Those rules sit alongside these terms. If they conflict, the more specific rule for that feature applies to that feature only.",
    ],
  },
  {
    id: "account",
    heading: "Your account",
    paragraphs: [
      "Give accurate details, keep your password private, and turn on 2-step login if you can.",
      "You're responsible for what happens under your account. Tell us straight away if you think someone else has used it.",
      "Your role in racing (owner, trainer, fan and so on) describes you to other members. It does not give you any special access or permissions.",
    ],
  },
  {
    id: "intellectual-property",
    heading: "Intellectual property and ownership",
    paragraphs: [
      "Stayblz, including the application, software, code, APIs, databases, design, user interface, user experience, layouts, workflows, features, text, graphics, logos, names, and other content we provide, is owned by Stayblz or its licensors. All rights are reserved.",
      "We give you a limited, personal, non-exclusive, non-transferable, revocable licence to use Stayblz for its intended purpose, in line with these terms. That licence does not sell or assign any Stayblz intellectual property to you.",
      "Stayblz names, logos, and branding may not be used without our prior written permission, except as needed to identify the service in ordinary conversation.",
    ],
  },
  {
    id: "no-copying",
    heading: "No copying or knock-offs",
    paragraphs: [
      "You may not copy, clone, reproduce, republish, mirror, frame, scrape into another product, reverse engineer, decompile, disassemble, or create derivative works of Stayblz, or of any part of its UI/UX, layouts, workflows, features, content, or code.",
      "This ban applies on the customer-facing website and inside the signed-in app. It also applies if you try to rebuild Stayblz, a look-alike product, or a competing service from what you see or download here.",
      "You may not remove, hide, or alter copyright, trademark, or other ownership notices. You may not present Stayblz screens, workflows, or materials as your own.",
    ],
  },
  {
    id: "no-bots",
    heading: "No bots or automated access",
    paragraphs: [
      "You may not use bots, scrapers, crawlers, spiders, automated scripts, headless browsers, AI agents, or any other automated means to access, interact with, extract data from, monitor, or overload Stayblz or its APIs.",
      "This includes automated account creation, automated messaging, bulk downloading of racing records, listings, catalogs, or member data, and any attempt to get around rate limits, sign-in, or other technical controls.",
      "Ordinary use of a web browser or the installed Stayblz app by a person is allowed. Search engines may index the public pages that robots.txt allows. Any other automated access needs our prior written permission.",
    ],
  },
  {
    id: "internal-use",
    heading: "Internal and signed-in use",
    paragraphs: [
      "Signed-in screens, stable workspaces, inventory, billing, admin tools, messages, and internal workflows are confidential to the people allowed to see them. You may not copy, export, screenshot for republication, share, or reproduce those interfaces, workflows, or data except as Stayblz itself lets you do for your own permitted work.",
      "You may not give another person your login, session, or invite so they can view internal surfaces. You may not use an account to collect internal layouts, feature behaviour, or non-public data in order to copy Stayblz or to feed another product.",
      "Private stable records and conversations stay with their members. Stayblz staff roles do not open them. Seeing a screen because you have access does not give you a right to take that screen, its design, or its data elsewhere.",
    ],
  },
  {
    id: "conduct",
    heading: "Using Stayblz fairly",
    paragraphs: [
      "Be respectful in messages, team feeds and notes. Don't harass people, share someone else's private information, impersonate anyone or post anything illegal.",
      "Only add horses, records and documents you have the right to share. Don't try to access stables, conversations or data that aren't yours, overload the service, or get around its security.",
      "Do not interfere with Stayblz, probe it for weaknesses without permission, or use it to send malware or spam.",
    ],
  },
  {
    id: "racing-information",
    heading: "Racing information",
    paragraphs: [
      "Racing records on Stayblz are provided for information only. Always check official sources before acting on them.",
      "Stayblz does not take bets, hold money or offer wagering. Any prices, carts or reports shown during the preview are not live purchases unless a page clearly says so.",
    ],
  },
  {
    // Boss, 2026-11-29: a disclaimer for the Marketplace. Needs a lawyer's review before Stayblz charges real money.
    id: "marketplace",
    heading: "Marketplace and Stallions",
    paragraphs: [
      "The Marketplace and Stallions only give buyers, sellers and stallion owners a place to meet. Stayblz is not part of any sale, lease, breeding or other deal made through a listing or a message, and we don't own, inspect, value or guarantee any horse, stallion or listing.",
      "We don't check who members are, whether a listing is accurate, or whether someone can pay or deliver. Before you agree to anything, do your own checks: see the horse, get a vet exam, and confirm the registration papers, ownership and price yourself.",
      "Any deal is between you and the other member, and you take it on at your own risk. Marketplace sales aren't paid through Stayblz: we don't hold money for either side, arrange transport or settle disputes.",
      "Listings, stallion pages and everything shown with them come as they are. We make no promise that a horse, a stallion or a listing is safe, legal, accurate or right for what you want it for.",
      "As far as the law allows, Stayblz, its owners and its team aren't responsible for losses, injuries or damage that come from a deal or a dispute between members, including a horse that isn't as described or a payment that never arrives.",
      "If someone makes a claim against Stayblz because of your listing, your deal or your breaking these terms, you agree to cover the costs that claim causes us, including reasonable legal fees.",
    ],
  },
  {
    id: "content",
    heading: "Your content",
    paragraphs: [
      "You keep ownership of what you add. You let Stayblz store and show it to the people you share it with, so the service can work.",
      "You confirm you have the right to add that content. You may not upload material that copies someone else's work without permission, including copies of Stayblz itself.",
    ],
  },
  {
    id: "enforcement",
    heading: "Enforcement, suspension and termination",
    paragraphs: [
      "We may investigate suspected breaches of these terms, including copying, knock-off products, bots, scraping, and unauthorised export of internal screens or data.",
      "We may suspend or close accounts, block access, remove content, or take other action if you break these terms, put other members at risk, or threaten the security or integrity of Stayblz. We may do this with or without notice where the law allows.",
      "You can stop using Stayblz at any time. To close your account, email Stayblz LLC at jason@stayblz.com from the address on the account, or follow the steps at https://stayblz-app.com/delete-account, and we'll remove it. Terms that by their nature should survive, including ownership, prohibited copying and automation, disclaimers, and limits of liability, continue after your access ends.",
    ],
  },
  {
    id: "disclaimers",
    heading: "Disclaimers and limitation of liability",
    paragraphs: [
      "Stayblz is provided as it is and as available during the preview. As far as the law allows, we make no warranty that the service will be uninterrupted, error-free, or fit for a particular purpose.",
      "As far as the law allows, Stayblz, its owners and its team aren't responsible for losses caused by outages, errors, missing information, or your use of the service, including lost profits, lost data, or business interruption.",
      "Nothing in these terms limits liability that the law does not allow us to limit.",
    ],
  },
  {
    id: "changes",
    heading: "Changes to these terms",
    paragraphs: [
      "We'll post important changes to these terms on Updates and may ask you to accept them again.",
      "The date at the top of this page shows when the terms last changed. Continued use of Stayblz after an update means you accept the revised terms, unless we ask you to agree again in the app.",
    ],
  },
  {
    id: "contact",
    heading: "Contact",
    paragraphs: [
      "Questions about these Terms of Service or the Privacy Notice: email Stayblz LLC at jason@stayblz.com, start with Help & FAQ on Stayblz at https://stayblz-app.com/faq, or open Support at https://stayblz-app.com/support.",
      "Stayblz is the racing ledger at https://stayblz-app.com, operated by Stayblz LLC. These terms are the rules for using that service, on the public website and inside the signed-in app.",
    ],
  },
];

export const privacy: LegalSection[] = [
  {
    id: "what-we-collect",
    heading: "What we collect",
    paragraphs: [
      "Account details: your name, email, country, and optionally your city, organisation, short bio and roles in racing.",
      "What you add: follows, notes, messages and the photos or files you send in Stayblz Chat, friends and people you block, stable and horse records, and settings such as your theme or update pop-ups.",
      "Security records: when you sign in, change your password or 2-step login, and similar account events. We keep these to protect your account.",
    ],
  },
  {
    id: "how-we-use-it",
    heading: "How we use it",
    paragraphs: [
      "To run your account and show your information to the people you choose to share it with.",
      "To keep Stayblz secure: spotting misuse, limiting repeated sign-in attempts and investigating problems.",
      "We only send you news or offers if you opted in. Emails about your account (confirmation, password reset) are always sent.",
    ],
  },
  {
    id: "sharing",
    heading: "Who can see it",
    paragraphs: [
      "Other members see what you share with them, such as your name in a conversation or stable team.",
      "In Stayblz Chat, signed-in members can find you by name and see when you're active. You can turn either off in chat settings. Photos and files you send are stored privately and shown only to the people in that chat; unsending one deletes it.",
      "Service providers that run Stayblz for us (hosting, database and sign-in, email delivery) process data on our behalf. We don't sell your personal information.",
    ],
  },
  {
    id: "security",
    heading: "Keeping it safe",
    paragraphs: [
      "Passwords are handled by our sign-in provider and never stored by Stayblz in readable form. Sessions use secure, HttpOnly cookies, and you can turn on 2-step login.",
      "No online service is perfectly secure. If we learn of a problem that affects your data, we'll tell you.",
    ],
  },
  {
    id: "your-choices",
    heading: "Your choices",
    paragraphs: [
      "You can view and edit your profile and settings on your Account page, and turn update emails on or off.",
      "Contact us at jason@stayblz.com to get a copy of your data or to have your account and data removed. The public steps for deleting a Stayblz account are at https://stayblz-app.com/delete-account.",
    ],
  },
  {
    id: "privacy-contact",
    heading: "Contact",
    paragraphs: [
      "Questions about this Privacy Notice, your personal data, or a Stayblz account: email Stayblz LLC at jason@stayblz.com, start with Help & FAQ at https://stayblz-app.com/faq, or open Support at https://stayblz-app.com/support.",
      "Stayblz is the racing ledger at https://stayblz-app.com, operated by Stayblz LLC.",
    ],
  },
];

const TERMS_CLOSE_IN_APP =
  "You can stop using Stayblz at any time. When you are signed in, open Account, then Delete account, type DELETE, and confirm with your password or a sign-in from the last 15 minutes. If you cannot sign in, email Stayblz LLC at jason@stayblz.com from the address on the account, or follow the steps at https://stayblz-app.com/delete-account. Terms that by their nature should survive, including ownership, prohibited copying and automation, disclaimers, and limits of liability, continue after your access ends.";

const PRIVACY_DELETE_IN_APP =
  "To delete your Stayblz account while signed in, open Account, then Delete account. The public steps are at https://stayblz-app.com/delete-account. If you cannot sign in, email Stayblz LLC at jason@stayblz.com. Contact us at the same address to get a copy of your data.";

/** Terms sections. When signed-in deletion is on, the close-account sentence matches that path. */
export function termsForAccountDeletion(accountDeletion: boolean): LegalSection[] {
  if (!accountDeletion) return terms;
  return terms.map((section) =>
    section.id === "enforcement"
      ? { ...section, paragraphs: section.paragraphs.map((paragraph) => (paragraph.startsWith("You can stop using Stayblz") ? TERMS_CLOSE_IN_APP : paragraph)) }
      : section,
  );
}

/** Privacy sections. When signed-in deletion is on, Your choices matches that path. */
export function privacyForAccountDeletion(accountDeletion: boolean): LegalSection[] {
  if (!accountDeletion) return privacy;
  return privacy.map((section) =>
    section.id === "your-choices"
      ? { ...section, paragraphs: [section.paragraphs[0], PRIVACY_DELETE_IN_APP] }
      : section,
  );
}
