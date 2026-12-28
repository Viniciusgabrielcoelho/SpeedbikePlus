# GitNexus Exploring Report: SpeedbikePlus Auth Flow

**Project**: speedbike-app  
**Branch**: work/audit-fixes  
**Commit**: 97746e3  
**Explored files**:
- `src/features/dashboard/useBleSession.ts` (main auth session hook)
- `src/services/ble/bleTransport.ts` (BLE transport implementation)
- `src/services/ble/mockTransport.ts` (mock transport)
- `src/services/ble/protocol.ts` (protocol constants/payloads)
- `src/store/useSettingsStore.ts` (module password store)
- `src/store/useAuthStore.ts` (user auth store)
- `src/features/dashboard/useSafetyAlerts.ts` (safety alerts)
- `src/features/dashboard/useTwoStepCutLog.ts` (two-step cut logger)
- `src/screens/DashboardScreen.tsx` (UI consumer)
- `src/screens/CockpitScreen.tsx` (UI consumer)
- `__tests__\passwordDetection.test.ts` (auth flow tests)

---

## 1. Complete Auth Flow: Connection → Telemetry

### Entry Points

| Point | Source | Description |
|-------|--------|-------------|
| `connect(deviceId)` | `useBleSession.ts:159` | Initiates BLE connection via `bleService.connect()` |
| `connectLast()` | `useBleSession.ts:246` | Reconnects to last known device |
| `onConnectionChange` callback | `useBleSession.ts:135` | BLE service emits connection events |
| `onTelemetry` callback | `useBleSession.ts:134` | BLE service emits telemetry data |

### Flow Diagram: Connection → Auth Evaluation → Telemetry

