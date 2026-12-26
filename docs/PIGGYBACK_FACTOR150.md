# Piggyback para Yamaha Factor / YBR 150 (2021)

## Objetivo

Criar uma central auxiliar instalada **entre o chicote original e a ECU de fábrica**, sem cortar fios, com duas fases:

1. **Fase 1 (somente leitura, risco nulo):** ler VSS (velocidade), ECT (temperatura do motor), IAT (ar de admissão), MAP, TPS, CKP e O2, e enviar ao app Speedbike+ via BLE. Isso resolve os sensores que o módulo Speedbike atual não expõe (`km/h`, `MAP`, `IAT`, `ECT`).
2. **Fase 2 (intervenção opcional):** modular pulsos de bico/ignição e Two Step, sempre com **pass-through transparente por padrão** (se a placa desligar, a moto funciona como original).

Referência: pinagem da ECU YBR 150 Factor 2021 (Injeção Expert), 33 pinos.

## Diagrama em blocos

```
 Chicote da moto (33 vias)
            │
      [J1 Fêmea 33]
            │
            ├─── 31 vias pass-through direto ─────────────── [J2 Macho 33] ── ECU original
            │
            ├─── 3 vias com chave fail-safe (12 bico, 23 bobina, 25 bomba)
            │         │  MOSFET/relé normalmente FECHADO (default = passa direto)
            │         └── comando do STM32 (somente se firmware ativo e CKP válido)
            │
            └─── derivações de alta impedância (não cargam o sinal original)
                      │
                      ├── 6 (+12V) ── TVS + filtro LC + fusível ── Buck 12→5V ── LDO 5→3.3V
                      ├── 1 / 28 (GND) ── plano de terra estrela
                      ├── 5/9  CKP  ── comparador com histerese ── TIMER CAPTURE
                      ├── 27   VSS  ── divisor + Schmitt ── TIMER (Hz → km/h)
                      ├── 30/18 sensor velocidade ── (opcional)
                      ├── 32   TPS  ── divisor + RC ── ADC
                      ├── 21   MAP  ── divisor + RC ── ADC
                      ├── 11   IAT  ── ADC (NTC, alta impedância)
                      ├── 22   ECT  ── ADC (NTC, alta impedância)
                      └── 33   O2   ── ADC alta impedância (ou wideband LSU 4.9 + CJ125)

 STM32F4 ── UART (115200) ── ESP32-C3 / HM-10 (BLE) ── App Speedbike+
     │
     └── Watchdog + supervisor de CKP + chave fail-safe
```

**Regra de ouro:** alimentação (`6`, `1`, `28`), referência dos sensores (`8`, `29`, `31`), atuador de marcha lenta (`3`), inclinação (`10`, `19`, `20`) e diagnóstico (`26`) **nunca** são interrompidos.

## Pinagem e tratamento por pino

| Pino | Cor | Sinal da ECU original | Tratamento na placa |
|---:|---|---|---|
| 1 | Preto/Azul | Aterramento módulo | Pass-through + GND estrela |
| 2 | Vermelho/Azul | Resistência/aquecedor O2 | Pass-through, não tocar |
| 3 | Amarelo/Vermelho | Atuador marcha lenta FID | Pass-through, não tocar |
| 5 | Azul/Amarelo | Sinal CKP (+) | Sense diferencial → comparador → timer |
| 6 | Vermelho | Bateria +12 V | Pass-through + proteção + regulador |
| 7 | Preto/Azul | Negativo sensor O2 | Pass-through + referência de sense |
| 8 | Azul | Positivo MAP/TPS (+5 V) | Pass-through, **não** injetar corrente |
| 9 | Preto/Azul | Negativo CKP (−) | Sense diferencial → comparador |
| 10 | Amarelo/Verde | Sinal inclinação chassi | Pass-through, não tocar |
| 11 | Marrom/Branco | Sinal IAT | Sense ADC (NTC) |
| 12 | Laranja/Preto | Bico injetor | Chave fail-safe (Fase 2), default fechada |
| 17 | Marrom | Alimentação +15 V | Pass-through, não tocar |
| 18 | Preto/Azul | Negativo sensor velocidade | Sense opcional |
| 19 | Azul | Positivo inclinação chassi | Pass-through, não tocar |
| 20 | Preto/Azul | Negativo inclinação chassi | Pass-through, não tocar |
| 21 | Rosa/Branco | Sinal sensor MAP | Sense ADC (0–5 V → 0–3,3 V) |
| 22 | Verde/Vermelho | Sinal sensor temperatura motor (ECT) | Sense ADC (NTC) |
| 23 | Laranja | Bobina de ignição | Chave fail-safe (Fase 2), default fechada |
| 25 | Amarelo | Bomba combustível | Chave fail-safe (Fase 2), default fechada |
| 26 | Verde Claro | Ferramenta de diagnóstico | Pass-through; log opcional |
| 27 | Branco | Painel sinal **VSS** (velocidade) | Sense → Hz → km/h |
| 28 | Preto/Branco | Aterramento módulo | Pass-through + GND estrela |
| 29 | Preto/Azul | Negativo unidade de sensores | Pass-through |
| 30 | Azul | Positivo sensor velocidade | Sense opcional |
| 31 | Preto/Azul | Negativo sensor temperatura motor | Pass-through + referência de sense |
| 32 | Amarelo/Azul | Sinal TPS | Sense ADC (0–5 V → 0–3,3 V) |
| 33 | Cinza/Vermelho | Sinal sensor O2 | Sense alta impedância (ou wideband externo) |

