# CRDO data consistency audit — October 27, 2026

A real application parsing error was identified. The original app response combined a $167.43 price with Yahoo key-statistics market capitalization of $28.41B and enterprise value of $27.67B. The same Yahoo page's target-bound regular-market quote record contained market capitalization of $31,468,787,712 and 187,951,918 shares, at $167.43. Its quote timestamp was October 27, 2026, 4:00:01 PM EDT. The valuation table labeled “Current” lagged that quote. The old parser incorrectly copied the regular-market timestamp onto these statistics.

## Reproduction and correction

The captured Finviz snapshot had price $167.43, market cap $31.47B, enterprise value $30.73B and reported shares 187.77M. Its matching target-bound chart timestamp was 3:59:34 PM EDT. The app now preserves quote timestamps only where the source supplies them; retrieval time does not become a quote timestamp.

| Metric | Old mixed app response | Consistent captured snapshot |
| --- | ---: | ---: |
| Price | $167.43 | $167.43 |
| Market cap | $28.41B | $31.47B |
| Enterprise value | $27.67B | $30.73B |
| Calculated EV / EBITDA | 50.93× | 56.57× |

The recalculated multiple uses selected Yahoo TTM EBITDA of $543,246,016. It is not claimed to equal Finviz's reported multiple, whose denominator definition may differ. These are captured regular-session figures, not a claim about an ongoing live price.

Sources: [Finviz CRDO](https://finviz.com/quote.ashx?t=CRDO), [Yahoo CRDO statistics and quote records](https://finance.yahoo.com/quote/CRDO/key-statistics/).

## Additional sources requested for the audit

- SEC filings support TTM revenue of $1,591.045M: FY2026 $1,335.116M + quarter ended August 1, 2026 $479.003M − comparable prior-year quarter $223.074M. TTM net income similarly reconciles to $538.305M: $472.279M + $129.425M − $63.399M. These correspond to the app's rounded revenue and income figures. [FY2026 10-K](https://www.sec.gov/Archives/edgar/data/1807794/000162828026043303/crdo-20260502.htm), [August 2026 10-Q](https://www.sec.gov/Archives/edgar/data/1807794/000162828026060111/crdo-20260801.htm).
- The 10-Q cover reports 187,951,918 outstanding shares as of August 25, 2026; the balance sheet reports 187.768M as of August 1. Neither should be confused with basic or diluted weighted-average shares used for quarterly EPS. Different share dates are disclosed rather than silently equated.
- [Google Finance](https://www.google.com/finance/quote/CRDO:NASDAQ?hl=en) and [Stock Analysis](https://stockanalysis.com/stocks/crdo/statistics/) provided intraday price/cap pairs at different times. Their screenshots should not be substituted as though they were simultaneous with the regular close. Stock Analysis's approximately $543.25M EBITDA matches Yahoo's rounded figure, but that agreement alone is not an independent SEC reconciliation of EBITDA. Acquired-intangible amortization and provider definitions need review.

## Implemented safeguards

1. Bind current Yahoo quote fields to the requested ticker and one regular-market record, rather than taking a lagging valuation table's first column.
2. Retain a single source's coherent quote group; compare market cap to price × reported shares within a disclosed 0.5% tolerance. This is an internal numerical check, not proof of ADR/share-class equivalence or independently verified contemporaneous balance-sheet adjustments.
3. Do not compare untimed statistics as though they were timestamped current quotes. When no coherent group exists, withhold derived multiples and valuation.
4. Keep EV with the selected snapshot. A Yahoo-only fallback can rebase the full reported EV-minus-market-cap bridge to current cap, explicitly labeled estimated. Unknown debt, cash or other bridge items are not assumed zero.
5. Distinguish provider-reported multiples from ratios calculated from selected inputs. Flag differences requiring definition or timing review.
6. Show quote times, source provenance and checks in the table/audit and exports. Legacy saved analyses require refresh before deriving multiples.
7. Retest CRDO, SMTC, MTSI, ALAB, MXL and MRVL. All returned a coherent source snapshot in the preview audit; that does not independently certify every company's financial definitions.

Macrotrends access remained blocked. No access restrictions were bypassed. SEC, Google Finance and Stock Analysis were used for the requested audit; the app still fetches only Finviz, Macrotrends and Yahoo Finance.

Fix preview: https://market-check--cca-workspace.netlify.app/. Production has not been updated with this fix.
