# Physics Evolved handoff

## UI reference and licensing guardrails (2026-12-07)
- User supplied a 51-second recording of their Kittens Physics mobile app. Behavioral reference only: persistent resource/navigation sidebar and bottom message log; single-column actions with inline details; counts in parentheses; cost and effect sections; completed technology toggle; dedicated full-width Research (optional), settings and import/export screens; main menu replaces right content without hiding sidebar; destructive actions require explicit confirmation.
- Implement using Evolve's own actions, state and theme system. Independently author the presentation, wording, icons and styles. Do not copy Kittens Game's restricted code, assets, strings, or decompiled implementation into this public repo. Treat prior physics additions as candidates for migration only after checking authorship, dependencies and applicable rights; otherwise reimplement against Evolve. Retain the Evolve MPL-2.0 notices, corresponding modified source and third-party notices. The recording is a functional reference, not a license grant.
- Current priorities: validate Alpha 6 inline action panels and count placement; resource detail expansion; accurate affordability indicators using Evolve costs; contextual menu and settings/save screens. Preserve existing native Evolve technology progression, and keep the physics Research entry hidden until an investigation is available. Do not implement physics content yet.

## Roadmap after Alpha 8 device review
- Alpha 9 functional reliability; Alpha 10 resource/building layout; Alpha 11 navigation/header/log polish; Alpha 12 advanced technology/civilization/crafting/queue and persistence testing. Proceed to MathLive and independently authored physics investigations only after reliability acceptance.
## Build reporting
- After every successful build, provide the signed APK link, test results, user verification actions, next step and updated roadmap progress bars. Percentages are estimates, not measured coverage; distinguish CI and device validation.

## Alpha 9
- Root cause candidate for frozen resource numbers: Alpha 7 assigned count.textContent, removing the original Vue-managed text node. Immediate repaint now edits that text node in place; periodic visible-resource reconciliation reads authoritative amounts. Native simulation speed unchanged. Passive production and menu-production regression tests added, along with text-node identity check.
- Disable upstream main tab animation (secondary tabs unchanged); workspace CSS excludes outgoing gameplay tab, restores normal settings positioning. Preserve open action/resource IDs through engine redraws and restore viewport anchor after purchases. Avoid identical inline detail DOM replacements; neutralize sticky tap highlight while keeping keyboard focus.
- Alpha 8 CI succeeded (47855803627). Device testing needed for Android WebView responsiveness, navigation and scroll continuity. Visual redesign deferred to Alpha 10.

## Alpha 8
- Menu replaces right gameplay pane while keeping resources and log visible. Settings, Save management, About and Reset are dedicated full-width workspaces. Back returns to menu and then previous game section/layout; Android hardware back uses same handler before WebView history. Settings is no longer a gameplay navigation item.
- Retains original Vue settings controls and save/restore/reset handlers; visually groups existing nodes without moving Vue ownership. Save screen adds local text-file loading into the native import field and explicit confirmation before applying. Export uses existing Android document picker. Reset screen retains original enable-reset guard and warnings. Theme changes retain the mobile layout class. No game state or simulation changes.
- CI extends smoke tests for navigation, full-width layout, export text, file loading, cancelled import, About and reset screen visibility, return to gameplay. Android document picker and actual device back behavior still need physical testing. Alpha 7 CI passed (47852478322).

## Alpha 7
- Resource rows gain independent inline expandable details (stored amount, capacity, net rate, rate-based time to capacity/empty and available Evolve breakdown entries). Collapsed action cards display a limiting-resource affordability strip when ordinary resource costs are known; no guessed percentages for unsupported special costs.
- Purchase responsiveness: Evolve payCosts subtracts resources synchronously, but display uses Vue updates, integer-rounded labels and one-second expanded panel refresh. The action bridge now synchronizes changed resource labels directly from state on return from runAction, refreshes open panels and affordability immediately, and uses up to two fractional digits for ordinary resource displays. No simulation tick or purchase logic changed. Background detail refresh every 500 ms; DOM observer filters routine display changes. Device latency improvement remains to be verified.
- CI tests resource expansion and real membrane purchase, asserting resource display decreases synchronously before another simulation tick. Both patched MPL source files included in patch archive. Alpha 6 signed CI succeeded (47849901459).