```
connect(deviceId)
    │
    ├─── bleService.connect(deviceId) ──────┐
    │                                       │
    │                               emitConnection(true, info)
    │                                       │
    └──────► setConnectedDevice(info) ──────┘
                │
                ▼
       beginAuthEvaluation(info)          │
                │                           │
                ▼                           ▼
     invalidateAuthCheck()       scheduleSilenceFallback()
                │                           │
                ▼                           ▼
     checkPasswordRequired()      setModuleAuthRequired(true) [timer]
                │
                ▼
       ┌─────────────────────────────────────┐
       │  required === null?                  │
       │  │                                   │
       │  └─ trySavedPassword() ──► if ok:   │
       │         setModuleAuthRequired(false)│
       │              return                 │
       │                                   │
       │  └─ scheduleSilenceFallback() │
       │       (timer 3500ms)            │
       │                                   │
       │  required === true:               │
       │  │                               │
       │  └─ trySavedPassword() ──► if ok: │
       │         checkPasswordRequired() │
       │         setModuleAuthRequired(    │
       │           stillRequired)          │
       │                                   │
       │  └─ setModuleAuthRequired(required)│
       └─────────────────────────────────────┘
                │
                ▼
   setModuleAuthRequired(true) → renders ModulePasswordModal in DashboardScreen
                │
                ▼
   User enters password → submitModulePassword(password)
                │
                ▼
   bleService.authenticate(password)
                │
                ▼
   if ok: setModuleAuthRequired(false), save password via useSettingsStore
   if fail: show error "Senha recusada pelo módulo"
                │
                ▼
   Module unlocks → telemetry stream begins (TFAD frames)
                │
                ▼
   bleService.hasRecentTelemetry(4000) → clears authRequired after first telemetry

### Exit Points

| Exit | Destination | Condition |
|------|-------------|-----------|
| `moduleAuthRequired = false` | Module unlocked, telemetry flows | After successful auth or saved password accepted |
| `moduleAuthRequired = true` | Password modal shown | When module requires password and no saved password works |
| `disconnect()` | Auth state cleared | `invalidateAuthCheck()` + `setModuleAuthRequired(false)` |
| `connect()` re-called | Auth check re-evaluated | `invalidateAuthCheck()` called before new connection |

---

## 2. checkPasswordRequired Flow vs Silence Fallback

### `checkPasswordRequired()` Path (Explicit Protocol Response)

1. `beginAuthEvaluation()` calls `bleService.checkPasswordRequired()` [line 88]
2. Transport sends `TFWX` frame with `PASSWORD_CHECK_PAYLOAD` = `[10]` (code 10 = "check if password required")
3. Module responds with ACK + payload[0] = 1 if password required, 0 if not
4. **Result**: `required` boolean from BLE response

### Silence Fallback Path (Inference by Silence)

1. If `checkPasswordRequired()` throws/returns null → fallback engages
2. `trySavedPassword()` checks `useSettingsStore.modulePassword`
3. If no saved password → `scheduleSilenceFallback()` starts 3500ms timer
4. Timer fires → if `!bleService.hasRecentTelemetry(4000)` → `setModuleAuthRequired(true)`
5. **Rationale**: If no telemetry arrives within 3.5s after connection, module likely requires password

### Decision Matrix

| `checkPasswordRequired()` Result | `trySavedPassword()` Result | Action |
|--------------------------------|---------------------------|--------|
| `true` (module requires password) | N/A | `setModuleAuthRequired(true)` |
| `true` | Saved password accepted | `setModuleAuthRequired(false)`, save password |
| `true` | Saved password rejected | `setModuleAuthRequired(true)` (modal stays) |
| `false` (no password required) | N/A | `setModuleAuthRequired(false)` |
| `null` (timeout/error) | Saved password accepted | `setModuleAuthRequired(false)` |
| `null` | No saved password | `scheduleSilenceFallback()` |
| `false` | No saved password, no telemetry | `scheduleSilenceFallback()` then `setModuleAuthRequired(true)` |
| `false` | Saved password present but invalid | Falls through to silence fallback |

---

## 3. authenticate Flow and Password Handling

### `submitModulePassword(password)` Flow

1. `setAuthenticatingModule(true)` + clear error
2. `bleService.authenticate(password)` → sends `TFWX` frame with `buildPasswordAuthPayload(password)` = `[12, digit1, digit2, digit3, digit4/5/6]`
3. Module responds with ACK + payload[0] = 1 if accepted
4. **On success** (`ok = true`):
   - `useSettingsStore.getState().setModulePassword(password)` → saves to secure storage
   - `setModuleAuthRequired(false)` → hide modal
   - History entry: "Módulo autenticado - Senha aceita; telemetria liberada."
5. **On failure** (`ok = false`):
   - `setError('Senha recusada pelo módulo. Confira e tente novamente.')`
   - Authenticating state remains false, modal stays open
6. **On exception**:
   - `setError('Falha ao enviar a senha ao módulo.')`
   - Same UI behavior as failure

### Password Format Validation

- Regex: `/^\d{4,6}$/` (4 to 6 digits)
- `buildPasswordAuthPayload()` in `protocol.ts:427` throws if invalid
- Mock transport: `authenticate` returns `/^\d{4,6}$/.test(password)` [mockTransport.ts:193]

### Password Storage

- Stored in `useSettingsStore.modulePassword` (in-memory + persist to AndroidKeyStore via secureStorage)
- Migrated from legacy `speedbike.settings` AsyncStorage on `loadModulePassword()`
- Never stored in plain text in AsyncStorage after migration

### `trySavedPassword()` Mechanism

```typescript
const trySavedPassword = useCallback(async (): Promise<boolean> => {
  const saved = useSettingsStore.getState().modulePassword;
  if (!saved) return false;
  try {
    return await bleService.authenticate(saved);
  } catch { return false; }
}, []);
```

- Uses stored module password to attempt authentication
- If succeeds → clears `moduleAuthRequired` and returns password
- If fails → falls through to silence fallback

---

## 4. useTwoStepCutLog Integration

### Independent Flow (Does NOT depend on auth state)

```
useTwoStepCutLog() hook:
    │
    ├── bleService.onTelemetry() ← subscribes to telemetry stream
    │
    ├── useSettingsStore.getState().twoStep.enabled ← checks Two Step enabled
    │
    ├── telemetry.rpm < settings.twoStep.rpm - 50 ← RPM near Two Step threshold
    │
    ├── now - lastLoggedAt > COOLDOWN_MS (15s) ← debounce
    │
    └── useHistoryStore.getState().addEntry({
         type: 'command',
         title: 'Faixa de corte (Two Step)',
         description: `${rpm} RPM · limite ${rpmLimit} RPM · ...`
       })
```

### Key Integration Points

| Integration | Description |
|-------------|-------------|
| **No auth dependency** | Runs independently of `moduleAuthRequired`; subscribes to same telemetry but doesn't gate on auth |
| **Two Step config** | Reads `twoStep.rpm` from module settings (not password-protected) |
| **Connection reset** | On BLE disconnect: `lastLoggedAt.current = 0` [useTwoStepCutLog:47] |
| **Telemetry source** | Gets RPM from same telemetry stream used by auth flow |

### Failure Points

- If `twoStep.enabled = false` → hook returns early, no logging
- If RPM never reaches threshold → no entries logged
- Cooldown of 15s prevents flooding history

---

## 5. useSafetyAlerts Integration with Auth

### Independent Flow (Does NOT depend on auth state)

```
useSafetyAlerts() hook:
    │
    ├── bleService.onTelemetry() ← subscribes to telemetry stream
    │
    ├── Temperature monitoring:
    │   └── Warn/danger thresholds: 95°C/105°C on/off
    │
    ├── Voltage monitoring:
    │   └── Warn/danger thresholds: 11.6V/11.2V on/off
    │
    ├── History entries:
    │   └── Adds 'maintenance' type entries to useHistoryStore
    │
    ├── Active alerts:
    │   └── Exposes banner via useAlertsStore.setActive()
    │
    └── Connection handling:
        └── On disconnect: reset temp/volt levels, clear active alert
