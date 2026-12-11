import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  AppState,
  FlatList,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import Constants from 'expo-constants';
import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator';
import { desc, eq } from 'drizzle-orm';
import { db } from './db/client';
import { codingDrafts, messages, settings } from './db/schema';
import migrations from './drizzle/migrations';
import { useAppStore, PluginSection } from './store/useAppStore';
import {
  authenticateWithFace,
  DeviceCode,
  faceUnlockStatusLabel,
  faceUnlockSupport,
  FaceUnlockMethod,
  FaceUnlockSupport,
  forgotPassword,
  GITHUB_DEVICE_URL,
  GitHubProfile,
  GOOGLE_ANDROID_CLIENT_ID,
  GOOGLE_IOS_CLIENT_ID,
  GOOGLE_SETUP_MESSAGE,
  GOOGLE_WEB_CLIENT_ID,
  loadSavedPalmyAccount,
  logInWithEmail,
  logInWithGoogleIdToken,
  isExpoGo,
  loadFaceUnlockState,
  loadSavedGitHubToken,
  pollGitHubDeviceFlow,
  PalmyAccount,
  restoreGitHubSignIn,
  saveFaceUnlockEnabled,
  signOutGitHub,
  signOutPalmyAccount,
  signUpWithEmail,
  startGitHubDeviceFlow,
  verifySavedGitHubSignIn,
} from './lib/auth';
import {
  AttachmentPayload,
  checkBackendHealth,
  derivedServerOrigin,
  fetchGeminiReply,
  fetchGrokReply,
  fetchOutlookRecent,
  fetchOutlookStatus,
  fetchPalmyReply,
  OutlookMessage,
  OutlookStatus,
  prepareOutlookEmail,
  sendWhatsAppMessage,
  transcribeVoice,
} from './lib/palmy';
import {
  parseWidgetDeepLink,
  updatePalmyWidget,
  widgetSupported,
} from './lib/widget';
import {
  copySupportEmail,
  openSupportEmail,
  SUPPORT_EMAIL,
} from './lib/support';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from 'expo-audio';
import { File } from 'expo-file-system';
import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';

WebBrowser.maybeCompleteAuthSession();

// Palmy Agent — Ji 2026-12-11 photos: drawer like ChatGPT photo 3 (black,
// Palmy + round search, Images/Scheduled/Library/Customize/Remote/Explore,
// divider, history titles only, See all..., blue Chat pill + profile circle;
// Plugin lives in Explore + composer + menu), home like Gemini photo 4
// (black to dark-blue gradient bottom, round menu, Auto/mode selector,
// new-chat circle, honest Free pill, profile avatar, gradient sparkle,
// 'What can I help with, Ji?', suggestion list rows, More ideas,
// Chat/Task toggle, blue pill composer, mic + Speak). Palmy branding only.
// Earlier: ChatGPT + Gemini together: ChatGPT-style near-black home,
// minimal top bar, history drawer, gray user bubbles and pill composer,
// blended with Gemini-style gradient sparkle accent, suggestion cards,
// rounded drawer rows and grouped rounded Settings cards. Palmy branding
// only: no ChatGPT/OpenAI/Google logos, and this app does not claim to be
// ChatGPT or Gemini. GitHub sign-in (OAuth device flow,
// saved in secure storage) and Face ID unlock are live in lib/auth.ts.
// Palmy, Gemini, and Grok mode replies are live through the real backend in backend/
// (Fastify + TypeScript; Metro only forwards /api/* to it in Expo Go dev).
// No API key in the app. Photo/file attach and
// voice input are real (pickers + recorder in Expo Go; voice transcribed
// server-side). WhatsApp mode sends directly through the approved Palmy
// Agent WhatsApp route on the server when Ji taps send — no confirmation
// popup (Ji, 2026-12-10: "I don't want to see this thing"); a cool inline
// gradient-sparkle Sending… / Sent to you on WhatsApp state shows in chat,
// with Retry on failure. Gemini mode uses the
// same server-side Gemini credential/model — no API key in the app.
// Grok mode uses xAI server-side (XAI_API_KEY in the server environment
// only); until Ji adds that key it honestly says not connected.
// Main UI is Chat / Plugin / Settings only — no Screens list (Ji,
// 2026-12-10). Coding, Outlook, GitHub, and TestFlight live inside the
// Plugin page. Like ChatGPT apps/plugins, Plugin is in the composer
// + menu (and the drawer Apps row) — NOT in Settings (Ji correction).
// Outlook connects through the backend/Python agent using Wally's
// connected Outlook route, gated by Ji's saved GitHub sign-in; sends are
// prepare-only until Ji approves through Wally. ChatGPT/TestFlight are
// not connected yet and say so honestly. Settings is a clean
// dark grouped list (profile header, search, icon rows, chevrons, toggles,
// rounded group cards) in the style of modern mobile chat settings, with
// Palmy branding only — every row works or says honestly it is not connected.
// Composer/keyboard fix (Ji's photos, 2026-12-10): the composer is ONE row
// (+ left, Ask Palmy/WhatsApp center, mic + voice/send right) at normal pill
// height, growing only with multiline text to a cap — never a tall empty
// oval with stacked buttons. Opening the drawer dismisses the keyboard, the
// drawer sits outside the KeyboardAvoidingView, and its footer/profile/
// settings stay visible (it also lifts above the keyboard while searching).
// Drawer swipe fix (Ji's video, 2026-12-10: "I can't scroll to the right
// in the app" — drawer stuck open): a PanResponder on the root view claims
// only horizontal-dominant moves, so vertical scrolling in the drawer/chat
// and taps on rows still work. Drawer open: swipe left OR right (over
// Library/Images/Scheduled/Students/Notebooks/history, or the dimmed chat)
// closes it and returns to chat; tapping the dimmed chat also closes.
// Drawer closed: swipe right from the left edge opens it. The drawer
// follows the finger and snaps open/closed on release.
// Cool mic + voice buttons (Ji's photo, 2026-12-10: "Make these buttons
// better and cool"): the mic is a sleek dark glass pill with a gradient
// sparkle accent and a clear mic icon; while recording it shows a red
// pulsing dot + timer. The voice/send button is a blue→purple→pink
// gradient circle with glow/shadow and a white mic (empty composer) or
// send arrow (text/attachment). Both shrink on press. Composer stays one
// normal-height pill row; + menu/Plugin, drawer swipe, keyboard, modes,
// attach, voice queue, Face ID, GitHub, widget, support, Python/Fastify
// are unchanged.

const MODES = ['Palmy', 'WhatsApp', 'ChatGPT', 'Grok', 'Gemini'];
type LiveMode = 'Palmy' | 'Gemini' | 'Grok';
const MODE_HINTS: Record<string, string> = {
  Palmy: 'Live replies · attach + voice work',
  WhatsApp: 'Live via Palmy Agent WhatsApp — sends directly, no popup',
  ChatGPT: 'Not connected yet — saved locally only',
  Grok: 'Live Grok replies once XAI_API_KEY is set on the server · PNG/JPEG + text attach',
  Gemini: 'Live Gemini replies · attach + voice work',
};
const GITHUB_REPO_URL = 'https://github.com/iimel3952-sketch/Palmy-Agent';
const SUGGESTIONS = [
  { icon: '✦', title: 'Build a website for me', hint: 'Start a new build' },
  { icon: '◎', title: 'What can you do?', hint: 'See Palmy Agent features' },
  { icon: '▶', title: 'Plan a truck video', hint: 'Ideas, script, and shots' },
  { icon: '✉', title: 'Check my Outlook', hint: 'Plugin → Outlook' },
];
const MORE_SUGGESTIONS = [
  { icon: '♫', title: 'Write a Texas country song idea', hint: 'Hook, verse, and chorus' },
  { icon: '▤', title: 'Plan my collectibles scan', hint: 'Cards, Lego, and deals to check' },
  { icon: '✎', title: 'Help me study', hint: 'Explain it step by step' },
  { icon: '</>', title: 'Start a coding draft', hint: 'Plugin → Coding' },
];
const TASK_SUGGESTIONS = [
  { icon: '✓', title: 'Make a to-do list for today', hint: 'Task' },
  { icon: '▶', title: 'Plan the next truck video shoot', hint: 'Task' },
  { icon: '✉', title: 'Check my Outlook', hint: 'Plugin → Outlook' },
  { icon: '✦', title: 'Build a website for me', hint: 'Task' },
];
const MODE_ACCENTS: Record<string, string> = {
  Palmy: '#8ab4f8', WhatsApp: '#25d366', ChatGPT: '#ececec',
  Grok: '#f5f5f5', Gemini: '#c58af9',
};

type Msg = typeof messages.$inferSelect;
type Attachment = {
  name: string;
  uri: string;
  mimeType: string;
  size: number | null;
  kind: 'photo' | 'file';
};
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const READABLE_MIME =
  /^(image\/(png|jpe?g|webp|gif|heic|heif)|application\/pdf|text\/plain)$/i;
// Grok (xAI) attach: PNG/JPEG photos + text files only.
const GROK_READABLE_MIME = /^(image\/(png|jpe?g)|text\/plain)$/i;
function formatSize(bytes: number | null | undefined): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
function guessMime(name: string, fallback: string): string {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  const map: Record<string, string> = {
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
    gif: 'image/gif', heic: 'image/heic', heif: 'image/heif', pdf: 'application/pdf',
    txt: 'text/plain',
  };
  return map[ext] ?? fallback;
}
type Draft = typeof codingDrafts.$inferSelect;
type Thread = { id: string; mode: string; title: string; updatedAt: number; hasImage: boolean; hasAttachment: boolean };
type DrawerFilter = 'All' | 'Images' | 'Scheduled' | 'Library';

function MenuIcon() {
  return (
    <View style={s.menuIcon}>
      <View style={s.menuLine} />
      <View style={s.menuLine} />
      <View style={s.menuLine} />
    </View>
  );
}

function MicIcon({ dark = false }: { dark?: boolean }) {
  return (
    <View style={s.micWrap}>
      <View style={[s.micBody, dark && s.micDark]} />
      <View style={[s.micArc, dark && s.micArcDark]} />
      <View style={[s.micStem, dark && s.micDark]} />
    </View>
  );
}

// Gemini-style gradient sparkle, drawn with layered Palmy sparkles
// (blue → purple → pink) so no extra gradient dependency is needed.
function SparkleMark({ size = 34 }: { size?: number }) {
  return (
    <View style={{ width: size, height: size }} accessibilityLabel="Palmy Agent sparkle">
      <Text style={[s.sparkleLayer, { fontSize: size, color: '#4796e3', left: -size * 0.08 }]}>✦</Text>
      <Text style={[s.sparkleLayer, { fontSize: size, color: '#9177c7', left: 0 }]}>✦</Text>
      <Text style={[s.sparkleLayer, { fontSize: size, color: '#d96570', left: size * 0.08, opacity: 0.85 }]}>✦</Text>
    </View>
  );
}

function formatRecordTime(secs: number): string {
  const m = Math.floor(secs / 60);
  const r = secs % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

// Shared press-shrink animation for the cool composer buttons.
function usePressScale() {
  const scale = useRef(new Animated.Value(1)).current;
  const pressIn = useCallback(() => {
    Animated.spring(scale, { toValue: 0.9, useNativeDriver: true, speed: 40, bounciness: 6 }).start();
  }, [scale]);
  const pressOut = useCallback(() => {
    Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 30, bounciness: 8 }).start();
  }, [scale]);
  return { scale, pressIn, pressOut };
}

// Sleek dark glass mic pill: gradient sparkle accent + clear mic icon.
// Recording: red pulsing dot + live timer inside the pill.
function CoolMicButton({
  recording, recordSecs, disabled, onPress,
}: {
  recording: boolean; recordSecs: number; disabled: boolean; onPress: () => void;
}) {
  const { scale, pressIn, pressOut } = usePressScale();
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!recording) { pulse.setValue(0); return; }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 650, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 650, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [recording, pulse]);
  return (
    <Pressable
      onPress={onPress}
      onPressIn={pressIn}
      onPressOut={pressOut}
      disabled={disabled}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={recording ? 'Stop recording and transcribe' : 'Voice input'}
      accessibilityState={{ disabled }}
    >
      <Animated.View
        style={[
          s.micPill,
          recording && s.micPillRecording,
          disabled && s.coolBtnDisabled,
          { transform: [{ scale }] },
        ]}
      >
        <View style={s.micPillHighlight} pointerEvents="none" />
        {recording ? (
          <>
            <View style={s.recordDotWrap}>
              <Animated.View
                style={[
                  s.recordDotHalo,
                  {
                    opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0.05] }),
                    transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.9] }) }],
                  },
                ]}
              />
              <View style={s.recordDot} />
            </View>
            <Text style={s.recordTimer}>{formatRecordTime(recordSecs)}</Text>
            <MicIcon />
          </>
        ) : (
          <>
            <SparkleMark size={13} />
            <MicIcon />
          </>
        )}
      </Animated.View>
    </Pressable>
  );
}

// Blue→purple→pink gradient voice/send circle with glow. Layered offset
// color discs (clipped to the circle) make the gradient with no extra
// dependency. White mic when the composer is empty, white send arrow
// when there is text or an attachment.
function CoolVoiceSendButton({
  hasContent, recording, disabled, onPress, accessibilityLabel,
}: {
  hasContent: boolean; recording: boolean; disabled: boolean;
  onPress: () => void; accessibilityLabel: string;
}) {
  const { scale, pressIn, pressOut } = usePressScale();
  return (
    <Pressable
      onPress={onPress}
      onPressIn={pressIn}
      onPressOut={pressOut}
      disabled={disabled}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
    >
      <Animated.View
        style={[
          s.voiceSendGlow,
          recording && s.voiceSendRecording,
          disabled && s.coolBtnDisabled,
          { transform: [{ scale }] },
        ]}
      >
        {hasContent ? (
          <View style={s.voiceSendCircle}>
            <View style={s.voiceGradientPurple} pointerEvents="none" />
            <View style={s.voiceGradientPink} pointerEvents="none" />
            <View style={s.voiceGradientShine} pointerEvents="none" />
            <Text style={s.sendIcon}>↑</Text>
          </View>
        ) : (
          <View style={[s.speakPill, recording && s.speakPillRecording]}>
            <Text style={s.speakWave}>{recording ? '●' : '𝄜'}</Text>
            <Text style={s.speakText}>{recording ? 'Stop' : 'Speak'}</Text>
          </View>
        )}
      </Animated.View>
    </Pressable>
  );
}

function threadGroup(updatedAt: number): string {
  const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0);
  if (updatedAt >= startOfToday.getTime()) return 'Today';
  if (updatedAt >= startOfToday.getTime() - 6 * 24 * 60 * 60 * 1000) return 'Previous 7 days';
  return 'Older';
}


// Continue with Google (real Google OAuth via expo-auth-session).
function GoogleSignInButton({
  onIdToken, onError, disabled,
}: {
  onIdToken: (idToken: string) => void;
  onError: (message: string) => void;
  disabled?: boolean;
}) {
  const [request, response, promptAsync] = Google.useAuthRequest({
    iosClientId: GOOGLE_IOS_CLIENT_ID || undefined,
    androidClientId: GOOGLE_ANDROID_CLIENT_ID || undefined,
    webClientId: GOOGLE_WEB_CLIENT_ID || undefined,
    scopes: ['openid', 'profile', 'email'],
  });
  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (!response || handled.current === JSON.stringify(response)) return;
    handled.current = JSON.stringify(response);
    if (response.type === 'success') {
      const idToken = response.params?.id_token || response.authentication?.idToken;
      if (idToken) onIdToken(idToken);
      else onError('Google approved, but no ID token came back. Tap Continue with Google and try again.');
    } else if (response.type === 'error') {
      onError(`Google sign-in hit a problem${response.error?.message ? `: ${response.error.message}` : ''}. Nothing was saved.`);
    } else if (response.type === 'dismiss' || response.type === 'cancel') {
      onError('Google sign-in was cancelled. Nothing was saved.');
    }
  }, [response, onIdToken, onError]);
  return (
    <Pressable
      style={s.secondaryBtn}
      disabled={disabled || !request}
      accessibilityLabel="Continue with Google"
      onPress={() => { promptAsync().catch(() => onError('Google sign-in could not open. Nothing was saved.')); }}
    >
      <Text style={s.secondaryBtnText}>G  Continue with Google</Text>
    </Pressable>
  );
}

