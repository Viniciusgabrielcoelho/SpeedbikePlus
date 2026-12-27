# Piggyback para Yamaha Factor / YBR 150 (2021)

## Objetivo

Criar uma central auxiliar instalada **entre o chicote original e a ECU de fábrica**, sem cortar fios, com duas fases:

1. **Fase 1 (somente leitura, risco nulo no chicote):** ler VSS (velocidade), ECT (temperatura do motor), IAT (ar de admissão), MAP, TPS, CKP e O2, e enviar ao app Speedbike+ via BLE. Isso resolve os sensores que o módulo Speedbike atual não expõe (`km/h`, `MAP`, `IAT`, `ECT`).
2. **Fase 2 (intervenção opcional, somente após bancada):** modular pulsos de bico/ignição e Two Step, sempre com **pass-through transparente por padrão** (se a placa desligar, a moto funciona como original).

Referência: pinagem da ECU YBR 150 Factor 2021 (Injeção Expert), 33 pinos. **Toda função de pino deve ser confirmada com multímetro/osciloscópio e manual de serviço antes de qualquer derivação.**

## Diagrama em blocos

```
 Chicote da moto (33 vias)
            │
      [J1 Fêmea 33]
            │
            ├─── 30 vias pass-through direto ─────────────── [J2 Macho 33] ── ECU original
            │
            └─── 3 vias com chave fail-safe (12 bico, 23 bobina, 25 bomba)
                     │  default = CONDUTIVO por hardware (pull-up ao +12 V ou relé NC)
                     └── comando do STM32 somente se alimentação estável + CKP válido

 Ramo de potência (carrega o chicote, NÃO é alta impedância):
   pino 6 (+12 V) ── fusível ── diodo polaridade reversa ── TVS 5 kW (18 V) ── LC ── buck 12→5 V ── buck/LDO 5→3,3 V
   pinos 1 / 28 (GND) ── ponto estrela único, retorno dedicado de potência

 Ramo de sense (alta impedância, não carga sinais originais):
   ├── 5/9  CKP  ── capturaforma de onda ── VR: LM1815/MAX9924 | Hall: divisor+Schmitt ── TIMER CAPTURE
   ├── 27   VSS  ── medir amplitude (pode ser 12 V) ── divisor ≥30k/10k + clamp 3,3 V ── TIMER (Hz → km/h)
   ├── 30/18 sensor velocidade ── sense opcional (confirmar função antes)
   ├── 8    +5 V ref sensores ── ADC (normalização ratiométrica de TPS/MAP)
   ├── 32   TPS  ── ≥47 kΩ + RC + série/clamp ── ADC
   ├── 21   MAP  ── ≥47 kΩ + RC + série/clamp ── ADC
   ├── 11   IAT  ── série/clamp ── ADC (NTC, medir pull-up interno da ECU)
   ├── 22   ECT  ── série/clamp ── ADC (NTC, medir pull-up interno da ECU)
   └── 33   O2   ── ADC alta impedância (Fase 1 usa sonda original estreita)

 STM32F4 ── UART (115200) ── ESP32-C3 / HM-10 (BLE) ── App Speedbike+
     │
     └── Watchdog de hardware (IWDG) + supervisor de CKP + força gate ao estado passivo
```

**Regra de ouro:** `30 pass-through + 3 chaves = 33 vias`. Nunca interromper `6`, `1`, `28`, `8`, `3`, `26`, nem as referências `7`, `20`, `29`, `31` sem validação em bancada.

## Pinagem e tratamento por pino

