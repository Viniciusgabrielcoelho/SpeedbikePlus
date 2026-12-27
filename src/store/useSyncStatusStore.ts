import { create } from 'zustand';

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'error';

interface SyncStatusState {
  status: SyncStatus;
  lastError: string | null;
  lastSyncedAt: number | null;
  setSyncing: () => void;
  setSynced: () => void;
  setError: (error: string) => void;
  reset: () => void;
}

/** Estado visível da sincronização de configuração com o módulo. */
export const useSyncStatusStore = create<SyncStatusState>(set => ({
  status: 'idle',
  lastError: null,
  lastSyncedAt: null,
  setSyncing: () => set({ status: 'syncing', lastError: null }),
  setSynced: () =>
    set({ status: 'synced', lastError: null, lastSyncedAt: Date.now() }),
  setError: (error: string) => set({ status: 'error', lastError: error }),
  reset: () => set({ status: 'idle', lastError: null }),
}));
