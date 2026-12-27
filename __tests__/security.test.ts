import {
  hashPin,
  MAX_PIN_ATTEMPTS,
  PIN_LOCKOUT_BASE_MS,
  useSecurityStore,
} from '../src/store/useSecurityStore';
import { useSettingsStore } from '../src/store/useSettingsStore';

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
  },
}));

jest.mock('../src/services/secureStorage', () => {
  let saltCounter = 0;
  return {
    MIN_PBKDF2_ITERATIONS: 100_000,
    SECURE_KEYS: {
      MODULE_PASSWORD: 'module_password',
      PIN_SALT: 'pin_salt',
    },
    secureStorage: {
      generateSaltSync: jest.fn(() => `salt-${++saltCounter}`),
      pbkdf2HashSync: jest.fn(
        (pin: string, salt: string, iterations: number) =>
          `kdf-${iterations}-${salt}-${pin}`,
      ),
      setSecret: jest.fn(async () => true),
      getSecret: jest.fn(async () => null),
      deleteSecret: jest.fn(async () => true),
    },
  };
});

import { secureStorage } from '../src/services/secureStorage';

const store = useSecurityStore;
const settings = useSettingsStore;

describe('segurança local: PIN com KDF/salt e lockout progressivo', () => {
  beforeEach(() => {
    store.getState().resetSecurity();
    settings.getState().resetSettings();
    jest.clearAllMocks();
  });

  it('deriva PIN com PBKDF2 e salt único', () => {
    store.getState().setPin('123456');
    const hash = store.getState().pinHash!;
    expect(hash).toContain('pbkdf2$100000$');
    expect(store.getState().unlock('123456')).toBe(true);
    expect(store.getState().unlock('654321')).toBe(false);
  });

  it('bloqueia após 3 tentativas e aplica espera crescente', () => {
    store.getState().setPin('123456');
    for (let i = 0; i < MAX_PIN_ATTEMPTS; i += 1) {
      expect(store.getState().unlock('000000')).toBe(false);
    }
    const firstUntil = store.getState().lockedUntil!;
    expect(firstUntil - Date.now()).toBeGreaterThan(PIN_LOCKOUT_BASE_MS - 1000);
    expect(store.getState().unlock('123456')).toBe(false); // ainda bloqueado

    // Expira a espera e repete: próxima espera deve ser o dobro.
    store.setState({ lockedUntil: Date.now() - 1 });
    store.getState().clearExpiredLockout();
    for (let i = 0; i < MAX_PIN_ATTEMPTS; i += 1) {
      expect(store.getState().unlock('000000')).toBe(false);
    }
    expect(store.getState().lockoutCount).toBe(2);
    expect(store.getState().lockedUntil! - Date.now()).toBeGreaterThan(
      PIN_LOCKOUT_BASE_MS * 2 - 1000,
    );
  });

  it('migra hash FNV-1a legado para PBKDF2 sem perder acesso', () => {
    store.setState({ pinHash: hashPin('220219'), lockedUntil: null });
    expect(store.getState().unlock('220219')).toBe(true);
    expect(store.getState().pinHash).toContain('pbkdf2$100000$');
    expect(store.getState().unlock('220219')).toBe(true);
  });

  it('changePin respeita lockout e não altera PIN com bloqueio ativo', () => {
    store.getState().setPin('123456');
    for (let i = 0; i < MAX_PIN_ATTEMPTS; i += 1) {
      store.getState().unlock('000000');
    }
    expect(store.getState().changePin('123456', '999999')).toBe(false);
    expect(store.getState().unlock('123456')).toBe(false);

    store.setState({ lockedUntil: Date.now() - 1 });
    store.getState().clearExpiredLockout();
    expect(store.getState().changePin('123456', '999999')).toBe(true);
    expect(store.getState().unlock('999999')).toBe(true);
  });

  it('senha do módulo usa armazenamento seguro e não fica no persist', async () => {
    await settings.getState().setModulePassword('135790');
    expect(secureStorage.setSecret).toHaveBeenCalledWith(
      'module_password',
      '135790',
    );
    expect(settings.getState().modulePassword).toBe('135790');
    const persisted = JSON.parse(
      (await require('@react-native-async-storage/async-storage').default.getItem(
        'speedbike.settings',
      )) ?? '{}',
    );
    expect(persisted.state?.modulePassword).toBeUndefined();

    await settings.getState().setModulePassword(null);
    expect(secureStorage.deleteSecret).toHaveBeenCalledWith('module_password');
    expect(settings.getState().modulePassword).toBeNull();
  });

  it('migra modulePassword legado em texto puro do AsyncStorage para o AndroidKeyStore', async () => {
    const asyncStorage =
      require('@react-native-async-storage/async-storage').default;
    const legacyPayload = JSON.stringify({
      state: {
        modulePassword: '987654',
        popsEnabled: true,
      },
      version: 0,
    });
    (asyncStorage.getItem as jest.Mock).mockResolvedValueOnce(legacyPayload);
    (secureStorage.getSecret as jest.Mock).mockResolvedValueOnce(null);
    (secureStorage.setSecret as jest.Mock).mockResolvedValueOnce(true);

    const loaded = await settings.getState().loadModulePassword();

    expect(loaded).toBe('987654');
    expect(settings.getState().modulePassword).toBe('987654');
    expect(secureStorage.setSecret).toHaveBeenCalledWith(
      'module_password',
      '987654',
    );
    const savedCall = (asyncStorage.setItem as jest.Mock).mock.calls.find(
      (call: [string, string]) => call[0] === 'speedbike.settings',
    );
    expect(savedCall).toBeDefined();
    expect(JSON.parse(savedCall[1]).state.modulePassword).toBeUndefined();
    expect(JSON.parse(savedCall[1]).state.popsEnabled).toBe(true);
  });

  it('respeita o número de iterações salvo no hash PBKDF2 ao validar o PIN', () => {
    store.setState({
      pinHash: 'pbkdf2$250000$salt-custom$kdf-250000-salt-custom-123456',
      lockedUntil: null,
    });
    expect(store.getState().unlock('123456')).toBe(true);
    expect(secureStorage.pbkdf2HashSync).toHaveBeenCalledWith(
      '123456',
      'salt-custom',
      250000,
    );
  });
});
