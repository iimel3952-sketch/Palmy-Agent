# Palmy Agent — React Native + Expo + SQLite + Drizzle + Zustand

[![Release](https://img.shields.io/github/v/release/iimel3952-sketch/Palmy-Agent?label=Release)](https://github.com/iimel3952-sketch/Palmy-Agent/releases)
[![Downloads](https://img.shields.io/github/downloads/iimel3952-sketch/Palmy-Agent/total?label=Downloads)](https://github.com/iimel3952-sketch/Palmy-Agent/releases)
![Expo SDK 58](https://img.shields.io/badge/Expo-SDK%2058-black)
![React Native](https://img.shields.io/badge/React%20Native-TypeScript-blue)
![SQLite](https://img.shields.io/badge/SQLite-Drizzle-green)
![Zustand](https://img.shields.io/badge/State-Zustand-purple)
![iPhone](https://img.shields.io/badge/iPhone-Expo%20Go-black)

**Links:** [GitHub repository](https://github.com/iimel3952-sketch/Palmy-Agent) · [Latest release](https://github.com/iimel3952-sketch/Palmy-Agent/releases/latest) · [Expo](https://expo.dev) · [pmndrs/zustand](https://github.com/pmndrs/zustand)

![Palmy Agent app](docs/screenshot.png)

![Palmy Agent app modes](docs/palmy-agent.gif)

Expo SDK 58 / React Native / TypeScript app for Ji. Clean dark chat design in the style of the ChatGPT mobile app (near-black background, minimal top bar with mode selector, chat-history drawer, "What can I help with?" empty state with suggestion chips, user bubbles + plain-text replies, rounded pill composer) with Palmy Agent branding — no ChatGPT/OpenAI logos, and it does not claim to be ChatGPT.
Screens: Chat (Palmy / WhatsApp / ChatGPT / Grok modes), Coding, Outlook, GitHub, TestFlight, Settings — all reachable from the history drawer (menu icon, top-left). New chat is the pencil icon, top-right.

## GitHub sign-in + Face ID unlock
- **Sign in with GitHub** (GitHub screen, Settings, or the drawer Account row) uses GitHub's OAuth **device flow** with the public Client ID — no client secret in the app, and never paste a code/password/token into chat. The app shows a code, opens `github.com/login/device`, Ji approves there, and the app finishes by itself and shows his GitHub username/avatar.
- The sign-in is **saved in secure storage** (`expo-secure-store`, iOS Keychain), so closing and reopening the app keeps Ji signed in. On launch the saved token is re-checked with GitHub; an expired/revoked sign-in is cleared with a re-sign-in prompt. **Sign out** removes it from the iPhone. Tokens are never logged or committed.
- **Face ID unlock** (Settings toggle, `expo-local-authentication`): when on, the app locks when Ji leaves it and asks for Face ID on open/return; cancelling leaves it locked with a retry button — no fake success, and failures show the real iOS error code in plain words. Turning it off also requires Face ID. Expo Go fix: biometrics-only auth is blocked in Expo Go when the host app lacks Palmy Agent's Face ID usage description (`missing_usage_description`), so only then does the app retry with iOS trying Face ID first and offering the iPhone passcode as a labelled fallback. Settings shows the hardware/enrolled/types check. This is a passkey-*style* face unlock for this app, **not a true WebAuthn passkey**: true passkeys need a development/production build with native entitlements and cannot run in Expo Go.

## Live Palmy replies
- **Palmy mode is live**: the app POSTs the chat (last 12 messages) to `/api/palmy/chat` on the same tunnel/dev-server origin Expo Go loaded the bundle from (auto-derived; override in Settings → Palmy live replies → Reply server). `server/palmy-proxy.js` runs only on the computer hosting `npx expo start` (Metro middleware in `metro.config.js`) and reuses the server-side Palmy Agent Gemini helper/credential there — **no API key or secret is in the app or this repo**. Typing state shows while waiting; user + assistant messages save to SQLite; failures show the real error with a Retry button (no fake reply). Treat the tunnel/QR link as private: anyone with it could call the reply endpoint.
- **WhatsApp mode is live** through the approved Palmy Agent WhatsApp route on the server (`POST /api/palmy/whatsapp` → helper `notify`, to Ji himself): the app asks Ji to confirm before every send, then shows the real sent/failed result. Text only — attachments stay on the iPhone and say so. No recipient id or provider result is returned to the phone.
- **Photo/file attach is real** (`expo-image-picker` / `expo-document-picker`, Expo Go): preview in the composer with remove (✕), thumbnail/file label in the chat, metadata saved in SQLite/Drizzle (migration `0002`). In Palmy mode readable files (photos, PDF, text, up to 8 MB) are uploaded to the reply server with the message and Palmy answers about them; other types/oversize stay on-device only and the app + prompt say so plainly — no fake upload.
- **Voice input is real** (`expo-audio` recorder, Expo Go): tap mic → recording bar with timer + Cancel → tap mic to stop → audio is transcribed server-side (`POST /api/palmy/transcribe`, Gemini on the server, no key in app) → transcript lands in the composer for Ji to review/edit before sending. Permission denied / transcription failure show the real error; nothing fake is inserted.
- **ChatGPT / Grok stay honestly not connected**: ChatGPT needs OpenAI API access/credits, Grok needs xAI API access via the secure page. Those modes save locally only and say why.
Chat messages (grouped into threads for the history drawer), coding drafts, and settings persist on-device in SQLite (`expo-sqlite`) through Drizzle ORM. Messages saved before threads existed keep a legacy thread via migration `0001_add-conversation-id.sql`.

## Stack
- React Native + Expo SDK 58 + TypeScript
- SQLite (`expo-sqlite`) + Drizzle ORM — persistent local database for chats, coding drafts, and settings
- [pmndrs/zustand](https://github.com/pmndrs/zustand) (`zustand` package) — app state management: selected chat mode, UI/tab state, settings form state, and draft/composer state
The earlier SwiftUI source/zip and GitHub repo https://github.com/iimel3952-sketch/Palmy-Agent are preserved separately — not overwritten.

## Test on iPhone right now (Expo Go)
1. On your computer, unzip this project and open the folder in VS Code.
2. Install Node.js LTS if needed, then in VS Code Terminal run:
   ```
   npm install
   npx expo start
   ```
3. Install **Expo Go** from the App Store on your iPhone.
4. Put iPhone + computer on the same Wi-Fi. Scan the QR code in the terminal with the iPhone Camera, then open in Expo Go.
   - If Wi-Fi blocks it: `npx expo start --tunnel`
5. Test persistence: send a chat message, save a coding draft, change Settings, close/reopen — data stays (SQLite).

Expo Go note: `expo-sqlite`, Drizzle, Zustand, `expo-secure-store`, and `expo-local-authentication` (Face ID) work in Expo Go. GitHub sign-in, Palmy live replies, WhatsApp mode, photo/file attach, and voice input are live; ChatGPT/Grok/Outlook/TestFlight actions are **not connected yet** — buttons say so honestly. No secrets/API keys/passwords are in the app code; the GitHub token lives only in secure storage on the iPhone. Sends/writes/invites/uploads require Ji approval before they ever run.

Test on iPhone: open Palmy Agent in Expo Go → stay in **Palmy Agent** mode → send "hi" → "Palmy is typing…" then a live reply (saved in SQLite; close/reopen and it is still there). Menu (top-left) → GitHub: still signed in as before. Then Settings → turn on **Face ID unlock** → it should prompt for Face ID (in Expo Go iOS may offer the iPhone passcode fallback, labelled) → close/reopen: it asks again before showing the app.

Attach/voice/WhatsApp test: tap **+ → Attach photo** → pick a photo → preview shows above the composer (✕ removes it) → type "what is this?" → send → Palmy answers about the photo. Tap **mic** → allow microphone → say a sentence → tap mic again → transcript appears in the composer → review → send. Tap the mode name → **WhatsApp** → type a message → send → confirm "Send on WhatsApp?" → the message arrives to Ji on WhatsApp via Palmy Agent and the app confirms it.

## Project structure
- `App.tsx` — screens/UI
- `db/schema.ts` — Drizzle SQLite schema (messages, coding_drafts, settings)
- `db/client.ts` — expo-sqlite + drizzle-orm/expo-sqlite client
- `drizzle/` — generated migrations (`migrations.js` + SQL), run on launch via `useMigrations`
- `drizzle.config.ts`, `metro.config.js`, `babel.config.js` — Drizzle/Expo SQL migration setup
- `store/useAppStore.ts` — pmndrs/zustand store (chat mode, UI, settings, and draft state)
- `lib/auth.ts` — GitHub OAuth device-flow sign-in (saved in `expo-secure-store`) + Face ID unlock (`expo-local-authentication`, Expo Go fallback + real error codes)
- `lib/palmy.ts` — live Palmy client: replies (+attachment upload), voice transcription, WhatsApp send (auto-derived tunnel origin + Settings endpoint override)
- `server/palmy-proxy.js` — server-side proxy mounted by `metro.config.js` (`/api/palmy/chat|transcribe|whatsapp`); reuses the server-side Palmy Agent helper (Gemini + approved WhatsApp route), temp files deleted after use, no keys in repo
- `eas.json` — EAS build profiles

After changing `db/schema.ts`, regenerate migrations: `npm run db:generate`

## Checks
```
npm run typecheck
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
