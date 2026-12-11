# Palmy Agent on Google Cloud (Cloud Run) — setup, not deployed

**Status: NOT deployed. Nothing here has been run against Google Cloud,
no billing has been enabled, and there is no deployed URL.** These files
are the ready-to-use config + the exact Google Cloud Console steps.
Ji approves each spending/deploy step before anyone runs it.

Architecture on Google Cloud:

```
Expo app ──HTTPS──▶ palmy-agent-backend   (Cloud Run, Fastify + TypeScript gateway)
                         │  HTTPS + Google identity token + x-agent-token
                         ▼
                    palmy-agent-python    (Cloud Run, private, Python agent)
                         │
                         ▼
                    Gemini API (GEMINI_API_KEY from Secret Manager)
```

- The app talks to Fastify only. Fastify calls the Python agent for
  replies, voice transcription, attachment reading, WhatsApp
  preparation, and coding/task planning.
- The Python agent service stays **private** (no unauthenticated
  access). Fastify sends a Google identity token
  (`PYTHON_AGENT_AUDIENCE` = the Python service URL) plus the optional
  shared token. Grant the backend's service account
  `roles/run.invoker` on the Python service only.
- **WhatsApp send does not work on Cloud Run yet**: the approved
  WhatsApp route is the helper on Ji's computer, which is not in the
  cloud image. Preparation works; health will honestly show
  `whatsappSend: false` in the cloud. Locally it still works.
- Backend SQLite on Cloud Run (`DATABASE_PATH=/tmp/palmy-agent.db`) is
  temporary — attachment metadata/event logs reset when the instance
  restarts. Durable data needs Postgres (e.g. Cloud SQL) later; that is
  a separate cost/approval decision. Chat history lives on the iPhone.

## Project choice (Ji decides)

- Existing project: **`palmy-youtube`** (under areturns15@gmail.com),
  already used for YouTube. Reusing it mixes YouTube + Palmy Agent
  billing/APIs in one project.
- Or a new project, e.g. **`palmy-agent`**, cleaner billing/permissions
  but needs its own billing link.
- Either way, sign in to Google Cloud Console as the project owner.
  Never paste passwords, API keys, or tokens into chat or this repo —
  secrets go into Secret Manager in the Console only.

## Exact Console steps (approval gates marked ⛔)

1. ⛔ **Billing**: Console → Billing → link a billing account to the
   chosen project. Cloud Run/Artifact Registry/Cloud Build/Secret
   Manager can cost money (small at this scale, but not zero).
   Set a budget alert first: Billing → Budgets & alerts → create a
   small monthly budget with email alerts.
2. ⛔ **Enable APIs**: Console → APIs & Services → Enable:
   Cloud Run API, Artifact Registry API, Cloud Build API,
   Secret Manager API.
