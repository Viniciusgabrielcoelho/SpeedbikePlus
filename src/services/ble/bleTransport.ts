import { PermissionsAndroid, Platform } from 'react-native';
import {
  BleManager,
  State,
  type Device,
  type Subscription,
} from 'react-native-ble-plx';
import type { DeviceInfo, Telemetry } from '../../types';
import { base64ToBytes, bytesToBase64 } from '../../utils/base64';
import type {
  ConnectionListener,
  ModuleMapRead,
  SpeedbikeBleConfig,
  SpeedbikeBleService,
  SpeedbikeCommand,
  SpeedbikeResponse,
  TelemetryListener,
} from './SpeedbikeBleService';
import {
  buildConfigPayload,
  buildMapPayload,
  buildMessage,
  buildPasswordAuthPayload,
  FrameCommands,
  extractFrames,
  Operations,
  PASSWORD_CHECK_PAYLOAD,
  parseButtonConfig,
  parseDashboard,
  parseGeneralSettings,
  parseInformation,
  parseMap,
  type ButtonConfig,
  type MapKind,
  type ModuleConfig,
  type ModuleInformation,
  type SpeedbikeFrame,
} from './protocol';

/** UUIDs descobertos na captura do módulo real (SPEEDBIKE_290146). */
export const SPEEDBIKE_UUIDS = {
  service: '0000fff0-0000-1000-8000-00805f9b34fb',
  notify: '0000fff1-0000-1000-8000-00805f9b34fb',
  write: '0000fff2-0000-1000-8000-00805f9b34fb',
  /** Característica secundária (escrita/notificação). */
  secondary: '0000fff3-0000-1000-8000-00805f9b34fb',
  /** Serviço extra usado aparentemente para atualização de firmware. */
  otaService: '00010203-0405-0607-0809-0a0b0c0d1912',
  otaCharacteristic: '00010203-0405-0607-0809-0a0b0c0d2b12',
} as const;

/** MTU solicitado pelo app oficial. */
const REQUESTED_MTU = 203;
/** MTU padrão BLE (23 bytes => 20 bytes úteis por escrita). */
const DEFAULT_MTU = 23;
/** Sobrecarga ATT de 3 bytes (opcode + handle) por escrita. */
const ATT_OVERHEAD = 3;

export type BleProtocolErrorCode =
  | 'NACK'
  | 'UNEXPECTED_OP'
  | 'TIMEOUT'
  | 'DISCONNECTED'
  | 'MTU'
  | 'STALE_SESSION';

/** Exceção única do transporte BLE, com código estável para chamadores. */
export class BleProtocolError extends Error {
  readonly code: BleProtocolErrorCode;

  constructor(code: BleProtocolErrorCode, message: string) {
    super(message);
    this.name = 'BleProtocolError';
    this.code = code;
    Object.setPrototypeOf(this, BleProtocolError.prototype);
  }
}

function toBleError(error: unknown): BleProtocolError {
  if (error instanceof BleProtocolError) {
    return error;
  }
  return new BleProtocolError(
    'DISCONNECTED',
    error instanceof Error ? error.message : String(error),
  );
}

function staleSessionError(): BleProtocolError {
  return new BleProtocolError('STALE_SESSION', 'Sessão BLE encerrada.');
}

interface SessionSnapshot {
  generation: number;
  deviceId: string | null;
}

/**
 * Pede as permissões de BLE em tempo de execução (Android 12+).
 * Em versões antigas as permissões do manifesto já bastam.
 */
async function ensureBlePermissions(): Promise<void> {
  if (Platform.OS !== 'android' || Number(Platform.Version) < 31) {
    return;
  }
  const result = await PermissionsAndroid.requestMultiple([
    PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
    PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
  ]);
  const denied = Object.values(result).some(
    status => status !== PermissionsAndroid.RESULTS.GRANTED,
  );
  if (denied) {
    throw new Error(
      'Permissão de Bluetooth negada. Autorize "Dispositivos próximos" nas configurações do app.',
    );
  }
}

