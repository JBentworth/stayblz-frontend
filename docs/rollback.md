# Barn Watch camera sharing

Before merge, main was `244fafd67d03cd047658c7bcd8a2045818f0965a`. After a squash-merge, git revert restores the previous People tab, which listed extra viewers only, required email or phone, and had no member search or share-link flow. No schema or production data change. The UI uses the live watch-invite, member search, accept, decline, and revoke routes.

Rollback SHA: `244fafd67d03cd047658c7bcd8a2045818f0965a`.

# QA Jan 1 frontend SB-113–SB-120

Before merge, main was `1b6d7e17626efe57e5c706351dc53260739cf890`. After a squash-merge, git revert restores the previous Entries meetings wait, billing waterfall, dashboard request order, Entries header squeeze, freshness wording, Claim Game panel title, stacked notification prompts, and workspace empty states. No schema or production data change.

Rollback SHA: `1b6d7e17626efe57e5c706351dc53260739cf890`.

# Barn Watch alert snapshots

Before merge, main was `0d443deffea7f3f88333aa1eb8580dba87f3036f`. After a squash-merge, git revert restores alert history images that pointed at the snapshot URL and the previous No snapshot placeholder. No schema or production data change. The UI matches backend `#648` snapshot fields and stays backward compatible if those fields are missing. #671 phone polish stays.

Rollback SHA: `0d443deffea7f3f88333aa1eb8580dba87f3036f`.

# Claim Game Jan 1 QA (crash, cache-first paint, comps copy, sale dicts, picks URL)

Before merge, main was `7a6017f13f89f4a09fd2871129addb36cb11f97a` after #687. After a squash-merge, git revert restores the previous Claim Game first paint, **Comps pending** copy, raw catalog-sale dicts, unsynced Top Picks optional filter, and blank My Targets wait. The push-prompt hook order from #680 stays. Claim Game stays free. No schema or production data change.

Rollback SHA: `7a6017f13f89f4a09fd2871129addb36cb11f97a`.

# Barn Office QA money, barn name, and stable load

Before merge, main was `6d64e5f0176d45f84f3a0451abbe0755287cd424`. After a squash-merge, git revert restores the previous dashboard paid-30 total, sidebar barn mismatch on `?stable=`, empty-stable error copy, and the lone Horse profit Ask Anna row. No schema or production data change.

Rollback SHA: `6d64e5f0176d45f84f3a0451abbe0755287cd424`.

# Barn Watch camera settings load

Before merge, main was `ee31459b706a9b4c2d28c3079e0200486f8ea20c`. After a squash-merge, git revert `<squash-sha>` restores the previous Barn Watch cards and settings dialog, which showed Just watch / Medium until saved monitoring arrived. No schema or production data change.

Rollback SHA: `ee31459b706a9b4c2d28c3079e0200486f8ea20c`.

# SB-111 and SB-112 phone sheets

Before merge, main was `949d0e4dfb0cddd8fb7591f91970b2c805b4397e`. After a squash-merge, git revert `<squash-sha>` restores the previous Add to group sheet and the fixed phone horse profile. No schema or production data change.

Rollback SHA: `949d0e4dfb0cddd8fb7591f91970b2c805b4397e`.

# SB-095 stale shell after deploy

Before merge, main was `c1df244440d4aa8f563c6478ff67f40171570156`. After a squash-merge, git revert `<squash-sha>` restores the previous service worker shell cache, chunk-miss Reload path, and deploy asset set. No schema, flag, or production data change.

Rollback SHA: `c1df244440d4aa8f563c6478ff67f40171570156`.

# Horse watch groups

Before merge, main was `2cb6b4ff`. Watch groups stay hidden unless `/api/features` sends `horseWatchGroups` true. Members create a private group, invite partners, add horses with a target claim price, and comment. Needs backend `cursor/horse-watch-groups-9a5b` and migration `202701090001_horse_watch_groups`.

Rollback SHA: `2cb6b4ff`.

# Checked open

Before merge, main was `6cbfd66c365231aeb48c0c5392a5955fa7606cc2`. Checked open stays hidden unless `/api/features` sends `pregnancyCheckedOpen` true. The Check timeline can add a Pregnant or Open result. Open asks for confirmation, then the mare leaves the foaling list and appears under Open mares with Start breeding. Needs backend #549 and migration `202701080004`. Papers live fixes, horse sheet settled splits, and the Papers card stay. Do not change Quezon's live record.

Rollback SHA: `6cbfd66c365231aeb48c0c5392a5955fa7606cc2`.

# Papers live fixes

Before merge, main was `4012760d8ecfdd03fdda03b68868f14b50518a74`. After a squash-merge, git revert `<squash-sha>` restores the previous My horses spacing, career-summary requests, and horse page first-load handling. Horse sheet settled splits from #592 stay. No schema, flag, or production data change.

Rollback SHA: `4012760d8ecfdd03fdda03b68868f14b50518a74`.

# Horse sheet settled splits

Before merge, main was `063817845a50b202545a8492b63ce13bae6c7c61`. After a squash-merge, git revert `<squash-sha>` restores the previous horse-sheet splits, race-history labels, and close-button layout. No schema, flag, or production data change.

Rollback SHA: `063817845a50b202545a8492b63ce13bae6c7c61`.

# Owner Papers card and My horses cleanup

Before merge, main was `c31bcf32`. After a squash-merge, git revert `<squash-sha>` removes the Papers card and the My horses cleanup. Leaving `horsePapersCard1230` off hides the Papers card and the My horses Papers button without a revert. Papers saved while the flag is on stay in Care records. The Registration & papers filing flow is unchanged. This frontend needs the live care-record paper kinds API and migration `202701080003_care_record_paper_kinds`.

Rollback SHA: `c31bcf32`.

# Horse sheet split keys

Before merge, main was `06a473fdc8c4d739890607715a03ea74e6b42ae9`. After a squash-merge, git revert `<squash-sha>` restores the previous horse-sheet splits and the phone start-card spacing beside the close button. No schema, flag, or production data change.

Rollback SHA: `06a473fdc8c4d739890607715a03ea74e6b42ae9`.

# Catalog facts and breeding status

Before merge, main was `ab09d432`. After a squash-merge, git revert `<squash-sha>` restores the previous catalog sheet. Breeding status stays hidden unless `/api/features` sends `catalogBreedingStatus` true. Companion backend is the live catalog breeding API. No schema change.

Rollback SHA: `ab09d432`.

# Horse sheet career tables

Before merge, main was `d2a7bfc1`. After a squash-merge, git revert `<squash-sha>` restores the Distances and Tracks tables on phones and the Career record line that can show a shorter Stayblz Racing Data record than the career figures above it. No schema, flag, or production data change.

Rollback SHA: `d2a7bfc1`.

# Sale catalog unlock card

Before merge, main was `d2a7bfc184066db7a281f01b633951519ee3f545` and production was Vercel deployment `dpl_4suyh96Gh8Tms3ce94q1UWktYdMX`. After a squash-merge, git revert `<squash-sha>` restores the previous Sale catalog unlock card. With the catalog paywall off, catalog pages open free and keep the sale-company source link. No schema change. Companion backend is `cursor/catalog-unlock-start-7cce`.

Rollback SHA: `d2a7bfc184066db7a281f01b633951519ee3f545`.
Rollback deployment: `dpl_4suyh96Gh8Tms3ce94q1UWktYdMX`.

# Horse sheet phone layout

Before merge, main was `60e2e619` and production was Vercel deployment `dpl_Fi1bDTUCbP7YihoZiH48bmsQurvq`. After a squash-merge, git revert `<squash-sha>` restores the Starts and entries table on phones, the close button that can cover the horse name, and the career line that prints dashes when win-place-show counts are missing. No schema, flag, or production data change.

Rollback SHA: `60e2e619`.
Rollback deployment: `dpl_Fi1bDTUCbP7YihoZiH48bmsQurvq`.

# Owner shares v2

This branch sits on `main` after the reproduction sheet layout squash-merge `f0dad990`. After a squash-merge, git revert `<squash-sha>` restores the single-recipient Share with client sheet. Leave `ownerSharesV2` unset or anything other than `on` to keep today's sheet without a revert. Companion backend is the owner-shares v2 API.

Rollback SHA: `f0dad990`.

# Reproduction share sheet layout

Before merge, main was `0a0417135e4efa8768c80ca3440469df97d3e29b`. After a squash-merge, git revert `<squash-sha>` restores the previous reproduction sheet padding and lets a phone sheet sit under the tab bar again. No schema, flag, or production data change.

Rollback SHA: `0a0417135e4efa8768c80ca3440469df97d3e29b`.

# Messages list layout

Before merge, main was `9c1af7a2`. After a squash-merge, `git revert <squash-sha>` restores the shorter Messages list card, the overlaid chat-row menu, and the previous filter-chip clip. Chat actions, unread state, and message sending stay. No schema or production data change.

Rollback SHA: `9c1af7a2625cc82d87520fba5ea6a6591a6b3f35`.

# Generated catalog pages and live horse-page fixes

Ready generated catalog pages render in sale-book style when `generatedCatalogPages` is on. A missing flag stays off. A thin page stays hidden. The Shanghai Tariff recreation follows the printed Hip 2746 PDF. Reverting restores the confirmed-only catalog cards. The same revert restores the duplicate catalog link, raw `not_mated` text, and the unlock card that could pick an older hip.

Rollback SHA: 8431f81e.

# Confirmed sale catalogs only

Horse profiles, My Horses, and search now show a sale catalog only when the server already confirmed a page. Reverting restores live profile lookup, the **Checking sale catalogs…** spinner, and possible-match cards. Catalog search misses go back to **Nothing matched**.

Rollback SHA: 8431f81e.

# App Store readiness

Before merge, this branch started from account-deletion commit `fc5525fa`. After a squash-merge, git revert `<squash-sha>` removes Sign in with Apple, Apple purchase buttons, Report controls, `/admin/reports`, the privacy manifest, and the listing draft. Website Stripe checkout is unchanged. Companion backend is stayblz-backend branch `cursor/ios-app-store-ready-8d2d`.

# Catalog paywall unlock card

A 403 `catalog_paywall` from `/api/catalog/built` now shows an unlock card instead of **This catalog page didn't open**. Reverting restores the generic error and Try again. Owners still need `horseId` on the built URL for the backend exemption.

# Horse career summary

Before merge, main was d7e4abfa. After a squash-merge, git revert `<squash-sha>` restores the community horse page that counted only listed races, showed 0 starts when the log was empty, and kept racing-only sections on breeding horses. Set `VITE_FLAG_HORSE_CAREER_SUMMARY=off` to keep the new code and restore today's behaviour without a revert.

Rollback SHA: d7e4abfaedb371d9046ef0ce02737fc3bc03a3da.

# Racing Challenge live e-sign consent

Before merge, main was 288e62d0. After a squash-merge, git revert <squash-sha> restores the live Challenge signature POST that sent `esignConsent` / `signerLegalName` / `stallion_enrollment` and the receipt parser that ignored `consentAccepted` / `signerName` / `stallion_agreement`. Nomination, W-9, and mock Challenge data stay. No schema or production data change.

Rollback SHA: 288e62d0.

# Barn team layout and workspace switch

Before merge, main was `23323e61fe13ee9a29d10c9c3afa1582a0a36a16`. After a squash-merge, `git revert <squash-sha>` restores the translucent sticky header, the previous footer padding, the bare Barn team member and invitation rows, the single Horses nav item, and the Personal switch that bounced back to the barn on `/inventory`. Invitation create/revoke and the members API are unchanged.

Rollback SHA: `23323e61fe13ee9a29d10c9c3afa1582a0a36a16`.

# OG helper modules published as Vercel functions

This branch includes the #502 move. After a squash-merge, git revert <squash-sha> puts `logo.ts`, `jpeg.ts`, `raster.ts`, `renderCard.ts`, and `fonts/Archivo-SemiBold.ttf` back under `api/og/`. Those helper files have no default handler, so Vercel would again treat `/api/og/logo`, `/api/og/jpeg`, `/api/og/raster`, and `/api/og/renderCard` as serverless functions and return HTTP 500. The public share cards stay `/api/og/post/:id/:imageId` and `/api/og/pay/:token`.

# Barn texting and pay page

Before this change, main was 5fc448ce. After a squash-merge, git revert <squash-sha> hides **Turn on texting**, restores the previous public pay page, and restores the earlier pay-link preview title. The feature stays off unless `/api/features` sends `smsSelfServeNumbers: true` or `VITE_FLAG_SMS_SELF_SERVE_NUMBERS` is exactly `on`. Needs backend PR #503. No frontend schema.

Rollback SHA: 5fc448ce8ab5a2df44d929b5397385bfc3346b98.

# Jameson product-feedback assistant

Before merge, main was `d7e4abfaedb371d9046ef0ce02737fc3bc03a3da`. After a squash-merge, git revert `<squash-sha>` removes the Jameson header pill, the Chat info toggle, and `/admin/jameson`. Companion backend is stayblz-backend branch `cursor/jameson-feedback-7eb2`. No production schema change from this frontend.

Rollback SHA: `d7e4abfaedb371d9046ef0ce02737fc3bc03a3da`.

# Barn Office Expenses & profit tab

Before merge, main was 0f1a9765. After a squash-merge, git revert <squash-sha> restores the **Bank & profitability** tab name, the old bank-page lead, and the raw **Bank linking isn't available right now** error. `/workspace/billing/bank` stays. Payouts, money movement, and `bankLink` are unchanged.

Rollback SHA: 0f1a9765.

# Reproduction client mare in place

Before merge, main was b12b1896. After a squash-merge, git revert `<squash-sha>` restores the Foaling carrying-mare picker that listed only enrolled mares, the Enroll a mare form that only picked inventory horses, and HorseEditor client saves that could send blank age and saddlecloth. Reproduction UI, inventory create payload, and HorseEditor only. No schema, flag, or production data change.

Rollback SHA: b12b18968c563aad99a6cd4d78c983f9088bf8ba.

# Barn Office payouts clarity

Before merge, `main` was `b12b18968c563aad99a6cd4d78c983f9088bf8ba`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the previous Barn Office Payouts page, the Stripe Connect readiness heading, and the invoice fee line. No schema, flag, or production data change. Companion backend is stayblz-backend PR #498.

Rollback SHA: `b12b18968c563aad99a6cd4d78c983f9088bf8ba`.

# Barn Office invoice card readiness

The #535 revert also restores the pay link note that treated a missing overview merchant as unfinished setup, and the Charge a card hide that used that same unloaded signal.

# Barn Office invoice detail cleanups

The same #535 revert also restores the Horse column on every invoice, the Live badge, Charge a card before payments setup, the older payment dialog order and title, and Replace pay link / Cancel invoice as separate buttons.

# Barn Office invoice email

Before merge, main was 805d7259814ba836d623201f1a80612522e847f2. After a squash-merge, git revert -m 1 <squash-sha> restores invoice detail without Email invoice, Email reminder, or Resend receipt, and restores Collections send without a confirm step or `confirm: true`. No schema, flag, or production data change. Companion backend is stayblz-backend PR #489.

Rollback SHA: 805d7259814ba836d623201f1a80612522e847f2.

# Message on shared invoice links

Before this change, the card branch was add224fa. After a squash-merge, git revert <squash-sha> removes the Barn Office setting **Message on shared invoice links**. Pay preview cards stay. Payment logic is unchanged.

Rollback SHA: add224fa18763754ce6f99c4044d2a977d625ab3.

# Pay link cards without an Overdue label

Before this change, the card branch was 77c88d02. After a squash-merge, git revert <squash-sha> restores the red Overdue label on the share card and in the share text, and removes the barn message line. Invoice number, amount due, due date, and Paid stay. Payment logic is unchanged.

Rollback SHA: 77c88d02270afa71ec422dc7c7a84d8678982ad0.

# Personalized invoice pay link cards

Before merge, the pay-link branch was bf361e25. After a squash-merge, git revert <squash-sha> restores the generic `/images/og-pay.png` preview, the barn-only Open Graph title, and the crawler rewrite to `https://api.stayblz-app.com/api/share/pay/:token`. `/api/og/pay/:token` and `/api/og/pay-share/:token` go away. Payment logic is unchanged. Extra preview fields (`invoiceNumber`, `amountDueCents`, `dueOn`, `status`) are optional and unused after the revert.

