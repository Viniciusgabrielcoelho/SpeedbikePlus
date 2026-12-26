# Speedbike+

App React Native (TypeScript) para controle do módulo de injeção eletrônica de
motos: telemetria, mapas de injeção/ignição, garagem, configurações e histórico.

Nesta versão o app já tem as telas implementadas e funcionando com dados
locais: navegação, design system, stores (zustand + AsyncStorage) e camada BLE
com simulador. A comunicação real com o módulo ainda depende da captura do
protocolo (veja [Limitações conhecidas](#limitações-conhecidas)).

## Requisitos

- Node.js >= 22.11 (o ambiente tem Node 24)
- npm
- Para build Android: **Android Studio + Android SDK**, JDK 17+ e um
  emulador/dispositivo. Neste ambiente o Android SDK e o JDK 21 estão
  instalados e o APK release já foi compilado e instalado no aparelho
  (`android/app/build/outputs/apk/release/app-release.apk`).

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
npm test             # jest (usa o transporte BLE simulado)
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
├── features/     # blocos por área: account, config, dashboard, garage,
│                 # history, maintenance, maps, security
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
  desbloquear). O `PinEntryModal` é reaproveitado pelo Painel e pelos Mapas.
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

- **Escritas no módulo real não validadas**: o protocolo de leitura está
  documentado e o de escrita foi reconstruído do app oficial
  (`docs/PROTOCOL.md`), mas gravar mapa/configuração em hardware real exige
  validação em ambiente controlado.
- **Permissões mockadas**: a lista de permissões no Painel é estática
  (`MOCK_PERMISSIONS`) e Ajustes apenas abre os ajustes do sistema; não há
  pedido real de permissão Android/iOS no fluxo.
- **Velocidade não vem do módulo**: o `TFAD` não traz velocidade; o gauge usa 0
  até existir uma fonte (GPS ou razão de marcha).
- **Atualização de firmware simulada**: o canal OTA (`0x2b12`) foi identificado,
  mas o fluxo de gravação de firmware não foi implementado.
- **Autenticação, PIN e dados locais**: sem backend; o PIN usa hash local
  simples (FNV-1a), não substitui armazenamento seguro do sistema.
