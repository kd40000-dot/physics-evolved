# Physics Evolved handoff

## UI reference and licensing guardrails (2026-12-07)
- User supplied a 51-second recording of their Kittens Physics mobile app. Behavioral reference only: persistent resource/navigation sidebar and bottom message log; single-column actions with inline details; counts in parentheses; cost and effect sections; completed technology toggle; dedicated full-width Research (optional), settings and import/export screens; main menu replaces right content without hiding sidebar; destructive actions require explicit confirmation.
- Implement using Evolve's own actions, state and theme system. Independently author the presentation, wording, icons and styles. Do not copy Kittens Game's restricted code, assets, strings, or decompiled implementation into this public repo. Treat prior physics additions as candidates for migration only after checking authorship, dependencies and applicable rights; otherwise reimplement against Evolve. Retain the Evolve MPL-2.0 notices, corresponding modified source and third-party notices. The recording is a functional reference, not a license grant.
- Current priorities: validate Alpha 6 inline action panels and count placement; resource detail expansion; accurate affordability indicators using Evolve costs; contextual menu and settings/save screens. Preserve existing native Evolve technology progression, and keep the physics Research entry hidden until an investigation is available. Do not implement physics content yet.

## Roadmap after Alpha 8 device review
- Alpha 9 functional reliability; Alpha 10 resource/building layout; Alpha 11 navigation/header/log polish; Alpha 12 advanced technology/civilization/crafting/queue and persistence testing. Proceed to MathLive and independently authored physics investigations only after reliability acceptance.
## Build reporting
- After every successful build, provide the signed APK link, test results, user verification actions, next step and updated roadmap progress bars. Percentages are estimates, not measured coverage; distinguish CI and device validation.

## Alpha 12 — compact layout and first advanced controls
- Alpha 11 device screenshot shows wasted action height and top-aligned labels; title missing due to incorrect 40fr/1fr header grid. Compact action header is 44 CSS px, 2 px meter; no extra timer row. When present timer occupies space within fixed header and title/count remain centered otherwise. Powered controls retain extra height. Resource rows reduced to 38 px without wrapping; header uses 40% plus remaining width.
- Initial advanced controls: Technology toggles available/completed via existing native tabs; workforce rows expand to reveal +/-1,5,25 using native allocation click handlers, respecting default job and native caps. No changes to engine rules. No advanced-stage fixture verified yet; dedicated queues, trading/crafting, and actual civilization validation remain Alpha 12 follow-up. 
- Browser checks assert maximum action/resource height, center alignment and title width alongside previous regressions. Alpha 11 CI succeeded (47870424016). No Kittens code/assets reused.

## Alpha 11
- User video comparison: Alpha 9 functional reliability verified on device, Alpha 10 fixed resource jitter and improved purchase/expansion behavior. Remaining desktop popovers/highlights, log management, header, settings overflow and scroll restoration targeted here. Kittens recording is behavioral reference only.
- Navigation header now includes section toggle on left, title and Menu on right; full-width toggle in menu. Status bar aligned with gameplay pane. Native message queue retains its own filters/settings/clear controls, compact messages in gameplay and dedicated full-width log viewer with controls collapsed by default. Hide status and log in settings/save/about/reset. Back restores previous section/width and viewport-relative action anchor.
- Settings headings for appearance/language, queue, gameplay, shortcuts and string packs; keyboard grid, constrained string-pack controls and theme-relative fields. Remove sidebar resource count/rate desktop breakdown popovers and cross-highlights while keeping crate/crafting controls; suppress touch focus persistence. Remove redundant resource detail labels; show native evolution percentage. Browser tests extend menu, log, workspace visibility and resource hover checks; Android physical testing remains required. Alpha 10 CI passed (47864580486).
- Next: Alpha 12 advanced technology, workforce, crafting/trade, construction/research queues, later-game validation. Research remains empty and hidden. No Kittens code/assets incorporated.

## Alpha 10
- User verified Alpha 9 resource freezing and navigation flashes fixed on device. Alpha 10 addresses observed RNA row height oscillation as values wrap; sidebar displays quantity only, max in expanded details. Fixed grid geometry, reserved rate line, nowrap/tabular numeric labels, theme-relative storage fill. Very long numeric labels can ellipsize; expanded details retain values.
- Unified action header and arrow; fixed title/count geometry, reserved affordability timer slot and meter above expanded body. Native action-ready timer rendered outside absolute-positioned desktop flair, no duplicate; context-specific evolution/build labels; static layout for expanded flair; short progress transitions with reduced-motion support. Preserve genuine game-state highlights, clear stale hover affordability classes on touch purchases. Evolving progress uses full pane width.
- Regression checks verify resource row height and following row position with changing numerical widths, capacity omitted from collapsed label, timer below title and meter before details. Alpha 9 CI passed (47860587592). Device validation pending, especially long labels and later-game crafting/power controls.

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

