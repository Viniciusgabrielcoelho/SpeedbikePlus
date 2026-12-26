# Speedbike+ · Design System e Arquitetura

Documento de fundação do app. As telas ainda são placeholders funcionais; o
objetivo aqui é fixar tokens, tipos, estado, navegação e a camada BLE antes das
próximas fases.

## 1. Design System

Tema escuro único (ambiente de oficina/paddock), definido em
`src/theme/index.ts`.

### Cores

| Token        | Valor     | Uso                                  |
| ------------ | --------- | ------------------------------------ |
| `bg`         | `#0B0C0E` | Fundo geral                          |
| `surface`    | `#17181B` | Cards, tab bar, headers              |
| `surfaceAlt` | `#212429` | Botões secundários, chips            |
| `border`     | `#2A2D33` | Bordas e divisores                   |
| `primary`    | `#00E676` | Ação principal, valores em destaque   |
| `danger`     | `#FF3B30` | Erros e ações destrutivas            |
| `warning`    | `#FFB300` | Atenção, estados provisórios          |
| `text`       | `#F2F3F5` | Texto principal                      |
| `muted`      | `#8A8F98` | Texto secundário                     |

Derivados: `onPrimary`, `overlay`, `primaryMuted`, `dangerMuted`,
`warningMuted`.

### Espaçamento

`xs 4 · sm 8 · md 12 · lg 16 · xl 24 · xxl 32`

### Raios

`sm 8 · md 12 · lg 16 · pill 999`

### Tipografia

- `title`: 24 / 700
- `subtitle`: 18 / 600
- `body`: 15 / 400 (line-height 22)
- `caption`: 12 / 500 (letter-spacing 0.3)

### Componentes (`src/components`)

`Button` (primary, secondary, ghost, danger), `Card`, `Input`, `Badge`,
`Screen` (SafeArea + scroll opcional), `ModalSheet`, `SliderRow` e `StatTile`.

## 2. Arquitetura de Pastas

```
speedbike-app/
├── App.tsx                      # SafeAreaProvider + RootNavigator
├── index.js                     # registro do app
├── android/ · ios/              # projetos nativos gerados pela CLI
├── docs/
│   └── DESIGN.md
└── src/
    ├── theme/                   # tokens do design system
    ├── types/                   # domínio (moto, mapas, settings, segurança…)
    ├── store/                   # zustand + persist(AsyncStorage)
    │   ├── useAuthStore.ts
    │   ├── useDeviceStore.ts
    │   ├── useSettingsStore.ts
    │   ├── useMapsStore.ts
    │   ├── useSecurityStore.ts
    │   └── useHistoryStore.ts
    ├── services/
    │   └── ble/
    │       ├── SpeedbikeBleService.ts   # contrato + tipos
    │       ├── bleTransport.ts          # BLE real (ble-plx)
    │       ├── mockTransport.ts         # simulador
    │       └── index.ts                # fábrica + flag de build
    ├── navigation/
    │   ├── RootNavigator.tsx
    │   └── types.ts
    ├── components/
    ├── screens/
    └── utils/                    # id, base64, ascii
```

### Navegação

- **Root stack** (`RootStackParamList`): decide entre Walkthrough, Auth
  (Login/SignUp) e Main.
- **Main tabs** (`MainTabParamList`): Dashboard, Maps, Garage, Config, Profile.
- **Modais**: DevicesModal, PasswordModal e SliderModal, apresentados com
  `presentation: 'modal'`.
- Telas secundárias: History, Maintenance, Settings, About, Terms, Support.

### Estado

Todos os stores usam `zustand` + `persist` com `AsyncStorage`:

- **auth**: usuário local, walkthrough concluído. Sem backend nesta fase.
- **device**: último módulo conectado (persistido) + telemetria (volátil).
- **settings**: `rpmMax`, `twoStep`, `ignitionInverted`, `lambdaOff`,
  `gearShiftRpm`.
- **maps**: mapa original, mapa 1, mapa 2, mapas privados e mapa ativo;
  ações de trocar, bloquear/desbloquear, apagar e editar célula.
- **security**: PIN de 6 dígitos via hash FNV-1a com salt, estado de bloqueio
  e tentativas falhas.
- **history**: até 200 eventos locais (conexão, comando, mapa, segurança,
  manutenção).

> Observação de segurança: o hash do PIN é apenas uma proteção local simples.
> Não é criptografia forte; a evolução prevista é usar `react-native-keychain`
> ou equivalente.

## 3. Camada BLE

### Contrato

`SpeedbikeBleService` (`src/services/ble/SpeedbikeBleService.ts`):

```ts
scan(timeoutMs?): Promise<DeviceInfo[]>
connect(deviceId): Promise<DeviceInfo>
disconnect(): Promise<void>
sendCommand(command): Promise<SpeedbikeResponse>
onTelemetry(listener): () => void
onConnectionChange(listener): () => void
isConnected(): boolean
// operações do protocolo real
getModuleInfo(): Promise<ModuleInformation | null>
readModuleConfig(): Promise<ModuleConfig | null>
writeModuleConfig(config): Promise<boolean>
readMap(kind, index): Promise<ModuleMapRead | null>
writeMap(kind, currentMap, values): Promise<boolean>
authenticate(password): Promise<boolean>
checkPasswordRequired(): Promise<boolean>
switchMap(mapIndex): Promise<boolean>
readButtonConfig(): Promise<ButtonConfig | null>
resetModule(): Promise<boolean>
```

### Transportes

1. **`bleTransport.ts` (padrão)** — usa `react-native-ble-plx` com o protocolo
   capturado do módulo real: serviço `0xFFF0`, notificação `0xFFF1`, escrita
   `0xFFF2`, frames `TF` com checksum, fila de requisições/respostas e stream de
   telemetria `TFAD`.
2. **`mockTransport.ts`** — simula o módulo sem hardware (telemetria a cada
   1 s e respostas simuladas). Ativado com `USE_MOCK_BLE = true`.
3. **`protocol.ts`** — codec puro (frames, parsers, builders, senha derivada da
   série), testado em `__tests__/protocol.test.ts`.

`index.ts` escolhe o transporte pela flag `USE_MOCK_BLE`.

### Protocolo

Capturado do app oficial e documentado em [`PROTOCOL.md`](PROTOCOL.md):
formato dos frames, checksum, comandos, parsers das respostas (informações,
telemetria, configurações, mapas, botão) e payloads de escrita.

Escritas (mapa/configuração) foram reconstruídas do bundle e **ainda não
validadas em hardware**; leituras e telemetria foram validadas na captura.

### Permissões Android

`AndroidManifest.xml` já declara `BLUETOOTH_SCAN`, `BLUETOOTH_CONNECT`
(Android 12+) e permissões legadas de Bluetooth/localização (até Android 11).
O pedido em runtime será implementado junto com o fluxo real.

## 4. Próximas fases

- Implementar profundidade das telas (mapas editáveis, gráficos, garagem
  persistida).
- Validar em hardware as escritas (mapa/configuração) e o envio de OTA.
- Build Android assinado + testes em dispositivo.
- PIN com armazenamento seguro e bloqueio por tentativas.
