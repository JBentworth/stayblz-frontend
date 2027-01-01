# Stayblz glass guide

How a Stayblz page should look. The look is the boss's **frosted glass** (restored 2026-12-23, commit 6febfa6f):
soft gradients, frosted cards, teal-to-blue accents, light and dark. Improve pages *inside* this look. Never bring
back the flat v0.42 redesign (no `tokens.css`, `frame.css`, silks or flat cards).

## 1. Colours: only the `--gx-*` tokens

They live in `src/components/layout-glass.css` on `.gx-shell`, `.gx-drawer` and `.gx-layer` (anything portalled to
`<body>` adds `gx-layer`). Never type a hex colour in a page's CSS.

| Use | Token | Light | Dark |
| --- | --- | --- | --- |
| Page text / second text / notes | `--gx-text` / `--gx-text-2` / `--gx-muted` | #0b1324 / #334155 / #5b6b80 | #ecf5ef / #c4d6cb / #8daa99 |
| Accent fills, bars, dots, big display words | `--gx-accent`, `--gx-accent-2` | teal #0d9f74, blue #3b6cf6 | mint #5fe3a9, sea #43c6c0 |
| **Accent as small text** (links, labels, kickers, counts) | `--gx-accent-text`, `--gx-accent-2-text` | #0b7d5c, #2b57d9 | same as the accents |
| Text on an accent fill | `--gx-accent-ink` | white | #062016 |
| Soft accent background | `--gx-accent-soft` | | |
| Lines | `--gx-border` (quiet), `--gx-border-strong` (dividers, fields) | | |
| Fills inside a card | `--gx-field`, `--gx-field-strong`, `--gx-hover` | | |
| Danger / warning | `--gx-danger`, `--gx-warn` | | |

Small text in plain `--gx-accent` is too faint on light frosted white (about 3:1): use `--gx-accent-text`.
Older CSS names still work and follow the glass colours: `--gold`, `--gold-ink`, `--ink`, `--line` (`styles.css`)
and `--ws-*` (mapped in `layout-glass.css`). New CSS uses `--gx-*` directly.

## 2. Surfaces

- **Page**: the shell draws the background (`.gx-ambient`: still orbs + faint grid). Pages never paint their own.
- **Card**: `.gx-glass`, radius `--gx-radius` (20px), padding `clamp(16px, 2.4vw, 24px)`. One level of glass only.
- **Inside a card** (tiles, rows, table heads): `--gx-field` background, `--gx-border` line, radius 12–14px, no blur.
- **Menus and pop-overs inside a card**: `--gx-surface-solid` (a blur inside a blurred card only blurs that card,
  so the words behind show through). Dialogs: `Modal` + `DialogHead`, portalled, with `gx-layer`.
- A card that clips with `overflow: hidden` will also clip its menus. Keep glows inside with `inset: 0` + a
  positioned `radial-gradient` instead.
- Sticky bars (filter bars, save bars) use `z-index` ≤ 15. A header whose menu must drop over them raises itself
  only while open (`:has(.menu-panel)`).

## 3. Buttons and links

| Kind | Look | Class |
| --- | --- | --- |
| Main action (one per area) | teal→blue gradient `linear-gradient(135deg, var(--gx-accent), var(--gx-accent-2))`, `--gx-accent-ink` text | `.btn-primary`, `.gd-btn-primary` in Overview, `.pf-btn-primary` in Profile |
| Second action | transparent, `--gx-border-strong` line, `--gx-text` | `.btn-quiet`, `.gd-btn`, `.pf-btn`, `.gx-pill` |
| Danger | `--gx-danger` text, confirm first (`useConfirm`) | `.gx-pill-danger`, `.btn-danger` |
| "See all" in a section head | quiet pill, 44px, arrow | `.gd-see-all` |
| Text link | `--gx-accent-text`, underline on hover | — |

Heights: 40px with a mouse, **44px on touch** (`@media (pointer: coarse)`). A text link inside a card keeps its
size and gets the tap area from `padding-block: 10px; margin-block: -10px;`.
Round pills (999px) for chips and quiet buttons; 12–14px corners for main actions inside forms.

## 4. Type

- Page title `h1`: 28–34px, weight 800, letter-spacing −0.02em. Overview and Updates keep their large display
  title with the teal full stop.
- Section title `h2`: `clamp(1.1rem, 2vw, 1.3rem)`, weight 750. Subtitle under it: 0.82rem, `--gx-muted`.
- Kicker above a title: 0.64–0.72rem, weight 700, uppercase, letter-spacing 0.14–0.18em, `--gx-accent-text`.
  Mono (`--gx-mono`) only for kickers, versions and numbers like "01".
- Body 14–16px in `--gx-text-2`; notes 12–13px in `--gx-muted`, never smaller than 12px.
- Numbers that line up (counts, money, times): `font-variant-numeric: tabular-nums`.
- Plain, direct English: "Upcoming races", "Try again", "Save profile". No marketing lines.

## 5. Spacing

- Between cards: `--gx-gap` (14px). Inside a section: 16px between blocks, 8–12px between controls.
- Overview sections all use the same head: number chip (`.gd-num`) + title + subtitle + "See all". Keep the boss's
  section numbers 01–12.
- Paired fields and hero rows line up on the same baseline; "Optional" sits inside the label.

## 6. Phones (320 → 900px)

- Under 900px the tab bar shows. Anything fixed to the bottom sits above it:
  `bottom: calc(var(--gx-tabbar-space, 0px) + 10px + env(safe-area-inset-bottom))`.
- **The Stayblz AI orb owns the bottom-right corner** (48px, 10px from the edge). A bottom bar on a page stops
  62px short of the right edge (`margin-right: 62px`, see `.pf-savebar`); a corner note sits 64px left of it.
- No sideways page scroll at 320px. Rows of chips or tabs scroll inside themselves with a fade at the edge
  (`.section-nav`). Tables scroll inside their own box.
- Text fields are ≥16px on touch (stops iPhone zoom). Full-screen phone panels follow the keyboard rules in
  `src/viewport.ts` (CLAUDE.md "Phones / keyboard").
- On phones, drop extra lines before shrinking text: e.g. finished checklist steps hide their hint.

## 7. States and motion

- Loading between pages: `PageLoading` (frosted note, running horse). Loading inside a page: `StayblzLoading`.
  Never add another spinner or skeleton. The first-open crest splash is the boss's: leave it.
- Loading, empty and error look different. Errors say what happened in plain words and offer **Try again**;
  refreshed data that fails keeps the old data on screen.
- Small notices go to the one corner stack (`BriefNotice`), never a new floating banner.
- Motion 120–280ms with `--gx-ease`; pages rise in (`gx-enter`). Everything stops under `prefers-reduced-motion`.
  The background orbs stay still (moving blur made every card re-blur each frame).

## 8. Before calling a page done

Screenshots at 320, 390 and 1440px, light and dark. Check: no sideways scroll, taps ≥ 44px on touch, small
text ≥ 4.5:1, nothing under the AI orb or tab bar, menus not clipped, and the related Playwright spec passes.
