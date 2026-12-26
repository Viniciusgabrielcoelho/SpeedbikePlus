/**
 * Dados e rotinas simuladas do módulo SpeedBike.
 * O protocolo BLE real ainda não foi capturado; tudo aqui é mock de UI.
 */

export const moduleStatusMock = {
  motorcycleBattery: 12.4,
  moduleBattery: 86,
  hardwareRevision: 'HW rev. B',
  serial: 'SB-2026-0421',
} as const;

/** Versão mais recente publicada (simulação). */
export const LATEST_FIRMWARE_VERSION = '1.5.0';

export interface FirmwareRelease {
  version: string;
  sizeMb: number;
  notes: string[];
}

export const officialFirmwareRelease: FirmwareRelease = {
  version: LATEST_FIRMWARE_VERSION,
  sizeMb: 0.8,
  notes: [
    'Melhoria na estabilidade da conexão Bluetooth.',
    'Novo modo de proteção contra corte de ignição indevido.',
    'Ajustes no envio da telemetria de RPM e temperatura.',
    'Correções gerais de desempenho e consumo.',
  ],
};

export interface CustomFirmwareFile {
  id: string;
  name: string;
  description: string;
  /** Arquivos inválidos terminam no erro de atualização (simulação). */
  valid: boolean;
}

export const customFirmwareFiles: CustomFirmwareFile[] = [
  {
    id: 'race',
    name: 'speedbike_race_v2.bin',
    description: 'Curva de corrida · 812 KB',
    valid: true,
  },
  {
    id: 'eco',
    name: 'speedbike_eco_v2.bin',
    description: 'Curva econômica · 798 KB',
    valid: true,
  },
  {
    id: 'corrupt',
    name: 'speedbike_fw_corrompido.bin',
    description: 'Arquivo incompatível · 640 KB',
    valid: false,
  },
];

export function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/** Simula o progresso (0..1) de uma operação longa do módulo. */
export function simulateProgress(
  durationMs: number,
  onProgress: (progress: number) => void,
): Promise<void> {
  return new Promise(resolve => {
    const startedAt = Date.now();
    const timer = setInterval(() => {
      const progress = Math.min(1, (Date.now() - startedAt) / durationMs);
      onProgress(progress);
      if (progress >= 1) {
        clearInterval(timer);
        resolve();
      }
    }, 120);
  });
}

/** Atualização de firmware simulada. Retorna false quando o arquivo é inválido. */
export async function simulateFirmwareUpdate(
  valid: boolean,
  onProgress: (progress: number) => void,
): Promise<boolean> {
  await delay(600);
  await simulateProgress(2800, onProgress);
  return valid;
}

/** Reset do módulo simulado (falha ocasional para exercitar o estado de erro). */
export async function simulateModuleReset(
  onProgress: (progress: number) => void,
): Promise<boolean> {
  await delay(400);
  await simulateProgress(2200, onProgress);
  return Math.random() > 0.2;
}

/** Apagamento dos dados do módulo (sempre conclui após a confirmação). */
export async function simulateEraseData(
  onProgress: (progress: number) => void,
): Promise<void> {
  await delay(400);
  await simulateProgress(2400, onProgress);
}
