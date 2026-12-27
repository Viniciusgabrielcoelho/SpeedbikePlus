/**
 * Codec do protocolo Speedbike (módulo de injeção).
 *
 * Capturado do tráfego real do app oficial com o módulo SPEEDBIKE_290146
 * (ver docs/PROTOCOL.md). Formato de cada frame, nas duas direções:
 *
 *   [0x54, 0x46]  "TF"  (header)
 *   operação      1 byte ASCII: R=GET  W=POST  A=ACK  N=NACK
 *   comando       1 byte ASCII (I, D, M, c, X, ...)
 *   tamanho       1 byte (quantidade de bytes do payload)
 *   payload       N bytes
 *   checksum      1 byte = complemento de dois da soma de todos os anteriores
 *
 * Exemplo real (pedido de informações):
 *   54 46 52 49 01 01 C9  => TF R I 01 [01] C9
 *
 * Este módulo é puro TypeScript (sem React Native) para poder ser testado
 * com Jest e reaproveitado pelo transporte BLE e pelo simulador.
 */

/** Header dos frames de protocolo: "TF". */
export const FRAME_HEADER: readonly number[] = [0x54, 0x46];

/** Header dos frames de bootloader (atualização de firmware): 0x55 0xF3. */
export const BOOTLOADER_FRAME_HEADER: readonly number[] = [0x55, 0xf3];

/** Operações (primeiro byte após o header). */
export const Operations = {
  get: 0x52, // 'R'
  post: 0x57, // 'W'
  ack: 0x41, // 'A'
  nack: 0x4e, // 'N'
} as const;

export type OperationName = keyof typeof Operations;

/**
 * Comandos (segundo byte após o header). Os nomes seguem os significados
 * descobertos na engenharia reversa; letras sem nome são reservadas.
 */
export const FrameCommands = {
  information: 0x49, // 'I' - informações do módulo
  dashboard: 0x44, // 'D' - telemetria ao vivo
  headers: 0x48, // 'H'
  bootloader: 0x42, // 'B'
  bootloaderFinished: 0x46, // 'F'
  currentMapStatus: 0x73, // 's'
  updatedTps: 0x54, // 'T'
  getRpm: 0x52, // 'R'
  getTwoStep: 0x50, // 'P'
  getPopsAndBangs: 0x70, // 'p'
  list: 0x4c, // 'L'
  generalSettings: 0x63, // 'c'
  maps: 0x4d, // 'M'
  buttonConfig: 0x4b, // 'K'
  fullMap: 0x6d, // 'm'
  password: 0x58, // 'X'
  button: 0x78, // 'x'
  blockade: 0x62, // 'b'
  error: 0x45, // 'E'
  reset: 0x5a, // 'Z'
  mapLock: 0x74, // 't'
  ack: 0x41, // 'A'
  secondary: 0x53, // 'S'
} as const;

/** Nome legível de cada comando de resposta (tabela do app original). */
export const RESPONSE_COMMAND_NAMES: Record<number, string> = {
  0x42: 'bootloader',
  0x44: 'dashboard',
  0x45: 'error',
  0x46: 'bootloader_finished',
  0x48: 'headers',
  0x49: 'informations',
  0x4b: 'button_config',
  0x4d: 'maps',
  0x50: 'get_two_step',
  0x52: 'get_rpm',
  0x54: 'updated_tps',
  0x58: 'password',
  0x5a: 'reset',
  0x62: 'blockade',
  0x63: 'general_settings',
  0x6d: 'full_map',
  0x70: 'get_pops_and_bangs',
  0x73: 'current_map_status',
  0x74: 'map_lock',
  0x78: 'button',
};

/** Ações de bloqueio de mapa (payload do comando de senha/mapa). */
export const MAP_LOCK_ACTION = { unlock: 0, lock: 1, erase: 2 } as const;

/** Código usado no payload para "verificar se há senha definida". */
export const PASSWORD_CHECK_CODE = 10;
/** Código usado no payload para "autenticar com a senha". */
export const PASSWORD_AUTH_CODE = 12;

