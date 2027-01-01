FROM node:22-slim AS frontend
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN VITE_API_BASE_URL=/api/v1/ npm run build

FROM python:3.12-slim
ENV PYTHONUNBUFFERED=1 DJANGO_SETTINGS_MODULE=config.settings.production
WORKDIR /app/backend
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/ ./
COPY --from=frontend /app/dist /app/frontend/dist
RUN SECRET_KEY=build-only python manage.py collectstatic --noinput

# Migrations and seed data run on every start (the free plan has no pre-deploy step).
# createsuperuser fails harmlessly once the admin exists.
CMD ["sh", "-c", "python manage.py migrate --noinput && python manage.py seed_crm && { python manage.py createsuperuser --noinput || true; } && exec gunicorn config.wsgi --bind 0.0.0.0:${PORT:-10000} --workers 2 --timeout 60"]
