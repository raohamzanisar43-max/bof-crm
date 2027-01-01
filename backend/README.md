# Backend

See the root README for setup. For a quick start without PostgreSQL remove `DATABASE_URL` from `.env`: SQLite is used. Use PostgreSQL in production, because the money code relies on row locks that SQLite does not have.

| App | Holds |
| --- | --- |
| accounts | employees, departments, permissions, login, 2FA, login history |
| company | configuration, branding, countries, payment methods, KYC rules, emails, IP blacklist |
| clients | clients, tags, comments, reminders, documents, applications, emails, logs, import |
| tasks | the approval queue. `tasks.services.set_status` is the only way to settle a request |
| trading | platforms, account types, groups, symbols, accounts, trades, risk, revenue |
| funding | transactions, client payment methods, invoices, company wallet |
| ibs | campaigns, rebate rules, rebates, IB links, sales links |
| pamm | investor links, periods, performance fees |
| reports | dashboards, custom reports, notifications, table configuration |

## How money moves

1. `POST /transactions/` creates a pending transaction and its task. Nothing moves. Pending withdrawals reserve the funds.
2. Approving the task locks the task, the transaction and the accounts, checks the funds again, changes the balances and calls the trading gateway. Any error rolls everything back.
3. A settled task or transaction can never be settled again.

## Trading servers

`TRADING_GATEWAY` names the class that talks to MT4/MT5. Subclass `trading.services.TradingGateway` and set its path in `.env`. Without one, production refuses to change balances on MT platforms instead of pretending it worked. Your trade sync must call `trading.services.record_closed_trade(...)`, which also pays the rebates.

## Permissions

Permission names and ids are the ones of the old CRM. A view declares `feature` (read), `write_feature` and `action_features`. Client Access (Assigned / Filters / All) is applied in `clients.services.visible_clients`, and every client-related endpoint uses it.

## Cities

`python manage.py seed_crm --cities cities.csv` with the columns `country,city`.
