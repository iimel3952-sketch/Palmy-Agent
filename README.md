# Palmy Agent — React Native + Expo + SQLite + Drizzle + Zustand + Fastify backend + Python agent

[![Release](https://img.shields.io/github/v/release/iimel3952-sketch/Palmy-Agent?label=Release)](https://github.com/iimel3952-sketch/Palmy-Agent/releases)
[![Downloads](https://img.shields.io/github/downloads/iimel3952-sketch/Palmy-Agent/total?label=Downloads)](https://github.com/iimel3952-sketch/Palmy-Agent/releases)
![Expo SDK 58](https://img.shields.io/badge/Expo-SDK%2058-black)
![React Native](https://img.shields.io/badge/React%20Native-TypeScript-blue)
![SQLite](https://img.shields.io/badge/SQLite-Drizzle-green)
![Zustand](https://img.shields.io/badge/State-Zustand-purple)
![Backend](https://img.shields.io/badge/Backend-Fastify%20%2B%20TypeScript-black)
![Agent](https://img.shields.io/badge/Agent-Python-blue)
![Google Cloud](https://img.shields.io/badge/Google%20Cloud-Cloud%20Run%20ready%20(not%20deployed)-grey)
![iPhone](https://img.shields.io/badge/iPhone-Expo%20Go-black)

**Links:** [GitHub repository](https://github.com/iimel3952-sketch/Palmy-Agent) · [Latest release](https://github.com/iimel3952-sketch/Palmy-Agent/releases/latest) · [Expo](https://expo.dev) · [pmndrs/zustand](https://github.com/pmndrs/zustand)

![Palmy Agent app](docs/screenshot.png)

![Palmy Agent app modes](docs/palmy-agent.gif)

Expo SDK 58 / React Native / TypeScript app for Ji. Clean dark chat design in the style of the ChatGPT mobile app (near-black background, minimal top bar with mode selector, chat-history drawer, "What can I help with?" empty state with suggestion chips, user bubbles + plain-text replies, rounded pill composer) with Palmy Agent branding — no ChatGPT/OpenAI logos, and it does not claim to be ChatGPT.
Screens: Chat (Palmy / WhatsApp / ChatGPT / Grok / Gemini modes), Coding, Outlook, GitHub, TestFlight, Settings — all reachable from the history drawer (menu icon, top-left). New chat is the pencil icon, top-right.

## Settings
Settings is a clean dark grouped list in the style of modern mobile chat settings (ChatGPT/Gemini-style layout, Palmy Agent branding only — no OpenAI/Google logos): a profile/account header at the top (name Ji, GitHub avatar/username when signed in), a **Search settings** field that filters the rows, and rounded group cards with icon rows, values, chevrons, and toggles. Complex controls expand in place under their row. Every row works or honestly says it is not connected yet:
- **Account** — Name (editable, saved in SQLite) and GitHub sign-in/sign-out with saved sign-in status (secure storage; the device-flow code/approve steps expand under the GitHub row).
- **Appearance** — Theme (Dark selected; Light honestly says not available yet), **Larger text** toggle (real: bigger chat + settings text, saved in SQLite), and Home-screen widget status/steps (honest Expo Go limit).
- **Voice & Chat** — Voice input (expands with a **Use voice input** button that starts the real recorder in Chat) and Default mode (Palmy / WhatsApp / ChatGPT / Grok / Gemini, saved in SQLite; Palmy and Gemini are live, ChatGPT/Grok honestly say not connected yet).
- **Privacy & Security** — Face ID unlock toggle + status/details, Approval rule (editable, saved in SQLite), and Data saved on device (SQLite + iOS Keychain explanation).
- **Data** — Chat history (real chat/message counts; opens the history drawer), **Export chat history** (real iOS share sheet; Ji picks where it goes), and Clear chat history (with confirmation).
- **Backend** — Palmy backend status (Override set / Auto (tunnel) / Not set) expanding to the Backend API URL override, Save, and Check backend (shows **Fastify + Python agent** status).
- **Support** — Email support (palmyflask@outlook.com) and Copy support email.
- **About** — Version, License (Palmy Flask LLC, see LICENSE.md), GitHub repository link, and the stack.

Test: menu (top-left) → **Settings** → check the profile header shows Ji (and the GitHub avatar/@username when signed in) → type "face" in Search settings (only Privacy & Security → Face ID unlock should show) → clear the search → toggle **Larger text** on, open Chat, and confirm message text is bigger → Settings → **Voice & Chat → Default mode** → pick a mode and confirm the checkmark moves → **Data → Export chat history** → the iOS share sheet opens (cancel it) → **Backend → Palmy backend → Check backend** → **Support → Email support** opens a mail draft (do not send unless you mean to).

## GitHub sign-in + Face ID unlock
- **Sign in with GitHub** (GitHub screen, Settings, or the drawer Account row) uses GitHub's OAuth **device flow** with the public Client ID — no client secret in the app, and never paste a code/password/token into chat. The app shows a code, opens `github.com/login/device`, Ji approves there, and the app finishes by itself and shows his GitHub username/avatar.
- The sign-in is **saved in secure storage** (`expo-secure-store`, iOS Keychain), so closing and reopening the app keeps Ji signed in. On launch the saved token is re-checked with GitHub; an expired/revoked sign-in is cleared with a re-sign-in prompt. **Sign out** removes it from the iPhone. Tokens are never logged or committed.
- **Face ID unlock** (Settings toggle, `expo-local-authentication`): when on, the app locks when Ji leaves it and asks for Face ID on open/return; cancelling leaves it locked with a retry button — no fake success, and failures show the real iOS error code in plain words. Turning it off also requires Face ID. Expo Go fix: biometrics-only auth is blocked in Expo Go when the host app lacks Palmy Agent's Face ID usage description (`missing_usage_description`), so only then does the app retry with iOS trying Face ID first and offering the iPhone passcode as a labelled fallback. Settings shows the hardware/enrolled/types check. This is a passkey-*style* face unlock for this app, **not a true WebAuthn passkey**: true passkeys need a development/production build with native entitlements and cannot run in Expo Go.

## Support
- **Settings → Support → Email support** opens the iPhone mail app (`mailto:`) addressed to **palmyflask@outlook.com** with subject **"Palmy Agent support"** and a prefilled template: what is not working, the steps that led to it, what was expected, the app version, and the iOS version (plus a prompt to add the iPhone model). The user reviews and sends it themselves — nothing is sent automatically.
- The support address is shown under Settings → Support → Email support, with a **Copy support email** row (`expo-clipboard`). If no mail app is available on the iPhone, the app says so honestly and points to copying the address and emailing from any mail app/website.
- The template never includes passwords, sign-in codes, tokens, API keys, or private chat content, and Settings reminds users not to add them.
- Test: open Palmy Agent in Expo Go → menu (top-left) → **Settings** → **Support** → **Email support** → the mail app should open a draft to palmyflask@outlook.com, subject "Palmy Agent support", with the template filled in (do not send unless you mean to). Then **Copy support email** → paste into Notes/Mail to confirm it pastes `palmyflask@outlook.com`.

## iPhone home-screen widget
Palmy Agent has a real iOS home-screen widget (WidgetKit) built with the official **`expo-widgets`** + **`@expo/ui`** SwiftUI components — no hand-written Swift target to maintain; the config plugin in `app.json` generates the widget extension (`com.palmyflask.palmyagent.ExpoWidgetsTarget`, App Group `group.com.palmyflask.palmyagent`) during prebuild/EAS build. Layout: `widgets/PalmyAgentWidget.tsx`; app-side bridge: `lib/widget.ts`.
- **Sizes:** small, medium, large. Dark Palmy Agent branding, a status line (current mode + GitHub signed-in state), last chat (mode + title, medium/large), and quick actions that deep-link into the app: **New chat**, **Palmy**, **WhatsApp**, **ChatGPT**, **Grok**, **GitHub** (`palmy-agent://chat/new?mode=Palmy`, `palmy-agent://chat?mode=WhatsApp`, `palmy-agent://github`, … — handled in `App.tsx`; Face ID lock still applies on open). Tapping elsewhere on the widget opens a new Palmy chat.
- **Data:** the app pushes a plain snapshot (status + last chat title/mode + updated time) via `updateSnapshot` whenever chats/mode/GitHub sign-in change. No tokens, keys, or secrets ever go to the widget. The widget never fetches on its own — it shows the last snapshot the app sent, so open the app once after installing.
- **Honest limit: widgets do not run in Expo Go.** Expo Go does not include `expo-widgets`, so there is no widget to add from an Expo Go copy — the app detects Expo Go and the widget code is a safe no-op there (Settings says so plainly). The widget needs a **development or production (EAS) build** installed on the iPhone.

Build + add the widget:
```
npm install
npm install -g eas-cli
eas login
eas build --platform ios --profile development
# Say yes if EAS asks to create a provisioning profile for the widget
# extension (com.palmyflask.palmyagent.ExpoWidgetsTarget).
# For TestFlight/App Store: eas build --platform ios --profile production
```
Then: install that build on the iPhone → open Palmy Agent once (pushes the first snapshot) → long-press the Home Screen → **Edit** → **Add Widget** → **Palmy Agent** → pick small/medium/large → **Add Widget**. Tap **WhatsApp** on the widget: the app should open on the Chat tab in WhatsApp mode. Apple Developer enrollment/signing approval is Ji's step; the widget does not bypass it. Verified locally: `npm run check`, `npx expo config`, `npx expo export --platform ios`, and `npx expo prebuild --platform ios` generates `ios/ExpoWidgetsTarget/` with `PalmyAgentWidget.swift` (small/medium/large) — the generated `ios/` folder is git-ignored and regenerated by EAS (Continuous Native Generation), so it is not committed.

## Real backend (Fastify + TypeScript gateway + Python agent)
Architecture (Ji: "Use Google console + Fastify + Typescript + python with the app. Python is for agent to work"): the app talks **only** to the **Fastify + TypeScript** backend in `backend/` (the API gateway — typed routes, structured logging with secret redaction, CORS, rate limiting 60/min, 12 MB body limit, structured `{error, code}` errors, Drizzle ORM database: SQLite local/dev, Postgres-ready schema/config). Fastify calls the **Python agent** in `agent/` (`agent/main.py`, clean standard-library Python — no pip installs) over HTTP for the agent work: Palmy/Gemini replies, voice transcription, attachment reading, WhatsApp send preparation/send, and coding/task planning. The app never calls Python directly and never holds an API key. If the Python agent is unreachable on this computer, chat/voice/WhatsApp fall back to the local server-side helper so local dev keeps working; health always reports both honestly. It is **not publicly deployed** — it runs on the computer hosting Expo (or on Google Cloud Run later, see below; then set that URL in Settings → Backend → Palmy backend → Backend API URL override).

Routes (app → Fastify):
- `GET /api/health`, `GET /api/connections` — Fastify + Python agent status and what is really connected
- `POST /api/chat` (alias `/api/palmy/chat`) — Palmy replies via the Python agent (server-side Gemini: helper on this computer, or `GEMINI_API_KEY` in the Python agent environment only — never in app/repo); readable attachments (photos, PDF, text, up to ~8 MB) included, metadata recorded in the backend DB
- `POST /api/gemini/chat` — Gemini mode replies through the same Python agent and existing server-side Gemini credential/model (no API key in the app or repo); same readable-attachment support and honest errors as Palmy mode
- `POST /api/voice/transcribe` (alias `/api/palmy/transcribe`) — voice transcription by the Python agent
- `POST /api/whatsapp/prepare` — Python agent prepares a WhatsApp message only (never sends; `requiresApproval: true`)
- `POST /api/whatsapp/send` (alias `/api/palmy/whatsapp`) — approved Palmy Agent WhatsApp route to Ji himself, app confirms before every send, text only
- `POST /api/attachments` — attachment upload metadata; with base64 included, the Python agent reads/describes it (text excerpt for text/plain; file itself never stored)
- `POST /api/agent/plan` — Python coding/task planning (plans only, never executes; flags deploy/publish/send/spend steps as needing Ji's approval)
- `POST /api/github/verify` — verifies the saved GitHub session token with GitHub (token never stored/logged; login only recorded)
- `POST /api/integrations/:name` — honest `501 not_connected` for ChatGPT / Grok / Outlook / TestFlight until real connections exist

Python agent routes (Fastify → Python only, `PYTHON_AGENT_URL`, default `http://127.0.0.1:8788`): `GET /health`, `POST /agent/chat`, `/agent/transcribe`, `/agent/attachments/read`, `/agent/whatsapp/prepare`, `/agent/whatsapp/send`, `/agent/plan`. Optional `AGENT_SHARED_TOKEN` header check; on Cloud Run Fastify also sends a Google identity token (`PYTHON_AGENT_AUDIENCE`).

Run it (three terminals):
```
npm install
npm run agent            # Python agent on http://127.0.0.1:8788
npm run backend          # Fastify gateway on http://0.0.0.0:8787 (npm run dev = watch mode)
npx expo start --tunnel  # Metro forwards /api/* from the tunnel to the backend
```
Health check: `curl http://127.0.0.1:8787/api/health` (shows Fastify + Python agent) and `curl http://127.0.0.1:8788/health` — or in the app, Settings → Backend → Palmy backend → **Check backend**. Env placeholders: `backend/.env.example` + `agent/.env.example` (copy names into your server environment; never commit real values). Backend DB file `backend/data/palmy-agent.db` is git-ignored; regenerate migrations with `npm run backend:db:generate` (Postgres: `backend:db:generate:pg` with `DATABASE_URL` set).

## Google Cloud Console / Cloud Run (ready, NOT deployed)
Ready-to-use config lives in `deploy/google-cloud/` (`README.md` with the exact Console steps, `cloudbuild.yaml`, `python-service.yaml`, `backend-service.yaml`) plus `backend/Dockerfile` and `agent/Dockerfile`. **Nothing is deployed, no billing is enabled, and there is no deployed URL.** Plan: two Cloud Run services — `palmy-agent-backend` (Fastify gateway, the only URL the app uses) calling private `palmy-agent-python` (Python agent) with a Google identity token + shared token; images in Artifact Registry; `GEMINI_API_KEY` + `AGENT_SHARED_TOKEN` in Secret Manager; health checks on `GET /health` for both. Project choice is Ji's: existing `palmy-youtube` (under areturns15@gmail.com) or a new Palmy Agent project. **Ji must approve before each of these:** linking billing + budget alert, enabling Cloud Run/Artifact Registry/Cloud Build/Secret Manager APIs, building/pushing images, deploying either service, and making the backend publicly reachable for the iPhone app (anyone with that URL could call it — keep max instances low and the budget alert on). Honest limits in the cloud: WhatsApp send needs the helper on Ji's computer, so cloud health shows `whatsappSend: false` (preparation still works), and backend SQLite on Cloud Run is temporary until Postgres is approved/added. Full steps: [deploy/google-cloud/README.md](deploy/google-cloud/README.md).

## Live Palmy + Gemini replies
- **Palmy mode is live** through the backend above: the app POSTs the chat (last 12 messages) to the Fastify gateway, which calls the Python agent — auto-derived tunnel/dev origin (Metro forwards to the backend) or the Settings → Backend → Palmy backend → Backend API URL override. Typing state shows while waiting; user + assistant messages save to on-device SQLite; failures show the real error with a Retry button (no fake reply). Treat the tunnel/QR link as private: anyone with it could call the backend.
- **Gemini mode is live** through the Fastify gateway + Python agent above (`POST /api/gemini/chat`): mode selector Palmy / WhatsApp / ChatGPT / Grok / Gemini, "Gemini is typing…" while waiting, user + assistant messages save to on-device SQLite (history drawer labels the thread Gemini), readable photo/file attachments are included the same as Palmy mode, and failures show the real error with a Retry button. Settings → Voice & Chat → Default mode includes Gemini. No API key is in the app or repo — Gemini runs server-side with the existing credential/model.
- **WhatsApp mode is live** through the Python agent's approved Palmy Agent WhatsApp route (prepared by Python, sent after Ji confirms) (to Ji himself): the app asks Ji to confirm before every send, then shows the real sent/failed result. Text only — attachments stay on the iPhone and say so.
- **Photo/file attach is real** (`expo-image-picker` / `expo-document-picker`, Expo Go): preview in the composer with remove (✕), thumbnail/file label in the chat, metadata saved in SQLite/Drizzle (migration `0002`) and recorded by the backend. In Palmy and Gemini modes readable files are uploaded through the Fastify gateway to the Python agent with the message and Palmy/Gemini answers about them; other types/oversize stay on-device only and the app says so plainly — no fake upload.
- **Voice input is real** (`expo-audio` recorder, Expo Go): tap mic → recording bar with timer + Cancel → tap mic to stop → audio is transcribed by the Python agent (through the Fastify gateway) → transcript lands in the composer for Ji to review/edit before sending. Permission denied / transcription failure show the real error; nothing fake is inserted.
- **ChatGPT / Grok / Outlook / TestFlight stay honestly not connected** (backend returns `501 not_connected` with the reason). Those modes save locally only and say why.
Chat messages (grouped into threads for the history drawer), coding drafts, and settings persist on-device in SQLite (`expo-sqlite`) through Drizzle ORM. Messages saved before threads existed keep a legacy thread via migration `0001_add-conversation-id.sql`.

## Stack
- React Native + Expo SDK 58 + TypeScript
- SQLite (`expo-sqlite`) + Drizzle ORM — persistent local database for chats, coding drafts, and settings
- [pmndrs/zustand](https://github.com/pmndrs/zustand) (`zustand` package) — app state management: selected chat mode, UI/tab state, settings form state, and draft/composer state
- `expo-widgets` + `@expo/ui` — iPhone home-screen widget (small/medium/large; EAS development/production build only, not Expo Go)
- Fastify + TypeScript backend (`backend/`, API gateway) + Drizzle ORM (SQLite local/dev, Postgres-ready schema/config) — routing, CORS, rate limiting, attachments metadata, GitHub verify, health/connections
- Python agent (`agent/main.py`, standard library only) — Palmy/Gemini replies, voice transcription, attachment reading, WhatsApp preparation/send, coding/task planning
- Google Cloud ready (not deployed): Cloud Run Dockerfiles for both services, Artifact Registry + Cloud Build config, Secret Manager env — see `deploy/google-cloud/`
The GitHub repository is the source of truth for the latest app code. Release archives, when provided, belong only on the GitHub Releases page; no zip is stored in the repository.

## Test on iPhone right now (Expo Go)
1. On your computer, run `git clone https://github.com/iimel3952-sketch/Palmy-Agent.git`, then open the cloned `Palmy-Agent` folder in VS Code.
2. Install Node.js LTS if needed, then in VS Code Terminal run:
   ```
   npm install
   npm run agent
   npm run backend
   npx expo start --tunnel
   ```
   (Python agent, backend, and Expo in separate terminals. Settings → Backend → Palmy backend → Check backend should say Backend OK with Fastify + Python agent connected.)
3. Install **Expo Go** from the App Store on your iPhone.
4. Put iPhone + computer on the same Wi-Fi. Scan the QR code in the terminal with the iPhone Camera, then open in Expo Go.
   - If Wi-Fi blocks it: `npx expo start --tunnel`
5. Test persistence: send a chat message, save a coding draft, change Settings, close/reopen — data stays (SQLite).

Expo Go note: `expo-sqlite`, Drizzle, Zustand, `expo-secure-store`, and `expo-local-authentication` (Face ID) work in Expo Go. The home-screen widget does **not** work in Expo Go — it needs an EAS development/production build (see "iPhone home-screen widget" above). GitHub sign-in, Palmy and Gemini live replies, WhatsApp mode, photo/file attach, and voice input are live; ChatGPT/Grok/Outlook/TestFlight actions are **not connected yet** — buttons say so honestly. No secrets/API keys/passwords are in the app code; the GitHub token lives only in secure storage on the iPhone. Sends/writes/invites/uploads require Ji approval before they ever run.

Test on iPhone: open Palmy Agent in Expo Go → stay in **Palmy Agent** mode → send "hi" → "Palmy is typing…" then a live reply (saved in SQLite; close/reopen and it is still there). Menu (top-left) → GitHub: still signed in as before. Then Settings → Privacy & Security → turn on **Face ID unlock** → it should prompt for Face ID (in Expo Go iOS may offer the iPhone passcode fallback, labelled) → close/reopen: it asks again before showing the app.

Gemini test: tap the mode name (top) → **Gemini** → send "hi" → "Gemini is typing…" then a live Gemini reply (saved in SQLite; menu top-left shows the thread labelled Gemini; close/reopen and it is still there). Attach a photo in Gemini mode and ask about it — Gemini answers about the photo. Settings → Voice & Chat → Default mode → **Gemini** → checkmark moves; reopen the app and it opens in Gemini mode. ChatGPT/Grok still honestly say not connected.

Attach/voice/WhatsApp test: tap **+ → Attach photo** → pick a photo → preview shows above the composer (✕ removes it) → type "what is this?" → send → Palmy answers about the photo. Tap **mic** → allow microphone → say a sentence → tap mic again → transcript appears in the composer → review → send. Tap the mode name → **WhatsApp** → type a message → send → confirm "Send on WhatsApp?" → the message arrives to Ji on WhatsApp via Palmy Agent and the app confirms it.

## Project structure
- `App.tsx` — screens/UI
- `db/schema.ts` — Drizzle SQLite schema (messages, coding_drafts, settings)
- `db/client.ts` — expo-sqlite + drizzle-orm/expo-sqlite client
- `drizzle/` — generated migrations (`migrations.js` + SQL), run on launch via `useMigrations`
- `drizzle.config.ts`, `metro.config.js`, `babel.config.js` — Drizzle/Expo SQL migration setup
- `store/useAppStore.ts` — pmndrs/zustand store (chat mode, UI, settings, and draft state)
- `lib/auth.ts` — GitHub OAuth device-flow sign-in (saved in `expo-secure-store`) + Face ID unlock (`expo-local-authentication`, Expo Go fallback + real error codes)
- `widgets/PalmyAgentWidget.tsx` — home-screen widget layout (`'widget'` directive, `@expo/ui/swift-ui`, quick-action deep links)
- `lib/widget.ts` — widget bridge: guarded lazy load (no-op in Expo Go/Android), status/last-chat snapshot push, `palmy-agent://` deep-link parsing
- `lib/palmy.ts` — backend client: Palmy + Gemini replies (+attachment upload), voice transcription, WhatsApp send, backend health check (auto-derived tunnel origin + Settings → Backend API URL override)
- `lib/support.ts` — Settings → Support: support email (palmyflask@outlook.com), `mailto:` draft with safe prefilled template (app/iOS version only — no passwords/tokens/chat content), honest no-mail-app error, copy-email via `expo-clipboard`
- `backend/` — Fastify + TypeScript API gateway: `src/app.ts` routes (including `POST /api/gemini/chat`, `/api/agent/plan`), `src/agent.ts` Python-agent HTTP client (Google identity token on Cloud Run), `src/palmy.ts` local fallback only, `src/db/` Drizzle schema/client (SQLite + Postgres-ready mirror), `drizzle/` migrations, `Dockerfile`, `.env.example` placeholders
- `agent/` — Python agent service: `main.py` (chat, transcribe, attachment reading, WhatsApp prepare/send, coding/task planning, health), `tests/test_agent.py`, `Dockerfile`, `.env.example` placeholders
- `deploy/google-cloud/` — Google Cloud Console steps + Cloud Run/Artifact Registry/Cloud Build/Secret Manager config (ready, not deployed)
- `server/backend-proxy.js` — Metro forwarder only: `/api/*` from the Expo tunnel to the backend on this computer (no logic, no keys)
- `eas.json` — EAS build profiles

After changing `db/schema.ts`, regenerate migrations: `npm run db:generate`

## Checks
```
npm run check                  # app + backend typecheck + Python agent tests
npm run agent:test             # Python agent offline tests only
curl http://127.0.0.1:8787/api/health   # Fastify + Python agent (npm run agent + npm run backend)
curl http://127.0.0.1:8788/health       # Python agent only
npx expo export --platform ios
npx expo-doctor
```

## TestFlight / EAS (not live yet)
Not on TestFlight/App Store. Blockers: Apple Developer Program enrollment (Ji, existing Apple ID), App Store Connect app record for `com.palmyflask.palmyagent`, then:
```
npm install -g eas-cli
eas login
eas build --platform ios --profile production
eas submit --platform ios
```
EAS can build/sign in the cloud (no Mac required for the build), but Apple account/enrollment/approval steps are Ji's. Do not claim TestFlight availability until Apple shows the build in App Store Connect.

## License
See [LICENSE.md](LICENSE.md) — Copyright © 2026 Palmy Flask LLC. All rights reserved.