3. **Region**: pick one and use it everywhere (suggested
   `us-central1`; closest regions to Florida also work — Ji's choice).
4. **Artifact Registry**: Console → Artifact Registry → Create
   repository → Docker → name `palmy-agent` → same region.
5. **Service accounts**: Console → IAM & Admin → Service Accounts →
   create `palmy-agent-backend` and `palmy-agent-python`.
   - `palmy-agent-python`: Secret Manager Secret Accessor on the two
     secrets below (grant per-secret, not project-wide, if possible).
   - `palmy-agent-backend`: Secret Manager Secret Accessor on
     `agent-shared-token` only, plus Cloud Run Invoker
     (`roles/run.invoker`) on the `palmy-agent-python` service only
     (grant after that service exists, step 8).
6. **Secrets**: Console → Security → Secret Manager → Create secret:
   - `gemini-api-key` — the Gemini API key value (paste in Console
     only).
   - `agent-shared-token` — a long random value Ji/Wally generates;
     both services read it. (Optional but recommended.)
7. ⛔ **Build + push images** (Cloud Build minutes + registry storage
   can cost): from the repo root, after Ji approves —
   `gcloud builds submit --config deploy/google-cloud/cloudbuild.yaml --substitutions=_REGION=us-central1,_REPOSITORY=palmy-agent .`
   This builds `backend/Dockerfile` and `agent/Dockerfile` and pushes
   `palmy-agent-backend` + `palmy-agent-python` images. It does **not**
   deploy anything.
8. ⛔ **Deploy the Python agent first** (private): Console → Cloud Run
   → Create service → image `palmy-agent-python` → region as chosen →
   Authentication: **Require authentication** → service account
   `palmy-agent-python` → min instances 0, max instances 2 →
   environment variables/secrets from the table below → Create.
   Copy its real service URL from the Console (do not guess one).
   Equivalent file: `python-service.yaml` (fill placeholders first).
9. **Grant invoker**: Cloud Run → `palmy-agent-python` → Permissions →
   Add principal `palmy-agent-backend@PROJECT_ID.iam.gserviceaccount.com`
   with role Cloud Run Invoker.
10. ⛔ **Deploy the Fastify backend**: Console → Cloud Run → Create
    service → image `palmy-agent-backend` → same region → service
    account `palmy-agent-backend` → min instances 0, max instances 2 →
    env/secrets below, with `PYTHON_AGENT_URL` and
    `PYTHON_AGENT_AUDIENCE` both set to the Python service URL from
    step 8.
    - ⛔ **Public access decision**: the iPhone app has no Google
      sign-in, so for the app to reach the backend this service must
      allow unauthenticated invocations. Anyone who learns the URL
      could call it and use Gemini quota (rate limit is 60/min).
      Ji must approve making it public, keep max instances low, and
      keep the budget alert on. Treat the URL as private.
    Equivalent file: `backend-service.yaml` (fill placeholders first).
11. **Verify health** (real URLs from the Console only):
    - `curl https://<backend-url>/api/health` → Fastify OK and
      `pythonAgent.ok: true`.
    - Python health is private; check it in Console → Cloud Run →
      `palmy-agent-python` → Logs/metrics, or with an identity token.
12. **Point the app at it**: Palmy Agent → Settings → Backend →
    Palmy backend → Backend API URL override = the backend URL →
    Check backend → should show Fastify + Python agent connected.
    Then send a Palmy and a Gemini test message.
13. **Stop costs**: Console → Cloud Run → delete both services (and
    Artifact Registry images) any time; min instances 0 means no idle
    instance cost while unused, but stored images/secrets can still
    cost a little.

## Environment variables

Python agent (`palmy-agent-python`) — see `agent/.env.example`:

| Name | Value |
| --- | --- |
| `PORT` | set by Cloud Run (8080) |
| `GEMINI_API_KEY` | Secret Manager `gemini-api-key` |
| `GEMINI_MODEL` | `gemini-2.5-flash` |
| `AGENT_SHARED_TOKEN` | Secret Manager `agent-shared-token` |
| `PALMY_GEMINI_PYTHON` / `PALMY_GEMINI_HELPER` | leave empty in cloud |

Fastify backend (`palmy-agent-backend`) — see `backend/.env.example`:

| Name | Value |
| --- | --- |
| `PORT` | set by Cloud Run (8080) |
| `HOST` | `0.0.0.0` |
| `PYTHON_AGENT_URL` | Python service URL from step 8 |
| `PYTHON_AGENT_AUDIENCE` | same URL |
| `AGENT_SHARED_TOKEN` | Secret Manager `agent-shared-token` |
| `DATABASE_PATH` | `/tmp/palmy-agent.db` (temporary; see above) |
| `CORS_ORIGINS` | `*` for now (app is not a browser origin) |
| `GEMINI_API_KEY` | **not set** on the gateway in cloud |
| `LOG_LEVEL` | `info` |

## Files here

- `cloudbuild.yaml` — build + push both images (no deploy step).
- `python-service.yaml` / `backend-service.yaml` — Cloud Run service
  definitions with `PROJECT_ID` / `REGION` / URL placeholders to fill
  in the Console values. Placeholders are not real URLs.
- `../../backend/Dockerfile`, `../../agent/Dockerfile` — the images.
  Health checks: both services answer `GET /health`; the backend's
  also reports Python agent status.

## Local dev (unchanged, no Google Cloud needed)

```
npm run agent            # Python agent on http://127.0.0.1:8788
npm run backend          # Fastify gateway on http://0.0.0.0:8787
npx expo start --tunnel  # app talks to Fastify through the tunnel
curl http://127.0.0.1:8787/api/health
```
