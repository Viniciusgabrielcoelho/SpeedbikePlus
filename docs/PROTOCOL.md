# Protocolo do módulo Speedbike

Documento gerado a partir da **engenharia reversa do app oficial** (`com.speedbike`
3.1.10) e de uma **captura real de tráfego BLE** (log HCI snoop do Android,
módulo `SPEEDBIKE_XXXXXX`, conexão feita em 17/12/2026).

> O que está marcado como **(capturado)** veio do tráfego real.
> O que está marcado como **(rebuild)** foi lido no bundle descompilado do app
> oficial (Hermes) e ainda não foi validado em hardware.

## 1. GATT

Serviços descobertos na conexão:

| Serviço | Característica | Propriedades | Uso |
| --- | --- | --- | --- |
| `0000FFF0-0000-1000-8000-00805F9B34FB` | `0000FFF1-…` | Read + Notify | Módulo → app (respostas e telemetria) |
| | `0000FFF2-…` | Read + Write | App → módulo (comandos) |
| | `0000FFF3-…` | Write + Notify | Canal secundário |
| `00010203-0405-0607-0809-0A0B0C0D1912` | `00010203-…-0A0B0C0D2B12` | Write, Write Without Response | Aparentemente OTA/firmware |

- O módulo anuncia o serviço `0xFFF0` no advertising e o nome
  `SPEEDBIKE_<id>` (endereço BLE aleatório, muda a cada conexão).
- O app oficial solicita MTU 203 e habilita notificações na `FFF1`
  (escrita `01 00` no CCCD).
- O stream de telemetria (`TFAD`) chega continuamente pela `FFF1` após a conexão.

## 2. Formato dos frames

```
54 46 <op> <cmd> <len> <payload…> <checksum>
```

- `54 46` = `"TF"` (header)
- `op`: `R`(0x52)=GET, `W`(0x57)=POST, `A`(0x41)=ACK, `N`(0x4E)=NACK
- `cmd`: letra do comando (ver abaixo)
- `len`: quantidade de bytes do payload
- `checksum`: `(0x100 - (soma de todos os bytes anteriores & 0xFF)) & 0xFF`
  (complemento de dois da soma, confirmado em 246 frames reais)

Exemplo real: `54 46 52 49 01 01 C9` = `TF` `R`(GET) `I`(informações) `len=1` `[01]` `checksum=C9`.

## 3. Comandos

| Letra | Código | Significado |
| --- | --- | --- |
| `I` | 0x49 | informações do módulo |
| `D` | 0x44 | dashboard/telemetria |
| `H` | 0x48 | headers |
| `B` | 0x42 | bootloader |
| `F` | 0x46 | bootloader finalizado |
| `s` | 0x73 | status do mapa atual (troca de mapa) |
| `T` | 0x54 | TPS atualizado |
| `R` | 0x52 | RPM |
| `P` | 0x50 | two step |
| `p` | 0x70 | pops and bangs |
| `L` | 0x4C | lista |
| `c` | 0x63 | configurações gerais |
| `M` | 0x4D | mapas |
| `K` | 0x4B | configuração do botão |
| `m` | 0x6D | mapa completo |
| `X` | 0x58 | senha |
| `x` | 0x78 | botão |
| `b` | 0x62 | bloqueio |
| `E` | 0x45 | erro |
| `Z` | 0x5A | reset |
| `t` | 0x74 | bloqueio de mapa |
| `A` | 0x41 | ack |

Frames observados do app oficial: `I`(get), `X`(post), `M`(get/post),
`s`(post), `c`(get/post), `b`(post), `K`(get), `t`(post), `B`(post),
`A`(post), `T`(get/post), `S`(post), `Z`(post).

## 4. Respostas (parsers) - (rebuild)

### TFAI - informações do módulo (36 bytes)

`modelo(4) software(4) hardware(3) lote(10) série(14) ambiente(1)`

- `modelo`: 4 caracteres crus
- `software`/`hardware`: dígitos exibidos com ponto (`0.2.2.7`, `1.0.1`)
- `série`: 14 caracteres (ex.: `TS012901250046`) - usado para derivar a senha

