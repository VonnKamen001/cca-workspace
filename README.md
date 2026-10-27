# CCA workspace

Private comparable company analysis workspace. Manual Netlify previews only; no Git auto-publishing.

## Current features
Black and orange homepage with a pill-shaped Start CCA button and gentle floating motion. Animated source checks, metric resolution, peer selection, source audit, EV/revenue, EV/EBITDA, P/E, peer-median and quartile-based per-share valuation, and CSV export.

## Public data lookup
The Netlify function `public-quote` reads ordinary public Finviz quote pages without a paid API or authentication. Enter a ticker; common company-name aliases are also supported. Results retain source URLs and retrieval times and are clearly marked unverified. Public pages can change or block requests. The function does not bypass access restrictions or automatically retry failures. Macrotrends and Yahoo Finance cross-checks are not connected. A public Finviz snapshot alone does not produce a completed CCA or implied valuation.

## Full analysis through imports
Import standardized CSV snapshots from Finviz, Macrotrends and Yahoo Finance. The template is downloadable in the app. Native provider export layouts need conversion to this standardized format. Imports stay in the current browser; there is no shared database or paid API subscription.

Start with Finviz; compare matching periods, currency and snapshot dates against available Macrotrends and Yahoo figures. Use a 0.5% rounding tolerance. When comparable figures disagree, select Yahoo, or mark the conflict unresolved if Yahoo is unavailable. If Finviz is missing, use Macrotrends then Yahoo. Missing metrics remain missing. Differing periods, dates or currencies are excluded from cross-checks and reported in source audits.

The engine uses positive enterprise values and denominators for multiples. At least two selected peers with compatible period, currency and dates are needed. The valuation bridge requires EBITDA, net debt, preferred equity, minority interest and shares; no missing item is assumed zero. Peers are suggested by exact imported industry labels and require user review. Calculations are indicative and use unadjusted TTM figures.

## Deployment
Netlify site ID: 0ce72e95-a8f4-423f-bd05-2270230fa3b4. Publish directory: site. Functions: netlify/functions. Deploy only to the design-preview branch or as draft deploys. Never deploy to production without explicit user authorization. .netlify/ is ignored. No paid API, subscription or new hosting plan is configured. Netlify usage remains subject to the existing account plan.


## Automatic five-peer comparison
Public searches now discover candidates from Finviz's public same-industry screener, rank them by market-cap proximity within the returned results, and fetch five peer quotes automatically. When the public screener is unavailable, industry metadata from the accessible quote page ranks exact-industry peers first, related industry families second, then broader source suggestions. These are labeled separately; the app does not bypass a blocked screener. ETF holding lists are excluded from peer candidates. The table appears directly below the progress steps, fills progressively, and shows the target, peer rows, source links, missing figures and indicative peer medians. The target is excluded from medians; missing/nonpositive ratio values are excluded. EBITDA is not back-calculated from rounded multiples. Public cross-source validation remains pending.

Use Edit / import peers to replace the automatic set with up to ten ticker symbols or a TXT/CSV ticker list. A ticker-only file with an optional ticker header is supported. Imported standardized financial snapshots remain supported separately. Comparison CSV export includes source/status information. No paid data service or automatic production deployment is configured.


## Live three-source selection
The live endpoint now starts with Finviz and attempts normal public requests to Macrotrends and Yahoo Finance for every company. Macrotrends TTM EBITDA, revenue and net income use the corresponding public pages; annual-only figures are not silently substituted. Yahoo key-statistics parsing supports structured quote/financial fields and labeled table rows. Per-metric priority is Finviz, then Macrotrends, then Yahoo. Comparable disagreements use Yahoo; unresolved disagreements without a comparable Yahoo value are withheld. Unknown or differing currencies and known mismatching period/date bases are not treated as equivalent figures. Monetary peer medians exclude unconfirmed/mixed currencies.

Source access failures, HTTP status codes, cooldown skips, timestamps, selected sources, comparison decisions and observations are returned in the API, shown in clickable cell audits, and included in CSV exports. 401/403/429 responses are respected with source cooldowns; no proxy rotation, challenge bypass, paid API, or access credentials are used. A blocked source is not described as a missing metric. This implements the requested flow but cannot guarantee data retrieval from a provider that rejects automated access.

The comparison toolbar has a prominent Download CCA button. It downloads the visible target/peer comparison and medians as CSV, with per-metric decisions and source-check details. Monetary fields retain their currency labels.