```

### Key Integration Points

| Integration | Description |
|-------------|-------------|
| **Telemetry source** | Same BLE telemetry stream as auth flow |
| **Connection lifecycle** | On disconnect: resets all state [useSafetyAlerts:152-160] |
| **Alert cooldown** | 60s cooldown per severity level |
| **Histeresis** | Different on/off thresholds to avoid flickering |
| **No auth gating** | Runs regardless of `moduleAuthRequired` state |

### Safety Alert States

| State | Trigger | Behavior |
|-------|---------|----------|
| `tempLevel = 'ok'` | Temp < 95°C (or < 87°C from danger) | No alert |
| `tempLevel = 'warning'` | 95°C ≤ Temp < 105°C | Warning badge + history entry |
| `tempLevel = 'danger'` | Temp ≥ 105°C | Danger badge + history entry + banner |
| Similar for voltage | 11.2V ≤ Volt < 11.6V → warning, < 11.2V → danger | Same pattern |

---

## 6. Auth State Management Mechanisms

### State Variables (in `useBleSession`)

| Variable | Type | Purpose | Initial Value |
|----------|------|---------|---------------|
| `authGeneration` | `useRef(0)` | Local generation counter; invalidates timers/responses from old sessions | 0 |
| `authDeviceId` | `useRef<string | null>` | Device ID of current auth session; prevents stale auth checks | null |
| `authTimer` | `useRef<Timeout | null>` | Timer for silence fallback; cleared on session changes | null |
| `moduleAuthRequired` | `useState(false)` | Whether password modal should be shown | false |
| `authenticatingModule` | `useState(false)` | During password submission, shows loading state | false |
| `cancelAuthCheck` | `useCallback` | Clears authTimer | - |
| `invalidateAuthCheck` | `useCallback` | Increments generation, clears deviceId, clears timer | - |

### State Management Functions

#### `invalidateAuthCheck()`

```typescript
const invalidateAuthCheck = useCallback(() => {
  cancelAuthCheck();
  authGeneration.current += 1;
  authDeviceId.current = null;
}, [cancelAuthCheck]);
```

- **Actions**:
  1. Clears `authTimer` (via `cancelAuthCheck()`)
  2. Increments `authGeneration` → invalidates all pending auth checks for old sessions
  3. Resets `authDeviceId.current = null`
- **Called when**:
  - Connection lost (`onConnectionChange` disconnected path [line 138])
  - New connection initiated (`connect()` [line 163])
  - Manual disconnect (`disconnect()` [line 278])

#### `scheduleSilenceFallback()`

```typescript
const scheduleSilenceFallback = () => {
  cancelAuthCheck();
  authTimer.current = setTimeout(() => {
    authTimer.current = null;
    if (isCurrentSession() && !bleService.hasRecentTelemetry(4000)) {
      setModuleAuthRequired(true);
    }
  }, 3500);
};
```

- **Actions**:
  1. Clears any existing timer
  2. Starts new 3500ms timer
  3. On timer fire: checks `isCurrentSession()` (generation + device ID match + connected) + no recent telemetry → shows auth required
- **Purpose**: Inference-based password requirement when protocol doesn't explicitly say so

#### `isCurrentSession()`

```typescript
const isCurrentSession = () =>
  authGeneration.current === generation &&
  authDeviceId.current === deviceId &&
  bleService.isConnected();
```

- Validates that the auth check applies to the current session (not stale from a previous connection)

### Password Save Flow

After successful authentication:

```
submitModulePassword() succeeds
    │
    ├── useSettingsStore.getState().setModulePassword(password)
    │   └─ persists to AndroidKeyStore / migrates from AsyncStorage
    │
    ├── setModuleAuthRequired(false)
    │   │
    │   └─ hides password modal
    │
    └── addEntry({ type: 'command', title: 'Módulo autenticado', ... })
        │
        └─ logs to history
