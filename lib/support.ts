import { Linking, Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Clipboard from 'expo-clipboard';

// Support email (Settings → Support). Opens the iPhone mail app with a
// prefilled template. The template only carries the app version and the
// OS version — never passwords, tokens, API keys, or private chat content.

export const SUPPORT_EMAIL = 'palmyflask@outlook.com';
export const SUPPORT_SUBJECT = 'Palmy Agent support';

export function supportBodyTemplate(): string {
  const appVersion = Constants.expoConfig?.version ?? '1.0.0';
  const osLine =
    Platform.OS === 'ios'
      ? `iPhone / iOS: iOS ${Platform.Version} (add your iPhone model if you know it)`
      : `Device / OS: ${Platform.OS} ${Platform.Version}`;
  return [
    'Hi Palmy Agent support,',
    '',
    'What is not working?',
    '',
    '',
    'What did you tap / what steps led to it?',
    '1. ',
    '2. ',
    '3. ',
    '',
    'What did you expect to happen?',
    '',
    '',
    `App version: ${appVersion}`,
    osLine,
    '',
    'Please do not include passwords, codes, or tokens in this email.',
  ].join('\n');
}

export function supportMailtoUrl(): string {
  const subject = encodeURIComponent(SUPPORT_SUBJECT);
  const body = encodeURIComponent(supportBodyTemplate());
  return `mailto:${SUPPORT_EMAIL}?subject=${subject}&body=${body}`;
}

export type SupportEmailResult =
  | { ok: true }
  | { ok: false; message: string };

export async function openSupportEmail(): Promise<SupportEmailResult> {
  const url = supportMailtoUrl();
  try {
    const canOpen = await Linking.canOpenURL(url);
    if (!canOpen) {
      return {
        ok: false,
        message:
          `No mail app is available on this iPhone to open the support email. ` +
          `You can email ${SUPPORT_EMAIL} from any mail app or website — ` +
          `tap "Copy support email" below to copy the address.`,
      };
    }
    await Linking.openURL(url);
    return { ok: true };
  } catch {
    return {
      ok: false,
      message:
        `The mail app could not be opened. You can email ${SUPPORT_EMAIL} ` +
        `from any mail app or website — tap "Copy support email" below to copy the address.`,
    };
  }
}

export async function copySupportEmail(): Promise<boolean> {
  try {
    await Clipboard.setStringAsync(SUPPORT_EMAIL);
    return true;
  } catch {
    return false;
  }
}
