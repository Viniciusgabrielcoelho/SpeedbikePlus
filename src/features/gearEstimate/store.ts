/**
 * Store persistente versionado de Marcha Estimada (app-only).
 * Uma chave por modulo/moto, validacao e migracao ao carregar, sem escrita BLE.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  finiteInRange,
  PERSISTENCE_KEYS,
  PERSISTENCE_VERSIONS,
  type TelemetrySample,
} from '../telemetry/contract';
import {
  addLearningSample,
  applySuggestedRatios,
  captureManualRatio,
  deriveSuggestedRatios,
  MAX_LEARNING_SAMPLES,
  setGearCount as filterGearCount,
  setManualRatio,
} from './calibration';
import {
  createEvaluatorState,
  createStabilityTracker,
  DEFAULT_GEAR_COUNT,
  DEFAULT_SHIFT_RPM,
  evaluateGearSample,
  MAX_GEAR_COUNT,
  MAX_RATIO,
  MIN_RATIO,
  RATIO_TOLERANCE,
  recordMaxSpeed,
  validateRatioOrder,
} from './evaluator';
import type {
  GearEstimatePersisted,
  GearEstimateView,
  GearEvaluatorState,
  GearRatioEntry,
  MaxSpeedRecord,
  StabilityTracker,
} from './types';

export interface KeyValueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

/** Intervalo minimo entre notificacoes de UI (evita setState por frame). */
export const UI_NOTIFY_INTERVAL_MS = 250;

const defaultStorage: KeyValueStorage = AsyncStorage;

export function normalizeModuleId(moduleId: string): string {
  const cleaned = (moduleId ?? '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
  return cleaned.slice(0, 64) || 'default';
}

/** Chave versionada por modulo/moto, derivada de PERSISTENCE_KEYS.gearEstimate. */
export function storageKeyForModule(moduleId: string): string {
  return `${PERSISTENCE_KEYS.gearEstimate}:${normalizeModuleId(moduleId)}`;
}

export function createDefaultPersisted(moduleId = 'default'): GearEstimatePersisted {
  return {
    version: PERSISTENCE_VERSIONS.gearEstimate,
    moduleId: normalizeModuleId(moduleId),
    savedAtMs: 0,
    gearCount: DEFAULT_GEAR_COUNT,
    defaultShiftRpm: DEFAULT_SHIFT_RPM,
    shiftRpmByGear: {},
    ratios: [],
    maxSpeedByGear: {},
    learningSamples: [],
  };
}

export interface LoadResult {
  state: GearEstimatePersisted;
  migrated: boolean;
  reason: string | null;
}

function readIntGear(value: unknown): number | null {
  return typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= MAX_GEAR_COUNT
    ? value
    : null;
}

function readRatios(raw: unknown): GearRatioEntry[] | null {
  if (!Array.isArray(raw)) {
    return null;
  }
  const entries: GearRatioEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') {
      return null;
    }
    const obj = item as Record<string, unknown>;
    const gear = readIntGear(obj.gear);
    const ratio = finiteInRange(obj.ratio as number, MIN_RATIO, MAX_RATIO);
    if (gear === null || ratio === null) {
      return null;
    }
    if (obj.source !== 'manual' && obj.source !== 'learned') {
      return null;
    }
    const capturedAtMs =
      typeof obj.capturedAtMs === 'number' && Number.isFinite(obj.capturedAtMs)
        ? obj.capturedAtMs
        : null;
    entries.push({ gear, ratio, source: obj.source, capturedAtMs });
  }
  if (!validateRatioOrder(entries).valid) {
    return null;
  }
  return entries.sort((a, b) => a.gear - b.gear);
}

function readMaxSpeeds(raw: unknown): Record<number, MaxSpeedRecord> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const out: Record<number, MaxSpeedRecord> = {};
  for (const [key, item] of Object.entries(raw as Record<string, unknown>)) {
    const gear = readIntGear(Number(key));
    if (gear === null || !item || typeof item !== 'object') {
      return null;
    }
    const obj = item as Record<string, unknown>;
    const speedKmh = finiteInRange(obj.speedKmh as number, 0, 600);
    const recordedAtMs = obj.recordedAtMs;
    const gpsAccuracyM = finiteInRange(obj.gpsAccuracyM as number, 0, 10_000);
    if (
      speedKmh === null ||
      speedKmh <= 0 ||
      typeof recordedAtMs !== 'number' ||
      !Number.isFinite(recordedAtMs) ||
      gpsAccuracyM === null
    ) {
      return null;
    }
    out[gear] = { gear, speedKmh, recordedAtMs, gpsAccuracyM };
  }
  return out;
}

