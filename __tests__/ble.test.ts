import { MockSpeedbikeTransport } from '../src/services/ble/mockTransport';

describe('MockSpeedbikeTransport', () => {
  it('conecta ao módulo simulado e responde a comandos', async () => {
    const transport = new MockSpeedbikeTransport();

    const devices = await transport.scan(10);
    expect(devices).toHaveLength(1);
    expect(devices[0].name).toContain('simulador');

    const device = await transport.connect(devices[0].id);
    expect(device.connected).toBe(true);
    expect(transport.isConnected()).toBe(true);

    const response = await transport.sendCommand({ type: 'ping' });
    expect(response.ok).toBe(true);
    expect(response.message).toContain('pong');

    await transport.disconnect();
    expect(transport.isConnected()).toBe(false);
  });

  it('emite telemetria periódica enquanto conectado', async () => {
    const transport = new MockSpeedbikeTransport();
    const received: number[] = [];
    const unsubscribe = transport.onTelemetry(telemetry => {
      received.push(telemetry.rpm);
    });

    await transport.connect('mock-speedbike-01');
    await new Promise<void>(resolve => setTimeout(() => resolve(), 1200));

    expect(received.length).toBeGreaterThan(0);
    expect(received[0]).toBeGreaterThan(0);

    unsubscribe();
    await transport.disconnect();
  });
});
