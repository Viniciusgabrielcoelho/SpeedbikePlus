import { useEffect, useRef } from 'react';
import { bleService } from '../../services/ble';
import type { ModuleConfig } from '../../services/ble';
import { useSettingsStore } from '../../store/useSettingsStore';
import { useSyncStatusStore } from '../../store/useSyncStatusStore';

const OPERATION_TIMEOUT_MS = 2500;
const EMERGENCY_DEADLINE_MS = 6000;
const DEBOUNCE_MS = 600;

type TaskPriority = 'normal' | 'emergency';

interface TaskContext {
  generation: number;
  deviceId: string | null;
  remainingMs: () => number;
}

interface PendingTask {
  generation: number;
  priority: TaskPriority;
  context: TaskContext;
  run: (ctx: TaskContext) => Promise<void>;
  onDiscard: () => void;
}

interface EnqueuedTask {
  done: Promise<void>;
  cancel: () => void;
}

class SyncError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'SyncError';
  }
}

/** Geração da sessão BLE atual; incrementa a cada conexão ou desconexão. */
let sessionGeneration = 0;
/** deviceId capturado no evento de conexão da geração atual. */
let sessionDeviceId: string | null = null;
/** Só uma leitura válida na geração atual autoriza gravar config completa. */
let hasValidSessionRead = false;
/** Última configuração confirmada pelo módulo na geração atual (null = desconhecida). */
let lastModuleConfig: ModuleConfig | null = null;
/** Timer de debounce pendente, cancelado por desconexão ou emergência. */
let pendingSyncTimer: ReturnType<typeof setTimeout> | null = null;
/** Fila serial com prioridade: emergência entra na frente das tarefas não iniciadas. */
const pendingTasks: PendingTask[] = [];
let draining = false;

function recordSyncError(code: string, error: unknown): void {
  const detail = error instanceof Error ? error.message : String(error);
  const previous = useSyncStatusStore.getState().lastError;
  // Não sobrescreve a causa específica (ex.: CONFIG_READ_NULL) com o bloqueio
  // genérico de escrita gerado em seguida.
  if (
    code === 'CONFIG_READ_REQUIRED' &&
    previous &&
    /\[CONFIG_READ_(NULL|TIMEOUT)\]|\[CONFIG_WRITE_(NACK|TIMEOUT)\]/.test(previous)
  ) {
    console.warn(`[configSync][${code}]`, error);
    return;
  }
  useSyncStatusStore.getState().setError(`[${code}] ${detail}`);
  console.warn(`[configSync][${code}]`, error);
}

function timed<T>(
  promise: Promise<T>,
  timeoutMs: number,
  code: string,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return new Promise<T>((resolve, reject) => {
    timer = setTimeout(
      () =>
        reject(new SyncError(code, `timeout após ${Math.round(timeoutMs)}ms`)),
      Math.max(1, timeoutMs),
    );
    promise.then(
      value => {
        if (timer) clearTimeout(timer);
        resolve(value);
      },
      error => {
        if (timer) clearTimeout(timer);
        reject(error);
      },
    );
  });
}