function readShiftLimits(raw: unknown): Record<number, number> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const out: Record<number, number> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const gear = readIntGear(Number(key));
    const rpm = finiteInRange(value as number, 1000, 30_000);
    if (gear === null || rpm === null) {
      return null;
    }
    out[gear] = rpm;
  }
  return out;
}

/**
 * Valida e migra o registro persistido.
 * v0 (sem `version`) e migrado para v1; versao futura ou payload corrompido
 * volta ao estado limpo com motivo explicito, sem lancar excecao.
 */
export function migrateAndValidatePersisted(
  raw: unknown,
  moduleId = 'default',
): LoadResult {
  const base = createDefaultPersisted(moduleId);
  if (raw === null || raw === undefined) {
    return { state: base, migrated: false, reason: null };
  }
  let parsed: unknown = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw) as unknown;
    } catch {
      return {
        state: base,
        migrated: false,
        reason: 'JSON persistido corrompido; estado reiniciado.',
      };
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      state: base,
      migrated: false,
      reason: 'Registro persistido invalido; estado reiniciado.',
    };
  }
  const obj = parsed as Record<string, unknown>;
  const currentVersion = PERSISTENCE_VERSIONS.gearEstimate;
  let migrated = false;
  if (typeof obj.version !== 'number' || !Number.isInteger(obj.version)) {
    migrated = true;
  } else if (obj.version > currentVersion) {
    return {
      state: base,
      migrated: false,
      reason: `Versao persistida ${String(obj.version)} posterior a ${currentVersion}; estado reiniciado.`,
    };
  } else if (obj.version < currentVersion) {
    migrated = true;
  }

  const ratios = readRatios(obj.ratios ?? []);
  const maxSpeedByGear = readMaxSpeeds(obj.maxSpeedByGear ?? {});
  const shiftRpmByGear = readShiftLimits(obj.shiftRpmByGear ?? {});
  if (ratios === null || maxSpeedByGear === null || shiftRpmByGear === null) {
    return {
      state: base,
      migrated: false,
      reason: 'Campos persistidos invalidos ou ordem de ratios quebrada; estado reiniciado.',
    };
  }
  const gearCount = readIntGear(obj.gearCount) ?? DEFAULT_GEAR_COUNT;
  const defaultShiftRpm =
    finiteInRange(obj.defaultShiftRpm as number, 1000, 30_000) ?? DEFAULT_SHIFT_RPM;
  const learningSamples = Array.isArray(obj.learningSamples)
    ? obj.learningSamples
        .filter(value => finiteInRange(value as number, MIN_RATIO, MAX_RATIO) !== null)
        .slice(-MAX_LEARNING_SAMPLES)
        .map(value => value as number)
    : [];
  const savedAtMs =
    typeof obj.savedAtMs === 'number' && Number.isFinite(obj.savedAtMs)
      ? obj.savedAtMs
      : 0;

  return {
    state: {
      version: currentVersion,
      moduleId: normalizeModuleId(moduleId),
      savedAtMs,
      gearCount,
      defaultShiftRpm,
      shiftRpmByGear,
      ratios: ratios.filter(item => item.gear <= gearCount),
      maxSpeedByGear,
      learningSamples,
    },
    migrated,
    reason: migrated
      ? `Registro migrado da versao ${String(obj.version ?? 0)} para ${currentVersion}.`
      : null,
  };
}

export interface StoreActionResult {
  ok: boolean;
  reason: string | null;
}

/** Store observavel; a UI assina via `useSyncExternalStore`. */
export class GearEstimateStore {
  private state: GearEstimatePersisted;
  private evaluatorState: GearEvaluatorState = createEvaluatorState();
  private tracker: StabilityTracker = createStabilityTracker();
  private lastEval: Pick<
    GearEstimateView,
    'gear' | 'gearDisplay' | 'confidence' | 'shiftLight' | 'rejectionReason'
  > = {
    gear: null,
    gearDisplay: '--',
    confidence: 'unknown',
    shiftLight: null,
    rejectionReason: null,
  };
  private viewCache: GearEstimateView | null = null;
  private listeners = new Set<() => void>();
  private lastNotifyMs = -Infinity;
  private loadReason: string | null = null;

  readonly storage: KeyValueStorage;

  constructor(
    public moduleId = 'default',
    storage: KeyValueStorage = defaultStorage,
  ) {
    this.moduleId = normalizeModuleId(moduleId);
    this.storage = storage;
    this.state = createDefaultPersisted(this.moduleId);
  }

  private key(): string {
    return storageKeyForModule(this.moduleId);
  }

  private resetEvaluator(): void {
    this.evaluatorState = createEvaluatorState();
    this.tracker = createStabilityTracker();
    this.lastEval = {
      gear: null,
      gearDisplay: '--',
      confidence: 'unknown',
      shiftLight: null,
      rejectionReason: null,
    };
    this.viewCache = null;
  }

