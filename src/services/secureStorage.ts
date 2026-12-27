import { NativeModules, Platform } from 'react-native';

/** Chaves aceitas pelo SecureStorageModule (AndroidKeyStore). */
export const SECURE_KEYS = {
  MODULE_PASSWORD: 'module_password',
  PIN_SALT: 'pin_salt',
} as const;

export const MIN_PBKDF2_ITERATIONS = 100_000;
export const MAX_PBKDF2_ITERATIONS = 10_000_000;
export const SALT_BYTES = 16;

export class SecureStorageUnavailableError extends Error {
  constructor(operation: string) {
    super(
      `Armazenamento seguro indisponível para ${operation} neste dispositivo.`,
    );
    this.name = 'SecureStorageUnavailableError';
  }
}

interface SecureStorageNativeModule {
  generateSalt(): Promise<string>;
  generateSaltSync(): string;
  pbkdf2HashSync(
    pin: string,
    saltB64: string,
    iterations: number,
  ): string;
  setSecret(key: string, value: string): Promise<boolean>;
  getSecret(key: string): Promise<string | null>;
  deleteSecret(key: string): Promise<boolean>;
  pbkdf2Hash(
    pin: string,
    saltB64: string,
    iterations: number,
  ): Promise<string>;
}

const nativeModule: SecureStorageNativeModule | undefined =
  Platform.OS === 'android' ? NativeModules.SecureStorageModule : undefined;

const VALID_KEY = /^[A-Za-z0-9._-]{1,64}$/;
const B64_CHARS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function assertKey(key: string): void {
  if (!VALID_KEY.test(key)) {
    throw new Error('Chave de armazenamento seguro inválida.');
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += B64_CHARS[b0 >> 2];
    out += B64_CHARS[((b0 & 3) << 4) | (b1 >> 4)];
    out += i + 1 < bytes.length ? B64_CHARS[((b1 & 15) << 2) | (b2 >> 6)] : '=';
    out += i + 2 < bytes.length ? B64_CHARS[b2 & 63] : '=';
  }
  return out;
}

function isNativeUsable(): boolean {
  return Boolean(
    nativeModule &&
      typeof nativeModule.setSecret === 'function' &&
      typeof nativeModule.getSecret === 'function' &&
      typeof nativeModule.deleteSecret === 'function' &&
      typeof nativeModule.pbkdf2Hash === 'function',
  );
}

/**
 * Wrapper tipado do SecureStorageModule (AndroidKeyStore).
 * Sem fallback em plaintext: se o nativo estiver ausente, operações rejeitam.
 */
export const secureStorage = {
  isAvailable(): boolean {
    return isNativeUsable();
  },

  /** Salt CSPRNG de 16 bytes em base64 (WebCrypto ou SecureRandom nativo). */
  async generateSaltB64(): Promise<string> {
    const webCrypto = (
      globalThis as {
        crypto?: { getRandomValues?: (array: Uint8Array) => Uint8Array };
      }
    ).crypto;
    if (webCrypto?.getRandomValues) {
      const bytes = new Uint8Array(SALT_BYTES);
      webCrypto.getRandomValues(bytes);
      return bytesToBase64(bytes);
    }
    if (nativeModule?.generateSalt) {
      return nativeModule.generateSalt();
    }
    throw new SecureStorageUnavailableError('gerar salt');
  },

  /** Salt CSPRNG síncrono para uso em fluxos de PIN síncronos. */
  generateSaltSync(): string {
    const webCrypto = (
      globalThis as {
        crypto?: { getRandomValues?: (array: Uint8Array) => Uint8Array };
      }
    ).crypto;
    if (webCrypto?.getRandomValues) {
      const bytes = new Uint8Array(SALT_BYTES);
      webCrypto.getRandomValues(bytes);
      return bytesToBase64(bytes);
    }
    if (nativeModule?.generateSaltSync) {
      return nativeModule.generateSaltSync();
    }
    throw new SecureStorageUnavailableError('gerar salt');
  },

  async setSecret(key: string, value: string): Promise<boolean> {
    assertKey(key);
    if (!isNativeUsable()) {
      throw new SecureStorageUnavailableError('salvar segredo');
    }
    return nativeModule!.setSecret(key, value);
  },

  async getSecret(key: string): Promise<string | null> {
    assertKey(key);
    if (!isNativeUsable()) {
      throw new SecureStorageUnavailableError('ler segredo');
    }
    return nativeModule!.getSecret(key);
  },

  async deleteSecret(key: string): Promise<boolean> {
    assertKey(key);
    if (!isNativeUsable()) {
      throw new SecureStorageUnavailableError('remover segredo');
    }
    return nativeModule!.deleteSecret(key);
  },

  pbkdf2HashSync(
    pin: string,
    saltB64: string,
    iterations: number = MIN_PBKDF2_ITERATIONS,
  ): string {
    if (!/^\d{6}$/.test(pin)) {
      throw new Error('O PIN deve ter exatamente 6 dígitos.');
    }
    if (
      !Number.isInteger(iterations) ||
      iterations < MIN_PBKDF2_ITERATIONS ||
      iterations > MAX_PBKDF2_ITERATIONS
    ) {
      throw new Error('Iterações PBKDF2 fora do intervalo permitido.');
    }
    if (!nativeModule?.pbkdf2HashSync) {
      throw new SecureStorageUnavailableError('derivar o PIN');
    }
    return nativeModule.pbkdf2HashSync(pin, saltB64, iterations);
  },

  async pbkdf2Hash(
    pin: string,
    saltB64: string,
    iterations: number = MIN_PBKDF2_ITERATIONS,
  ): Promise<string> {
    if (!/^\d{6}$/.test(pin)) {
      throw new Error('O PIN deve ter exatamente 6 dígitos.');
    }
    if (
      !Number.isInteger(iterations) ||
      iterations < MIN_PBKDF2_ITERATIONS ||
      iterations > MAX_PBKDF2_ITERATIONS
    ) {
      throw new Error('Iterações PBKDF2 fora do intervalo permitido.');
    }
    if (!isNativeUsable()) {
      throw new SecureStorageUnavailableError('derivar o PIN');
    }
    return nativeModule!.pbkdf2Hash(pin, saltB64, iterations);
  },
};

export default secureStorage;
