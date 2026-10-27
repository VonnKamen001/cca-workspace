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
