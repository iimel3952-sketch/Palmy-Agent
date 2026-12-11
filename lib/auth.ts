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

export type FaceUnlockSupport = {
  available: boolean;
  label: string; // "Face ID", "Touch ID", "biometric unlock"
  reason: string | null;
};

export async function faceUnlockSupport(): Promise<FaceUnlockSupport> {
  try {
    const [hardware, enrolled, types] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
      LocalAuthentication.supportedAuthenticationTypesAsync(),
    ]);
    const label = types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)
      ? 'Face ID'
      : types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)
        ? 'Touch ID'
        : 'biometric unlock';
    if (!hardware) {
      return { available: false, label, reason: 'No Face ID / biometric hardware found on this device.' };
    }
    if (!enrolled) {
      return {
        available: false,
        label,
        reason: `${label} is not set up on this iPhone yet. Set it up in iOS Settings, then come back.`,
      };
    }
    return { available: true, label, reason: null };
  } catch {
    return { available: false, label: 'Face ID', reason: 'Face ID is not available here.' };
  }
}

export async function authenticateWithFace(
  promptMessage: string,
): Promise<{ success: boolean; message: string | null }> {
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      cancelLabel: 'Cancel',
      // No silent passcode bypass in-app: if Face ID is cancelled or
      // unavailable the app stays locked with a retry button.
      disableDeviceFallback: true,
    });
    if (result.success) return { success: true, message: null };
    return {
      success: false,
      message:
        result.error === 'user_cancel' || result.error === 'system_cancel'
          ? 'Face ID was cancelled. The app stays locked.'
          : 'Face ID did not unlock. The app stays locked — try again.',
    };
  } catch {
    return { success: false, message: 'Face ID is not available. The app stays locked.' };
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