```

### Error Handling Paths

| Error Source | Path | Outcome |
|-------------|------|---------|
| `checkPasswordRequired()` throws | Caught in `beginAuthEvaluation()` [line 89] | Falls back to `trySavedPassword()` → silence fallback |
| `authenticate(password)` throws | Caught in `submitModulePassword()` [line 231] | `setError('Falha ao enviar a senha ao módulo.')` |
| `trySavedPassword()` throws | Caught in `beginAuthEvaluation()` [line 92] | Returns `false` → silence fallback |
| Timer callback fires after session invalidated | `isCurrentSession()` check [line 79] | Early return, no state change |
| `checkPasswordRequired()` returns `null` (timeout) | Treated as "explicit response unavailable" [line 97] | Engages silence fallback |
| Password rejected by module | `authenticate() returns false` [line 228] | `setError('Senha recusada...')`, modal stays open |
| Password accepted but module still requires | Second `checkPasswordRequired()` [line 117] | Updates `moduleAuthRequired` based on new response |

### Potential Failure Points

1. **Timer race conditions**: Silence fallback timer may fire after session invalidation → `isCurrentSession()` prevents false positives
2. **Stale BLE responses**: `authGeneration` counter prevents old responses from affecting current session
3. **Module timeout**: `checkPasswordRequired()` may timeout → fallback engages gracefully
4. **Password mismatch**: Saved password may be invalid → modal stays open, user can retry
5. **Connection drop during auth**: `invalidateAuthCheck()` called on disconnect, all timers cleared
6. **MTU/exception during auth frames**: BLE errors caught and converted to user-friendly messages
7. **Legacy password migration**: `loadModulePassword()` handles migration from old AsyncStorage format

### Summary of Auth State Lifecycle

```
app starts
    │
    ├── useSettingsStore.loadModulePassword() → tries to load saved password
    │
    └── UI renders without moduleAuthRequired initially

user connects module
    │
    ├── bleService.connect(deviceId)
    │   │
    │   ├── emitConnection(true, info)
    │   │   │
    │   │   └── useBleSession onConnectionChange callback fires
    │   │       │
    │   │       └── beginAuthEvaluation(info)
    │   │           │
    │   │           ├── invalidateAuthCheck() [clears old timers]
    │   │           ├── checkPasswordRequired()
    │   │           │   └─ if success: required = boolean
    │   │           │   └─ if error/timeout: required = null
    │   │           ├── trySavedPassword()
    │   │           │   └─ if saved pwd exists: authenticate(saved)
    │   │           │       └─ if ok: setModuleAuthRequired = false
    │   │           │       └─ if fail: scheduleSilenceFallback()
    │   │           ├── if required === null: scheduleSilenceFallback()
    │   │           └─ if required === true: setModuleAuthRequired(true)
    │   │               └─ shows ModulePasswordModal
    │   │
    │   └─ telemetry begins (if auth passed)
    │       │
    │       └─ hasRecentTelemetry(4000) → clears moduleAuthRequired
    │
    └─ if auth required: user enters password → submitModulePassword()
```

---

## Integration Overview

### Auth ↔ Safety Alerts

- **Shared**: Both subscribe to `bleService.onTelemetry()`
- **Independent**: Safety alerts don't gate on `moduleAuthRequired`
- **Conflicting on disconnect**: Both reset state on connection loss (separate concerns)

### Auth ↔ Two Step Cut Log

- **Shared**: Both subscribe to `bleService.onTelemetry()`
- **Independent**: Two Step logging doesn't depend on auth state
- **Config**: Two Step RPM threshold from `useSettingsStore`, not password-protected

### Auth ↔ Connection Management

- `invalidateAuthCheck()` called on every connection change
- `authGeneration` increments on each connect/disconnect cycle
- `authDeviceId` tracks which device current auth applies to
- Clean separation: disconnect always clears auth state

---

## Test Coverage Summary

The `__tests__\passwordDetection.test.ts` covers these scenarios:

1. **Explicit password required**: `checkPasswordRequired() → true` → `moduleAuthRequired = true`
2. **Silence fallback with timeout**: `checkPasswordRequired()` throws → after 3500ms → `moduleAuthRequired = true`
3. **Silence fallback tolerates late telemetry**: `checkPasswordRequired()` throws + telemetry within 3.5s → `moduleAuthRequired = false`
4. **Reconnection with residual telemetry**: Old timer cleared on disconnect, new session re-evaluated
5. **Module with password opens modal**: Explicit `checkPasswordRequired() → true`
6. **Module without password**: `checkPasswordRequired() → false` → no modal even after 10s
7. **Saved password accepted**: `checkPasswordRequired()` first `true` then `false` + `authenticate('135790') → true` → `moduleAuthRequired = false`
8. **Saved password rejected**: `checkPasswordRequired() → true` + `authenticate('135790') → false` → `moduleAuthRequired = true` (modal stays)
9. **No explicit response + no telemetry**: Falls back to silence → after 3.5s → `moduleAuthRequired = true`
