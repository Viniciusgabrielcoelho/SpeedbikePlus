import type { DeviceInfo, Telemetry } from '../../types';
import type {
  ButtonConfig,
  MapFrame,
  MapKind,
  ModuleConfig,
  ModuleInformation,
} from './protocol';

export type ConnectionListener = (
  connected: boolean,
  device: DeviceInfo | null,
) => void;

export type TelemetryListener = (telemetry: Telemetry) => void;

export type SpeedbikeCommandType = 'ping' | 'read' | 'write' | 'reset' | 'raw';

/**
 * Comando genérico usado pelas telas. Nas operações de protocolo o
 * transporte real usa os métodos tipados de `SpeedbikeBleService`.
 */
export interface SpeedbikeCommand {
  type: SpeedbikeCommandType;
  key?: string;
  value?: number | string;
  raw?: number[];
}

export interface SpeedbikeResponse {
  ok: boolean;
  message: string;
  data?: number[];
}

export interface SpeedbikeBleConfig {
  /** Prefixo do nome anunciado pelo módulo (comparação sem diferenciar maiúsculas). */
  deviceNamePrefix?: string;
  serviceUUID?: string;
  writeCharacteristicUUID?: string;
  notifyCharacteristicUUID?: string;
  scanTimeoutMs?: number;
  /** Tempo máximo de espera por resposta do módulo. */
  requestTimeoutMs?: number;
}

/** Resultado de uma leitura de mapa do módulo. */
export interface ModuleMapRead extends MapFrame {
  kind: MapKind;
  index: number;
}

/**
 * Contrato único usado pela UI, pelo transporte BLE real e pelo simulador.
 *
 * O protocolo do módulo foi capturado do app oficial (docs/PROTOCOL.md):
 * - operações gerais (informações, configurações, mapas, senha);
 * - stream contínuo de telemetria (TFAD) enquanto conectado.
 */
export interface SpeedbikeBleService {
  readonly transportName: string;
  scan(timeoutMs?: number): Promise<DeviceInfo[]>;
  connect(deviceId: string): Promise<DeviceInfo>;
  disconnect(): Promise<void>;
  sendCommand(command: SpeedbikeCommand): Promise<SpeedbikeResponse>;
  onTelemetry(listener: TelemetryListener): () => void;
  onConnectionChange(listener: ConnectionListener): () => void;
  isConnected(): boolean;
  /** true se algum frame de telemetria chegou há pouco (indica stream ativo). */
  hasRecentTelemetry(windowMs?: number): boolean;
  /** Zera a marca de telemetria recente no início de uma nova conexão. */
  clearRecentTelemetry?(): void;
  /** Cancela requisições ainda não iniciadas na fila interna (sem interromper o frame em voo). */
  clearPendingRequests?(): void;

  /** Informações do módulo (modelo, firmware, hardware, série). */
  getModuleInfo(): Promise<ModuleInformation | null>;
  /** Lê as configurações gerais (RPM, shiftlight, pops, two step). */
  readModuleConfig(): Promise<ModuleConfig | null>;
  /** Grava as configurações gerais no módulo. */
  writeModuleConfig(config: ModuleConfig): Promise<boolean>;
  /** Lê um segmento do mapa de injeção ou ignição. */
  readMap(kind: MapKind, index: number): Promise<ModuleMapRead | null>;
  /** Grava células do mapa (com viés de +100 aplicado pelo protocolo). */
  writeMap(kind: MapKind, currentMap: number, values: number[]): Promise<boolean>;
  /** Autentica no módulo com a senha de 4+ dígitos. */
  authenticate(password: string): Promise<boolean>;
  /** Verifica se o módulo exige senha. */
  checkPasswordRequired(): Promise<boolean>;
  /** Troca o mapa ativo no módulo (0=original, 1=mapa 1, 2=mapa 2). */
  switchMap(mapIndex: number): Promise<boolean>;
  /** Lê a configuração do botão físico. */
  readButtonConfig(): Promise<ButtonConfig | null>;
  /** Reinicia o módulo. */
  resetModule(): Promise<boolean>;
}
