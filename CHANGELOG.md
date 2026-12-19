# Changelog

All notable changes to BidCeiling are recorded here.

## 1.0.0 — 2026-12-19

Initial public release.

### Added

- **Desk workspace** with run brief composer, policy drawer, saved runs, provenance drawer and interface program drawer.
- **Run sheet, underwriting board and phone-sized auction card** composed per run in OpenUI Lang from a custom six-component library and four pure functions, plus a full-screen **Yard board** for locked ceilings.
- **Two-anchor ceiling model** (ask anchor vs. clearing anchor plus value-add edge; lower anchor binds), evidence gates (5 in-band asks, 3 in-band ended bids), hard holds for water, non-repairable, clean-title, unsupported auction, incomplete facts and missing transport.
- **Complete published Copart U.S. non-licensed salvage secured live online bid fee schedule** with tiered buyer fee, virtual bid fee, gate, environmental and editable title fulfillment fee.
- **Policy vs. What-if** with a watermarked What-if state that cannot lock, typed override reasons printed on the yard card, and reset-to-policy on return.
- **Comparable ledger** with in-band filters, written exclusion reasons, one-tap inclusion toggles, medians and immediate recomputation.
- **Monid live data adapter** for Bid.Cars lot detail, ended bids, similar lots, optional sales history and Carfax retail asks, with envelope fallback, one-hour caching, per-call cost caps, actual cost and provenance.
- **Preview dataset** with three complete lots and comps so the full desk works without keys.
- **Snapshot sealing** with HMAC-SHA256 and **server parity** on lock (≤ 1¢ tolerance, override and What-if enforcement).
- **Interface audit** with `createParser` schema validation and data-literal scan, one repair attempt and a labelled deterministic fallback layout.
- **Public site**: landing, documentation, security, about, terms, privacy, status and 404.
- **Tests**: 38 unit/mock-gateway tests, Playwright end-to-end suite, optional live model reliability probe.
- **Open source** under the MIT license.