| Pino | Cor | Sinal da ECU original | Tratamento na placa |
|---:|---|---|---|
| 1 | Preto/Azul | Aterramento módulo | Pass-through + retorno de potência (estrela) |
| 2 | Vermelho/Azul | Resistência/aquecedor O2 | Pass-through, não tocar |
| 3 | Amarelo/Vermelho | Atuador marcha lenta FID | Pass-through, não tocar |
| 5 | Azul/Amarelo | Sinal CKP (+) | Capturar forma de onda → VR: LM1815/MAX9924; Hall: divisor+Schmitt → timer |
| 6 | Vermelho | Bateria +12 V | Pass-through + fusível + proteção + regulador; **medir se é comutado pela ignição** |
| 7 | Preto/Azul | Negativo sensor O2 | Pass-through + referência de sense |
| 8 | Azul | Positivo MAP/TPS (+5 V) | Pass-through + leitura ADC para normalização ratiométrica |
| 9 | Preto/Azul | Negativo CKP (−) | Confirmar se é negativo diferencial ou terra antes de derivar |
| 10 | Amarelo/Verde | Sinal inclinação chassi | Pass-through, não tocar |
| 11 | Marrom/Branco | Sinal IAT | Sense ADC (NTC, com série + clamp) |
| 12 | Laranja/Preto | Bico injetor | Chave fail-safe (Fase 2), default condutiva; 16 AWG |
| 17 | Marrom | Alimentação +15 V | Pass-through; medir se é chaveada para detectar ignição ligada |
| 18 | Preto/Azul | Negativo sensor velocidade | Confirmar função; sense opcional |
| 19 | Azul | Positivo inclinação chassi | Pass-through, não tocar |
| 20 | Preto/Azul | Negativo inclinação chassi | Pass-through + referência de sensores |
| 21 | Rosa/Branco | Sinal sensor MAP | Sense ADC ratiométrico (≥47 kΩ + RC + clamp) |
| 22 | Verde/Vermelho | Sinal sensor temperatura motor (ECT) | Sense ADC (NTC, com série + clamp) |
| 23 | Laranja | Bobina de ignição | Chave fail-safe (Fase 2), default condutiva; 16 AWG + snubber |
| 25 | Amarelo | Bomba combustível | Chave fail-safe (Fase 2), default condutiva; 14–16 AWG + fusível próprio |
| 26 | Verde Claro | Ferramenta de diagnóstico | Pass-through; log opcional |
| 27 | Branco | Painel sinal **VSS** (velocidade) | Medir amplitude (pode ser 12 V) → divisor ≥30 kΩ/10 kΩ + clamp → Hz → km/h |
| 28 | Preto/Branco | Aterramento módulo | Pass-through + retorno de potência (estrela) |
| 29 | Preto/Azul | Negativo unidade de sensores | Confirmar função; referência de sensores |
| 30 | Azul | Positivo sensor velocidade | Confirmar função; sense opcional |
| 31 | Preto/Azul | Negativo sensor temperatura motor | Pass-through + referência de sensores |
| 32 | Amarelo/Azul | Sinal TPS | Sense ADC ratiométrico (≥47 kΩ + RC + clamp) |
| 33 | Cinza/Vermelho | Sinal sensor O2 | Sense alta impedância (sonda original estreita; Fase 1) |

Pinos `4`, `13`–`16`, `24` não conectados na ECU original: deixar livres.

## Lista de componentes (exemplo, validar datasheet e faixa −40…125 °C)

| Bloco | Componente sugerido | Função |
|---|---|---|
| MCU Fase 2 | STM32F411 / F405 (Cortex-M4, 3,3 V) | Timer 32 bits com break/DMA, 3× ADC 12 bits, IWDG/WWDG, UART |
| MCU Fase 1 | Arduino Nano/Mega (5 V) ou ESP32-C3 (3,3 V, BLE nativo) | Leitura + bridge BLE; descartável para protótipo |
| BLE | ESP32-C3-MINI-1 ou HM-10 (SSID próprio `PIGGYBACK_XXXX`) | Link UART↔BLE sem colidir com `SPEEDBIKE_XXXXXX` |
| Alimentação | Fusível ISO 8820 → diodo ideal/reversa → TVS 1.5KE18A/SMCJ18A (5 kW, Vrwm 18 V) → LC (indutor com Isat ≥ consumo total, cap 50 V/105 °C) → buck 12→5 V → buck/LDO 5→3,3 V ≥500 mA + supervisor de reset 2,9 V | Sobreviver a load dump ISO 7637-2, crank drop 6–9 V e pico de TX BLE |
| CKP | VR: LM1815 / MAX9924 / MAX9926 + rede limitadora | Condicionar pulso indutivo sem achatar em baixa rotação; Hall: divisor + Schmitt |
| Sensores | ≥47 kΩ/100 kΩ + RC + resistor série 10–47 kΩ + clamp Schottky aos trilhos 3,3 V | Não carregar TPS/MAP e proteger ADC contra 12 V |
| VSS | Divisor ≥30 kΩ/10 kΩ + clamp 3,3 V ou comparador/opto | Aceitar pulso 12 V/open-collector sem sobretensão |
| Chave fail-safe | Relé automotivo NC ou MOSFET N-channel ≥60 V/≥20 A (DPAK/TO-263) com **gate puxado a +12 V por resistor** (Vgs ≤ 20 V) | Default = condução passiva; MCU só puxa LOW para intervir; watchdog de hardware força default |
| Proteção aduators | TVS/snubber D-S na bobina, fusível próprio na bomba | Absorver flyback 300–400 V e inrush |
| Conectores/fios | 33 vias fêmea + macho selados com trava; 14–16 AWG em 12/23/25/1/28; 20–22 AWG em sinais | Corrente da bomba e retornos sem aquecimento |

## Regras de fail-safe (obrigatórias)

