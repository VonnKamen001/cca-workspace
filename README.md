# CCA Workspace

CCA Workspace compares publicly filed company financials and exports the comparison to PDF, Excel, or CSV. [Open the live app](https://cca-workspace.netlify.app/) · [SEC filings preview](https://filings-check--cca-workspace.netlify.app/)

## Source flow

1. Enter a U.S.-listed ticker, such as CRDO. The Netlify function validates the request and uses the SEC ticker directory to find the company's Central Index Key (CIK).
2. The function retrieves financial facts from SEC EDGAR and assembles trailing 12-month revenue and net income from compatible filing periods. It preserves the reported currency, period end, and links to the filings. [SEC EDGAR API documentation](https://www.sec.gov/search-filings/edgar-application-programming-interfaces)
3. The app suggests peers using SEC industry codes. Review the suggestions before fetching peers. You can change the selection or import up to ten tickers. Each selected company is looked up separately.
4. The table displays the target and selected peers. The peer mean and median exclude the target and unchecked peers. Rolling mode allows period ends within 100 days of the target period, and strict mode requires the same period end. Summaries use compatible currencies.

EDGAR requires no API key. The live filings view covers revenue and net income. Share prices, market caps, enterprise value, EBITDA, and market-based multiples are outside this view. The legacy market feed is disabled in production.

## Downloads and saved comparisons

PDF, Excel, and CSV are generated in the browser from the comparison. The PDF is a one-page report. Excel includes the comparison, source audit, and notes. CSV retains source details and peer inclusion flags. Saved comparisons, notes, and imports stay in the current browser. You can export a JSON analysis file to reopen the comparison in another browser.

## Integrating the live version

The deployed source uses `site/` for the HTML, CSS, and JavaScript, `netlify/functions/filings-comparison.mjs` for the SEC lookup, and `netlify/lib/` for shared code and the bundled SEC industry data. The lookup accepts a ticker in `query` and returns peer suggestions with `discover=1`.

On Netlify, keep `netlify.toml` and publish `site/`. On another host, adapt the lookup to a same-origin endpoint and point the frontend to it. Carry over the request limits and browser security headers. The live app blocks iframe embedding, so integrate the frontend and endpoint or link to the live app.

The website is deployed manually. This repository also contains earlier market-data code. For the exact deployed SEC version, use the current source ZIP from the project owner.