function enqueueConfigWrite(
  run: (ctx: TaskContext) => Promise<void>,
  priority: TaskPriority = 'normal',
  deadlineAt: number | null = null,
): EnqueuedTask {
  const generation = sessionGeneration;
  const deviceId = sessionDeviceId;
  const context: TaskContext = {
    generation,
    deviceId,
    remainingMs: () =>
      deadlineAt === null
        ? OPERATION_TIMEOUT_MS
        : Math.max(1, deadlineAt - Date.now()),
  };
  let settled = false;
  let queued = true;
  let resolveDone!: () => void;
  const done = new Promise<void>(resolve => {
    resolveDone = resolve;
  });
  const finish = () => {
    if (settled) return;
    settled = true;
    queued = false;
    resolveDone();
  };
  const task: PendingTask = {
    generation,
    priority,
    context,
    onDiscard: finish,
    run: async ctx => {
      queued = false;
      if (ctx.generation !== sessionGeneration || ctx.deviceId !== sessionDeviceId) {
        finish();
        return;
      }
      try {
        await run(ctx);
      } catch (error) {
        const errorCode =
          error instanceof SyncError
            ? error.code
            : error instanceof Error &&
                'code' in error &&
                typeof (error as { code?: unknown }).code === 'string'
              ? `${priority === 'emergency' ? 'EMERGENCY_' : ''}${(error as { code: string }).code}`
              : priority === 'emergency'
                ? 'EMERGENCY_FAILED'
                : 'CONFIG_SYNC_FAILED';
        recordSyncError(errorCode, error);
      } finally {
        finish();
      }
    },
  };
  if (priority === 'emergency') {
    const firstEmergency = pendingTasks.findIndex(t => t.priority === 'emergency');
    pendingTasks.splice(firstEmergency < 0 ? 0 : firstEmergency, 0, task);
  } else {
    pendingTasks.push(task);
  }
  void drain();
  return {
    done,
    cancel: () => {
      if (!queued) return;
      const index = pendingTasks.indexOf(task);
      if (index >= 0) {
        pendingTasks.splice(index, 1);
        task.onDiscard();
      }
    },
  };
}

async function drain(): Promise<void> {
  if (draining) return;
  draining = true;
  try {
    while (pendingTasks.length > 0) {
      const task = pendingTasks.shift()!;
      if (task.generation !== sessionGeneration) {
        task.onDiscard();
        continue;
      }
      await task.run(task.context);
    }
  } finally {
    draining = false;
    if (pendingTasks.length > 0) {
      void drain();
    }
  }
}

function clearPendingDebounce(): void {
  if (pendingSyncTimer) {
    clearTimeout(pendingSyncTimer);
    pendingSyncTimer = null;
  }
}

function invalidateSession(deviceId: string | null): void {
  sessionGeneration += 1;
  sessionDeviceId = deviceId;
  hasValidSessionRead = false;
  lastModuleConfig = null;
  clearPendingDebounce();
  for (const task of pendingTasks.splice(0)) {
    task.onDiscard();
  }
  useSyncStatusStore.getState().reset();
}

function cancelPendingNonCriticalWrites(): void {
  clearPendingDebounce();
  for (let i = pendingTasks.length - 1; i >= 0; i--) {
    if (pendingTasks[i].priority === 'emergency') continue;
    const [task] = pendingTasks.splice(i, 1);
    task.onDiscard();
  }
}

function mirrorModuleConfig(config: ModuleConfig): void {
  lastModuleConfig = config;
  useSettingsStore.setState(state => ({
    rpmMaxEnabled: config.rpmLimited,
    gearShiftAlertEnabled: config.shiftLightEnabled,
    popsEnabled: config.popsEnabled,
    settings: {
      ...state.settings,
      rpmMax: config.rpmLimit,
      gearShiftRpm: config.shiftLightRpm,
      twoStep: {
        enabled: config.twoStepEnabled,
        rpm: config.twoStepRpm,
      },
    },
    twoStepExtras: {
      ignitionCut: config.twoStepIgnitionCut / 10,
      fuelCut: config.twoStepFuelCut / 10,
      shotInterval: config.twoStepShotInterval / 10,
    },
  }));
}

async function readSessionConfig(): Promise<boolean> {
  if (!bleService.isConnected()) {
    recordSyncError('DISCONNECTED', new Error('módulo desconectado'));
    return false;
  }
  const generation = sessionGeneration;
  useSyncStatusStore.getState().setSyncing();
  let ok = false;
  const task = enqueueConfigWrite(async ctx => {
    const config = await timed(
      bleService.readModuleConfig(),
      Math.min(OPERATION_TIMEOUT_MS, ctx.remainingMs()),
      'CONFIG_READ_TIMEOUT',
    );
    if (ctx.generation !== sessionGeneration || ctx.deviceId !== sessionDeviceId) {
      return;
    }
    if (!config) {
      hasValidSessionRead = false;
      lastModuleConfig = null;
      throw new SyncError('CONFIG_READ_NULL', 'leitura de configuração retornou null');
    }
    hasValidSessionRead = true;
    mirrorModuleConfig(config);
    useSyncStatusStore.getState().setSynced();
    ok = true;
  });
  await task.done;
  return ok && generation === sessionGeneration;
}

