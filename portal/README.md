# Client portal

React 19, Vite, Tailwind 3. It is a separate app, so no employee code is ever sent to a client. It talks to `backend/portal` only.

```bash
# once, in backend/ with the virtual environment active
python manage.py migrate
python manage.py runserver

# in portal/
npm install
npm run dev          # http://localhost:3000
```

`CLIENT_PORTAL_URL` in `backend/.env` must be the address of this app. IB links, sales links, password emails and the CRM's "View Client Portal" button use it.

## Before clients can pay in

Django admin > Client portal > Deposit instructions: add your bank details or wallet address for each manual payment method. Without them the client is told to contact you before sending money.

## Settings (backend/.env)

| Key | Use |
| --- | --- |
| `PORTAL_REGISTRATION_OPEN` | `True` by default. `False` closes sign-up |
| `PORTAL_TRADING_URL` | "Open Platform" button. Hidden when empty |
| `PORTAL_CONTACT_EMAIL` | Contact Us page |
| `PORTAL_WITHDRAWAL_REQUIRES_VERIFICATION` | `True` by default |

The registration form, password rules, session timeout, hidden account details and blocked IPs come from the CRM's Config pages.

## Protection (CRM > Config)

- **Email code before registration**: Access > Verification Before Registration
- **ReCAPTCHA v2 checkbox**: enter both keys on the ReCAPTCHA tab and set Global Status, Portal Status and the page to Active. Without both keys it stays off. Login asks for it after "Enable After" failures
- **Two-step login**: each client turns it on under Edit Profile. Lost phone: check who is asking, then delete the row in Django admin > Client portal > Two-factor logins
- **Button colour and default theme**: Branding page, CTA colour and default theme

## Rules to confirm

| Rule | What the code does |
| --- | --- |
| Withdrawal | verified profile and an approved payment method |
| Transfer between currencies | refused: a client must not choose the exchange rate |
| Name and phone changes | "Change Info" task. Language, time zone and Telegram are saved at once |
| New account without an account type rule | wallets open at once (one per type), everything else becomes a task |
| Experts | PAMM trader accounts. Following creates a PAMM link task. Platforms > investor linking = Off hides them |
| Questionnaire | step 1 follows the live portal; steps 2 and 3 are placeholders (`backend/portal/questionnaire.py`) |

## Not included

- Card and online payments, and live prices or trade copying: these need your provider and MT4/MT5 connections
- Arabic and Spanish texts (`src/utils/texts.js`) should be read by a native speaker

## Production

Build with `VITE_API_BASE_URL=https://<api>/api/v1/portal/`, add the portal's address to `CORS_ALLOWED_ORIGINS`, and serve `index.html` for every path. Set `REMOTE_ADDR` in your proxy, because the sign-in limits count attempts per address. Uploaded documents must not be public under `/media/`: clients download theirs through the API.
