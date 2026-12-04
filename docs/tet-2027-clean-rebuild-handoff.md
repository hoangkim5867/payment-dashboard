# Payment — Tết Đinh Mùi 2027: clean rebuild specification
Updated 2026-12-04. User rejects P01–P10; do not patch or promote them as a new design.

## Live source and reset
- Production domain: https://cscecmep-payment.vercel.app/payment.html
- Verified Vercel project cscec-mep-payment, deployment dpl_2DaBvvnVt8dq4ytExppqXXRxySTw, READY, commit 73e18d6a6facdb71a3b0448f8778ff118256fca6, branch feature/payment-ipc-bulk-admin-20261126 (PR #218).
- Recheck alias, deployment and GitHub head before any subsequent edits. Never assume main, never use an old demo source.
- Clean working branch: rebuild/tet-clean-baseline-20261204. Seasonal CSS contents reset and seasonal module is a no-op retaining its public API. This branch is deliberately not deployed to production; do not deploy its blank state.
- The previous month-select no-rebuild-on-unchanged-options fix must be preserved. Payment business logic and all previous Contract Master fixes must remain intact.
- Only replace seasonal files, keep shared CSS and Noel/game untouched. Audit unused old Tết-specific assets and references before removing them. Do not delete any assets referenced by non-Tết functionality. One seasonal stylesheet, one loader/cache key; no legacy Tết CSS appended or active.

## Design source of truth
Two supplied original 1672x941 PNG mockups:
1. Phú Quý: red/gold luxurious, warm cream, dimensional sheep with red cape, flowering branches, gold waves.
2. Cừu Handmade: red gingham, stitched cream/pastel appliqué, white and pink sheep, stars, flowers, gifts, tape.
Use the original mockups for composition, character placement, visual style and fine details. Use the working Noel page ONLY as a reference for efficient use of space and compact controls; do not copy Noel's design, decoration, grid or exact dimensions blindly. No P10 repetitive radial-gradient strip, tiny sheep, generic imitation waves, blurred/full-page screenshots or screenshot-shaped labels. No replacing the source artwork with low-quality generic motifs.

## Layout and assets
- Real live DOM and data; do not render screenshots of a table or fake numbers.
- Create individual high-resolution artwork with clean alpha edges: header background/trim, central title, sheep, branches, flowers, waves, stars, gifts, textile trim, footer art and KPI art. Work from the supplied designs. Original PNG is limited to 1672x941; enlarging a small crop is not new detail. If a higher-resolution source is unavailable, disclose it; prepare or recreate high-quality separable artwork rather than stretching the original.
- Header: crisp native proportions; no distortion or clipping, no blank white strip, no overlap of branding, seasonal title and right controls. Preserve functional company logo, title, language, preview switch, user menu. Different artwork for both themes. Handle Vietnamese, Chinese and English without duplicate baked text.
- KPI: visual hierarchy and colors from each mockup; compact relative to original (roughly 40% smaller requested), content-responsive width and padding, enough room for large real VND amounts. Sheep/art visually meaningful, not a tiny blurry crop in a corner. Border, stitch, pattern and decoration integrated, no opaque rectangle, stray outline or mismatched backdrop. Compact does not mean microscopic or identical to Noel.
- Project tabs, actions, filters, month select and status badges: coordinated typography, compact, flexible, real controls; do not forcibly relocate the month control or change options on focus. No flicker, disappearing picker, shifting widths.
- Data table: full usable width, no decorative side gutter, preserve frozen columns/headers, hover, range selection, horizontal scrollbar, edit controls, column visibility and sizing.
- Footer: visually follows both original compositions, including full-width flowing artwork and sheep at meaningful scale; no horizontal stretch, repeated broken wave pattern, visible pasted box, artificial blank gap, or art covering table rows. Solid/continuous background under art. Total/count labels are real CSS/DOM controls with width determined by text and appropriate padding, not baked empty boxes or absolute percentage offsets. Right totals grouped neatly, do not put 'Thực trả' at the far opposite end of an overly long bar. Keep existing fixed scrollbar usable, preserve selected range/amount display. Reserve only the real footer height; avoid duplicate footer elements and translateY hacks.
- Hide the actual #paymentNoelTreePreview shadow host when Tết is active, restore when leaving. Do not delete tree data or game. Only one seasonal theme active. Admin preview only; no automatic Tết rollout to Staff before user approves.
- No incremental Firebase reads/writes, listeners, Google API calls, paid services, or changes to permissions.

## Acceptance checklist before release
- Review BOTH themes side by side with the original mockups; every area, not only user-marked screenshots.
- Render realistic synthetic rows and values 0, 500000001, 1500000000, 55680860886; 0/1/2/11/138 rows; short and long labels; selected ranges; horizontal scroll. Check widths 1920, 1600, 1366, 1024 and 390. Use browser screenshots and inspect the actual images, not just syntax/static checks. Verify UI opens/closes correctly on month dropdown, theme changes, resize, reload, and language changes.
- Confirm no table overlays, no footer gaps, no overflow/cropping on controls, no duplicate Tết styles or references, no Noel host while Tết enabled, and normal Noel restored on exit. Check exact diff from live and ensure unrelated features unchanged.
- Authenticated QA with production-like real data when authorized; never fabricate authenticated QA or claim visual parity from build READY. If blocked, report exactly what was checked and what remains. Do not push yet another unsatisfactory draft merely because it builds. Once QA is satisfactory, merge to VERIFIED production branch, confirm Vercel READY + main alias commit, and give main Payment link, not Admin TEST.
- Do not deploy reset branch or empty theme. Keep rollback commit/alias documented.

## Conversation handoff
At natural milestones, update this handoff and provide a copyable summary containing live alias/commit, working branch and head, PR, exact files changed, design sources, completed work, known problems, tests actually run and next action. ChatGPT cannot predict the exact conversation cutoff or automatically open a new chat; user can attach the reference package and paste the handoff into the next conversation. Never ask the user to repeat known requirements or re-diagnose each visual error.


## Checkpoint — offline rebuild attempt, 2026-12-04
- Reverified production alias cscecmep-payment.vercel.app -> dpl_2DaBvvnVt8dq4ytExppqXXRxySTw, READY, target production, Git SHA 73e18d6a6facdb71a3b0448f8778ff118256fca6, branch feature/payment-ipc-bulk-admin-20261126. Compare reset vs live before checkpoint: ahead 3, behind 0; only handoff document, reset CSS, no-op module changed.
- Read actual live payment.html and integration module. Native buildDataFirstLayout constructs four summary cards and one filter panel containing the existing month select; preserve existing nodes and stable option update. Existing total bar #paymentLiveTotalBar is fixed above 18px scrollbar. Keep existing table events/selection, language, Admin preview lifecycle, and Noel restore. The existing import has p10 cache key; must change it in the final integrated release only.
- Created a local, non-integrated, synthetic-data fixture using actual selector names, one clean stylesheet, source-native isolated artwork crops and new vector trims. Source PNGs both 1672x941. Native crops are NOT newly generated HD assets. No screenshots of real data or bank accounts embedded in draft.
- Ran Chromium in-memory fixture (local URL navigation blocked in environment), 200 combinations (2 themes x 5 widths x 5 row counts x 4 values), no detected page overflow, footer overflow, KPI clipping or row-count mismatch in those checks. Fixture-only select month, language, reset and toggle sanity checks ran. Not actual authenticated Payment; no business-logic QA, live dropdown stability, real Noel shadow host or real selection/scroll QA claimed.
- Visual QA FAIL: header artwork not clean enough, KPI composition not close enough to five-card reference and characters too small, Handmade cutout face/background artifacts and insufficient decorative detail, generic trim not faithful to source. Must improve artwork and layout, not promote this draft. No active theme changes pushed; no PR, no merge or Vercel deployment from this attempt. CSS and module remain clean reset/no-op. Do not use local draft as accepted design.
- Local draft package Tet2027-offline-QA-draft.zip is provided in chat for reproducibility, not a production build. Next: recreate clean high-resolution layered artwork, implement design using current actual layout, run full real-page QA + screenshot review; refresh live alias and compare again before any integration/release. No Firebase/Google API access or data mutations performed.