Rollback SHA: bf361e251b79dd2ef869bce7a2f3856a712f9d45.

# Invoice pay link previews and short links

Before merge, main was fbc6b967. After a squash-merge, git revert <squash-sha> restores 64-character pay URLs, the generic Stayblz link preview, and the previous public pay page styling. Needs the matching backend. No frontend schema change.

Rollback SHA: fbc6b9675d814b4251c3755daa526f00f3e9a4b7.

# Barn Office sent-invoice edit

Before merge, main was 1e4590ea. After a squash-merge, git revert -m 1 <squash-sha> restores invoice detail without Edit on sent invoices, and pay pages that do not refresh on `409 invoice_changed`. Invoice email, the More menu, Barn Office Overview, and the quiet pay-page invite stay. No schema, flag, or production data change. Companion backend is stayblz-backend PR #494.

Rollback SHA: 1e4590ea3662629eeadf8e3a808ee9af698b2602.

# Barn Office invoice import guide

Before merge, main was 6a376589. After a squash-merge, git revert -m 1 <squash-sha> restores the QuickBooks card inside the closed Setup checklist, the Connect QuickBooks Online button, and a preview that can confirm with 0 invoices. `/workspace/billing/import` goes away. The UI stays hidden unless `/api/features` sends `quickbooksImport` or `FEATURE_QUICKBOOKS_IMPORT` true. No schema, flag, or production data change.

Rollback SHA: 6a376589.

# Barn Office invoice detail

Before merge, main was 3c698ca8. After a squash-merge, git revert -m 1 <squash-sha> restores the previous invoice detail actions, card-first Take a payment dialog, Cheque wording on that dialog, and the Refunds card. No schema or production data change.

Rollback SHA: 3c698ca8b92ba9b4f7710587da0d8f0136330d1e.


# Drafted invoice line categories

Before merge, main was 9843a0d7. After a squash-merge, git revert <squash-sha> restores drafted invoice lines that all open as Training / day rate. The parser and new-invoice editor only. No schema, flag, or production data change.

Rollback SHA: 9843a0d7f596302efa8c1ce24348cfc92c146981.

# SB-123 note draft retry and narrow Ask Anna

Before merge, main was 3f4bf350. After a squash-merge, git revert -m 1 <squash-sha> restores the previous **Draft from a note** failure handling, including treating a 503 `ai_unavailable` as a down server, and the sticky **Ask Anna** button on narrow Barn Office pages. No schema, flag, or production data change.

Rollback SHA: 3f4bf350a3a5aab411b4e8b8f3c4c5c8dccd9e34.

# Quiet owner invite on the public pay page

Before merge, main was 36a5546f. After a squash-merge, git revert <squash-sha> restores the previous paid-state signup button, the full public header on `/pay/:token`, and removes the quiet Join free invite. The dashboard My account check stays on `.gd-num`. Payment logic is unchanged. No schema, flag, or production data change.

Rollback SHA: 36a5546fbc40b30fe5e57ae023d7ae070f44a496.

# SB-124 stacked invoice amounts and due label

Before merge, main was a4d4f14a. After a squash-merge, git revert <squash-sha> restores overlapping total and balance on narrow invoices, the unlabelled stacked due date, and the wider client action buttons. CSS and one Playwright spec. No schema or production data change.

Rollback SHA: a4d4f14abed59ef57092e14ee162b857ea942bce.

# SB-123 Stayblz AI tools in context

Before merge, main was 31eebe1e. After a squash-merge, git revert -m 1 <squash-sha> restores the Stayblz AI sidebar item, dashboard hub links, `/ai` tool hub, Scout hip opening `/ai?tool=sale-hip`, the always-on usage meter, and removes `/admin/ai-usage`. The review fixes keep the invoice working note off the client memo, send bare `/ai` to `/dashboard`, show the Stayblz AI paywall on billing only for unlock links, and open old race-briefing links on the race Briefing tab. In-place race, hip, and listing launchers stay in place. The #527 narrow invoice and client layout stays. Stallion Match, hip analysis paywalls, and suite access stay as they were before this change if the revert lands. No schema, flag, or production data change. Companion backend is stayblz-backend PR #483.

Rollback SHA: 31eebe1ea0cc9fac205c751063c798698e576cab.

# SB-124 and SB-126 Barn office narrow layout

Before merge, main was 3c698ca8. After a squash-merge, git revert -m 1 <squash-sha> restores the six-column invoices table on phones, the per-cell overdue tint, the repeated header New invoice on the Invoices tab, and client row actions under the floating assistant. CSS, invoice list markup, and the invoices header button only. No schema or production data change.


Rollback SHA: 3c698ca8b92ba9b4f7710587da0d8f0136330d1e.


# SB-110, SB-111, and SB-122 follow-up

Before merge, main was c77cd567. After a squash-merge, git revert -m 1 <squash-sha> restores Scout hip opening the hip and starting analysis, the unnamed reproduction date rows, and the broader public-header button reset. No schema or production data change.

Rollback SHA: c77cd567b36f146f9c8ad03dbc0bd620ae8ffd27.

# Barn Office new invoice and client page

Before merge, main was b9196479. After a squash-merge, git revert <squash-sha> restores the unsearchable new-invoice pickers, the payment-setup layout jump, the hidden usual due date, and the client page that put texting above the balance and hid horses that were only billed. Invoice editor, client page, and related tests only. No schema, flag, or production data change.

Rollback SHA: b91964792961d2cdcc021ee1cb69370de228394e.

# SB-122 signed-out marketplace

Before merge, main was c77cd567. After a squash-merge, git revert -m 1 <squash-sha> restores the marketplace race where a signed-out 401 can hide the public listings, and the public header button border and logo spark on `/marketplace`. No schema or production data change.

Rollback SHA: c77cd567b36f146f9c8ad03dbc0bd620ae8ffd27.

# Wave 3 audit: SB-106, SB-108 to SB-113

Before merge, main was c77cd567. After a squash-merge, git revert -m 1 <squash-sha> restores the previous Claim Game race lines, pick cache, Race Entries scout default, Stayblz TV card rules, sidebar without Stayblz AI, Reproduction empty overview, Feeds and Stayblz Chat names, and the extra `/api/feature-flags` request. No schema or production data change.

Rollback SHA: c77cd567b36f146f9c8ad03dbc0bd620ae8ffd27.

# SB-121 public header scroll bleed

Before merge, main was 34527623. After a squash-merge, git revert -m 1 <squash-sha> restores the transparent sticky public header on pages that do not use `.faq-index`, so scrolled text can show through again on signed-out `/messages` and the other public pages that share that header. CSS only, plus one Playwright spec. No schema, flag, or production data change.

Rollback SHA: 34527623452add469c580dcf81dc061c8a15570a.

# Pay card Edge deploy fix

Before merge, main was 36a5546f. After a squash-merge, git revert <squash-sha> restores the unresolved `../../renderPayCard.js` import in `/api/og/pay/:token`, the renderer at `api/og/renderPayCard.ts`, the full Regular/Bold/ExtraBold font files, and the contiguous `/api/og/pay/` share-image string. Production deploys fail again at the Edge middleware check. Pay links, card design, and payment logic stay as they were on 36a5546f after the revert. No schema, flag, or production data change.

Rollback SHA: 36a5546fbc40b30fe5e57ae023d7ae070f44a496.

# Wave 2 combined: barn office, race modal, and store screenshots

This pull request holds #519, #520, and #518. Before merge, main was 34527623. After a squash-merge, git revert -m 1 <squash-sha> restores the previous Anna intro card, invoice header button, setup cards above KPIs, owner-invite client link, separate race stats dialog, AI Race Briefing launch button, barrier labels, and missing glass tokens on a direct login or stallion visit. No schema or production data change.

Rollback SHA: 34527623452add469c580dcf81dc061c8a15570a.

# Barn Office Overview, header, and invoice list

Before merge, `main` was `3c698ca8b92ba9b4f7710587da0d8f0136330d1e`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the previous Barn billing header, cash-first Overview, and invoice list without search, URL filters, or draft names. QuickBooks import, invoice detail, the new invoice form, and Collections Autopilot stay as they were. No schema, flag, or production data change.

Rollback SHA: `3c698ca8b92ba9b4f7710587da0d8f0136330d1e`.

# Store screenshot glass tokens, stallion location, and card spacing

Before merge, `main` was `a2c0523ed0bee17bff7a97c6c61e602cd7ceec62`. After a squash-merge, `git revert -m 1 <squash-sha>` restores missing glass tokens on a direct visit to login, signup, join, and public stallion pages, the stray farm-contact location under the stallion breeding button, and the tighter directory card spacing. CSS and two imports, plus one Playwright spec. No schema, flag, or production data change.

Rollback SHA: `a2c0523ed0bee17bff7a97c6c61e602cd7ceec62`.

# Wave 2 race modal: SB-092, SB-095, SB-096

Before merge, the parent wave 1 branch was bd415603. After a squash-merge, git revert -m 1 <squash-sha> restores race stats as a separate dialog, the AI Race Briefing launch button, and barrier labels on track bias. Dashboard race URLs go back to having no track/race/date query. No schema or production data change.

Rollback SHA: bd4156034b4ae72e32f28b0da60751657daa8271.

# Wave 1 fold: SB-099, SB-105, SB-107

This pull request holds the dashboard Invite card, the one Notifications page, and the unified context switcher. Before merge, main was a2c0523e. After a squash-merge, git revert -m 1 <squash-sha> restores the previous Invite card, notification pages, Stable workspace menu, Inventory label, and dashboard Latest information card. Old `/inventory`, `/workspace`, `/tracker`, `/workspace/virtual`, `/settings/notifications`, and `/account/registry-memberships` URLs stay. The `/formfav/horse` redirect from #211 and the Louisiana Downs season-card dates from #512 stay. No schema or production data change. Optional backend field: `GET /api/workspaces` `stables[].kind` of `barn` or `partnership`.

Rollback SHA: a2c0523ed0bee17bff7a97c6c61e602cd7ceec62.

# Barn Office QuickBooks and Google Sheets invoice migration

Before merge, `main` was `3e028b7be1b2214de425f33276655d4ddd255657`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the previous QuickBooks card with Connect always shown and Desktop upload only. The UI stays hidden unless `/api/features` sends `quickbooksImport` or `FEATURE_QUICKBOOKS_IMPORT` true. Companion backend is stayblz-backend PR #455. SMS opt-in from `#472` and `#473` stays in place. No schema, flag, or production data change.

Rollback SHA: `3e028b7be1b2214de425f33276655d4ddd255657`.

# Stakes Upcoming vs Past lists

