import { BleSpeedbikeTransport, SPEEDBIKE_UUIDS } from './bleTransport';
import { MockSpeedbikeTransport } from './mockTransport';
import type { SpeedbikeBleService } from './SpeedbikeBleService';

/**
 * Flag de build da camada BLE.
 *
 * false -> BLE real do módulo Speedbike (protocolo capturado em docs/PROTOCOL.md)
 * true  -> simulador (funciona sem hardware)
 *
 * O protocolo já foi validado contra a captura do app oficial, mas ainda não
 * foi testado em moto real. Para simular sem hardware, troque para true.
 */
export const USE_MOCK_BLE = false;

export function createBleService(): SpeedbikeBleService {
  if (USE_MOCK_BLE) {
    return new MockSpeedbikeTransport();
  }

  return new BleSpeedbikeTransport({
    deviceNamePrefix: 'speedbike',
    serviceUUID: SPEEDBIKE_UUIDS.service,
    writeCharacteristicUUID: SPEEDBIKE_UUIDS.write,
    notifyCharacteristicUUID: SPEEDBIKE_UUIDS.notify,
    scanTimeoutMs: 8000,
    requestTimeoutMs: 2500,
  });
}

/** Instância única usada pelas telas/stores nesta fase. */
export const bleService: SpeedbikeBleService = createBleService();

export * from './SpeedbikeBleService';
export * from './protocol';
