import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import Constants from 'expo-constants';
import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator';
import { desc, eq } from 'drizzle-orm';
import { db } from './db/client';
import { codingDrafts, messages, settings } from './db/schema';
import migrations from './drizzle/migrations';
import { useAppStore, Tab } from './store/useAppStore';
import {
  authenticateWithFace,
  DeviceCode,
  faceUnlockSupport,
  FaceUnlockSupport,
  GITHUB_DEVICE_URL,
  GitHubProfile,
  loadFaceUnlockEnabled,
  pollGitHubDeviceFlow,
  restoreGitHubSignIn,
  saveFaceUnlockEnabled,
  signOutGitHub,
  startGitHubDeviceFlow,
} from './lib/auth';
import {
  AttachmentPayload,
  checkBackendHealth,
  derivedServerOrigin,
  fetchGeminiReply,
  fetchPalmyReply,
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

// Palmy Agent — clean dark chat design in the style of the ChatGPT mobile
// app (near-black background, minimal top bar, history drawer, pill
// composer). Palmy Agent branding only: no ChatGPT/OpenAI logos, and this
// app does not claim to be ChatGPT. GitHub sign-in (OAuth device flow,
// saved in secure storage) and Face ID unlock are live in lib/auth.ts.
// Palmy and Gemini mode replies are live through the real backend in backend/
// (Fastify + TypeScript; Metro only forwards /api/* to it in Expo Go dev).
// No API key in the app. Photo/file attach and
// voice input are real (pickers + recorder in Expo Go; voice transcribed
// server-side). WhatsApp mode sends through the approved Palmy Agent
// WhatsApp route on the server, after Ji confirms. Gemini mode uses the
// same server-side Gemini credential/model — no API key in the app.
// ChatGPT/Grok/Outlook/
// TestFlight are not connected yet and say so honestly. Settings is a clean
// dark grouped list (profile header, search, icon rows, chevrons, toggles,
// rounded group cards) in the style of modern mobile chat settings, with
// Palmy branding only — every row works or says honestly it is not connected.

const MODES = ['Palmy', 'WhatsApp', 'ChatGPT', 'Grok', 'Gemini'];
type LiveMode = 'Palmy' | 'Gemini';
const MODE_HINTS: Record<string, string> = {
  Palmy: 'Live replies · attach + voice work',
  WhatsApp: 'Live via Palmy Agent WhatsApp — asks before sending',
  ChatGPT: 'Not connected yet — saved locally only',
  Grok: 'Not connected yet — saved locally only',
  Gemini: 'Live Gemini replies · attach + voice work',
};
const GITHUB_REPO_URL = 'https://github.com/iimel3952-sketch/Palmy-Agent';
const TABS: { tab: Tab; hint: string }[] = [
  { tab: 'Chat', hint: 'Palmy / WhatsApp / ChatGPT / Grok / Gemini' },
  { tab: 'Coding', hint: 'Coding drafts, saved on device' },
  { tab: 'Outlook', hint: 'Not connected yet' },
  { tab: 'GitHub', hint: 'Sign in with GitHub' },
  { tab: 'TestFlight', hint: 'Not on TestFlight yet' },
  { tab: 'Settings', hint: 'Saved on device' },
];
const SUGGESTIONS = [
  'Build a website for me',
  'What can you do?',
  'Plan a truck video',
  'Check my Outlook',
];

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
type Thread = { id: string; mode: string; title: string; updatedAt: number };

function MenuIcon() {
  return (
    <View style={s.menuIcon}>
      <View style={s.menuLine} />
      <View style={s.menuLine} />
      <View style={s.menuLine} />
    </View>
  );
}

function MicIcon() {
  return (
    <View style={s.micWrap}>
      <View style={s.micBody} />
      <View style={s.micArc} />
      <View style={s.micStem} />
    </View>
  );
}

export default function App() {
  const { success, error } = useMigrations(db, migrations);
  const {
    tab, setTab, drawerOpen, setDrawerOpen,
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
  const [palmyEndpoint, setPalmyEndpoint] = useState('');
  // Settings screen: search text, which detail panel is expanded, and the
  // larger-text display option (persisted in SQLite settings).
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
  const pollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollDeadline = useRef(0);
  // Set when a widget deep link (palmy-agent://…) has routed the app, so the
  // saved-settings load below does not overwrite where the widget sent Ji.
  const deepLinkApplied = useRef(false);

  // Face ID unlock (passkey-style; true WebAuthn passkeys need a native build)
  const [faceEnabled, setFaceEnabled] = useState(false);
  const [faceSupport, setFaceSupport] = useState<FaceUnlockSupport | null>(null);
  const [locked, setLocked] = useState(false);
  const [lockNote, setLockNote] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const authenticating = useRef(false);
  const faceEnabledRef = useRef(false);
  faceEnabledRef.current = faceEnabled;

  const unlockWithFace = useCallback(async () => {
    if (authenticating.current) return;
    authenticating.current = true;
    try {
      const result = await authenticateWithFace('Unlock Palmy Agent');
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

  // On launch: restore saved GitHub sign-in + Face ID setting. If Face ID
  // unlock is on, the app starts locked and prompts right away.
  useEffect(() => {
    (async () => {
      const [restore, faceOn, support] = await Promise.all([
        restoreGitHubSignIn(),
        loadFaceUnlockEnabled(),
        faceUnlockSupport(),
      ]);
      if (restore.status === 'signed-in') {
        setGithubProfile(restore.profile);
        setGithubNote(
          restore.verified
            ? 'Signed in and saved on this iPhone — you stay signed in when you close and reopen the app.'
            : 'Signed in (saved on this iPhone). Could not re-check with GitHub just now — no connection?',
        );
      } else if (restore.status === 'expired') {
        setGithubNote('Your saved GitHub sign-in expired or was revoked. Sign in again.');
      }
      setFaceSupport(support);
      setFaceEnabled(faceOn);
      setAuthReady(true);
      if (faceOn) {
        setLocked(true);
        unlockWithFace();
      }
    })();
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
        setGithubProfile(result.profile);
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
          await signOutGitHub();
          setGithubProfile(null);
          setGithubNote('Signed out. The saved sign-in was removed from this iPhone.');
        },
      },
    ]);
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
    await saveFaceUnlockEnabled(true);
    setFaceEnabled(true);
    Alert.alert(
      'Face ID unlock on',
      result.usedPasscodeFallback
        ? 'Palmy Agent will ask for Face ID when you open it or come back to it. In Expo Go iOS may also offer your iPhone passcode if Face ID is blocked for Expo Go — that is labelled, not faked. Your saved GitHub sign-in stays behind the lock.'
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
        });
      } else {
        existing.updatedAt = Math.max(existing.updatedAt, m.createdAt);
        if (existing.title === 'Saved chat' && m.role === 'user') existing.title = m.body;
      }
    }
    return [...byId.values()].sort((a, b) => b.updatedAt - a.updatedAt);
  }, [msgs]);

  async function saveSetting(key: string, value: string) {
    await db.insert(settings).values({ key, value })
      .onConflictDoUpdate({ target: settings.key, set: { value } });
  }

  const notConnected = (service: string) =>
    Alert.alert(
      'Not connected yet',
      `${service} live actions are not connected in this Expo build. No secrets are stored in the app. Sends/writes/invites/uploads always need Ji approval.`,
    );

  function newChat() {
    const id = `c-${Date.now()}`;
    setConversationId(id);
    saveSetting('conversationId', id);
    setInput('');
    setTab('Chat');
    setDrawerOpen(false);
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
    setDrawerOpen(false);
  }

  // Home-screen widget deep links (palmy-agent://chat/new?mode=Palmy,
  // palmy-agent://chat?mode=WhatsApp, palmy-agent://github, …). Also works
  // for any palmy-agent:// link. Face ID lock still applies on open.
  useEffect(() => {
    const handle = (url: string | null | undefined) => {
      const link = parseWidgetDeepLink(url);
      if (!link) return;
      deepLinkApplied.current = true;
      setDrawerOpen(false);
      setModeMenuOpen(false);
      if (link.kind === 'tab') {
        setTab(link.tab);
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
    Grok: 'Grok is not connected yet — it needs xAI API access added through the secure page. Your message was saved locally only — nothing was sent.',
  };

  async function attachmentPayload(
    att: Attachment | null,
    replyMode: LiveMode = 'Palmy',
  ): Promise<{
    payload: AttachmentPayload | null;
    note: string;
  }> {
    if (!att) return { payload: null, note: '' };
    if (!READABLE_MIME.test(att.mimeType)) {
      return {
        payload: null,
        note: ` [Attached: ${att.name} (${att.mimeType || 'unknown type'}) — this file type cannot be read by ${replyMode} yet, so the file itself was NOT uploaded; it is saved on this iPhone only.]`,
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
    setVoiceNote('Transcribing on the Palmy server…');
    try {
      const base64 = await new File(uri).base64();
      const transcript = await transcribeVoice(
        { base64, mimeType: 'audio/m4a' },
        palmyEndpoint,
      );
      if (transcript.toLowerCase().includes('(no speech heard)')) {
        setVoiceNote('No speech heard — nothing was added. Tap the mic and try again.');
      } else {
        setInput(input.trim() ? `${input.trim()} ${transcript}` : transcript);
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
    const body = (text ?? input).trim();
    const att = text ? null : attachment;
    if ((!body && !att) || palmyTyping || recording || transcribing) return;
    if (mode === 'WhatsApp') {
      // Ji approval before every WhatsApp send.
      Alert.alert(
        'Send on WhatsApp?',
        `This sends your message to you on WhatsApp via Palmy Agent (approved route).${att ? ` The attachment (${att.name}) stays on this iPhone only — WhatsApp mode sends text only.` : ''}`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Send', onPress: () => { void doSend(body, att); } },
        ],
      );
      return;
    }
    void doSend(body, att);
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
    if (mode === 'Palmy' || mode === 'Gemini') {
      await requestLiveReply(mode, body, conversationId, att);
      return;
    }
    let reply: string;
    if (mode === 'WhatsApp') {
      try {
        const detail = await sendWhatsAppMessage(
          body || `(attachment only: ${att?.name ?? 'file'})`,
          palmyEndpoint,
        );
        reply = `${detail}${att ? ` Attachment ${att.name} was saved on this iPhone only — it was not sent on WhatsApp.` : ''}`;
      } catch (e) {
        reply = e instanceof Error
          ? `WhatsApp send failed: ${e.message} Your message is saved on this iPhone.`
          : 'WhatsApp send failed. Your message is saved on this iPhone.';
      }
    } else {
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
      showName || showGitHub || showTheme || showLargeText || showWidget ||
      showVoice || showMode || showFace || showApproval || showOnDevice ||
      showHistory || showExport || showClear || showBackend ||
      showEmailSupport || showCopySupport || showVersion || showLicense ||
      showRepo || showStack;

    return (
      <ScrollView contentContainerStyle={s.settingsPage} keyboardShouldPersistTaps="handled">
        <Text style={s.settingsTitle}>Settings</Text>

        {showProfile && (
          <Pressable
            style={s.profileHeader}
            accessibilityLabel={githubProfile ? `Account: ${name.trim() || 'Ji'}, GitHub @${githubProfile.login}` : 'Account: sign in with GitHub'}
            onPress={() => { setSettingsQuery(''); setExpandedSetting('github'); }}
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
                {githubProfile
                  ? `@${githubProfile.login} · GitHub signed in · saved on this iPhone`
                  : 'GitHub not signed in · tap to sign in'}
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

        {(showName || showGitHub) && (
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
                      code. You approve on GitHub's own page; never paste a code,
                      password, or token into chat.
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
                  subtitle={
                    faceSupport && !faceSupport.available
                      ? 'Not available on this device'
                      : faceEnabled
                        ? 'On — locks when you leave the app'
                        : 'Off — tap for details, switch to turn on'
                  }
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
                      {faceSupport && !faceSupport.available
                        ? faceSupport.reason
                        : faceEnabled
                          ? 'On. Palmy Agent locks when you leave it and asks for Face ID when you come back. If Face ID is cancelled, the app stays locked with a retry button.'
                          : 'Off. Turn it on and Palmy Agent asks for Face ID when you open it or come back to it.'}
                    </Text>
                    {!!faceSupport && <Text style={s.sub}>{faceSupport.detail}</Text>}
                    <Text style={s.sub}>
                      In Expo Go, if iOS blocks Face ID-only unlock for Expo Go, iOS tries Face ID
                      first and may offer your iPhone passcode instead — labelled honestly, never
                      faked as Face ID. A standalone build uses Face ID only.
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
                onPress={() => setDrawerOpen(true)}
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
                  WhatsApp mode sends to you on WhatsApp through the approved Palmy Agent
                  route on this server (asks before every send; text only). Voice input
                  records on this iPhone and transcribes on this server. Photo/file attach
                  sends readable files (photos, PDF, text up to 8 MB) to Palmy with your
                  message; other files stay on this iPhone only and say so. Gemini
                  mode replies live through this same backend (server-side Gemini
                  credential/model, no API key in the app), with the same attach
                  support. ChatGPT
                  (OpenAI API access/credits) and Grok (xAI API access via the secure
                  page) stay not connected — the app does not fake them.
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

  const canSend = (input.trim().length > 0 || !!attachment) && !palmyTyping && !recording && !transcribing;

  if (!authReady) {
    return (
      <View style={s.center}>
        <Text style={s.pageTitle}>Palmy Agent</Text>
        <ActivityIndicator color="#ececec" />
      </View>
    );
  }

  if (locked) {
    return (
      <View style={s.center}>
        <StatusBar style="light" />
        <Text style={s.lockFace}>◎</Text>
        <Text style={s.pageTitle}>Palmy Agent is locked</Text>
        <Text style={[s.sub, { textAlign: 'center' }]}>
          {lockNote ?? 'Use Face ID to unlock. Your saved GitHub sign-in stays behind this lock.'}
        </Text>
        <Pressable style={[s.primaryBtn, { alignSelf: 'stretch' }]} onPress={unlockWithFace}>
          <Text style={s.primaryBtnText}>Unlock with Face ID</Text>
        </Pressable>
        <Text style={[s.sub, { textAlign: 'center', fontSize: 13 }]}>
          Passkey-style face unlock for this app. True WebAuthn passkeys need a
          development/production build, not Expo Go.
        </Text>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={s.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar style="light" />

      {/* Minimal top bar: history · mode selector · new chat */}
      <View style={s.topBar}>
        <Pressable
          style={s.iconBtn}
          onPress={() => { setDrawerOpen(true); setModeMenuOpen(false); }}
          accessibilityLabel="Open chat history"
        >
          <MenuIcon />
        </Pressable>
        {tab === 'Chat' ? (
          <Pressable
            style={s.modeBtn}
            onPress={() => setModeMenuOpen((open) => !open)}
            accessibilityLabel={`Mode: ${mode}. Tap to change mode`}
          >
            <Text style={s.modeText}>{mode === 'Palmy' ? 'Palmy Agent' : mode}</Text>
            <Text style={s.modeChevron}>{modeMenuOpen ? '⌃' : '⌄'}</Text>
          </Pressable>
        ) : (
          <Text style={s.modeText}>{tab}</Text>
        )}
        <Pressable style={s.iconBtn} onPress={newChat} accessibilityLabel="New chat">
          <Text style={s.newChatIcon}>✎</Text>
        </Pressable>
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
              <View style={{ flex: 1 }}>
                <Text style={s.modeRowTitle}>{m === 'Palmy' ? 'Palmy Agent' : m}</Text>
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
            <View style={s.empty}>
              <Text style={s.greeting}>What can I help with?</Text>
              <View style={s.chips}>
                {SUGGESTIONS.map((prompt) => (
                  <Pressable key={prompt} style={s.chip} onPress={() => send(prompt)}>
                    <Text style={s.chipText}>{prompt}</Text>
                  </Pressable>
                ))}
              </View>
              <Text style={s.emptyNote}>
                {mode === 'Palmy' || mode === 'Gemini'
                  ? `${mode} replies are live. Tap + to attach a photo/file, mic to talk. Messages save on this iPhone.`
                  : mode === 'WhatsApp'
                    ? 'WhatsApp mode sends to you on WhatsApp via Palmy Agent — it asks before every send.'
                    : `${mode} is not connected yet — messages save locally only.`}
              </Text>
            </View>
          ) : (
            <FlatList
              ref={listRef}
              data={visibleMsgs}
              keyExtractor={(m) => String(m.id)}
              style={{ flex: 1 }}
              contentContainerStyle={s.messageList}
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
                <Text style={[s.assistantText, largeText && s.assistantTextLarge]}>{item.body}</Text>
              )}
            />
          )}

          {plusMenuOpen && (
            <View style={s.plusMenu}>
              <Pressable style={s.plusRow} onPress={pickPhoto}>
                <Text style={s.plusRowText}>Attach photo</Text>
                <Text style={s.plusRowHint}>From your photo library</Text>
              </Pressable>
              <Pressable style={s.plusRow} onPress={pickFile}>
                <Text style={s.plusRowText}>Attach file</Text>
                <Text style={s.plusRowHint}>PDF, text, and more from Files</Text>
              </Pressable>
              <Pressable
                style={s.plusRow}
                onPress={() => { setPlusMenuOpen(false); setTab('Coding'); }}
              >
                <Text style={s.plusRowText}>New coding draft</Text>
                <Text style={s.plusRowHint}>Saved on device</Text>
              </Pressable>
              <Pressable style={s.plusRow} onPress={startVoice}>
                <Text style={s.plusRowText}>Voice input</Text>
                <Text style={s.plusRowHint}>Record, transcribe, review, then send</Text>
              </Pressable>
            </View>
          )}

          {liveTypingMode && mode === liveTypingMode && (
            <View style={s.typingRow}>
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
                  {(mode === 'Palmy' || mode === 'Gemini') && READABLE_MIME.test(attachment.mimeType) && (!attachment.size || attachment.size <= MAX_UPLOAD_BYTES)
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

          {/* Rounded pill composer */}
          <View style={s.composerWrap}>
            <View style={s.composer}>
              <Pressable
                style={s.composerBtn}
                onPress={() => setPlusMenuOpen((open) => !open)}
                accessibilityLabel="More options"
              >
                <Text style={s.plusIcon}>+</Text>
              </Pressable>
              <TextInput
                style={s.composerInput}
                value={input}
                onChangeText={setInput}
                placeholder="Message Palmy Agent"
                placeholderTextColor="#8e8e8e"
                multiline
              />
              <Pressable
                style={[s.composerBtn, recording && s.micRecording]}
                onPress={() => (recording ? stopVoice(false) : startVoice())}
                disabled={transcribing}
                accessibilityLabel={recording ? 'Stop recording and transcribe' : 'Voice input'}
              >
                <MicIcon />
              </Pressable>
              <Pressable
                style={[s.sendBtn, !canSend && s.sendBtnOff]}
                onPress={() => send()}
                disabled={!canSend}
                accessibilityLabel="Send message"
              >
                <Text style={[s.sendIcon, !canSend && s.sendIconOff]}>↑</Text>
              </Pressable>
            </View>
          </View>
        </>
      )}

      {tab === 'Coding' && (
        <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
          <Text style={s.pageTitle}>Coding drafts</Text>
          <Text style={s.sub}>
            Saved locally in SQLite through Drizzle. Live Coding Bot builds are not connected in this app yet.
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
          <Pressable style={s.secondaryBtn} onPress={() => notConnected('Coding Bot')}>
            <Text style={s.secondaryBtnText}>Send to Coding Bot</Text>
          </Pressable>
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

      {tab === 'GitHub' && (
        <ScrollView contentContainerStyle={s.page}>
          <Text style={s.pageTitle}>GitHub</Text>
          <Text style={s.sub}>
            Sign in with GitHub once — the app saves your sign-in in secure storage on this
            iPhone, so closing and reopening the app keeps you signed in. You approve on
            GitHub's own page; never paste a code, password, or token into chat.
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

      {(['Outlook', 'TestFlight'] as Tab[]).includes(tab) && (
        <ScrollView contentContainerStyle={s.page}>
          <Text style={s.pageTitle}>{tab}</Text>
          <Text style={s.sub}>
            {tab === 'TestFlight'
              ? 'Not on TestFlight yet. This Expo build runs in Expo Go for testing. TestFlight needs Apple Developer enrollment, an App Store Connect app record, and an EAS/Xcode build — see README.'
              : `${tab} is not connected yet in this Expo build. No account, token, or password is stored in the app.`}
          </Text>
          <Pressable style={s.primaryBtn} onPress={() => notConnected(tab)}>
            <Text style={s.primaryBtnText}>Connect {tab}</Text>
          </Pressable>
          <Text style={s.sub}>
            Sends, writes, invites, and uploads require Ji approval before they ever run.
          </Text>
        </ScrollView>
      )}

      {tab === 'Settings' && renderSettings()}

      {/* History drawer */}
      {drawerOpen && (
        <View style={s.drawerOverlay}>
          <View style={s.drawer}>
            <View style={s.drawerHeader}>
              <Text style={s.drawerTitle}>Palmy Agent</Text>
              <Pressable
                style={s.iconBtn}
                onPress={() => setDrawerOpen(false)}
                accessibilityLabel="Close history"
              >
                <Text style={s.closeIcon}>✕</Text>
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={s.drawerScroll}>
              <Pressable style={s.drawerNewChat} onPress={newChat}>
                <Text style={s.drawerNewChatText}>✎  New chat</Text>
              </Pressable>

              <Text style={s.drawerSection}>Chats</Text>
              {threads.length === 0 ? (
                <Text style={s.drawerEmpty}>No saved chats yet. Send a message and it will show here.</Text>
              ) : threads.map((thread) => {
                const active = thread.id === conversationId && thread.mode === mode && tab === 'Chat';
                return (
                  <View key={`${thread.mode}:${thread.id}`} style={[s.threadRow, active && s.threadRowActive]}>
                    <Pressable style={{ flex: 1 }} onPress={() => openThread(thread)}>
                      <Text style={s.threadTitle} numberOfLines={1}>{thread.title}</Text>
                      <Text style={s.threadHint}>
                        {thread.mode} · {new Date(thread.updatedAt).toLocaleDateString()}
                      </Text>
                    </Pressable>
                    <Pressable
                      style={s.threadDelete}
                      onPress={() => deleteThread(thread)}
                      accessibilityLabel={`Delete chat: ${thread.title}`}
                    >
                      <Text style={s.threadDeleteText}>✕</Text>
                    </Pressable>
                  </View>
                );
              })}

              <Text style={s.drawerSection}>Screens</Text>
              {TABS.map(({ tab: t, hint }) => (
                <Pressable
                  key={t}
                  style={[s.threadRow, tab === t && s.threadRowActive]}
                  onPress={() => { setTab(t); setDrawerOpen(false); }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={s.threadTitle}>{t}</Text>
                    <Text style={s.threadHint}>{hint}</Text>
                  </View>
                  {tab === t && <Text style={s.check}>✓</Text>}
                </Pressable>
              ))}
              <Text style={s.drawerSection}>Account</Text>
              <Pressable
                style={s.threadRow}
                onPress={() => { setTab('GitHub'); setDrawerOpen(false); }}
              >
                {githubProfile?.avatarUrl ? (
                  <Image source={{ uri: githubProfile.avatarUrl }} style={s.avatarSmall} />
                ) : (
                  <View style={s.avatarSmall} />
                )}
                <View style={{ flex: 1 }}>
                  <Text style={s.threadTitle}>
                    {githubProfile ? `@${githubProfile.login}` : 'Sign in with GitHub'}
                  </Text>
                  <Text style={s.threadHint}>
                    {githubProfile
                      ? 'GitHub · signed in · saved on this iPhone'
                      : 'Stays signed in when you reopen the app'}
                  </Text>
                </View>
              </Pressable>
              <Text style={s.drawerFoot}>
                Chats, drafts, and settings save on this iPhone in SQLite.
                {faceEnabled ? ' Face ID unlock is on.' : ''}
              </Text>
            </ScrollView>
          </View>
          <Pressable
            style={s.drawerScrim}
            onPress={() => setDrawerOpen(false)}
            accessibilityLabel="Close history"
          />
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const BG = '#0d0d0d';
const SURFACE = '#171717';
const RAISED = '#2f2f2f';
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
  modeRow: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 12, paddingVertical: 11, borderRadius: 12,
  },
  modeRowTitle: { color: TEXT, fontSize: 16, fontWeight: '600' },
  modeRowHint: { color: FAINT, fontSize: 13, marginTop: 2 },
  check: { color: TEXT, fontSize: 16, fontWeight: '700' },

  // Empty state
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  greeting: { color: TEXT, fontSize: 28, fontWeight: '600', textAlign: 'center' },
  chips: {
    flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 28,
  },
  chip: {
    borderWidth: 1, borderColor: RAISED, borderRadius: 999,
    paddingHorizontal: 14, paddingVertical: 9,
  },
  chipText: { color: MUTED, fontSize: 14 },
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
  assistantText: { color: TEXT, fontSize: 16, lineHeight: 24, paddingHorizontal: 2 },
  assistantTextLarge: { fontSize: 19, lineHeight: 28 },

  // Composer pill
  composerWrap: { paddingHorizontal: 12, paddingBottom: Platform.OS === 'ios' ? 26 : 14, paddingTop: 6 },
  composer: {
    flexDirection: 'row', alignItems: 'flex-end', backgroundColor: RAISED,
    borderRadius: 28, paddingHorizontal: 6, paddingVertical: 5,
  },
  composerBtn: {
    width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center',
  },
  plusIcon: { color: TEXT, fontSize: 26, fontWeight: '300', lineHeight: 30 },
  composerInput: {
    flex: 1, color: TEXT, fontSize: 16, lineHeight: 21,
    paddingHorizontal: 6, paddingVertical: 9, maxHeight: 120,
  },
  micWrap: { alignItems: 'center', justifyContent: 'center', width: 20, height: 24 },
  micBody: { width: 8, height: 13, borderRadius: 4, backgroundColor: TEXT },
  micArc: {
    position: 'absolute', bottom: 4, width: 16, height: 10,
    borderWidth: 2, borderTopWidth: 0, borderColor: TEXT,
    borderBottomLeftRadius: 9, borderBottomRightRadius: 9,
  },
  micStem: { position: 'absolute', bottom: 0, width: 2, height: 5, backgroundColor: TEXT },
  sendBtn: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: '#ffffff',
    alignItems: 'center', justifyContent: 'center',
  },
  sendBtnOff: { backgroundColor: '#4a4a4a' },
  sendIcon: { color: '#0d0d0d', fontSize: 19, fontWeight: '800', lineHeight: 22 },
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
  plusMenu: {
    marginHorizontal: 16, marginBottom: 8, backgroundColor: '#212121',
    borderRadius: 18, borderWidth: 1, borderColor: RAISED, padding: 6,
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

  // Settings: grouped dark list with rounded cards, icon rows, chevrons
  settingsPage: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 40 },
  settingsTitle: { color: TEXT, fontSize: 30, fontWeight: '700', marginBottom: 14 },
  profileHeader: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    backgroundColor: SURFACE, borderWidth: 1, borderColor: RAISED,
    borderRadius: 24, padding: 16, marginBottom: 14,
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
    borderRadius: 24, overflow: 'hidden',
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
  },
  drawer: { width: '82%', maxWidth: 340, backgroundColor: SURFACE },
  drawerScrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)' },
  drawerHeader: {
    paddingTop: Platform.OS === 'ios' ? 58 : 36, paddingHorizontal: 16, paddingBottom: 6,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  drawerTitle: { color: TEXT, fontSize: 19, fontWeight: '700' },
  drawerScroll: { paddingHorizontal: 12, paddingBottom: 36 },
  drawerNewChat: { paddingHorizontal: 12, paddingVertical: 13 },
  drawerNewChatText: { color: TEXT, fontSize: 16, fontWeight: '600' },
  drawerSection: {
    color: FAINT, fontSize: 13, fontWeight: '700',
    marginTop: 20, marginBottom: 6, paddingHorizontal: 12,
  },
  drawerEmpty: { color: MUTED, fontSize: 14, lineHeight: 20, paddingHorizontal: 12 },
  threadRow: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 12, paddingVertical: 11, borderRadius: 12,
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
});
