# Remortgage Calculator UK

Static site — 8 pages, no framework, no build step. Deploy as a static site on Vercel.

- `index.html` — hub: remortgage saving calculator (balance, rates, ERC, fees, break-even date)
- `remortgage-to-release-equity-calculator.html` — three limits: LTV cap, income multiple, affordability stress test
- `buy-to-let-remortgage-calculator.html` — payment jump, rent cover at pay rate and stress rate, max loan from rent
- `ltv-calculator-remortgage.html` — LTV, equity, bands, target-LTV tester
- `remortgage-calculator-how-much-can-i-borrow.html` — three borrowing limits, lowest highlighted
- `shared-ownership-remortgage-calculator.html` — mortgage + rent + service charge + ground rent in one total
- `how-does-remortgaging-work.html` — 7-step guide
- `what-is-a-remortgage.html` — definition guide
- `about.html` — about / trust page

All calculators run in the browser (vanilla JS). All figures are estimates only — not financial advice.
Bank Rate chart data: `assets/bank-rate-2020-2026.csv` (Bank of England IADB, series IUDBEDR, Jan 2020–30 Nov 2026) is the chart's source file; it is excluded from the Vercel deploy by `.vercelignore`.
