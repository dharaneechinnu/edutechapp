# Production image: gunicorn + whitenoise. Configure with env vars (see .env.example).
FROM python:3.13-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 DJANGO_ENV=production
WORKDIR /app
# fribidi lets Pillow shape Tamil (and other complex scripts) on certificates.
RUN apt-get update && apt-get install -y --no-install-recommends libfribidi0 && rm -rf /var/lib/apt/lists/*
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
# Uploads live on a volume mounted at /app/media; create it here so the app user owns it.
RUN useradd --create-home app && mkdir -p /app/media /app/staticfiles && chown -R app /app
USER app
EXPOSE 8000
# Migrations and static files run on start, since both need the production settings.
CMD ["sh", "-c", "python manage.py migrate --noinput && python manage.py collectstatic --noinput && gunicorn config.wsgi:application -c gunicorn.conf.py"]
