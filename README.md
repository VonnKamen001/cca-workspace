# CCA workspace

A black-and-orange comparable-company analysis tool. Production is manually published at https://cca-workspace.netlify.app; new changes are reviewed on https://design-preview--cca-workspace.netlify.app. No Git auto-deployment or paid data subscription is configured. Never publish a production update without the user’s authorization.

## Source flow
Each lookup reads Finviz, attempts Macrotrends TTM EBITDA/revenue/net income, and checks Yahoo Finance. Metric priority is Finviz, then Macrotrends, then Yahoo; SEC Filings, Stock Analysis and Google Finance add fallback figures and additional evidence. Comparable disagreements beyond a 0.5% rounding tolerance use Yahoo; unresolved conflicts are withheld. Source URLs, raw observations, selected figures, currencies, known dates, access outcomes and retrieval times are visible in metric audits and exports. Public providers may reject requests. 401/403/429 cooldowns are respected; no access bypass is attempted.

## Currency and period consistency
The default table shows USD figures. Original source figures remain available through the currency-view selector and cell audits. Yahoo FX quotes provide USD per original unit (inverting the USD currency pair). FX quotes older than seven days or with mismatched symbols/currencies are rejected. Successful rates are cached for one hour; failures for ten minutes. Current spot FX is a comparison convenience, not historical TTM average FX.

An unknown currency stays unknown. A matching observation with a confirmed currency can corroborate a selected figure’s currency within the 0.5% tolerance; the evidence is preserved. This does not establish its reporting end date. When the priority figure has no confirmable currency, the USD view uses the first usable confirmed-currency observation under the same source rules; the original selected figure stays in the original-source view. Remaining unknown currencies and failed FX are excluded from USD calculations. EV/revenue, EV/EBITDA and P/E are recalculated from confirmed-currency USD inputs with positive denominators for EV multiples and nonzero earnings for P/E (negative earnings are displayed). Annual SEC financials count as TTM only for a full 12-month fiscal year, with the period shown.

Rolling TTM summaries allow known financial period ends within 100 days of the target and flag missing dates as provisional. Strict mode requires confirmed, identical TTM end dates. Neither mode restates financial statements or adjusts accounting differences.

## Peer selection and review
The same-industry Finviz screener and market-cap proximity are preferred. If blocked, public quote-page peer metadata ranks exact industries first, related industry families next, then broader suggestions. ETF holding lists are excluded. Five peers load automatically when available. Users can replace the set with up to ten tickers or a ticker-list CSV/TXT file.

Peer-fit details explain selection, industry differences, unconfirmed dates and market-cap gaps over 10×. Inclusion checkboxes control summaries, valuation and exported calculations. Broader suggestions require business-model review; industry labels alone do not establish comparability. The target is always excluded from peer mean/median and valuation quartiles.

## Valuation
EV/EBITDA, EV/revenue and P/E methods use eligible positive peer multiples and the 25th/50th/75th percentiles. EV methods apply the peer multiple to target TTM EBITDA/revenue, subtract the inferred non-equity bridge (provider EV minus market cap), and scale equity value by market cap and the current listed share price. P/E applies the multiple to target net income before the same market-cap/price scaling. This preserves the listed-share/ADR price basis without assuming an ADR ratio or share count.

The inferred bridge retains the provider’s EV definition. Debt, cash, preferred equity and minority interests are not separately verified in live mode. Missing inputs, nonpositive implied equity, fewer than two eligible peers, or known target quote-date differences over three days withhold the price range. Unknown dates are clearly provisional. Output is illustrative peer pricing, not a forecast or investment recommendation. Imported snapshots retain their separately specified debt/cash/share bridge through the original import engine.

Formula background: https://pages.stern.nyu.edu/~adamodar/New_Home_Page/definitions.html

## Freshness and retries
Each company shows the source check time, separate from market quote and financial reporting dates. Checks over fifteen minutes old are marked stale. Refresh all bypasses the Finviz application cache; retry missing targets missing inputs or incomplete checks. A one-minute client retry interval and provider cooldowns prevent immediate repeated retries. Failed refreshes retain prior figures with an explicit warning. No retry can bypass provider blocks.

## Downloads
CSV retains the chosen currency/period view, peer inclusion flags, original and USD decisions, source checks and FX provenance. Excel export is generated locally without third-party services or external libraries. It contains Comparison, Valuation, Inputs and Sources sheets, frozen headers, editable blue source/FX and peer-inclusion controls, cached values, source hyperlinks and formulas that recalculate in Excel. All monetary numbers are whole currency units, not millions. Eligibility flags and valuation readiness capture app policy at export and must be reviewed after editing dates or currencies. Formula tests cover changed inputs and peer exclusions; parser and missing-data checks are also run locally.

## Imports and deployment
Standardized source CSV imports stay in this browser. Use the app’s template; native provider formats may need conversion. No shared database is configured.

Netlify site ID: `0ce72e95-a8f4-423f-bd05-2270230fa3b4`. Publish directory: `site`. Functions: `netlify/functions`. Preview uploads explicitly set branch `design-preview`. Production requires explicit authorization and a separate manual upload. `.netlify/` and credentials are ignored. Hosting usage remains subject to the account’s plan.

