import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { HistoryEntry, HistoryEntryType } from '../types';
import { nowIso, uid } from '../utils/id';

interface NewHistoryEntry {
  type: HistoryEntryType;
  title: string;
  description?: string;
  deviceId?: string;
}

interface HistoryState {
  entries: HistoryEntry[];
  /** Quando true, a tela de histórico fica oculta até o usuário reativar. */
  hidden: boolean;
  addEntry: (entry: NewHistoryEntry) => void;
  removeEntry: (id: string) => void;
  clearHistory: () => void;
  setHidden: (hidden: boolean) => void;
}

const MAX_ENTRIES = 200;

export const useHistoryStore = create<HistoryState>()(
  persist(
    (set, get) => ({
      entries: [],
      hidden: false,

      addEntry: entry =>
        set({
          entries: [
            {
              ...entry,
              id: uid('hist'),
              timestamp: nowIso(),
            },
            ...get().entries,
          ].slice(0, MAX_ENTRIES),
        }),

      removeEntry: id =>
        set({ entries: get().entries.filter(entry => entry.id !== id) }),

      clearHistory: () => set({ entries: [] }),

      setHidden: hidden => set({ hidden }),
    }),
    {
      name: 'speedbike.history',
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);
