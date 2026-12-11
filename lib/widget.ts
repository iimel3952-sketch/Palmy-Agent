import { Platform } from 'react-native';
import Constants from 'expo-constants';
import type { PalmyAgentWidgetProps } from '../widgets/PalmyAgentWidget';

// Bridge between the app and the Palmy Agent home-screen widget.
//
// expo-widgets / @expo/ui are NOT in Expo Go, so the widget module is loaded
// lazily with require() and only on iOS outside Expo Go. In Expo Go (and on
// Android/web) every function here is a safe no-op — the app keeps working
// exactly as before, it just cannot show a widget. Widgets appear only in a
// development/production (EAS) build; see README "iPhone home-screen widget".
//
// Only a plain status line + last chat title/mode are pushed to the widget
// (shared App Group storage via expo-widgets). No tokens, keys, or message
// bodies beyond the thread title the app already shows in its history drawer.

export type WidgetSnapshot = PalmyAgentWidgetProps;

type WidgetModule = {
  default: { updateSnapshot: (props: PalmyAgentWidgetProps) => void };
};

let cached: WidgetModule['default'] | null | undefined;

function loadWidget(): WidgetModule['default'] | null {
  if (cached !== undefined) return cached;
  cached = null;
  if (Platform.OS !== 'ios') return cached;
  // appOwnership === 'expo' means running inside Expo Go, which does not
  // include the expo-widgets native module.
  if (Constants.appOwnership === 'expo') return cached;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cached = (require('../widgets/PalmyAgentWidget') as WidgetModule).default;
  } catch {
    cached = null;
  }
  return cached;
}

/** True when this build can actually show/update the widget (not Expo Go). */
export function widgetSupported(): boolean {
  return loadWidget() !== null;
}

/** Push the latest status/last-chat snapshot to the home-screen widget. */
export function updatePalmyWidget(snapshot: WidgetSnapshot): void {
  try {
    loadWidget()?.updateSnapshot(snapshot);
  } catch {
    // Widget update is best-effort; never break the app over it.
  }
}

// --- Deep links from the widget -------------------------------------------
// palmy-agent://chat/new?mode=Palmy   -> new chat in that mode
// palmy-agent://chat?mode=WhatsApp    -> open Chat tab in that mode
// palmy-agent://github                -> open GitHub tab
// palmy-agent://settings              -> open Settings tab

export type WidgetDeepLink =
  | { kind: 'new-chat'; mode: string }
  | { kind: 'chat'; mode: string }
  | { kind: 'tab'; tab: 'GitHub' | 'Settings' };

const WIDGET_MODES = ['Palmy', 'WhatsApp', 'ChatGPT', 'Grok', 'Gemini'];

export function parseWidgetDeepLink(url: string | null | undefined): WidgetDeepLink | null {
  if (!url) return null;
  const match = /^palmy-agent:\/\/([^?#]+)(?:\?([^#]*))?/i.exec(url.trim());
  if (!match) return null;
  const path = match[1].replace(/\/+$/, '').toLowerCase();
  const params = new URLSearchParams(match[2] ?? '');
  const rawMode = params.get('mode') ?? 'Palmy';
  const mode = WIDGET_MODES.includes(rawMode) ? rawMode : 'Palmy';
  if (path === 'chat/new') return { kind: 'new-chat', mode };
  if (path === 'chat' || path === '') return { kind: 'chat', mode };
  if (path === 'github') return { kind: 'tab', tab: 'GitHub' };
  if (path === 'settings') return { kind: 'tab', tab: 'Settings' };
  return null;
}
