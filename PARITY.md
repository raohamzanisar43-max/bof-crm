# Comparison with the old CRM

The old CRM was read screen by screen with an operations login: page structure, columns, dialogs, lists and permissions. Its server code and database were not visible, so **rules that run on the server were rebuilt from what the screens show**.

## Checked

| Check | Result |
| --- | --- |
| 32 menu pages | all built |
| Labels and columns captured from the old CRM | 365 of 382 found in the new UI (text comparison, not behaviour) |
| UI against API | every URL, permission and column of 74 tables exists in the serializers |
| UI in a real browser with mock data | 40 pages, tabs and dialogs opened, no crash |
| Backend | static check of all models, serializers, filters and imports; the calculation tests for rebates, performance fees and 2FA pass |
| Backend with a database | migrations applied and 52 tests pass on SQLite; 79 tests, including the client portal, pass on PostgreSQL 16. Simultaneous withdrawals and approvals were tried there: the money moved once |

## Second visual pass

The old CRM was compared page by page again and the new UI adjusted: logo, header search, Material Design Icons (`@mdi/font`), sidebar, footer, table headers and buttons, dashboard layout, login page and per-page filters.
Third pass (tabs and dialogs) applied, then the remaining pages were re-read, the advanced FILTER dialog was rebuilt, and the Clients Center tabs, Branding presets, New Client, Custom Reports and invoice attachments were aligned. Invoice attachments are uploaded in Django admin. Still different:
- Trading Accounts client tab has no All Accounts / Config sub-tabs (old Config: "Platform Configuration", "Accounts Types Configuration"; its fields were not visible)
- Payment Methods tab: Expiration Date is blank (payment methods have no expiry); bank detail columns are hidden by default
- Config: Markup UPDATE ALL / UPDATE ALL BY GROUP replace the values on existing rows, and Portal RESET discards unsaved changes. Both meanings are assumed; confirm against the old CRM
- New Client "Clients" table fills after OPEN on a list
- Invoices rows have no PAY button (needs a payment provider)
- Live P/L "Yesterday Equity" comes from daily snapshots (`manage.py snapshot_equity`, run hourly by the deploy scheduler); days are UTC and "-" means no snapshot yet
- Campaign types IB P/L Sharing, Basic Rebates and Bonuses are hidden in the UI (the API remains)

## Rules that were inferred. Confirm each one against the old CRM

| Rule | What the new code does |
| --- | --- |
| Point/Lot rebate | value x point size x contract size x lots |
| "Distributed" rebate system | level 0 to the direct IB, unfilled levels to the top IB |
| PAMM performance fee | % of (end equity - start equity - net funding), no high-water mark |
| PAMM fee destination | paid to the trader account |
| Scalpers | trades closed within 3 minutes |
| WL / DTT share of revenue | the percentages in Config > Access |
| Rejecting a task | a reason is required, except for silent decline |
| Automatic verification | when every requirement of the KYC rule is approved |
| Client application | the questions are placeholders; the real questionnaire could not be read |
| Dashboard counters | the old CRM shows "-" for three of them; here they are counted |

## Not included

**Needs your provider accounts or API documents**
- MT4/MT5 connection, live prices, trade sync, closing orders from the CRM
- Payment gateways (Stripe, AO Pay, PayRetailers, CoinKade, Bof Pay) and paying invoices online
- Sumsub / Shufti checks, Ringover / Maqsam calls

**Config settings that are stored but change nothing yet**
- CRM login ReCAPTCHA (employees have 2FA and attempt limits), chat script and chat group, booking options and A/B markup switches, rebate issues email, PAMM split email, symbol suffix
- Branding: only the CTA colour and the default theme are applied, and only in the client portal

**Rules that could not be seen**
- Quarterly Bonus and Bonus Last Month, Omnibus Wallet A/B, automatic payout of bonus rules, IB P/L sharing calculation, rebates linked to single accounts
- The global auto-approve limit is stored but approves nothing
- Department filters "IB Statuses" and "Experts Traders"

**Smaller differences**
- QR code for links, rich-text email editor, "Possible Fix" in failed rebates, drill-down, slice colours and grouping inside report tables
- "Switch to new design": only the classic design was copied
- Opening another employee's CRM or a whitelabel's CRM. ACCESS WL opens the client's tasks instead
- Arabic and Spanish UI texts

**Left out on purpose**
- Showing trading passwords: they are emailed once and never stored
- `RegisterPage.jsx`: employees are created by a manager. Open sign-up would let anyone request CRM access

## File structure

As requested. Added where the old CRM needs more than three screens per domain: extra pages inside the domain folders, and in `components/ui` the files Chart, Tabs, Toast and ReorderModal. `company/management/commands` holds the seed command.

## Moving the data

No client data was copied. Ask for a database export of the old CRM; the import has to be written against its real tables.