  getPersistedState(): GearEstimatePersisted {
    return this.state;
  }

  getLoadReason(): string | null {
    return this.loadReason;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Referencia estavel ate o proximo cambio de estado (contrato useSyncExternalStore). */
  getSnapshot = (): GearEstimateView => {
    if (!this.viewCache) {
      this.viewCache = this.buildView();
    }
    return this.viewCache;
  };

  private buildView(): GearEstimateView {
    const suggestions = this.getSuggestions();
    return {
      moduleId: this.moduleId,
      ...this.lastEval,
      maxSpeedByGear: { ...this.state.maxSpeedByGear },
      ratios: [...this.state.ratios],
      suggestedRatios: suggestions.ok ? suggestions.suggestions : [],
      gearCount: this.state.gearCount,
      defaultShiftRpm: this.state.defaultShiftRpm,
      shiftRpmByGear: { ...this.state.shiftRpmByGear },
      learningSampleCount: this.state.learningSamples.length,
      rejectionReason:
        this.loadReason ?? this.lastEval.rejectionReason ?? suggestions.reason,
    };
  }

  private notify(force: boolean, nowMs = Date.now()): boolean {
    if (this.listeners.size === 0) {
      this.viewCache = null;
      return false;
    }
    if (!force && nowMs - this.lastNotifyMs < UI_NOTIFY_INTERVAL_MS) {
      return false;
    }
    this.lastNotifyMs = nowMs;
    this.viewCache = this.buildView();
    for (const listener of this.listeners) {
      listener();
    }
    return true;
  }

  async load(): Promise<LoadResult> {
    try {
      const raw = await this.storage.getItem(this.key());
      const result = migrateAndValidatePersisted(raw, this.moduleId);
      this.state = result.state;
      this.loadReason = result.reason;
      this.resetEvaluator();
      if (result.migrated) {
        await this.persist();
      }
      this.notify(true);
      return result;
    } catch (error) {
      this.loadReason = `Falha ao carregar persistencia: ${String(error)}`;
      this.notify(true);
      return {
        state: this.state,
        migrated: false,
        reason: this.loadReason,
      };
    }
  }

  async persist(): Promise<boolean> {
    try {
      const next: GearEstimatePersisted = {
        ...this.state,
        version: PERSISTENCE_VERSIONS.gearEstimate,
        moduleId: this.moduleId,
        savedAtMs: Date.now(),
      };
      this.state = next;
      await this.storage.setItem(this.key(), JSON.stringify(next));
      return true;
    } catch {
      this.loadReason = 'Falha ao gravar persistencia de marcha estimada.';
      this.notify(true);
      return false;
    }
  }

  async clear(): Promise<void> {
    try {
      await this.storage.removeItem(this.key());
    } catch {
      // Sem persistencia disponivel: mantem o estado em memoria.
    }
    this.state = createDefaultPersisted(this.moduleId);
    this.resetEvaluator();
    this.loadReason = null;
    this.notify(true);
  }

  async setModuleId(moduleId: string): Promise<void> {
    const next = normalizeModuleId(moduleId);
    if (next === this.moduleId) {
      return;
    }
    await this.persist();
    this.moduleId = next;
    this.state = createDefaultPersisted(next);
    this.resetEvaluator();
    this.loadReason = null;
    await this.load();
  }

  getSuggestions() {
    return deriveSuggestedRatios(
      this.state.learningSamples,
      this.state.gearCount,
      RATIO_TOLERANCE,
      Date.now(),
    );
  }

  /**
   * Ingere uma amostra do fluxo unico. Nao dispara setState por frame:
   * notificacoes de UI sao limitadas a `UI_NOTIFY_INTERVAL_MS`.
   */
  ingestSample(sample: TelemetrySample, wallClockMs = Date.now()): boolean {
    const evaluation = evaluateGearSample(
      sample,
      {
        ratios: this.state.ratios,
        shiftRpmByGear: this.state.shiftRpmByGear,
        defaultShiftRpm: this.state.defaultShiftRpm,
      },
      this.evaluatorState,
    );
    this.evaluatorState = evaluation.state;

    const nextMaxSpeeds = recordMaxSpeed(
      this.state.maxSpeedByGear,
      evaluation.gear,
      evaluation.confidence,
      sample,
      wallClockMs,
    );
    if (nextMaxSpeeds !== this.state.maxSpeedByGear) {
      this.state = { ...this.state, maxSpeedByGear: nextMaxSpeeds };
      this.persist().catch(() => undefined);
    }

    const learning = addLearningSample(
      sample,
      this.tracker,
      this.state.learningSamples,
      wallClockMs,
    );
    this.tracker = learning.tracker;
    if (learning.added) {
      this.state = { ...this.state, learningSamples: learning.samples };
      this.persist().catch(() => undefined);
    }

    this.lastEval = {
      gear: evaluation.gear,
      gearDisplay: evaluation.gearDisplay,
      confidence: evaluation.confidence,
      shiftLight: evaluation.shiftLight,
      rejectionReason: evaluation.rejectionReason,
    };
    this.viewCache = null;
    return this.notify(false, wallClockMs);
  }

  /** Captura manual de uma marcha a partir da ultima amostra valida do fluxo. */
  async captureManualGear(
    gear: number,
    sample: TelemetrySample | null,
    wallClockMs = Date.now(),
  ): Promise<StoreActionResult> {
    if (!sample) {
      return { ok: false, reason: 'Aguardando amostra de telemetria para calibrar.' };
    }
    const captured = captureManualRatio(
      sample,
      gear,
      this.tracker,
      wallClockMs,
    );
    if (!captured.ok || !captured.entry) {
      return { ok: false, reason: captured.reason };
    }
    const result = setManualRatio(this.state.ratios, captured.entry);
    if (!result.ok) {
      return { ok: false, reason: result.reason };
    }
    this.state = { ...this.state, ratios: result.ratios };
    await this.persist();
    this.notify(true);
    return { ok: true, reason: null };
  }

  async confirmSuggestions(): Promise<StoreActionResult> {
    const suggestions = this.getSuggestions();
    if (!suggestions.ok) {
      return { ok: false, reason: suggestions.reason };
    }
    const result = applySuggestedRatios(
      this.state.ratios,
      suggestions.suggestions,
      true,
    );
    if (!result.ok) {
      return { ok: false, reason: result.reason };
    }
    this.state = { ...this.state, ratios: result.ratios };
    await this.persist();
    this.notify(true);
    return { ok: true, reason: null };
  }

  async changeGearCount(gearCount: number): Promise<StoreActionResult> {
    const result = filterGearCount(this.state.ratios, gearCount);
    if (!result.ok) {
      return { ok: false, reason: result.reason };
    }
    const maxSpeedByGear: Record<number, MaxSpeedRecord> = {};
    for (const [gearKey, record] of Object.entries(this.state.maxSpeedByGear)) {
      const gear = Number(gearKey);
      if (gear <= gearCount) {
        maxSpeedByGear[gear] = record;
      }
    }
    const shiftRpmByGear: Record<number, number> = {};
    for (const [gearKey, rpm] of Object.entries(this.state.shiftRpmByGear)) {
      const gear = Number(gearKey);
      if (gear <= gearCount) {
        shiftRpmByGear[gear] = rpm;
      }
    }
    this.state = {
      ...this.state,
      gearCount,
      ratios: result.ratios,
      maxSpeedByGear,
      shiftRpmByGear,
    };
    this.resetEvaluator();
    await this.persist();
    this.notify(true);
    return { ok: true, reason: null };
  }

  async setShiftLimit(gear: number, rpm: number): Promise<StoreActionResult> {
    if (
      !Number.isInteger(gear) ||
      gear < 1 ||
      gear > this.state.gearCount ||
      finiteInRange(rpm, 1000, 30_000) === null
    ) {
      return {
        ok: false,
        reason: `Limite de troca invalido para marcha ${String(gear)} (1000..30000 RPM).`,
      };
    }
    this.state = {
      ...this.state,
      shiftRpmByGear: { ...this.state.shiftRpmByGear, [gear]: rpm },
    };
    await this.persist();
    this.notify(true);
    return { ok: true, reason: null };
  }

  async setDefaultShiftRpm(rpm: number): Promise<StoreActionResult> {
    if (finiteInRange(rpm, 1000, 30_000) === null) {
      return { ok: false, reason: 'Limite global de troca deve ficar entre 1000 e 30000 RPM.' };
    }
    this.state = { ...this.state, defaultShiftRpm: rpm };
    await this.persist();
    this.notify(true);
    return { ok: true, reason: null };
  }

  async clearMaxSpeeds(): Promise<void> {
    this.state = { ...this.state, maxSpeedByGear: {} };
    await this.persist();
    this.notify(true);
  }

  /** Apaga calibracao e aprendizado para reaprender do zero neste modulo. */
  async clearAndRelearn(): Promise<void> {
    this.state = {
      ...this.state,
      ratios: [],
      maxSpeedByGear: {},
      learningSamples: [],
    };
    this.resetEvaluator();
    this.loadReason = null;
    await this.persist();
    this.notify(true);
  }
}

export const defaultGearEstimateStore = new GearEstimateStore('default');

/** Formata data/hora local da marca de velocidade maxima. */
export function formatMaxSpeedTime(recordedAtMs: number): string {
  if (!Number.isFinite(recordedAtMs)) {
    return '--';
  }
  try {
    return new Date(recordedAtMs).toLocaleString('pt-BR');
  } catch {
    return '--';
  }
}
