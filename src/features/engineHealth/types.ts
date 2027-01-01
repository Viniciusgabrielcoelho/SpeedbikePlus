/** Tipos da função 3 (Saúde do Motor). App-only, sem dependência de BLE. */

import type { ActiveAlert } from '../../store/useAlertsStore';

export type { EngineHealthEvaluatorState } from './evaluate';

export type HealthLevel = 'ok' | 'warning' | 'danger';

/** Canais de alerta de motor; suspeita de sensor NÃO é canal de motor. */
export type EngineChannel =
  | 'temperature'
  | 'duty'
  | 'batteryLow'
  | 'batteryOver';

export type EngineState = 'unknown' | 'off' | 'cranking' | 'starting' | 'running';

export type SensorSuspicionKind =
  | 'tpsOutOfRange'
  | 'tpsStuck'
  | 'tpsImplausibleJump'
  | 'tempImpossible'
  | 'voltageImpossible';

export interface EngineHealthEvent {
  id: string;
  channel: EngineChannel;
  /** Severidade de pico do episódio. */
  severity: 'warning' | 'danger';
  /** Relógio monotônico de início (ms), mesmo domínio de TelemetrySample.tMonoMs. */
  startMs: number;
  /** Relógio monotônico de fim (ms), null enquanto o episódio estiver aberto. */
  endMs: number | null;
  /** Duração em ms, null enquanto o episódio estiver aberto. */
  durationMs: number | null;
  /** Valor de pico na unidade do canal. */
  peak: number;
  unit: '%' | '°C' | 'V';
  activeMapId: number | null;
}

export interface SensorSuspicionEvent {
  id: string;
  kind: SensorSuspicionKind;
  startMs: number;
  endMs: number | null;
  durationMs: number | null;
  detail: string;
}

export interface EngineEventUpdate {
  peak: number;
  severity?: 'danger';
  activeMapId: number | null;
}

export interface SensorEventUpdate {
  detail: string;
}

export type EventDelta<T, P = Partial<T>> =
  | { type: 'open'; event: T }
  | { type: 'update'; id: string; patch: P }
  | { type: 'close'; id: string; endMs: number };

/** Candidato a alerta de motor, já com texto para useAlertsStore e Histórico. */
export interface EngineAlertCandidate {
  channel: EngineChannel;
  severity: 'warning' | 'danger';
  value: number;
  alert: ActiveAlert;
  historyTitle: string;
  historyDescription: string;
}

export interface EngineHealthSnapshot {
  tMonoMs: number;
  /** null quando RPM ou tempo de injeção não são confiáveis: exibido como `--`. */
  dutyCyclePct: number | null;
  rpm: number | null;
  tpsPct: number | null;
  engineTempC: number | null;
  batteryV: number | null;
  engineState: EngineState;
  levels: Record<EngineChannel, HealthLevel>;
  /** Suspeitas de sensor ativas, separadas de alertas de motor. */
  sensorKinds: SensorSuspicionKind[];
  activeMapId: number | null;
}
