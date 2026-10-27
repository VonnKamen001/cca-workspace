# CCA workspace

Private team workspace for comparable company analysis.

## Current version
Black and orange animated landing page with accessible company-entry and methodology dialogs. This is an interface preview. No live financial data, peer selection, valuation calculations, or company lookup is connected. No financial figures are fabricated or displayed.

## Preview-only deployments
No Git continuous deployment is configured. Deploy manually to Netlify site `0ce72e95-a8f4-423f-bd05-2270230fa3b4` using a draft deploy. Never use `--prod` or publish a deploy to the main site URL without explicit user authorization. `.netlify/` is ignored and must not be committed.

## Local preview
Serve the `site` directory with any static HTTP server. No build or dependencies required.

## Planned data policy
Use only Finviz, Macrotrends and Yahoo Finance. Start with Finviz; check available equivalent figures against Macrotrends and Yahoo. If sources disagree, select Yahoo. If Finviz is absent, use Macrotrends checked against Yahoo, falling back to Yahoo. Flag conflicts if Yahoo is absent; mark completely missing metrics unavailable. Align periods, units, currencies and as-of dates before comparing. Provider access and licensing remain to be resolved before live integration.
