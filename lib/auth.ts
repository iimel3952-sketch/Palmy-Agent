import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';

// GitHub sign-in (OAuth device flow) + Face ID unlock for Palmy Agent.
//
// - The GitHub OAuth Client ID below is a *public* client ID (device flow
//   needs no client secret). There is no secret in this app, and Ji never
//   pastes a code/password/token into chat: he approves on
//   github.com/login/device himself.
// - The access token + profile are stored only in expo-secure-store
//   (iOS Keychain) so sign-in survives closing/reopening the app.
//   Tokens are never logged, printed, or committed.
// - Face unlock uses expo-local-authentication (Face ID on iPhone).
//   This is a passkey-*style* face unlock for this app, not a true
//   WebAuthn passkey — true passkeys need a development/production
//   build with native entitlements, not Expo Go.

export const GITHUB_CLIENT_ID = 'Ov23liAOygsM4whCm9zn';
export const GITHUB_DEVICE_URL = 'https://github.com/login/device';

const TOKEN_KEY = 'palmy.github.token';
const PROFILE_KEY = 'palmy.github.profile';
const FACE_UNLOCK_KEY = 'palmy.faceUnlock.enabled';

export type GitHubProfile = {
  login: string;
  name: string | null;
  avatarUrl: string;
  htmlUrl: string;
};

export type DeviceCode = {
  deviceCode: string;
  userCode: string;
  verificationUri: string;
  verificationUriComplete: string | null;
  expiresIn: number;
  interval: number;
};

const form = (params: Record<string, string>) =>
  Object.entries(params)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');

export async function secureStoreAvailable(): Promise<boolean> {
  try {
    return await SecureStore.isAvailableAsync();
  } catch {
    return false;
  }
}

export async function startGitHubDeviceFlow(): Promise<DeviceCode> {
  const res = await fetch('https://github.com/login/device/code', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: form({ client_id: GITHUB_CLIENT_ID, scope: 'read:user' }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.device_code || !data.user_code) {
    throw new Error(
      data.error_description ||
        'GitHub did not start sign-in. Check the connection and try again.',
    );
  }
  return {
    deviceCode: data.device_code,
    userCode: data.user_code,
    verificationUri: data.verification_uri || GITHUB_DEVICE_URL,
    verificationUriComplete: data.verification_uri_complete || null,
    expiresIn: data.expires_in ?? 900,
    interval: data.interval ?? 5,
  };
}

export type PollResult =
  | { status: 'pending' }
  | { status: 'slow_down'; interval: number }
  | { status: 'authorized'; profile: GitHubProfile }
  | { status: 'expired' }
  | { status: 'denied' }
  | { status: 'error'; message: string };

// One poll of the device-flow token endpoint. On success the token and
// profile are saved to secure storage before returning.
export async function pollGitHubDeviceFlow(
  device: DeviceCode,
): Promise<PollResult> {
  let data: any;
  try {
    const res = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form({
        client_id: GITHUB_CLIENT_ID,
        device_code: device.deviceCode,
        grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
      }),
    });
    data = await res.json().catch(() => ({}));
  } catch {
    // Network blip (e.g. switching back from Safari): keep polling until
    // the device code itself expires.
    return { status: 'pending' };
  }

  if (data.access_token) {
    const profile = await fetchGitHubProfile(data.access_token);
    if (!profile) {
      return {
        status: 'error',
        message: 'GitHub approved, but the profile could not be loaded. Try sign-in again.',
      };
    }
    if (!(await secureStoreAvailable())) {
      return {
        status: 'error',
        message:
          'Secure storage is not available here, so sign-in was not saved. Use Expo Go on iPhone.',
      };
    }
    await SecureStore.setItemAsync(TOKEN_KEY, data.access_token);
    await SecureStore.setItemAsync(PROFILE_KEY, JSON.stringify(profile));
    return { status: 'authorized', profile };
  }

  switch (data.error) {
    case 'authorization_pending':
      return { status: 'pending' };
    case 'slow_down':
      return { status: 'slow_down', interval: data.interval ?? device.interval + 5 };
    case 'expired_token':
      return { status: 'expired' };
    case 'access_denied':
      return { status: 'denied' };
    default:
      return {
        status: 'error',
        message: data.error_description || 'GitHub sign-in hit a problem. Try again.',
      };
  }
}

