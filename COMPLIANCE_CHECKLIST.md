# Palmy Agent — Apple App Store + Google Play compliance checklist

Audited December 11, 2026. Status key: ✅ done in code · ⏳ needs a real build/hosting step · 👤 Ji-only step. Do NOT claim store compliance until every 👤/⏳ item is verified live.

## Done in code ✅
- [x] Original Palmy branding only; no ChatGPT/Gemini/OpenAI/Google/xAI/Meta logos; "not affiliated" disclaimer on website + Terms.
- [x] No fake features/prices/reviews: ChatGPT mode says not connected; Grok says not connected until server key set; Upgrade page = honest Free, no purchase; no invented ratings/testimonials.
- [x] Privacy Policy + Terms of Use (PRIVACY.md / TERMS.md), support palmyflask@outlook.com in app Settings, website, and READMEs.
- [x] Account/data deletion path: Settings → Support → Delete account & data (email request) + Privacy Policy instructions. ⏳ Before store submission, add a backend self-serve deletion endpoint so deletion completes in-app (Apple 5.1.1(v) / Google Play account-deletion requirement) — email-only may be rejected.
- [x] Permissions explained + purpose strings: Face ID, microphone, photos (app.json plugins + infoPlist).
- [x] Bundle/package ID com.palmyflask.palmyagent (iOS + Android), 1024×1024 icon, splash, adaptive icon.
- [x] Export compliance: ios.config.usesNonExemptEncryption=false (standard HTTPS only).
- [x] Face ID/passkey honest: Expo Go passcode fallback labelled as passcode, never Face ID; passkey needs EAS build + domain.
- [x] Sign-in options: email, Google (when configured), GitHub, passkey, continue without account.
- [x] Accessibility basics: accessibilityLabel on key controls, Larger text setting.
- [x] Website: privacy + terms + support + deletion sections, accurate download links (Expo Go/GitHub/.exe release), screenshot/GIF in docs/.

## Needs build/hosting ⏳ (Wally)
- [ ] Sign in with Apple: Apple requires it on iOS if third-party logins (Google/GitHub) are offered (guideline 4.8) — add expo-apple-authentication + backend verify before App Store submission, or remove third-party login from the iOS build.
- [ ] Public privacy/terms URLs on a domain Ji owns (stores require a live URL, not just repo files).
- [ ] EAS production builds; Google Play target API level per current Play requirement (Expo SDK 58 targets a recent API — verify at build time); Play Data Safety form + Apple privacy nutrition labels filled from PRIVACY.md.
- [ ] Age-rating questionnaires (Apple + Play/IARC) answered honestly for AI chat/user content.
- [ ] Store screenshots from the real current app (no mockups claiming unbuilt features), app preview text matching real features.
- [ ] Backend account-deletion endpoint + data-deletion web page (Google Play requires a web deletion link too).
- [ ] .exe: unsigned Windows build — SmartScreen warning is expected; code-signing certificate is optional/paid.

## Ji-only 👤
- [ ] Apple Developer Program enrollment (paid, identity check) + App Store Connect app record.
- [ ] Google Play Console developer account (paid, identity check) + app record.
- [ ] Own a domain for privacy/terms URLs + passkey associated domain.
- [ ] Approve final store listing text, screenshots, and age-rating answers before submitting.
