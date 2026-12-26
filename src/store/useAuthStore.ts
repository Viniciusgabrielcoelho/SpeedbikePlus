import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { User } from '../types';
import { nowIso, uid } from '../utils/id';

/** Preferências gerais do app (não são ajustes do módulo de injeção). */
export interface AppPreferences {
  pushNotifications: boolean;
  maintenanceReminders: boolean;
  soundAndHaptics: boolean;
}

export const defaultAppPreferences: AppPreferences = {
  pushNotifications: true,
  maintenanceReminders: true,
  soundAndHaptics: true,
};

interface LocalAccount {
  name: string;
  email: string;
  passwordHash: string;
  createdAt: string;
}

export const MIN_PASSWORD_LENGTH = 6;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_SALT = 'speedbike-plus::account::v1';

/**
 * Hash FNV-1a de 32 bits com salt fixo.
 * Serve apenas para não guardar a senha em texto puro no AsyncStorage nesta
 * demonstração local; NÃO é criptografia forte nem substitui um backend.
 */
export function hashPassword(password: string): string {
  let hash = 0x811c9dc5;
  const input = `${PASSWORD_SALT}:${password}`;
  for (let i = 0; i < input.length; i += 1) {
    // eslint-disable-next-line no-bitwise -- FNV-1a usa operações de bits por definição.
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  // eslint-disable-next-line no-bitwise -- converte o hash para inteiro sem sinal.
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function assertCredentials(email: string, password: string): string {
  const normalized = normalizeEmail(email);
  if (!EMAIL_PATTERN.test(normalized)) {
    throw new Error('Informe um e-mail válido.');
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(
      `A senha precisa ter ao menos ${MIN_PASSWORD_LENGTH} caracteres.`,
    );
  }
  return normalized;
}

interface AuthState {
  user: User | null;
  hasSeenWalkthrough: boolean;
  preferences: AppPreferences;
  localAccount: LocalAccount | null;
  /**
   * Autenticação local de demonstração: não existe backend.
   * Na primeira entrada uma conta é criada; depois disso as credenciais
   * cadastradas são conferidas.
   */
  login: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
  finishWalkthrough: () => void;
  updateProfile: (patch: Partial<Pick<User, 'name' | 'email'>>) => void;
  setPreference: (key: keyof AppPreferences, value: boolean) => void;
  resetPreferences: () => void;
  /** Limpa conta local e preferências (usado em "Limpar dados do app"). */
  resetAccountData: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      hasSeenWalkthrough: false,
      preferences: { ...defaultAppPreferences },
      localAccount: null,

      login: async (email, password) => {
        const normalized = assertCredentials(email, password);
        const account = get().localAccount;
        const currentUser = get().user;

        if (account) {
          const passwordMatches =
            account.passwordHash === hashPassword(password);
          if (account.email !== normalized || !passwordMatches) {
            throw new Error('E-mail ou senha incorretos.');
          }
          set({
            user: {
              id: currentUser?.id ?? uid('user'),
              name: account.name,
              email: account.email,
              createdAt: account.createdAt,
            },
          });
          return;
        }

        // Primeira sessão local: cria a conta a partir dos dados informados.
        const name =
          currentUser?.name?.trim() || normalized.split('@')[0] || 'Piloto';
        const user: User = {
          id: currentUser?.id ?? uid('user'),
          name,
          email: normalized,
          createdAt: currentUser?.createdAt ?? nowIso(),
        };
        set({
          user,
          localAccount: {
            name: user.name,
            email: user.email,
            passwordHash: hashPassword(password),
            createdAt: user.createdAt,
          },
        });
      },

      signUp: async (name, email, password) => {
        const trimmedName = name.trim();
        if (!trimmedName) {
          throw new Error('Informe seu nome.');
        }
        const normalized = assertCredentials(email, password);
        const createdAt = nowIso();
        set({
          user: {
            id: uid('user'),
            name: trimmedName,
            email: normalized,
            createdAt,
          },
          localAccount: {
            name: trimmedName,
            email: normalized,
            passwordHash: hashPassword(password),
            createdAt,
          },
        });
      },

      logout: () => set({ user: null }),

      finishWalkthrough: () => set({ hasSeenWalkthrough: true }),

      updateProfile: patch => {
        const user = get().user;
        if (!user) {
          return;
        }
        const name = patch.name?.trim() || user.name;
        const email = patch.email ? normalizeEmail(patch.email) : user.email;
        const account = get().localAccount;
        set({
          user: { ...user, name, email },
          localAccount: account ? { ...account, name, email } : null,
        });
      },

      setPreference: (key, value) =>
        set(state => ({
          preferences: { ...state.preferences, [key]: value },
        })),

      resetPreferences: () =>
        set({ preferences: { ...defaultAppPreferences } }),

      resetAccountData: () =>
        set({
          user: null,
          localAccount: null,
          preferences: { ...defaultAppPreferences },
        }),
    }),
    {
      name: 'speedbike.auth',
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);