/**
 * Mantém as configurações do app sincronizadas com o módulo real:
 * - ao conectar, captura geração/deviceId e lê todos os campos de TFAc;
 * - quando o usuário muda algo, grava com debounce na fila única;
 * - sem leitura válida da sessão, bloqueia escrita de config completa;
 * - recuperação de emergência cancela pendências e passa na frente da fila.
 */
export function useModuleConfigSync(): void {
  const connected = useRef(bleService.isConnected());

  useEffect(() => {
    connected.current = bleService.isConnected();
    invalidateSession(null);
    void readSessionConfig();

    const offConnection = bleService.onConnectionChange(
      async (isConnected, device) => {
        connected.current = isConnected;
        invalidateSession(isConnected ? device?.id ?? null : null);
        if (isConnected) {
          await readSessionConfig();
        }
      },
    );

    const unsubscribe = useSettingsStore.subscribe((state, prevState) => {
      if (!connected.current) {
        return;
      }
      const relevantChanged =
        state.settings.rpmMax !== prevState.settings.rpmMax ||
        state.settings.gearShiftRpm !== prevState.settings.gearShiftRpm ||
        state.settings.twoStep !== prevState.settings.twoStep ||
        state.rpmMaxEnabled !== prevState.rpmMaxEnabled ||
        state.gearShiftAlertEnabled !== prevState.gearShiftAlertEnabled ||
        state.popsEnabled !== prevState.popsEnabled ||
        state.twoStepExtras !== prevState.twoStepExtras;
      if (!relevantChanged) {
        return;
      }
      const generation = sessionGeneration;
      clearPendingDebounce();
      pendingSyncTimer = setTimeout(() => {
        pendingSyncTimer = null;
        if (generation !== sessionGeneration) {
          return;
        }
        if (!connected.current || !bleService.isConnected()) {
          recordSyncError('DISCONNECTED', new Error('módulo desconectado'));
          return;
        }
        if (!hasValidSessionRead || !lastModuleConfig) {
          recordSyncError(
            'CONFIG_READ_REQUIRED',
            new Error('leitura válida da sessão ausente; escrita bloqueada'),
          );
          return;
        }
        const latest = useSettingsStore.getState();
        const next: ModuleConfig = {
          ...lastModuleConfig,
          rpmLimited: latest.rpmMaxEnabled,
          rpmLimit: latest.settings.rpmMax,
          shiftLightEnabled: latest.gearShiftAlertEnabled,
          shiftLightRpm: latest.settings.gearShiftRpm,
          popsEnabled: latest.popsEnabled,
          twoStepEnabled: latest.settings.twoStep.enabled,
          twoStepRpm: latest.settings.twoStep.rpm,
          twoStepIgnitionCut: Math.round(latest.twoStepExtras.ignitionCut * 10),
          twoStepFuelCut: Math.round(latest.twoStepExtras.fuelCut * 10),
          twoStepShotInterval: Math.round(latest.twoStepExtras.shotInterval * 10),
        };
        if (JSON.stringify(next) === JSON.stringify(lastModuleConfig)) {
          return;
        }
        useSyncStatusStore.getState().setSyncing();
        const task = enqueueConfigWrite(async ctx => {
          if (!hasValidSessionRead || !lastModuleConfig) {
            throw new SyncError(
              'CONFIG_READ_REQUIRED',
              'leitura válida da sessão ausente; escrita bloqueada',
            );
          }
          const ok = await timed(
            bleService.writeModuleConfig(next),
            Math.min(OPERATION_TIMEOUT_MS, ctx.remainingMs()),
            'CONFIG_WRITE_TIMEOUT',
          );
          if (ctx.generation !== sessionGeneration || ctx.deviceId !== sessionDeviceId) {
            return;
          }
          if (!ok) {
            hasValidSessionRead = false;
            lastModuleConfig = null;
            throw new SyncError('CONFIG_WRITE_REJECTED', 'módulo recusou a gravação (NACK)');
          }
          lastModuleConfig = next;
          useSyncStatusStore.getState().setSynced();
        });
        void task.done;
      }, DEBOUNCE_MS);
    });

    return () => {
      offConnection();
      unsubscribe();
      invalidateSession(null);
    };
  }, []);
}

