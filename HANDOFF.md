# Physics Evolved handoff

## Alpha 2
- Repository is the canonical project. Upstream is locked to the commit in UPSTREAM.lock. Game engine is upstream's prebuilt bundle; only the update-check URL is changed. HTML replaces remote runtime scripts with SRI-verified local versions; analytics is disabled.
- Android uses a standard Gradle project and WebViewAssetLoader. No INTERNET permission. All requests outside packaged assets are rejected. The synthetic origin matches alpha 1 to preserve existing localStorage if signed with the original certificate.
- UI uses independent CSS and DOM enhancements over actual Vue controls: compact stockpile, collapse toggle, two-column construction, scrollable tabs, separate log and full stockpile. No Kittens Game assets or code.
- File chooser and save export through Android document picker. Existing upstream save format remains unchanged.
- CI builds a debug test APK and unsigned release APK. Do not install the CI debug APK over alpha 1. Release signing must use the existing private key, never checked into this public repo.
- Verification required: GitHub workflow status, installation on actual Android, airplane-mode cold launch, RNA progression, export/import, app restart and existing-save migration, civilization-stage screens. Browser smoke test is not Android runtime verification.

## Roadmap
1. Establish offline startup and stable release signing.
2. Refine city/research/jobs/industry layouts using device feedback, then save/lifecycle regression tests.
3. Only after UI and persistence are stable, plan optional physics mechanics separately.