## Alpha 12.1 — multitouch and civilization layout
- Device Alpha 12 recording confirmed ordinary action alignment, civilization purchases, technology unlocking, worker assignment and production. User reported overlapping two-thumb gathering misses taps.
- Manual action allowlist uses authoritative Evolve runAction once per valid changed touch on release. Movement threshold 10 CSS px, cancellation and visibility cleanup; native scrolling, click/mouse and non-manual actions preserved. Chromium CDP regression covers two concurrent contacts, no extra compatibility click, and cancellation; real Android device test required.
- Native calendar wraps, morale gets stable single-line numeric geometry, ordinary resource names receive full first line, numeric/rate values share second line. Powered/on/off controls get a separate grid row without reparenting Vue bindings; no "Never" affordability timer when native estimate is negative. 
- Deferred: dedicated queues, trading/crafting, all-worker bulk assignment and broader civilization fixture tests. No Kittens code/assets reused. Last successful Alpha 12 build 47882155357. Report roadmap bars after successful build.

## Alpha 12.2 — approved device review scope
- Retain resource and building activation layouts (user explicitly approved). Separate structured effect rows (aTable spans and native div rows), remove exact duplicate description/title only; no heuristic splitting of prose.
- Military responsive stack, native campaign controls, training visible only when the simulation trains (workers < max). Calendar grid and contrast adjustments. Workforce explicit +/-1,5,25,All uses native job methods bounded by actual default workers/caps; preserve default-job selection.
- Dedicated combined queue section only when unlocked; explicit queue action invokes original runAction force-queue branch, native data/reorder/removal/pause retained. Queue view uses accessible move buttons rather than drag in first pass. Archived patches include jobs and civics. Alpha 12.1 CI success 47888862790; two-thumb device verification still outstanding. 
- Fresh-game regression tests include locked queue visibility. Later-stage device/fixture validation of queue and military/worker controls remains required. Crafting/trading remain next work; MathLive after advanced gameplay. 

## Alpha 12.3 — calendar and mobile interface follow-up
- Move original Vue-bound topBar into right scroll panel, sticky at top, compact date and collapsible extra calendar information. Left navigation starts directly below common header; preserve independent scrolling. Exclude disabled and unnamed native navigation entries (hidden observation tab).
- Explicit grid placement for military selectors; remove extraneous rating punctuation. Unaffordable actions use readable theme foreground and distinct muted borders. Inline information panels for native species, morale, planet, universe and job descriptions; other native popovers remain as appropriate.
- Initial native market buy/sell/route layout and manual crafting tap row improvements. Ordinary resource/action/activation/effect layouts unchanged. Native economics, jobs and queue rules retained.
- Browser tests cover calendar containment, left header alignment and blank navigation. Actual civilization/market/crafting/queue and Android multitouch validation remain outstanding. Alpha 12.2 CI passed 47892970960. 

## Alpha 12.4 — unified information expansion
- User explicitly requested combining worker allocation and information under one arrow, allocation controls first and description below. Keep Government/Military and main navigation unchanged. Native default jobs and non-allocatable jobs still expand for descriptions.
- Replace circled i controls at source: native job popover callback retained as peDescribe, rendered inside the same panel; calendar native planet/universe/timer descriptions share its existing arrow. Species and morale use compact separate chevrons. Use centered SVG chevrons rather than font-dependent glyphs. Preserve native worker assignment functions and row expansion state.
- Browser fixture tests 36px collapsed worker row, center alignment within 2 CSS px, one panel, controls above description, All dispatch and persistence, default/non-allocatable jobs, no circled info controls. Fixture tests UI integration, not real civilization-state allocation. Device verification still required. Alpha 12.3 CI success 47896970140.
- Next: final advanced gameplay validation (queue, crafting, trade, multitouch), then Alpha 13 MathLive. Maintain roadmap bars after successful builds.