async function fetchGitHubProfile(token: string): Promise<GitHubProfile | null> {
  try {
    const res = await fetch('https://api.github.com/user', {
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
      },
    });
    if (!res.ok) return null;
    const u = await res.json();
    if (!u.login) return null;
    return {
      login: u.login,
      name: u.name ?? null,
      avatarUrl: u.avatar_url ?? '',
      htmlUrl: u.html_url ?? `https://github.com/${u.login}`,
    };
  } catch {
    return null;
  }
}

export type RestoreResult =
  | { status: 'signed-in'; profile: GitHubProfile; verified: boolean }
  | { status: 'signed-out' }
  | { status: 'expired' };

// On launch: restore the saved GitHub sign-in automatically and verify the
// saved token with GitHub. A revoked/expired token is cleared honestly; a
// network failure keeps the saved profile (shown as not re-verified).
export async function restoreGitHubSignIn(): Promise<RestoreResult> {
  if (!(await secureStoreAvailable())) return { status: 'signed-out' };
  const [token, rawProfile] = await Promise.all([
    SecureStore.getItemAsync(TOKEN_KEY),
    SecureStore.getItemAsync(PROFILE_KEY),
  ]);
  if (!token || !rawProfile) return { status: 'signed-out' };
  let saved: GitHubProfile;
  try {
    saved = JSON.parse(rawProfile);
  } catch {
    await signOutGitHub();
    return { status: 'signed-out' };
  }
  try {
    const res = await fetch('https://api.github.com/user', {
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
      },
    });
    if (res.status === 401) {
      await signOutGitHub();
      return { status: 'expired' };
    }
    if (!res.ok) return { status: 'signed-in', profile: saved, verified: false };
    const fresh = await fetchGitHubProfile(token);
    const profile = fresh ?? saved;
    await SecureStore.setItemAsync(PROFILE_KEY, JSON.stringify(profile));
    return { status: 'signed-in', profile, verified: true };
  } catch {
    return { status: 'signed-in', profile: saved, verified: false };
  }
}

export async function signOutGitHub(): Promise<void> {
  if (!(await secureStoreAvailable())) return;
  await SecureStore.deleteItemAsync(TOKEN_KEY);
  await SecureStore.deleteItemAsync(PROFILE_KEY);
}

// --- Face ID unlock (passkey-style) ---
//
// Expo Go quirk (the bug Ji hit): with disableDeviceFallback:true the
// native module first checks the *host app's* Info.plist for
// NSFaceIDUsageDescription. Expo Go does not carry Palmy Agent's usage
// description, so it returns error "missing_usage_description" instantly
// without ever showing Face ID. Fix: try biometrics-only first; only if
// iOS/Expo Go blocks that path, retry with the device-owner policy, which
// still tries Face ID first and only then offers the iPhone passcode.
// That fallback is labelled honestly in the UI — never fake Face ID
// success. A standalone/development build with the usage description in
// app.json uses Face ID only.

export type FaceUnlockSupport = {
  available: boolean;
  label: string; // "Face ID", "Touch ID", "biometric unlock"
  reason: string | null;
  detail: string; // plain-words hardware/enrolled/types summary for Settings
};

export async function faceUnlockSupport(): Promise<FaceUnlockSupport> {
  try {
    const [hardware, enrolled, types, level] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
      LocalAuthentication.supportedAuthenticationTypesAsync(),
      LocalAuthentication.getEnrolledLevelAsync().catch(() => null),
    ]);
    const label = types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)
      ? 'Face ID'
      : types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)
        ? 'Touch ID'
        : 'biometric unlock';
    const detail =
      `Hardware: ${hardware ? 'yes' : 'no'} · ${label} set up on this iPhone: ` +
      `${enrolled ? 'yes' : 'no'} · Types: ${types.length ? types.join(', ') : 'none'}` +
      (level === null ? '' : ` · Enrolled level: ${level}`);
    if (!hardware) {
      return { available: false, label, detail, reason: 'No Face ID / biometric hardware found on this device.' };
    }
    if (!types.length) {
      return {
        available: false,
        label,
        detail,
        reason: 'iOS reports no Face ID / Touch ID type for Expo Go on this iPhone. Update Expo Go, check iOS Settings → Face ID & Passcode, then try again.',
      };
    }
    if (!enrolled) {
      return {
        available: false,
        label,
        detail,
        reason: `${label} is not set up on this iPhone yet (or Expo Go is not allowed to use it). Set up Face ID in iOS Settings → Face ID & Passcode, allow Expo Go if asked, then come back.`,
      };
    }
    return { available: true, label, detail, reason: null };
  } catch (e) {
    return {
      available: false,
      label: 'Face ID',
      detail: 'Could not check Face ID on this device.',
      reason: `Face ID check failed${e instanceof Error ? `: ${e.message}` : ''}.`,
    };
  }
}