/** Frame já extraído do stream. */
export interface SpeedbikeFrame {
  operation: number;
  command: number;
  payload: number[];
  /** Frame completo (header + campos + payload + checksum). */
  raw: number[];
}

/** Checksum do protocolo: (-soma) & 0xFF. */
export function computeChecksum(bytes: readonly number[]): number {
  let sum = 0;
  for (const byte of bytes) {
    sum += byte;
  }
  return (0x100 - (sum & 0xff)) & 0xff;
}

/** Monta um frame completo pronto para escrita na característica. */
export function buildMessage(
  payload: readonly number[],
  operation: number,
  command: number,
): number[] {
  if (payload.length > 0xff || payload.length + 6 > 249) {
    throw new Error(`Payload do frame TF grande demais (${payload.length} bytes).`);
  }
  const body = [...FRAME_HEADER, operation, command, payload.length, ...payload];
  return [...body, computeChecksum(body)];
}

/**
 * Extrai frames completos de um buffer acumulado do stream de notificações.
 * O módulo pode fragmentar ou juntar frames entre notificações, então o
 * transporte deve sempre acumular os bytes e chamar esta função.
 */
export function extractFrames(buffer: readonly number[]): {
  frames: SpeedbikeFrame[];
  rest: number[];
} {
  const frames: SpeedbikeFrame[] = [];
  let index = 0;

  while (index < buffer.length) {
    // Procura o header "TF" a partir do índice atual.
    if (
      buffer[index] !== FRAME_HEADER[0] ||
      buffer[index + 1] !== FRAME_HEADER[1]
    ) {
      index += 1;
      continue;
    }
    if (index + 5 > buffer.length) {
      break; // header incompleto, espera mais bytes
    }
    const payloadLength = buffer[index + 4];
    const frameLength = 5 + payloadLength + 1;
    if (index + frameLength > buffer.length) {
      break; // frame incompleto, espera mais bytes
    }
    const raw = buffer.slice(index, index + frameLength);
    if (computeChecksum(raw.slice(0, frameLength - 1)) !== raw[frameLength - 1]) {
      index += 1; // checksum inválido: ressincroniza
      continue;
    }
    frames.push({
      operation: raw[2],
      command: raw[3],
      payload: raw.slice(5, 5 + payloadLength),
      raw: [...raw],
    });
    index += frameLength;
  }

  return { frames, rest: buffer.slice(index) };
}

function u16(bytes: readonly number[], offset: number): number {
  return ((bytes[offset] & 0xff) << 8) | (bytes[offset + 1] & 0xff);
}

function charsToString(bytes: readonly number[], start = 0, end?: number): string {
  return bytes
    .slice(start, end)
    .map(byte => String.fromCharCode(byte))
    .join('');
}

// ---------------------------------------------------------------------------
// Parsers das respostas
// ---------------------------------------------------------------------------

export interface ModuleInformation {
  model: string;
  software: string;
  hardware: string;
  batch: string;
  serial: string;
  environment: number;
}

/** TFAI (36 bytes): modelo(4), software(4), hardware(3), lote(10), série(14), ambiente(1). */
export function parseInformation(payload: readonly number[]): ModuleInformation | null {
  if (payload.length < 36) {
    return null;
  }
  const dot = '.';
  return {
    model: charsToString(payload, 0, 4),
    software: charsToString(payload, 4, 8).split('').join(dot),
    hardware: charsToString(payload, 8, 11).split('').join(dot),
    batch: charsToString(payload, 11, 21),
    serial: charsToString(payload, 21, 35),
    environment: payload[35] ?? 0,
  };
}

/** Dados do dashboard (TFAD, 20 bytes), nas unidades exibidas pelo app oficial. */
export interface DashboardData {
  /** Tempo de injeção em ms. */
  injection: number;
  rpm: number;
  tps: number;
  /** Tensão da bateria em V. */
  battery: number;
  /** Leitura da sonda lambda (bruta). */
  probe: number;
  /** Temperatura do óleo em °C. */
  oilTemp: number;
  shiftlight: number;
  /** TPS bruto convertido em V. */
  rawTps: number;
  currentMap: number;
  /** Correção de injeção em ms. */
  injectionCorrection: number;
  indexTps: number;
  indexRpm: number;
}