### Alpha 12.4 correction — semantic affordability
- CI 47902760751 failed before browser execution due to duplicate const geometry in smoke.mjs. Isolate workforce test in block scope, retain alignment assertions; add early syntax checks. Actual native capped workforce count is a direct span with dynamic color, not always .count; align both.
- User approved theme warning (yellow) for shortfall within capacity, danger (red) for insufficient storage, normal text for met costs; explicitly no asterisk. Check adjusted native costs, including special Supply; negative resource maxima treated as uncapped. Header shows Requires more storage only when actual storage blocks a cost; no misleading timer/progress. Expanded Build disabled when native checkCosts fails; queue and detail access retained. Neutral borders. Non-resource prerequisites retain native labels/status.
- Test real RNA cost render for met, waiting, storage-blocked and uncapped states using isolated browser Vue resource values restored synchronously. Existing workforce fixture tests remain. No version bump: alpha12.4 failed, never released.

## Alpha 12.5 — storage-blocked action titles
- User requested replacing the visible "Requires more storage" line with a theme-danger red building title. Apply to all resource-cost actions, including technologies and inline counts; ordinary waiting titles stay muted and retain valid timers. Remove storage warning timer text and progress, keep fixed header geometry, detail arrows and cost colors. Accessible header description identifies storage reason without extra visible text.
- Extend real RNA affordability regression to check actual computed theme danger color, restoration when capacity increases, and absence of timer/progress on storage-blocked actions. Preserve Alpha 12.4 workforce layout and all mechanics.
- Alpha 12.4 CI succeeded 47907387329; versionCode 17 for upgrade.

### Alpha 12.5 correction
- CI 47910134213 failed at smoke.mjs:173: computed storage-blocked title color did not match theme danger. Existing mobile and upstream affordability selectors override inherited button color. Resolve theme danger from a native semantic span on theme change and apply explicitly to storage-blocked title/count via CSS variable. Retain the actual computed-color assertion, timer and progress assertions and restoration tests. Same version since prior build failed.

## Alpha 12.6 — affordability estimates inside details
- User requested moving "Affordable in [x]" into the dropdown. Timer is now a child of the expanded action panel, after costs/effects and before Build/Unlock; no timer text or title offset in collapsed headers. Existing 44px title geometry, progress bar, storage-blocked red titles, theme-aware costs, queue access and native calculations retained. Hide estimate when affordable, storage-blocked, unavailable or collapsed.
- Replace obsolete header timer placement tests with regression checks for timer containment, visibility only on expansion, vertical title centering, position above Build and stable collapsed height. Preserve real cost classification tests. Alpha 12.5 CI succeeded 47910852631. VersionCode 18.