Pinos `4`, `13`–`16`, `24` não conectados na ECU original: deixar livres.

## Lista de componentes (exemplo, validar datasheet antes de comprar)

| Bloco | Componente sugerido | Função |
|---|---|---|
| MCU | STM32F407VGT6 (ou F411/F405) | Timer 32 bits para CKP/VSS, ADC 12 bits, UART, watchdog |
| BLE | ESP32-C3-MINI-1 ou HM-10 | Link UART↔BLE com o app |
| Alimentação | TPS54302 (12→5 V) + AMS1117-3.3 (5→3,3 V) | Regulação com margem para crank drop |
| Proteção | Fusível 2 A, TVS SMBJ15A, LC 10 µH + 100 µF/25 V + 100 nF | Surtos e ruído de ignição |
| CKP | TLV3501 (ou LM393) + histerese + clamp 3,3 V | Condicionamento do pulso de rotação |
| Sensores | Divisores 10 kΩ/10 kΩ + RC 1 kΩ/100 nF + MCP6002 | Adaptação 5 V → 3,3 V e filtragem |
| VSS | Divisor + Schmitt trigger (74HC14) | Leitura de frequência limpa |
| Chave fail-safe | MOSFET lógico (AO3400 / IRLML2502) ou relé reed NC | Passagem default fechada em 12/23/25 |
| Conectores | Fêmea + macho automotivo 33 vias com trava | Pass-through sem cortar chicote |
| Cabo/fios | 18–22 AWG, terminais crimpados, heat-shrink | Conexão robusta à vibração |

## Regras de fail-safe (obrigatórias)

1. **Default passivo:** placa sem energia = chicote ligado direto (relé NC ou MOSFET com gate em condução por resistor, não por software).
2. **Watchdog independente** no STM32; se travar, saídas voltam ao estado passivo.
3. **Supervisor de CKP:** se o sinal de rotação desaparecer ou ficar fora da faixa plausível por > 200 ms, desativar qualquer intervenção e liberar pass-through.
4. **Sem corte brusco de ignição em via pública:** Two Step só em bancada ou pista fechada; o corte de 24/12 deixou a moto sem força ao manter `twoStep=ON` com limite em 8400 RPM.
5. **Somente leitura na Fase 1:** nenhum fio de 12/23/25 é tocado até a bancada validar formas de onda.

## Extensão do protocolo BLE para o app

Manter `TFAD` (20 bytes) intacto para compatibilidade e acrescentar um frame opcional de telemetria estendida, usando o mesmo codec `TF` + checksum `(-sum)&0xFF` de `docs/PROTOCOL.md`:

```
TF A E <len=9> [kmh_hi, kmh_lo, ect_c, iat_c, map_hi, map_lo, vss_hi, vss_lo, flags] <checksum>
```

- `kmh`: `u16` big-endian em 0,1 km/h (ex.: 1120 → 112,0 km/h)
- `ect_c`, `iat_c`: `u8` °C
- `map_hi/map_lo`: `u16` big-endian em kPa
- `vss_hi/vss_lo`: `u16` big-endian em Hz
- `flags`: bit 0 = sinal VSS válido, bit 1 = ECT válido, bit 2 = MAP válido, bit 3 = intervenção ativa

No app (`src/types/index.ts`, `src/services/ble/protocol.ts`, `src/screens/CockpitScreen.tsx`): estender `Telemetry` e exibir `km/h`, `ECT`, `IAT` e `MAP` no Cockpit somente quando `flags` indicar dado válido. Sem dado válido, continuam `--`.

