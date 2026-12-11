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

Expo SDK 58 / React Native / TypeScript app for Ji. ChatGPT + Gemini together design (below) with Palmy Agent branding only — no ChatGPT/OpenAI/Google logos, and it does not claim to be ChatGPT or Gemini.
Main UI is **Chat / Plugin / Settings** only — there is no Screens list and no drawer More list (Ji, 2026-12-10). Chat has Palmy / WhatsApp / ChatGPT / Grok / Gemini modes. **Plugin is NOT in Settings** (Ji correction): like ChatGPT apps/plugins, tap the composer **+** button — the sheet has **Attach photo / Attach file**, then **Plugin** plus **Coding / Outlook / GitHub / TestFlight** directly, and Voice input — or use the drawer **Apps → Plugin** row. Plugin contains Coding, Outlook, GitHub, and TestFlight with real status. New chat is the pencil icon, top-right.

## Design — ChatGPT + Gemini together
- **Home (Gemini-style, from Ji's video reference, Palmy branding only):** near-black background, top-left menu, center **Palmy Auto** mode selector (Palmy / WhatsApp / ChatGPT / Grok / Gemini with accent dots), top-right new chat + **⋯** (Settings / Export chat history), gray user bubbles, plain assistant text, and a normal-height **one-row composer pill**: **+** on the left (Attach photo/file, **Plugin** + Coding/Outlook/GitHub/TestFlight, Voice input — ChatGPT-style, Plugin not in Settings), **Ask Palmy** (or **Ask WhatsApp** in WhatsApp mode) in the center, cool mic pill + gradient voice/send button on the right (below). The pill grows only with multiline text, up to a cap, then the text scrolls inside — never a tall empty oval with stacked buttons. The composer stays right above the keyboard, and opening the drawer dismisses the keyboard so the drawer footer/profile/settings stay visible. No usage/limit banner — Palmy has no real limit to show.
- **Drawer (Gemini-style, from Ji's video reference):** slides over the dimmed chat — **swipe left or right anywhere on the open drawer (over Library / Images / Scheduled / Students / Notebooks / chat history) or on the dimmed chat to close it and return to chat, tap the dimmed chat to close, and swipe right from the left edge of the screen to open it**; the drawer follows your finger and snaps open/closed, and vertical scrolling in the drawer/chat plus row taps still work (only horizontal-dominant swipes are claimed) — near-black, top **Palmy** wordmark + search icon (tap to open **Search chats**), then **New chat**, **Library** (real chats with attachments), **Images** (real chats with photos), **Scheduled** (honest: scheduling is not connected, nothing is scheduled), **Students** (real study/school chats), **Notebooks** (real saved coding drafts) with an **All** pill, then an **Apps → Plugin** row (Coding · Outlook · GitHub · TestFlight), then the full real chat history grouped **Today / Previous 7 days / Older**, and a fixed bottom profile/account row (Ji's real name/GitHub) with an honest **Free** pill — there is no paid Palmy plan to upgrade to — plus a Settings gear. Coding / Outlook / GitHub / TestFlight are only inside Plugin (composer **+** menu or drawer **Apps → Plugin**), not in Settings and not in a Screens list.
- **Cool mic + voice buttons (Ji's photo, 2026-12-10 — "Make these buttons better and cool"):** the mic is a sleek dark glass pill with a blue→purple→pink gradient sparkle accent and a clear white mic icon; tap it to record and the pill turns dark red with a **red pulsing dot + live timer** (tap again to stop and transcribe, Cancel in the recording bar still works). The voice/send button is a **blue→purple→pink gradient circle with glow/shadow**: white mic when the composer is empty (tap for voice), white send arrow when there is text or an attachment. Both buttons shrink with a press animation. The composer stays a normal-height one-row pill — the + menu (Attach photo/file, **Plugin**), drawer swipe, keyboard behavior, modes, attach, voice queue, Face ID, GitHub sign-in, widget, support email, and the Python/Fastify backend are unchanged. Test: empty composer shows sparkle mic pill + gradient mic circle → press each (it shrinks) → tap mic, allow microphone: red pulse + timer count up in the pill → tap mic again: transcribing, transcript lands in the composer → type text: gradient circle becomes a send arrow → attach a photo with no text: send arrow too → clear both: back to the white mic.
- **Chat:** gray user bubbles on the right, plain assistant text with a small gradient sparkle, typing state, attachment previews in the composer and chat, honest errors with Retry.
Drawer/home test: open Palmy Agent in Expo Go → top bar shows menu, **Palmy Auto**, new chat + **⋯** → composer is a normal one-row pill: **+** left, **Ask Palmy** center, cool mic pill + gradient voice/send button right (type several lines: it grows to a cap only) → tap **Ask Palmy**, keyboard opens with the composer right above it → tap menu while the keyboard is up: the keyboard closes and the near-black drawer slides over the dimmed chat with **Palmy** + search icon, New chat / Library / Images / Scheduled / Students / Notebooks / **All** (no Screens/More list), **Apps → Plugin**, your real chats, and your profile + **Free** pill + Settings gear at the bottom, fully visible above where the keyboard was (no Plugin button in the footer or in Settings) → tap **Images** (only chats with photos), **Scheduled** (honest not-connected note), **Notebooks** (your coding drafts), then **All** (full history back) → tap the search icon and search a chat → **swipe right (or left) on the drawer over Library/Images/Scheduled/Students/Notebooks/history: it closes back to chat; swipe right from the left edge: it opens again; tap the dimmed chat: it closes; scroll the drawer up/down: it still scrolls vertically** → tap **⋯** on home for Settings / Export → back in Chat tap composer **+** → Attach photo / Attach file / **Plugin** / Coding / Outlook / GitHub / TestFlight / Voice input → tap **Plugin** (or drawer **Apps → Plugin**) → Coding / Outlook / GitHub / TestFlight cards with real status. Confirm Settings has no Plugin row.
- **Settings:** Gemini-style grouped rounded cards + ChatGPT-style profile header, **Search settings**, and Account / Appearance / Voice & Chat / Privacy & Security / Data / Backend / Support / About groups (support email palmyflask@outlook.com). **Plugin is not in Settings** — it is in the composer **+** menu / drawer **Apps** row, like ChatGPT apps.
- All working features are unchanged: Palmy/Gemini live, Grok honestly not connected until `XAI_API_KEY` is set server-side, WhatsApp confirm-before-send, photo/file attach, voice input, saved GitHub sign-in, Face ID unlock, home-screen widget, Python agent, Fastify backend, and Google Cloud config (ready, not deployed).

## Settings
Settings is a clean dark grouped list in the style of modern mobile chat settings (ChatGPT/Gemini-style layout, Palmy Agent branding only — no OpenAI/Google logos): a profile/account header at the top (name Ji, GitHub avatar/username when signed in), a **Search settings** field that filters the rows, and rounded group cards with icon rows, values, chevrons, and toggles. Complex controls expand in place under their row. Every row works or honestly says it is not connected yet:
- **Account** — Name (editable, saved in SQLite) and GitHub sign-in/sign-out with saved sign-in status (secure storage; the device-flow code/approve steps expand under the GitHub row).
- **Appearance** — Theme (Dark selected; Light honestly says not available yet), **Larger text** toggle (real: bigger chat + settings text, saved in SQLite), and Home-screen widget status/steps (honest Expo Go limit).
- **Voice & Chat** — Voice input (expands with a **Use voice input** button that starts the real recorder in Chat) and Default mode (Palmy / WhatsApp / ChatGPT / Grok / Gemini, saved in SQLite; Palmy and Gemini are live, Grok is live once `XAI_API_KEY` is set server-side (honestly not connected until then), ChatGPT honestly says not connected yet).
- **Privacy & Security** — Face ID unlock toggle + exact status (**Face ID on** / **Face ID off** / **Face ID on — passcode fallback**), Approval rule (editable, saved in SQLite), and Data saved on device (SQLite + iOS Keychain explanation).
- **Data** — Chat history (real chat/message counts; opens the history drawer), **Export chat history** (real iOS share sheet; Ji picks where it goes), and Clear chat history (with confirmation).
- **Backend** — Palmy backend status (Override set / Auto (tunnel) / Not set) expanding to the Backend API URL override, Save, and Check backend (shows **Fastify + Python agent** status).
- **Support** — Email support (palmyflask@outlook.com) and Copy support email.
- **About** — Version, License (Palmy Flask LLC, see LICENSE.md), GitHub repository link, and the stack.

Test: menu (top-left) → **Settings** → check the profile header shows Ji (and the GitHub avatar/@username when signed in) → type "face" in Search settings (only Privacy & Security → Face ID unlock should show) → clear the search → toggle **Larger text** on, open Chat, and confirm message text is bigger → Settings → **Voice & Chat → Default mode** → pick a mode and confirm the checkmark moves → **Data → Export chat history** → the iOS share sheet opens (cancel it) → **Backend → Palmy backend → Check backend** → **Support → Email support** opens a mail draft (do not send unless you mean to).

## GitHub sign-in + Face ID unlock
- **Sign in with GitHub** (Plugin → GitHub, Settings, or the drawer Account row) uses GitHub's OAuth **device flow** with the public Client ID — no client secret in the app, and never paste a code/password/token into chat. The app shows a code, opens `github.com/login/device`, Ji approves there, and the app finishes by itself and shows his GitHub username/avatar.
- The sign-in is **saved in secure storage** (`expo-secure-store`, iOS Keychain), so closing and reopening the app keeps Ji signed in. On launch the saved token is re-checked with GitHub; an expired/revoked sign-in is cleared with a re-sign-in prompt. **Sign out** removes it from the iPhone. Tokens are never logged or committed.
- **Face ID unlock** (Settings toggle, `expo-local-authentication`): when on, the app locks when Ji leaves it and asks again on open/return; cancelling leaves it locked with a retry button — no fake success, and failures show the real iOS error code in plain words. Turning it off also requires authentication. The app **always tries real Face ID first** (`disableDeviceFallback: true`, biometrics-only, no passcode label). **Expo Go limit (the passcode photo):** Expo Go does not carry Palmy Agent's Face ID usage description, so biometrics-only auth is blocked there (`missing_usage_description`) and iOS shows "Enter iPhone passcode for Expo Go" — that passcode is **not Face ID** and is never labelled as Face ID. Only inside Expo Go, and only after that block, does the app retry with the labelled **passcode fallback**; an EAS build never falls back to passcode. Settings status says exactly **Face ID on**, **Face ID off**, or **Face ID on — passcode fallback** (the last one in Expo Go until a real Face ID success is recorded), and the lock button reads "Unlock — passcode fallback (Expo Go)" in that state. True Face ID needs an **EAS development/production build**: the Face ID usage description is already set for that build (`expo-local-authentication` plugin `faceIDPermission` + `ios.infoPlist.NSFaceIDUsageDescription` in `app.json`; `eas.json` has development/preview/production profiles). Settings shows the hardware/enrolled/types/runtime check. This is a passkey-*style* face unlock for this app, **not a true WebAuthn passkey**: true passkeys need a development/production build with native entitlements and cannot run in Expo Go.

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
Architecture (Ji: "Use Google console + Fastify + Typescript + python with the app. Python is for agent to work"): the app talks **only** to the **Fastify + TypeScript** backend in `backend/` (the API gateway — typed routes, structured logging with secret redaction, CORS, rate limiting 60/min, 12 MB body limit, structured `{error, code}` errors, Drizzle ORM database: SQLite local/dev, Postgres-ready schema/config). Fastify calls the **Python agent** in `agent/` (`agent/main.py`, clean standard-library Python — no pip installs) over HTTP for the agent work: Palmy/Gemini/Grok replies, voice transcription, attachment reading, WhatsApp send preparation/send, and coding/task planning. The app never calls Python directly and never holds an API key. If the Python agent is unreachable on this computer, chat/voice/WhatsApp fall back to the local server-side helper so local dev keeps working; health always reports both honestly. It is **not publicly deployed** — it runs on the computer hosting Expo (or on Google Cloud Run later, see below; then set that URL in Settings → Backend → Palmy backend → Backend API URL override).

Routes (app → Fastify):
- `GET /api/health`, `GET /api/connections` — Fastify + Python agent status and what is really connected
- `POST /api/chat` (alias `/api/palmy/chat`) — Palmy replies via the Python agent (server-side Gemini: helper on this computer, or `GEMINI_API_KEY` in the Python agent environment only — never in app/repo); readable attachments (photos, PDF, text, up to ~8 MB) included, metadata recorded in the backend DB
- `POST /api/gemini/chat` — Gemini mode replies through the same Python agent and existing server-side Gemini credential/model (no API key in the app or repo); same readable-attachment support and honest errors as Palmy mode
- `POST /api/grok/chat` — Grok mode replies through the Python agent to the xAI API (`XAI_API_KEY` server-side only — Google Cloud Secret Manager secret `xai-api-key`; never in the app, repo, or chat); PNG/JPEG photo + text-file attach, other files honestly stay on the iPhone; honest `503 not_connected` until Ji adds the key via the secure page / server env
- `POST /api/voice/transcribe` (alias `/api/palmy/transcribe`) — voice transcription by the Python agent
- `POST /api/whatsapp/prepare` — Python agent prepares a WhatsApp message only (never sends; `requiresApproval: true`)
- `POST /api/whatsapp/send` (alias `/api/palmy/whatsapp`) — approved Palmy Agent WhatsApp route to Ji himself, app confirms before every send, text only
- `POST /api/attachments` — attachment upload metadata; with base64 included, the Python agent reads/describes it (text excerpt for text/plain; file itself never stored)
- `POST /api/agent/plan` — Python coding/task planning (plans only, never executes; flags deploy/publish/send/spend steps as needing Ji's approval)
- `POST /api/github/verify` — verifies the saved GitHub session token with GitHub (token never stored/logged; login only recorded)
- `POST /api/outlook/status` / `POST /api/outlook/recent` / `POST /api/outlook/prepare` — Plugin → Outlook through the Python agent + Wally's connected Outlook route; all three first verify Ji's saved GitHub sign-in (`PALMY_GITHUB_LOGIN`, token never stored/logged). Status shows real mailbox(es) or the exact connect/reconnect next step, recent returns inbox summaries only, prepare never sends (Ji approval through Wally first)
- `POST /api/integrations/:name` — honest `501 not_connected` for ChatGPT / TestFlight until real connections exist (Grok too, until `XAI_API_KEY` is set server-side; then Grok is live via `POST /api/grok/chat`; Outlook points to Plugin → Outlook when connected)

Python agent routes (Fastify → Python only, `PYTHON_AGENT_URL`, default `http://127.0.0.1:8788`): `GET /health`, `POST /agent/chat`, `/agent/grok/chat`, `/agent/transcribe`, `/agent/attachments/read`, `/agent/whatsapp/prepare`, `/agent/whatsapp/send`, `/agent/plan`, `/agent/outlook/status`, `/agent/outlook/recent`, `/agent/outlook/prepare` (Wally's Outlook route, `OUTLOOK_MAIL_CLI`; prepare never sends). Optional `AGENT_SHARED_TOKEN` header check; on Cloud Run Fastify also sends a Google identity token (`PYTHON_AGENT_AUDIENCE`).

Run it (three terminals):
```
npm install
npm run agent            # Python agent on http://127.0.0.1:8788
npm run backend          # Fastify gateway on http://0.0.0.0:8787 (npm run dev = watch mode)
npx expo start --tunnel  # Metro forwards /api/* from the tunnel to the backend
```
Health check: `curl http://127.0.0.1:8787/api/health` (shows Fastify + Python agent) and `curl http://127.0.0.1:8788/health` — or in the app, Settings → Backend → Palmy backend → **Check backend**. Env placeholders: `backend/.env.example` + `agent/.env.example` (copy names into your server environment; never commit real values). Backend DB file `backend/data/palmy-agent.db` is git-ignored; regenerate migrations with `npm run backend:db:generate` (Postgres: `backend:db:generate:pg` with `DATABASE_URL` set).

## Google Cloud Console / Cloud Run (ready, NOT deployed)
Ready-to-use config lives in `deploy/google-cloud/` (`README.md` with the exact Console steps, `cloudbuild.yaml`, `python-service.yaml`, `backend-service.yaml`) plus `backend/Dockerfile` and `agent/Dockerfile`. **Nothing is deployed, no billing is enabled, and there is no deployed URL.** Plan: two Cloud Run services — `palmy-agent-backend` (Fastify gateway, the only URL the app uses) calling private `palmy-agent-python` (Python agent) with a Google identity token + shared token; images in Artifact Registry; `GEMINI_API_KEY` + `XAI_API_KEY` (secret `xai-api-key`) + `AGENT_SHARED_TOKEN` in Secret Manager; health checks on `GET /health` for both. Project choice is Ji's: existing `palmy-youtube` (under areturns15@gmail.com) or a new Palmy Agent project. **Ji must approve before each of these:** linking billing + budget alert, enabling Cloud Run/Artifact Registry/Cloud Build/Secret Manager APIs, building/pushing images, deploying either service, and making the backend publicly reachable for the iPhone app (anyone with that URL could call it — keep max instances low and the budget alert on). Honest limits in the cloud: WhatsApp send needs the helper on Ji's computer, so cloud health shows `whatsappSend: false` (preparation still works), and backend SQLite on Cloud Run is temporary until Postgres is approved/added. Full steps: [deploy/google-cloud/README.md](deploy/google-cloud/README.md).

## Live Palmy + Gemini + Grok replies
- **Palmy mode is live** through the backend above: the app POSTs the chat (last 12 messages) to the Fastify gateway, which calls the Python agent — auto-derived tunnel/dev origin (Metro forwards to the backend) or the Settings → Backend → Palmy backend → Backend API URL override. Typing state shows while waiting; user + assistant messages save to on-device SQLite; failures show the real error with a Retry button (no fake reply). Treat the tunnel/QR link as private: anyone with it could call the backend.
- **Gemini mode is live** through the Fastify gateway + Python agent above (`POST /api/gemini/chat`): mode selector Palmy / WhatsApp / ChatGPT / Grok / Gemini, "Gemini is typing…" while waiting, user + assistant messages save to on-device SQLite (history drawer labels the thread Gemini), readable photo/file attachments are included the same as Palmy mode, and failures show the real error with a Retry button. Settings → Voice & Chat → Default mode includes Gemini. No API key is in the app or repo — Gemini runs server-side with the existing credential/model.
- **WhatsApp mode is live** through the Python agent's approved Palmy Agent WhatsApp route (prepared by Python, sent after Ji confirms) (to Ji himself): the app asks Ji to confirm before every send, then shows the real sent/failed result. Text only — attachments stay on the iPhone and say so.
- **Photo/file attach is real** (`expo-image-picker` / `expo-document-picker`, Expo Go): preview in the composer with remove (✕), thumbnail/file label in the chat, metadata saved in SQLite/Drizzle (migration `0002`) and recorded by the backend. In Palmy and Gemini modes readable files are uploaded through the Fastify gateway to the Python agent with the message and Palmy/Gemini answers about them; other types/oversize stay on-device only and the app says so plainly — no fake upload.
- **Voice input is real** (`expo-audio` recorder, Expo Go): tap mic → recording bar with timer + Cancel → tap mic to stop → **Transcribing…** → audio is transcribed by the Python agent (through the Fastify gateway) → transcript lands in the composer for Ji to review/edit before sending. **Busy queue:** if Palmy/a chat reply is already working, transcription **queues and waits** (Fastify FIFO queue for heavy jobs; the Python agent handles concurrent transcription in threads and retries busy/high-demand answers) instead of failing with "Palmy is already working — nothing was added"; the app also retries the same recording automatically with backoff if it ever sees a 429 busy/rate-limited answer, showing "Transcribing… queued — Palmy is busy, waiting and retrying automatically." Permission denied / real transcription failure show the real error; nothing fake is inserted.
- **Outlook is connected through Wally** (Plugin → Outlook → **Connect Outlook**): the app calls Fastify → Python agent → Wally's connected Outlook Mail route on Wally's computer. No Microsoft password/token is in the app. Fastify first verifies Ji's saved GitHub sign-in and requires Ji's GitHub login, so only Ji's app can see status/mail. Connected shows the real mailbox name(s), **Show recent mail** (recent inbox summaries, bulk filtered, no message IDs/bodies), **Add another Outlook mailbox** when Wally offers it, and **Prepare an email (does not send)** — sends/writes need Ji approval through Wally before they ever run, so nothing is sent from the app. If Outlook is not connected / needs sign-in again, Connect Outlook shows the exact missing step and an **Open Microsoft sign-in** button when Wally returns one; if the backend/Python agent is unreachable it says to restart the 24/7 services — no dead “Not connected yet” popup.
- **ChatGPT / TestFlight stay honestly not connected** (backend returns `501 not_connected` with the reason). ChatGPT mode saves locally only and says why.
Chat messages (grouped into threads for the history drawer), coding drafts, and settings persist on-device in SQLite (`expo-sqlite`) through Drizzle ORM. Messages saved before threads existed keep a legacy thread via migration `0001_add-conversation-id.sql`.

## Grok mode (xAI)
- **Grok mode is wired live** through the Fastify gateway + Python agent (`POST /api/grok/chat` → Python `POST /agent/grok/chat` → `https://api.x.ai/v1/chat/completions`, model `XAI_MODEL`, default `grok-4`): mode selector Palmy / WhatsApp / ChatGPT / Grok / Gemini, "Grok is typing…" while waiting, user + assistant messages save to on-device SQLite (history drawer labels the thread Grok), and failures show the real error with a Retry button. Settings → Voice & Chat → Default mode includes Grok, and Settings → Backend → **Check backend** shows Grok connected/not connected (also in `GET /api/health` / `GET /api/connections`).
- **Attach:** PNG/JPEG photos are sent to xAI as image input and text files are inlined as text; other file types (PDF, HEIC, audio, …) are honestly not uploaded for Grok and stay on the iPhone only — the app says so. Voice input still transcribes on the Palmy backend into the composer, then sends as Grok text.
- **Key (Ji's step):** no xAI key is in the app, repo, or chat. **Ji must add the xAI API key via the secure page / server environment (`XAI_API_KEY` in the Python agent env; Google Cloud Secret Manager secret `xai-api-key`) before live Grok replies work.** Placeholders: `agent/.env.example` + `backend/.env.example` (backend value is only a local fallback if the Python agent is unreachable; on Cloud Run the key belongs to the Python agent only — see `deploy/google-cloud/`). Until the key is set, Grok mode honestly answers not connected and the message stays saved with Retry — no fake reply.
- Grok test: tap the mode name (top) → **Grok** → send "hi" → before the key is set: honest not-connected error + Retry; after Ji sets `XAI_API_KEY` server-side and Wally restarts the agent/backend/Expo: "Grok is typing…" then a live Grok reply (saved in SQLite; close/reopen and it is still there). Attach a PNG/JPEG photo in Grok mode and ask about it — Grok answers about the photo.

## Stack
- React Native + Expo SDK 58 + TypeScript
- SQLite (`expo-sqlite`) + Drizzle ORM — persistent local database for chats, coding drafts, and settings
- [pmndrs/zustand](https://github.com/pmndrs/zustand) (`zustand` package) — app state management: selected chat mode, UI/tab state, settings form state, and draft/composer state
- `expo-widgets` + `@expo/ui` — iPhone home-screen widget (small/medium/large; EAS development/production build only, not Expo Go)
- Fastify + TypeScript backend (`backend/`, API gateway) + Drizzle ORM (SQLite local/dev, Postgres-ready schema/config) — routing, CORS, rate limiting, attachments metadata, GitHub verify, health/connections
- Python agent (`agent/main.py`, standard library only) — Palmy/Gemini/Grok replies, voice transcription, attachment reading, WhatsApp preparation/send, coding/task planning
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

Expo Go note: `expo-sqlite`, Drizzle, Zustand, `expo-secure-store`, and `expo-local-authentication` (Face ID) work in Expo Go. The home-screen widget does **not** work in Expo Go — it needs an EAS development/production build (see "iPhone home-screen widget" above). GitHub sign-in, Palmy and Gemini live replies, WhatsApp mode, photo/file attach, and voice input are live; Grok live replies work once Ji adds `XAI_API_KEY` server-side (honestly not connected until then); Outlook connects in Plugin → Outlook through Wally (GitHub sign-in verified first; sends are prepare-only until Ji approves through Wally); ChatGPT/TestFlight actions are **not connected yet** — buttons say so honestly with the exact next step. No secrets/API keys/passwords are in the app code; the GitHub token lives only in secure storage on the iPhone. Sends/writes/invites/uploads require Ji approval before they ever run.

Test on iPhone: open Palmy Agent in Expo Go → stay in **Palmy Agent** mode → send "hi" → "Palmy is typing…" then a live reply (saved in SQLite; close/reopen and it is still there). Composer **+** → **Plugin** → GitHub: still signed in as before (or menu top-left → **Apps → Plugin**). Plugin test: composer **+** → **Outlook** → **Connect Outlook** → real mailbox status (or exact sign-in next step) → **Show recent mail**. Then Settings → Privacy & Security → turn on **Face ID unlock** → status reads exactly **Face ID on**, **Face ID off**, or (in Expo Go, where iOS shows the iPhone passcode for Expo Go instead of Face ID) **Face ID on — passcode fallback** → close/reopen: it asks again before showing the app. True Face ID needs an EAS development/production build.

Gemini test: tap the mode name (top) → **Gemini** → send "hi" → "Gemini is typing…" then a live Gemini reply (saved in SQLite; menu top-left shows the thread labelled Gemini; close/reopen and it is still there). Attach a photo in Gemini mode and ask about it — Gemini answers about the photo. Settings → Voice & Chat → Default mode → **Gemini** → checkmark moves; reopen the app and it opens in Gemini mode. ChatGPT still honestly says not connected; Grok says not connected until `XAI_API_KEY` is set on the server.

Attach/voice/WhatsApp test: tap **+ → Attach photo** → pick a photo → preview shows above the composer (✕ removes it) → type "what is this?" → send → Palmy answers about the photo. Tap **mic** → allow microphone → say a sentence → tap mic again → **Transcribing…** (queued automatically if Palmy is busy — no "already working" failure) → transcript appears in the composer → review → send. Tap the mode name → **WhatsApp** → type a message → send → confirm "Send on WhatsApp?" → the message arrives to Ji on WhatsApp via Palmy Agent and the app confirms it.

## Project structure
- `App.tsx` — screens/UI
- `db/schema.ts` — Drizzle SQLite schema (messages, coding_drafts, settings)
- `db/client.ts` — expo-sqlite + drizzle-orm/expo-sqlite client
- `drizzle/` — generated migrations (`migrations.js` + SQL), run on launch via `useMigrations`
- `drizzle.config.ts`, `metro.config.js`, `babel.config.js` — Drizzle/Expo SQL migration setup
- `store/useAppStore.ts` — pmndrs/zustand store (Chat/Plugin/Settings tab, Plugin section, chat mode, settings, and draft state)
- `lib/auth.ts` — GitHub OAuth device-flow sign-in (saved in `expo-secure-store`) + Face ID unlock (`expo-local-authentication`, Expo Go fallback + real error codes)
- `widgets/PalmyAgentWidget.tsx` — home-screen widget layout (`'widget'` directive, `@expo/ui/swift-ui`, quick-action deep links)
- `lib/widget.ts` — widget bridge: guarded lazy load (no-op in Expo Go/Android), status/last-chat snapshot push, `palmy-agent://` deep-link parsing
- `lib/palmy.ts` — backend client: Palmy + Gemini + Grok replies (+attachment upload), voice transcription, WhatsApp send, Outlook status/recent/prepare (GitHub-token gated), backend health check incl. Grok/Outlook connected/not connected (auto-derived tunnel origin + Settings → Backend API URL override)
- `lib/support.ts` — Settings → Support: support email (palmyflask@outlook.com), `mailto:` draft with safe prefilled template (app/iOS version only — no passwords/tokens/chat content), honest no-mail-app error, copy-email via `expo-clipboard`
- `backend/` — Fastify + TypeScript API gateway: `src/app.ts` routes (including `POST /api/gemini/chat`, `POST /api/grok/chat`, `/api/agent/plan`), `src/agent.ts` Python-agent HTTP client (Google identity token on Cloud Run), `src/palmy.ts` + `src/grok.ts` local fallbacks only, `src/db/` Drizzle schema/client (SQLite + Postgres-ready mirror), `drizzle/` migrations, `Dockerfile`, `.env.example` placeholders
- `agent/` — Python agent service: `main.py` (Palmy/Gemini/Grok chat, transcribe, attachment reading, WhatsApp prepare/send, coding/task planning, health), `tests/test_agent.py`, `Dockerfile`, `.env.example` placeholders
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
