# Palmy Agent — React Native + Expo + SQLite + Drizzle + Zustand

Expo SDK 58 / React Native / TypeScript app for Ji. Dark Palmy Flask design, mobile-first.
Screens: Chat (Palmy / WhatsApp / ChatGPT / Grok modes), Coding, Outlook, GitHub, TestFlight, Settings.
Chat messages, coding drafts, and settings persist on-device in SQLite (`expo-sqlite`) through Drizzle ORM.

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

Expo Go note: `expo-sqlite`, Drizzle, and Zustand work in Expo Go. Live WhatsApp/ChatGPT/Grok/Outlook/GitHub/TestFlight actions are **not connected yet** — buttons say so honestly. No secrets/API keys/passwords/tokens are in the app. Sends/writes/invites/uploads require Ji approval before they ever run.

## Project structure
- `App.tsx` — screens/UI
- `db/schema.ts` — Drizzle SQLite schema (messages, coding_drafts, settings)
- `db/client.ts` — expo-sqlite + drizzle-orm/expo-sqlite client
- `drizzle/` — generated migrations (`migrations.js` + SQL), run on launch via `useMigrations`
- `drizzle.config.ts`, `metro.config.js`, `babel.config.js` — Drizzle/Expo SQL migration setup
- `store/useAppStore.ts` — pmndrs/zustand store (chat mode, UI, settings, and draft state)
- `eas.json` — EAS build profiles

After changing `db/schema.ts`, regenerate migrations: `npm run db:generate`

## Checks
```
npm run typecheck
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
