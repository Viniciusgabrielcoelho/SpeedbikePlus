# Speedbike+

[![License: MIT](https://img.shields.io/badge/license-MIT-00c853?style=flat-square)](LICENSE)
[![Release](https://img.shields.io/github/v/release/Viniciusgabrielcoelho/SpeedbikePlus?style=flat-square)](https://github.com/Viniciusgabrielcoelho/SpeedbikePlus/releases)
[![Downloads](https://img.shields.io/github/downloads/Viniciusgabrielcoelho/SpeedbikePlus/total?style=flat-square)](https://github.com/Viniciusgabrielcoelho/SpeedbikePlus/releases)
[![Stars](https://img.shields.io/github/stars/Viniciusgabrielcoelho/SpeedbikePlus?style=flat-square)](https://github.com/Viniciusgabrielcoelho/SpeedbikePlus/stargazers)
[![Tests](https://img.shields.io/badge/tests-59%2F59%20passing-brightgreen?style=flat-square)](#testes-lint-e-tipos)
[![Platform](https://img.shields.io/badge/platform-Android%20%7C%20iOS-blue?style=flat-square)](#como-rodar)

> 📱 **Página do projeto:** https://viniciusgabrielcoelho.github.io/SpeedbikePlus/
> ⬇ **Baixar APK:** [SpeedbikePlus-v1.0.apk](https://github.com/Viniciusgabrielcoelho/SpeedbikePlus/releases/latest/download/SpeedbikePlus-v1.0.apk)

App React Native (TypeScript) para controlar o módulo de injeção eletrônica
Speedbike por BLE: telemetria ao vivo, Two Step, mapas, cockpit com mapa real e
configurações salvas no aparelho.

O protocolo `TF` foi capturado do módulo real e está documentado em
[`docs/PROTOCOL.md`](docs/PROTOCOL.md). `USE_MOCK_BLE = false`: a conexão usa o
transporte BLE real.

## 📸 Telas do app

| Painel | Cockpit | Mapas |
|--------|---------|-------|
| ![Painel](docs/screenshots/novo_01_painel.png) | ![Cockpit](docs/screenshots/novo_02_cockpit.png) | ![Mapas](docs/screenshots/novo_03_mapas.png) |

| Configurações | Perfil | Dispositivos |
|---------------|--------|--------------|
| ![Config](docs/screenshots/novo_04_config.png) | ![Perfil](docs/screenshots/novo_05_perfil.png) | ![Dispositivos](docs/screenshots/novo_07_devices.png) |

| Ajustes |
|---------|
| ![Ajustes](docs/screenshots/novo_06_ajustes.png) |

## Requisitos

- Node.js >= 22.11
- npm
- Android: Android SDK, JDK 17+ e dispositivo/emulador. O caminho do SDK fica em
  `android/local.properties` (`sdk.dir`).

Build release Android (arm64-v8a + armeabi-v7a):

```powershell
cd android
$env:Path = "C:\Program Files\nodejs;" + $env:Path
.\gradlew.bat assembleRelease --no-daemon "-PreactNativeArchitectures=arm64-v8a,armeabi-v7a"
```

O APK sai em `android/app/build/outputs/apk/release/app-release.apk` e é
assinado com `debug.keystore` (distribuição manual, não Play Store).

## Como rodar

```bash
npm install
npm start          # Metro bundler
# em outro terminal, com emulador/dispositivo Android configurado:
npm run android
```

No iOS (macOS):

```bash
cd ios && bundle install && bundle exec pod install && cd ..
npm run ios
```

### Testes, lint e tipos

```bash
npm test             # 10 suites / 59 testes: protocolo, BLE real, emergência, segurança, sync, alertas, mapas
npx eslint src App.tsx
npx tsc --noEmit
```

## Estrutura

```
src/
├── theme/        # tokens (cores, spacing, radius, tipografia)
├── types/        # Motorcycle, DeviceInfo, InjectionMap, IgnitionMap, ...
├── store/        # zustand + AsyncStorage (auth, device, settings, maps,
│                 # security, history, garage, maintenance)
├── services/ble/ # contrato, transporte BLE real, simulador e fábrica
├── navigation/   # RootNavigator + tipos das rotas
├── components/   # Button, Card, Input, Badge, Screen, ModalSheet, ...
├── features/     # blocos por área: account, cockpit, config, dashboard,
│                 # garage, history, maintenance, maps, security
├── screens/      # 17 telas/modais
└── utils/
```

Detalhes de design system, arquitetura e camada BLE em
[`docs/DESIGN.md`](docs/DESIGN.md).

## Funcionalidades por tela

### Entrada

- **Walkthrough** (`WalkthroughScreen`): três slides de apresentação
  (conexão, mapas/ajustes, segurança) exibidos apenas no primeiro uso.
- **Login** (`LoginScreen`): entrada com e-mail e senha, validação de campos e
  conta armazenada localmente.
- **Cadastro** (`SignUpScreen`): criação de conta local com nome, e-mail, senha
  e confirmação, com validações.

### Abas principais

- **Painel** (`DashboardScreen`): status da conexão BLE
  (conectar/desconectar/ping), medidor de RPM, telemetria ao vivo (velocidade,
  temperatura, bateria da moto e do módulo), aviso de troca de marcha, widget
  de bateria com atalho para manutenção, permissões necessárias, mapa ativo e
  banner de segurança com desbloqueio por PIN.
- **Mapas** (`MapsScreen`): grade do mapa de injeção/ignição em edição,
  edição de célula por slider, funções rápidas (RPM máximo, Two Step, sonda),
  troca de mapa, mapas privados (criar, renomear, duplicar, excluir),
  bloqueio/desbloqueio de mapa com PIN e envio do acerto ao módulo com
  progresso.
- **Garagem** (`GarageScreen`): cadastro, edição e exclusão de motos (modelos
  Honda), definição da moto principal e persistência no aparelho.
- **Config** (`ConfigScreen`): RPM máximo, Two Step (com aviso de conflito),
  opções de ignição (inversão e sonda), aviso de troca de marcha, mapeamento
  de botões, manutenção do módulo, atualização de firmware e seção de
  segurança.
- **Perfil** (`ProfileScreen`): dados da conta local, edição de nome/e-mail,
  moto principal (lida da garagem), atalhos para histórico e ajustes, e saída
  da conta.

### Telas empilhadas

- **Histórico** (`HistoryScreen`): registros agrupados por dia, filtros por
  tipo, opção de ocultar e limpar o histórico.
- **Manutenção** (`MaintenanceScreen`): agenda por moto com status (vencida,
  próxima, ok), odômetro atual, registro de manutenção e dicas.
- **Ajustes** (`SettingsScreen`): preferências do aparelho (notificações,
  lembretes, som/vibração), atalhos de permissões do sistema, idioma/tema
  fixos, limpeza total de dados do app e saída da conta.
- **Sobre** (`AboutScreen`): descrição do app, créditos, tecnologia e versão.
- **Termos** (`TermsScreen`): termos de uso em seções.
- **Suporte** (`SupportScreen`): FAQ e canais de contato (WhatsApp e e-mail).

### Modais

- **Dispositivos** (`DevicesModal`): busca e lista de módulos BLE, conexão,
  indicação de sinal e reconexão ao último dispositivo.
- **Segurança** (`PasswordModal`): PIN de 6 dígitos (criar, trocar, bloquear e
  desbloqueiar). O `PinEntryModal` é reaproveitado pelo Painel e pelos Mapas.
- **Ajuste fino** (`SliderModal`): slider numérico com passo, precisão e
  entrada manual para ajustar parâmetros.

## Dados locais

Conta, preferências, mapas, histórico, garagem, manutenção e PIN ficam no
aparelho via `AsyncStorage`. Não há backend: ao limpar os dados ou desinstalar,
essas informações são perdidas.

## Camada BLE

O **protocolo do módulo Speedbike foi capturado e documentado** em
[`docs/PROTOCOL.md`](docs/PROTOCOL.md): frames `TF` com checksum, serviço
`0xFFF0` (notificação `0xFFF1`, escrita `0xFFF2`), telemetria contínua,
configurações, mapas e senha.

Por padrão o app usa o **transporte real** (`USE_MOCK_BLE = false` em
`src/services/ble/index.ts`). Para usar o simulador sem hardware, troque a flag
para `true`. O transporte real (`bleTransport.ts`) implementa o protocolo
capturado; o envio de mapas e gravação de configurações pela interface ainda
precisa ser validado em ambiente controlado antes do uso em moto.

## Aviso

Este app não substitui o manual do fabricante. Alterações de parâmetros podem
danificar o motor; valide sempre em ambiente controlado.

## Limitações conhecidas

- **Escritas no módulo real não validadas em bancada**: a leitura e o protocolo
  `TF` estão documentados em [`docs/PROTOCOL.md`](docs/PROTOCOL.md); as
  escritas de mapa/configuração foram reconstruídas do app oficial e ainda
  exigem validação em ambiente controlado antes do uso na moto.
- **Sensores do módulo**: `TFAD` traz RPM, TPS, tensão do TPS, sonda lambda,
  temperatura do motor, tensão, injeção, correção de injeção, shiftlight e mapa
  ativo. Não traz velocidade, marcha, ODO, MAP, IAT, combustível nem autonomia;
  esses campos aparecem como `--` no app. O plano para lê-los direto do chicote
  está em [`docs/PIGGYBACK_FACTOR150.md`](docs/PIGGYBACK_FACTOR150.md).
- **Mapas**: a grade do app usa valores percentuais sintéticos enquanto não há
  importação do mapa real do módulo. O envio grava só o delta sobre o mapa lido
  do módulo e confere a releitura quando o mapa de destino está ativo.
- **Atualização de firmware e manutenção do módulo**: o canal OTA (`0x2b12`)
  foi identificado, mas os fluxos de gravação de firmware, reset e apagar dados
  ainda são demonstrações locais, sem gravação no módulo.
- **Permissões**: o Painel consulta o status real no sistema via
  `PermissionsAndroid.check` (Bluetooth/Localização) e atualiza ao voltar para
  o primeiro plano; o pedido ativo ainda é feito abrindo os ajustes do sistema,
  não por um fluxo de `requestPermissions` dedicado.
- **BLE em segundo plano**: sem serviço foreground; a telemetria exige o app em
  primeiro plano.
- **Segurança local**: sem backend. A senha do módulo fica criptografada no
  AndroidKeyStore (`AES/GCM/NoPadding`, com migração automática de valores
  antigos do AsyncStorage) e o PIN usa `PBKDF2WithHmacSHA256` com salt único e
  lockout progressivo (o hash FNV-1a legado é migrado automaticamente no uso).
  A conta local usa hash FNV-1a apenas para validação de e-mail/senha de
  entrada, não para o PIN nem para a senha do módulo.
- **Mapas, rotas e privacidade**: o Cockpit usa MapLibre + OpenFreeMap
  (`© OpenStreetMap · OpenFreeMap`), sem chave de API. Ao traçar rota, o destino
  e a posição do GPS são enviados aos serviços públicos Nominatim e OSRM; evite
  traçar rotas se não concordar com esse envio.

## Licença

MIT — veja [LICENSE](LICENSE).