export type FaceAuthResult = {
  success: boolean;
  message: string | null;
  errorCode: string | null;
  // True when the iPhone-passcode-capable policy had to be used because
  // Expo Go blocked biometrics-only. iOS still tries Face ID first; the
  // app cannot tell whether face or passcode unlocked, so it says so.
  usedPasscodeFallback: boolean;
};

function plainFaceError(error: string, warning?: string): string {
  const base = (() => {
    switch (error) {
      case 'user_cancel':
        return 'Face ID was cancelled. The app stays locked.';
      case 'system_cancel':
      case 'app_cancel':
        return 'iOS cancelled the Face ID prompt (app switched or interrupted). The app stays locked — try again.';
      case 'authentication_failed':
        return 'Face ID did not recognise the face. The app stays locked — try again, holding the iPhone in front of your face.';
      case 'lockout':
        return 'Face ID is locked out after too many tries. Unlock the iPhone with its passcode first, then try again.';
      case 'not_enrolled':
        return 'Face ID is not set up on this iPhone. Set it up in iOS Settings → Face ID & Passcode, then try again.';
      case 'not_available':
        return 'Face ID is not available to Expo Go on this iPhone right now. Check iOS Settings → Face ID & Passcode and that Expo Go is allowed, then try again.';
      case 'passcode_not_set':
        return 'No iPhone passcode is set, so Face ID unlock cannot be used. Set a passcode in iOS Settings first.';
      case 'user_fallback':
        return 'You chose the passcode option instead of Face ID. The app stays locked — tap unlock and use Face ID or the passcode prompt.';
      case 'missing_usage_description':
        return 'Expo Go blocked Face ID-only unlock (missing Face ID usage description in Expo Go). The app stays locked.';
      case 'timeout':
        return 'Face ID timed out. The app stays locked — try again.';
      default:
        return 'Face ID did not unlock. The app stays locked — try again.';
    }
  })();
  return `${base} (Error: ${error}${warning ? ` — ${warning}` : ''})`;
}

export async function authenticateWithFace(
  promptMessage: string,
): Promise<FaceAuthResult> {
  try {
    const first = await LocalAuthentication.authenticateAsync({
      promptMessage,
      cancelLabel: 'Cancel',
      // Biometrics only first: no silent passcode bypass when Face ID is
      // actually available to the app.
      disableDeviceFallback: true,
      fallbackLabel: '',
    });
    if (first.success) {
      return { success: true, message: null, errorCode: null, usedPasscodeFallback: false };
    }
    const firstError = String((first as any).error ?? 'unknown');
    const warning = (first as any).warning as string | undefined;

    // Only the Expo Go host-app block (or biometrics unavailable to Expo
    // Go) earns the passcode-capable retry. Cancels/failures stay locked.
    if (firstError !== 'missing_usage_description' && firstError !== 'not_available') {
      return {
        success: false,
        message: plainFaceError(firstError, warning),
        errorCode: firstError,
        usedPasscodeFallback: false,
      };
    }

    const second = await LocalAuthentication.authenticateAsync({
      promptMessage,
      cancelLabel: 'Cancel',
      // Needed for it to work in Expo Go: iOS tries Face ID first, then
      // offers the iPhone passcode. Labelled honestly in the UI.
      disableDeviceFallback: false,
      fallbackLabel: 'Use iPhone passcode',
    });
    if (second.success) {
      return { success: true, message: null, errorCode: null, usedPasscodeFallback: true };
    }
    const secondError = String((second as any).error ?? 'unknown');
    return {
      success: false,
      message: plainFaceError(secondError, (second as any).warning),
      errorCode: secondError,
      usedPasscodeFallback: true,
    };
  } catch (e) {
    return {
      success: false,
      message: `Face ID is not available. The app stays locked.${e instanceof Error ? ` (${e.message})` : ''}`,
      errorCode: 'exception',
      usedPasscodeFallback: false,
    };
  }
}

export async function loadFaceUnlockEnabled(): Promise<boolean> {
  if (!(await secureStoreAvailable())) return false;
  return (await SecureStore.getItemAsync(FACE_UNLOCK_KEY)) === '1';
}

export async function saveFaceUnlockEnabled(enabled: boolean): Promise<void> {
  if (!(await secureStoreAvailable())) return;
  if (enabled) await SecureStore.setItemAsync(FACE_UNLOCK_KEY, '1');
  else await SecureStore.deleteItemAsync(FACE_UNLOCK_KEY);
}