### TFAD - telemetria (20 bytes)

| Bytes | Campo | Unidade |
| --- | --- | --- |
| 0-1 | injeção | ÷1000 = ms |
| 2-3 | RPM | rpm |
| 4-5 | TPS | % |
| 6-7 | bateria | ÷10 = V |
| 8-9 | sonda lambda | bruto |
| 10-11 | temperatura do óleo | °C |
| 12 | shiftlight | — |
| 13-14 | TPS bruto | ×0,0048828125 = V |
| 15 | mapa atual | índice |
| 16-17 | correção de injeção | ÷1000 = ms |
| 18 | índice TPS | — |
| 19 | índice RPM | — |

### TFAc - configurações gerais (13 bytes)

`rpmLimite(1) rpmMax(2) shiftlight(1) shiftRpm(2) pops(1) twoStep(1) ignição(1) combustível(1) intervalo(1) twoStepRpm(2)`

Todos os campos u16 são **big-endian**.

### TFAM - segmento de mapa

`typeMap(1) currentMap(1) células(N) currentFuel(2) fuel(2) rpm(2) sonda(1)`

- Cada célula chega com viés **+100** (o app oficial subtrai 100).
- Cada segmento traz 30 células (payload de 39 bytes).

### TFAm - mapa completo

`currentMap(1) typeMap(1) linhas(1) colunas(1) dados(…)`

### TFAx - configuração do botão (6 bytes)

`brilho(1) função(1) mapaOriginal(1) mapa1(1) mapa2(1) functionMap(1)`

Função: `0=twoStep 1=pops 2=rpm`.

## 5. Escritas

### Mapa (TFWM)

```
payload = [ignição ? 1 : 0, mapaAtual, ...células+100]
TF W M <len> <payload> <checksum>
```

### Configurações gerais (TFWc)

```
[0] rpmLimitAtivo           [1-2] rpmMax (BE)
[3] shiftlightAtivo         [4-5] shiftRpm (BE)
[6] popsAtivo               [7] twoStepAtivo
[8] twoStepIgnição×10       [9] twoStepCombustível×10
[10] twoStepIntervalo×10    [11-12] twoStepRpm (BE)
```

### Senha (TFWX)

- Verificar se há senha: `payload = [10]`
- Autenticar: `payload = [12, ...dígitos]` (ex.: senha `135790` → `[12,1,3,5,7,9,0]`)
- Bloqueio de mapa: `payload = [ação, ...senha, ...ids]` (0 desbloquear, 1 bloquear, 2 apagar)

### Outras

- Troca de mapa: `TFW s [índice]` (0 original, 1 mapa 1, 2 mapa 2)
- Reset: `TFW Z [...senha]`
- Bootloader: `TFW A [1]` (inicia OTA), depois frames `0x55 0xF3` no canal de firmware

## 6. Senha derivada da série

```
senha = inverter( (parseInt(série[4..8]) + parseInt(série[-4:])) % 10000, 4 dígitos )
```

Exemplo: série `TS012901230045` → `2901 + 45 = 2946` → `"2946"` invertido → `"6492"`.

## 7. Sequência típica de conexão (capturada)

1. Conectar e descobrir serviços.
2. Solicitar MTU 203 (opcional).
3. Habilitar notificações na `FFF1` (CCCD `01 00`).
4. `TFRI [1]` → `TFAI` (informações).
5. `TFWX [10]` → verificação de senha.
6. `TFRM [1]`, `TFRM [2]`, … → `TFAM` (segmentos do mapa).
7. `TFRc [1]` → `TFAc` (configurações).
8. `TFRK [1]` → `TFAx`/`TFAb` (botão/bloqueio).
9. A partir daí o módulo passa a enviar `TFAD` continuamente.

## 8. Ferramentas usadas

- `parse_btsnoop.py` - parser do log HCI (btsnoop H4 → L2CAP → ATT) que
  gerou a tabela GATT e os frames acima.
- `analyze_frames.py` - agrupamento/decodificação das frames `TF*`.
- O bundle do app oficial foi descompilado com `hermes-dec`
  (`hbc-decompiler`) para ler as constantes e os parsers.