## Alpha 12.7 — inline informational disclosures
- User requested all floating informational popups moved into relevant expansions; Brick screenshot showed native crafting hover. Sidebar now reads native recipe, crafting multiplier, material costs and whole-batch availability into existing dropdown, including +1/+5/+A previews. Ordinary rate/storage data also includes native global/consumption modifiers and assigned containers. Prestige descriptions retain native callback.
- Calendar expansion includes native weather/moon/temperature/accelerated-time labels; power information uses the same status arrow. Remaining native popover registrations with bind=true use explicit inline details (preserve singleton #popper for native Vue binding callbacks, no floating Popper layout), remaining Buefy text tooltips converted to inline disclosures where label is accessible; floating Buefy content suppressed. Interactive dialogs and native controls remain. Late-game/complex tooltip slot content and real crafted resources need device validation.
- Added browser test for crafting detail placement inside existing resource dropdown using a temporary fixture snapshot. Alpha 12.6 CI succeeded 47912133199. VersionCode 19.

## Alpha 12.8 — compact cost notation
- User approved compact notation in expanded building/technology cost lists: abbreviate from 1,000 (K/M/B/T and higher), up to two decimal places without trailing zeroes. Promote rounded suffix boundaries; preserve native sub-1000 formatting, raw values for all calculations and exact accessible amount/requirement. Resource sidebar and theme cost states unchanged.
- Replace shrinking grid cost rows with flex layout that wraps the complete numeric pair beneath the resource name when necessary. Never break resource names mid-word or split individual numbers. Supply uses same formatter. No floating tooltip added.
- Browser tests actual native cost display at sample magnitudes and suffix boundary, raw accessible values, and long-label geometry with fallback. Alpha 12.7 CI passed 47914535617. VersionCode 20.

## Alpha 12.9 — three-shade district and grouped details
- User approved option 1: darkest district, intermediate unavailable, lightest ready. Dracula exact preview shades with adapted neutral light/dark themes. District title expands its native description without collapsing buildings. Preserve name truncation, cost colors, progress and compact timer.
- Move the original Vue-bound on/off spans into expanded building panel, above costs/effects. Keep original handlers and native visibility; collapsed powered rows use same 44px geometry. Resource/building/district/military chevrons standardized.
- Group military native information by garrison header, campaign/battalion selector and rival title; keep controls visible, use unique native Vue binding targets, clear on collapse. Generic fallback no longer appends redundant “— Details” or numeric labels.
- Compact crafting into batch-column table (one row per output/input, available-now row when partial) preserving native recipe snapshot.
- Browser fixture checks distinct shades, compact collapsed powered geometry, native node identity/click retention, district expansion and compact crafting table. Real civilization/late-game and device validation still required. Alpha 12.8 CI passed 47916844624. VersionCode 21.

## Alpha 12.10 — accent-rail district hierarchy and persistent collapse
- User rejected three-shade district containers and selected option 3: unboxed district headings, indented building cards, narrow accent rail; affordable and unavailable cards remain visually differentiated independently of hierarchy. Preserve truncated names, activation inside details and affordability signals.
- District header (label or chevron) expands/collapses the whole district, including its native description. Default expanded. Hide only with mobile CSS; retain native action DOM and simulation. Stable native district IDs stored in localStorage key physics-evolved.ui.collapsed-districts.v1, separate from engine save; preferences restored on full reload and native redraw. Reopening removes collapsed entry. Storage failure defaults to expanded/new session.
- Regression fixture checks indentation/rail and readiness contrast, actual district collapse, localStorage entry, redraw restoration, full page reload restoration, reopening and activation node/click retention. Real Android process restart and native city gameplay remain device validation. Alpha 12.9 CI passed 47944347908. VersionCode 22.


## Alpha 12.11 — native district containment and optional descriptions
- Device screenshot showed that Alpha 12.10 only decorated the description; native city actions were direct children of #city, not district children as the fixture assumed. The engine bridge routes labeled city actions into their existing category container before native Vue binding, retaining the ungrouped fallback when labels are off or a district is absent.
- Approved preview: unboxed headings, separator between districts, full-height accent rail beside indented cards, distinct affordable/unavailable fills. District padding reserves the rail gutter independently of native card width rules. Descriptions default hidden and are revealed by a small independent info button; collapse closes the description and preserves district preference as before.
- Browser regression verifies rail extent against first/last card, actual title-relative indentation, contrast, optional description, independent toggle, collapse, redraw and reload. Still requires real civilization device verification; fixtures do not prove all native unlock paths. Alpha 12.10 CI passed 47948161328. VersionCode 23.

- Alpha 12.11 build #40 exposed an overly restrictive district card selector: #main .content #city excluded the case where #city itself is the content container. Scope directly to #mainColumn #city instead. Explicitly verify met/waiting state before retaining the computed-background contrast assertion; no test removed.


## Alpha 12.12 — pre-paint district restoration and foundry rows
- Device recording showed collapsed district cards flashing open on tab return, and repeated native foundry titles/counts. A synchronous native district hook applies stored state in the creation call. CSS masks action rows until that state is known, and frame installation provides a fallback. No change to saved collapse IDs or simulation rules.
- Foundry/skilled servant native disclosure is attached to its own job row, uses a compact accessible chevron rather than duplicated label/count, and retains native inline +/- controls and original Vue-bound detail popup content. Single-line names use existing truncation policy; count width and control geometry are explicit.
- Regressions check synchronous pre-paint gating, independent two-district toggles, redraw/reload, existing native Settings navigation with a district fixture, and foundry header/control geometry. Actual Civilization/Civics/Technology navigation with a progressed save is still device validation; the browser smoke starts at evolution. Alpha 12.11 CI passed 47951523944. VersionCode 24.


## Alpha 12.13 — shared mobile visual foundation (video review phase 1)
- Approved video-review direction: proportional typography, tabular numerals, stronger affordability contrast, amber progress and small operating marker, compact sidebar quantities with exact values in disclosures. Preserve accent-rail district grouping, count placement, native theme/size settings and interaction semantics. Shared compact formatter used by Vue sidebar filters and immediate sync; amounts remain unchanged in the engine. Wider resource panes use first-line name/amount, narrow panes retain two-line arrangement and crate controls. No new theme/font selector yet.
- Tests cover native sidebar compact formatting and raw values, matching Vue and immediate repaint, proportional typeface, and operating/waiting styling in existing district fixture. Device validation pending; not all late-game powered structures or themes covered.
- Remaining video-review roadmap: building filters/district summary counts, compact Civics/rival cards, standardized detail panels, collapsible log and quick actions, adjustable layout and preferences. Alpha 12.12 CI passed 48009797844. VersionCode 25.
