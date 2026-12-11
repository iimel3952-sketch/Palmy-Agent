# Palmy Agent Python agent — Cloud Run image.
# Build context: agent/   docker build -t palmy-agent-python agent/
# Standard-library only, so no pip install step and no requirements file
# with dependencies. Secrets (GEMINI_API_KEY, AGENT_SHARED_TOKEN) are
# injected by Cloud Run from Secret Manager at runtime — never baked in.
FROM python:3.12-slim

WORKDIR /app
COPY main.py ./main.py

# Cloud Run sends traffic to $PORT (8080 by default); main.py honours it.
ENV AGENT_HOST=0.0.0.0 \
    PORT=8080
EXPOSE 8080

# Run as a non-root user.
RUN useradd --create-home agent
USER agent

HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD python3 -c "import urllib.request,os; urllib.request.urlopen('http://127.0.0.1:'+os.environ.get('PORT','8080')+'/health')" || exit 1

CMD ["python3", "main.py"]