## Calibração necessária em bancada

1. **CKP:** capturar com osciloscópio e confirmar se é sensor indutivo (VR, precisa de amplificador/comparador dedicado tipo LM1815/MAX9924) ou Hall (saída digital 0–5 V). Ajustar histerese para não perder pulsos em rotação baixa.
2. **Bico/ignição:** medir com osciloscópio se a ECU comanda o **negativo** (low-side) e qual a largura de pulso em marcha lenta e aceleração.
3. **VSS:** injetar frequência conhecida e conferir `km/h = Hz × (2π × raio_do_pneu × relação_final / pulsos_por_volta)`; validar contra GPS em estrada.
4. **NTC (ECT/IAT):** medir resistência a 25 °C e a 80 °C para definir `R0` e `Beta` da curva antes de converter ADC → °C.
5. **MAP:** conferir curva de tensão → kPa do sensor original (tipicamente 0,2–4,8 V ≈ 20–250 kPa).

## Alternativa com Arduino

Sim, dá para usar Arduino — a escolha depende da fase:

| Placa | Fase 1 (somente leitura) | Fase 2 (intervir em bico/ignição) | Observações |
|---|---|---|---|
| Arduino Uno / Nano (ATmega328P, 16 MHz, 8 bits) | **Serve** | **Não recomendado** | ADC 10 bits (6 canais), 2 interrupções externas, 1 UART (BLE), 2 KB RAM; captura de CKP/VSS até ~6 kHz ok, mas timing de pulso de injeção e jitter sob BLE são frágeis |
| Arduino Mega 2560 | **Serve bem** (16 ADC, 4 UART) | **Não recomendado** | Boa para bancada e log completo; continua 8 bits/16 MHz |
| Arduino Due (ATSAM3X8E Cortex-M3, 84 MHz, 3,3 V) | **Serve** | **Serve** (protótipo) | ADC 12 bits, timers 32 bits, 96 KB RAM; **entradas não toleram 5 V** → divisores obrigatórios |
| Arduino Nano 33 BLE (Cortex-M0+, 64 MHz, 3,3 V) | **Serve** (BLE nativo) | Aceitável só em bancada | Sem UART separado para debug; 3,3 V |
| ESP32 com core Arduino | **Serve** | **Serve** com isolamento de core | BLE nativo; rodar timing em core dedicado e manter Wi-Fi desligado para evitar jitter |

**Recomendação prática:** para começar, **Arduino Nano + módulo HM-10 (BLE)** ou **ESP32** resolvem a Fase 1 com custo baixo e bibliotecas prontas (`attachInterrupt` para CKP/VSS, `analogRead` para TPS/MAP/IAT/ECT, `SoftwareSerial`/UART para BLE). Para a Fase 2, migrar para **Arduino Due** ou **STM32F4**, mantendo exatamente o mesmo diagrama de pass-through, condicionamento e fail-safe desta página.

Restrições que não mudam com Arduino:
- Nunca ligar 12 V direto em pino do MCU; adaptar 5 V → 3,3 V nas placas 3,3 V (Due, Nano 33 BLE).
- CKP indutivo (VR) precisa de comparador/amplificador dedicado antes da interrupção; sinal Hall entra com divisor/clamp.
- Alimentação do Arduino pela linha `6` requer buck 12→5 V + TVS + filtro LC + fusível (o regulador interno do Nano não aguenta o ambiente elétrico da moto).
- Mesmo em Fase 1, manter o chicote pass-through e não interromper `6`, `1`, `28`, `8`, `3`, `26`.

## Etapas de execução

1. Bancada: alimentar ECU original com fonte 12 V limitada e registrar todas as formas de onda.
2. Montar pass-through passivo 33 vias e testar na moto sem alteração de comportamento.
3. Fase 1: placa de leitura + BLE → extensão `TFAE` → app mostra km/h, ECT, IAT e MAP reais.
4. Fase 2: chaves fail-safe em 12/23/25, Two Step e ajuste de mapa com pass-through default.
5. Somente se necessário: projeto standalone completo (substituição da ECU), com drivers de potência, strategy de partida/aquecimento e calibração em dinâmometro.

## Avisos

- Intervir em injeção/ignição pode afetar garantia, emissões e segurança; usar bancada, fusível e pista fechada.
- Não ligar linhas de 12 V diretamente em pinos 3,3 V do MCU.
- Não interromper os pinos `6`, `1`, `28`, `8`, `3`, `26` em nenhuma fase.