export default function App() {
  const { success, error } = useMigrations(db, migrations);
  const {
    tab, setTab, pluginSection, setPluginSection, drawerOpen, setDrawerOpen,
    mode, setMode, conversationId, setConversationId,
    chatInput: input, setChatInput: setInput,
    draftTitle, setDraftTitle, draftBody, setDraftBody,
    name, setName, approval, setApproval,
  } = useAppStore();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [liveTypingMode, setLiveTypingMode] = useState<LiveMode | null>(null);
  const palmyTyping = liveTypingMode !== null;
  const [liveError, setLiveError] = useState<{ mode: LiveMode; message: string } | null>(null);
  // WhatsApp inline send state (no confirmation popup): gradient sparkle
  // Sending… → Sent to you on WhatsApp, or failed with Retry. Scoped to
  // the conversation it was sent from.
  const [whatsappStatus, setWhatsappStatus] = useState<{
    status: 'sending' | 'sent' | 'failed';
    message: string;
    conversationId: string;
    body: string;
    attachment: Attachment | null;
  } | null>(null);
  const whatsappSending = whatsappStatus?.status === 'sending';
  const [palmyEndpoint, setPalmyEndpoint] = useState('');
  // Settings screen: search text, which detail panel is expanded, and the
  // larger-text display option (persisted in SQLite settings).
  const [drawerQuery, setDrawerQuery] = useState('');
  const [drawerFilter, setDrawerFilter] = useState<DrawerFilter>('All');
  const [drawerSearchOpen, setDrawerSearchOpen] = useState(false);
  const [drawerShowAll, setDrawerShowAll] = useState(false);
  const [drawerExploreOpen, setDrawerExploreOpen] = useState(false);
  const [homeMoreIdeas, setHomeMoreIdeas] = useState(false);
  const [homeKind, setHomeKind] = useState<'Chat' | 'Task'>('Chat');
  const [topMenuOpen, setTopMenuOpen] = useState(false);
  // Plugin → Outlook (real status through backend/Python agent/Wally route)
  const [outlookStatus, setOutlookStatus] = useState<OutlookStatus | null>(null);
  const [outlookNote, setOutlookNote] = useState<string | null>(null);
  const [outlookBusy, setOutlookBusy] = useState(false);
  const [outlookRecent, setOutlookRecent] = useState<OutlookMessage[] | null>(null);
  const [outlookTo, setOutlookTo] = useState('');
  const [outlookSubject, setOutlookSubject] = useState('');
  const [outlookBody, setOutlookBody] = useState('');
  const [codingNote, setCodingNote] = useState<string | null>(null);
  // Drawer position: 0 = closed (off-screen left), 1 = fully open.
  // The drawer stays mounted (pointerEvents off while closed) so an
  // edge swipe can drag it in from the first pixel.
  const { width: windowWidth } = useWindowDimensions();
  const drawerWidth = Math.min(360, windowWidth * 0.86);
  const drawerProgress = useRef(new Animated.Value(0)).current;
  const drawerProgressValue = useRef(0);
  const drawerOpenRef = useRef(drawerOpen);
  drawerOpenRef.current = drawerOpen;
  const drawerGestureStartOpen = useRef(false);
  useEffect(() => {
    const id = drawerProgress.addListener(({ value }) => {
      drawerProgressValue.current = value;
    });
    return () => drawerProgress.removeListener(id);
  }, [drawerProgress]);
  function animateDrawer(toValue: 0 | 1, onDone?: () => void) {
    Animated.timing(drawerProgress, {
      toValue, duration: 240, useNativeDriver: true,
    }).start(({ finished }) => { if (finished) onDone?.(); });
  }
  // Opening the drawer always closes the keyboard first, so the drawer
  // footer/profile/settings are never covered by it (Ji's photo).
  function openDrawer() {
    Keyboard.dismiss();
    setModeMenuOpen(false);
    setTopMenuOpen(false);
    setPlusMenuOpen(false);
    setDrawerSearchOpen(false);
    setDrawerOpen(true);
    animateDrawer(1);
  }
  function closeDrawer() {
    if (!drawerOpenRef.current && drawerProgressValue.current === 0) return;
    Keyboard.dismiss();
    animateDrawer(0, () => setDrawerOpen(false));
  }
  // Horizontal drawer gestures. Capture-phase on the root view so the
  // swipe works over drawer rows/history and the dimmed chat, but only
  // horizontal-dominant moves are claimed: vertical drawer/chat scrolling
  // and row taps are untouched. Open: swipe left or right closes (Ji
  // swipes right to return to chat). Closed: rightward swipe starting at
  // the left edge opens.
  const drawerPanResponder = PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_evt, gesture) => {
      if (locked) return false;
      const horizontal =
        Math.abs(gesture.dx) > 14 &&
        Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.35;
      if (!horizontal) return false;
      if (drawerOpenRef.current) return true;
      return gesture.x0 <= 32 && gesture.dx > 14;
    },
    onPanResponderGrant: () => {
      drawerProgress.stopAnimation();
      drawerGestureStartOpen.current = drawerOpenRef.current;
      Keyboard.dismiss();
      if (!drawerOpenRef.current) {
        setModeMenuOpen(false);
        setTopMenuOpen(false);
        setPlusMenuOpen(false);
        setDrawerSearchOpen(false);
        setDrawerOpen(true);
      }
    },
    onPanResponderMove: (_evt, gesture) => {
      const next = drawerGestureStartOpen.current
        ? 1 - Math.abs(gesture.dx) / drawerWidth
        : gesture.dx / drawerWidth;
      drawerProgress.setValue(Math.max(0, Math.min(1, next)));
    },
    onPanResponderRelease: (_evt, gesture) => {
      const shouldOpen = drawerGestureStartOpen.current
        ? !(Math.abs(gesture.dx) > 56 || Math.abs(gesture.vx) > 0.4)
        : gesture.dx > 56 || gesture.vx > 0.4;
      if (shouldOpen) {
        setDrawerOpen(true);
        animateDrawer(1);
      } else {
        animateDrawer(0, () => setDrawerOpen(false));
      }
    },
    onPanResponderTerminate: () => {
      const shouldOpen = drawerProgressValue.current > 0.5;
      if (shouldOpen) {
        setDrawerOpen(true);
        animateDrawer(1);
      } else {
        animateDrawer(0, () => setDrawerOpen(false));
      }
    },
    onPanResponderTerminationRequest: () => false,
  });
  // Live keyboard height: composer sits right above the keyboard (no extra
  // home-indicator padding while it is up) and the drawer lifts above it.
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  useEffect(() => {
    const show = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      (e) => setKeyboardHeight(e.endCoordinates.height),
    );
    const hide = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => setKeyboardHeight(0),
    );
    return () => { show.remove(); hide.remove(); };
  }, []);
  const [settingsQuery, setSettingsQuery] = useState('');
  const [expandedSetting, setExpandedSetting] = useState<string | null>(null);
  const [largeText, setLargeText] = useState(false);
  const failedLive = useRef<{
    mode: LiveMode;
    body: string;
    conversationId: string;
    attachment: Attachment | null;
  } | null>(null);
  const [attachment, setAttachment] = useState<Attachment | null>(null);
  const [recording, setRecording] = useState(false);
  const [recordSecs, setRecordSecs] = useState(0);
  const [transcribing, setTranscribing] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recordTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const listRef = useRef<FlatList<Msg>>(null);

  // GitHub sign-in (saved in secure storage, restored on launch)
  const [githubProfile, setGithubProfile] = useState<GitHubProfile | null>(null);
  const [githubNote, setGithubNote] = useState<string | null>(null);
  const [device, setDevice] = useState<DeviceCode | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  // Palmy account (email sign-up/login + Google): saved session restored
  // on launch; login screen shows when no account/GitHub login is saved.
  const [account, setAccount] = useState<PalmyAccount | null>(null);
  const [accountNote, setAccountNote] = useState<string | null>(null);
  const [accountBusy, setAccountBusy] = useState(false);
  const [showLogin, setShowLogin] = useState(false);
  const [loginMode, setLoginMode] = useState<'menu' | 'email' | 'signup'>('menu');
  const [authName, setAuthName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authConfirm, setAuthConfirm] = useState('');
  const pollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollDeadline = useRef(0);
  // Set when a widget deep link (palmy-agent://…) has routed the app, so the
  // saved-settings load below does not overwrite where the widget sent Ji.
  const deepLinkApplied = useRef(false);

  // Face ID unlock (passkey-style; true WebAuthn passkeys need a native build)
  const [faceEnabled, setFaceEnabled] = useState(false);
  const [faceMethod, setFaceMethod] = useState<FaceUnlockMethod>(null);
  const [faceSupport, setFaceSupport] = useState<FaceUnlockSupport | null>(null);
  const [locked, setLocked] = useState(false);
  const [lockNote, setLockNote] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  // True only after Ji taps Sign out in this session, so the SQLite
  // profile backup below can never resurrect a login he just removed.
  const signedOutRef = useRef(false);
  const authenticating = useRef(false);
  const faceEnabledRef = useRef(false);
  faceEnabledRef.current = faceEnabled;

  const unlockWithFace = useCallback(async () => {
    if (authenticating.current) return;
    authenticating.current = true;
    try {
      const result = await authenticateWithFace('Unlock Palmy Agent');
      if (result.success || result.usedPasscodeFallback) {
        setFaceMethod(result.usedPasscodeFallback ? 'passcode-fallback' : 'face-id');
      }
      if (result.success) {
        setLocked(false);
        setLockNote(null);
      } else {
        setLocked(true);
        setLockNote(result.message);
      }
    } finally {
      authenticating.current = false;
    }
  }, []);

  // Login persistence (Ji, 2026-12-11): on launch, load the saved login
  // from this iPhone BEFORE showing any login screen — brief loading,
  // then straight to chat signed in. No network wait, and the saved
  // login is never cleared here: Ji stays signed in across close /
  // reopen / Expo reload until he taps Sign out. The token is checked
  // with GitHub afterwards in the background; even a rejected token
  // keeps the saved account (reported honestly, not erased). If Expo Go
  // dropped SecureStore, the non-secret profile backed up in SQLite
  // restores the account. Face ID/passcode unlock never clears login.
  useEffect(() => {
    (async () => {
      let faceOn = false;
      try {
        const [restore, faceState, support, savedAccount] = await Promise.all([
          restoreGitHubSignIn(),
          loadFaceUnlockState(),
          faceUnlockSupport(),
          loadSavedPalmyAccount(),
        ]);
        if (savedAccount) {
          setAccount(savedAccount.account);
          setAccountNote(
            `Signed in as ${savedAccount.account.name} (${savedAccount.account.email}) ` +
            `with ${savedAccount.account.method === 'google' ? 'Google' : 'email'} — saved on ` +
            'this iPhone. Close and reopen the app and you stay signed in; only Sign out removes it.',
          );
        } else if (restore.status !== 'signed-in') {
          // No saved login of any kind: show the login screen first
          // (Continue without account is always there — never trapped).
          setShowLogin(true);
        }
        faceOn = faceState.enabled;
        if (restore.status === 'signed-in') {
          setGithubProfile(restore.profile);
          setGithubNote(
            restore.tokenSaved
              ? `Signed in as @${restore.profile.login} — saved on this iPhone. Close and reopen the app and you stay signed in; only Sign out removes it.`
              : `Signed in as @${restore.profile.login} — saved account restored. The GitHub token was not in secure storage, so GitHub/Outlook actions may ask you to sign in again; your saved account stays until you tap Sign out.`,
          );
          persistGithubProfileBackup(restore.profile).catch(() => {});
        } else {
          // SecureStore had nothing (e.g. Expo Go dropped it): restore
          // the saved account from the SQLite profile backup.
          try {
            const rows = await db.select().from(settings)
              .where(eq(settings.key, 'githubProfile'));
            const backup = rows[0] ? JSON.parse(rows[0].value) : null;
            if (backup?.login && !signedOutRef.current) {
              setGithubProfile(backup);
              setGithubNote(
                `Signed in as @${backup.login} — saved account restored on this iPhone. Close and reopen the app and you stay signed in; only Sign out removes it.`,
              );
            }
          } catch {
            // Database not migrated yet: load() below retries the backup.
          }
        }
        setFaceSupport(support);
        setFaceEnabled(faceOn);
        setFaceMethod(faceState.method);
      } catch {
        // Never trap Ji on the loading screen because restore hiccuped.
      } finally {
        setAuthReady(true);
        if (faceOn) {
          setLocked(true);
          unlockWithFace();
        }
      }
      // Background token check — updates the saved profile if GitHub
      // confirms it, reports a rejected token, never logs Ji out.
      verifySavedGitHubSignIn()
        .then((v) => {
          if (signedOutRef.current) return;
          if (v.status === 'verified') {
            setGithubProfile(v.profile);
            persistGithubProfileBackup(v.profile).catch(() => {});
          } else if (v.status === 'rejected') {
            setGithubNote(
              `Signed in as @${v.profile.login} — saved account kept on this iPhone. GitHub no longer accepts the saved token, so GitHub/Outlook actions need a fresh sign-in (Sign out, then Sign in with GitHub). You stay signed in in the app until you tap Sign out.`,
            );
          }
        })
        .catch(() => {});
    })();
    // persistGithubProfileBackup is a stable local helper (db only).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unlockWithFace]);

  // Returning to the app re-locks it when Face ID unlock is on. The Face ID
  // prompt itself flips AppState, so ignore changes while authenticating.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (!faceEnabledRef.current || authenticating.current) return;
      if (state === 'background') setLocked(true);
      if (state === 'active') {
        setLocked((wasLocked) => {
          if (wasLocked) unlockWithFace();
          return wasLocked;
        });
      }
    });
    return () => sub.remove();
  }, [unlockWithFace]);

  useEffect(() => () => {
    if (pollTimer.current) clearTimeout(pollTimer.current);
  }, []);

  // Non-secret profile backup in SQLite (login + name + avatar only —
  // the token stays in SecureStore). This is what restores the saved
  // account if Expo Go ever drops SecureStore between sessions.
  async function persistGithubProfileBackup(profile: GitHubProfile | null) {
    if (profile) {
      const value = JSON.stringify(profile);
      await db.insert(settings).values({ key: 'githubProfile', value })
        .onConflictDoUpdate({ target: settings.key, set: { value } });
    } else {
      await db.delete(settings).where(eq(settings.key, 'githubProfile'));
    }
  }

  async function beginGitHubSignIn() {
    if (signingIn) return;
    setSigningIn(true);
    setGithubNote(null);
    try {
      const code = await startGitHubDeviceFlow();
      setDevice(code);
      pollDeadline.current = Date.now() + code.expiresIn * 1000;
      schedulePoll(code, code.interval);
      Linking.openURL(code.verificationUriComplete || code.verificationUri).catch(() => {});
    } catch (e) {
      setSigningIn(false);
      setGithubNote(e instanceof Error ? e.message : 'GitHub sign-in could not start.');
    }
  }

  function schedulePoll(code: DeviceCode, intervalSec: number) {
    if (pollTimer.current) clearTimeout(pollTimer.current);
    pollTimer.current = setTimeout(async () => {
      if (Date.now() > pollDeadline.current) {
        setSigningIn(false);
        setDevice(null);
        setGithubNote('That sign-in code expired. Tap Sign in with GitHub for a new code.');
        return;
      }
      const result = await pollGitHubDeviceFlow(code);
      if (result.status === 'pending') {
        schedulePoll(code, intervalSec);
      } else if (result.status === 'slow_down') {
        schedulePoll(code, result.interval);
      } else if (result.status === 'authorized') {
        setSigningIn(false);
        setDevice(null);
        signedOutRef.current = false;
        setShowLogin(false);
        setGithubProfile(result.profile);
        persistGithubProfileBackup(result.profile).catch(() => {});
        setGithubNote(
          `Signed in as @${result.profile.login}. Saved on this iPhone — close and reopen the app and you stay signed in.`,
        );
      } else {
        setSigningIn(false);
        setDevice(null);
        setGithubNote(
          result.status === 'expired'
            ? 'That sign-in code expired. Tap Sign in with GitHub for a new code.'
            : result.status === 'denied'
              ? 'Sign-in was denied on GitHub. Nothing was saved.'
              : result.message,
        );
      }
    }, Math.max(intervalSec, 5) * 1000);
  }

  function cancelGitHubSignIn() {
    if (pollTimer.current) clearTimeout(pollTimer.current);
    setSigningIn(false);
    setDevice(null);
    setGithubNote('Sign-in cancelled. Nothing was saved.');
  }

  function confirmSignOut() {
    Alert.alert('Sign out of GitHub?', 'This removes the saved GitHub sign-in from this iPhone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out',
        style: 'destructive',
        onPress: async () => {
          signedOutRef.current = true;
          await signOutGitHub();
          await persistGithubProfileBackup(null).catch(() => {});
          setGithubProfile(null);
          setGithubNote('Signed out. The saved sign-in was removed from this iPhone.');
        },
      },
    ]);
  }


  // --- Palmy account handlers (email / Google) ---
  const googleConfigured = Platform.OS === 'ios'
    ? !!GOOGLE_IOS_CLIENT_ID
    : Platform.OS === 'android'
      ? !!GOOGLE_ANDROID_CLIENT_ID
      : !!GOOGLE_WEB_CLIENT_ID;

  function accountSignedIn(a: PalmyAccount) {
    setAccount(a);
    setShowLogin(false);
    setAuthPassword('');
    setAuthConfirm('');
    if (a.name.trim()) setName(a.name.trim());
    setAccountNote(
      `Signed in as ${a.name} (${a.email}) with ${a.method === 'google' ? 'Google' : 'email'}. ` +
      'Saved on this iPhone — close and reopen the app and you stay signed in.',
    );
  }

  async function submitEmailAuth() {
    if (accountBusy) return;
    const email = authEmail.trim();
    if (loginMode === 'signup') {
      if (!authName.trim()) { setAccountNote('Enter your name to create an account.'); return; }
      if (authPassword.length < 8) { setAccountNote('Password must be at least 8 characters.'); return; }
      if (authPassword !== authConfirm) { setAccountNote('Passwords do not match. Type the same password twice.'); return; }
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setAccountNote('Enter a valid email address.');
      return;
    }
    if (!authPassword) { setAccountNote('Enter your password.'); return; }
    setAccountBusy(true);
    setAccountNote(null);
    try {
      const a = loginMode === 'signup'
        ? await signUpWithEmail(palmyEndpoint, authName, email, authPassword)
        : await logInWithEmail(palmyEndpoint, email, authPassword);
      accountSignedIn(a);
    } catch (e) {
      setAccountNote(e instanceof Error ? e.message : 'Login failed. Nothing was saved.');
    } finally {
      setAccountBusy(false);
    }
  }

  const handleGoogleIdToken = useCallback(async (idToken: string) => {
    setAccountBusy(true);
    setAccountNote(null);
    try {
      accountSignedIn(await logInWithGoogleIdToken(palmyEndpoint, idToken));
    } catch (e) {
      setAccountNote(e instanceof Error ? e.message : 'Google sign-in failed. Nothing was saved.');
    } finally {
      setAccountBusy(false);
    }
    // palmyEndpoint is read fresh on each Google sign-in.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [palmyEndpoint]);

  const handleGoogleError = useCallback((message: string) => {
    setAccountNote(message);
  }, []);

  async function submitForgotPassword() {
    if (!authEmail.trim()) {
      setAccountNote('Enter the email you signed up with first, then tap Forgot password.');
      return;
    }
    setAccountBusy(true);
    try {
      setAccountNote(await forgotPassword(palmyEndpoint, authEmail));
    } catch (e) {
      setAccountNote(e instanceof Error ? e.message : 'Forgot password hit a problem.');
    } finally {
      setAccountBusy(false);
    }
  }

  function confirmAccountSignOut() {
    Alert.alert(
      'Sign out?',
      'This removes the saved email/Google login from this iPhone. Your chats and GitHub sign-in stay.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign out',
          style: 'destructive',
          onPress: async () => {
            await signOutPalmyAccount(palmyEndpoint);
            setAccount(null);
            setAccountNote('Signed out. The saved login was removed from this iPhone.');
          },
        },
      ],
    );
  }

  async function toggleFaceUnlock(on: boolean) {
    if (!on) {
      // Turning it off requires proving it's Ji first.
      const result = await authenticateWithFace('Turn off Face ID unlock');
      if (!result.success) {
        Alert.alert('Still on', result.message ?? 'Face ID unlock stays on.');
        return;
      }
      await saveFaceUnlockEnabled(false);
      setFaceEnabled(false);
      setFaceMethod(null);
      setLocked(false);
      return;
    }
    const support = await faceUnlockSupport();
    setFaceSupport(support);
    if (!support.available) {
      Alert.alert(`${support.label} not available`, support.reason ?? 'Face ID is not available here.');
      return;
    }
    const result = await authenticateWithFace('Turn on Face ID unlock');
    if (!result.success) {
      Alert.alert('Not turned on', result.message ?? 'Face ID unlock was not turned on.');
      return;
    }
    const method: FaceUnlockMethod = result.usedPasscodeFallback
      ? 'passcode-fallback'
      : 'face-id';
    await saveFaceUnlockEnabled(true, method);
    setFaceEnabled(true);
    setFaceMethod(method);
    Alert.alert(
      result.usedPasscodeFallback
        ? 'Face ID on — passcode fallback'
        : 'Face ID on',
      result.usedPasscodeFallback
        ? 'That was your iPhone passcode for Expo Go, not Face ID. Expo Go does not carry Palmy Agent\'s Face ID usage description, so true Face ID needs an EAS development/production build. Until then Palmy Agent locks when you leave it and iOS asks for the passcode (labelled passcode fallback). Your saved GitHub sign-in stays behind the lock.'
        : 'Palmy Agent will ask for Face ID when you open it or come back to it. Your saved GitHub sign-in stays behind the lock.',
    );
  }

  const load = useCallback(async () => {
    if (!success) return;
    setMsgs((await db.select().from(messages).orderBy(desc(messages.id)).limit(500)).reverse());
    setDrafts(await db.select().from(codingDrafts).orderBy(desc(codingDrafts.updatedAt)));
    (await db.select().from(settings)).forEach((r) => {
      if (r.key === 'name') setName(r.value);
      if (r.key === 'approval') setApproval(r.value);
      if (r.key === 'mode' && !deepLinkApplied.current && MODES.includes(r.value)) setMode(r.value);
      if (r.key === 'conversationId' && !deepLinkApplied.current) setConversationId(r.value);
      if (r.key === 'palmyEndpoint') setPalmyEndpoint(r.value);
      if (r.key === 'largeText') setLargeText(r.value === 'true');
      if (r.key === 'githubProfile' && !signedOutRef.current) {
        try {
          const backup = JSON.parse(r.value);
          if (backup?.login) { setGithubProfile((prev) => prev ?? backup); setShowLogin(false); }
        } catch {
          // Ignore a corrupt backup row; SecureStore restore already ran.
        }
      }
    });
  }, [success, setName, setApproval, setMode, setConversationId]);

  useEffect(() => { load(); }, [load]);

  const visibleMsgs = useMemo(
    () => msgs.filter((m) => m.mode === mode && m.conversationId === conversationId),
    [msgs, mode, conversationId],
  );

  // History drawer threads, built from the real saved SQLite messages.
  const threads = useMemo<Thread[]>(() => {
    const byId = new Map<string, Thread>();
    for (const m of msgs) {
      const key = `${m.mode}:${m.conversationId}`;
      const existing = byId.get(key);
      if (!existing) {
        byId.set(key, {
          id: m.conversationId,
          mode: m.mode,
          title: m.role === 'user' ? m.body : 'Saved chat',
          updatedAt: m.createdAt,
          hasImage: m.attachmentKind === 'photo',
          hasAttachment: !!m.attachmentName,
        });
      } else {
        existing.updatedAt = Math.max(existing.updatedAt, m.createdAt);
        existing.hasImage = existing.hasImage || m.attachmentKind === 'photo';
        existing.hasAttachment = existing.hasAttachment || !!m.attachmentName;
        if (existing.title === 'Saved chat' && m.role === 'user') existing.title = m.body;
      }
    }
    return [...byId.values()].sort((a, b) => b.updatedAt - a.updatedAt);
  }, [msgs]);

  async function saveSetting(key: string, value: string) {
    await db.insert(settings).values({ key, value })
      .onConflictDoUpdate({ target: settings.key, set: { value } });
  }

  // Plugin page is the one place for Coding / Outlook / GitHub /
  // TestFlight. No Screens list anywhere in the drawer or main UI.
  function openPlugin(section: PluginSection | null = null) {
    Keyboard.dismiss();
    setPluginSection(section);
    setTab('Plugin');
    closeDrawer();
    setTopMenuOpen(false);
    setPlusMenuOpen(false);
    setModeMenuOpen(false);
  }

  async function checkOutlook() {
    if (outlookBusy) return;
    setOutlookBusy(true);
    setOutlookNote(null);
    try {
      const token = await loadSavedGitHubToken();
      const status = await fetchOutlookStatus(palmyEndpoint, token);
      setOutlookStatus(status);
      setOutlookNote(status.detail);
    } catch (e) {
      setOutlookStatus(null);
      setOutlookNote(
        e instanceof Error
          ? e.message
          : 'Outlook check failed. Nothing was read or sent.',
      );
    } finally {
      setOutlookBusy(false);
    }
  }

  async function showOutlookRecent() {
    if (outlookBusy) return;
    setOutlookBusy(true);
    try {
      const token = await loadSavedGitHubToken();
      const recent = await fetchOutlookRecent(palmyEndpoint, token);
      setOutlookRecent(recent.messages);
      setOutlookNote(recent.detail);
    } catch (e) {
      setOutlookNote(
        e instanceof Error ? e.message : 'Could not load recent Outlook mail.',
      );
    } finally {
      setOutlookBusy(false);
    }
  }

  async function prepareOutlook() {
    if (outlookBusy) return;
    setOutlookBusy(true);
    try {
      const token = await loadSavedGitHubToken();
      setOutlookNote(
        await prepareOutlookEmail(
          { to: outlookTo, subject: outlookSubject, body: outlookBody },
          palmyEndpoint,
          token,
        ),
      );
    } catch (e) {
      setOutlookNote(
        e instanceof Error ? e.message : 'Could not prepare that email. Nothing was sent.',
      );
    } finally {
      setOutlookBusy(false);
    }
  }

  function newChat() {
    const id = `c-${Date.now()}`;
    setConversationId(id);
    saveSetting('conversationId', id);
    setInput('');
    setTab('Chat');
    closeDrawer();
    setModeMenuOpen(false);
    setPlusMenuOpen(false);
    setLiveError(null);
    failedLive.current = null;
    setAttachment(null);
    setVoiceNote(null);
  }

  function openThread(thread: Thread) {
    setMode(thread.mode);
    saveSetting('mode', thread.mode);
    setConversationId(thread.id);
    saveSetting('conversationId', thread.id);
    setTab('Chat');
    closeDrawer();
  }

  // Home-screen widget deep links (palmy-agent://chat/new?mode=Palmy,
  // palmy-agent://chat?mode=WhatsApp, palmy-agent://github, …). Also works
  // for any palmy-agent:// link. Face ID lock still applies on open.
  useEffect(() => {
    const handle = (url: string | null | undefined) => {
      const link = parseWidgetDeepLink(url);
      if (!link) return;
      deepLinkApplied.current = true;
      closeDrawer();
      setModeMenuOpen(false);
      if (link.kind === 'tab') {
        if (link.tab === 'Plugin') openPlugin(link.section ?? null);
        else setTab(link.tab);
        return;
      }
      setMode(link.mode);
      saveSetting('mode', link.mode);
      if (link.kind === 'new-chat') {
        newChat();
      } else {
        setTab('Chat');
      }
    };
    Linking.getInitialURL().then(handle).catch(() => {});
    const sub = Linking.addEventListener('url', (event) => handle(event.url));
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Push a plain status + last-chat snapshot to the home-screen widget.
  // No-op in Expo Go / Android (widgets need an EAS development/production
  // build). No tokens or secrets — only what the history drawer already shows.
  useEffect(() => {
    const last = threads[0];
    updatePalmyWidget({
      status: githubProfile
        ? `Mode: ${mode} · GitHub signed in as @${githubProfile.login}`
        : `Mode: ${mode} · GitHub not signed in`,
      lastChatTitle: last ? last.title.slice(0, 80) : '',
      lastChatMode: last ? last.mode : '',
      updatedLabel: `Updated ${new Date().toLocaleTimeString([], {
        hour: 'numeric',
        minute: '2-digit',
      })}`,
    });
  }, [threads, githubProfile, mode]);

  function deleteThread(thread: Thread) {
    Alert.alert('Delete chat?', 'This deletes the saved messages in this chat from this iPhone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          const rows = msgs.filter((m) => m.mode === thread.mode && m.conversationId === thread.id);
          for (const row of rows) await db.delete(messages).where(eq(messages.id, row.id));
          if (thread.id === conversationId && thread.mode === mode) newChat();
          load();
        },
      },
    ]);
  }

  const NOT_CONNECTED_REASON: Record<string, string> = {
    ChatGPT: 'ChatGPT is not connected yet — it needs OpenAI API access/credits connected on the server. Your message was saved locally only — nothing was sent.',
  };

  async function attachmentPayload(
    att: Attachment | null,
    replyMode: LiveMode = 'Palmy',
  ): Promise<{
    payload: AttachmentPayload | null;
    note: string;
  }> {
    if (!att) return { payload: null, note: '' };
    const readable = replyMode === 'Grok' ? GROK_READABLE_MIME : READABLE_MIME;
    if (!readable.test(att.mimeType)) {
      return {
        payload: null,
        note: replyMode === 'Grok'
          ? ` [Attached: ${att.name} (${att.mimeType || 'unknown type'}) — Grok attach supports PNG/JPEG photos and text files only, so the file itself was NOT uploaded; it is saved on this iPhone only.]`
          : ` [Attached: ${att.name} (${att.mimeType || 'unknown type'}) — this file type cannot be read by ${replyMode} yet, so the file itself was NOT uploaded; it is saved on this iPhone only.]`,
      };
    }
    if (att.size && att.size > MAX_UPLOAD_BYTES) {
      return {
        payload: null,
        note: ` [Attached: ${att.name} (${formatSize(att.size)}) — over the 8 MB upload limit, so the file itself was NOT uploaded; it is saved on this iPhone only.]`,
      };
    }
    try {
      const base64 = await new File(att.uri).base64();
      return {
        payload: { name: att.name, mimeType: att.mimeType, base64 },
        note: ` [Attached: ${att.name} — included with this message.]`,
      };
    } catch {
      return {
        payload: null,
        note: ` [Attached: ${att.name} — could not read the file to upload it; it is saved on this iPhone only.]`,
      };
    }
  }

  async function requestLiveReply(
    replyMode: LiveMode,
    body: string,
    threadId: string,
    att: Attachment | null = null,
  ) {
    setLiveTypingMode(replyMode);
    setLiveError(null);
    try {
      const history = msgs
        .filter((m) => m.mode === replyMode && m.conversationId === threadId)
        .slice(-11)
        .map((m) => ({
          role: m.role === 'assistant' ? ('assistant' as const) : ('user' as const),
          content: m.body,
        }));
      // On Retry the user message is already the last saved one.
      const { payload, note } = await attachmentPayload(att, replyMode);
      const content = (body || (att ? `Look at this attachment: ${att.name}` : '')) + note;
      const last = history[history.length - 1];
      if (last && last.role === 'user' && (last.content === body || !body)) {
        history[history.length - 1] = { role: 'user', content };
      } else {
        history.push({ role: 'user', content });
      }
      const reply = replyMode === 'Gemini'
        ? await fetchGeminiReply(history, palmyEndpoint, payload)
        : replyMode === 'Grok'
          ? await fetchGrokReply(history, palmyEndpoint, payload)
          : await fetchPalmyReply(history, palmyEndpoint, payload);
      await db.insert(messages).values({
        mode: replyMode, conversationId: threadId, role: 'assistant', body: reply, createdAt: Date.now(),
      });
      failedLive.current = null;
    } catch (e) {
      failedLive.current = { mode: replyMode, body, conversationId: threadId, attachment: att };
      setLiveError({
        mode: replyMode,
        message: e instanceof Error ? e.message : `${replyMode} could not reply. Tap Retry.`,
      });
    } finally {
      setLiveTypingMode(null);
      await load();
      requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
    }
  }

  async function pickPhoto() {
    setPlusMenuOpen(false);
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Photo access needed',
          'Allow photo access for Expo Go in iOS Settings to attach a photo. Nothing was attached.',
        );
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.85,
      });
      if (result.canceled || !result.assets?.length) return;
      const asset = result.assets[0];
      const name = asset.fileName || `photo-${Date.now()}.jpg`;
      setAttachment({
        name,
        uri: asset.uri,
        mimeType: asset.mimeType || guessMime(name, 'image/jpeg'),
        size: asset.fileSize ?? null,
        kind: 'photo',
      });
    } catch (e) {
      Alert.alert('Could not attach photo', e instanceof Error ? e.message : 'Photo picker failed.');
    }
  }

  async function pickFile() {
    setPlusMenuOpen(false);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (result.canceled || !result.assets?.length) return;
      const asset = result.assets[0];
      setAttachment({
        name: asset.name,
        uri: asset.uri,
        mimeType: asset.mimeType || guessMime(asset.name, 'application/octet-stream'),
        size: asset.size ?? null,
        kind: 'file',
      });
    } catch (e) {
      Alert.alert('Could not attach file', e instanceof Error ? e.message : 'File picker failed.');
    }
  }

  async function startVoice() {
    setPlusMenuOpen(false);
    if (recording || transcribing) return;
    try {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        setVoiceNote('Microphone access is off. Allow microphone for Expo Go in iOS Settings, then tap the mic again.');
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setRecording(true);
      setRecordSecs(0);
      setVoiceNote(null);
      recordTimer.current = setInterval(() => setRecordSecs((v) => v + 1), 1000);
    } catch (e) {
      setVoiceNote(e instanceof Error ? `Could not start recording: ${e.message}` : 'Could not start recording.');
    }
  }

  async function stopVoice(cancel: boolean) {
    if (!recording) return;
    if (recordTimer.current) clearInterval(recordTimer.current);
    setRecording(false);
    try {
      await recorder.stop();
    } catch {
      // fall through to uri check / honest error below
    }
    await setAudioModeAsync({ allowsRecording: false }).catch(() => {});
    if (cancel) {
      setVoiceNote('Voice recording cancelled — nothing was transcribed or sent.');
      return;
    }
    const uri = recorder.uri;
    if (!uri) {
      setVoiceNote('Recording produced no audio file. Try again.');
      return;
    }
    setTranscribing(true);
    setVoiceNote('Transcribing…');
    try {
      const base64 = await new File(uri).base64();
      // Queues/retries automatically if Palmy/backend is busy — the
      // recording is kept and the transcript lands in the composer.
      const transcript = await transcribeVoice(
        { base64, mimeType: 'audio/m4a' },
        palmyEndpoint,
        (note) => setVoiceNote(note),
      );
      if (transcript.toLowerCase().includes('(no speech heard)')) {
        setVoiceNote('No speech heard — nothing was added. Tap the mic and try again.');
      } else {
        const current = useAppStore.getState().chatInput;
        setInput(current.trim() ? `${current.trim()} ${transcript}` : transcript);
        setVoiceNote('Transcript added below — review it, then tap send.');
      }
    } catch (e) {
      setVoiceNote(
        e instanceof Error
          ? `Transcription failed: ${e.message} Nothing was added.`
          : 'Transcription failed. Nothing was added.',
      );
    } finally {
      setTranscribing(false);
    }
  }

  function send(text?: string) {
    const rawBody = (text ?? input).trim();
    const body = homeKind === 'Task' && rawBody && !/^task:/i.test(rawBody)
      ? `Task: ${rawBody}` : rawBody;
    const att = text ? null : attachment;
    if ((!body && !att) || palmyTyping || whatsappSending || recording || transcribing) return;
    // WhatsApp mode sends directly when Ji taps send — no confirmation
    // popup. The inline Sending… / Sent state below shows the result.
    void doSend(body, att);
  }

  // Direct WhatsApp send through the approved Palmy Agent route, with the
  // cool inline state. Retry reuses this without duplicating the saved
  // user message.
  async function sendWhatsAppDirect(
    body: string,
    att: Attachment | null,
    threadId: string,
  ) {
    setWhatsappStatus({
      status: 'sending',
      message: 'Sending… to you on WhatsApp',
      conversationId: threadId,
      body,
      attachment: att,
    });
    requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
    try {
      await sendWhatsAppMessage(
        body || `(attachment only: ${att?.name ?? 'file'})`,
        palmyEndpoint,
      );
      setWhatsappStatus({
        status: 'sent',
        message: `Sent to you on WhatsApp${att ? ` · Attachment ${att.name} stayed on this iPhone only (text only)` : ''}`,
        conversationId: threadId,
        body,
        attachment: att,
      });
    } catch (e) {
      setWhatsappStatus({
        status: 'failed',
        message: e instanceof Error
          ? `WhatsApp send failed: ${e.message} Your message is saved on this iPhone.`
          : 'WhatsApp send failed. Your message is saved on this iPhone.',
        conversationId: threadId,
        body,
        attachment: att,
      });
    } finally {
      requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
    }
  }

  async function retryWhatsApp() {
    const failed = whatsappStatus;
    if (!failed || failed.status !== 'failed' || whatsappSending) return;
    await sendWhatsAppDirect(failed.body, failed.attachment, failed.conversationId);
  }

  async function doSend(body: string, att: Attachment | null) {
    setInput('');
    setAttachment(null);
    setPlusMenuOpen(false);
    setVoiceNote(null);
    await db.insert(messages).values({
      mode,
      conversationId,
      role: 'user',
      body,
      attachmentName: att?.name ?? null,
      attachmentUri: att?.uri ?? null,
      attachmentMime: att?.mimeType ?? null,
      attachmentSize: att?.size ?? null,
      attachmentKind: att?.kind ?? null,
      createdAt: Date.now(),
    });
    await load();
    requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
    if (mode === 'Palmy' || mode === 'Gemini' || mode === 'Grok') {
      await requestLiveReply(mode, body, conversationId, att);
      return;
    }
    if (mode === 'WhatsApp') {
      await sendWhatsAppDirect(body, att, conversationId);
      return;
    }
    let reply: string;
    {
      reply = NOT_CONNECTED_REASON[mode]
        ?? `${mode} is not connected yet in this app. Your message was saved locally only — nothing was sent.`;
      if (att) reply += ` Attachment ${att.name} was saved on this iPhone only — not uploaded anywhere.`;
    }
    await db.insert(messages).values({
      mode, conversationId, role: 'assistant', body: reply, createdAt: Date.now(),
    });
    await load();
    requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
  }

  async function retryLive() {
    const failed = failedLive.current;
    if (!failed || palmyTyping) return;
    await requestLiveReply(failed.mode, failed.body, failed.conversationId, failed.attachment);
  }

  async function saveDraft() {
    if (!draftTitle.trim() && !draftBody.trim()) return;
    await db.insert(codingDrafts).values({
      title: draftTitle.trim() || 'Untitled draft', body: draftBody, updatedAt: Date.now(),
    });
    setDraftTitle('');
    setDraftBody('');
    load();
    Alert.alert('Saved', 'Coding draft saved in SQLite on this device.');
  }

  function renderGitHubContent() {
    return (
      <>
        {githubProfile ? (
          <View style={s.profileRow}>
            {!!githubProfile.avatarUrl && (
              <Image source={{ uri: githubProfile.avatarUrl }} style={s.avatar} />
            )}
            <View style={{ flex: 1 }}>
              <Text style={s.cardTitle}>
                {githubProfile.name ? `${githubProfile.name} ` : ''}@{githubProfile.login}
              </Text>
              <Text style={s.threadHint}>GitHub · signed in · saved on this iPhone</Text>
            </View>
          </View>
        ) : (
          <>
            <Text style={s.cardTitle}>GitHub</Text>
            <Text style={s.body}>
              Sign in once and the app saves you — close it, reopen it, you are still signed in.
            </Text>
          </>
        )}
        {!!githubNote && <Text style={s.sub}>{githubNote}</Text>}
        {device && (
          <View style={s.deviceBox}>
            <Text style={s.sub}>Enter this code on GitHub:</Text>
            <Text style={s.deviceCode}>{device.userCode}</Text>
            <Text style={s.sub}>
              Approve at {GITHUB_DEVICE_URL.replace('https://', '')}, then come back here.
              Waiting for GitHub…
            </Text>
            <Pressable
              style={s.secondaryBtn}
              onPress={() =>
                Linking.openURL(device.verificationUriComplete || device.verificationUri).catch(() => {})
              }
            >
              <Text style={s.secondaryBtnText}>Open github.com/login/device</Text>
            </Pressable>
          </View>
        )}
        {signingIn ? (
          <Pressable style={s.secondaryBtn} onPress={cancelGitHubSignIn}>
            <Text style={s.secondaryBtnText}>Cancel sign-in</Text>
          </Pressable>
        ) : githubProfile ? (
          <Pressable style={s.secondaryBtn} onPress={confirmSignOut}>
            <Text style={s.secondaryBtnText}>Sign out of GitHub</Text>
          </Pressable>
        ) : (
          <Pressable style={s.primaryBtn} onPress={beginGitHubSignIn}>
            <Text style={s.primaryBtnText}>Sign in with GitHub</Text>
          </Pressable>
        )}
      </>
    );
  }

  function renderGitHubCard() {
    return <View style={s.card}>{renderGitHubContent()}</View>;
  }


  // Login / sign-up (Ji: "Add email login and sign up and google").
  // Same content on the login screen and in Settings → Account.
  function renderAccountContent() {
    if (account) {
      return (
        <>
          <Text style={s.cardTitle}>{account.name}</Text>
          <Text style={s.threadHint}>
            {account.email} · signed in with {account.method === 'google' ? 'Google' : 'email'} · saved on this iPhone
          </Text>
          {!!accountNote && <Text style={s.sub}>{accountNote}</Text>}
          <Pressable style={s.secondaryBtn} onPress={confirmAccountSignOut} accessibilityLabel="Sign out">
            <Text style={s.secondaryBtnText}>Sign out</Text>
          </Pressable>
        </>
      );
    }
    return (
      <>
        {googleConfigured ? (
          <GoogleSignInButton
            onIdToken={handleGoogleIdToken}
            onError={handleGoogleError}
            disabled={accountBusy}
          />
        ) : (
          <Pressable
            style={s.secondaryBtn}
            accessibilityLabel="Continue with Google"
            onPress={() => setAccountNote(GOOGLE_SETUP_MESSAGE)}
          >
            <Text style={s.secondaryBtnText}>G  Continue with Google</Text>
          </Pressable>
        )}
        {loginMode === 'menu' && (
          <>
            <Pressable
              style={s.primaryBtn}
              accessibilityLabel="Email login"
              onPress={() => { setLoginMode('email'); setAccountNote(null); }}
            >
              <Text style={s.primaryBtnText}>Email login</Text>
            </Pressable>
            <Pressable
              style={s.secondaryBtn}
              accessibilityLabel="Create account, sign up"
              onPress={() => { setLoginMode('signup'); setAccountNote(null); }}
            >
              <Text style={s.secondaryBtnText}>Create account / Sign up</Text>
            </Pressable>
          </>
        )}
        {loginMode !== 'menu' && (
          <>
            <Text style={s.cardTitle}>{loginMode === 'signup' ? 'Create account' : 'Email login'}</Text>
            {loginMode === 'signup' && (
              <TextInput
                style={s.field} value={authName} onChangeText={setAuthName}
                placeholder="Name" placeholderTextColor="#8e8e8e"
                autoCapitalize="words" autoCorrect={false}
                accessibilityLabel="Name"
              />
            )}
            <TextInput
              style={s.field} value={authEmail} onChangeText={setAuthEmail}
              placeholder="Email" placeholderTextColor="#8e8e8e"
              autoCapitalize="none" autoCorrect={false} keyboardType="email-address"
              textContentType="emailAddress" accessibilityLabel="Email"
            />
            <TextInput
              style={s.field} value={authPassword} onChangeText={setAuthPassword}
              placeholder="Password" placeholderTextColor="#8e8e8e"
              secureTextEntry autoCapitalize="none" autoCorrect={false}
              textContentType={loginMode === 'signup' ? 'newPassword' : 'password'}
              accessibilityLabel="Password"
            />
            {loginMode === 'signup' && (
              <TextInput
                style={s.field} value={authConfirm} onChangeText={setAuthConfirm}
                placeholder="Confirm password" placeholderTextColor="#8e8e8e"
                secureTextEntry autoCapitalize="none" autoCorrect={false}
                textContentType="newPassword" accessibilityLabel="Confirm password"
              />
            )}
            <Pressable
              style={s.primaryBtn} disabled={accountBusy}
              accessibilityLabel={loginMode === 'signup' ? 'Sign up' : 'Log in'}
              onPress={submitEmailAuth}
            >
              <Text style={s.primaryBtnText}>
                {accountBusy ? 'Working…' : loginMode === 'signup' ? 'Sign up' : 'Log in'}
              </Text>
            </Pressable>
            {loginMode === 'email' && (
              <Pressable onPress={submitForgotPassword} accessibilityLabel="Forgot password">
                <Text style={[s.sub, { textAlign: 'center' }]}>Forgot password?</Text>
              </Pressable>
            )}
            <Pressable
              onPress={() => setLoginMode(loginMode === 'signup' ? 'email' : 'signup')}
              accessibilityLabel={loginMode === 'signup' ? 'Already have an account, log in' : 'New here, create account'}
            >
              <Text style={[s.sub, { textAlign: 'center' }]}>
                {loginMode === 'signup' ? 'Already have an account? Log in' : 'New here? Create account / Sign up'}
              </Text>
            </Pressable>
          </>
        )}
        {!!accountNote && <Text style={s.sub}>{accountNote}</Text>}
        <Text style={s.threadHint}>
          Your password is hashed on the Palmy server — never saved in this app.
          Login is saved in secure storage on this iPhone until you sign out.
        </Text>
      </>
    );
  }

  function renderLoginScreen() {
    return (
      <KeyboardAvoidingView
        style={{ flex: 1, backgroundColor: BG }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <StatusBar style="light" />
        <ScrollView contentContainerStyle={s.loginPage} keyboardShouldPersistTaps="handled">
          <SparkleMark size={40} />
          <Text style={s.pageTitle}>Palmy Agent</Text>
          <Text style={s.sub}>Log in or create an account. Your login saves on this iPhone.</Text>
          {renderAccountContent()}
          {!account && !githubProfile && (
            <>
              <Text style={[s.sub, { textAlign: 'center' }]}>or</Text>
              {signingIn || device ? renderGitHubContent() : (
                <Pressable
                  style={s.secondaryBtn} onPress={beginGitHubSignIn}
                  accessibilityLabel="Continue with GitHub"
                >
                  <Text style={s.secondaryBtnText}>⎇  Continue with GitHub</Text>
                </Pressable>
              )}
              {!!githubNote && !device && <Text style={s.sub}>{githubNote}</Text>}
            </>
          )}
          <Pressable
            onPress={() => setShowLogin(false)}
            accessibilityLabel="Continue without account"
          >
            <Text style={[s.sub, { textAlign: 'center' }]}>Continue without account</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  // Real chat-history export through the iOS share sheet (Ji picks where it
  // goes; nothing is sent automatically).
  async function exportChatHistory() {
    if (msgs.length === 0) {
      Alert.alert('No chat history', 'There are no saved chat messages to export yet.');
      return;
    }
    const lines = msgs.map((m) => {
      const when = new Date(m.createdAt).toLocaleString();
      const who = m.role === 'user' ? (name.trim() || 'Ji') : 'Palmy Agent';
      const att = m.attachmentName ? ` [attachment: ${m.attachmentName}]` : '';
      return `[${when}] ${m.mode} · ${who}: ${m.body}${att}`;
    });
    try {
      await Share.share({
        title: 'Palmy Agent chat history',
        message: `Palmy Agent chat history (${msgs.length} messages)\n\n${lines.join('\n\n')}`,
      });
    } catch (e) {
      Alert.alert('Export failed', e instanceof Error ? e.message : 'The share sheet could not be opened.');
    }
  }

  // Settings: clean dark grouped list — profile header, search, rounded
  // group cards with icon rows, chevrons, and toggles. Complex controls
  // (GitHub sign-in, backend URL, Face ID details, widget steps) expand in
  // place. Every row works or honestly says it is not connected yet.
  function renderSettings() {
    const q = settingsQuery.trim().toLowerCase();
    const matches = (...terms: string[]) =>
      !q || terms.some((t) => t.toLowerCase().includes(q));
    const togglePanel = (key: string) =>
      setExpandedSetting((cur) => (cur === key ? null : key));
    const appVersion = Constants.expoConfig?.version ?? '1.0.0';
    const backendOrigin = derivedServerOrigin();
    const backendValue = palmyEndpoint.trim()
      ? 'Override set'
      : backendOrigin
        ? 'Auto (tunnel)'
        : 'Not set';

    const Group = ({ title, children }: { title: string; children: React.ReactNode }) => (
      <View style={s.settingsGroupWrap}>
        <Text style={s.settingsGroupTitle}>{title}</Text>
        <View style={s.settingsGroup}>{children}</View>
      </View>
    );

    const Row = ({
      icon, iconBg, title, subtitle, value, onPress, right, danger, last,
    }: {
      icon: string;
      iconBg?: string;
      title: string;
      subtitle?: string;
      value?: string;
      onPress?: () => void;
      right?: React.ReactNode;
      danger?: boolean;
      last?: boolean;
    }) => {
      const content = (
        <>
          <View style={[s.settingsIcon, !!iconBg && { backgroundColor: iconBg }]}>
            <Text style={s.settingsIconText}>{icon}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text
              style={[
                s.settingsRowTitle,
                largeText && s.settingsRowTitleLarge,
                danger && s.settingsRowDanger,
              ]}
            >
              {title}
            </Text>
            {!!subtitle && (
              <Text style={s.settingsRowSubtitle} numberOfLines={2}>{subtitle}</Text>
            )}
          </View>
          {!!value && <Text style={s.settingsRowValue}>{value}</Text>}
          {right}
          {!!onPress && <Text style={s.settingsChevron}>›</Text>}
        </>
      );
      const rowStyle = [s.settingsRow, !last && s.settingsRowBorder];
      return onPress ? (
        <Pressable style={rowStyle} onPress={onPress} accessibilityLabel={title}>
          {content}
        </Pressable>
      ) : (
        <View style={rowStyle}>{content}</View>
      );
    };

    const Detail = ({ children }: { children: React.ReactNode }) => (
      <View style={s.settingsDetail}>{children}</View>
    );

    const showProfile = matches('account', 'profile', 'name', 'github', 'ji', githubProfile?.login ?? '');
    const showName = matches('account', 'name', 'profile', 'ji');
    const showGitHub = matches('account', 'github', 'sign in', 'sign out', 'saved sign-in', githubProfile?.login ?? '');
    const showAccount = matches('account', 'email', 'google', 'login', 'log in', 'sign up', 'create account', 'sign out', account?.email ?? '', account?.name ?? '');
    const showTheme = matches('appearance', 'theme', 'dark', 'light', 'display');
    const showLargeText = matches('appearance', 'text size', 'larger text', 'display', 'font');
    const showWidget = matches('appearance', 'widget', 'home screen', 'display');
    const showVoice = matches('voice', 'microphone', 'mic', 'transcribe', 'chat');
    const showMode = matches('default mode', 'mode', 'palmy', 'whatsapp', 'chatgpt', 'grok', 'gemini', 'chat');
    const showFace = matches('privacy', 'security', 'face id', 'unlock', 'passkey');
    const showApproval = matches('privacy', 'security', 'approval', 'ask before', 'send', 'write');
    const showOnDevice = matches('privacy', 'security', 'data saved', 'on device', 'sqlite', 'keychain');
    const showHistory = matches('data', 'chat history', 'history', 'chats', 'messages');
    const showExport = matches('data', 'export', 'share', 'chat history');
    const showClear = matches('data', 'clear', 'delete', 'chat history');
    const showBackend = matches('backend', 'server', 'endpoint', 'url', 'fastify', 'connection');
    const showEmailSupport = matches('support', 'email', 'help', 'contact', SUPPORT_EMAIL);
    const showCopySupport = matches('support', 'copy', 'email', 'help', SUPPORT_EMAIL);
    const showVersion = matches('about', 'version', 'palmy agent');
    const showLicense = matches('about', 'license', 'palmy flask llc', 'copyright');
    const showRepo = matches('about', 'github', 'repository', 'repo', 'source');
    const showStack = matches('about', 'stack', 'expo', 'react native', 'sqlite', 'drizzle', 'zustand');
    const anyGroup =
      showName || showGitHub || showAccount || showTheme || showLargeText || showWidget ||
      showVoice || showMode || showFace || showApproval || showOnDevice ||
      showHistory || showExport || showClear || showBackend ||
      showEmailSupport || showCopySupport || showVersion || showLicense ||
      showRepo || showStack;

    return (
      <ScrollView contentContainerStyle={s.settingsPage} keyboardShouldPersistTaps="handled">
        <View style={s.drawerBrand}>
          <SparkleMark size={24} />
          <Text style={s.settingsTitle}>Settings</Text>
        </View>

        {showProfile && (
          <Pressable
            style={s.profileHeader}
            accessibilityLabel={githubProfile ? `Account: ${name.trim() || 'Ji'}, GitHub @${githubProfile.login}` : 'Account: sign in with GitHub'}
            onPress={() => { setSettingsQuery(''); setExpandedSetting('account'); }}
          >
            {githubProfile?.avatarUrl ? (
              <Image source={{ uri: githubProfile.avatarUrl }} style={s.profileAvatar} />
            ) : (
              <View style={s.profileAvatarFallback}>
                <Text style={s.profileAvatarInitial}>
                  {(name.trim()[0] ?? 'J').toUpperCase()}
                </Text>
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text style={s.profileName}>{name.trim() || 'Ji'}</Text>
              <Text style={s.profileSubtitle}>
                {account
                  ? `${account.email} · ${account.method === 'google' ? 'Google' : 'Email'} signed in · saved on this iPhone`
                  : githubProfile
                    ? `@${githubProfile.login} · GitHub signed in · saved on this iPhone`
                    : 'Not signed in · tap to log in'}
              </Text>
            </View>
            <Text style={s.settingsChevron}>›</Text>
          </Pressable>
        )}

        <View style={s.settingsSearch}>
          <Text style={s.settingsSearchIcon}>⌕</Text>
          <TextInput
            style={s.settingsSearchInput}
            value={settingsQuery}
            onChangeText={setSettingsQuery}
            placeholder="Search settings"
            placeholderTextColor="#8e8e8e"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            accessibilityLabel="Search settings"
          />
          {!!settingsQuery && (
            <Pressable onPress={() => setSettingsQuery('')} accessibilityLabel="Clear settings search">
              <Text style={s.threadDeleteText}>✕</Text>
            </Pressable>
          )}
        </View>

        {!anyGroup && (
          <Text style={s.sub}>No settings match “{settingsQuery.trim()}”.</Text>
        )}

        {(showName || showGitHub || showAccount) && (
          <Group title="Account">
            {showName && (
              <>
                <Row
                  icon="◎" iconBg="#243447" title="Name"
                  subtitle="Shown in your profile header"
                  value={name.trim() || 'Ji'}
                  onPress={() => togglePanel('name')}
                  last={!showGitHub && expandedSetting !== 'name'}
                />
                {expandedSetting === 'name' && (
                  <Detail>
                    <TextInput
                      style={s.field}
                      value={name}
                      onChangeText={setName}
                      placeholder="Ji"
                      placeholderTextColor="#8e8e8e"
                      accessibilityLabel="Your name"
                    />
                    <Pressable
                      style={s.primaryBtn}
                      onPress={async () => {
                        await saveSetting('name', name);
                        Alert.alert('Saved', 'Name saved in SQLite on this device.');
                      }}
                    >
                      <Text style={s.primaryBtnText}>Save name</Text>
                    </Pressable>
                  </Detail>
                )}
              </>
            )}
            {showAccount && (
              <>
                <Row
                  icon="✉" iconBg="#243447" title="Account"
                  subtitle={
                    account
                      ? `${account.name} · ${account.email} · ${account.method === 'google' ? 'Google' : 'Email'} · saved on this iPhone`
                      : 'Email login, sign up, or Continue with Google'
                  }
                  value={account ? 'Signed in' : 'Log in'}
                  onPress={() => togglePanel('account')}
                  last={!showGitHub && expandedSetting !== 'account'}
                />
                {expandedSetting === 'account' && (
                  <Detail>{renderAccountContent()}</Detail>
                )}
              </>
            )}
            {showGitHub && (
              <>
                <Row
                  icon="⎇" iconBg="#2f2f2f" title="GitHub"
                  subtitle={
                    githubProfile
                      ? `Signed in as @${githubProfile.login} · saved sign-in on this iPhone`
                      : 'Sign in once — saved sign-in stays on this iPhone'
                  }
                  value={githubProfile ? 'Signed in' : 'Sign in'}
                  onPress={() => togglePanel('github')}
                  last={expandedSetting !== 'github'}
                />
                {expandedSetting === 'github' && (
                  <Detail>
                    {renderGitHubContent()}
                    <Text style={s.sub}>
                      Saved in secure storage (iOS Keychain) — no secrets are in the app
                      code. Your login stays saved when you close, reopen, or reload
                      the app; only Sign out removes it. Face ID / passcode unlock
                      never clears it. You approve on GitHub's own page; never paste
                      a code, password, or token into chat.
                    </Text>
                  </Detail>
                )}
              </>
            )}
          </Group>
        )}

        {(showTheme || showLargeText || showWidget) && (
          <Group title="Appearance">
            {showTheme && (
              <>
                <Row
                  icon="☾" iconBg="#2e2a4a" title="Theme"
                  subtitle="Palmy Agent dark theme"
                  value="Dark"
                  onPress={() => togglePanel('theme')}
                  last={!showLargeText && !showWidget && expandedSetting !== 'theme'}
                />
                {expandedSetting === 'theme' && (
                  <Detail>
                    <View style={s.settingsChoiceRow}>
                      <Text style={s.settingsChoiceTitle}>Dark</Text>
                      <Text style={s.check}>✓</Text>
                    </View>
                    <Pressable
                      style={s.settingsChoiceRow}
                      accessibilityLabel="Light theme, not available yet"
                      onPress={() => Alert.alert(
                        'Not available yet',
                        'Palmy Agent only has the dark theme right now. A light theme is not built yet — nothing was changed.',
                      )}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={s.settingsChoiceTitleMuted}>Light</Text>
                        <Text style={s.threadHint}>Not available yet</Text>
                      </View>
                    </Pressable>
                  </Detail>
                )}
              </>
            )}
            {showLargeText && (
              <Row
                icon="Aa" iconBg="#243447" title="Larger text"
                subtitle="Bigger chat and settings text"
                right={(
                  <Switch
                    value={largeText}
                    accessibilityLabel="Larger text"
                    onValueChange={async (on) => {
                      setLargeText(on);
                      await saveSetting('largeText', on ? 'true' : 'false');
                    }}
                  />
                )}
                last={!showWidget}
              />
            )}
            {showWidget && (
              <>
                <Row
                  icon="▦" iconBg="#24403a" title="Home-screen widget"
                  subtitle="Quick actions and your last chat"
                  value={widgetSupported() ? 'Available' : 'Expo Go'}
                  onPress={() => togglePanel('widget')}
                  last={expandedSetting !== 'widget'}
                />
                {expandedSetting === 'widget' && (
                  <Detail>
                    <Text style={s.sub}>
                      {widgetSupported()
                        ? 'This build includes the Palmy Agent widget. Add it: long-press the Home Screen → Edit → Add Widget → Palmy Agent → pick small, medium, or large → Add Widget. It shows quick actions (New chat, Palmy, WhatsApp, ChatGPT, Grok, GitHub) and your last chat, and updates when you use the app.'
                        : 'The Palmy Agent widget is built in, but home-screen widgets do not run in Expo Go — this copy cannot show one. It needs a development/production (EAS) build of Palmy Agent installed on the iPhone.'}
                    </Text>
                    <Text style={s.sub}>
                      EAS build steps (on the computer): npm install → npm install -g eas-cli →
                      eas login → eas build --platform ios --profile development (say yes if EAS
                      asks to create a provisioning profile for the widget extension,
                      com.palmyflask.palmyagent.ExpoWidgetsTarget) → install that build on the
                      iPhone → open Palmy Agent once → long-press Home Screen → Edit → Add Widget
                      → Palmy Agent. For TestFlight/App Store use --profile production instead.
                      Apple Developer enrollment / signing approval is Ji's step — the widget
                      does not bypass it.
                    </Text>
                  </Detail>
                )}
              </>
            )}
          </Group>
        )}

        {(showVoice || showMode) && (
          <Group title="Voice & Chat">
            {showVoice && (
              <>
                <Row
                  icon="♪" iconBg="#4a2e3a" title="Voice input"
                  subtitle="Record, transcribe, review, then send"
                  onPress={() => togglePanel('voice')}
                  last={!showMode && expandedSetting !== 'voice'}
                />
                {expandedSetting === 'voice' && (
                  <Detail>
                    <Text style={s.sub}>
                      Voice input records on this iPhone and transcribes on the Palmy
                      backend. The transcript lands in the composer for you to review
                      and edit before sending — nothing is sent automatically.
                    </Text>
                    <Pressable
                      style={s.primaryBtn}
                      onPress={() => { setTab('Chat'); void startVoice(); }}
                    >
                      <Text style={s.primaryBtnText}>Use voice input</Text>
                    </Pressable>
                  </Detail>
                )}
              </>
            )}
            {showMode && (
              <>
                <Row
                  icon="◑" iconBg="#243447" title="Default mode"
                  subtitle="Mode Palmy Agent opens in"
                  value={mode === 'Palmy' ? 'Palmy Agent' : mode}
                  onPress={() => togglePanel('mode')}
                  last={expandedSetting !== 'mode'}
                />
                {expandedSetting === 'mode' && (
                  <Detail>
                    {MODES.map((m) => (
                      <Pressable
                        key={m}
                        style={s.settingsChoiceRow}
                        accessibilityLabel={`Default mode: ${m === 'Palmy' ? 'Palmy Agent' : m}`}
                        onPress={() => { setMode(m); saveSetting('mode', m); }}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={s.settingsChoiceTitle}>
                            {m === 'Palmy' ? 'Palmy Agent' : m}
                          </Text>
                          <Text style={s.threadHint}>{MODE_HINTS[m]}</Text>
                        </View>
                        {mode === m && <Text style={s.check}>✓</Text>}
                      </Pressable>
                    ))}
                  </Detail>
                )}
              </>
            )}
          </Group>
        )}

        {(showFace || showApproval || showOnDevice) && (
          <Group title="Privacy & Security">
            {showFace && (
              <>
                <Row
                  icon="◉" iconBg="#24403a" title="Face ID unlock"
                  subtitle={faceUnlockStatusLabel(faceEnabled, faceMethod)}
                  onPress={() => togglePanel('face')}
                  right={(
                    <Switch
                      value={faceEnabled}
                      onValueChange={toggleFaceUnlock}
                      accessibilityLabel="Require Face ID when opening Palmy Agent"
                    />
                  )}
                  last={!showApproval && !showOnDevice && expandedSetting !== 'face'}
                />
                {expandedSetting === 'face' && (
                  <Detail>
                    <Text style={s.sub}>
                      {faceUnlockStatusLabel(faceEnabled, faceMethod)}
                      {faceSupport && !faceSupport.available
                        ? ` — ${faceSupport.reason}`
                        : faceEnabled
                          ? '. Palmy Agent locks when you leave it and asks again when you come back. If it is cancelled, the app stays locked with a retry button.'
                          : '. Turn it on and Palmy Agent asks when you open it or come back to it.'}
                    </Text>
                    {!!faceSupport && <Text style={s.sub}>{faceSupport.detail}</Text>}
                    <Text style={s.sub}>
                      {isExpoGo()
                        ? 'Expo Go limit: Expo Go does not carry Palmy Agent\'s Face ID usage description, so iOS may show "Enter iPhone passcode for Expo Go" instead of Face ID. That passcode is not Face ID and is labelled passcode fallback. True Face ID needs an EAS development/production build (the Face ID usage description is already in app.json for that build). The app always tries real Face ID first (biometrics-only) before any fallback.'
                        : 'This build carries Palmy Agent\'s Face ID usage description (app.json), so unlock is real Face ID first, biometrics-only, with no passcode fallback.'}
                    </Text>
                    <Text style={s.sub}>
                      Honest note: this is Face ID unlock for this app, not a true WebAuthn passkey.
                      True passkeys need a development/production build with native entitlements —
                      Expo Go cannot do them, so this app does not fake one.
                    </Text>
                  </Detail>
                )}
              </>
            )}
            {showApproval && (
              <>
                <Row
                  icon="✓" iconBg="#3a3424" title="Approval rule"
                  subtitle={approval}
                  onPress={() => togglePanel('approval')}
                  last={!showOnDevice && expandedSetting !== 'approval'}
                />
                {expandedSetting === 'approval' && (
                  <Detail>
                    <Text style={s.sub}>
                      Sends, writes, invites, and uploads require Ji approval before
                      they ever run.
                    </Text>
                    <TextInput
                      style={[s.field, { minHeight: 64 }]}
                      value={approval}
                      onChangeText={setApproval}
                      multiline
                      accessibilityLabel="Approval rule"
                    />
                    <Pressable
                      style={s.primaryBtn}
                      onPress={async () => {
                        await saveSetting('approval', approval);
                        Alert.alert('Saved', 'Approval rule saved in SQLite on this device.');
                      }}
                    >
                      <Text style={s.primaryBtnText}>Save approval rule</Text>
                    </Pressable>
                  </Detail>
                )}
              </>
            )}
            {showOnDevice && (
              <>
                <Row
                  icon="▤" iconBg="#2f2f2f" title="Data saved on device"
                  subtitle="Chats, drafts, and settings stay on this iPhone"
                  value="SQLite"
                  onPress={() => togglePanel('onDevice')}
                  last={expandedSetting !== 'onDevice'}
                />
                {expandedSetting === 'onDevice' && (
                  <Detail>
                    <Text style={s.sub}>
                      Chats, coding drafts, and settings save in SQLite on this
                      device. Your GitHub sign-in saves in secure storage (iOS
                      Keychain). No secrets or API keys are in the app code, and
                      the widget only ever gets a plain status/last-chat snapshot —
                      never tokens or keys.
                    </Text>
                  </Detail>
                )}
              </>
            )}
          </Group>
        )}

        {(showHistory || showExport || showClear) && (
          <Group title="Data">
            {showHistory && (
              <Row
                icon="☰" iconBg="#243447" title="Chat history"
                subtitle={`${threads.length} ${threads.length === 1 ? 'chat' : 'chats'} · ${msgs.length} ${msgs.length === 1 ? 'message' : 'messages'} saved on this iPhone`}
                onPress={openDrawer}
                last={!showExport && !showClear}
              />
            )}
            {showExport && (
              <Row
                icon="↗" iconBg="#24403a" title="Export chat history"
                subtitle="Share a copy through the iOS share sheet"
                onPress={exportChatHistory}
                last={!showClear}
              />
            )}
            {showClear && (
              <Row
                icon="✕" iconBg="#4a2424" title="Clear chat history"
                subtitle="Deletes all saved chat messages from this iPhone"
                danger
                last
                onPress={() => Alert.alert(
                  'Clear chat history?',
                  'This deletes all saved chat messages from this iPhone.',
                  [
                    { text: 'Cancel', style: 'cancel' },
                    {
                      text: 'Clear',
                      style: 'destructive',
                      onPress: async () => {
                        await db.delete(messages);
                        newChat();
                        load();
                      },
                    },
                  ],
                )}
              />
            )}
          </Group>
        )}

        {showBackend && (
          <Group title="Backend">
            <Row
              icon="⚙" iconBg="#2f2f2f" title="Palmy backend"
              subtitle="Fastify server for replies, voice, and WhatsApp"
              value={backendValue}
              onPress={() => togglePanel('backend')}
              last={expandedSetting !== 'backend'}
            />
            {expandedSetting === 'backend' && (
              <Detail>
                <Text style={s.sub}>
                  Live through the real backend: Fastify + TypeScript gateway (backend/) + Python agent (agent/) — no API key in this app. In Expo Go, Metro forwards to the backend on the same computer; run npm run agent and npm run backend next to npx expo start --tunnel.
                  {backendOrigin
                    ? ` Auto-derived backend (via tunnel): ${backendOrigin}`
                    : ' No dev-server origin found (production build) — set a backend URL below.'}
                </Text>
                <Text style={s.label}>Backend API URL override (optional)</Text>
                <TextInput
                  style={s.field}
                  value={palmyEndpoint}
                  onChangeText={setPalmyEndpoint}
                  placeholder="Leave blank to use the Expo tunnel → backend"
                  placeholderTextColor="#8e8e8e"
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                  accessibilityLabel="Backend API URL override"
                />
                <Pressable
                  style={s.secondaryBtn}
                  onPress={async () => {
                    await saveSetting('palmyEndpoint', palmyEndpoint.trim());
                    Alert.alert('Saved', palmyEndpoint.trim()
                      ? 'Palmy will use that backend URL.'
                      : 'Palmy will use the auto-derived Expo tunnel → backend.');
                  }}
                >
                  <Text style={s.secondaryBtnText}>Save backend URL</Text>
                </Pressable>
                <Pressable
                  style={s.secondaryBtn}
                  onPress={async () => Alert.alert('Backend check', await checkBackendHealth(palmyEndpoint))}
                >
                  <Text style={s.secondaryBtnText}>Check backend</Text>
                </Pressable>
                <Text style={s.sub}>
                  WhatsApp mode sends directly to you on WhatsApp through the approved
                  Palmy Agent route on this server when you tap send (no confirmation
                  popup; text only). Voice input
                  records on this iPhone and transcribes on this server. Photo/file attach
                  sends readable files (photos, PDF, text up to 8 MB) to Palmy with your
                  message; other files stay on this iPhone only and say so. Gemini
                  mode replies live through this same backend (server-side Gemini
                  credential/model, no API key in the app), with the same attach
                  support. Grok mode replies live through this same backend
                  (xAI, XAI_API_KEY in the server environment only — Check
                  backend above shows Grok connected/not connected; PNG/JPEG
                  photos and text files attach, other files stay on this
                  iPhone only). ChatGPT (OpenAI API access/credits) stays not
                  connected — the app does not fake it.
                </Text>
              </Detail>
            )}
          </Group>
        )}

        {(showEmailSupport || showCopySupport) && (
          <Group title="Support">
            {showEmailSupport && (
              <Row
                icon="✉" iconBg="#243447" title="Email support"
                subtitle={SUPPORT_EMAIL}
                last={!showCopySupport}
                onPress={async () => {
                  const result = await openSupportEmail();
                  if (!result.ok) {
                    Alert.alert('Email support', result.message);
                  }
                }}
              />
            )}
            {showCopySupport && (
              <Row
                icon="⧉" iconBg="#2f2f2f" title="Copy support email"
                subtitle="Never include passwords, codes, or tokens"
                last
                onPress={async () => {
                  const copied = await copySupportEmail();
                  Alert.alert(
                    copied ? 'Copied' : 'Copy failed',
                    copied
                      ? `${SUPPORT_EMAIL} copied — paste it into any mail app.`
                      : `Could not copy. The support email is ${SUPPORT_EMAIL}.`,
                  );
                }}
              />
            )}
          </Group>
        )}

        {(showVersion || showLicense || showRepo || showStack) && (
          <Group title="About">
            {showVersion && (
              <Row
                icon="◐" iconBg="#2e2a4a" title="Palmy Agent"
                subtitle="Version"
                value={appVersion}
                last={!showLicense && !showRepo && !showStack}
              />
            )}
            {showLicense && (
              <>
                <Row
                  icon="§" iconBg="#3a3424" title="License"
                  subtitle="Palmy Flask LLC"
                  onPress={() => togglePanel('license')}
                  last={!showRepo && !showStack && expandedSetting !== 'license'}
                />
                {expandedSetting === 'license' && (
                  <Detail>
                    <Text style={s.sub}>
                      Copyright © 2026 Palmy Flask LLC. All rights reserved. See
                      LICENSE.md in the project — no license is granted to use the
                      Palmy Agent name, branding, or code in another product
                      without written permission.
                    </Text>
                  </Detail>
                )}
              </>
            )}
            {showRepo && (
              <Row
                icon="⎇" iconBg="#2f2f2f" title="GitHub repository"
                subtitle="github.com/iimel3952-sketch/Palmy-Agent"
                onPress={() => Linking.openURL(GITHUB_REPO_URL).catch(() => {
                  Alert.alert('Could not open', `Open ${GITHUB_REPO_URL} in your browser.`);
                })}
                last={!showStack}
              />
            )}
            {showStack && (
              <Row
                icon="▦" iconBg="#24403a" title="Built with"
                subtitle="Expo SDK 58 · React Native · SQLite · Drizzle · Zustand · TypeScript. SwiftUI version preserved separately."
                last
              />
            )}
          </Group>
        )}

        <Text style={s.settingsFooter}>
          Palmy Agent {appVersion} · Palmy Flask LLC
        </Text>
      </ScrollView>
    );
  }

  if (error) {
    return (
      <View style={s.center}>
        <Text style={s.pageTitle}>Database error</Text>
        <Text style={s.sub}>{error.message}</Text>
      </View>
    );
  }
  if (!success) {
    return (
      <View style={s.center}>
        <Text style={s.pageTitle}>Palmy Agent</Text>
        <Text style={s.sub}>Setting up SQLite + Drizzle…</Text>
      </View>
    );
  }

  const hasContent = input.trim().length > 0 || !!attachment;
  const canSend = hasContent && !palmyTyping && !whatsappSending && !recording && !transcribing;

  if (!authReady) {
    return (
      <View style={s.center}>
        <Text style={s.pageTitle}>Palmy Agent</Text>
        <ActivityIndicator color="#ececec" />
        <Text style={s.sub}>Restoring your saved login…</Text>
      </View>
    );
  }

  if (locked) {
    return (
      <View style={s.center}>
        <StatusBar style="light" />
        <Text style={s.lockFace}>◎</Text>
        <Text style={s.pageTitle}>Palmy Agent is locked</Text>
        {!!githubProfile && (
          <Text style={[s.sub, { textAlign: 'center' }]}>
            Signed in as @{githubProfile.login} — saved login on this iPhone.
            Unlock to continue; no GitHub login needed.
          </Text>
        )}
        <Text style={[s.sub, { textAlign: 'center' }]}>
          {lockNote ??
            (faceUnlockStatusLabel(faceEnabled, faceMethod) ===
            'Face ID on — passcode fallback'
              ? 'Face ID on — passcode fallback: in Expo Go iOS asks for your iPhone passcode (not Face ID). True Face ID needs an EAS development/production build. Your saved GitHub sign-in stays behind this lock.'
              : 'Use Face ID to unlock. Your saved GitHub sign-in stays behind this lock.')}
        </Text>
        <Pressable style={[s.primaryBtn, { alignSelf: 'stretch' }]} onPress={unlockWithFace}>
          <Text style={s.primaryBtnText}>
            {faceUnlockStatusLabel(faceEnabled, faceMethod) ===
            'Face ID on — passcode fallback'
              ? 'Unlock — passcode fallback (Expo Go)'
              : 'Unlock with Face ID'}
          </Text>
        </Pressable>
        <Text style={[s.sub, { textAlign: 'center', fontSize: 13 }]}>
          Passkey-style face unlock for this app. True WebAuthn passkeys need a
          development/production build, not Expo Go.
        </Text>
      </View>
    );
  }

  if (showLogin && !account && !githubProfile) {
    return renderLoginScreen();
  }

  return (
    <View style={s.root} {...drawerPanResponder.panHandlers}>
    {tab === 'Chat' && (
      <View style={s.homeGradient} pointerEvents="none">
        <View style={s.homeGradientBand1} />
        <View style={s.homeGradientBand2} />
        <View style={s.homeGradientBand3} />
        <View style={s.homeGradientGlow} />
      </View>
    )}
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <StatusBar style="light" />

      {/* Gemini-style home top bar (Ji photo 4): round menu button,
          Auto/mode selector, new-chat circle, honest Free pill (no paid
          Palmy plan to upgrade to), profile avatar. */}
      <View style={s.topBar}>
        <Pressable
          style={s.roundBtn}
          onPress={openDrawer}
          accessibilityLabel="Open chat history"
        >
          <MenuIcon />
        </Pressable>
        {tab === 'Chat' ? (
          <Pressable
            style={s.modeBtn}
            onPress={() => setModeMenuOpen((open) => !open)}
            accessibilityLabel={`Mode: ${mode === 'Palmy' ? 'Auto' : mode}. Tap to change mode`}
          >
            <Text style={s.modeText}>{mode === 'Palmy' ? 'Auto' : mode}</Text>
            <Text style={s.modeChevron}>{modeMenuOpen ? '⌃' : '⌄'}</Text>
          </Pressable>
        ) : (
          <Text style={s.modeText}>{tab === 'Plugin' ? (pluginSection ?? 'Plugin') : tab}</Text>
        )}
        <View style={s.topBarRight}>
          <Pressable style={s.roundBtn} onPress={newChat} accessibilityLabel="New chat">
            <Text style={s.newChatIcon}>✎</Text>
          </Pressable>
          <Pressable
            style={s.freePill}
            onPress={() => Alert.alert('Free plan', 'Palmy Agent has no paid plan — there is nothing to upgrade to and nothing to pay.')}
            accessibilityLabel="Free plan"
          >
            <Text style={s.freePillText}>✦ Free</Text>
          </Pressable>
          <Pressable
            onPress={() => setTab('Settings')}
            accessibilityLabel={githubProfile ? `Profile: ${name.trim() || 'Ji'}, GitHub @${githubProfile.login}` : `Profile: ${name.trim() || 'Ji'}`}
          >
            {githubProfile?.avatarUrl ? (
              <Image source={{ uri: githubProfile.avatarUrl }} style={s.topAvatar} />
            ) : (
              <View style={[s.topAvatar, s.profileAvatarFallback]}>
                <Text style={s.drawerAvatarInitial}>{(name.trim()[0] ?? 'J').toUpperCase()}</Text>
              </View>
            )}
          </Pressable>
        </View>
      </View>

      {modeMenuOpen && tab === 'Chat' && (
        <View style={s.modeMenu}>
          {MODES.map((m) => (
            <Pressable
              key={m}
              style={s.modeRow}
              onPress={() => {
                setMode(m);
                saveSetting('mode', m);
                setModeMenuOpen(false);
              }}
            >
              <View style={[s.modeDot, { backgroundColor: MODE_ACCENTS[m] }]} />
              <View style={{ flex: 1 }}>
                <Text style={s.modeRowTitle}>{m === 'Palmy' ? 'Palmy Auto' : m}</Text>
                <Text style={s.modeRowHint}>{MODE_HINTS[m]}</Text>
              </View>
              {mode === m && <Text style={s.check}>✓</Text>}
            </Pressable>
          ))}
        </View>
      )}

      {tab === 'Chat' && (
        <>
          {visibleMsgs.length === 0 ? (
            <ScrollView
              style={{ flex: 1 }}
              contentContainerStyle={s.empty}
              keyboardShouldPersistTaps="handled"
              directionalLockEnabled
            >
              <SparkleMark size={44} />
              <Text style={s.greeting}>What can I help with, {name.trim() || 'Ji'}?</Text>
              <View style={s.suggestionList}>
                {(homeKind === 'Task' ? TASK_SUGGESTIONS : SUGGESTIONS).map((item) => (
                  <Pressable
                    key={item.title}
                    style={s.suggestionRow}
                    onPress={() =>
                      item.title === 'Check my Outlook'
                        ? openPlugin('Outlook')
                        : send(item.title)
                    }
                    accessibilityLabel={item.title}
                  >
                    <Text style={s.suggestionIcon}>{item.icon}</Text>
                    <Text style={s.suggestionTitle}>{item.title}</Text>
                  </Pressable>
                ))}
                {homeMoreIdeas && MORE_SUGGESTIONS.map((item) => (
                  <Pressable
                    key={item.title}
                    style={s.suggestionRow}
                    onPress={() => send(item.title)}
                    accessibilityLabel={item.title}
                  >
                    <Text style={s.suggestionIcon}>{item.icon}</Text>
                    <Text style={s.suggestionTitle}>{item.title}</Text>
                  </Pressable>
                ))}
                <Pressable
                  style={s.moreIdeasRow}
                  onPress={() => setHomeMoreIdeas((open) => !open)}
                  accessibilityLabel={homeMoreIdeas ? 'Show fewer ideas' : 'More ideas'}
                >
                  <Text style={s.moreIdeasText}>{homeMoreIdeas ? 'Show less' : 'More ideas'}</Text>
                  <Text style={s.moreIdeasChevron}>{homeMoreIdeas ? '⌃' : '⌄'}</Text>
                </Pressable>
              </View>
              <Text style={s.emptyNote}>
                {mode === 'Palmy' || mode === 'Gemini' || mode === 'Grok'
                  ? `${mode} replies are live${mode === 'Grok' ? ' once XAI_API_KEY is set on the server' : ''}. Tap + for photo/file or Plugin (Coding, Outlook, GitHub, TestFlight), mic or Speak to talk. Messages save on this iPhone.`
                  : mode === 'WhatsApp'
                    ? 'WhatsApp mode sends directly to you on WhatsApp via Palmy Agent when you tap send.'
                    : `${mode} is not connected yet — messages save locally only.`}
              </Text>
            </ScrollView>
          ) : (
            <FlatList
              ref={listRef}
              data={visibleMsgs}
              keyExtractor={(m) => String(m.id)}
              style={{ flex: 1 }}
              contentContainerStyle={s.messageList}
              directionalLockEnabled
              keyboardDismissMode="interactive"
              keyboardShouldPersistTaps="handled"
              onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
              renderItem={({ item }) => item.role === 'user' ? (
                <View style={s.userBubble}>
                  {!!item.attachmentUri && item.attachmentKind === 'photo' && (
                    <Image source={{ uri: item.attachmentUri }} style={s.attachThumb} />
                  )}
                  {!!item.attachmentName && (
                    <Text style={s.attachLabel}>
                      {item.attachmentKind === 'photo' ? 'Photo' : 'File'}: {item.attachmentName}
                      {item.attachmentSize ? ` · ${formatSize(item.attachmentSize)}` : ''}
                    </Text>
                  )}
                  {!!item.body && (
                    <Text style={[s.messageText, largeText && s.messageTextLarge]}>{item.body}</Text>
                  )}
                </View>
              ) : (
                <View style={s.assistantRow}>
                  <Text style={[s.assistantText, largeText && s.assistantTextLarge]}>{item.body}</Text>
                </View>
              )}
            />
          )}

          {plusMenuOpen && (
            <ScrollView style={s.plusMenu} keyboardShouldPersistTaps="handled">
              {/* ChatGPT-style composer + sheet: attach, then Plugin/apps
                  (Plugin is here, NOT in Settings — Ji correction). */}
              <Pressable style={s.plusRow} onPress={pickPhoto} accessibilityLabel="Attach photo">
                <Text style={s.plusRowText}>Attach photo</Text>
                <Text style={s.plusRowHint}>From your photo library</Text>
              </Pressable>
              <Pressable style={s.plusRow} onPress={pickFile} accessibilityLabel="Attach file">
                <Text style={s.plusRowText}>Attach file</Text>
                <Text style={s.plusRowHint}>PDF, text, and more from Files</Text>
              </Pressable>
              <Text style={s.plusSection}>Plugin</Text>
              <Pressable style={s.plusRow} onPress={() => openPlugin(null)} accessibilityLabel="Plugin">
                <Text style={s.plusRowText}>⬢  Plugin</Text>
                <Text style={s.plusRowHint}>Coding · Outlook · GitHub · TestFlight — real status</Text>
              </Pressable>
              <Pressable style={s.plusRow} onPress={() => openPlugin('Coding')} accessibilityLabel="Plugin: Coding">
                <Text style={s.plusRowText}>{'</>'}  Coding</Text>
                <Text style={s.plusRowHint}>{drafts.length} {drafts.length === 1 ? 'draft' : 'drafts'} saved on this iPhone · live builds through Coding Bot</Text>
              </Pressable>
              <Pressable style={s.plusRow} onPress={() => openPlugin('Outlook')} accessibilityLabel="Plugin: Outlook">
                <Text style={s.plusRowText}>✉  Outlook</Text>
                <Text style={s.plusRowHint}>
                  {outlookStatus?.connected && !outlookStatus.needsReauth
                    ? `Connected through Wally: ${outlookStatus.accounts.map((a) => a.displayName).join(', ') || 'mailbox'}`
                    : outlookStatus?.needsReauth
                      ? 'Needs Microsoft sign-in again — tap to reconnect'
                      : 'Tap Connect Outlook there for the real sign-in step'}
                </Text>
              </Pressable>
              <Pressable style={s.plusRow} onPress={() => openPlugin('GitHub')} accessibilityLabel="Plugin: GitHub">
                <Text style={s.plusRowText}>⎇  GitHub</Text>
                <Text style={s.plusRowHint}>{githubProfile ? `Signed in as @${githubProfile.login} · saved on this iPhone` : 'Not signed in — sign in once, saved on this iPhone'}</Text>
              </Pressable>
              <Pressable style={s.plusRow} onPress={() => openPlugin('TestFlight')} accessibilityLabel="Plugin: TestFlight">
                <Text style={s.plusRowText}>✈  TestFlight</Text>
                <Text style={s.plusRowHint}>Not on TestFlight yet — exact missing steps inside</Text>
              </Pressable>
              <Pressable style={s.plusRow} onPress={startVoice} accessibilityLabel="Voice input">
                <Text style={s.plusRowText}>Voice input</Text>
                <Text style={s.plusRowHint}>Record, transcribe, review, then send</Text>
              </Pressable>
            </ScrollView>
          )}

          {liveTypingMode && mode === liveTypingMode && (
            <View style={s.typingRow}>
              <SparkleMark size={18} />
              <ActivityIndicator color="#b4b4b4" size="small" />
              <Text style={s.typingText}>{liveTypingMode} is typing…</Text>
            </View>
          )}
          {!!liveError && mode === liveError.mode && !palmyTyping && (
            <View style={s.errorRow}>
              <Text style={s.errorText}>{liveError.message}</Text>
              <Pressable style={s.retryBtn} onPress={retryLive} accessibilityLabel={`Retry ${liveError.mode} reply`}>
                <Text style={s.retryBtnText}>Retry</Text>
              </Pressable>
            </View>
          )}

          {/* WhatsApp direct-send inline state (no popup): gradient sparkle
              pill — Sending… → Sent to you on WhatsApp, Retry on failure. */}
          {!!whatsappStatus && mode === 'WhatsApp'
            && whatsappStatus.conversationId === conversationId && (
            <View
              style={[
                s.whatsappStatus,
                whatsappStatus.status === 'failed' && s.whatsappStatusFailed,
              ]}
              accessibilityLabel={whatsappStatus.message}
            >
              <View style={s.whatsappGradientPurple} pointerEvents="none" />
              <View style={s.whatsappGradientPink} pointerEvents="none" />
              <View style={s.whatsappGradientGreen} pointerEvents="none" />
              <SparkleMark size={20} />
              {whatsappStatus.status === 'sending' ? (
                <ActivityIndicator color="#7ee2a8" size="small" />
              ) : (
                <Text style={whatsappStatus.status === 'sent' ? s.whatsappCheck : s.whatsappBang}>
                  {whatsappStatus.status === 'sent' ? '✓' : '!'}
                </Text>
              )}
              <Text
                style={[
                  s.whatsappStatusText,
                  whatsappStatus.status === 'failed' && s.whatsappStatusTextFailed,
                ]}
              >
                {whatsappStatus.message}
              </Text>
              {whatsappStatus.status === 'failed' && (
                <Pressable
                  style={s.retryBtn}
                  onPress={retryWhatsApp}
                  accessibilityLabel="Retry WhatsApp send"
                >
                  <Text style={s.retryBtnText}>Retry</Text>
                </Pressable>
              )}
              {whatsappStatus.status !== 'sending' && (
                <Pressable
                  style={s.threadDelete}
                  onPress={() => setWhatsappStatus(null)}
                  accessibilityLabel="Dismiss WhatsApp status"
                >
                  <Text style={s.threadDeleteText}>✕</Text>
                </Pressable>
              )}
            </View>
          )}

          {!!attachment && (
            <View style={s.attachPreview}>
              {attachment.kind === 'photo' ? (
                <Image source={{ uri: attachment.uri }} style={s.attachPreviewThumb} />
              ) : (
                <View style={s.attachPreviewThumb}><Text style={s.attachFileIcon}>▤</Text></View>
              )}
              <View style={{ flex: 1 }}>
                <Text style={s.attachPreviewName} numberOfLines={1}>{attachment.name}</Text>
                <Text style={s.attachPreviewHint}>
                  {formatSize(attachment.size)}
                  {((mode === 'Palmy' || mode === 'Gemini') && READABLE_MIME.test(attachment.mimeType) || mode === 'Grok' && GROK_READABLE_MIME.test(attachment.mimeType)) && (!attachment.size || attachment.size <= MAX_UPLOAD_BYTES)
                    ? ` · will be sent to ${mode} with your message`
                    : ' · saved on this iPhone only, not uploaded'}
                </Text>
              </View>
              <Pressable
                style={s.threadDelete}
                onPress={() => setAttachment(null)}
                accessibilityLabel="Remove attachment"
              >
                <Text style={s.threadDeleteText}>✕</Text>
              </Pressable>
            </View>
          )}
          {(recording || transcribing || !!voiceNote) && (
            <View style={s.voiceBar}>
              <Text style={[s.voiceText, { flex: 1 }]}>
                {recording
                  ? `● Recording… ${recordSecs}s — tap the mic to stop and transcribe`
                  : voiceNote}
              </Text>
              {recording && (
                <Pressable onPress={() => stopVoice(true)} accessibilityLabel="Cancel voice recording">
                  <Text style={s.voiceCancel}>Cancel</Text>
                </Pressable>
              )}
              {!recording && !transcribing && (
                <Pressable onPress={() => setVoiceNote(null)} accessibilityLabel="Dismiss voice note">
                  <Text style={s.threadDeleteText}>✕</Text>
                </Pressable>
              )}
            </View>
          )}

          {/* One-row composer pill (ChatGPT/Gemini height): + left, Ask
              Palmy/WhatsApp center, mic + blue voice/send right. Grows only
              with multiline text to a cap — never a tall empty oval. No
              usage/limit banner — Palmy has no real limit to show. */}
          <View style={s.kindToggleWrap}>
            <View style={s.kindToggle}>
              {(['Chat', 'Task'] as const).map((kind) => (
                <Pressable
                  key={kind}
                  style={[s.kindToggleBtn, homeKind === kind && s.kindToggleBtnActive]}
                  onPress={() => setHomeKind(kind)}
                  accessibilityLabel={`${kind} mode`}
                  accessibilityState={{ selected: homeKind === kind }}
                >
                  <Text style={[s.kindToggleText, homeKind === kind && s.kindToggleTextActive]}>{kind}</Text>
                </Pressable>
              ))}
            </View>
          </View>
          <View style={[s.composerWrap, keyboardHeight > 0 && s.composerWrapKeyboard]}>
            <View style={s.composer}>
              <Pressable
                style={s.composerBtn}
                onPress={() => {
                  if (!plusMenuOpen) Keyboard.dismiss();
                  setPlusMenuOpen((open) => !open);
                }}
                accessibilityLabel="Add photo, file, or Plugin"
              >
                <Text style={s.plusIcon}>+</Text>
              </Pressable>
              <TextInput
                style={s.composerInput}
                value={input}
                onChangeText={setInput}
                placeholder={homeKind === 'Task' ? `Ask ${mode === 'Palmy' ? 'Palmy' : mode} to do a task` : `Ask ${mode === 'Palmy' ? 'Palmy' : mode}`}
                placeholderTextColor="#8e8e8e"
                multiline
                textAlignVertical="center"
                accessibilityLabel={`Ask ${mode === 'Palmy' ? 'Palmy' : mode}`}
              />
              <CoolMicButton
                recording={recording}
                recordSecs={recordSecs}
                disabled={transcribing}
                onPress={() => (recording ? stopVoice(false) : startVoice())}
              />
              <CoolVoiceSendButton
                hasContent={hasContent}
                recording={recording}
                disabled={palmyTyping || whatsappSending || transcribing}
                onPress={() => (canSend ? send() : recording ? stopVoice(false) : startVoice())}
                accessibilityLabel={canSend ? 'Send message' : recording ? 'Stop recording and transcribe' : 'Speak'}
              />
            </View>
          </View>
        </>
      )}

      {/* Plugin page (Ji, 2026-12-10): Coding / Outlook / GitHub /
          TestFlight live here with real status — no Screens list.
          Opened from the composer + menu / drawer Apps row, not Settings. */}
      {tab === 'Plugin' && pluginSection === null && (
        <ScrollView contentContainerStyle={s.page}>
          <Text style={s.pageTitle}>Plugin</Text>
          <Text style={s.sub}>
            Coding, Outlook, GitHub, and TestFlight in one place. Tap one
            for its real status and next step.
          </Text>
          {(
            [
              {
                section: 'Coding' as PluginSection,
                icon: '</>',
                status: `${drafts.length} coding ${drafts.length === 1 ? 'draft' : 'drafts'} saved on this iPhone · live builds go through Coding Bot on WhatsApp`,
              },
              {
                section: 'Outlook' as PluginSection,
                icon: '✉',
                status:
                  outlookStatus?.connected && !outlookStatus.needsReauth
                    ? `Connected through Wally: ${outlookStatus.accounts.map((a) => a.displayName).join(', ') || 'mailbox'}`
                    : outlookStatus?.needsReauth
                      ? 'Needs Microsoft sign-in again — tap to reconnect'
                      : outlookStatus
                        ? 'Not connected yet — tap Connect Outlook for the sign-in step'
                        : 'Tap to check / connect through Wally (GitHub sign-in verified first)',
              },
              {
                section: 'GitHub' as PluginSection,
                icon: '⎇',
                status: githubProfile
                  ? `Signed in as @${githubProfile.login} · saved on this iPhone`
                  : 'Not signed in — sign in once, saved on this iPhone',
              },
              {
                section: 'TestFlight' as PluginSection,
                icon: '✈',
                status:
                  'Not on TestFlight yet — needs Apple Developer enrollment, an App Store Connect record, and an EAS build',
              },
            ]
          ).map((item) => (
            <Pressable
              key={item.section}
              style={s.card}
              onPress={() => setPluginSection(item.section)}
              accessibilityLabel={`Plugin: ${item.section}`}
            >
              <Text style={s.cardTitle}>{item.icon}  {item.section}</Text>
              <Text style={s.body}>{item.status}</Text>
            </Pressable>
          ))}
          <Text style={s.sub}>
            Sends, writes, invites, and uploads require Ji approval before
            they ever run. No secrets are stored in the app.
          </Text>
        </ScrollView>
      )}

      {tab === 'Plugin' && pluginSection === 'Coding' && (
        <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
          <Pressable onPress={() => setPluginSection(null)} accessibilityLabel="Back to Plugin">
            <Text style={s.pluginBack}>‹ Plugin</Text>
          </Pressable>
          <Text style={s.pageTitle}>Coding drafts</Text>
          <Text style={s.sub}>
            Saved locally in SQLite through Drizzle ({drafts.length}{' '}
            {drafts.length === 1 ? 'draft' : 'drafts'}). Live builds: text
            Coding Bot on WhatsApp with what to build — in-app sending to
            Coding Bot is not wired yet, so drafts stay on this iPhone
            until you send one that way.
          </Text>
          <TextInput
            style={s.field}
            value={draftTitle}
            onChangeText={setDraftTitle}
            placeholder="Draft title"
            placeholderTextColor="#8e8e8e"
          />
          <TextInput
            style={[s.field, { minHeight: 130 }]}
            value={draftBody}
            onChangeText={setDraftBody}
            placeholder="What should Coding Bot build?"
            placeholderTextColor="#8e8e8e"
            multiline
          />
          <Pressable style={s.primaryBtn} onPress={saveDraft}>
            <Text style={s.primaryBtnText}>Save draft</Text>
          </Pressable>
          <Pressable
            style={s.secondaryBtn}
            onPress={() =>
              setCodingNote(
                draftTitle.trim() || draftBody.trim()
                  ? 'Next step: save the draft, then text Coding Bot on WhatsApp with the same request — it builds and sends the result back there. Nothing was sent from this app.'
                  : 'Write a draft first, save it, then text Coding Bot on WhatsApp with the request. Nothing was sent from this app.',
              )
            }
          >
            <Text style={s.secondaryBtnText}>Send to Coding Bot</Text>
          </Pressable>
          {!!codingNote && <Text style={s.sub}>{codingNote}</Text>}
          {drafts.map((d) => (
            <View key={d.id} style={s.card}>
              <Text style={s.cardTitle}>{d.title}</Text>
              {!!d.body && <Text style={s.body}>{d.body}</Text>}
              <Pressable
                onPress={async () => {
                  await db.delete(codingDrafts).where(eq(codingDrafts.id, d.id));
                  load();
                }}
              >
                <Text style={s.danger}>Delete draft</Text>
              </Pressable>
            </View>
          ))}
        </ScrollView>
      )}

      {tab === 'Plugin' && pluginSection === 'Outlook' && (
        <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
          <Pressable onPress={() => setPluginSection(null)} accessibilityLabel="Back to Plugin">
            <Text style={s.pluginBack}>‹ Plugin</Text>
          </Pressable>
          <Text style={s.pageTitle}>Outlook</Text>
          <Text style={s.sub}>
            {outlookStatus?.connected && !outlookStatus.needsReauth
              ? `Connected through Wally: ${outlookStatus.accounts.map((a) => a.displayName).join(', ') || 'your mailbox'}. No Microsoft password or token is in this app.`
              : 'Connect Outlook through the Palmy backend + Python agent using Wally’s connected Outlook route. No Microsoft password or token is in this app — Ji’s saved GitHub sign-in is verified first, so only Ji’s app can see mail.'}
          </Text>
          {!githubProfile && (
            <Pressable style={s.secondaryBtn} onPress={() => setPluginSection('GitHub')}>
              <Text style={s.secondaryBtnText}>First: sign in with GitHub (Plugin → GitHub)</Text>
            </Pressable>
          )}
          <Pressable
            style={[s.primaryBtn, outlookBusy && s.sendBtnOff]}
            onPress={checkOutlook}
            disabled={outlookBusy}
            accessibilityLabel="Connect Outlook"
          >
            <Text style={s.primaryBtnText}>
              {outlookBusy
                ? 'Checking Outlook…'
                : outlookStatus?.connected && !outlookStatus.needsReauth
                  ? 'Check Outlook again'
                  : outlookStatus?.needsReauth
                    ? 'Reconnect Outlook'
                    : 'Connect Outlook'}
            </Text>
          </Pressable>
          {!!outlookStatus?.connectUrl && (
            <Pressable
              style={s.secondaryBtn}
              onPress={() =>
                Linking.openURL(outlookStatus.connectUrl as string).catch(() =>
                  setOutlookNote('Could not open Microsoft sign-in. Ask Wally for the Connect Outlook Mail link, finish sign-in, then tap Connect Outlook again.'),
                )
              }
            >
              <Text style={s.secondaryBtnText}>Open Microsoft sign-in</Text>
            </Pressable>
          )}
          {!!outlookStatus?.addAccountUrl && (
            <Pressable
              style={s.secondaryBtn}
              onPress={() =>
                Linking.openURL(outlookStatus.addAccountUrl as string).catch(() =>
                  setOutlookNote('Could not open the add-mailbox page. Ask Wally to add the other Outlook mailbox, then tap Check Outlook again.'),
                )
              }
            >
              <Text style={s.secondaryBtnText}>Add another Outlook mailbox</Text>
            </Pressable>
          )}
          {!!outlookNote && <Text style={s.sub}>{outlookNote}</Text>}
          {outlookStatus?.connected && !outlookStatus.needsReauth && (
            <>
              <Pressable
                style={[s.secondaryBtn, outlookBusy && s.sendBtnOff]}
                onPress={showOutlookRecent}
                disabled={outlookBusy}
              >
                <Text style={s.secondaryBtnText}>Show recent mail</Text>
              </Pressable>
              {outlookRecent?.length === 0 && (
                <Text style={s.sub}>No recent mail returned (bulk mail is filtered).</Text>
              )}
              {outlookRecent?.map((m, i) => (
                <View key={`${m.subject}-${i}`} style={s.card}>
                  <Text style={s.cardTitle}>
                    {m.isRead ? '' : '● '}{m.subject}
                  </Text>
                  <Text style={s.threadHint}>
                    {m.from}{m.date ? ` · ${m.date}` : ''}
                    {m.hasAttachments ? ' · attachment' : ''}
                  </Text>
                  {!!m.preview && <Text style={s.body}>{m.preview}</Text>}
                </View>
              ))}
              <Text style={s.pageTitle}>Prepare an email</Text>
              <Text style={s.sub}>
                Prepare only — nothing is sent from this app. Sending needs
                Ji approval through Wally first.
              </Text>
              <TextInput
                style={s.field}
                value={outlookTo}
                onChangeText={setOutlookTo}
                placeholder="To (email)"
                placeholderTextColor="#8e8e8e"
                autoCapitalize="none"
                keyboardType="email-address"
              />
              <TextInput
                style={s.field}
                value={outlookSubject}
                onChangeText={setOutlookSubject}
                placeholder="Subject"
                placeholderTextColor="#8e8e8e"
              />
              <TextInput
                style={[s.field, { minHeight: 100 }]}
                value={outlookBody}
                onChangeText={setOutlookBody}
                placeholder="Message"
                placeholderTextColor="#8e8e8e"
                multiline
              />
              <Pressable
                style={[s.secondaryBtn, outlookBusy && s.sendBtnOff]}
                onPress={prepareOutlook}
                disabled={outlookBusy}
              >
                <Text style={s.secondaryBtnText}>Prepare email (does not send)</Text>
              </Pressable>
            </>
          )}
          <Text style={s.sub}>
            Sends, writes, invites, and uploads require Ji approval before
            they ever run.
          </Text>
        </ScrollView>
      )}

      {tab === 'Plugin' && pluginSection === 'GitHub' && (
        <ScrollView contentContainerStyle={s.page}>
          <Pressable onPress={() => setPluginSection(null)} accessibilityLabel="Back to Plugin">
            <Text style={s.pluginBack}>‹ Plugin</Text>
          </Pressable>
          <Text style={s.pageTitle}>GitHub</Text>
          <Text style={s.sub}>
            Sign in with GitHub once — the app saves your sign-in in secure storage on this
            iPhone, so closing and reopening the app keeps you signed in. You approve on
            GitHub's own page; never paste a code, password, or token into chat.
            This saved sign-in also unlocks Plugin → Outlook.
          </Text>
          {renderGitHubCard()}
          <Text style={s.sub}>
            Steps: tap Sign in with GitHub → GitHub opens → enter the code shown here if asked →
            tap Authorize → come back to Palmy Agent. It finishes by itself and shows your
            username and avatar.
          </Text>
          <Text style={s.sub}>
            Sends, writes, invites, and uploads still require Ji approval before they ever run.
          </Text>
        </ScrollView>
      )}

      {tab === 'Plugin' && pluginSection === 'TestFlight' && (
        <ScrollView contentContainerStyle={s.page}>
          <Pressable onPress={() => setPluginSection(null)} accessibilityLabel="Back to Plugin">
            <Text style={s.pluginBack}>‹ Plugin</Text>
          </Pressable>
          <Text style={s.pageTitle}>TestFlight</Text>
          <Text style={s.sub}>
            Not on TestFlight yet. This Expo build runs in Expo Go for
            testing. Missing, in order: (1) Apple Developer Program
            enrollment with Ji’s existing Apple ID, (2) an App Store
            Connect app record for com.palmyflask.palmyagent, (3) an EAS
            production build + submit. Next step is Ji’s Apple enrollment
            — see README “TestFlight / EAS”.
          </Text>
          <Text style={s.sub}>
            Sends, writes, invites, and uploads require Ji approval before they ever run.
          </Text>
        </ScrollView>
      )}

      {tab === 'Settings' && renderSettings()}
    </KeyboardAvoidingView>

      {/* Gemini-style drawer (video reference, Palmy branding only): slides
          over the dimmed chat, near-black, "Palmy" wordmark + search icon,
          New chat / Library / Images / Scheduled / Students /
          Notebooks / All, then the real saved chat history. No Screens
          list and no More list (Ji, 2026-12-10) — Coding / Outlook /
          GitHub / TestFlight are in Plugin (composer + menu, or the
          drawer Apps → Plugin row; NOT in Settings). Library =
          chats with attachments, Images = chats with photos, Students =
          study/school chats, Notebooks = real coding drafts, Scheduled is
          honest (nothing is scheduled / not connected), All resets. The
          bottom account row is Ji's real profile; the pill says Free —
          there is no paid Palmy plan to upgrade to. */}
      {(() => {
        const q = drawerQuery.trim().toLowerCase();
        const matchesFilter = (thread: Thread) => {
          if (drawerFilter === 'Library') return thread.hasAttachment;
          if (drawerFilter === 'Images') return thread.hasImage;
          if (drawerFilter === 'Scheduled') return false;
          if (drawerFilter === 'Students') return /study|school|homework|learn|class|exam|quiz|math|essay/i.test(thread.title);
          return true;
        };
        const visibleThreads = threads.filter((thread) =>
          matchesFilter(thread) &&
          (!q || thread.title.toLowerCase().includes(q) || thread.mode.toLowerCase().includes(q)));
        const groups = ['Today', 'Previous 7 days', 'Older']
          .map((label) => ({ label, items: visibleThreads.filter((th) => threadGroup(th.updatedAt) === label) }))
          .filter((g) => g.items.length > 0);
        const navRow = (icon: string, label: string, filter: DrawerFilter, hint?: string) => (
          <Pressable
            key={label}
            style={[s.drawerNavRow, drawerFilter === filter && s.threadRowActive]}
            onPress={() => setDrawerFilter(filter)}
            accessibilityLabel={label}
          >
            <Text style={s.drawerNavIcon}>{icon}</Text>
            <View style={{ flex: 1 }}>
              <Text style={s.drawerNavText}>{label}</Text>
              {!!hint && <Text style={s.threadHint}>{hint}</Text>}
            </View>
            {drawerFilter === filter && <Text style={s.check}>✓</Text>}
          </Pressable>
        );
        const emptyText = q
          ? `No chats match “${drawerQuery.trim()}”.`
          : drawerFilter === 'Library'
            ? 'No chats with attachments yet. Attach a photo or file and it will show in Library.'
            : drawerFilter === 'Images'
              ? 'No chats with photos yet. Attach a photo and it will show in Images.'
              : drawerFilter === 'Scheduled'
                ? 'No scheduled chats. Scheduling is not connected yet — nothing is scheduled.'
                : drawerFilter === 'Students'
                  ? 'No study chats yet. Ask Palmy to help you study and it will show here.'
                  : drawerFilter === 'Notebooks'
                    ? 'No notebooks yet. Coding drafts you save show here.'
                    : 'No saved chats yet. Send a message and it will show here.';
        return (
        <View
          style={[s.drawerOverlay, { paddingBottom: keyboardHeight }]}
          pointerEvents={drawerOpen ? 'auto' : 'none'}
          accessibilityElementsHidden={!drawerOpen}
          importantForAccessibility={drawerOpen ? 'auto' : 'no-hide-descendants'}
        >
          <Animated.View
            style={[s.drawer, {
              width: drawerWidth,
              transform: [{ translateX: drawerProgress.interpolate({ inputRange: [0, 1], outputRange: [-drawerWidth, 0] }) }],
            }]}
          >
            <View style={s.drawerHeader}>
              <Text style={s.drawerWordmark}>Palmy</Text>
              <Pressable
                style={s.iconBtn}
                onPress={() => {
                  if (drawerSearchOpen) Keyboard.dismiss();
                  setDrawerSearchOpen((open) => !open);
                }}
                accessibilityLabel="Search chats"
              >
                <Text style={s.drawerSearchIcon}>⌕</Text>
              </Pressable>
            </View>
            {(drawerSearchOpen || !!drawerQuery) && (
              <View style={s.drawerSearch}>
                <Text style={s.settingsSearchIcon}>⌕</Text>
                <TextInput
                  style={s.settingsSearchInput}
                  value={drawerQuery}
                  onChangeText={setDrawerQuery}
                  placeholder="Search chats"
                  placeholderTextColor="#8e8e8e"
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="search"
                  accessibilityLabel="Search chats"
                />
                {!!drawerQuery && (
                  <Pressable onPress={() => setDrawerQuery('')} accessibilityLabel="Clear chat search">
                    <Text style={s.threadDeleteText}>✕</Text>
                  </Pressable>
                )}
              </View>
            )}
            <ScrollView style={{ flex: 1 }} contentContainerStyle={s.drawerScroll} keyboardShouldPersistTaps="handled" directionalLockEnabled>
              <Pressable style={s.drawerNavRow} onPress={newChat} accessibilityLabel="New chat">
                <Text style={s.drawerNavIcon}>✎</Text>
                <Text style={s.drawerNavText}>New chat</Text>
              </Pressable>
              {navRow('▤', 'Library', 'Library')}
              {navRow('◧', 'Images', 'Images')}
              {navRow('◷', 'Scheduled', 'Scheduled')}
              {navRow('✦', 'Students', 'Students')}
              <View style={s.drawerNotebooksRow}>
                <Pressable
                  style={[s.drawerNavRow, { flex: 1 }, drawerFilter === 'Notebooks' && s.threadRowActive]}
                  onPress={() => setDrawerFilter('Notebooks')}
                  accessibilityLabel="Notebooks"
                >
                  <Text style={s.drawerNavIcon}>▦</Text>
                  <Text style={s.drawerNavText}>Notebooks</Text>
                </Pressable>
                <Pressable
                  style={[s.drawerAllPill, drawerFilter === 'All' && s.drawerAllPillActive]}
                  onPress={() => setDrawerFilter('All')}
                  accessibilityLabel="All chats"
                >
                  <Text style={s.drawerAllPillText}>All</Text>
                </Pressable>
              </View>

              <Text style={s.drawerSection}>Apps</Text>
              <Pressable
                style={s.drawerNavRow}
                onPress={() => openPlugin(null)}
                accessibilityLabel="Plugin"
              >
                <Text style={s.drawerNavIcon}>⬢</Text>
                <View style={{ flex: 1 }}>
                  <Text style={s.drawerNavText}>Plugin</Text>
                  <Text style={s.threadHint}>Coding · Outlook · GitHub · TestFlight</Text>
                </View>
                <Text style={s.settingsChevron}>›</Text>
              </Pressable>

              <Text style={s.drawerSection}>
                {drawerFilter === 'All' ? 'Chats' : drawerFilter}
              </Text>
              {drawerFilter === 'Notebooks' ? (
                drafts.length === 0 ? (
                  <Text style={s.drawerEmpty}>{emptyText}</Text>
                ) : drafts.map((d) => (
                  <Pressable
                    key={d.id}
                    style={s.threadRow}
                    onPress={() => openPlugin('Coding')}
                    accessibilityLabel={`Notebook: ${d.title}`}
                  >
                    <Text style={s.drawerNavIcon}>▦</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={s.threadTitle} numberOfLines={1}>{d.title}</Text>
                      <Text style={s.threadHint}>Coding draft · {new Date(d.updatedAt).toLocaleDateString()}</Text>
                    </View>
                  </Pressable>
                ))
              ) : groups.length === 0 ? (
                <Text style={s.drawerEmpty}>{emptyText}</Text>
              ) : groups.map((group) => (
                <View key={group.label}>
                  <Text style={s.drawerSection}>{group.label}</Text>
                  {group.items.map((thread) => {
                    const active = thread.id === conversationId && thread.mode === mode && tab === 'Chat';
                    return (
                      <View key={`${thread.mode}:${thread.id}`} style={[s.threadRow, active && s.threadRowActive]}>
                        <Pressable style={{ flex: 1 }} onPress={() => openThread(thread)}>
                          <Text style={s.threadTitle} numberOfLines={1}>{thread.title}</Text>
                          <Text style={s.threadHint}>{thread.mode} · {new Date(thread.updatedAt).toLocaleDateString()}</Text>
                        </Pressable>
                        <Pressable style={s.threadDelete} onPress={() => deleteThread(thread)} accessibilityLabel={`Delete chat: ${thread.title}`}>
                          <Text style={s.threadDeleteText}>✕</Text>
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              ))}
              <Text style={s.drawerFoot}>
                Chats, drafts, and settings save on this iPhone in SQLite.
                {faceEnabled ? ' Face ID unlock is on.' : ''}
              </Text>
            </ScrollView>
            <View style={s.drawerFooter}>
              <Pressable
                style={[s.threadRow, s.drawerFooterRow, { flex: 1 }]}
                onPress={() => openPlugin('GitHub')}
                accessibilityLabel="Account"
              >
                {githubProfile?.avatarUrl ? (
                  <Image source={{ uri: githubProfile.avatarUrl }} style={s.avatarSmall} />
                ) : (
                  <View style={[s.avatarSmall, s.profileAvatarFallback, s.drawerAvatarFallback]}>
                    <Text style={s.drawerAvatarInitial}>{(name.trim()[0] ?? 'J').toUpperCase()}</Text>
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  <Text style={s.threadTitle} numberOfLines={1}>
                    {githubProfile ? `@${githubProfile.login}` : (name.trim() || 'Ji')}
                  </Text>
                  <Text style={s.threadHint} numberOfLines={1}>
                    {githubProfile ? `${name.trim() || 'Ji'} · GitHub signed in` : 'Sign in with GitHub'}
                  </Text>
                </View>
              </Pressable>
              <Pressable
                style={s.drawerFreePill}
                onPress={() => Alert.alert('Free plan', 'Palmy Agent has no paid plan — there is nothing to upgrade to and nothing to pay.')}
                accessibilityLabel="Free plan"
              >
                <Text style={s.drawerFreePillText}>Free</Text>
              </Pressable>
              <Pressable
                style={s.iconBtn}
                onPress={() => { setTab('Settings'); closeDrawer(); }}
                accessibilityLabel="Settings"
              >
                <Text style={s.drawerSettingsIcon}>⚙</Text>
              </Pressable>
            </View>
          </Animated.View>
          <Animated.View style={[s.drawerScrim, { opacity: drawerProgress }]}>
            <Pressable style={{ flex: 1 }} onPress={closeDrawer} accessibilityLabel="Close history" />
          </Animated.View>
        </View>
        );
      })()}
    </View>
  );
}

const BG = '#0e0f11';
const SURFACE = '#1b1c1e';
const RAISED = '#2a2b2e';
const TEXT = '#ececec';
const MUTED = '#b4b4b4';
const FAINT = '#8e8e8e';

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: BG },
  center: {
    flex: 1, backgroundColor: BG, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 8,
  },

  // Top bar
  topBar: {
    paddingTop: Platform.OS === 'ios' ? 58 : 36,
    paddingHorizontal: 10,
    paddingBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  iconBtn: {
    width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center',
  },
  menuIcon: { gap: 5 },
  menuLine: { width: 20, height: 2, borderRadius: 1, backgroundColor: TEXT },
  newChatIcon: { color: TEXT, fontSize: 20 },
  topBarRight: { flexDirection: 'row', alignItems: 'center' },
  topMenuIcon: { color: TEXT, fontSize: 22, fontWeight: '700' },
  topMenu: {
    position: 'absolute', top: Platform.OS === 'ios' ? 104 : 82, right: 16, zIndex: 20,
    minWidth: 220, backgroundColor: '#212121',
    borderRadius: 18, borderWidth: 1, borderColor: RAISED, padding: 6,
  },
  closeIcon: { color: MUTED, fontSize: 16 },
  modeBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999,
  },
  modeText: { color: TEXT, fontSize: 17, fontWeight: '600' },
  modeChevron: { color: FAINT, fontSize: 15 },
  modeMenu: {
    marginHorizontal: 16, marginBottom: 8, backgroundColor: '#212121',
    borderRadius: 18, borderWidth: 1, borderColor: RAISED, padding: 6,
  },
  modeDot: { width: 9, height: 9, borderRadius: 5, marginRight: 10 },
  modeRow: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 12, paddingVertical: 11, borderRadius: 12,
  },
  modeRowTitle: { color: TEXT, fontSize: 16, fontWeight: '600' },
  modeRowHint: { color: FAINT, fontSize: 13, marginTop: 2 },
  check: { color: TEXT, fontSize: 16, fontWeight: '700' },

  // Empty state
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  sparkleLayer: { position: 'absolute', top: 0, fontWeight: '400' },
  greeting: { color: TEXT, fontSize: 30, fontWeight: '600', textAlign: 'center', marginTop: 14 },
  greetingSub: { color: FAINT, fontSize: 15, marginTop: 6 },
  suggestionGrid: {
    flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, marginTop: 28,
  },
  suggestionCard: {
    width: '47%', minHeight: 104, backgroundColor: SURFACE,
    borderWidth: 1, borderColor: RAISED, borderRadius: 24, padding: 14,
  },
  suggestionIcon: { color: '#8ab4f8', fontSize: 18, marginBottom: 10 },
  suggestionTitle: { color: TEXT, fontSize: 15, fontWeight: '600', lineHeight: 20 },
  suggestionHint: { color: FAINT, fontSize: 12, lineHeight: 16, marginTop: 4 },
  emptyNote: {
    color: FAINT, fontSize: 13, lineHeight: 18, textAlign: 'center', marginTop: 28, maxWidth: 300,
  },

  // Messages: user bubble right, assistant plain text on the background
  messageList: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 16, gap: 22 },
  userBubble: {
    alignSelf: 'flex-end', maxWidth: '82%', backgroundColor: RAISED,
    borderRadius: 22, paddingHorizontal: 16, paddingVertical: 10,
  },
  messageText: { color: TEXT, fontSize: 16, lineHeight: 23 },
  messageTextLarge: { fontSize: 19, lineHeight: 27 },
  assistantRow: { paddingRight: 8 },
  assistantText: { flex: 1, color: TEXT, fontSize: 16, lineHeight: 24 },
  assistantTextLarge: { fontSize: 19, lineHeight: 28 },

  // Composer pill: ONE row, normal pill height when empty/single-line;
  // the input (flex: 1, capped) is the only thing that can grow it.
  composerWrap: { paddingHorizontal: 12, paddingBottom: Platform.OS === 'ios' ? 26 : 14, paddingTop: 6 },
  composerWrapKeyboard: { paddingBottom: 8 },
  composer: {
    flexDirection: 'row', alignItems: 'flex-end', gap: 2,
    minHeight: 54,
    backgroundColor: '#232427',
    borderRadius: 27, paddingHorizontal: 6, paddingVertical: 6,
    borderWidth: 1, borderColor: '#3a3b3e',
  },
  composerBtn: {
    width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center',
  },
  plusIcon: { color: TEXT, fontSize: 26, fontWeight: '300', lineHeight: 30 },
  composerInput: {
    flex: 1, flexShrink: 1,
    color: TEXT, fontSize: 17, lineHeight: 22,
    paddingHorizontal: 6, paddingVertical: 9, maxHeight: 120, minHeight: 40,
  },
  micWrap: { alignItems: 'center', justifyContent: 'center', width: 20, height: 24 },
  micBody: { width: 8, height: 13, borderRadius: 4, backgroundColor: TEXT },
  micArc: {
    position: 'absolute', bottom: 4, width: 16, height: 10,
    borderWidth: 2, borderTopWidth: 0, borderColor: TEXT,
    borderBottomLeftRadius: 9, borderBottomRightRadius: 9,
  },
  micStem: { position: 'absolute', bottom: 0, width: 2, height: 5, backgroundColor: TEXT },
  micDark: { backgroundColor: '#0e0f11' },
  micArcDark: { borderColor: '#0e0f11' },
  // Cool mic pill: dark glass, gradient sparkle, red pulse + timer when
  // recording. Height stays 40 so the composer pill height never grows.
  micPill: {
    height: 40, minWidth: 54, borderRadius: 20,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5,
    paddingHorizontal: 10,
    backgroundColor: 'rgba(23,24,32,0.92)',
    borderWidth: 1, borderColor: 'rgba(148,163,255,0.38)',
    shadowColor: '#7c5cff', shadowOpacity: 0.35, shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 }, elevation: 4,
    overflow: 'hidden',
  },
  micPillRecording: {
    minWidth: 82,
    backgroundColor: 'rgba(58,16,22,0.94)',
    borderColor: 'rgba(248,113,113,0.65)',
    shadowColor: '#ef4444', shadowOpacity: 0.5,
  },
  micPillHighlight: {
    position: 'absolute', top: 0, left: 10, right: 10, height: 14,
    borderBottomLeftRadius: 14, borderBottomRightRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.09)',
  },
  recordDotWrap: { width: 14, height: 14, alignItems: 'center', justifyContent: 'center' },
  recordDotHalo: {
    position: 'absolute', width: 12, height: 12, borderRadius: 6,
    backgroundColor: '#ef4444',
  },
  recordDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: '#f87171' },
  recordTimer: {
    color: '#fecaca', fontSize: 13, fontWeight: '700', lineHeight: 16,
    fontVariant: ['tabular-nums'],
  },
  // Cool voice/send circle: blue→purple→pink gradient + glow/shadow.
  voiceSendGlow: {
    minWidth: 42, height: 42, borderRadius: 21,
    shadowColor: '#a855f7', shadowOpacity: 0.65, shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 }, elevation: 7,
  },
  voiceSendRecording: {
    borderWidth: 2, borderColor: '#f87171', borderRadius: 21,
    shadowColor: '#ef4444',
  },
  voiceSendCircle: {
    width: 42, height: 42, borderRadius: 21, overflow: 'hidden',
    backgroundColor: '#2563eb',
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)',
  },
  voiceGradientPurple: {
    position: 'absolute', width: 38, height: 38, borderRadius: 19,
    backgroundColor: '#9333ea', opacity: 0.9, top: -8, right: -6,
  },
  voiceGradientPink: {
    position: 'absolute', width: 34, height: 34, borderRadius: 17,
    backgroundColor: '#ec4899', opacity: 0.9, bottom: -12, right: -8,
  },
  voiceGradientShine: {
    position: 'absolute', top: 2, left: 7, right: 14, height: 13,
    borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.28)',
  },
  coolBtnDisabled: { opacity: 0.45 },
  sendBtn: {
    width: 42, height: 42, borderRadius: 21, backgroundColor: '#2f6fed',
    alignItems: 'center', justifyContent: 'center',
  },
  sendBtnOff: { backgroundColor: '#3a4a63' },
  sendIcon: { color: '#ffffff', fontSize: 19, fontWeight: '800', lineHeight: 22 },
  sendIconOff: { color: '#9a9a9a' },
  attachThumb: { width: 200, height: 150, borderRadius: 14, marginBottom: 8, backgroundColor: '#212121' },
  attachLabel: { color: MUTED, fontSize: 13, marginBottom: 4 },
  attachPreview: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    marginHorizontal: 16, marginBottom: 8, backgroundColor: '#212121',
    borderWidth: 1, borderColor: RAISED, borderRadius: 16, padding: 10,
  },
  attachPreviewThumb: {
    width: 44, height: 44, borderRadius: 10, backgroundColor: RAISED,
    alignItems: 'center', justifyContent: 'center',
  },
  attachFileIcon: { color: MUTED, fontSize: 20 },
  attachPreviewName: { color: TEXT, fontSize: 14, fontWeight: '600' },
  attachPreviewHint: { color: FAINT, fontSize: 12, marginTop: 2 },
  voiceBar: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    marginHorizontal: 16, marginBottom: 8, backgroundColor: '#212121',
    borderWidth: 1, borderColor: RAISED, borderRadius: 16, padding: 12,
  },
  voiceText: { color: MUTED, fontSize: 14, lineHeight: 19 },
  voiceCancel: { color: '#f87171', fontSize: 14, fontWeight: '700' },
  micRecording: { backgroundColor: '#7f1d1d' },
  typingRow: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingHorizontal: 18, paddingVertical: 8,
  },
  typingText: { color: MUTED, fontSize: 15 },
  errorRow: {
    marginHorizontal: 16, marginBottom: 8, backgroundColor: '#2a1a1a',
    borderWidth: 1, borderColor: '#5b2b2b', borderRadius: 16, padding: 12, gap: 8,
  },
  errorText: { color: '#fca5a5', fontSize: 14, lineHeight: 20 },
  retryBtn: {
    alignSelf: 'flex-start', backgroundColor: '#ffffff', borderRadius: 999,
    paddingHorizontal: 16, paddingVertical: 8,
  },
  retryBtnText: { color: '#0d0d0d', fontSize: 14, fontWeight: '700' },
  // Cool inline WhatsApp send state: dark glass pill, blue→purple→pink
  // gradient glow + green WhatsApp accent, gradient sparkle, check/bang.
  whatsappStatus: {
    flexDirection: 'row', alignItems: 'center', gap: 9,
    marginHorizontal: 16, marginBottom: 8,
    backgroundColor: 'rgba(18,24,32,0.95)',
    borderWidth: 1, borderColor: 'rgba(37,211,102,0.45)',
    borderRadius: 999, paddingHorizontal: 14, paddingVertical: 10,
    overflow: 'hidden',
    shadowColor: '#25d366', shadowOpacity: 0.35, shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 }, elevation: 5,
  },
  whatsappStatusFailed: {
    backgroundColor: 'rgba(42,20,24,0.95)',
    borderColor: 'rgba(248,113,113,0.6)',
    borderRadius: 22,
    shadowColor: '#ef4444',
  },
  whatsappGradientPurple: {
    position: 'absolute', width: 90, height: 90, borderRadius: 45,
    backgroundColor: '#9333ea', opacity: 0.32, top: -52, left: 18,
  },
  whatsappGradientPink: {
    position: 'absolute', width: 80, height: 80, borderRadius: 40,
    backgroundColor: '#ec4899', opacity: 0.26, bottom: -50, right: 36,
  },
  whatsappGradientGreen: {
    position: 'absolute', width: 70, height: 70, borderRadius: 35,
    backgroundColor: '#25d366', opacity: 0.22, top: -40, right: -14,
  },
  whatsappStatusText: { flex: 1, color: TEXT, fontSize: 14, fontWeight: '600', lineHeight: 19 },
  whatsappStatusTextFailed: { color: '#fca5a5' },
  whatsappCheck: { color: '#25d366', fontSize: 17, fontWeight: '800' },
  whatsappBang: { color: '#f87171', fontSize: 17, fontWeight: '800' },
  plusMenu: {
    marginHorizontal: 16, marginBottom: 8, backgroundColor: '#212121',
    borderRadius: 18, borderWidth: 1, borderColor: RAISED, padding: 6,
    maxHeight: 460, flexGrow: 0,
  },
  plusSection: {
    color: FAINT, fontSize: 13, fontWeight: '700',
    marginTop: 10, marginBottom: 2, paddingHorizontal: 12,
  },
  plusRow: { paddingHorizontal: 12, paddingVertical: 11, borderRadius: 12 },
  plusRowText: { color: TEXT, fontSize: 15, fontWeight: '600' },
  plusRowHint: { color: FAINT, fontSize: 13, marginTop: 2 },

  // Other screens, same clean dark design
  page: { padding: 20, paddingBottom: 36, gap: 4 },
  pageTitle: { color: TEXT, fontSize: 26, fontWeight: '700', marginBottom: 8 },
  sub: { color: MUTED, fontSize: 15, lineHeight: 22, marginVertical: 6 },
  body: { color: TEXT, fontSize: 15, lineHeight: 22 },
  field: {
    color: TEXT, backgroundColor: '#212121', borderWidth: 1, borderColor: RAISED,
    borderRadius: 16, padding: 14, fontSize: 16, marginVertical: 7,
  },
  label: { color: MUTED, fontSize: 14, fontWeight: '600', marginTop: 14 },
  primaryBtn: {
    backgroundColor: '#ffffff', borderRadius: 999, paddingVertical: 14,
    alignItems: 'center', marginVertical: 7,
  },
  primaryBtnText: { color: '#0d0d0d', fontSize: 16, fontWeight: '700' },
  secondaryBtn: {
    backgroundColor: RAISED, borderRadius: 999, paddingVertical: 14,
    alignItems: 'center', marginVertical: 7,
  },
  secondaryBtnText: { color: TEXT, fontSize: 16, fontWeight: '600' },
  card: {
    backgroundColor: SURFACE, borderWidth: 1, borderColor: RAISED,
    borderRadius: 18, padding: 16, marginTop: 12, gap: 6,
  },
  cardTitle: { color: TEXT, fontSize: 16, fontWeight: '700' },
  danger: { color: '#f87171', fontWeight: '600', marginTop: 4 },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: RAISED },
  avatarSmall: {
    width: 34, height: 34, borderRadius: 17, backgroundColor: RAISED, marginRight: 10,
  },
  deviceBox: {
    backgroundColor: '#212121', borderWidth: 1, borderColor: RAISED,
    borderRadius: 16, padding: 14, marginVertical: 7, alignItems: 'center',
  },
  deviceCode: {
    color: TEXT, fontSize: 34, fontWeight: '800', letterSpacing: 4, marginVertical: 6,
  },
  lockFace: { color: TEXT, fontSize: 54, marginBottom: 10 },
  loginPage: { padding: 24, paddingTop: 72, paddingBottom: 40, gap: 6 },

  // Settings: grouped dark list with rounded cards, icon rows, chevrons
  settingsPage: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 40 },
  settingsTitle: { color: TEXT, fontSize: 30, fontWeight: '700' },
  profileHeader: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    backgroundColor: SURFACE, borderWidth: 1, borderColor: RAISED,
    borderRadius: 28, padding: 16, marginBottom: 14, marginTop: 14,
  },
  profileAvatar: { width: 58, height: 58, borderRadius: 29, backgroundColor: RAISED },
  profileAvatarFallback: {
    width: 58, height: 58, borderRadius: 29, backgroundColor: '#243447',
    alignItems: 'center', justifyContent: 'center',
  },
  profileAvatarInitial: { color: TEXT, fontSize: 24, fontWeight: '700' },
  profileName: { color: TEXT, fontSize: 20, fontWeight: '700' },
  profileSubtitle: { color: FAINT, fontSize: 13, lineHeight: 18, marginTop: 3 },
  settingsSearch: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: '#212121', borderWidth: 1, borderColor: RAISED,
    borderRadius: 999, paddingHorizontal: 16, paddingVertical: 4, marginBottom: 6,
  },
  settingsSearchIcon: { color: FAINT, fontSize: 18 },
  settingsSearchInput: { flex: 1, color: TEXT, fontSize: 16, paddingVertical: 10 },
  settingsGroupWrap: { marginTop: 22 },
  settingsGroupTitle: {
    color: FAINT, fontSize: 13, fontWeight: '700', letterSpacing: 0.4,
    textTransform: 'uppercase', marginBottom: 8, paddingHorizontal: 6,
  },
  settingsGroup: {
    backgroundColor: SURFACE, borderWidth: 1, borderColor: RAISED,
    borderRadius: 28, overflow: 'hidden',
  },
  settingsRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 16, paddingVertical: 13, minHeight: 58,
  },
  settingsRowBorder: { borderBottomWidth: 1, borderBottomColor: '#262626' },
  settingsIcon: {
    width: 34, height: 34, borderRadius: 10, backgroundColor: RAISED,
    alignItems: 'center', justifyContent: 'center',
  },
  settingsIconText: { color: TEXT, fontSize: 16, fontWeight: '600' },
  settingsRowTitle: { color: TEXT, fontSize: 16, fontWeight: '500' },
  settingsRowTitleLarge: { fontSize: 18 },
  settingsRowDanger: { color: '#f87171' },
  settingsRowSubtitle: { color: FAINT, fontSize: 13, lineHeight: 17, marginTop: 2 },
  settingsRowValue: { color: MUTED, fontSize: 15 },
  settingsChevron: { color: FAINT, fontSize: 22, lineHeight: 24 },
  settingsDetail: {
    paddingHorizontal: 16, paddingTop: 4, paddingBottom: 12,
    borderBottomWidth: 1, borderBottomColor: '#262626',
  },
  settingsChoiceRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingHorizontal: 12, paddingVertical: 11, borderRadius: 14,
    backgroundColor: '#212121', marginVertical: 4,
  },
  settingsChoiceTitle: { color: TEXT, fontSize: 16, fontWeight: '600', flex: 1 },
  settingsChoiceTitleMuted: { color: MUTED, fontSize: 16, fontWeight: '600' },
  settingsFooter: {
    color: FAINT, fontSize: 13, textAlign: 'center', marginTop: 28,
  },

  // History drawer
  drawerOverlay: {
    position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, flexDirection: 'row',
    zIndex: 30, elevation: 30,
  },
  drawer: { backgroundColor: '#101112', borderTopRightRadius: 28, borderBottomRightRadius: 28, overflow: 'hidden' },
  drawerScrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)' },
  drawerHeader: {
    paddingTop: Platform.OS === 'ios' ? 58 : 36, paddingHorizontal: 16, paddingBottom: 6,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  drawerTitle: { color: TEXT, fontSize: 19, fontWeight: '700' },
  drawerWordmark: { color: TEXT, fontSize: 28, fontWeight: '600', letterSpacing: 0.2 },
  drawerSearchIcon: { color: TEXT, fontSize: 24 },
  drawerNavRow: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 14, paddingVertical: 13, borderRadius: 999, marginVertical: 1,
  },
  drawerNavIcon: { color: MUTED, fontSize: 18, width: 34, textAlign: 'center', marginRight: 8 },
  drawerNavText: { color: TEXT, fontSize: 16, fontWeight: '500' },
  pluginBack: { color: TEXT, fontSize: 16, fontWeight: '600', paddingVertical: 4 },
  drawerNotebooksRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  drawerAllPill: {
    paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999,
    backgroundColor: '#232427', borderWidth: 1, borderColor: '#3a3b3e',
  },
  drawerAllPillActive: { backgroundColor: RAISED },
  drawerAllPillText: { color: TEXT, fontSize: 14, fontWeight: '600' },
  drawerAvatarFallback: { width: 38, height: 38, borderRadius: 19 },
  drawerFreePill: {
    paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999,
    backgroundColor: '#232427', borderWidth: 1, borderColor: '#3a3b3e',
  },
  drawerFreePillText: { color: MUTED, fontSize: 13, fontWeight: '600' },
  drawerScroll: { paddingHorizontal: 12, paddingBottom: 36 },
  drawerBrand: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  drawerSearch: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: '#232427', borderRadius: 999,
    paddingHorizontal: 14, paddingVertical: 2, marginHorizontal: 12, marginBottom: 8,
  },
  drawerNewChat: {
    paddingHorizontal: 14, paddingVertical: 13, borderRadius: 999,
    backgroundColor: RAISED, marginBottom: 6,
  },
  drawerNewChatText: { color: TEXT, fontSize: 16, fontWeight: '600' },
  drawerSection: {
    color: FAINT, fontSize: 13, fontWeight: '700',
    marginTop: 20, marginBottom: 6, paddingHorizontal: 12,
  },
  drawerEmpty: { color: MUTED, fontSize: 14, lineHeight: 20, paddingHorizontal: 12 },
  threadRow: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 14, paddingVertical: 11, borderRadius: 999, marginVertical: 1,
  },
  threadRowActive: { backgroundColor: RAISED },
  threadTitle: { color: TEXT, fontSize: 15, fontWeight: '500' },
  threadHint: { color: FAINT, fontSize: 12, marginTop: 2 },
  threadDelete: {
    width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center',
  },
  threadDeleteText: { color: FAINT, fontSize: 13 },
  drawerFoot: {
    color: FAINT, fontSize: 12, lineHeight: 17, paddingHorizontal: 12, marginTop: 24,
  },
  drawerFooter: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    borderTopWidth: 1, borderTopColor: '#26272a',
    paddingHorizontal: 12, paddingTop: 8, paddingBottom: Platform.OS === 'ios' ? 28 : 14,
  },
  drawerFooterRow: { paddingVertical: 9 },
  drawerAvatarInitial: { color: TEXT, fontSize: 14, fontWeight: '700' },
  drawerSettingsIcon: { color: MUTED, fontSize: 20, textAlign: 'center' },
});
