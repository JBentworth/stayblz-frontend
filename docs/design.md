# Stayblz design guide

One guide for every screen: computer, tablet, Android, iPhone, and the installed app. Started 2026-12-21.
Values live in [src/design/tokens.css](../src/design/tokens.css). If this page and the code disagree, the code is right: fix this page.

## The idea

Stayblz should look like it belongs at a racetrack: race cards, saddlecloths, and jockeys' silks. The pages are quiet
paper and ink. The colour comes from racing things that we draw ourselves.

The test for any screen: could this page belong to a bank or a to-do app if you changed the logo? If yes, it is not
finished. Fix it with better type, better order and real racing content, not with decoration.

## Where each look applies today

| Pages | Look |
| --- | --- |
| Log in, sign up, reset, confirm, 2-step, Finish your profile, invitations, first-load screen | New |
| Status, FAQ, Terms and Privacy, public Updates, error pages, public header and footer | New |
| Shared posts, shared horses, public Stallions and Auctions, the pay link | New colours, header, footer, labels, tabs and notes (`design/frame.css`, "Shared page parts"). Their card layouts are still the old ones |
| The frame around every page after log in: header, side menu, phone tab bar, phone menu, footer, buttons, pop-ups | New (`design/frame.css`, 2026-12-22) |
| The pages inside that frame | New colours; their own cards, small capital labels and capsule buttons are still old until their phase |
| Emails (sign-up, reset, invite, email change) | New (`stayblz-backend/scripts/build-email-templates.cjs`, 2026-12-22) |

Never mix the two on one screen.

## Rules

1. **Flat colour.** No gradients, glow, blur, colour orbs or background grids.
2. **Lines, not boxes.** Separate things with space and a 1px line. Use a card only when the thing is really an object you pick up, such as a dialog or a photo.
3. **One green for actions.** `--gx-accent` is for the main button, links and the chosen tab. If everything is green, nothing is.
4. **One main button per screen.** The others are outlined or plain links.
5. **Labels are words.** No tiny spaced capitals above headings, no monospace labels, no 01 / 02 / 03.
6. **Icons only when they save reading.** No icon in a coloured square, no sparkle, no emoji as decoration.
7. **Left-aligned text.** Centre only a very short, single message.
8. **Say the thing.** "Everything's working", "Log in", "Password changed. Log in with your new one." No slogans.
9. **Honest.** No invented horses, people, numbers or reviews, not even as decoration.
10. **Nothing moves without a reason.** Under 250 ms, never in the way of typing, and still when the device asks for reduced motion.

## Colour

Use the token, never the number. Both themes are always done together.

| Token | Light | Dark | For |
| --- | --- | --- | --- |
| `--gx-bg` | #f4f6f5 | #0e1513 | The page |
| `--gx-surface` | #ffffff | #141d1a | A panel, a dialog, the log in side |
| `--gx-field-strong` | #ffffff | #101815 | Inputs |
| `--gx-text` | #12181a | #edf2ef | Words |
| `--gx-text-2` | #3a4544 | #c5d0ca | Longer reading |
| `--gx-muted` | #5b6765 | #97a69f | Small notes |
| `--gx-border` / `--gx-border-strong` | #dde2df / #b9c2bd | #26332e / #44544d | Lines / input and button edges |
| `--gx-accent` + `--gx-accent-ink` | #0b6b4d + white | #62cfa0 + #06231a | Actions, and the words on them |
| `--gx-warn`, `--gx-danger` (+ `-soft`) | | | Only for a real warning or error |

## Type

Archivo everywhere, self-hosted. Two widths:

- **Archivo Condensed** (`--gx-display`), weight 700: page titles, section titles, names, big numbers.
- **Archivo**: everything else. Body 16 to 17px, notes never under 14px. Fields are 16px or more, or iPhones zoom in.

Page title: `.pg-title` with `.pg-lede` under it. Don't write a new title style for a page.

## Size and space

- Buttons and fields: 48px tall in forms, never under 44px on touch. Corners 8px, dialogs 12px, never a pill.
- Reading width: about 66 characters. Page width: 1120px, gutters `--pg-gutter`.
- Check 320, 390, 820, 1100, 1440 and 2560px wide. Nothing scrolls sideways except a table or a tab row.
- iPhone: respect the safe areas, use `100dvh`, and keep the field visible above the keyboard (`src/viewport.ts`).

## Our own pictures

- **Silks** (`src/design/Silks.tsx`, patterns in `silkPatterns.ts`): 36 drawn sets of racing colours. They belong to no real owner. `SilksWall` is the log in wall; `<Silk>` draws one, and `silkForName` always gives a person the same set. Good next uses: people without a photo, empty pages.
- **Name tag** (`components/auth/NameTag.tsx`): your first name on a hanger while you sign up.
- **Saddlecloth** (`components/status/Saddlecloth.tsx`): a number on a cloth, used for the error pages. Good next use: runner numbers.
- **The line** (`/status`): you, server, database, joined by one line that breaks where the problem is.

Decoration is `aria-hidden`, never clickable, and never carries information that isn't also written.

## Parts to reuse

| Need | Use |
| --- | --- |
| A signed-out page with one job | `AuthLayout` with a `.au-solo` section |
| A public reading page | `PublicHeader`, `main.faq-main`, `BackButton`, `.pg-title`, `.pg-lede`, `PublicFooter` |
| A password box | `PasswordField` with `passwordRules` |
| An error or empty page | `StatusPage` |
| Dialogs, confirm, drafts | `components/ui/` |
| The app frame (header, menus, tab bar) | `design/frame.css`; change it there, never in `layout-glass.css` |

## Moving the rest over

One area at a time, each checked on phone and computer in both themes before the next.

1. **Log in and public pages.** Built 2026-12-21.
2. **The app frame.** Built 2026-12-22: the tokens cover `.gx-shell`, `.gx-drawer` and `.gx-layer`; `design/frame.css` (loaded in `main.tsx`) draws the header, side menu, tab bar, phone menu, footer, buttons and pop-ups flat on the screen edges; the old `styles.css` names (`--gold`, `--surface`, `--ink`…) hold the new values. `layout-glass.css` still decides layout; its orbs, blur and gradients no longer show. Guarded by `tests/app-frame.spec.ts`.
3. **Overview, My account, Updates** (drop `.gx-public` from `updates-public.css`, delete `updates-glass.css`).
4. **Chat and Paddock.** They keep their own saddlecloth motifs.
5. **Racing pages, My horses, Marketplace, Stallions, Auctions.**
6. **Barn office, Billing, Admin.**
7. **Emails.** Built 2026-12-22 (silk band, flat card, green button). After any change: `node scripts/build-email-templates.cjs` in the backend, then paste each file into Supabase by hand.

## Two traps in the code

- `pages/landing.css` may already be loaded and its `.landing a` and `.landing :where(h1, h2, h3, p)` rules beat a single class. Start public rules with a parent class or `:root .gx-public`.
- A dialog sits on `<body>`, outside the page. It gets these tokens from the second selector in `tokens.css`, through `gx-layer`.
