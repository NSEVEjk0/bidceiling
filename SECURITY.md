# Security Policy

## Reporting a vulnerability

Please report security issues privately through a GitHub security advisory:

https://github.com/NSEVEjk0/bidceiling/security/advisories/new

Include the affected route or component, reproduction steps, and impact. We aim to acknowledge reports within three business days. Please do not access other people’s data, run destructive tests, or publicly disclose an unresolved issue.

## Design notes

- **Server-side keys.** `OPENROUTER_API_KEY`, `MONID_API_KEY`, and `BIDCEILING_SIGNING_SECRET` are read only in server routes and are never sent to browser code.
- **Snapshot sealing.** Lot facts and raw comparable rows are sealed with HMAC-SHA256 when a run is built. The lock route verifies the seal before trusting any row.
- **Independent recomputation.** `/api/lock` recomputes evidence medians, anchors, fees, the ceiling solver, verdict and basis from the sealed rows. A difference of more than one cent from the client ceiling is refused.
- **What-if guard.** Submitted assumptions that differ from committed policy require a typed override reason (minimum four characters); otherwise the lock is refused.
- **Program audit.** Generated OpenUI Lang is parsed against the exported library schema and scanned for data-like numeric literals. Programs that fail the audit are repaired once or replaced with the labelled standard layout.
- **Rate limits and spend caps.** Live runs have per-client and daily caps; each Monid call sets `maxCost`. In-memory limits are a backstop, not a billing system.
- **Data minimisation.** No accounts or analytics. Saved runs and policy live in browser `localStorage`. The interface compiler does not receive comps, prices, fees, VINs or lock results.
- **Headers.** The app sends `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` and HSTS headers.

## Scope

The following are out of scope: findings that require a compromised browser or device, findings in upstream providers (report those to the provider), denial-of-service through normal rate-limited usage, and issues that depend on a preview-only deployment’s sample data being public.

## Supported versions

Only the latest commit on `main` receives security fixes.

## Disclaimer

BidCeiling is decision-support software for salvage auction buyers. It does not place bids, hold auction credentials, move funds, or guarantee auction outcomes. See the [terms](https://bidceiling.vercel.app/terms) and [security page](https://bidceiling.vercel.app/security).
