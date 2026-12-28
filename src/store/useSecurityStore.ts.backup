import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  MIN_PBKDF2_ITERATIONS,
  SECURE_KEYS,
  secureStorage,
} from '../services/secureStorage';

const LEGACY_SALT = 'speedbike-plus::pin::v1';
const PBKDF2_PREFIX = 'pbkdf2';

/** Tentativas erradas antes do bloqueio temporário. */
export const MAX_PIN_ATTEMPTS = 3;
/** Espera base (30 s), duplicada a cada bloqueio até o teto de 10 min. */
export const PIN_LOCKOUT_BASE_MS = 30_000;
export const PIN_LOCKOUT_MAX_MS = 10 * 60_000;

/** Hash FNV-1a legado, mantido somente para migrar PINs antigos. */
export function hashPin(pin: string): string {
  let hash = 0x811c9dc5;
  const input = `${LEGACY_SALT}:${pin}`;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function isLegacyHash(hash: string | null): boolean {
  return Boolean(hash && /^[0-9a-f]{8}$/.test(hash));
}

function parseKdfHash(hash: string | null): {
  iterations: number;
  salt: string;
  derived: string;
} | null {
  if (!hash) {
    return null;
  }
  const parts = hash.split('$');
  if (parts.length !== 4 || parts[0] !== PBKDF2_PREFIX) {
    return null;
  }
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations < MIN_PBKDF2_ITERATIONS) {
    return null;
  }
  return { iterations, salt: parts[2], derived: parts[3] };
}

function derivePinHash(
  pin: string,
  salt: string,
  iterations: number = MIN_PBKDF2_ITERATIONS,
): string {
  const derived = secureStorage.pbkdf2HashSync(pin, salt, iterations);
  return `${PBKDF2_PREFIX}$${iterations}$${salt}$${derived}`;
}

interface SecurityState {
  pinHash: string | null;
  locked: boolean;
  failedAttempts: number;
  /** Timestamp (ms) até quando novas tentativas estão bloqueadas. */
  lockedUntil: number | null;
  /** Quantos bloqueios já ocorreram (espera crescente persistente). */
  lockoutCount: number;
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

function lockoutDelay(count: number): number {
  return Math.min(
    PIN_LOCKOUT_MAX_MS,
    PIN_LOCKOUT_BASE_MS * Math.pow(2, Math.max(0, count - 1)),
  );
}

export const useSecurityStore = create<SecurityState>()(
  persist(
    (set, get) => {
      /** Compara PIN e migra hash FNV-1a legado para PBKDF2 com salt. */
      const matchesPin = (pin: string): boolean => {
        const { pinHash } = get();
        if (!pinHash) {
          return false;
        }
        const kdf = parseKdfHash(pinHash);
        if (kdf) {
          return derivePinHash(pin, kdf.salt, kdf.iterations) === pinHash;
        }
        if (isLegacyHash(pinHash)) {
          const ok = pinHash === hashPin(pin);
          if (ok) {
            const salt = secureStorage.generateSaltSync();
            set({ pinHash: derivePinHash(pin, salt) });
          }
          return ok;
        }
        return false;
      };

      return {
        pinHash: null,
        locked: false,
        failedAttempts: 0,
        lockedUntil: null,
        lockoutCount: 0,

        setPin: pin => {
          if (!isValidPin(pin)) {
            throw new Error('O PIN deve ter exatamente 6 dígitos.');
          }
          const salt = secureStorage.generateSaltSync();
          set({
            pinHash: derivePinHash(pin, salt),
            locked: false,
            failedAttempts: 0,
            lockedUntil: null,
            lockoutCount: 0,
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
          return matchesPin(pin);
        },

        unlock: pin => {
          const { pinHash, lockedUntil, failedAttempts, lockoutCount } = get();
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

          if (matchesPin(pin)) {
            set({
              locked: false,
              failedAttempts: 0,
              lockedUntil: null,
              lockoutCount: 0,
            });
            return true;
          }

          const attempts = attemptsSoFar + 1;
          if (attempts >= MAX_PIN_ATTEMPTS) {
            const nextCount = lockoutCount + 1;
            set({
              failedAttempts: MAX_PIN_ATTEMPTS,
              lockoutCount: nextCount,
              lockedUntil: Date.now() + lockoutDelay(nextCount),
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
          const salt = secureStorage.generateSaltSync();
          set({
            pinHash: derivePinHash(nextPin, salt),
            locked: false,
            failedAttempts: 0,
            lockedUntil: null,
            lockoutCount: 0,
          });
          return true;
        },

        clearExpiredLockout: () => {
          const { lockedUntil } = get();
          if (lockedUntil !== null && Date.now() >= lockedUntil) {
            set({ lockedUntil: null, failedAttempts: 0 });
          }
        },

        resetSecurity: () => {
          void secureStorage.deleteSecret(SECURE_KEYS.PIN_SALT).catch(() => undefined);
          void secureStorage.deleteSecret(SECURE_KEYS.MODULE_PASSWORD).catch(() => undefined);
          set({
            pinHash: null,
            locked: false,
            failedAttempts: 0,
            lockedUntil: null,
            lockoutCount: 0,
          });
        },
      };
    },
    {
      name: 'speedbike.security',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: state => ({
        pinHash: state.pinHash,
        locked: state.locked,
        failedAttempts: state.failedAttempts,
        lockedUntil: state.lockedUntil,
        lockoutCount: state.lockoutCount,
      }),
    },
  ),
);