Before merge, main was 2c73e813 (Merge pull request #510 from JBentworth/cursor/store-compliance-pages-49c5). After a squash-merge, git revert -m 1 <squash-sha> removes the Upcoming | Past stakes toggle, late-pay badges, Past results blocks, track season-board split, `status=all` race-list reads, and the `stakesUpcomingPast` flag read. Leave the flag off to keep the mixed stakes list. No schema or production data change.

Rollback SHA: 2c73e81308edbf7c2f8164ab485bbe4c7c1b2544.

# SB-120 light-theme public header Sign up button

Before merge, main was effb7e7c (Fix FAQ sticky header bleed and invisible gradient heading and footer text, #506). After a squash-merge, git revert -m 1 <squash-sha> restores the public header "Sign up" button (and other public `.ld-button-gold` / `.pg-primary` buttons) whose gradient fill depended on missing `--gx-*` tokens, so in the light theme the white label sat on the pale page with no visible button fill. CSS only, plus one Playwright spec. No schema, flag, or production data change.

Rollback SHA: effb7e7c8be21121fb3109c4247b23b4de57e2eb.

# SB-119 / SB-117 / SB-118 public FAQ sticky header and gradient text

Before merge, main was 62af2fc8 (Pin Claim Game browser test clock to the Dec 27 fixture date, #508). After a squash-merge, git revert -m 1 <squash-sha> restores the transparent "questions." heading on /faq, the transparent "Read the race." footer text on public pages, and the see-through sticky header and phone category row on a scrolled /faq. CSS only, plus one Playwright spec. No schema, flag, or production data change.

Rollback SHA: 62af2fc84d5c2d3f917bbc9c1b8cff2847342410.

# Claim Game browser tests pinned to their Dec 27 fixture date

Before merge, main was c7566c9f. After a squash-merge, git revert -m 1 <squash-sha> removes the pinned page clock from tests/claim-game-gold-standard.spec.ts and tests/claim-game-rock-solid.spec.ts, so those three tests fail again on any day after Dec 27, 2026. Test-only; no site, schema, flag, or production data change.

Rollback SHA: c7566c9f6297c96adb6a9fc1c25e3223bfe2fd31.

# iPhone Menu drawer cut off around MY BARN

Before merge, main was 886a2d87 (Keep the iPhone tab bar pinned and lift the AI orb off Menu, #501). After a squash-merge, git revert -m 1 <squash-sha> puts the phone Menu overlay back on `--vvh` with the keyboard down, and puts the Marketplace phone filters, horse editor, TV replay dialog, workout claim sheet, and Nominations state/photo sheets back inside the page. On iPhone the Menu drawer and scrim can again stop mid-screen around MY BARN, with the page and Stayblz AI orb showing below. No schema, flag, or production data change.

Rollback SHA: 886a2d87ce11bc9d5c13d129139a88bbda8b7aaa.

# iPhone tab bar float and Stayblz AI orb overlap

Before merge, main was 251761e6 (Unify Anna orb, send active stable, and upgrade voice playback, #466). After a squash-merge, git revert -m 1 <squash-sha> puts the mobile bottom tab bar and Stayblz AI orb back inside `.gx-shell`, restores the previous orb spacing above the tab bar, and removes the portalled home-indicator strip. On iPhone Safari a long page such as Stakes / Nominations can again pin those fixed bars to the shell so they float mid-screen, and the orb can sit on the Menu tab. No schema, flag, or production data change.

Rollback SHA: 251761e60fb1c26f38ff729f4fb6be92fba18bf3.

# Horse handoff duplicate sends and mobile sheet fixes

Before merge, main was 782e6d78 (Multi-horse handoff V1 UI, #493). After a squash-merge, git revert <squash-sha> removes the Send horse sheet double-tap lock and Idempotency-Key, the check for an already-created handoff after a lost answer, the Phone / Email row width fix, and the horse photo fallback on Horse handoffs. No schema, flag, or production data change.

Rollback SHA: 782e6d78b3d857638703d78d5bffb7eefa0e1be1.

# Multi-horse handoff V1 UI

Before merge, main was 2e3ad164 (Add manual iOS and Android store release workflows, #498). After a squash-merge, git revert -m 1 <squash-sha> removes the Send horse sheet, the Horse handoffs status panel, `/handoff/:token`, and `/horses-in-my-care`. No schema, flag, or production data change in the frontend. The backend tables are separate and are not touched by this revert.

Rollback SHA: 2e3ad16466fe0f165a3f6a4ee1d7825b2d306aaf.

# Manual iOS and Android store release workflows

Before merge, main was 9ae2330479f4ebb7f3448e104e143acb318cd662. After a squash-merge, git revert <squash-sha> removes `.github/workflows/ios-app-store-release.yml`, `.github/workflows/android-play-release.yml`, and the shared iOS `App` scheme, and restores `android/app/build.gradle` without the optional `STAYBLZ_UPLOAD_*` release signing and `STAYBLZ_VERSION_*` settings. The workflows only run when started by hand, so reverting does not change the live website. No schema, flag, or production data change.

Rollback SHA: 9ae2330479f4ebb7f3448e104e143acb318cd662.

# SB-116 duplicate link on iPhone Invite share + lowercase OG title

Before merge, main was 4faf8b65293951807be4001756158cf446b63c15. After a squash-merge, git revert -m 1 <squash-sha> restores the Invite sheet share sheet passing the invite text that already contains the link together with url, so iOS Messages shows two identical stayblz-app.com preview cards, and restores the lowercase default og:title "Stayblz: horse racing, horses and stables in one place". No schema, flag, or production data change.

Rollback SHA: 4faf8b65293951807be4001756158cf446b63c15.

# Horse profile pedigree links, Quarter Horse yard-sprint label, and TV Today's Card to profile

Before merge, main was 8523c1c3. After a squash-merge, git revert -m 1 <squash-sha> restores the previous yard-sprint breed label, plain-text Sire / Dam / Dam sire on `/h/:id`, and the Today's Card quick-view horse modal on Stayblz TV. Frontend only; no schema, flag, or data change.

Rollback SHA: 8523c1c3 (origin/main before this branch).

# Mobile bottom nav floating mid-screen

Before merge, main was 198ee0eca2b413a069a88205c4886fffeecda025. After a squash-merge, git revert <squash-sha> restores `html`, `body`, and `#root` at `height: 100%` on every page except Hip Detail, which on iPhone Safari can anchor the fixed bottom tab bar and Stayblz AI orb to that one-viewport box so they float mid-screen while a long page scrolls. No schema, flag, or production data change.

Rollback SHA: 198ee0eca2b413a069a88205c4886fffeecda025.
# SB-115 Race Detail modal declutter

Before merge, main was 6c2b4d9be6338258244ce60a34caf24a98e3bfb4. After a squash-merge, git revert -m 1 <squash-sha> restores the wager-pool pills in the Race Detail modal header and the M/L column that always showed, even when every runner's morning line was empty. No schema, flag, or production data change.

Rollback SHA: 6c2b4d9be6338258244ce60a34caf24a98e3bfb4.

# SB-093 /stayblz-data load hang & timeout retry

Before merge, main was 51b38cfd8eac211930caa31d5c14b83baf979a66. After a squash-merge, git revert -m 1 <squash-sha> restores `/stayblz-data` without route/data preloading, with the unbounded `features.settled` skeleton gate and startup-restore race, without the 6s immediate Retry button or `cache: "reload"` retry bypass, and with un-aborted 45s default timeouts on FormFav detail dialogs and `PagedList`. No schema, flag, or production data change.

Rollback SHA: 51b38cfd8eac211930caa31d5c14b83baf979a66.

# Entries & Results close/back navigation and scroll spot

Before merge, main was a0f060998bd1da23e964a04bd5f646c95b721988. After a squash-merge, git revert -m 1 <squash-sha> restores `FormFav.tsx` keeping open meetings and races only in local React state (no history entry, no scroll restoration) and `ResultsView.tsx` opening tracks with `replace: true`, where header/browser Back sent users back to `/dashboard`. No schema, flag, or production data change.

Rollback SHA: a0f060998bd1da23e964a04bd5f646c95b721988.

# Mobile header Invite button blank pill

Before merge, main was d0c82ea2cf4b6ac2a3d6684a578d72523ee73bbf. After a squash-merge, git revert -m 1 <squash-sha> restores the header Invite button whose phone rule hid every span, so at <=520px it showed as an empty narrow vertical pill. No schema, flag, or production data change.

Rollback SHA: d0c82ea2cf4b6ac2a3d6684a578d72523ee73bbf.

# SB-089 previous / next race in the Race Detail modal

Before merge, main was 6693e5ca59b84beaa7e82b6802826866aeac0f88. After a squash-merge, git revert -m 1 <squash-sha> restores the Race Detail modal with only the X close button, so moving through a track's card means closing and reopening each race. No schema, flag, or production data change.

Rollback SHA: 6693e5ca59b84beaa7e82b6802826866aeac0f88.

# SB-090 Predictions mobile layout

Before merge, main was 8523c1c3f5b2ceaa968470480961dc51b4a62044. After a squash-merge, git revert -m 1 <squash-sha> restores the Race Detail → Predictions tab as the shared 5-column table at every width, where on phones RANK stacked letter by letter, horse names split mid-word and Win/Place percentages dropped the % onto a second line. No schema, flag, or production data change.

Rollback SHA: 8523c1c3f5b2ceaa968470480961dc51b4a62044.

# SB-088 dashboard Claim Game first-load failure

Before merge, main was de4f50781d9f2d9160194b2d0c367a66e4b94717. After a squash-merge, git revert -m 1 <squash-sha> restores `ClaimStandouts` on `/dashboard` using the 8-second default `useTimedLoad` timeout and firing Claim Game GETs before startup `/api/auth/session` restore finishes. No schema, flag, or production data change.

Rollback SHA: de4f50781d9f2d9160194b2d0c367a66e4b94717.

# SB-086 empty new-invoice draft banner

Before merge, main was 83ed9dcacdc63d5fb076af6459960a6eef4cb14d. After a squash-merge, git revert -m 1 <squash-sha> restores the new-invoice form that saved its automatic payment defaults as a browser draft, so /workspace/billing/invoices/new could show "We kept what you typed · Start over" when nothing was typed, and restores Cancel leaving that draft in place. No schema, flag, or production data change.

Rollback SHA: 83ed9dcacdc63d5fb076af6459960a6eef4cb14d.

# SB-087 TV Up next heading

Before merge, main was ac31a27966e07d4a8ee28ad1895dc62c4198c034. After a squash-merge, git revert -m 1 <squash-sha> restores the /tv Up next card whose heading always said "Starting soon" for any scheduled broadcast, however many hours away. No schema, flag, or production data change.

Rollback SHA: ac31a27966e07d4a8ee28ad1895dc62c4198c034.

# SB-084 ICSI banner copy

Before merge, main was 2fe454113715bdf4804bde05190b82653329e5f5. After a squash-merge, git revert -m 1 <squash-sha> restores the ICSI Sessions schema_pending banner that showed the API's "Reproduction records are not on this database yet" text and the developer hint to run the Apply reproduction migration workflow. No schema, flag, or production data change.

Rollback SHA: 2fe454113715bdf4804bde05190b82653329e5f5.

# SB-084 ICSI Sessions silent 503

Before merge, main was 2a24c9308f186667984b706eeb0c74215fa6df41. After a squash-merge, git revert -m 1 <squash-sha> restores the ICSI Sessions tab that swallowed load errors and the shared-GET retry of schema_pending 503 responses. No schema, flag, or production data change.

Rollback SHA: 2a24c9308f186667984b706eeb0c74215fa6df41.

# Invite & Share card links to /join

Before merge, `main` was `b00fe458`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the older dashboard Invite & Share Stayblz card showing the home-page `/?ref=` link. No schema, flag, or production data change.

# Invite sheet button polish

Before merge, `main` was `ac5d0143a1247a32b8c2c27b34cda25b4b7f8262`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the gold/brown primary buttons in the Invite sheet. No schema, flag, or production data change.

Rollback SHA: `ac5d0143a1247a32b8c2c27b34cda25b4b7f8262`.

# Member invite V1

Before merge, `main` was `91e350e8fbf2472766beadcdf7aaaa516eb0fb27`. After a squash-merge, `git revert -m 1 <squash-sha>` removes the Invite button and sheet, `/join`, and `/join/start`. Existing invite routes are unchanged. No schema, flag, or production data change.

Rollback SHA: `91e350e8fbf2472766beadcdf7aaaa516eb0fb27`.

# Rollback

## Challenge QA: 80/20 split, Founding 50 copy, and fee aliases
Before merge, `main` was `81ea83ee`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the earlier public Challenge split display, Founding 50 copy that did not read `foundingStallionSlots`, and config fee parsing without the `founding1Fee` / `founding2Fee` / `founding3Fee` aliases. The `/challenge` first-paint load order and shared read cache from `main` stay. Mock Challenge data stays the default. No schema or flag change.

## Claim Game sales history, score slider, and optional claimers
Before merge, `main` was `1f2139c3fccbed501f3b9e0e90a4292dd5bd94a3`. After a squash-merge, `git revert -m 1 <squash-sha>` restores Claim Game cards without the auction-sales block, Race Entries without the Minimum Score slider or Optional Claimers control, and the earlier score-card layout. Add Horse AI Fill from that `main` stays. No schema, flag, or production data change.

## Claim Game first paint and comps
Before merge, `main` was `f5d40fcf7d3dfe65a81b4625eaaf3c3c67e24580`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the 4s Claim Game route-ready timeout, delayed boot of status and picks until the app shell loads, and comps parsing that only reads `commercialValueEstimate`. No schema, flag, or production data change.

## Transient session reconnect
Before merge, `main` was `538b764ab66a71b82862fa73d5a18dd9ef5047b8`. After a squash-merge, `git revert -m 1 <squash-sha>` restores unbounded `renewPass()` with no retry, and a transient `/api/auth/session` 502/503/504 or timeout that drops a signed-in hint straight to the log in page. Real 401 / `signedOut` still opens log in. The AQHA Sign CSP fix on that `main` stays. No schema, flag, or production data change.

## Claim Game pick card photos
Before merge, `main` was `8da93b87a9886335f963f17a933b23c267a2cfda`. After a squash-merge, `git revert -m 1 <squash-sha>` restores Claim Game pick cards with the Stayblz Score layout and no horse thumbnail or photo-credit control. Picks payloads without `photo` already render the earlier header. No schema, flag, or production data change.

## Stayblz Score UI
Before merge, `main` was `88eaf6f4b890d9c665b73d7a72f399a45ce88879`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the earlier Overall score meter, 8-factor scale, and public horse pages without a Stayblz Score card. Older picks payloads still parse. No schema, flag, or production data change.

## Marketplace Followed horses tab
Before merge, `main` was `d542bdfcc625b25a7d39d3870b834154b21ae273`. After a squash-merge, `git revert -m 1 <squash-sha>` restores `/marketplace` as for-sale listings only, with no **Followed horses** tab and no `?tab=followed` discovery list. For-sale filters, listing details, `/marketplace/:id` share pages, Virtual Stayblz public horses, and existing racing follows stay. Notification settings stop listing `pre_race_followed` and `pre_race_community` unless the server still sends those categories. No schema, flag, or production data change.

## Claim Game pick card value UI
Before merge, `main` was `e4b88beb6d433ccbe4805994223c8de8051427aa`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the earlier pick-card value meter, Yes/No black-type table without the stakes-grade strip, and why-claim pills. Older picks payloads still parse. No schema, flag, or production data change.

## Stayblz AI iPhone voice playback
Before this follow-up, PR #401 was `7abf3af4`. Reverting the voice commit restores speech that can start while the mic session is still held, the emoji mute button, and voice turns that stay muted from the last session. Loop 2 choice pills, confirm states, Markdown, and reminder time preview stay until the whole PR is reverted. No schema, flag, or production data change.

## Stayblz AI Loop 2 polish
Before merge, `main` was `8da7a6a946512459100dbc1df924851c1f2251ba`. After a squash-merge, `git revert -m 1 <squash-sha>` restores Stayblz AI replies that ignore structured `choices` pills, confirm cards that disappear after Confirm or Not now, Markdown without `h2`/`h3` headings, wrapping navigation chips, and the earlier Reminders date/time field without the Mountain Time preview. The Gemini Light Mode sheet, streaming chat, two-way voice, and reminder save path stay. No schema, flag, or production data change.

## Claim Game open timeout
Before merge, `main` was `d50497ff824fb41a73dc5e2a95d56a4ff2e8e46b`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the 8s Claim Game status and picks abort that could show **Claim Game didn't open** while the server was still answering. `/claim-game` chunk preload, My Targets UUID attach from the picks pool, and Retry after a real status failure stay with this change until that revert. The Chiringo `scout_brief_not_found` PATCH is a backend lookup miss when the watch row has no value-entry UUID. No schema, flag, or production data change.

## Immediate signup session
Before merge, `main` was `1421f6598ba38abaac5e49ec6fd6cc07d015e229`. After a squash-merge, `git revert -m 1 <squash-sha>` restores signup that requires `requiresVerification: true` and shows **Registration could not be confirmed. Please try again.** when the API returns an immediate signed-in session. The **Check your inbox** path, `/auth/confirm`, `/auth/not-me`, resend, login `email_not_confirmed`, Google sign-in, passkeys, and password reset stay. No schema, flag, or production data change.

## Stayblz TV mobile right-side dead space
Before merge, `main` was `74468003bdf818d8e278f5576cb7b49dac8775db`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the `/tv` 68px right gutter below 900px. No schema, flag, or production data change.

## SB-064 Top 20 initials, Surface Good, and scratch start counts
Before merge, `main` was `f0d0c22522345544a4b8c38c28a5f5d3aade795c`. After a squash-merge, `git revert -m 1 <squash-sha>` restores sentence-case after initials such as `Elba I.`, the race surface field that could show **Surface Good**, and career start counts that included scratches. No schema, flag, or production data change.

## SB-065 Stayblz TV YouTube thumbnails
Before merge, `main` was `dc896e11b597362163fbafcfd3b9aeacf707a1a5`. After a squash-merge, `git revert -m 1 <squash-sha>` restores `/tv` stills that request `maxresdefault.jpg` first and fall back to `hqdefault.jpg`. No schema, flag, or production data change.

## SB-067 Stayblz AI sheet help-panel overflow
Before merge, `main` was `e8dc2e686ebffe9a4844a7df435c2ec33b2f5dc7`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the earlier Stayblz AI sheet scroll containment, the 32px **Got it** control, and header buttons without `title` tooltips. Streaming chat, two-way voice, keyboard lift, the one-row composer, the SB-066 prompt placement, and the SB-054 Claim Game load timeouts stay. No schema, flag, or production data change.

## SB-054 Claim Game load timeouts
Before merge, `main` was `74555a8dcc77e3a67ebe7a9b2e4c4a81d0bd99ca`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the untimed Claim Game status, picks, and dashboard standouts loads, including the sequential scout-rules wait on the weekly board. No schema, flag, or production data change.

## SB-063 Stripe Connect and payout readiness
Before merge, `main` was `51e368964326d14851dff013930e160d92d0995b`. After a squash-merge, `git revert -m 1 <squash-sha>` removes the Barn Office Stripe Connect & Payout Readiness card from Overview and Payouts, and restores invoice Save draft without the in-flight submit lock. No schema, flag, or production data change.

## Claim Game trainer cards and track-trainer drawer
Before merge, `main` was `51e36896`. After a squash-merge, `git revert -m 1 <squash-sha>` restores plain trainer names on Claim Game cards and the earlier `Trainers at [Track] (N)` list without search, Stayblz pins, or claim-request actions. Day tabs and the Value Meter from `#372` stay. Older backend payloads without trainer stats still work on this change. Companion backend PR https://github.com/JBentworth/stayblz-backend/pull/377. No schema or flag change.

## Stayblz AI sheet header buttons and thinking indicator
Before merge, `main` was `e467bda4eccc4f4242ec42bba399cd786c81792a`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the compact ghost header icons, the Chat/Reminders bar that shrinks with the header, and a send with no in-thread Thinking… bubble. Keyboard lift, one-row composer, dictation placeholder hide, toast stacking, page context, and the `#368` sheet surfaces stay. No schema or flag change.

## Stayblz AI sheet visual redesign
Before merge, `main` was `25de29e4e6f7f760fc1e02c44b32e713cc771748`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the earlier frosted assistant sheet, mint and lavender chat bubbles, and outlined Chat/Reminders and header controls. Keyboard lift, one-row composer, dictation placeholder hide, toast stacking, and page context stay on that earlier sheet. No schema or flag change.

## iPhone Stayblz AI keyboard, dictation, and page context
Before merge, `main` was `2f982da5a5f0f4ace59fed0d3530646f34afe71b`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the assistant sheet that stays pinned to the layout viewport, the composer that can keep its placeholder during iOS dictation, and page context without horse or stallion ids. No schema or flag change.

## Getting started hides when complete
Before merge, `main` was `630f2f6b35d1ec01e80aa73c883e053d78ba61d0`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the collapsed Getting started bar on Overview after all six steps are done. Incomplete checklists stay as they are. No schema or flag change.

## Glass Aurora orb, compact bubble, and assistant sheet
Before merge, `main` was `6227e949`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the earlier CSS orb, full-width speech card, and full-height assistant drawer. No schema or flag change.

## Barn Office mobile orb and connection toast
Before merge, `main` was `930fe3ec776f6bac065ae203755c03035c7a696c`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the floating 56px orb on Barn Office phones and the earlier connection-toast corner. No schema or flag change.

## Billing consent, fee quotes, and Anna exploration
Parent is the Barn Office extras UI branch (`cursor/barn-billing-ui-fd67`). After a squash-merge, `git revert -m 1 <squash-sha>` restores fail-open paid-feature checks, the earlier Anna paywall-on-open, pay-link quotes only after a typed card, signed-in Pay now without a surcharge quote, autopay without a mandate dialog, late-fee approval without the preview amounts, and Billing without the profile authorization list. Missing backend routes still fail closed or stay quiet: consent load errors block paid actions, a missing quote or `GET /api/billing/consents` 404 leaves payment and Billing usable, and `passCardFees` is optional on older setup payloads. No feature flag is flipped.

## Barn billing extras and owner Anna
Parent is the QuickBooks import UI branch. After a squash-merge, `git revert -m 1 <squash-sha>` removes day rates, pass-through bills, late fees, owner statements, owner-side Anna, and spoken replies. These stay hidden unless `/api/features` sends `barnAssistant` true. Extras writes wait for a confirm card. Statement routes stay closed when the flag is off.

## QuickBooks import
Parent is the Anna Barn Office UI branch. After a squash-merge, `git revert -m 1 <squash-sha>` removes the QuickBooks card. The UI stays hidden unless `/api/features` sends `quickbooksImport` or `FEATURE_QUICKBOOKS_IMPORT` true. Import waits for Confirm. Undo appears only after a successful import and asks first. The later Sheets migration card is documented at the top of this file.

## Anna Barn Office assistant
Before merge, `main` was `91d4c5cbb9b0e449ece3cc3a57f1430be8d9501b`. After a squash-merge, `git revert -m 1 <squash-sha>` restores Barn Office without Anna. The UI stays hidden unless `/api/features` sends `barnAssistant` true.

## Public horse race-data keys
Before merge, `main` was `91d4c5cbb9b0e449ece3cc3a57f1430be8d9501b`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the previous `/h/:id` check that accepted only letters, digits, `_` and `-`. No schema or flag change.

## Pay link card processing fee
Before merge, `main` was `f9fad4ec810ad7b95861fa0fd860d688149c7183`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the previous pay-link payment and receipt. No schema or flag change.

## Race times and margins
Before merge, `main` was `0178082f36b58d228737ec2f98fa7c1b03d4d523`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the previous horse-page post times and result margins. No schema or flag change.

## Horse nominations header and tab
Before merge, `main` was `3c296e4c02f41373553934d4cb047b2967ab507e`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the previous horse nominations header and tab. No schema or flag change.

## Stats heading and sticky header
Before merge, `main` was `19e5c5e3cf983264b1d60f1b3fb3fa7954d5770a`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the previous Entries & Results header overlap. No schema or flag change.

## Meetings load
Before merge, `main` was `f448c886a00b523a2646b6932c1698adbbb3cad6`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the previous Stayblz Data meetings load. No schema or flag change.

## Jockey modal timeout
Before merge, `main` was `05f8d0be353ce1a9105ce6619231e3a1d0e14d8f`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the previous jockey and trainer modal loading state. No schema or flag change.

## Horse career record
Before merge, `main` was `4f1827e9da7a46d980ede0594fcb47c30e99586c`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the previous horse-page career figures. No schema or flag change.

## Missing public horse link
Before merge, `main` was `a7ba10e8516485dbc3f88436b3cd61f30d585b2b`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the previous missing-horse page. No schema or flag change.

## Career by track names
Before merge, `main` was `247f97be710bef63d34f798675c0c1eb0f0a3d69`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the previous career-by-track rows. No schema or flag change.

## Entries country filter
Before merge, `main` was `6e51b2dbfac6408e3e502ca402e49be473ee94c3`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the previous Entries country list. No schema or flag change.

## Virtual yearling age
Before merge, `main` was `aa018d7ad0100dcd4556d3506a2bbca9edd73749`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the previous Virtual Stayblz age wording. No schema or flag change.

## Person stats labels
Before merge, `main` was `42599d3e5f62a9cccc3ef28b6683e06c5cebf989`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the previous jockey and trainer stats copy. No schema or flag change.

## Account payment saved card
Before merge, `main` was `df83d03c9f792e56517eaa391af58685e2a962f5`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the previous payment-method page. No schema or flag change.

## Horse page About the sire card

Added 2026-12-24 on top of main `c0ec6aaa8f76a04179db7c7b7684b4f5e95f4f0e`. Signed-in community horse profiles and `/community/horses/:id` show an About the sire card under Details. The card uses published Stayblz Stallions data and labels missing facts. There is no frontend schema. To take it down, revert this pull request. Main before this update is `c0ec6aaa8f76a04179db7c7b7684b4f5e95f4f0e`.

## Tracker empty state link
Before merge, `main` was `6a91ce1993681d6ce088ebfaeb670a9c49dc477c`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the previous tracker empty state. No schema or flag change.
## Add horse defaults
Before merge, `main` was `7701d1a94e9c5b2e5415bd8feea93f33823af1d8`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the previous Add horse defaults. No schema or flag change.
## Inventory add-horse opens immediately
Before merge, `main` was `e4540f3a1af04f9c70de80ebd6a3a3b8d8af75b6`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the previous inventory `?new=1` wait. No schema or flag change.
## Inventory search empty state
Before merge, `main` was `8174cb99d1661b08e1f3c8275e6ce8cd8b3059ad`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the previous inventory empty state and Filter dialog. No schema or flag change.
## Invalid client invite links
Before merge, `main` was `8308873620da9408f82606ce8e524d936e854e1f`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the previous invite landing page. No schema or flag change.
## Your horses 30-day window
Before merge, `main` was `6358fc6a5baa844faad36c4c7f583b4b8a143a9c`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the previous Your horses last-run copy. No schema or flag change.
## Dashboard race data timeout
Before merge, `main` was `6358fc6a5baa844faad36c4c7f583b4b8a143a9c`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the previous dashboard loading state. No schema or flag change.

## Stripe fields test update

Before merge, `main` was `7550cdef4dcfb3fb450a3af8356abe6eb98d7700`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the previous test expectations. No app, schema, or flag change.

## Signed-in invoice Pay now
Before merge, `main` was `5fbe407295d58d02f1bd76c1f272e1056478124d`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the previous Pay now button. No schema or flag change.

## Stripe setup email required
Before merge, `main` was `5fbe407295d58d02f1bd76c1f272e1056478124d`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the optional email label. No schema or flag change.

## Redo payments setup
Before merge, `main` was `5fbe407295d58d02f1bd76c1f272e1056478124d`. After a squash-merge, `git revert -m 1 <squash-sha>` restores Settings without the redo banner. No schema or flag change.

## Stable load retry keeps the last barn
Added 2026-12-24 on top of main `5fbe407295d58d02f1bd76c1f272e1056478124d`. A failed stable list request keeps the last known barn in the sidebar and offers Try again. It does not claim the account has no stable. There is no frontend schema. To take it down, revert this pull request. Main before this update is `5fbe407295d58d02f1bd76c1f272e1056478124d`.

## Settings email, fees, and statement name
Before merge, `main` was `5fbe407295d58d02f1bd76c1f272e1056478124d`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the previous Settings form. No schema or flag change.

## Barn Office invoice list paging

Before merge, `main` was `7550cdef4dcfb3fb450a3af8356abe6eb98d7700`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the first-page-only invoice list. No schema or flag change.

## Barn Office payments, empty states, and header titles
Added 2026-12-24 on top of main `5fbe407295d58d02f1bd76c1f272e1056478124d`. Barn Office Settings names the real setup control, new invoices warn when clients cannot pay online, empty client and horse states link to the next step, Overview explains bank linking is off, Payouts uses Stripe setup wording, Barn office Back chips say Back, and Settings shows Stripe setup errors. There is no frontend schema. To take it down, revert this pull request. Main before this update is `5fbe407295d58d02f1bd76c1f272e1056478124d`.
## Guest bank payment on pay links
Before merge, `main` was `5fbe407295d58d02f1bd76c1f272e1056478124d`. After a squash-merge, `git revert -m 1 <squash-sha>` restores the previous guest pay-link fields. No schema or flag change.

## Horse profile FormFav entry after empty history

Added 2026-12-24 on top of main `1b6f572bffc961811ab427f807e7e826bba7b80d`. `/h/ff_…` loads FormFav `nextEntry` when stored history returns no upcoming race, and Race data shows Post time in track local time. Career figures stay `—` when FormFav has no verified starts. There is no frontend schema. To take it down, revert this pull request. Main before this update is `1b6f572bffc961811ab427f807e7e826bba7b80d`.

## Horse profile post time and missing career figures

Added 2026-12-24 on top of main `9eebddd041bd9773d9445d968ac6bc6704319a7f`. Community horse profiles show Post time as a clock time with a zone label, and they keep Starts / Record as `—` when career figures were not found. There is no frontend schema. To take it down, revert this pull request. Main before this update is `9eebddd041bd9773d9445d968ac6bc6704319a7f`.

## Horse profile hero layout

Added 2026-12-23 on top of main `1e22f71adfc004cbca4fbc8ecdaba7251fae6f61`. Community horse profiles keep the photo gallery beside the horse name at a 4:3 landscape frame. Sale catalog sits below that row, then career figures and In the money span the bottom of the hero card. A horse with no photo uses a compact initials panel. There is no frontend schema. To take it down, revert this pull request. Main before this update is `1e22f71adfc004cbca4fbc8ecdaba7251fae6f61`.

## Community horse profile for signed-in search and racing pages

Added 2026-12-23 on top of main `9c77c7c1519312649385145c5e80fb32f215e093`. Signed-in visitors opening `/h/…`, including `/h/ff_…`, and `/racing/horses/:id` can see the community frosted-glass horse profile. The change stays off unless `/api/features` sends `communityHorseProfile1223` as the exact string `"on"`, or `VITE_FLAG_COMMUNITY_HORSE_PROFILE_1223` is `"on"`. Signed-out `/h/…` keeps the public preview and join prompt. There is no frontend schema. To take it down, leave the flag off or revert this pull request. Main before this update is `9c77c7c1519312649385145c5e80fb32f215e093`.

## Frosted-glass look restored

Added 2026-12-23 on top of main `6c81bbe11f2b86fd06ca09aef0e9353fe8eb34a6`. The v0.42 flat white and dark-green redesign is rolled back to the pre-v0.42 frosted-glass appearance. Later marketplace, Feed cue, auction, and upcoming-entry search work stays. Bundled v0.42 bug fixes stay: capitals-only file renames, Google/passkey name checks, password Show and live rules, signed-out `/stables` styles, and the 320px public header. There is no frontend schema. To take it down, revert this pull request. Main before this update is `6c81bbe11f2b86fd06ca09aef0e9353fe8eb34a6`.

## Feed and share AI drafts keep the typed cue

Added 2026-12-23 on top of main `347bb405aae3fb2c42e829bbe4821b049c75ea5f`, then merged with main `d9c0caeb034afa8787c71ca0afd5ac0018c1474f`, `7ff1af806f8a4872e9c641c255432e6991bea905`, `1ca997191da44a1a0038420fd66626e6d72a7a59`, and `da34818b792557a97a34069367dabd412e30c375`. Feed **Draft update with Stayblz AI** and Share horse send the typed update or caption as `notes` on `POST /api/ai/listing`. Blank cues are omitted. Marketplace **1-Click Enhance with Stayblz AI** still sends the listing description as `notes`. There is no frontend schema. To take it down, revert this pull request. Main before this update is `da34818b792557a97a34069367dabd412e30c375`.

## Marketplace List a horse file-upload rows

Added 2026-12-23 on top of main `1ca997191da44a1a0038420fd66626e6d72a7a59`. The List a horse repository rows (registry papers, Coggins, PPE / vet report, X-rays, and scope report) use frosted-glass drop surfaces with a hidden native PDF picker, click-to-browse, drag-and-drop, the chosen filename, and Remove. There is no frontend schema. To take it down, revert this pull request. Main before this update is `1ca997191da44a1a0038420fd66626e6d72a7a59`. Work started from `fa9f67f48d22460aa5d4a1bb4c1a6492ab8c1bb3`.

## Horse page chart, header starts, and history loading

Added 2026-12-23 on top of main `d9c0caeb034afa8787c71ca0afd5ac0018c1474f`. Flagged `/h/ff_…` pages keep an open race chart across a history refetch, use the loaded race list for header Starts, and hide the career-history spinner once races are listed. Polling stops after 4 tries. The change stays off unless `/api/features` sends `horsePageHistory1223` or `VITE_FLAG_HORSE_PAGE_HISTORY_1223` is on. There is no frontend schema. To take it down, leave the flag off or revert this pull request. Main before this update is `d9c0caeb034afa8787c71ca0afd5ac0018c1474f`.

## Alert sheet push-first framing

Added 2026-12-23 on top of main `347bb405aae3fb2c42e829bbe4821b049c75ea5f`. The follow and entry alert sheet keeps push as the primary button and offers email as a smaller second choice. Horse names in that sheet stay exactly as stored. The change stays off unless `/api/features` sends `alertPromptPushFirst1223` or `VITE_FLAG_ALERT_PROMPT_PUSH_FIRST_1223` is on. Leave the flag off to keep the earlier sheet. There is no frontend schema. To take it down, leave the flag off or revert this pull request. Main before this update is `347bb405aae3fb2c42e829bbe4821b049c75ea5f`.

## Horse page sex, career history, spoken finishes, and in-app charts

Added 2026-12-23 on top of main `fa9f67f48d22460aa5d4a1bb4c1a6492ab8c1bb3`. `/h/ff_…` shows racing sex next to the name, loads full career history from the FormFav token, spells each finish, highlights wins, and opens Chart inside the app from backend #282 `finishOrder` and `chartPath`. The change stays off unless `/api/features` sends `horsePageHistory1223` or `VITE_FLAG_HORSE_PAGE_HISTORY_1223` is on. Leave the flag off to keep the earlier horse page. There is no frontend schema. To take it down, leave the flag off or revert this pull request. Main before this update is `fa9f67f48d22460aa5d4a1bb4c1a6492ab8c1bb3`.

## Marketplace browse card layout

Added 2026-12-23 on top of main `9be98a3836ee5ac4cbda3d6d6e0e7d90b18a0c7e`. `/marketplace` cards keep seller details, share, and owner actions on separate rows, show uncropped cover photos, and use glass filter lists. There is no frontend schema. To take it down, revert this pull request. Main before this update is `9be98a3836ee5ac4cbda3d6d6e0e7d90b18a0c7e`.

## Stayblz AI listing payload and Feed horse picker

Added 2026-12-23 on top of main `aa68598999a633e261e20510bf1ab79b40c4355a`. Marketplace **1-Click Enhance with Stayblz AI** sends the filled listing facts to `/api/ai/listing`. Feed **Draft update with Stayblz AI** sends the tagged horse facts and keeps the 35 second wait. The Feed horse picker list sits above the feed so a click can tag a horse. There is no frontend schema. To take it down, revert this pull request. Main before this update is `aa68598999a633e261e20510bf1ab79b40c4355a`.

## Marketplace crawler previews, default OG card, and gallery cover dedupe

Added 2026-12-23 on top of main `3568164753e17fd9ef31f2a3f1887489858f2294`. Social crawlers requesting `/marketplace/:id` receive the listing Open Graph document. The site-wide fallback card is `/images/og-default.png` (1200×630). Signed-out galleries keep one copy of a repeated cover photo. There is no frontend schema. To take it down, revert this pull request. Main before this update is `3568164753e17fd9ef31f2a3f1887489858f2294`.

## Marketplace listing gallery and asking price

Added 2026-12-23 on top of main `72eed67801b76a9cada16c941fd1fedb2850c6b2`. `/marketplace/:id` shows uncropped listing photos, the asking price for signed-out visitors, and a Marketplace back link. There is no frontend schema. To take it down, revert this pull request. Main before this update is `72eed67801b76a9cada16c941fd1fedb2850c6b2`.

## Auction sale page first paint

Added 2026-12-23 on top of main `127dc81b691c2fd6b1c6642c34498c4515ab8993`. `/auctions/:id` shows the sale header and the first hips page as soon as those two requests return. Later hip pages load two at a time. The full sales list is requested only if `sales/:id` fails. There is no frontend schema. To take it down, revert this pull request. Main before this update is `127dc81b691c2fd6b1c6642c34498c4515ab8993`.

## Marketplace catalog page and 1-click seller composer

Added 2026-12-23 on top of main `13afe1e5879c45ad4e515701ae705ed883771115`, then rebased onto main `317612f4124fcb3289fc621fcc3e89f5b4e5492a`. `/marketplace/:id` is a catalog page for signed-out and signed-in visitors. List a horse can pick a barn horse, prefill stored facts, and enhance the catalog description. Signed-out reads use `GET /api/public/marketplace/listings/:id`. There is no frontend schema. To take it down, revert this pull request. Main before this update is `317612f4124fcb3289fc621fcc3e89f5b4e5492a`.

## Horse profile sale catalog match card

Updated 2026-12-23. A horse profile Sale catalog card reads saved matches from `suggestions` on `GET /api/horses/:id/catalog-pages`, and confirm, dismiss, and unlink send the horse id. Exact matches no longer ask "Is this {name}?", possible matches use Link / Not this horse for the owner, and a linked hip shows a slate Linked badge. There is no frontend schema. To take it down, revert this pull request. Main before this update is `171a32e35544b5a898895f2582884473417e5486`.

## Stayblz AI writer timeout and full description fill

Updated 2026-12-23 on top of main `4740bef6cdd00c1fc2f00faeb48caa1e471788ea`. Feed and Share horse **Draft update with Stayblz AI** now abort after 35 seconds, show an inline error, and re-enable the button. Marketplace **Write description with Stayblz AI** fills the full `description` / `body` / `draft` text. There is no frontend schema. To take it down, revert this pull request. Main before this update is `4740bef6cdd00c1fc2f00faeb48caa1e471788ea`.

## My horses refresh and About length

Added 2026-12-23 on top of main `13afe1e5879c45ad4e515701ae705ed883771115`. Creating, editing, or removing a horse updates the My horses list and stats without a full reload. The Add Horse About field keeps a multi-sentence bio up to 4,000 characters. There is no frontend schema. To take it down, revert this pull request. Main before this update is `13afe1e5879c45ad4e515701ae705ed883771115`.

## Marketplace Facebook Share Pack

Added 2026-12-23, then merged with main `6eaeb45531f356248494473bdaa742025fc123f7`. `/marketplace/:id` is a public listing page. Signed-out Message seller, Save, and Make offer / Inquire go to `/login?returnTo=/marketplace/:id`. After a listing is published, and from Share to Facebook on a card or listing, sellers get a group-safe post, a 1200×1200 photo card, and a Facebook share link. `/share/marketplace/:id` is rewritten to `/api/share/marketplace/:id`. There is no frontend schema. To take it down, revert this pull request. Main before this update is `6eaeb45531f356248494473bdaa742025fc123f7`.

## Jockey Club discard confirmation and registration photo tiles

Added 2026-12-23 on top of main `3036dbffa17eab263be5c88a16adf131dd9a0c89`. Discarding a Jockey Club filing draft now shows the confirmation above the wizard, and confirming it clears both the local draft and the "In progress at the Jockey Club" banner. Registration photo tiles use hairline angle marks. There is no frontend schema. To take it down, revert this pull request. Main before this update is `3036dbffa17eab263be5c88a16adf131dd9a0c89`.

## Stayblz AI listing and update drafts

Added 2026-12-23 on top of main `7af9ad73b896c6e653b855646bf858808eb16c19`. Marketplace listings and Feed / Share horse posts can draft text with Stayblz AI in the form itself. The standalone Listing & Syndicate Writer entry points are removed. Drafts stay editable and are never published automatically. There is no frontend schema. To take it down, revert this pull request. Main before this update is `7af9ad73b896c6e653b855646bf858808eb16c19`.

## Horse editor AI Fill

Updated 2026-12-23. The Add Horse and edit header shows **AI Fill** only when `/api/features` sends `horseAiFill` true. A missing key hides the button. Leave the flag off to keep the earlier form. The lookup uses the existing `horse_web_lookup` Stayblz price and consent sheet. There is no frontend schema. To take it down, leave `horseAiFill` off or revert this pull request. Guided-sheet typing keeps focus in the active field, and the header button uses the shared Stayblz AI pill.

## Administration Accounts search and delete

Added 2026-12-22. `/administration` shows Accounts to admin and superadmin, with name or email search, Suspend / Restore, and a permanent Delete confirmation. There is no frontend schema. To take it down, revert this pull request.

## Analyze Hip paywall

Added 2026-12-22. The paywall stays off unless `/api/features` sends `hipAiPaywall` or `VITE_FLAG_HIP_AI_PAYWALL` is on. Leave the flag off to keep Analyze Hip open. Every user sees the same pack and monthly prices. There is no frontend schema.

## Gemini hip analysis panel

Added 2026-12-22. Analyze Hip with AI can show family sales, a short estimated-value range, confidence, and source links when `/api/features` sends `hipAnalysisGemini` or `VITE_FLAG_HIP_ANALYSIS_GEMINI` is on. Loading uses the Stayblz crest ring pill. Leave the flag off to keep the earlier five-section panel. There is no schema.

## Listing writer, public facts, and horse catalog search

Added 2026-12-21 on top of main `3f7dd19906bc7d34a001c4539e6d94ba603600a5`. Listing & Syndicate Writer shows highlights, public facts, Copy, and Not checked. A missing horse is no longer treated as a missing workflow. Horse owners can fill blank public facts. Horse catalog search sends breed. There is no schema. To take it down, revert this pull request. Main before this update is `3f7dd19906bc7d34a001c4539e6d94ba603600a5`.

## Stayblz Data Results archive

Added 2026-12-21 on top of main `0784d4cbd0984207ed7cc629e13344a31dd850de`. `/stayblz-data` has an Entries | Results switch. Entries keeps the Meetings list from main. Results lists every track for the latest days and opens a track chart. The stored archive view turns on only when `/api/features` sends `resultsArchive` true, which the API sets only if `FEATURE_RESULTS_ARCHIVE` is exactly `on`. A missing flag keeps Results on FormFav meetings. There is no schema. To take it down, revert this pull request. Main before this update is `0784d4cbd0984207ed7cc629e13344a31dd850de`.

## Stayblz Data 28-day entries and race cards

Added 2026-12-21 on top of main `54223439159aa44ef4064087c5d55d2f29d05e9d`. When `/api/features` sends `entriesAhead`, Meetings lists cards up to 28 days ahead and shows day pills. Search covers tracks, horses, jockeys, and trainers. Race and runner cards show conditions, the wager menu, and the extra runner facts when the payload has them. A missing `entriesAhead` flag keeps the earlier 7-day window. There is no schema. To take it down, revert this pull request. Main before this update is `54223439159aa44ef4064087c5d55d2f29d05e9d`.

## AI Race Briefing crest loading and section cards

Updated 2026-12-21 on the same pull request, after merging main `e54d12d50eac7be5a169e51b70ae62c9bd51c118`. Race Briefing loading uses the Stayblz crest, staged labels, and skeleton cards. Stored facts still appear first, with a compact crest pill while the full briefing finishes. The finished briefing shows Race overview, Pace setup, Projected order, Runners, Value angles, Bet structures, Watchouts, and Model track record as separate cards. There is no schema. To take it down, revert this pull request. Main before this update is `e54d12d50eac7be5a169e51b70ae62c9bd51c118`.

## AI Race Briefing finished view

Updated 2026-12-21 on the same pull request. The finished Race Briefing does not show the Not checked badge. Stored early speed and class rating appear when the payload has them. On a phone, the first finished view keeps the visible briefing cards above the bottom bar. Placeholder connection names stay off, Last 20 stops at twenty figures, and post time uses Mountain Time. There is no schema. To take it down, revert this pull request.

## AI Race Briefing loading heading and handoff

Updated 2026-12-21 on the same pull request. While the stored facts are showing, the heading is the race name and the Not checked badge stays off. The stored-facts line stays. When the full briefing arrives, the briefing heading stays in place. Desktop loading keeps the loading card below the sticky header. There is no schema. To take it down, revert this pull request.

## AI Race Briefing loading view on a phone

Updated 2026-12-21 on the same pull request. While Race Briefing is open on a phone, the usage summary is one line and the loading card is brought above the bottom bar. The loading card no longer says the wait may take a while. There is no schema. To take it down, revert this pull request. Main before this update is `5007bceea0ec374e07a1257b330803ee0485073e`.

## AI Race Briefing stored facts while the full briefing loads

Updated 2026-12-21 on the same pull request, after merging main `5007bceea0ec374e07a1257b330803ee0485073e`. Race Briefing first asks for the stored-facts view, shows those facts as soon as they arrive, and keeps a compact Stayblz AI animation visible until the full briefing replaces them. If that first call fails, the panel falls back to the waiting animation. There is no schema. To take it down, revert this pull request. Main before this update is `5007bceea0ec374e07a1257b330803ee0485073e`.

## AI Race Briefing readable copy and dates

Updated 2026-12-20 on the same pull request, still on top of main `9db2c52ec0c601f09863f2157b61c0caf8efa225`. Briefing sentences no longer say "on file". Dates show as Dec 1, 2026. Last starts are a readable line. A Breeding and family section that only repeats the runner card is left off. The sire row is labeled SIRE when no stud fee is stored. Records still print as text, each runner fact still shows once, and a stored-fact fallback is still shown as a briefing. There is no schema. To take it down, revert this pull request. Main before this update is `9db2c52ec0c601f09863f2157b61c0caf8efa225`.

## AI Race Briefing runner facts shown once

Updated 2026-12-20 on the same pull request, still on top of main `9db2c52ec0c601f09863f2157b61c0caf8efa225`. A runner card shows each stored fact once. A run-on finish string is displayed with middle dots. Ask Stayblz AI stays off `/ai` while Race Briefing is open, so it does not cover the card. Breeding & Family still opens to the stored family lines. Records still print as text, and a stored-fact fallback is still shown as a briefing. There is no schema. To take it down, revert this pull request. Main before this update is `9db2c52ec0c601f09863f2157b61c0caf8efa225`.

## AI Race Briefing stored facts and fallback

Updated 2026-12-20 on the same pull request, still on top of main `9db2c52ec0c601f09863f2157b61c0caf8efa225`. The briefing panel now shows stored runner facts, considerations, and the Pace setup, Horse history, Trainer and jockey, and Breeding and family sections when the payload has them. Records print as text. A stored-fact fallback is shown as a briefing. The header still shows the race number once. There is no schema. To take it down, revert this pull request. Main before this update is `9db2c52ec0c601f09863f2157b61c0caf8efa225`.

## AI Race Briefing header, waiting, and retry

Added 2026-12-20 on top of main `9db2c52ec0c601f09863f2157b61c0caf8efa225`. The Race Briefing context line shows the race number once, including when Virtual Stayblz or another entry point sends `Race 8` as the race name. While the briefing is running, the panel says it is writing the briefing. A timeout or empty answer keeps the failure on screen and offers Try again without starting a second request while one is still in flight. Breeding & Family uses a glass button instead of a native disclosure. There is no schema. To take it down, revert this pull request. Main before this update is `9db2c52ec0c601f09863f2157b61c0caf8efa225`.

## Claim Game hard filters, near misses, and phone layout

Added 2026-12-21 on top of main `f836bdb01b26d2b607245f6fb386a39a3d6d6687`. When Scout Rules are active, Claim Game shows only exact matches, a match count, removable rule chips, and a collapsed near-miss list. Phone cards use the full width, and card text plus footer links stay clear of Ask Stayblz AI. Why-claim prose starts with a capital letter and hides a `$0` sale. There is no schema. To take it down, revert this pull request. Main before this update is `f836bdb01b26d2b607245f6fb386a39a3d6d6687`.

## Claim Game track trainers

Added 2026-12-21 on top of main `320d76744aebcae838e3bdc8182ed2f403595b6a`. Claim Game pick cards and My Targets can show a collapsed Trainers at [track] (count) section with a chevron. Expanding it lists trainers stored for that track in a scrolling box. If no listed trainer has a stored contact, one line says contact info is not on file. Belmont Park links `https://www.nyra.com/belmont/`. Mahoning Valley links `https://www.pennentertainment.com/hollywood-mahoning/`. The section stays hidden unless `/api/features` sends `claimGameTrackTrainers` true, which the API sets only when `FEATURE_CLAIM_GAME_TRACK_TRAINERS` is exactly `on`. Signed-out visitors cannot read the trainer route. There is no schema. To take it down, turn that flag off or revert this pull request. Main before this update is `320d76744aebcae838e3bdc8182ed2f403595b6a`.

## Stayblz TV spacing, side panel, and Live now placeholder

Added 2026-12-20 on top of main `9db2c52ec0c601f09863f2157b61c0caf8efa225`, then merged with main `5007bceea0ec374e07a1257b330803ee0485073e`, main `d7fe84ada39fedcc5ba31c655223f319997bf8a3`, main `66b502eda26e79456edd4847aa6167cd019b3ed5`, and main `f0d584c244fb2d0344dd0d37fbf03a0827401eb8`. On `/tv`, the live side panel no longer repeats the stream title. It keeps channel and viewer count, and the switcher when more than one track is live. The live panel has no See Updates button. Today's card sits full width under the player and side panel, and it no longer repeats the stream title. The LIVE badge in the player bar uses the frosted teal-blue treatment. Live now cards use a branded poster when YouTube only offers the gray placeholder still. On a phone, notification and install notes sit in the page so they cannot cover Today's card, the whole page keeps a right gutter so Ask Stayblz AI stays clear of tabs, cards, and buttons, the player title wraps onto a second line, Replays filters wrap so Single races stays fully visible, Top tracks cards fit two-up with names intact, the Live / Replays / Workouts / Sales / Shows tabs start at Live and wrap so every tab stays fully visible, Live now track titles wrap instead of clipping, keep names such as Del Mar together, and break Los Alamitos Race Course without leaving one word alone, Replays channel badges wrap clear of the play button, preview date lines show YouTube in full, the phone search placeholder stays fully readable, the Replays intro sits on its own full-width line, and the player placeholder no longer repeats the stream title. The live side panel has no See Updates button. Off air and upcoming still keep that link. Cast to TV, Live now thumbnails, Live TV pills, Today's card runner dialogs, the fuller horse popup, the horse popup Close button, Claim Game scout-rule fixes, the Claim Game long claim-badge layout, and text alert settings from main stay in place. There is no schema. To take it down, revert this pull request. Main before this update is `f0d584c244fb2d0344dd0d37fbf03a0827401eb8`.

## Horse popup Close below the iPhone status bar

Added 2026-12-21 on top of main `d7fe84ada39fedcc5ba31c655223f319997bf8a3`. The race-data horse popup Close button is 44px, sits below the iPhone status bar, and stays reachable while the popup scrolls. Stayblz Data race and stats dialogs and Inventory horse details use the same Close control. Backdrop tap and Escape still close the popup. There is no schema and no feature flag. To take it down, revert this pull request. Main before this update is `d7fe84ada39fedcc5ba31c655223f319997bf8a3`.

## Claim Game long claim badge layout

Added 2026-12-21 on top of main `5007bceea0ec374e07a1257b330803ee0485073e`. A Claim Game pick card keeps the claim badge under the horse name, breeding, and pedigree at every width. A long optional-claiming label no longer squeezes those lines into a one-word column, and cards in a row stay the same height. When that badge wraps, `(OPTIONAL CLAIMING)` stays on the next line. The race line wraps on whole pieces and does not leave a `·` at the start or end of a line. My Scout Rules and the Stayblz TV horse popup from main stay in place. There is no schema. To take it down, revert this pull request. Main before this update is `5007bceea0ec374e07a1257b330803ee0485073e`.

## Horse popup race-history wrap

Added 2026-12-20 on top of `a7c0cdfed77fd0d57d0525694da73ce077df4fc3`. Race-history titles keep the race number with the word Race, and a trainer name stays together when it fits. Jockey names stay as stored. There is no schema. To take it down, revert this update. The previous popup commit is `a7c0cdfed77fd0d57d0525694da73ce077df4fc3`.

## Horse popup contrast, repeated facts, and empty horse-page states

Added 2026-12-20 on top of `c6f375d4a38f4cc6a670cedc247a8e5e862203cb`. The light horse popup is opaque, pedigree and connections are shown once, and the horse page hides empty stat boxes and the unsaved claiming-value chip. Race and distance phrases stay together on a phone. The signed-out horse-page footer wrap is unchanged from main. There is no schema. To take it down, revert this update. The previous popup commit is `c6f375d4a38f4cc6a670cedc247a8e5e862203cb`.

## Horse popup breed, pedigree, and race-status cleanup

Added 2026-12-20 on top of `6ad5ced1ba5bb8cb63a3c7be40cae96e317e77a3`. The race-data horse popup and `/h/ff_…` read breed from the race, show the same pedigree and US distance, and keep a finished race out of upcoming entries. Sale, sex, and empty-state wording is user-facing. A catalog page link appears only when search finds that horse. There is no schema. To take it down, revert this update. The previous popup commit is `6ad5ced1ba5bb8cb63a3c7be40cae96e317e77a3`.

## Richer race-data horse popup and consistent horse-page stats

Added 2026-12-20 on top of main `9db2c52ec0c601f09863f2157b61c0caf8efa225`. The FormFav horse dialog used on Stayblz TV Today's card, TV Horse finder, Entries & Results, dashboard, and Virtual Stayblz now shows race-card pedigree and connections first, then career figures, race history, entries, workouts when on file, claiming value, and sales from public Stayblz routes. Empty fields stay hidden. `/h/ff_…` header Starts, Wins, and Earnings use the same career record as Claim Game when that record is on file, and the log count matches the past races listed. Entered races stay under upcoming entries. Unreleased pedigree catalog pages stay off. There is no schema. To take it down, revert this pull request. Main before this update is `9db2c52ec0c601f09863f2157b61c0caf8efa225`.

## Stayblz TV Cast to TV and Live now thumbnails

Added 2026-12-20 on top of main `1a6657259875db75c176055a19b278f9666c9da0`, then merged with main `91cfa4247c041920f971ea42d8c8e28dc34278b6`, then brought up to main `e739d03e8503e95d272ff623cbd76eb94b0c2fe6`. The Stayblz TV player strip has a Cast to TV button beside the volume slider. A direct HLS stream uses AirPlay or Remote Playback when the browser offers them. A YouTube live stream or replay opens a frosted popover with Open in YouTube to Cast. Live now cards show the YouTube thumbnail when a video id is present, and a single live track card stays compact on a wide screen. Live TV pills use a frosted teal-blue tint, and on Entries track cards the pill sits under the track name so it stays clear of the post time. Expanded race rows keep Purse, Claim, and AI Briefing inside one card. On `/tv`, Today's card sits under the player. A runner name opens that horse, and if the FormFav lookup misses the card still shows breeding, jockey, trainer, and form. The card no longer links away to Entries & Results. Public horse past races, Virtual Stayblz entered-next horse detail, Hip Detail analysis, the structured AI Race Briefing view, and Claim Game My Scout Rules from main stay in place. There is no schema. To take it down, revert this pull request. Main before this update is `e739d03e8503e95d272ff623cbd76eb94b0c2fe6`.

## Public horse past races, career stats, and verified photos

Added 2026-12-20 on top of main `91cfa4247c041920f971ea42d8c8e28dc34278b6`, then merged with main `8229b614ebf2a37a282685c360609737289944bb`. `/h/ff_…` reads `GET /api/public/racing-horses/history?code=&name=` for past races, race replays, and race clips. Header Starts, Wins, and Earnings use career figures when the share window is empty, and show an em dash instead of `0 / 0`. A verified `photo` replaces the monogram, with a small credit mark. A missing history route still leaves the page usable. Virtual Stayblz entered-next horse detail, Hip Detail analysis, AI Race Briefing, and Claim Game My Scout Rules from main stay in place. There is no schema. To take it down, revert this pull request. Main before this update is `8229b614ebf2a37a282685c360609737289944bb`.

## Virtual Stayblz entered-next horse dossier

Added 2026-12-20 on top of main `1a6657259875db75c176055a19b278f9666c9da0`, then merged with main `91cfa4247c041920f971ea42d8c8e28dc34278b6`. Opening a tracked horse from `/my-racing?tab=virtual&horse=<id>` shows an Entered next card when that horse has an upcoming race entry. The card reads the same `GET /api/stayblz-data/formfav/race` payload as Entries & Results: race facts, the horse's entry, career snapshot, model rank and angle tags when they are on file, and the full field. Full Race Card opens the existing race dialog. AI Race Briefing uses the same race briefing flow. A horse with no upcoming entry keeps the current detail view. Missing odds, surface, earnings, and sales stay "Not on file" or off the card. Hip Detail analysis, Claim Game My Scout Rules, and the AI Race Briefing handicapping view from main stay in place. There is no schema. To take it down, revert this pull request. Main before this update is `91cfa4247c041920f971ea42d8c8e28dc34278b6`.

## Hip Detail analysis and catalog hero

Added 2026-12-20 on top of main `563561bcea7cebef7691d7b04c6aff3070aa5e39`, then brought up to main `9f4d4d2c3f606547f89ae23d0f6e53e29eaad1a6`. Hip Detail opens on a hero card with the hip, horse, pedigree, Star, Analyze Hip with AI, and Original PDF. Analyze posts `POST /api/ai/hip-analysis` with the hip facts and the catalog page text already read by pdf.js. If that route is missing, Stayblz AI falls back to `POST /api/ai/barn-copilot` with a prompt for the five bloodstock sections. The draft stays on Hip Detail. Sale Photos, the zoomable catalog page, and the full-sale catalog filters from main stay below. The Sale-Day Shortlist workbook stays off Auctions & Catalogs. Live Stayblz TV pills, Claim Game My Scout Rules, and the AI Race Briefing view from main stay in place. There is no schema. To take it down, revert this pull request. Main before this update is `9f4d4d2c3f606547f89ae23d0f6e53e29eaad1a6`. The branch started from `563561bcea7cebef7691d7b04c6aff3070aa5e39`.

## AI Race Briefing handicapping view

Added 2026-12-20 on top of main `18464935d0b84d77aec1b82d86d4e9b2cc780f89`, then merged with main `6804a63f61f671517fc369b6f9a3adf4984890c1`. The race-row sparkle and the Race Detail AI Race Briefing button still open the same Stayblz AI drawer. When the briefing response includes `raceOverview`, `projectedOrder`, `runners`, or `betStructures`, the drawer shows that structured card. Trainer and jockey win/ITM badges appear only when those stats are on file. Each runner card shows Breeding & Family from `runner.bloodstock` only when those fields are populated. An AI track-record strip appears only when `modelTrackRecord.gradedRaces` is greater than 0. Older `summary` / `sections` answers still render. The disclosure footer uses `response.disclosure`, or the entertainment-only fallback. Claim Game My Scout Rules, live Stayblz TV pills, and the Sale-Day Shortlist removal from main stay in place. There is no schema. To take it down, revert this pull request. Main before this update is `6804a63f61f671517fc369b6f9a3adf4984890c1`.

## Claim Game My Scout Rules

Added 2026-12-20 on top of main `18464935d0b84d77aec1b82d86d4e9b2cc780f89`, then merged with main `1a6657259875db75c176055a19b278f9666c9da0`. Claim Game Top 20 Picks gains a collapsible frosted My Scout Rules bar: sex, black-type, max starts, max claiming tag, and max age, with presets, Apply rules, and Reset. Rules save to `localStorage` and to `GET` / `PUT /api/claim-game/preferences` when that route exists. `GET /api/claim-game/picks` receives the active rule query params. Exact matches stay first; closest-match backfill fills the board when rules are strict, with an adjustment hint and closest-match pills. Client-side filtering keeps the board useful before the preferences backend lands. Live Stayblz TV pills, Today's card, the Sale-Day Shortlist removal, and sale catalog filters from main stay in place. There is no schema in this app. To take it down, revert this pull request. Main before this update is `1a6657259875db75c176055a19b278f9666c9da0`.

## Live on Stayblz TV indicators and Today's card

Added 2026-12-20 on top of main `eb700da8ee267419ced6261fc032917f621956db`. Overview, Entries & Results, and the Stayblz TV nav item show a live pill only when `GET /api/tv/status` reports that track on air. The pill opens `/tv` on that broadcast. While a track is live, `/tv` shows today's Entries & Results card when that meeting is on file. Sale catalog filters and the Auctions shortlist removal from main stay in place. There is no schema. To take it down, revert this pull request. Main before this update is `eb700da8ee267419ced6261fc032917f621956db`.

## Remove Sale-Day Shortlist from Auctions & Catalogs

Removed 2026-12-20 on top of main `18464935d0b84d77aec1b82d86d4e9b2cc780f89`. `/auctions` no longer shows the $49 Sale-Day Shortlist card, example preview table, Build button, or My Workbooks. A sale page no longer offers Build Full Shortlist. Sale catalogs, the Upcoming / Live / Past sale list, catalog hips, starring, full-sale filters, sort, and hip detail stay. Old workbook URLs return to `/auctions`. There is no schema. To take it down, revert this pull request. Main before this update is `18464935d0b84d77aec1b82d86d4e9b2cc780f89`.

## Sale catalog filters

Added 2026-12-20 on top of main `9fa168d78702e6062246d713a89c4245750ea109`, then merged with main `06fcf14c78b731fd724c17917c6a6ab00cd42225`. A sale catalog filters Sire, Dam, Broodmare Sire, Covering Sire, Consignor, Sex, Foaling Year, Session, and Sale Status across every hip in the sale, not just the current page. The hips route still caps `pageSize` at 200 and does not offer dedicated sire or dam facet queries, so the page loads the sale in 200-hip batches and keeps that index in memory. Search, sort, shortlist, and page size stay on the same catalog. Hip Detail Sale Photos, the zoomable catalog reader, the Overview column balance, and the Stayblz TV Horse finder Close button from main stay in place. There is no schema. To take it down, revert this pull request. Main before this update is `9fa168d78702e6062246d713a89c4245750ea109`.

## Stayblz TV Horse finder Close

Added 2026-12-20 on top of main `dacff7506b9f0b8c5ab7ebef32819dfb6c0b111a`. The Stayblz TV Horse finder has a 44px frosted Close button. Close and the search-bar × clear the query and dismiss the finder. A new search or a Did you mean pill replaces the previous Not found yet panel. On a phone, Ask Stayblz AI is compact on `/tv` and the finder leaves room beside it. There is no schema. To take it down, revert this pull request. Main before this update is `dacff7506b9f0b8c5ab7ebef32819dfb6c0b111a`.

## Overview column balance and Getting started

Added 2026-12-20 on top of main `9fa168d78702e6062246d713a89c4245750ea109`. Overview places Getting started first, as a full-width card, until the member dismisses it. On desktop the live stage cards sit in two even columns, so Stakes ahead, Claim Game, and the other Overview cards fill the space under Next stakes race. Phones and tablets keep one stacked column. There is no schema. To take it down, revert this pull request. Main before this update is `9fa168d78702e6062246d713a89c4245750ea109`.

## Hip catalog reader and Sale Photos

Added 2026-12-20 on top of main `9fa168d78702e6062246d713a89c4245750ea109`. Hip Detail draws the catalog page full-bleed on a phone, with zoom, pinch, and a fullscreen reader. Sale Photos appear above the catalog page only when the hip has photo or walking-video URLs. Sale catalog pagination and the slightly larger app text from that main stay in place. There is no schema. To take it down, revert this pull request. Main before this update is `9fa168d78702e6062246d713a89c4245750ea109`.

## Sale catalog pagination and slightly larger text

Added 2026-12-20 on top of main `e6a45b245f5e365c7d737bf1cd038383ce8653fb`. A sale catalog paginates hips at 10, 20, 50, or 1,000 per page, defaulting to 20 and remembering that choice. App text is slightly larger. The phone catalog sheet keeps its fitted type so the sold line stays above the tools bar. The hips API still caps `pageSize` at 200, so a 1,000-hip page is loaded in 200-row requests. There is no schema. To take it down, revert this pull request. Main before this update is `e6a45b245f5e365c7d737bf1cd038383ce8653fb`.

## Claim Game Top 20 watch, alert, and status

Added 2026-12-19 on top of main `97a982032a7a6b861c79a4ac0e2ae12bc9138425`. Watching a pick can be undone, My Targets has Remove, the alert switch reads `alertBeforePost` from the watchlist, and Targeting / Claimed / Passed PATCH the pick's value-row UUID. Dam black type is labeled as the dam's record. Claim Game Profile links omit `promptFollow=1`. On a phone, Ask Stayblz AI is a compact button and Claim Game leaves room above it. There is no schema. To take it down, revert this pull request. Main before this update is `97a982032a7a6b861c79a4ac0e2ae12bc9138425`.

## Stayblz AI form, labels, usage, and mare picker

Added 2026-12-19 on top of main `f9e3314d2f8818d4e4abdcfbdf127d48cbcfb370`. Stallion Match has optional Sire and Broodmare sire fields, keeps the last results in this tab, and lists each barn mare once without a Pending placeholder. Missing-info chips and usage history use plain-English labels. The usage meter keeps the reported run count after a workflow finishes. There is no schema. To take it down, revert this pull request. Main before this update is `f9e3314d2f8818d4e4abdcfbdf127d48cbcfb370`.

## Claim Game weekly picks

Added 2026-12-19 on top of main `a86b34a10d1cd9e14bf28d08260cc8cb3b5f5f14`. `/claim-game` shows the top 20 value picks of the week and a My Targets list. It asks `GET /api/claim-game/picks?limit=20`, and if that route is missing it ranks the top 20 from `GET /api/claim-game/board`. The old search, filters, price tiers, and load more are off this page. The claiming-value AI button stays off the board. There is no schema. To take it down, revert this pull request. Main before this update is `a86b34a10d1cd9e14bf28d08260cc8cb3b5f5f14`.

## Stayblz AI hub and one-tap drafts

Added 2026-12-19 on top of main `3e97adccd1b9cb433aa0379bd2754560bd9aa422`. `/ai` opens four barn tools. Consent reads `hasConsent` or `consented`. Stallion Match shows ranked cards. Note-to-Invoice shows each line price and can save a draft invoice without sending it. Paddock meeting-note placeholders and the Claim Game claiming-value AI button are gone. Race Briefing stays on the race page. There is no schema. To take it down, revert this pull request. Main before this update is `3e97adccd1b9cb433aa0379bd2754560bd9aa422`.

## Hip catalog page inside the hip popup

Added 2026-12-19 on top of main `be537f5248408557ec3f0eb857279eacc4794e40`. Hip Detail draws `/api/auction/hips/:id/catalog-page.pdf` on a canvas, on phones and desktop. Pinch and Expand open the same page. A missing page says Catalog page not on file yet. Open original PDF stays as a quiet fallback. There is no schema. To take it down, revert this pull request. Main before this update is `be537f5248408557ec3f0eb857279eacc4794e40`.

## Opaque sheet headers and Entries & Results retry

Added 2026-12-19 on top of main `889268f1a7e4694cf0752c231ba7b50087bbced9`. Hip, shortlist, Stayblz AI, and shared dialog headers stay opaque while the body scrolls, so text does not show through and taps do not land on hidden rows. Entries & Results waits up to 20 seconds for meetings, and Try again aborts the old request and starts a new one. There is no schema. To take it down, revert this pull request. Main before this update is `889268f1a7e4694cf0752c231ba7b50087bbced9`.

## Mobile modals, catalog PDFs, and Stayblz AI sheets

Added 2026-12-19 on top of main `054f8ed55746065674e61c603e0aa5d0b153f4e1`. Hip detail and sale catalog PDFs show a facts card and Open Catalog Page (PDF) instead of a blank frame on a phone. Hip and Stayblz AI sheets keep one header below the status bar, with Close clear of the title. Sale Hip Analyzer shows the sale name, a compact hip card, and Edit details. Opening a hip starts that workflow. There is no schema. To take it down, revert this pull request. Main before this update is `054f8ed55746065674e61c603e0aa5d0b153f4e1`.

## Simplified side menu and custom bottom bar

Added 2026-12-19 on top of main `feec19883fd130d041d438a3e1bcda2ccfa2f3d3`. The side menu is grouped into Racing, My barn & sales, Community, Account, and Admin. Virtual Stayblz, Stallions, Sale catalogs, Billing, Updates, and Help stay reachable. The phone bar keeps Menu in the fifth slot, and each account can pick the other four tabs. Those picks stay in this browser under the account id. The bar sits on the home-indicator inset. There is no schema. To take it down, revert this pull request. Main before this update is `feec19883fd130d041d438a3e1bcda2ccfa2f3d3`.

## P1 and P2 QA cleanup

Added 2026-12-19 on top of main `bbdcc5d0580317edb655f829dfd4a1c36d60d25f`. Race Briefing rows keep the date and race name on separate lines. My Racing shows the horse's breed. Dashboard activity rows are unique, the count matches the list, and stakes are not abbreviated as S. Stakes. Horse workouts stop on an honest empty state, scrape notes stay hidden, and repeated headings are gone. Nominations Shop cards name the track and year once. Stayblz Data copy says Stayblz Racing Data. `/notifications` opens notification settings. A saved race card uses a quiet timestamp note. Barn Copilot leads with guided barn workflows, keeps the drawer header below the status bar, and does not repeat its title. `/auctions` cards fill the phone width, Open sale is a glass button, the breed pill is slate, and Keeneland rows that differ only by In Person show once. A sale page lists cataloged horses above the contact card. Chat fills down to the bottom nav, and Ask Stayblz AI sits just above that nav. Dashboard My account uses the jump-nav number. Stayblz Data still says Thoroughbreds. Horse workouts stop after 8 seconds. Unnamed hips show year, color, and sex. Sex filters are sent with the hips request. There is no schema. To take it down, revert this pull request. Main before this update is `bbdcc5d0580317edb655f829dfd4a1c36d60d25f`.

## P0 QA fixes

Added 2026-12-19 on top of main `fce7472e473335f337e08d8cce3cfbedb2376113`. Claim Game and dashboard section 03 ask for a slim board page and still read the current full board. Scout notes read the summary from the brief, the value object, or the entry. `/claim-game` shows standouts and horses before the filter panel. `/status` says Service degraded when the page is showing errors or severe delay. A sale catalog with no hip rows shows one note, and the hips request uses the API's first page. The Google button uses an integer width. There is no schema. To take it down, revert this pull request. Main before this update is `fce7472e473335f337e08d8cce3cfbedb2376113`.

## Dashboard overview cleanup

Added 2026-12-19 on top of main `7fadccc785b98ef1e7ed482905ce0dc17c14bc41`. `/dashboard` opens on a live stage with the next race and profile-matched action. Getting started sits under that stage. Section order follows the member's racing roles. Empty sections stay honest. Paid prices stay off the dashboard. There is no schema. To take it down, revert this pull request. Main before this update is `7fadccc785b98ef1e7ed482905ce0dc17c14bc41`.

## Claim Game board cleanup

Added 2026-12-19 on top of main `934a63bc5b07a3cbe16acc57723fdd76cdbf2d80`. `/claim-game` opens on the Value Claimers standouts and board. The header says Stayblz, not Stayblz Pro. Search, price tier, value signals, track, and sort sit in one toolbar, and the other filters open from Filters. The target stallion field and the alert switches are gone. A report that is not published yet shows one note instead of empty dashes. There is no schema. To take it down, revert this pull request. Main before this update is `934a63bc5b07a3cbe16acc57723fdd76cdbf2d80`.

## Shop stakes show year and race information

Added 2026-12-19 on top of main `9b8269f06abd97d44d6c6b61ac6936f338d63ab9`. `/nominations?tab=shop` names each stake with its year, track, and grade, and lists purse, distance, trials, finals, eligibility, and the payment schedule from `GET /api/nominations/races`. Missing figures stay TBA. There is no schema. To take it down, revert this pull request. Main before this update is `9b8269f06abd97d44d6c6b61ac6936f338d63ab9`.

## Google sign-in content security policy

Added 2026-12-19 on top of main `fa80b8bd4dcc8a731a7bb7178e467b9e2acd9d9d`. The page policy allows Google Identity Services: `https://accounts.google.com/gsi/client` on scripts, `https://accounts.google.com/gsi/` on frames and connections, and `https://accounts.google.com/gsi/style` on styles. Cross-Origin-Opener-Policy is `same-origin-allow-popups` so the Google popup can answer. Profile photos stay inside Google's frame, so `img-src` is unchanged. There is no schema. To take it down, revert this pull request. Main before this update is `fa80b8bd4dcc8a731a7bb7178e467b9e2acd9d9d`.

## Sign-in reads the features flags

Added 2026-12-19 on top of main `83c19c9fe23e493a87a2aea9fe2258b11e85be6e`. Log in and sign up read `googleSignIn` and `passkeys` from `GET /api/features`. They do not call `GET /api/auth/providers`. A passkey signs in with `POST /api/auth/passkeys/login/options` and `POST /api/auth/passkeys/login/verify`. Google uses `GET /api/auth/google/config` and `POST /api/auth/google` with the ID token. There is no schema in this app. To take it down, revert this pull request. Main before this update is `83c19c9fe23e493a87a2aea9fe2258b11e85be6e`.

## Stored racing copy without an outage warning

Added 2026-12-18 on top of main `7897b9a00ec5c1b99fbfadfef4700bb862a047b9`. A saved racing answer that is not stale says when Stayblz stored it. A stale answer still says live FormFav is not available. There is no schema. To take it down, revert this pull request. Main before the branch is `7897b9a00ec5c1b99fbfadfef4700bb862a047b9`.

## Claim Game value on the horse and claiming-value AI

Added 2026-12-18 on top of main `163ac03b6215c605819d0f45829010acabe9f6a6`. `/h/:id` reads `GET /api/public/horses/:id/claim-value` and shows the saved pedigree, sex, black type, earnings, sales, and risk flags. A gelding reads GELDING — NO BREEDING FUTURE. A missing record stays pending. Claim Game names a horse `Name (Sire × Dam, by Dam Sire)`. The sparkle posts `POST /api/ai/claim-value` with `entryId` when it is a uuid, plus `horseId`, `horseName`, `raceDate`, and `trackName`. The profile reads `stored` and `unavailable`. A missing saved row is `stored: false`. The AI draft for a missing row is 404 `claim_value_not_stored`. Missing tables are 503 `claim_value_unavailable`. The draft is labeled Draft for review and Not checked. The contract is `docs/claim-value.md`. There is no schema in this app and no notification sending. To take it down, revert this pull request. Main before the branch is `163ac03b6215c605819d0f45829010acabe9f6a6`.

## Google sign-in and device passkeys

Added 2026-12-18 on top of main `e025b8fd43a17a67eecfaf3dad8ade548d80c2df`, then brought up to main `e5b20c074581e1bf5b841c78fcb9567705ed5d59`. Sign-in can offer Continue with Google and a device passkey (Face ID, fingerprint, or Windows Hello). Account → Security can add and remove a passkey. No face image is stored. The buttons stay hidden until `GET /api/auth/providers` says they are on. The contract is `docs/auth-providers.md`. There is no schema in this app. To take it down, revert this pull request. Main before this update is `e5b20c074581e1bf5b841c78fcb9567705ed5d59`.

## Compact race rows

Added 2026-12-18 on top of main `90d788914c696404c4b314ebf73df0feb0a3f805`. Runner rows on the race card are a short Equibase-style list with Stayblz colors, alternating shade, and clickable horse names. Morning line reads `mlOdds` / `ml_odds`. Race Briefing still sends the track, date, and race number already on the page. A saved or stale FormFav copy still shows when that copy was stored. There is no schema. To take it down, revert this pull request. Main before the branch is `90d788914c696404c4b314ebf73df0feb0a3f805`.

## Saved racing label

Added 2026-12-18 on top of main `e61b3dfdd67669eabf95c890c79176e2ea1ca59c`. Entries & Results, the race card, horse and people lists, racing horses, and the dashboard stay open when FormFav is off. A saved or stale answer says when that copy was stored. There is no schema. To take it down, revert this pull request. Main before this change, after the race briefing from the card, is `e61b3dfdd67669eabf95c890c79176e2ea1ca59c`.

## Race briefing from the card

Added 2026-12-18 on top of main `82a78b434946b22250c6d4b6c4dad4844e5397eb`. Race Briefing opened from a race, a horse, or Entries & Results sends the track, date, and race number already on that page. A horse name is sent only when that page shows one. The general Stayblz AI page, with no race in the address, lists published meetings instead of empty text fields. There is no schema in this app. To take it down, revert this pull request. Main before the branch is `82a78b434946b22250c6d4b6c4dad4844e5397eb`.

## Claim Game value board

Added 2026-12-18 on top of main `e025b8fd43a17a67eecfaf3dad8ade548d80c2df`. `/claim-game` reads optional value fields on the existing `/api/claim-game/board` response. Standouts, black type, earnings versus the tag, sale price versus the tag, breeding future, and risk flags show only when that response sends them. Geldings sit in a collapsed section at the bottom of each price tier. There is no schema in this app. To take it down, revert this pull request. Main before the branch is `e025b8fd43a17a67eecfaf3dad8ade548d80c2df`.

## Race card redesign

Added 2026-12-18 on top of main `09a3d526035d8bdae9922566ae9072561c611dd4`. The track race list and the race card use frosted rows and runner cards. Stayblz AI uses one sparkle mark. There is no schema. To take it down, revert this pull request. Main before the branch is `09a3d526035d8bdae9922566ae9072561c611dd4`.

## QA audit frontend

Added 2026-12-18 on top of main `46d45b954cc0aa108b07edff958c403bd46a4c86`. Workbook failures stay visible, Stayblz AI and Claim Game hide until their status says they are on, the public shell no longer downloads the signed-in layout, and the status speed check waits for a click. There is no schema. To take it down, revert this pull request. Main before the branch is `46d45b954cc0aa108b07edff958c403bd46a4c86`.

## Vercel asset rewrite

Added 2026-12-18 on top of main `8c2a1031caa721053e5de818e1e02bc8b905251e`. The SPA rewrite skips `/assets/` and `/fonts/` so those files are not served as `index.html` with a year-long immutable cache. `--stayblz-asset-rev` in `src/styles.css` forces a new hashed CSS file. There is no schema. To take it down, revert this pull request. Main before the branch is `8c2a1031caa721053e5de818e1e02bc8b905251e`.

## Stayblz AI

Added 2026-12-18 on top of main `3b2f7cf8e28274a51f7d998fd14c7830e869f450`. `/ai` is the Stayblz AI hub. The plan is `$19/month`, `100` included runs, then `$0.25` a run. Consent is `POST /api/ai/consent`. A `402` `PAYMENT_METHOD_REQUIRED` goes to `/billing/methods?returnTo=/ai`. `complimentary: true` skips the paywall and shows no dollar amounts. The sidebar, Ask Stayblz AI, and the surface buttons do not show the price. The price appears on `/ai` before access, and in the Copilot drawer when it is opened without access. Usage is shown only when `GET /api/ai/status` or `GET /api/ai/usage` sends it. The six tools post to `/api/ai/barn-copilot`, `/api/ai/sale-hip`, `/api/ai/stallion-match`, `/api/ai/race-briefing`, `/api/ai/note-to-invoice`, and `/api/ai/listing`. Drafts stay labeled Not checked. There is no schema in this app. To take it down, revert this pull request. Main before the branch is `3b2f7cf8e28274a51f7d998fd14c7830e869f450`.

## Claim Game value explainer

Added 2026-12-18 on top of main `3b2f7cf8e28274a51f7d998fd14c7830e869f450`. `/claim-game` shows a frosted What's Included explainer for the $99/month Stayblz subscription on the paywall and when the board is unavailable. A subscriber opens the same explainer with What's included. `complimentary: true` on `GET /api/claim-game/status` shows a Complimentary access pill and the dashboard, with no paywall. There is no schema in this app. To take it down, revert this pull request. Main before the branch is `3b2f7cf8e28274a51f7d998fd14c7830e869f450`.

## Getting Started activation sheets

Added 2026-12-17 on top of main `d61edf148aeaa4f713f3c8b15f2abe52385d766e`. The Share a horse or invite someone tile no longer links to `/dashboard` or opens another tab. Follow a horse, Turn on alerts, and Share & Invite open frosted sheets on `/dashboard`. Copy, text, native share, and a followed horse check the tile off in this browser. Events post to `POST /api/dashboard/growth/events` and a 404 is ignored. Alert switches save `PATCH /api/my-racing/preferences` (`entry_alerts`, `result_alerts`, `workout_alerts`) and `POST /api/notifications/settings` (`racing`, `community`, `horse_discovery`, plus the account switch). There is no flag and no schema in this app. To take it down, revert this pull request. Main before the branch is `d61edf148aeaa4f713f3c8b15f2abe52385d766e`.

Event body:

```json
{
  "event": "onboarding_strip_viewed | onboarding_step_clicked | onboarding_step_completed | onboarding_share_completed | onboarding_alerts_enabled | onboarding_horse_followed | onboarding_dismissed",
  "stepKey": "share_or_invite",
  "channel": "copy",
  "surface": "dashboard",
  "completedCount": 2
}
```

`stepKey` and `channel` are null when that event has neither. `surface` is `dashboard`. `completedCount` is how many checklist steps are done after the action.

## Claim Game

Added 2026-12-18 on top of main `c5733860b0a95ad09c8fc5b30c435da79ee65a7f`. `/claim-game` is the Claim Game scouting board and Danny's Claimers Report dashboard. The gate shows the Stayblz price at $99/month, records consent with `POST /api/claim-game/consent`, and sends a missing card to `/billing/methods?returnTo=/claim-game`. The board reads `/api/claim-game/board` and `/api/claim-game/reports`. Status and barn notes use `PATCH /api/claim-game/scout-briefs/:id`. Track in Virtual Stayblz uses `POST /api/my-racing/virtual`. There is no schema in this app. Horses and Danny's notes appear only when the API sends them. To take it down, revert this pull request. Main before the branch is `c5733860b0a95ad09c8fc5b30c435da79ee65a7f`.

## Entries & Results upcoming dates

Added 2026-12-17 on top of main `0fe67d6954b373bd942d2a9647c2fa5d8cd555a9`. `/stayblz-data` opens on today through the furthest day one meetings search can cover (the shorter of 7 days ahead and a 7-day span). From and To then show the first and last dates that actually came back. A chosen From or To, including one in the address, stays as chosen. All available clears it. Meetings sit under each date. To take this down, revert this pull request. Main before it is `0fe67d6954b373bd942d2a9647c2fa5d8cd555a9`.

## Share Horse sheet and Getting Started strip polish

Added 2026-12-17 on top of main `800561fcefd1d18040fda4817692e2c356e59260`. Fixes Share Horse modal desktop width and mobile 390px viewport fit, removes green label and duplicate title, adds copy link bar and glass Post to the Feed button, and compacts the dashboard Getting Started checklist into a slim frosted-glass strip above Overview. No backend or schema changes. To roll back, revert this pull request or deploy `800561fcefd1d18040fda4817692e2c356e59260`.

## Race purse and claiming price

Added 2026-12-17 on top of main `47a4abe4eed06a93cc1512486603160dc5dcb5fd`. Meeting rows, the race modal Form and Result tabs, and `/dashboard` show glass Purse and Claim pills when the API sends the amounts. A missing, blank, or zero purse is left off. There is no flag and no schema in this app. To take it down, revert this pull request. Main before the merge is `47a4abe4eed06a93cc1512486603160dc5dcb5fd`.

## Dashboard growth cards, referral sharing, and public horse previews

Added 2026-12-17 on top of main `d5b584c54f14a6b267e1cbcf7d804c61884c98d8`. `/dashboard` shows what changed since the last visit, a getting-started checklist, and Invite & Share. Those read `GET /api/dashboard/growth` and post to `/api/dashboard/visit` and `/api/dashboard/checklist/dismiss`. A missing route leaves the empty states and does not invent a joined count. Horse cards, dashboard rows, and every Virtual Stayblz card, including Race data, share `https://stayblz-app.com/h/<id>` with `ref` and utm. `/h/:id` is the public preview. Race-data ids start with `ff_`. Signup and sign-in keep `ref`, `utm_*`, and `returnTo`. Alert settings add Horse follow prompts (`horse_discovery`) and Your racing week (`weekly_racing_digest`). There is no flag and no schema in this app. To take it down, revert this pull request. Main before the merge is `d5b584c54f14a6b267e1cbcf7d804c61884c98d8`.

## Public auctions

`/auctions` opens with a Sale-Day Shortlist preview of sample rows, then Next up, Thoroughbred and Quarter Horse together, soonest first. A sale card opens that sale in Stayblz. The house website and catalog are quiet links on the sale page. Past auctions with horses or a results link follow. Filters are All, Thoroughbred, Quarter Horse, and Any date, Upcoming, Live, or Past. A sale page shows the house website, phone, and email when the API sends them. There is no flag and no schema in this app. To take the screen down, revert this pull request.

## Barn office dashboard

`/workspace/billing` opens the books: period pills, cash, profit, collected, and open invoices, plus who has paid and linked bank accounts. It reads the existing billing and bank routes. There is no new table. To take the dashboard down, revert this pull request. Invoices, clients, and Bank & profitability stay.

## Bank linking

Bank & profitability appears on Barn office only when `GET /api/features` sends `bankLink: true`. A missing key hides the section and `/workspace/billing/bank` falls through to the rest of billing. Link stays off until the owner checks the bank-connection consent. That box starts unchecked. The Privacy Policy link opens `/privacy`. Refresh, unlink, categories, and the CSV download call `/api/workspace/billing/bank`. The Category and Horse lists portal onto the page so they stay above the Profitability cards. The access token never reaches this app. There is no schema here. To take the screen down, turn `FEATURE_BANK_LINK` off on the API or revert this pull request. To put the lists back inside the Transactions card, revert the SB-040 leftover pull request.

## Stable switcher

The Stable workspace section lists every stable returned by `GET /api/workspaces` and stores the choice in this browser at `stayblz.stable.<user id>`. The menu is drawn on the page, outside the scrolling sidebar, so a tap can reach another barn. One stable shows "Create or join a stable", which opens `/stables`. There is no flag and no schema. To take it down, revert this pull request.

## Sale catalog Quarter Horse line

While `qhCatalogs` is off, Sale catalogs says those pages are not turned on yet and still links the sale company. To take this down, revert this pull request.

## Mail my nomination

The race page shows Mail it for me only when `GET /api/features` sends `nominationMail: true`. A missing key, or any other value, hides the button and `/nominations/mail/:id` is not found. The owner opens the sheet themselves. Nothing is pre-selected. To take it down, turn the API flag off or revert this pull request. The frontend writes no schema.

## Nominations hub

`/nominations` is one hub with Shop, My nominations, Calendar, and Reminders (`tab` on the URL). Shop is the default when the member has no nomination. My nominations is the default once any horse is nominated or paid. `view=stakes` still opens Shop. `window=week` opens My nominations on Due soon, `window=unpaid` opens Unpaid, and `window=month` opens Calendar. Reminder lead times and channels for 2 days and day-of are stored in this browser at `stayblz.nominations.reminder-ui`. The account reminder route still stores 14, 7, and 1. No schema. Revert this pull request to restore the old schedule pills.

## Stakes directory

Shop is the stakes directory. Quarter Horse and Thoroughbred lists stay separate. The last breed is `stayblz.nominations.breed` in this browser and `breed` on the URL. Track and race photos live in `public/nominations/tracks` and `src/nominations/trackMedia.ts`. Set `hidden: true` on a row to drop that picture without deleting the file. There is no schema. To take the directory down, revert this pull request.

## Track photo upload

Change photo appears on a track page only when the signed-in person is acting as an admin and `GET /api/features` sends `trackPhotoUpload: true`. A missing key, or any other value, hides the button. The sheet takes a JPG, PNG, or WebP up to 10 MB, plus an optional credit and an optional https source link. The credit mark shows only when a credit is set. Remove override returns the page to the seed photo, or the pastel panel when the seed has none. The image is loaded from this site (`/api/nominations/tracks/:id/photo`), so `img-src 'self'` already allows it. The public Storage host stays in `img-src` for stallion roster photos. To take the button down, turn the API flag off or revert this pull request. The frontend writes no schema. The table and the flag workflow are in the API repo's `docs/rollback.md` (`FEATURE_TRACK_PHOTO_UPLOAD`, migration `202612250006_track_photo_overrides`).

## Nominations track directory

`GET /api/features` reports `nominationsHub`. The Tracks tab and `/nominations/tracks/:id` stay hidden unless that value is true, or `FEATURE_NOMINATIONS_HUB` is exactly `on`. The API sets `nominationsHub` only when its own `FEATURE_NOMINATIONS_HUB` is exactly `on`. The Shop, My nominations, Calendar, and Reminders tabs stay as they are.

The directory reads `GET /api/nominations/tracks?q=` and the track page reads `GET /api/nominations/tracks/:id`. A null link, phone, city, state, surface, bookkeeper, or Wikipedia source is left off the page. A null photo, a photo with `takedown: true`, or a file that does not load is pastel initials inside the banner. File photos are Commons `Special:FilePath` links. With `?width=960` the browser is sent to `thumb.wikimedia.org`. Flickr stays on `live.staticflickr.com`. `img-src` allows those hosts, including `https://thumb.wikimedia.org`. A host left out of that list never paints, and the page shows the pastel initials. A `social_embed` leaves that banner on initials and shows the track's own official post in a card after Contacts (X's widgets.js, at most 360px wide). If the embed does not load, the card is removed. The image is not copied onto Stayblz. Set `takedown: true` on that photo to drop the card. The content security policy allows `platform.twitter.com` and `syndication.twitter.com` for that embed only. The credit and licence render only when the payload sends them, and the licence line links to `creditUrl`. To take the directory down, set the flag off or revert this pull request. No schema.

## Nomination search and verify all

Member race search on `/nominations` follows the nominations calendar flag. It calls `GET /api/nominations/filters` and `GET /api/nominations/races` with `q`, `state`, and `track`. A missing filters route leaves the search box in place and shows no state chips.

`nominationsBulkVerify` stays off until `/api/features` sets it to true or `on` (or `NOMINATIONS_BULK_VERIFY` to true or `on`). A missing key hides Verify all on `/admin/nominations`. While it is on, the page reads draft counts and runs `POST /api/admin/nominations/verify-bulk` with `dryRun: true` before one confirm (`dryRun: false`, `scope: "all_drafts"`). Undo calls `POST /api/admin/nominations/unverify-bulk` for that same scope. Turn the flag off and Verify all disappears. The frontend writes no schema. To remove the search and the verify-all screen, revert this pull request. The backend flag and its tables are described in the API repo's `docs/rollback.md` (`NOMINATIONS_BULK_VERIFY`, migration `202612230001_nomination_bulk_search`).

## Endless loaders

Overview, Feeds, Sale catalogs, Stallions, Billing, Auctions, and the Stayblz Data meetings list give a data request about 8 seconds. After that, or after a busy server, the screen keeps the last answer it had and shows Try again. A missing `/api/features` key stays off, including `aiMarkings`. The v0.38 update does not say Quarter Horse catalog pages are on while `qhCatalogs` is off. To take this down, revert this pull request.

## Nomination documents and reminders

A schedule row may list `eligibleHorses` and leave `horseId` empty. Copies and reminders are loaded once for each horse id. An empty id is not put in the path. Race paperwork stays on `GET /api/nominations/races/:raceId/documents`. To take this down, revert this pull request.

## Horse page facts

The race-data line uses the horse's breed. A Quarter Horse linked under the gallops list reads Quarter Horses, and the link picker searches that list with the Quarter Horse label. A Thoroughbred still reads Thoroughbreds. Harness stays Harness. The earnings headline is `horse.stats.earningsCents`. Rows marked `earningsSummary`, and titles such as Life Time Earnings, stay out of the performance table. Those titles render as a horse update, not a DNF race card. To take this down, revert this pull request. No schema and no feature flag.

## Catalog page

The catalog sheet reads `status` from `GET /api/catalog-hips/:id/page` (`{ state, page, charged, blackTypeNote? }`) and from `GET /api/catalog/built` (`{ built }`).

- `ok`: the classic sheet. Each section prints `asOfLabel` and `source.from` (linked to `source.sourceUrl`) under its heading. The Sources list stays. That provenance is part of the sheet, including print.
- `emphasis-unknown`: plain text, no bold. `page.note` sits near the top (`Black type not verified, see official catalog.` when the font weight was not read) with a link to the official catalog.
- `blocked`: no pedigree and no partial family. The note says why, and the official catalog links are the action. `blockedReason` is `conflict`, `undated`, or `shifted-index`.

Catalog screens stay hidden unless `/api/features` sets both `catalogLookup` and `catalogAnyHorse` to true. That sentence is only for a real off answer. While the features request is still going, the page says it is finding the catalog. If that request fails, the page offers Try again. `qhCatalogs` stays off unless it is true or `on` (or `FEATURE_QH_CATALOGS`). Off, an empty search says Quarter Horse catalog pages aren't available and still links the sale company's site. A Quarter Horse with no Stayblz page does the same. Several search hits open a Pick the right horse step, and each card names the breed.

To pull the catalog UI back, set `FEATURE_CATALOG_LOOKUP` or `FEATURE_CATALOG_ANY_HORSE` off on the API and reload it so `/api/features` returns false for one of them. The screens hide. Revert the catalog pull request to remove the three states. Nothing is deleted.

## Saddle towels

Program numbers use pastel saddle-cloth badges (`SaddleTowel`, tokens `--gx-towel-1` through `--gx-towel-20`). This is visual only. To take it down, revert this pull request. No schema and no feature flag.

## Stable inventory cards

`stableInventoryCards` stays off until `/api/features` sets it to true or `on` (or `FEATURE_STABLE_INVENTORY_CARDS` to true or `on`). A missing key keeps the inventory table and the native stable picker. Turn the flag off and the Horse records page returns to the table, and a horse opened from inventory keeps the earlier profile. The card grid, glass filters, glass stable picker, and the stable summary on the horse page are the pieces this flag changes. No schema is written. To remove the cards, revert this pull request. The backend flag to add, when one exists, is `FEATURE_STABLE_INVENTORY_CARDS`.



## Stayblz TV

`/tv` leads with the live player, then Live, Replays, Workouts, Sales, and Shows. Alert bells follow `tvAlerts`. The alerts API is called only when `/api/features` sets `tvAlerts` to true. A missing key keeps the button and stores the choice on this device. Set `tvAlerts` to false and the bells stay off. Workout rows still follow `workoutVideos`. Replays load from `GET /api/tv/youtube`. The picture is YouTube's player. To take the redesign down, revert this pull request. This change does not write a schema.

## Workout videos

`FEATURE_WORKOUT_VIDEOS` defaults on. A missing `workoutVideos` key stays on. Set it to `off` in `/api/features` and Stayblz TV hides the workout rows. The horse profile hides its Workouts section. Empty rows are hidden, including Your horses when there is no match. Replays use `GET /api/tv/youtube`. Nothing is embedded except the standard YouTube player, and Stayblz does not draw on top of that player.

## Workout horse page

`workoutHorseIndex` missing stays on. Set it to false in `/api/features` and `/workout-horses/:id` is not found. The page reads `GET /api/workout-horses/:id`. Follow and confirm use that same API. A clip on Stayblz TV opens this page when the clip has an index id. To remove the page, revert this pull request.

## Stallion breeding report

`FEATURE_STALLION_BREEDING_REPORT` defaults on. Set it to `off` and restart the API so `/api/features` returns `stallionBreedingReport: false` and the breeding-report routes answer 404. The stallion page then hides the Breeding report card, the request-access form, and the staff decision form. A missing key stays on. Stayblz does not submit the report.

## Filing wizard

`FEATURE_FILING_WIZARD` defaults on. A missing `filingWizard` key stays on. Set it to `off` in `/api/features` and the horse's Documents section keeps the current form list. Signature images stay on the device and are drawn only onto the owner's PDF in the browser. Digital signing stays off unless AQHA has said that form accepts an electronic signature. The wizard does not submit anything to AQHA or The Jockey Club. Interactive Registration opens in a browser window. It is not embedded: Log In is on auth.equineline.com, which sends `X-Frame-Options: DENY`. Jockey Club questions open the owner's own email to inquiries@jockeyclub.com. Replies show up only if they are forwarded to the horse's `reg-<token>@stayblz-app.com` inbox from `GET /api/my-horses/:id/registry-inbox`.

## Registry document center

`FEATURE_REGISTRY_DOCUMENT_CENTER` defaults on. Set it to `off` and restart the API so `/api/features` returns `registryDocumentCenter: false` and the document routes answer 404. The horse profile then hides Registry forms and the private document vault. A missing key stays on. No registry filing is sent, and Stayblz does not mark a form verified.

## Inventory trainer details

`/inventory/:id` shows the barn's trainer record: identity, client, care, health, training, and private notes. Private notes are not emailed. The chip row and the status choices are buttons. Blank sections say to add the details, and they stay off the fact list until something is saved.

To roll back, deploy the previous website. The horse list and the old profile return. Notes already saved stay in the API's inventory JSON.

## Texting

Texting stays hidden unless `GET /api/features` sends `sms: true`. The API sends that only when `FEATURE_SMS` is exactly `on`. The barn office then shows the texting number, or that none is assigned, and the Stayblz per-segment price. Account → Notifications then shows Text message: a mobile number, the consent line, and an on/off switch. Racing alert settings say those alerts can also arrive by text. Turning the flag off hides those controls. Saved messages and member numbers stay in the API database. The member text-alert routes are in `docs/sms-alerts.md`. This website never sends a text from the settings page.

## Collections assistant

Collections is a chip on Invoices. It stays hidden unless `GET /api/features` sends `aiCollections: true`. The API sends that only when `FEATURE_AI_COLLECTIONS` is exactly `on`. Turning the flag off and reloading hides the chip. Notes already saved stay in the API database and are not deleted from the website.

## Mating check: mares from inventory

`FEATURE_MATING_MARE_INVENTORY` defaults on. Set it to `off` and restart the API so `/api/features` returns `matingMareInventory: false`. The mating check then hides the inventory picker and keeps the typed-in mare form (and the saved My mares list, when the owner has one). No horse records are written from this screen.

## Facebook share card

`/api/og/post/:id/:imageId` stays on the edge runtime and serves a 1200×630 JPEG. The Vercel CDN keeps that response for a year (`Cache-Control`, `CDN-Cache-Control`, `Vercel-CDN-Cache-Control` with `s-maxage`). The preview tags on `/p/:id` use `image/jpeg`, width, height, and `og:image:secure_url`.

To serve the previous PNG without reverting code, set `STAYBLZ_OG_JPEG=0` on the Vercel project and redeploy. The tags follow that flag. The composer also requests the card as soon as a post with a photo is saved (and again if a saved post comes back with a different photo). That request is skipped when a build sets `VITE_STAYBLZ_OG_JPEG` to `0`, `false`, or `off`. It is on when that variable is unset.

To remove the change, revert this pull request. The card address stays `/api/og/post/:id/:imageId`.

This frontend has no Supabase or Vercel Blob credentials (see `.env.example`), so the JPEG is not written to a file bucket. The CDN copy is the cache. There is no Facebook app id in the repo, so `fb:app_id` is not set.

# Barn texting server flag

Before this change, main was 921c0d5e. After a squash-merge, git revert <squash-sha> restores the Vite switch for barn texting. Texting then turns on only when `/api/features` sends `smsSelfServeNumbers: true`. ACH stays the default payment method. No frontend schema.

Rollback SHA: 921c0d5eac92191f5d531c75c0386c536bd6b5bf.