export function parseDashboard(payload: readonly number[]): DashboardData | null {
  if (payload.length < 20) {
    return null;
  }
  return {
    injection: Number((u16(payload, 0) / 1000).toFixed(2)),
    rpm: u16(payload, 2),
    tps: u16(payload, 4),
    battery: Number((u16(payload, 6) / 10).toFixed(1)),
    probe: u16(payload, 8),
    oilTemp: u16(payload, 10),
    shiftlight: payload[12],
    rawTps: Number((u16(payload, 13) * 0.0048828125).toFixed(2)),
    currentMap: payload[15],
    injectionCorrection: Number((u16(payload, 16) / 1000).toFixed(2)),
    indexTps: payload[18],
    indexRpm: payload[19],
  };
}

/** Configurações gerais do módulo (TFAc, 13 bytes). */
export interface ModuleConfig {
  rpmLimited: boolean;
  rpmLimit: number;
  shiftLightEnabled: boolean;
  shiftLightRpm: number;
  popsEnabled: boolean;
  twoStepEnabled: boolean;
  twoStepIgnitionCut: number;
  twoStepFuelCut: number;
  twoStepShotInterval: number;
  twoStepRpm: number;
}

export function parseGeneralSettings(payload: readonly number[]): ModuleConfig | null {
  if (payload.length < 13) {
    return null;
  }
  return {
    rpmLimited: Boolean(payload[0]),
    rpmLimit: u16(payload, 1),
    shiftLightEnabled: Boolean(payload[3]),
    shiftLightRpm: u16(payload, 4),
    popsEnabled: Boolean(payload[6]),
    twoStepEnabled: Boolean(payload[7]),
    twoStepIgnitionCut: payload[8],
    twoStepFuelCut: payload[9],
    twoStepShotInterval: payload[10],
    twoStepRpm: u16(payload, 11),
  };
}

/** Serializa as configurações gerais no payload de escrita (TFWc). */
export function buildConfigPayload(config: ModuleConfig): number[] {
  return [
    Number(config.rpmLimited),
    (config.rpmLimit >> 8) & 0xff,
    config.rpmLimit & 0xff,
    Number(config.shiftLightEnabled),
    (config.shiftLightRpm >> 8) & 0xff,
    config.shiftLightRpm & 0xff,
    Number(config.popsEnabled),
    Number(config.twoStepEnabled),
    config.twoStepIgnitionCut,
    config.twoStepFuelCut,
    config.twoStepShotInterval,
    (config.twoStepRpm >> 8) & 0xff,
    config.twoStepRpm & 0xff,
  ];
}

/** Um frame de mapa (TFAM): 30 células + valores auxiliares no fim. */
export interface MapFrame {
  typeMap: number;
  currentMap: number;
  /** Células do mapa (já sem o viés de +100). */
  dataRpm: number[];
  currentFuel: number;
  fuel: number;
  rpm: number;
  sonda: number;
}

/**
 * TFAM: [typeMap, currentMap, ...células, currentFuel(2), fuel(2), rpm(2), sonda(1)].
 * As células chegam com viés de +100 (o app oficial subtrai 100).
 */
export function parseMap(payload: readonly number[]): MapFrame | null {
  if (payload.length < 9) {
    return null;
  }
  const length = payload.length;
  return {
    typeMap: payload[0],
    currentMap: payload[1],
    dataRpm: payload.slice(2, length - 7).map(value => value - 100),
    currentFuel: u16(payload, length - 7),
    fuel: u16(payload, length - 5),
    rpm: u16(payload, length - 3),
    sonda: payload[length - 1],
  };
}