interface QueuedRequest {
  snapshot: SessionSnapshot;
  run: () => Promise<void>;
  reject: (error: Error) => void;
}

interface PendingRequest {
  command: number;
  /** Operações de resposta aceitas para casar com esta requisição. */
  operations: number[];
  /** Geração da sessão que criou a requisição. */
  generation: number;
  /** Impede que uma resposta tardia após timeout resolva o pedido. */
  settled: boolean;
  resolve: (frame: SpeedbikeFrame) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

/**
 * Transporte BLE real do módulo Speedbike.
 *
 * Implementa o protocolo capturado do app oficial (docs/PROTOCOL.md):
 * frames "TF" com checksum, telemetria contínua no canal de notificação e
 * requisições com fila de espera por comando.
 */
export class BleSpeedbikeTransport implements SpeedbikeBleService {
  readonly transportName = 'BLE (módulo Speedbike)';

  private readonly manager: BleManager;
  private readonly config: Required<SpeedbikeBleConfig>;
  private device: Device | null = null;
  private notification: Subscription | null = null;
  private disconnectSubscription: Subscription | null = null;
  private streamBuffer: number[] = [];
  private pending: PendingRequest[] = [];
  private info: ModuleInformation | null = null;
  private lastDashboardAt = 0;
  /** MTU real concedido pelo adaptador (ou 23 por padrão). */
  private negotiatedMtu = DEFAULT_MTU;
  /** Incrementado a cada connect/disconnect; invalida operações enfileiradas. */
  private connectionGeneration = 0;
  /** Dispositivo da sessão atual; null quando desconectado. */
  private connectedDeviceId: string | null = null;
  private requestQueue: QueuedRequest[] = [];
  private drainingQueue = false;
  private connectionChain: Promise<void> = Promise.resolve();
  private readonly telemetryListeners = new Set<TelemetryListener>();
  private readonly connectionListeners = new Set<ConnectionListener>();

  constructor(config: SpeedbikeBleConfig = {}) {
    this.manager = new BleManager();
    this.config = {
      deviceNamePrefix: config.deviceNamePrefix ?? 'speedbike',
      serviceUUID: config.serviceUUID ?? SPEEDBIKE_UUIDS.service,
      writeCharacteristicUUID:
        config.writeCharacteristicUUID ?? SPEEDBIKE_UUIDS.write,
      notifyCharacteristicUUID:
        config.notifyCharacteristicUUID ?? SPEEDBIKE_UUIDS.notify,
      scanTimeoutMs: config.scanTimeoutMs ?? 8000,
      requestTimeoutMs: config.requestTimeoutMs ?? 2500,
    };
  }

  async scan(timeoutMs = this.config.scanTimeoutMs): Promise<DeviceInfo[]> {
    await ensureBlePermissions();
    await this.ensurePoweredOn();
    const found = new Map<string, DeviceInfo>();
    const prefix = this.config.deviceNamePrefix.toLowerCase();

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const finish = () => {
        if (settled) {
          return;
        }
        settled = true;
        this.manager.stopDeviceScan();
        resolve();
      };
      const timer = setTimeout(finish, timeoutMs);

      this.manager.startDeviceScan(
        null,
        { allowDuplicates: false },
        (error, device) => {
          if (error) {
            clearTimeout(timer);
            this.manager.stopDeviceScan();
            settled = true;
            reject(new Error(error.message));
            return;
          }
          if (!device) {
            return;
          }
          const name = device.name ?? device.localName ?? '';
          // Somente dispositivos que se anunciam como Speedbike: o serviço
          // FFF0 é genérico e outros módulos BLE usam o mesmo UUID.
          const nameMatches =
            prefix.length > 0 && name.toLowerCase().startsWith(prefix);
          if (!nameMatches) {
            return;
          }
          found.set(device.id, {
            id: device.id,
            name: name || 'Speedbike (módulo)',
            rssi: device.rssi ?? undefined,
            connected: false,
          });
        },
      );
    });

