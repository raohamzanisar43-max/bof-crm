# CRM: Django REST Framework + React

- `backend/`: Django 5.2, DRF, JWT. One app per domain, business logic in `services.py`, every route in `api/urls.py`.
- `frontend/`: React 19, Vite, Tailwind 3.
- `portal/`: the client portal, a separate React app on port 3000. See `portal/README.md`.
- `PARITY.md`: what matches the old CRM, what differs and what is still open. Read it before going live.

## Run both halves

```bash
# 1. API on http://localhost:8000
cd backend
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env                                   # set SECRET_KEY and DATABASE_URL
python manage.py makemigrations                        # first time only, then commit the files
python manage.py migrate
python manage.py seed_crm                              # statuses, permissions, platforms, countries
python manage.py createsuperuser
python manage.py test

# 2. UI on http://localhost:5173
cd ../frontend
npm install
cp .env.example .env
npm run dev
```

Fictional demo clients (never in production): `python manage.py seed_crm --demo`