/** Mapa completo (TFAm): currentMap, typeMap, linhas, colunas, dados. */
export interface FullMapFrame {
  currentMap: number;
  typeMap: number;
  rows: number;
  columns: number;
  data: number[];
}

export function parseFullMap(payload: readonly number[]): FullMapFrame | null {
  if (payload.length < 4) {
    return null;
  }
  return {
    currentMap: payload[0],
    typeMap: payload[1],
    rows: payload[2],
    columns: payload[3],
    data: payload.slice(4).map(value => value - 100),
  };
}

/** Configuração de botão (TFAx, 6 bytes). */
export interface ButtonConfig {
  brightness: number;
  /** Índice bruto da função rápida (0=twoStep, 1=pops, 2=rpm). */
  functionIndex: number;
  enabledMaps: { original: boolean; map1: boolean; map2: boolean };
  functionMap: number;
}

export function parseButtonConfig(payload: readonly number[]): ButtonConfig | null {
  if (payload.length < 6) {
    return null;
  }
  return {
    brightness: payload[0],
    functionIndex: payload[1],
    enabledMaps: {
      original: Boolean(payload[2]),
      map1: Boolean(payload[3]),
      map2: Boolean(payload[4]),
    },
    functionMap: payload[5],
  };
}

/** TPS mínimo/máximo (TFAT, 6 bytes) em V. */
export function parseUpdatedTps(
  payload: readonly number[],
): { min: number; max: number } | null {
  if (payload.length < 6) {
    return null;
  }
  const factor = 0.0048828125;
  return {
    min: Number((u16(payload, 2) * factor).toFixed(3)),
    max: Number((u16(payload, 4) * factor).toFixed(3)),
  };
}

// ---------------------------------------------------------------------------
// Montagem de comandos
// ---------------------------------------------------------------------------

export type MapKind = 'injection' | 'ignition';

/**
 * Payload de escrita de mapa (TFWM): [ignição?1:0, mapaAtual, ...células+100].
 * O mapa é enviado célula a célula com viés de +100.
 */
export function buildMapPayload(options: {
  kind: MapKind;
  currentMap?: number;
  map: readonly number[];
}): number[] {
  const type = options.kind === 'ignition' ? 1 : 0;
  const currentMap = options.currentMap ?? 0;
  const invalid = options.map.find(value => !Number.isInteger(value) || value < 0 || value > 155);
  if (invalid !== undefined) {
    throw new Error(`Célula de mapa fora da faixa 0..155: ${invalid}.`);
  }
  return [type, currentMap, ...options.map.map(value => value + 100)];
}

/** Payload de senha para autenticação: [12, ...dígitos]. */
export function buildPasswordAuthPayload(password: string): number[] {
  if (!/^\d{4,6}$/.test(password)) {
    throw new Error('Senha do módulo deve ter 4 a 6 dígitos.');
  }
  return [
    PASSWORD_AUTH_CODE,
    ...password.split('').map(digit => Number.parseInt(digit, 10)),
  ];
}

/** Payload de senha para verificação: [10]. */
export const PASSWORD_CHECK_PAYLOAD: readonly number[] = [PASSWORD_CHECK_CODE];

/** Payload de ação de bloqueio de mapa: [ação, senha?, ...ids]. */
export function buildMapLockPayload(
  action: keyof typeof MAP_LOCK_ACTION,
  passwordDigits: readonly number[],
  mapIds: readonly number[] = [],
): number[] {
  return [MAP_LOCK_ACTION[action], ...passwordDigits, ...mapIds];
}

/**
 * Senha derivada do número de série do módulo (mesma regra do app oficial):
 * soma dos caracteres 4..8 com os 4 últimos dígitos, módulo 10000,
 * preenchida com zeros e invertida.
 */
export function derivePassword(serial: string): string {
  const first = Number.parseInt(serial.slice(4, 8), 10) || 0;
  const last = Number.parseInt(serial.slice(-4), 10) || 0;
  return String((first + last) % 10000)
    .padStart(4, '0')
    .split('')
    .reverse()
    .join('');
}
