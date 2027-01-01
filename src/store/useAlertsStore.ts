import { create } from 'zustand';

export interface ActiveAlert {
  kind: 'temperature' | 'battery' | 'duty';
  severity: 'warning' | 'danger';
  message: string;
}

interface AlertsState {
  active: ActiveAlert | null;
  setActive: (alert: ActiveAlert | null) => void;
}

/** Alerta ativo de segurança, exibido sem bloquear a tela. */
export const useAlertsStore = create<AlertsState>(set => ({
  active: null,
  setActive: active => set({ active }),
}));