/**
 * Desliga o Two Step direto no módulo, cancelando o debounce e as escritas
 * não críticas pendentes e passando na frente da fila, recuperando o motor
 * caso o corte de giro tenha ficado ativo. Confirma por releitura e nunca
 * reporta sucesso sem confirmação.
 */
export async function emergencyDisableTwoStep(): Promise<boolean> {
  if (!bleService.isConnected()) {
    recordSyncError('DISCONNECTED', new Error('módulo desconectado'));
    return false;
  }
  cancelPendingNonCriticalWrites();
  bleService.clearPendingRequests?.();
  useSyncStatusStore.getState().setSyncing();

  const deadlineAt = Date.now() + EMERGENCY_DEADLINE_MS;
  let expired = false;
  let confirmed = false;
  let deadlineTimer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<void>(resolve => {
    deadlineTimer = setTimeout(() => {
      expired = true;
      resolve();
    }, EMERGENCY_DEADLINE_MS);
  });

  const task = enqueueConfigWrite(
    async ctx => {
      const current = await timed(
        bleService.readModuleConfig(),
        Math.min(OPERATION_TIMEOUT_MS, ctx.remainingMs()),
        'EMERGENCY_READ_TIMEOUT',
      );
      if (expired || ctx.generation !== sessionGeneration || ctx.deviceId !== sessionDeviceId) {
        return;
      }
      if (!current) {
        hasValidSessionRead = false;
        throw new SyncError('EMERGENCY_READ_NULL', 'leitura de configuração retornou null');
      }
      const target: ModuleConfig = { ...current, twoStepEnabled: false };
      const ok = await timed(
        bleService.writeModuleConfig(target),
        Math.min(OPERATION_TIMEOUT_MS, ctx.remainingMs()),
        'EMERGENCY_WRITE_TIMEOUT',
      );
      if (expired || ctx.generation !== sessionGeneration || ctx.deviceId !== sessionDeviceId) {
        return;
      }
      if (!ok) {
        hasValidSessionRead = false;
        lastModuleConfig = null;
        throw new SyncError('EMERGENCY_WRITE_REJECTED', 'módulo recusou desligar Two Step (NACK)');
      }
      const readBack = await timed(
        bleService.readModuleConfig(),
        Math.min(OPERATION_TIMEOUT_MS, ctx.remainingMs()),
        'EMERGENCY_READBACK_TIMEOUT',
      );
      if (expired || ctx.generation !== sessionGeneration || ctx.deviceId !== sessionDeviceId) {
        return;
      }
      if (!readBack || readBack.twoStepEnabled) {
        hasValidSessionRead = false;
        lastModuleConfig = null;
        throw new SyncError('EMERGENCY_READBACK_FAILED', 'releitura não confirmou twoStepEnabled=false');
      }
      confirmed = true;
      hasValidSessionRead = true;
      mirrorModuleConfig(readBack);
      useSyncStatusStore.getState().setSynced();
    },
    'emergency',
    deadlineAt,
  );

  const result = await Promise.race([
    task.done.then(() => confirmed),
    deadline.then(() => false),
  ]);
  if (deadlineTimer) clearTimeout(deadlineTimer);
  if (result !== true) {
    task.cancel();
    if (useSyncStatusStore.getState().status !== 'error') {
      recordSyncError(
        expired ? 'EMERGENCY_TIMEOUT' : 'EMERGENCY_FAILED',
        new Error(
          expired
            ? `prazo total de ${EMERGENCY_DEADLINE_MS}ms excedido`
            : 'não foi possível confirmar twoStepEnabled=false',
        ),
      );
    }
    return false;
  }
  return true;
}