1. **Default passivo por hardware:** placa sem energia, em reset, brownout ou OTA interrompida = `12`, `23`, `25` **condutivos**. MOSFET comum com Vgs=0 fica **aberto** — por isso o gate precisa de pull-up a +12 V (condução passiva) ou relé NC; validar com osciloscópio antes de ligar na moto.
2. **Watchdog de hardware (IWDG) + supervisor externo** que force o gate ao estado passivo independente de firmware.
3. **Supervisor de CKP:** fallback em **2–3 períodos de dente (20–50 ms)**, não 200 ms (a 6000 RPM, 200 ms são ~20 voltas sem proteção).
4. **Sem corte brusco em via pública:** o corte de ignição documentado em 24/12 deixou a moto sem força ao manter `twoStep=ON` com limite em 8400 RPM. Two Step só em bancada/pista fechada.
5. **Fase 2 não altera largura de pulso nem avanço:** chave em série só **bloqueia** pulsos. Aumentar/reduzir injeção ou ignição exige re-driver ativo do sinal, outro nível de risco e calibração em dinâmometro.
6. **Fase 1 não toca em 12/23/25:** somente derivações de leitura.
7. **Isolamento de terras:** ponto estrela único no GND da bateria/ECU, com retornos dedicados para potência (1/28) e referência de sensores (7/20/29/31), filtro RC/TVS por entrada.

## Extensão do protocolo BLE para o app

Manter `TFAD` (20 bytes) intacto e acrescentar frame opcional com **código próprio** (não `A`, que é ACK em `PROTOCOL.md`), usando mesmo checksum `(-sum)&0xFF`:

```
TF A V <len=10> [kmh_hi, kmh_lo, ect, iat, map_hi, map_lo, vss_hi, vss_lo, tps_flag, flags] <checksum>
```

- `kmh`: `u16` BE em 0,1 km/h · `ect`: `int8` °C · `iat`: `int8` °C (ou offset +40, documentar) · `map`: `u16` BE kPa
- `vss`: `u16` BE Hz · `tps_flag`: `u8` TPS % · `flags`: bit 0 VSS válido, bit 1 ECT válido, bit 2 IAT válido, bit 3 MAP válido, bit 4 TPS válido, bit 5 intervenção ativa

No app: estender `Telemetry` e exibir `km/h`, `ECT`, `IAT`, `MAP` no Cockpit **somente** quando o bit de flag corresponder; caso contrário `--`.

## Calibração e ensaios de bancada

1. **Antes de desenhar o PCB:** registrar com osciloscópio ≥100 MHz + sonda diferencial: tipo do CKP (VR ou Hall), contagem de dentes, RPM máxima, amplitude do VSS no pino 27, impedância/polaridade de 12/23/25, largura de pulso do bico em marcha lenta, tensão de flyback da bobina, valor do pull-up interno nos pinos 11 e 22 (NTC), curva do MAP e se o pino 6 é comutado pela ignição.
2. **Fórmula do VSS:** `km/h = 3,6 × 2π × r[m] × Hz / (pulsos_por_volta_do_eixo × relação_final)` quando o sensor conta no eixo de saída da caixa; validar contra GPS.
3. **NTC:** medir `R25` e `Beta` de IAT e ECT separadamente, junto com o pull-up da ECU, antes de converter ADC → °C.
4. **MAP/TPS ratiométricos:** normalizar `V_sinal / V_ref(pino 8)` para compensar queda do +5 V.
5. **Ensaios elétricos:** ISO 7637-2 / ISO 16750-2 (load dump, pulso negativo, crank drop 6–9 V), polaridade reversa, −40…85 °C, vibração, resets, brownouts, OTA interrompida e perda de CKP.
6. **Critério de aceitação da Fase 1:** 0 DTC e formas de onda idênticas às da ECU sozinha antes de qualquer intervenção.

## Etapas de execução

1. Bancada de caracterização da ECU original (todas as formas de onda e tensões acima).
2. Pass-through passivo 33 vias → testar na moto sem alteração de comportamento.
3. Fase 1: placa de leitura + BLE → frame `TFAE`/`TFAE`-substituído → app mostra km/h, ECT, IAT e MAP reais.
4. Fase 2: chaves fail-safe em 12/23/25, Two Step com supervisor de CKP, somente após validação de fail-safe em bancada e pista fechada.
5. Somente se necessário: projeto standalone completo (substituição da ECU), com drivers de potência, strategy de partida/aquecimento e calibração em dinâmometro.

## Avisos

- Intervir em injeção/ignição pode afetar garantia, emissões e segurança; usar bancada, fusível e pista fechada.
- Não ligar 12 V diretamente em pino 3,3 V do MCU.
- Não interromper os pinos `6`, `1`, `28`, `8`, `3`, `26` em nenhuma fase.
