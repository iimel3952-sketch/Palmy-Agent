import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator';
import { desc, eq } from 'drizzle-orm';
import { db } from './db/client';
import { codingDrafts, messages, settings } from './db/schema';
import migrations from './drizzle/migrations';
import { useAppStore, Tab } from './store/useAppStore';

// Palmy Agent — clean dark chat design in the style of the ChatGPT mobile
// app (near-black background, minimal top bar, history drawer, pill
// composer). Palmy Agent branding only: no ChatGPT/OpenAI logos, and this
// app does not claim to be ChatGPT. Live WhatsApp/ChatGPT/Grok/Outlook/
// GitHub/TestFlight actions are not connected yet and say so honestly.

const MODES = ['Palmy', 'WhatsApp', 'ChatGPT', 'Grok'];
const TABS: { tab: Tab; hint: string }[] = [
  { tab: 'Chat', hint: 'Palmy / WhatsApp / ChatGPT / Grok' },
  { tab: 'Coding', hint: 'Coding drafts, saved on device' },
  { tab: 'Outlook', hint: 'Not connected yet' },
  { tab: 'GitHub', hint: 'Not connected yet' },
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
  const listRef = useRef<FlatList<Msg>>(null);

  const load = useCallback(async () => {
    if (!success) return;
    setMsgs((await db.select().from(messages).orderBy(desc(messages.id)).limit(500)).reverse());
    setDrafts(await db.select().from(codingDrafts).orderBy(desc(codingDrafts.updatedAt)));
    (await db.select().from(settings)).forEach((r) => {
      if (r.key === 'name') setName(r.value);
      if (r.key === 'approval') setApproval(r.value);
      if (r.key === 'mode') setMode(r.value);
      if (r.key === 'conversationId') setConversationId(r.value);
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
  }

  function openThread(thread: Thread) {
    setMode(thread.mode);
    saveSetting('mode', thread.mode);
    setConversationId(thread.id);
    saveSetting('conversationId', thread.id);
    setTab('Chat');
    setDrawerOpen(false);
  }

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

  async function send(text?: string) {
    const body = (text ?? input).trim();
    if (!body) return;
    setInput('');
    setPlusMenuOpen(false);
    await db.insert(messages).values({
      mode, conversationId, role: 'user', body, createdAt: Date.now(),
    });
    const reply = mode === 'Palmy'
      ? 'Saved on this iPhone in SQLite. Live Palmy replies are not connected in this Expo build yet — no message was sent anywhere.'
      : `${mode} is not connected yet in this app. Your message was saved locally only — nothing was sent.`;
    await db.insert(messages).values({
      mode, conversationId, role: 'assistant', body: reply, createdAt: Date.now(),
    });
    await load();
    requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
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

  const canSend = input.trim().length > 0;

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
                <Text style={s.modeRowHint}>
                  {m === 'Palmy' ? 'Saved on this iPhone' : 'Not connected yet — saved locally only'}
                </Text>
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
                {mode === 'Palmy'
                  ? 'Messages save on this iPhone in SQLite. Live replies are not connected yet.'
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
                  <Text style={s.messageText}>{item.body}</Text>
                </View>
              ) : (
                <Text style={s.assistantText}>{item.body}</Text>
              )}
            />
          )}

          {plusMenuOpen && (
            <View style={s.plusMenu}>
              <Pressable
                style={s.plusRow}
                onPress={() => { setPlusMenuOpen(false); notConnected('Photo/file attach'); }}
              >
                <Text style={s.plusRowText}>Attach photo or file</Text>
                <Text style={s.plusRowHint}>Not connected yet</Text>
              </Pressable>
              <Pressable
                style={s.plusRow}
                onPress={() => { setPlusMenuOpen(false); setTab('Coding'); }}
              >
                <Text style={s.plusRowText}>New coding draft</Text>
                <Text style={s.plusRowHint}>Saved on device</Text>
              </Pressable>
              <Pressable
                style={s.plusRow}
                onPress={() => { setPlusMenuOpen(false); notConnected('Voice input'); }}
              >
                <Text style={s.plusRowText}>Voice input</Text>
                <Text style={s.plusRowHint}>Not connected yet</Text>
              </Pressable>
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
                style={s.composerBtn}
                onPress={() => notConnected('Voice input')}
                accessibilityLabel="Voice input, not connected yet"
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

      {(['Outlook', 'GitHub', 'TestFlight'] as Tab[]).includes(tab) && (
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

      {tab === 'Settings' && (
        <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
          <Text style={s.pageTitle}>Settings</Text>
          <Text style={s.sub}>
            Saved in SQLite on this device. No secrets/API keys/passwords/tokens in this app.
          </Text>
          <Text style={s.label}>Name</Text>
          <TextInput
            style={s.field}
            value={name}
            onChangeText={setName}
            placeholder="Ji"
            placeholderTextColor="#8e8e8e"
          />
          <Text style={s.label}>Approval rule</Text>
          <TextInput style={s.field} value={approval} onChangeText={setApproval} multiline />
          <Pressable
            style={s.primaryBtn}
            onPress={async () => {
              await saveSetting('name', name);
              await saveSetting('approval', approval);
              Alert.alert('Saved', 'Settings saved in SQLite.');
            }}
          >
            <Text style={s.primaryBtnText}>Save settings</Text>
          </Pressable>
          <Pressable
            style={s.secondaryBtn}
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
          >
            <Text style={s.secondaryBtnText}>Clear local chat history</Text>
          </Pressable>
          <Text style={s.sub}>
            Stack: Expo SDK 58 · React Native · expo-sqlite · Drizzle ORM · Zustand · TypeScript.
            SwiftUI version preserved separately.
          </Text>
        </ScrollView>
      )}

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
              <Text style={s.drawerFoot}>
                Chats, drafts, and settings save on this iPhone in SQLite. Nothing is sent anywhere yet.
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
  assistantText: { color: TEXT, fontSize: 16, lineHeight: 24, paddingHorizontal: 2 },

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