    return Array.from(found.values());
  }

  connect(deviceId: string): Promise<DeviceInfo> {
    this.connectionGeneration += 1;
    this.connectedDeviceId = deviceId;
    this.rejectAllPending(staleSessionError());
    const snapshot = this.captureSession();
    const result = this.connectionChain
      .catch(() => undefined)
      .then(() => {
        this.assertSameSession(snapshot);
        return this.connectInternal(deviceId, snapshot);
      })
      .catch(error => {
        if (this.connectionGeneration === snapshot.generation) {
          this.invalidateSession();
        }
        throw error;
      });
    this.connectionChain = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  disconnect(): Promise<void> {
    this.invalidateSession();
    const snapshot = this.captureSession();
    const result = this.connectionChain
      .catch(() => undefined)
      .then(() => {
        this.assertSameSession(snapshot);
        return this.disconnectInternal();
      });
    this.connectionChain = result;
    return result;
  }

  private captureSession(): SessionSnapshot {
    return {
      generation: this.connectionGeneration,
      deviceId: this.connectedDeviceId,
    };
  }

  private assertSameSession(snapshot: SessionSnapshot): void {
    if (
      snapshot.generation !== this.connectionGeneration ||
      snapshot.deviceId !== this.connectedDeviceId
    ) {
      throw staleSessionError();
    }
  }

  private invalidateSession(): void {
    this.connectionGeneration += 1;
    this.connectedDeviceId = null;
    this.rejectQueuedRequests(staleSessionError());
    this.rejectAllPending(staleSessionError());
  }

  private removeSubscriptions(): void {
    this.notification?.remove();
    this.notification = null;
    this.disconnectSubscription?.remove();
    this.disconnectSubscription = null;
  }

  private async connectInternal(
    deviceId: string,
    snapshot: SessionSnapshot,
  ): Promise<DeviceInfo> {
    await ensureBlePermissions();
    await this.ensurePoweredOn();
    this.assertSameSession(snapshot);
    if (this.device) {
      await this.cleanupCurrentDevice();
      this.assertSameSession(snapshot);
    }
    const connected = await this.manager.connectToDevice(deviceId, {
      timeout: 10000,
    });
    this.assertSameSession(snapshot);
    this.device = await connected.discoverAllServicesAndCharacteristics();
    this.assertSameSession(snapshot);

    try {
      const withMtu = await this.device.requestMTU(REQUESTED_MTU);
      const granted = withMtu?.mtu ?? this.device.mtu;
      this.negotiatedMtu =
        typeof granted === 'number' && Number.isInteger(granted) && granted >= DEFAULT_MTU
          ? granted
          : DEFAULT_MTU;
    } catch {
      // MTU é otimização; segue com o valor padrão do sistema (23).
      this.negotiatedMtu = DEFAULT_MTU;
    }
    this.assertSameSession(snapshot);

    this.streamBuffer = [];
    this.lastDashboardAt = 0;
    this.notification = this.device.monitorCharacteristicForService(
      this.config.serviceUUID,
      this.config.notifyCharacteristicUUID,
      (error, characteristic) => {
        if (snapshot.generation !== this.connectionGeneration) {
          return;
        }
        if (error || !characteristic?.value) {
          this.handleDisconnect(snapshot.generation);
          return;
        }
        this.handleNotification(base64ToBytes(characteristic.value), snapshot.generation);
      },
    );

    this.disconnectSubscription = this.manager.onDeviceDisconnected(
      deviceId,
      () => this.handleDisconnect(snapshot.generation),
    );

    // Handshake equivalente ao do app oficial ao abrir o painel:
    // informações, verificação de senha, configurações, mapa e botão.
    // É esta sequência que faz o módulo iniciar o stream de telemetria (TFAD).
    try {
      this.info = await this.getModuleInfo();
    } catch {
      this.info = null;
    }
    try {
      await this.request(
        Operations.post,
        FrameCommands.password,
        [...PASSWORD_CHECK_PAYLOAD],
        [Operations.ack],
      );
    } catch {
      // Sem resposta à verificação de senha: segue.
    }
    try {
      await this.readModuleConfig();
    } catch {
      // Configuração opcional no handshake.
    }
    try {
      await this.readMap('injection', 1);
    } catch {
      // Leitura de mapa opcional no handshake.
    }
    try {
      await this.readButtonConfig();
    } catch {
      // Sem TFRK o app continua funcionando, apenas sem telemetria contínua.
    }
    this.assertSameSession(snapshot);

    const device = this.device;
    if (!device) {
      throw new BleProtocolError(
        'DISCONNECTED',
        'Conexão encerrada durante a inicialização.',
      );
    }
    const info: DeviceInfo = {
      id: device.id,
      name: device.name ?? 'Speedbike (módulo)',
      rssi: device.rssi ?? undefined,
      firmwareVersion: this.info?.software,
      connected: true,
    };

    this.emitConnection(true, info);
    return info;
  }

  private async disconnectInternal(): Promise<void> {
    await this.cleanupCurrentDevice();
  }

  private async cleanupCurrentDevice(): Promise<void> {
    this.removeSubscriptions();
    this.rejectAllPending(staleSessionError());
    const device = this.device;
    this.device = null;
    this.streamBuffer = [];
    this.lastDashboardAt = 0;
    this.negotiatedMtu = DEFAULT_MTU;
    try {
      if (device) {
        await this.manager.cancelDeviceConnection(device.id);
      }
    } finally {
      this.emitConnection(false, null);
    }
  }

  async sendCommand(command: SpeedbikeCommand): Promise<SpeedbikeResponse> {
    if (!this.device) {
      throw new BleProtocolError('DISCONNECTED', 'Nenhum módulo conectado.');
    }

    switch (command.type) {
      case 'ping': {
        const info = await this.getModuleInfo();
        return {
          ok: info !== null,
          message: info
            ? `Módulo ${info.model} · FW ${info.software} · HW ${info.hardware} · Série ${info.serial}`
            : 'Módulo não respondeu ao pedido de informações.',
        };
      }
      case 'read': {
        if (command.key === 'config') {
          const config = await this.readModuleConfig();
          return {
            ok: config !== null,
            message: config
              ? `RPM máx ${config.rpmLimit} · Two Step ${config.twoStepRpm} RPM`
              : 'Falha ao ler as configurações do módulo.',
          };
        }
        const index = typeof command.value === 'number' ? command.value : 1;
        const map = await this.readMap('injection', index);
        return {
          ok: map !== null,
          message: map
            ? `Mapa ${map.index} lido (${map.dataRpm.length} células).`
            : 'Falha ao ler o mapa do módulo.',
          data: map?.dataRpm,
        };
      }
      case 'write':
        return {
          ok: false,
          message:
            'Envio de mapa ainda não validado em hardware. Use writeMap()/writeModuleConfig() em ambiente controlado.',
        };
      case 'reset':
        await this.resetModule();
        return { ok: true, message: 'Comando de reinício enviado ao módulo.' };
      case 'raw': {
        const bytes = command.raw ?? [];
        if (!bytes.length) {
          return { ok: false, message: 'Nenhum byte informado.' };
        }
        await this.writeBytes(bytes);
        return { ok: true, message: `${bytes.length} byte(s) enviados.` };
      }
      default:
        return { ok: false, message: 'Comando desconhecido.' };
    }
  }

  onTelemetry(listener: TelemetryListener): () => void {
    this.telemetryListeners.add(listener);
    return () => this.telemetryListeners.delete(listener);
  }

  onConnectionChange(listener: ConnectionListener): () => void {
    this.connectionListeners.add(listener);
    return () => this.connectionListeners.delete(listener);
  }

  isConnected(): boolean {
    return this.device !== null;
  }

  /** true se algum frame de telemetria (TFAD) chegou há pouco. */
  hasRecentTelemetry(windowMs = 2000): boolean {
    return Date.now() - this.lastDashboardAt < windowMs;
  }

  /** Zera a marca de telemetria recente no início de uma nova conexão. */
  clearRecentTelemetry(): void {
    this.lastDashboardAt = 0;
  }

  /**
   * Rejeita requisições ainda não iniciadas na fila interna, mantendo o frame
   * BLE já em voo intacto (evita resposta tardia casar com outro comando).
   */
  clearPendingRequests(): void {
    this.rejectQueuedRequests(staleSessionError());
  }

  async getModuleInfo(): Promise<ModuleInformation | null> {
    const frame = await this.request(Operations.get, FrameCommands.information, [1]);
    const info = parseInformation(frame.payload);
    if (info) {
      this.info = info;
    }
    return info;
  }

  async readModuleConfig(): Promise<ModuleConfig | null> {
    const frame = await this.request(Operations.get, FrameCommands.generalSettings, [1]);
    return parseGeneralSettings(frame.payload);
  }

  async writeModuleConfig(config: ModuleConfig): Promise<boolean> {
    const frame = await this.request(
      Operations.post,
      FrameCommands.generalSettings,
      buildConfigPayload(config),
    );
    return frame.operation === Operations.ack;
  }

  async readMap(kind: MapKind, index: number): Promise<ModuleMapRead | null> {
    const frame = await this.request(Operations.get, FrameCommands.maps, [index]);
    const map = parseMap(frame.payload);
    return map ? { ...map, kind, index } : null;
  }

  async writeMap(
    kind: MapKind,
    currentMap: number,
    values: number[],
  ): Promise<boolean> {
    const frame = await this.request(
      Operations.post,
      FrameCommands.maps,
      buildMapPayload({ kind, currentMap, map: values }),
    );
    return frame.operation === Operations.ack;
  }

  async authenticate(password: string): Promise<boolean> {
    const frame = await this.request(
      Operations.post,
      FrameCommands.password,
      buildPasswordAuthPayload(password),
      [Operations.ack],
    );
    const ok = frame.operation === Operations.ack && frame.payload[0] === 1;
    if (ok) {
      // Após autenticar, pede a configuração do botão de novo: é a sequência
      // que faz o módulo liberar o stream de telemetria.
      try {
        await this.readButtonConfig();
      } catch {
        // O stream pode começar mesmo sem essa resposta.
      }
    }
    return ok;
  }

  async checkPasswordRequired(): Promise<boolean> {
    const frame = await this.request(
      Operations.post,
      FrameCommands.password,
      [...PASSWORD_CHECK_PAYLOAD],
    );
    return frame.operation === Operations.ack && frame.payload[0] === 1;
  }

  async switchMap(mapIndex: number): Promise<boolean> {
    const frame = await this.request(Operations.post, FrameCommands.currentMapStatus, [
      mapIndex,
    ]);
    return frame.operation === Operations.ack;
  }

  async readButtonConfig(): Promise<ButtonConfig | null> {
    const frame = await this.request(Operations.get, FrameCommands.buttonConfig, [1]);
    return parseButtonConfig(frame.payload);
  }

  async resetModule(): Promise<boolean> {
    const frame = await this.request(Operations.post, FrameCommands.reset, []);
    return frame.operation === Operations.ack;
  }

  // -------------------------------------------------------------------------
  // Interno
  // -------------------------------------------------------------------------

  /** Garante que o adaptador Bluetooth está ligado antes de usar o BLE. */
  private async ensurePoweredOn(): Promise<void> {
    const state = await this.manager.state();
    if (state !== State.PoweredOn) {
      throw new Error(
        'Bluetooth desligado. Ligue o Bluetooth do celular e tente novamente.',
      );
    }
  }

  private async writeBytes(bytes: number[]): Promise<void> {
    if (!this.device) {
      throw new BleProtocolError('DISCONNECTED', 'Nenhum módulo conectado.');
    }
    const maxFrame = this.negotiatedMtu - ATT_OVERHEAD;
    if (bytes.length > maxFrame) {
      throw new BleProtocolError(
        'MTU',
        `Frame TF (${bytes.length} bytes) excede o MTU real (${this.negotiatedMtu} bytes; máximo ${maxFrame} bytes).`,
      );
    }
    await this.device.writeCharacteristicWithResponseForService(
      this.config.serviceUUID,
      this.config.writeCharacteristicUUID,
      bytesToBase64(bytes),
    );
  }

  /**
   * Envia um frame e espera a resposta do módulo. Uma única requisição fica
   * em voo por vez, em ordem FIFO, para que respostas tardias não casem com
   * comando diferente. Operações enfileiradas antes de troca de sessão aborram.
   */
  private request(
    operation: number,
    command: number,
    payload: number[],
    expectedOperations: number[] = [Operations.ack],
  ): Promise<SpeedbikeFrame> {
    const snapshot = this.captureSession();
    let resolveDeferred!: (frame: SpeedbikeFrame) => void;
    let rejectDeferred!: (error: Error) => void;
    const response = new Promise<SpeedbikeFrame>((resolve, reject) => {
      resolveDeferred = resolve;
      rejectDeferred = reject;
    });
    this.requestQueue.push({
      snapshot,
      reject: rejectDeferred,
      run: async () => {
        try {
          this.assertSameSession(snapshot);
          const frame = await this.performRequest(
            operation,
            command,
            payload,
            expectedOperations,
            snapshot,
          );
          this.assertSameSession(snapshot);
          resolveDeferred(frame);
        } catch (error) {
          rejectDeferred(toBleError(error));
        }
      },
    });
    void this.drainRequestQueue();
    return response;
  }

  private async drainRequestQueue(): Promise<void> {
    if (this.drainingQueue) {
      return;
    }
    this.drainingQueue = true;
    try {
      while (this.requestQueue.length > 0) {
        const next = this.requestQueue.shift()!;
        if (
          next.snapshot.generation !== this.connectionGeneration ||
          next.snapshot.deviceId !== this.connectedDeviceId
        ) {
          next.reject(staleSessionError());
          continue;
        }
        await next.run();
      }
    } finally {
      this.drainingQueue = false;
      if (this.requestQueue.length > 0) {
        void this.drainRequestQueue();
      }
    }
  }

  private rejectQueuedRequests(error: Error): void {
    const queued = this.requestQueue.splice(0);
    queued.forEach(item => item.reject(error));
  }

  private performRequest(
    operation: number,
    command: number,
    payload: number[],
    expectedOperations: number[],
    snapshot: SessionSnapshot,
  ): Promise<SpeedbikeFrame> {
    if (!this.device) {
      return Promise.reject(
        new BleProtocolError('DISCONNECTED', 'Nenhum módulo conectado.'),
      );
    }
    const frame = buildMessage(payload, operation, command);
    const maxFrame = this.negotiatedMtu - ATT_OVERHEAD;
    if (frame.length > maxFrame) {
      return Promise.reject(
        new BleProtocolError(
          'MTU',
          `Frame TF (${frame.length} bytes) excede o MTU real (${this.negotiatedMtu} bytes; máximo ${maxFrame} bytes).`,
        ),
      );
    }
    let pending: PendingRequest;
    const response = new Promise<SpeedbikeFrame>((resolve, reject) => {
      pending = {
        command,
        operations: expectedOperations,
        generation: snapshot.generation,
        settled: false,
        resolve,
        reject,
        timer: setTimeout(() => {
          if (pending.settled) {
            return;
          }
          pending.settled = true;
          this.pending = this.pending.filter(item => item !== pending);
          reject(
            new BleProtocolError(
              'TIMEOUT',
              'Tempo esgotado aguardando resposta do módulo.',
            ),
          );
        }, this.config.requestTimeoutMs),
      };
      this.pending.push(pending);
    });

    // Falha de escrita rejeita apenas esta requisição.
    this.writeBytes(frame).catch(error => {
      if (pending.settled) {
        return;
      }
      pending.settled = true;
      const index = this.pending.indexOf(pending);
      if (index >= 0) {
        this.pending.splice(index, 1);
      }
      clearTimeout(pending.timer);
      pending.reject(toBleError(error));
    });

    return response;
  }

  private rejectAllPending(error: Error): void {
    const pending = this.pending;
    this.pending = [];
    pending.forEach(item => {
      if (item.settled) {
        return;
      }
      item.settled = true;
      clearTimeout(item.timer);
      item.reject(error);
    });
  }

  private handleNotification(bytes: number[], generation: number): void {
    if (generation !== this.connectionGeneration) {
      return;
    }
    if (this.streamBuffer.length > 2048) {
      this.streamBuffer = [];
    }
    this.streamBuffer = [...this.streamBuffer, ...bytes];
    const { frames, rest } = extractFrames(this.streamBuffer);
    this.streamBuffer = rest;
    frames.forEach(frame => this.dispatch(frame, generation));
  }

  private dispatch(frame: SpeedbikeFrame, generation: number): void {
    if (generation !== this.connectionGeneration) {
      return;
    }
    if (frame.command === FrameCommands.dashboard) {
      const data = parseDashboard(frame.payload);
      if (data) {
        this.lastDashboardAt = Date.now();
        this.emitTelemetry({
          rpm: data.rpm,
          speed: 0,
          temperature: data.oilTemp,
          battery: data.battery,
          timestamp: Date.now(),
          tps: data.tps,
          rawTps: data.rawTps,
          probe: data.probe,
          injection: data.injection,
          injectionCorrection: data.injectionCorrection,
          shiftlight: data.shiftlight,
          mapIndex: data.currentMap,
          indexTps: data.indexTps,
          indexRpm: data.indexRpm,
        });
      }
      return;
    }
    if (frame.command === FrameCommands.information) {
      const info = parseInformation(frame.payload);
      if (info) {
        this.info = info;
      }
    }

    // Só casa com requisições da sessão atual; resposta tardia após timeout
    // ou de sessão antiga não tem pedido pendente e é descartada.
    const index = this.pending.findIndex(
      item =>
        item.command === frame.command &&
        !item.settled &&
        item.generation === generation,
    );
    if (index < 0) {
      return;
    }
    const [pending] = this.pending.splice(index, 1);
    pending.settled = true;
    clearTimeout(pending.timer);
    if (frame.operation === Operations.nack) {
      pending.reject(
        new BleProtocolError('NACK', 'Módulo recusou o comando (NACK).'),
      );
      return;
    }
    if (!pending.operations.includes(frame.operation)) {
      pending.reject(
        new BleProtocolError(
          'UNEXPECTED_OP',
          `Resposta inesperada do módulo (operação ${String.fromCharCode(frame.operation)}).`,
        ),
      );
      return;
    }
    pending.resolve(frame);
  }

  private handleDisconnect(generation = this.connectionGeneration): void {
    if (generation !== this.connectionGeneration) {
      return;
    }
    this.invalidateSession();
    this.removeSubscriptions();
    this.device = null;
    this.streamBuffer = [];
    this.lastDashboardAt = 0;
    this.negotiatedMtu = DEFAULT_MTU;
    this.emitConnection(false, null);
  }

  private emitTelemetry(telemetry: Telemetry): void {
    this.telemetryListeners.forEach(listener => listener(telemetry));
  }

  private emitConnection(connected: boolean, device: DeviceInfo | null): void {
    this.connectionListeners.forEach(listener => listener(connected, device));
  }
}
