import { create } from 'zustand';

// Zustand (pmndrs/zustand) holds in-memory app/UI state only.
// Persistent data (chats, coding drafts, saved settings) stays in
// SQLite via Drizzle — see db/schema.ts and db/client.ts.
export type Tab = 'Chat' | 'Coding' | 'Outlook' | 'GitHub' | 'TestFlight' | 'Settings';

type AppState = {
  // UI state
  tab: Tab;
  setTab: (tab: Tab) => void;
  drawerOpen: boolean;
  setDrawerOpen: (drawerOpen: boolean) => void;
  // Selected chat mode (also persisted to SQLite settings on change)
  mode: string;
  setMode: (mode: string) => void;
  // Current chat thread in the history drawer (persisted to SQLite settings)
  conversationId: string;
  setConversationId: (conversationId: string) => void;
  // Draft state (chat composer + coding draft form; saved drafts go to SQLite)
  chatInput: string;
  setChatInput: (chatInput: string) => void;
  draftTitle: string;
  setDraftTitle: (draftTitle: string) => void;
  draftBody: string;
  setDraftBody: (draftBody: string) => void;
  // Settings form state (persisted to SQLite settings on save)
  name: string;
  setName: (name: string) => void;
  approval: string;
  setApproval: (approval: string) => void;
};

export const useAppStore = create<AppState>()((set) => ({
  tab: 'Chat',
  setTab: (tab) => set({ tab }),
  drawerOpen: false,
  setDrawerOpen: (drawerOpen) => set({ drawerOpen }),
  mode: 'Palmy',
  setMode: (mode) => set({ mode }),
  conversationId: 'legacy',
  setConversationId: (conversationId) => set({ conversationId }),
  chatInput: '',
  setChatInput: (chatInput) => set({ chatInput }),
  draftTitle: '',
  setDraftTitle: (draftTitle) => set({ draftTitle }),
  draftBody: '',
  setDraftBody: (draftBody) => set({ draftBody }),
  name: 'Ji',
  setName: (name) => set({ name }),
  approval: 'Ask before every send/write',
  setApproval: (approval) => set({ approval }),
}));
