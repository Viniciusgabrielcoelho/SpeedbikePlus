import {
  buildConfigPayload,
  buildMapPayload,
  buildMessage,
  buildPasswordAuthPayload,
  FrameCommands,
  computeChecksum,
  derivePassword,
  extractFrames,
  Operations,
  parseDashboard,
  parseGeneralSettings,
  parseInformation,
  parseMap,
} from '../src/services/ble/protocol';

describe('protocolo Speedbike - frames', () => {
  it('monta o pedido de informações como no app oficial', () => {
    const frame = buildMessage([1], Operations.get, FrameCommands.information);
    expect(frame).toEqual([0x54, 0x46, 0x52, 0x49, 0x01, 0x01, 0xc9]);
  });

  it('calcula o checksum como complemento de dois da soma', () => {
    expect(computeChecksum([0x54, 0x46, 0x41, 0x44, 0x14])).toBe(
      (0x100 - ((0x54 + 0x46 + 0x41 + 0x44 + 0x14) & 0xff)) & 0xff,
    );
  });

  it('extrai frames concatenados e mantém o resto incompleto', () => {
    // TFRI 01 01 C9 seguido de TFRM 01 01 C5 e um header incompleto.
    const buffer = [
      0x54, 0x46, 0x52, 0x49, 0x01, 0x01, 0xc9,
      0x54, 0x46, 0x52, 0x4d, 0x01, 0x01, 0xc5,
      0x54, 0x46,
    ];
    const { frames, rest } = extractFrames(buffer);
    expect(frames).toHaveLength(2);
    expect(frames[0].command).toBe(FrameCommands.information);
    expect(frames[1].command).toBe(FrameCommands.maps);
    expect(rest).toEqual([0x54, 0x46]);
  });

  it('reassincroniza após lixo e checksum inválido', () => {
    const good = buildMessage([1], Operations.get, FrameCommands.information);
    const bad = [...good];
    bad[bad.length - 1] = (bad[bad.length - 1] + 1) & 0xff;
    const { frames } = extractFrames([0xff, 0x00, ...bad, ...good]);
    expect(frames).toHaveLength(1);
    expect(frames[0].raw).toEqual(good);
  });
});

describe('protocolo Speedbike - parsers', () => {
  it('interpreta as informações do módulo (TFAI real)', () => {
    const payload = [
      0x31, 0x30, 0x31, 0x32, 0x30, 0x32, 0x32, 0x37, 0x31, 0x30,
      0x31, 0x32, 0x32, 0x39, 0x30, 0x31, 0x32, 0x35, 0x32, 0x30,
      0x31, 0x54, 0x53, 0x30, 0x31, 0x32, 0x39, 0x30, 0x31, 0x32,
      0x35, 0x30, 0x30, 0x34, 0x36, 0x00,
    ];
    const info = parseInformation(payload);
    expect(info).not.toBeNull();
    expect(info?.model).toBe('1012');
    expect(info?.software).toBe('0.2.2.7');
    expect(info?.hardware).toBe('1.0.1');
    expect(info?.serial).toBe('TS012901250046');
  });

  it('interpreta a telemetria (TFAD real, motor desligado)', () => {
    const payload = [
      0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x7b, 0x00, 0x6f,
      0x00, 0x13, 0x00, 0x00, 0x8d, 0x01, 0x00, 0x00, 0x00, 0x00,
    ];
    const data = parseDashboard(payload);
    expect(data).not.toBeNull();
    expect(data?.rpm).toBe(0);
    expect(data?.battery).toBe(12.3);
    expect(data?.probe).toBe(111);
    expect(data?.oilTemp).toBe(19);
    expect(data?.rawTps).toBe(0.69);
    expect(data?.currentMap).toBe(1);
  });

  it('interpreta e remonta as configurações gerais (TFAc real)', () => {
    const payload = [
      0x00, 0x27, 0x10, 0x00, 0x0f, 0xa0, 0x01, 0x00, 0x1e, 0x00,
      0x5a, 0x20, 0x6c, 0x00, 0x00, 0x00, 0x00,
    ];
    const config = parseGeneralSettings(payload);
    expect(config).not.toBeNull();
    expect(config?.rpmLimited).toBe(false);
    expect(config?.rpmLimit).toBe(10000);
    expect(config?.shiftLightRpm).toBe(4000);
    expect(config?.popsEnabled).toBe(true);
    expect(config?.twoStepEnabled).toBe(false);
    expect(config?.twoStepRpm).toBe(8300);

    // O payload regravado deve ser idêntico aos 13 primeiros bytes lidos.
    expect(buildConfigPayload(config!)).toEqual(payload.slice(0, 13));
  });

  it('interpreta um segmento de mapa (TFAM real)', () => {
    const payload = [
      0x00, 0x01,
      ...new Array(30).fill(0x64),
      0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    ];
    const map = parseMap(payload);
    expect(map).not.toBeNull();
    expect(map?.typeMap).toBe(0);
    expect(map?.currentMap).toBe(1);
    expect(map?.dataRpm).toHaveLength(30);
    expect(map?.dataRpm.every(value => value === 0)).toBe(true);
  });

  it('monta o payload de senha com o código de autenticação', () => {
    expect(buildPasswordAuthPayload('135790')).toEqual([12, 1, 3, 5, 7, 9, 0]);
  });

  it('deriva a senha a partir do número de série', () => {
    // 2901 + 45 = 2946 -> "2946" invertido = "6492"
    expect(derivePassword('TS012901230045')).toBe('6492');
  });

  it('rejeita senha fora do formato de 4 a 6 dígitos', () => {
    expect(() => buildPasswordAuthPayload('')).toThrow();
    expect(() => buildPasswordAuthPayload('12a456')).toThrow();
  });

  it('rejeita payload de frame acima do limite', () => {
    expect(() => buildMessage(new Array(250).fill(0), Operations.post, 0x4d)).toThrow();
  });

  it('rejeita célula de mapa fora da faixa 0..155', () => {
    expect(() => buildMapPayload({ kind: 'injection', map: [0, 156] })).toThrow();
    expect(buildMapPayload({ kind: 'injection', map: [0, 155] })).toEqual([0, 0, 100, 255]);
  });
});