## Review workbench (preview)

Draft preview: https://review-workbench--cca-workspace.netlify.app. Created with the user-approved Netlify CLI connection; it is a manual draft upload, not a production deployment.
New lookups now stop after the target source check so users can approve suggested peers, deselect broad matches or add/import up to ten tickers before peer requests begin. Existing saved analyses reopen without fetching data.

Save up to twenty analysis snapshots in the current browser. Local storage limits may reduce that number; failed saves show a message. Each snapshot retains source observations/dates, the included peer set, currency and period controls, valuation method, analysis name, general notes and per-peer notes. Shared JSON analysis files can be imported on another browser after schema, ticker, URL and size checks. Files do not execute code. Notes autosave as local drafts; updating a saved analysis is explicit. There is no shared account database or simultaneous editing.

The coverage score is available USD metric cells divided by all expected cells for the target and included peers. Its categories partition available data into reported source agreement, calculated multiples and uncertain/single-source figures, with missing inputs separately counted. Financial dates and blocked source checks are disclosed separately. This measures availability, not investment quality or proof of accuracy.

The sensitivity matrix varies the selected peer multiple and target TTM denominator around the median case, with an editable step from 1% to 40%. It holds the inferred bridge, market cap and listed price constant. Its center matches the median valuation and unavailable base inputs withhold the matrix. P/E uses net income, EV/revenue uses revenue, and EV/EBITDA uses EBITDA.

One-page PDF reports are generated locally, with the target and up to ten peers, mean/median, implied valuation, coverage, source-check and financial dates, methodology and an abbreviated general note. Provider links are clickable. Full notes, original figures and source observations remain in the analysis file and Excel workbook. Excel now also includes a Notes sheet; CSV carries analysis and peer notes. PDF font coverage is limited to transliterated Latin text; full original-language notes remain in the analysis file and Excel.


## Market snapshot consistency fix
The CRDO audit identified a real parser error: Yahoo's current price/market-cap quote record was being mixed with its lagging key-statistics valuation table, and the current quote date was incorrectly applied to statistics. Current price, cap and shares now come from target-bound regular-market quote records, retaining exact quote times when present. Finviz price times are read only from target-bound chart JSON whose last close matches the displayed price. Retrieval time is never substituted for market time. Untimed statistics are not treated as timestamp-comparable market quotes.

Market fields are reconciled as a source snapshot with price × reported shares within a disclosed 0.5% tolerance. This is an internal consistency check, not proof of share-class/ADR equivalence, contemporaneous financial adjustments or real-time accuracy. If no coherent source snapshot is found, derived multiples and valuation are withheld. When Finviz supplies a coherent snapshot, its EV stays with its cap rather than being overridden by an untimed Yahoo statistics EV. A Yahoo-only fallback may estimate EV as current cap plus the complete reported EV-minus-cap bridge from the same statistics table; it is explicitly labeled estimated, with dated/rounded bridge limitations. Missing bridge inputs are not assumed zero. Original observations remain in audits and exports. Legacy saved analyses must be refreshed before derived multiples can be used. Finviz's application cache is limited to 60 seconds; provider rate limits remain respected.

The additional SEC, Google Finance and Stock Analysis checks were used for this audit at the user's request; the app's permitted live source list remains Finviz, Macrotrends and Yahoo Finance. EBITDA is not a single universally defined GAAP line item. Provider differences and separately presented acquired-intangible amortization need reconciliation before an independent verification claim.

## Negative earnings display
The comparison now shows calculated negative P/E when market cap is positive and confirmed-currency TTM net income is negative. It labels negative earnings and excludes nonpositive multiples from P/E peer summaries and valuation. The reported-currency view can use the same dimensionless calculated fallback when the provider suppresses P/E. Excel, CSV and PDF retain the negative number; Excel's formula allows nonzero negative earnings while eligibility helpers still require positive valuation multiples. Zero earnings show “N/M — zero earnings”; missing inputs and unconfirmed market snapshots are not replaced with invented figures.


## Six-source public data flow
Finviz → Macrotrends → Yahoo Finance remain the primary order. SEC Filings → Stock Analysis → Google Finance add fallback figures and comparison evidence. Matching-basis conflicts retain the Yahoo override rule; unresolved conflicts remain visible. SEC CIK/exchange lookup uses the official directory. Financials are TTM only: either a full fiscal year, annual + current YTD − prior YTD, or four consecutive non-overlapping quarters. SEC components retain accession links, forms, filing dates, units and financial periods. No quarterly financial figure is passed off as TTM, and no missing EBITDA adjustment is assumed to be zero. Stock Analysis statistics supply explicitly labeled last-12-month financials. Google Finance supplies exchange-confirmed quote/market statistics only. Same-source price/cap/share reconciliation is required before calculated multiples; negative P/E is displayed and excluded from positive peer summaries. Access denials/cooldowns are reported and never bypassed. Public source access is free and can be limited by providers. Refresh saved analyses to retrieve the additional sources.

Negative EV/EBITDA is also displayed when EBITDA is negative; it remains excluded from positive peer multiples and valuation.