## Alpha 6
- Research is hidden until the reserved pane contains an unlocked investigation (data-investigation marker). Native Evolve tab visibility and Technology progression remain upstream-controlled.
- Action cards show counts beside names in parentheses; arrow opens inline live description/cost/effect panel, with a separate native action button. Collapsed main button executes the original engine action directly; expanded header collapses. Source bridge uses Evolve's own actionDesc and runAction instead of simulating hover or recalculating costs in presentation code. Ordinary resource costs show current/required, colored red when insufficient. Existing special controls remain. No investigations added.
- CI now rebuilds the pinned Evolve JS with the small MPL-covered source patch (scripts/patch_engine.py); archives original source and applied patch. esbuild pinned to upstream version. Browser regression tests cover inline expansion, action execution, collapse, and empty/reappearing Research. Physical device and later-game validation pending. Alpha 5 CI passed run 47847214803.

## Alpha 5 — permanent layout direction
- User supplied Kittens Game mobile screenshot as structural reference only, not theme. Replaces dashboard with 40/60 split, independently scrolling navigation/resources and action pane, persistent bottom message/build queue, top title and Menu, optional full-width mode. Single-column actions include separate details arrows using upstream description popovers. Original Buefy tabs remain authoritative for unlocks and progression; sidebar mirrors visible tabs, without replacing event handlers.
- **Research is reserved exclusively for future physics investigations and must remain empty until explicitly implemented.** Original Evolve Research is presented as Technology, preserving normal progression. Long-term intent: migrate the independently authored physics work from Kittens Physics to Physics Evolved under Evolve's MPL-2.0 framework. Do not copy Kittens proprietary/restricted game code, assets, text or license-incompatible dependencies; audit provenance and reimplement physics integration against Evolve's mechanics. Keep original game saves and technology logic intact. No physics problems added in Alpha 5.
- Alpha 4 signed CI passed (47843591846). Alpha 5 adds split layout, empty Research, navigation, details and full-width regression checks. Device testing and advanced-stage validation still needed. Accurate cost progress bars and richer detail presentation are separate follow-up work.

## Alpha 4
- First focused Kittens Game-inspired dashboard pass: compact labeled resource rows, left-aligned two-column action cards, visible count badges, wrap-first primary navigation, smaller secondary tabs and compact job rows. All use existing theme colors and original Vue event targets. The resource header follows the existing collapse and screen navigation behavior. No new gameplay or persistence logic.
- Added layout regression checks for resource headings, collapse/navigation and compact action alignment. Alpha 3 CI and permanent signing passed in run 47841662080. Alpha 4 device validation still required; prioritize advanced civilization screens, construction controls and touch affordances after user feedback.

## Alpha 3
- Device screenshot of Alpha 2 confirmed a working early-game screen but showed excessive stockpile height, dark Stockpile heading, and an intrusive credits/footer bar. Alpha 3 overrides upstream inline resource height, inherits heading color, hides the top version and removes the promo bar from gameplay. Original attribution (including any seasonal event control), application/engine versions, offline wiki and bundled notices are in a collapsible About section under Settings. External social/support links are hidden. No changes to game logic or saves.
- Permanent signing successfully verified on Alpha 2 (workflow 47838850732). Alpha 3 keeps the same certificate and application ID; versionCode is 3. Alpha 3 CI passed; device layout verification pending.

## Alpha 2
- Repository is the canonical project. Upstream is locked to the commit in UPSTREAM.lock. Game engine is upstream's prebuilt bundle; only the update-check URL is changed. HTML replaces remote runtime scripts with SRI-verified local versions; analytics is disabled.
- Android uses a standard Gradle project and WebViewAssetLoader. No INTERNET permission. All requests outside packaged assets are rejected. The synthetic origin matches alpha 1 to preserve existing localStorage if signed with the original certificate.
- UI uses independent CSS and DOM enhancements over actual Vue controls: compact stockpile, collapse toggle, two-column construction, scrollable tabs, separate log and full stockpile. No Kittens Game assets or code.
- File chooser and save export through Android document picker. Existing upstream save format remains unchanged.
- CI builds a debug test APK and unsigned release APK. Permanent signing is configured using the repository Actions secret PHYSICS_EVOLVED_SIGNING_KEY (original Alpha 1 PKCS#8 PEM); the owner configured it successfully and Alpha 2 was signed and verified. The committed signing/release.crt is public, not a private key. The workflow verifies the signer fingerprint matches Alpha 1 before publishing a separate signed APK. Manual runs fail if the secret is missing. Do not install the CI debug APK over Alpha 1. See signing/README.md.
- Verification required: GitHub workflow status, installation on actual Android, airplane-mode cold launch, RNA progression, export/import, app restart and existing-save migration, civilization-stage screens. Browser smoke test is not Android runtime verification.

## Roadmap
1. Establish offline startup and stable release signing.
2. Establish permanent split-panel interface; verify civilization/technology/workforce/industry and save lifecycle on device.
3. Port independently authored Kittens Physics investigations, mathematical input and scientific notebook concepts to empty Research after provenance/license review and UI stability.
