/**
 * Tipos de domínio do Speedbike+.
 * O protocolo real do módulo de injeção ainda não é conhecido; os tipos
 * abaixo descrevem o que o app precisa exibir e armazenar.
 */

export interface Motorcycle {
  id: string;
  brand: string;
  model: string;
  year: number;
  plate?: string;
  /** Número de série do módulo instalado, quando houver. */
  moduleSerial?: string;
  createdAt: string;
}

export interface DeviceInfo {
  id: string;
  name: string;
  rssi?: number;
  firmwareVersion?: string;
  connected?: boolean;
}

/** Faixa de RPM x valores (mapa de injeção: RPM x carga/TPS). */
export interface InjectionMap {
  id: string;
  name: string;
  description?: string;
  rpmBands: number[];
  loadBands: number[];
  /** values[rpmIndex][loadIndex] = tempo de injeção em ms. */
  values: number[][];
  locked: boolean;
  isPrivate: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Faixa de RPM x avanço de ignição (em graus). */
export interface IgnitionMap {
  id: string;
  name: string;
  rpmBands: number[];
  advance: number[];
  createdAt: string;
  updatedAt: string;
}

export interface TwoStepSettings {
  enabled: boolean;
  rpm: number;
}

export interface ModuleSettings {
  rpmMax: number;
  twoStep: TwoStepSettings;
  ignitionInverted: boolean;
  lambdaOff: boolean;
  gearShiftRpm: number;
}

export interface SecurityState {
  /** Hash simples do PIN de 6 dígitos (não é criptografia forte). */
  pinHash: string | null;
  locked: boolean;
}

export type HistoryEntryType =
  | 'connection'
  | 'command'
  | 'map'
  | 'security'
  | 'maintenance';

export interface HistoryEntry {
  id: string;
  type: HistoryEntryType;
  title: string;
  description?: string;
  timestamp: string;
  deviceId?: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

/** Telemetria recebida do módulo (ou do simulador). */
export interface Telemetry {
  rpm: number;
  speed: number;
  temperature: number;
  battery: number;
  timestamp: number;
  /** Campos extras recebidos do módulo real (TFAD). */
  tps?: number;
  rawTps?: number;
  probe?: number;
  injection?: number;
  injectionCorrection?: number;
  shiftlight?: number;
  mapIndex?: number;
  indexTps?: number;
  indexRpm?: number;
}
