# GitNexus Review Report
**Project**: SpeedbikePlus  
**Branch**: work/audit-fixes  
**HEAD**: 97746e3  

---

## Verdict: NEEDS FIX

Overall the code changes introduce important optimizations and a PBKDF2 migration, but a **critical release signing misconfiguration** in the Android build must be fixed before this branch can be merged. The security and safety logic is generally sound but has gaps in test coverage that should be addressed.

---

## Positives

- **useSafetyAlerts hysteresis logic**: Clear on/off thresholds with proper hysteresis to prevent rapid toggling (TEMP: 95↔87, 105↔97; VOLT: 11.6↔12.2, 11.2↔11.8). This is well-engineered for stable alert behavior.
- **500ms throttle**: `if (now - current.lastUiAt < 500) return;` limits telemetry processing to 2×/second, reducing JS thread load. The `lastUiAt` update after the check is correct.
- **PBKDF2 migration**: `useSecurityStore.ts` includes legacy FNV-1a→PBKDF2 migration in `matchesPin`. When a valid 8-char legacy hash is detected and verified via `hashPin`, the store migrates to a fresh PBKDF2 hash with a new CSPRNG salt. This enables incremental upgrading of old user PINs without lockout.
- **Iteration preservation**: The `matchesPin` → `parseKdfHash` → `derivePinHash` chain correctly passes the original iteration count through `kdf.iterations`, so previously saved iteration counts (e.g., 250k) are respected during validation.
- **Existing test coverage**: Both `safetyHooks.test.ts` (3 tests) and `security.test.ts` (9 tests) provide reasonable coverage of core scenarios including lockout progression, legacy migration, and PBKDF2 derivation.

---

## Attention Points

### 1. useSafetyAlerts.ts — Throttle vs. Cooldown granularity
- The 500ms throttle (`lastUiAt`) and the 60s COOLDOWN_MS for history entries operate on different cycles. Telemetry levels (`tempLevel`, `voltLevel`) are updated every 500ms, but history entries only every 60s. This is intentional but should be documented to avoid confusion during future maintenance.

### 2. useSafetyAlerts.ts — No voltage alert test coverage
- The test suite only exercises temperature alerts. Voltage (`battery`) alert paths (danger/warning transitions) are untested in `safetyHooks.test.ts`.

### 3. android/app/build.gradle — Release build uses debug signing
- **Critical**: The `release` build type references `signingConfigs.debug` (line 103):
  ```gradle
  release {
      signingConfig signingConfigs.debug   // WRONG
      minifyEnabled enableProguardInReleaseBuilds
      proguardFiles ...
  }
  ```
  This means release APKs are signed with the debug keystore, which is **inappropriate for distribution** and will fail Play Console requirements. A proper release keystore configuration is mandatory.

### 4. useSecurityStore.ts — Legacy migration edge case
- `isLegacyHash` validates only `/^[0-9a-f]{8}$/` (8 lowercase hex chars). If a future format change or external system produces a slightly different legacy hash, migration would silently fail (returns `false`). The migration also only occurs when `pinHash === hashPin(pin)` — if the legacy hash was generated with a different salt or method, access is lost.

### 5. Test coverage gaps
- **safetyHooks.test.ts**: Missing voltage alert scenarios; no test for throttle behavior at exact 500ms boundary; no test for reconnection after telemetry silence.
- **security.test.ts**: No direct test of `derivePinHash` function; no test for `parseKdfHash` with malformed input; no test for unlock when `pinHash` is `null`; the legacy migration test could verify the new PBKDF2 hash format after migration.

---

## Critical Issues

### 1. android/app/build.gradle — Release signing uses debug config
- **Severity**: **CRITICAL** — Release builds must not use debug signing. This must be fixed before merge. Either:
  - Add a `signingConfigs.release` block with `storeFile`, `storePassword`, `keyAlias`, `keyPassword` pointing to the real release keystore, and update the `release` build type to use it.
  - Or, if this is a development-only branch, add a `debuggable true` flag and document that release signing must be configured before publishing.

### 2. useSafetyAlerts.ts — Potential stale `lastTempAt`/`lastVoltAt`
- `lastTempAt` and `lastVoltAt` are only updated when a history entry is added (inside the COOLDOWN_MS block). If the BLE connection drops and reconnects, these timestamps are reset (line 153-154), but during normal operation the gap between level updates (500ms) and history entries (60s) means the "last seen" timestamps may not reflect the most recent level change. This is minor but could confuse debug logging.

---

## Recommendations

1. **Fix Android release signing immediately**: Add a `signingConfigs.release` block and change the `release` build type to use it. If a keystore is not yet available, at minimum change `release` to use `signingConfigs.debug` only for local debugging and document that a proper release keystore must be configured before any Play Store submission.

2. **Add voltage alert tests to `safetyHooks.test.ts`**: Add test cases that emit battery telemetry and verify warning→danger transitions, and vice‑versa, especially at threshold boundaries (e.g., 11.5 V, 11.7 V, 12.3 V).

3. **Add `derivePinHash` and `parseKdfHash` unit tests**: Validate that:
   - `derivePinHash` produces the expected `pbkdf2$iterations$salt$derived` format.
   - `parseKdfHash` returns `null` for malformed strings, missing prefix, or iterations below `MIN_PBKDF2_ITERATIONS`.
   - Unlock with `null` pinHash correctly returns `false`.

4. **Enhance legacy migration robustness**: Consider storing a migration version or salt identifier in the hash string so future format changes are detectable. Currently the migration relies on an 8-char hex regex and exact `hashPin` match.

5. **Document the throttle/cooldown design**: Add a comment above the `lastUiAt` block explaining that 500ms throttles UI updates while 60s COOLDOWN_MS controls history entry frequency. This reduces future confusion.

6. **Consider raising `MIN_PBKDF2_ITERATIONS` review**: The current `100_000` iterations is reasonable for mobile devices, but on very low‑end Android devices the PBKDF2 operation may cause UI jank. Profile on target devices and adjust if needed, ensuring the iteration count is consistent across all PIN validation paths.

---

## Summary Table

| Area | Status | Action |
|------|--------|--------|
| useSafetyAlerts hysteresis | ✅ Sound | No change needed; add voltage tests |
| useSafetyAlerts 500ms throttle | ✅ Sound | Document throttle vs. cooldown design |
| android/app/build.gradle release signing | ❌ **CRITICAL** | Fix: add proper release signing config |
| useSecurityStore PBKDF2 migration | ✅ Functional | Add unit tests for `derivePinHash`/`parseKdfHash` |
| Test coverage gaps | ⚠️ Moderate | Add missing test cases as recommended |
| Legacy migration edge cases | ⚠️ Low risk | Consider version/salt identifier in hash format |

---
*Report generated by GitNexus review on 2026-12-27 for branch work/audit-fixes (HEAD 97746e3).*