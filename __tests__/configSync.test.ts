import { emergencyDisableTwoStep } from '../src/features/config/useModuleConfigSync';
import { bleService } from '../src/services/ble';
import type { ModuleConfig } from '../src/services/ble';

jest.mock('../src/services/ble', () => ({
  bleService: {
    isConnected: jest.fn(),
    readModuleConfig: jest.fn(),
    writeModuleConfig: jest.fn(),
    onConnectionChange: jest.fn(() => jest.fn()),
  },
}));

jest.mock('../src/store/useSettingsStore', () => ({
  useSettingsStore: {
    setState: jest.fn(),
    getState: jest.fn(() => ({})),
  },
}));

const configWithTwoStep: ModuleConfig = {
  rpmLimited: false,
  rpmLimit: 12000,
  shiftLightEnabled: false,
  shiftLightRpm: 7500,
  popsEnabled: true,
  twoStepEnabled: true,
  twoStepIgnitionCut: 44,
  twoStepFuelCut: 0,
  twoStepShotInterval: 80,
  twoStepRpm: 8400,
};

const ble = bleService as jest.Mocked<typeof bleService>;

describe('emergencyDisableTwoStep', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    ble.isConnected.mockReturnValue(true);
  });

  it('grava twoStepEnabled=false e confirma por releitura', async () => {
    ble.readModuleConfig
      .mockResolvedValueOnce(configWithTwoStep)
      .mockResolvedValueOnce({ ...configWithTwoStep, twoStepEnabled: false });
    ble.writeModuleConfig.mockResolvedValue(true);

    await expect(emergencyDisableTwoStep()).resolves.toBe(true);
    expect(ble.writeModuleConfig).toHaveBeenCalledWith({
      ...configWithTwoStep,
      twoStepEnabled: false,
    });
    expect(ble.readModuleConfig).toHaveBeenCalledTimes(2);
  });

  it('retorna false quando a releitura ainda mostra Two Step ligado', async () => {
    ble.readModuleConfig.mockResolvedValue(configWithTwoStep);
    ble.writeModuleConfig.mockResolvedValue(true);

    await expect(emergencyDisableTwoStep()).resolves.toBe(false);
  });

  it('não tenta gravar quando o módulo está desconectado', async () => {
    ble.isConnected.mockReturnValue(false);
    await expect(emergencyDisableTwoStep()).resolves.toBe(false);
    expect(ble.writeModuleConfig).not.toHaveBeenCalled();
  });
});
