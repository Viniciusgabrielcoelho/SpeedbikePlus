import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

const SALT = 'speedbike-plus::pin::v1';

/** Tentativas erradas antes do bloqueio temporário. */
export const MAX_PIN_ATTEMPTS = 3;
/** Tempo de espera após esgotar as tentativas (30 segundos). */
export const PIN_LOCKOUT_MS = 30_000;

/**
 * Hash FNV-1a de 32 bits com salt fixo.
 * É suficiente para um PIN local de 6 dígitos nesta fase, mas NÃO é
 * criptografia forte nem substitui o armazenamento seguro do dispositivo.
 */
export function hashPin(pin: string): string {
  let hash = 0x811c9dc5;
  const input = `${SALT}:${pin}`;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

interface SecurityState {
  pinHash: string | null;
  locked: boolean;
  failedAttempts: number;
  /** Timestamp (ms) até quando novas tentativas estão bloqueadas. */
  lockedUntil: number | null;
  setPin: (pin: string) => void;
  verifyPin: (pin: string) => boolean;
  unlock: (pin: string) => boolean;
  lock: () => void;
  changePin: (currentPin: string, nextPin: string) => boolean;
  clearExpiredLockout: () => void;
  resetSecurity: () => void;
}

function isValidPin(pin: string): boolean {
  return /^\d{6}$/.test(pin);
}

export const useSecurityStore = create<SecurityState>()(
  persist(
    (set, get) => ({
      pinHash: null,
      locked: false,
      failedAttempts: 0,
      lockedUntil: null,

      setPin: pin => {
        if (!isValidPin(pin)) {
          throw new Error('O PIN deve ter exatamente 6 dígitos.');
        }
        set({
          pinHash: hashPin(pin),
          locked: false,
          failedAttempts: 0,
          lockedUntil: null,
        });
      },

      verifyPin: pin => {
        const { pinHash, lockedUntil } = get();
        if (
          !pinHash ||
          !isValidPin(pin) ||
          (lockedUntil !== null && Date.now() < lockedUntil)
        ) {
          return false;
        }
        return pinHash === hashPin(pin);
      },

      unlock: pin => {
        const { pinHash, lockedUntil, failedAttempts } = get();
        if (!pinHash || !isValidPin(pin)) {
          return false;
        }
        if (lockedUntil !== null && Date.now() < lockedUntil) {
          return false;
        }
        // Tempo de espera encerrado (ou inexistente): a contagem recomeça.
        const attemptsSoFar = lockedUntil !== null ? 0 : failedAttempts;
        if (lockedUntil !== null) {
          set({ lockedUntil: null, failedAttempts: 0 });
        }

        const ok = pinHash === hashPin(pin);
        if (ok) {
          set({ locked: false, failedAttempts: 0, lockedUntil: null });
          return true;
        }

        const attempts = attemptsSoFar + 1;
        if (attempts >= MAX_PIN_ATTEMPTS) {
          set({
            failedAttempts: MAX_PIN_ATTEMPTS,
            lockedUntil: Date.now() + PIN_LOCKOUT_MS,
          });
        } else {
          set({ failedAttempts: attempts });
        }
        return false;
      },

      lock: () => set({ locked: true }),

      changePin: (currentPin, nextPin) => {
        if (!get().unlock(currentPin) || !isValidPin(nextPin)) {
          return false;
        }
        set({
          pinHash: hashPin(nextPin),
          locked: false,
          failedAttempts: 0,
          lockedUntil: null,
        });
        return true;
      },

      clearExpiredLockout: () => {
        const { lockedUntil } = get();
        if (lockedUntil !== null && Date.now() >= lockedUntil) {
          set({ lockedUntil: null, failedAttempts: 0 });
        }
      },

      resetSecurity: () =>
        set({
          pinHash: null,
          locked: false,
          failedAttempts: 0,
          lockedUntil: null,
        }),
    }),
    {
      name: 'speedbike.security',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: state => ({
        pinHash: state.pinHash,
        locked: state.locked,
        lockedUntil: state.lockedUntil,
      }),
    },
  ),
);
