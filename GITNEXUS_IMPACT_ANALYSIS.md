# GitNexus Impact Analysis: SpeedbikePlus

**Project**: SpeedbikePlus  
**Branch**: work/audit-fixes  
**Commit**: 97746e3  
**Generated**: 2026-12-27

---

## Change 1: PIN_SALT constant is changed

| Affected Files | Impact |
|---|---|
| `src/services/secureStorage.ts:6` | Definition of `PIN_SALT: 'pin_salt'` |
| `src/store/useSecurityStore.ts:210` | `SECURE_KEYS.PIN_SALT` used in `resetSecurity()` |
| `__tests__/security.test.ts:24` | Test expectation `PIN_SALT: 'pin_salt'` |
| `__tests__/safetyHooks.test.ts:21` | Test setup `PIN_SALT: 'pin_salt'` |
| `__tests__/passwordDetection.test.ts:10` | Test setup `PIN_SALT: 'pin_salt'` |

**Which files would be affected**: All files referencing `SECURE_KEYS.PIN_SALT` or the literal `'pin_salt'`. The salt is embedded in PBKDF2-derived hashes, so changing it invalidates all existing PIN hashes.

**Which tests would break**: All 3 test files that mock or reference `PIN_SALT`. Tests asserting `pbkdf2$100000$` prefix would fail hash comparison.

**What functionality might break**: 
- PIN verification fails because derived hashes use the new salt
- Legacy migration code path (FNV-1a → PBKDF2) produces different results
- `resetSecurity()` deletes wrong/insufficient key from secure storage
- Auto-login / re-unlock after app restart fails due to hash mismatch

**Risk level**: **High** — Changing the PBKDF2 salt invalidates all existing PIN hashes. Any user currently locked out or needing re-authentication would lose access. Requires re-hashing all PINs or a coordinated migration.

**Migration recommendations**:
1. If salt change is intentional (security review), create a one-time migration script that re-derives all stored PIN hashes with the new salt.
2. Keep the old salt available during a transition period; `matchesPin` can check both old and new salt.
3. Document the salt change in the changelog and require users to reset their PINs.
4. Avoid changing `PIN_SALT` unless there is a security vulnerability in the current salt value.

---

## Change 2: derivePinHash function is made async (currently sync)

| Affected Files | Impact |
|---|---|
| `src/store/useSecurityStore.ts:53-60` | `derivePinHash()` definition — currently sync, uses `pbkdf2HashSync` |
| `src/store/useSecurityStore.ts:94-112` | `matchesPin()` — calls `derivePinHash()` synchronously |
| `src/store/useSecurityStore.ts:121-133` | `setPin()` — calls `derivePinHash()` synchronously |
| `src/store/useSecurityStore.ts:187-199` | `changePin()` — calls `derivePinHash()` synchronously |
| `__tests__/security.test.ts:51-57` | Test expects synchronous hash derivation |

**Which files would be affected**: `useSecurityStore.ts` — all PIN setup/verification flows. Any caller of `derivePinHash` or `matchesPin` would need `await`.

**Which tests would break**: `security.test.ts` — `setPin`, `unlock`, and migration tests expect synchronous execution. `passwordDetection.test.ts` also mocks `pbkdf2HashSync` synchronously.

**What functionality might break**: 
- All PIN operations (`setPin`, `verifyPin`, `unlock`, `changePin`) would break because they are not `async`.
- `useSecurityStore` uses `create()` from zustand, which is synchronous. Adding `await` inside actions would require converting to async actions or restructuring.
- The `persist` middleware would need to handle promise-returning state serializers.
- Callers would need to wrap calls in `async` contexts, increasing complexity.

**Risk level**: **High** — Making a synchronous KDF function async touches the core authentication flow. The zustand store is synchronous by design; forcing async would require either:
- Converting the entire store to async actions (breaking the `persist` middleware),
- Offloading PBKDF2 to a worker thread and caching the result,
- Or keeping the sync wrapper and adding an async variant.

**Migration recommendations**:
1. Keep `derivePinHash` sync but add an `derivePinHashAsync` wrapper that calls `secureStorage.pbkdf2Hash()`.
2. If async is required, restructure the store to use zustand's `persist` with `partialize` + async middleware, or move PBKDF2 to a native module call that is inherently async.
3. Do not make `matchesPin`, `setPin`, `verifyPin`, or `changePin` async without a full store redesign.
4. If the goal is to avoid main-thread blocking, consider pre-computing hashes or using a lower iteration count with a fallback.

---

## Change 3: useSafetyAlerts.ts throttle (500ms) is removed or changed

| Affected Files | Impact |
|---|---|
| `src/features/dashboard/useSafetyAlerts.ts:85` | Throttle check: `if (now - current.lastUiAt < 500) { return; }` |

**Which files would be affected**: `useSafetyAlerts.ts` — the telemetry event processing loop. Removing or increasing the interval changes the debounce behavior.

**Which tests would break**: `safetyHooks.test.ts` — uses `jest.useFakeTimers()` and advances by 5s; removing the 500ms throttle would not directly break these tests but would change the number of alerts/history entries generated during a test run.

**What functionality might break**: 
- **If removed**: Every telemetry update would trigger alert/history checks, generating excessive history entries and potentially spamming the UI alert banner.
- **If increased** (e.g., to 2000ms): Alert latency increases; real-time danger detection would be slower to surface.
- **If decreased** (e.g., to 100ms): No functional breakage, but unnecessary JS thread work; may cause subtle timing issues in test environments with fake timers.

**Risk level**: **Medium** — The throttle is a performance/UX guardrail, not a correctness boundary. Removing it does not crash the app or break PIN security, but it degrades experience by filling the history with redundant entries and potentially keeping stale alerts active.

**Migration recommendations**:
1. If the throttle should be removed, also add logic to deduplicate consecutive alerts of the same kind/sseverity in the history store.
2. If the interval needs adjustment, change the `500` constant and re-run the safety alert test suite with fake timers to verify alert counts.
3. Consider replacing the fixed-interval throttle with an event-debounce that reacts to the *change* in state rather than a fixed timeout (e.g., only trigger when temperature crosses a threshold, not on every BLE update).

---

## Change 4: useSecurityStore.ts PBKDF2 migration is reverted

| Affected Files | Impact |
|---|---|
| `src/store/useSecurityStore.ts:94-112` | `matchesPin()` — legacy migration block (`if (isLegacyHash(pinHash))`) |
| `src/store/useSecurityStore.ts:103-109` | Migrates FNV-1a hash → PBKDF2 on first valid login |
| `__tests__/security.test.ts:80-85` | Test `'migra hash FNV-1a legado para PBKDF2 sem perder acesso'` |

**Which files would be affected**: The `matchesPin` function and the `setPin`/`changePin` flows that trigger migration.

**Which tests would break**: The legacy migration test at line 80 would fail because reverting the migration would skip the PBKDF2 re-hash step, leaving the old FNV-1a hash in place. The test expects the hash to be upgraded to `pbkdf2$100000$`.

**What functionality might break**: 
- New PINs set after reverting would use whatever the old storage format was before PBKDF2 was introduced. If the codebase previously used plaintext or FNV-1a exclusively, those PINs would continue to work, but **any PIN set after the PBKDF2 migration landed would become un-verifiable** because `derivePinHash` always produces `pbkdf2$...` format.
- Users who upgraded to the PBKDF2 version and then had the migration reverted would be locked out — their stored `pinHash` would no longer match any input PIN verification path.
- Module password storage (`module_password`) would also be affected if it relied on the same migration pattern.

**Risk level**: **High** — Reverting the PBKDF2 migration removes the upgraded security path for all newly-set PINs. Any user who logs in after the revert and has a PBKDF2-stored hash would be unable to unlock. This is a regression in security architecture.

**Migration recommendations**:
1. If the migration must be reverted for compatibility, keep the `isLegacyHash` / `hashPin` path active **and** ensure all newly-set PINs are re-hashed with the legacy algorithm.
2. Do not remove the PBKDF2 derivation path entirely; instead, feature-flag it and gradually migrate users off legacy hashes.
3. If reverting is required for a bug fix, add a migration script that converts all existing `pbkdf2$...` hashes back to FNV-1a format before the revert goes live.
4. Communicate to users that they must reset their PINs after this change.

---

## Change 5: android/app/build.gradle release signing is changed back to debug

| Affected Files | Impact |
|---|---|
| `android/app/build.gradle:96-107` | `buildTypes.release` currently uses `signingConfig signingConfigs.debug` |
| `android/build.gradle` (root) | Parent config for signing configs; may define `keystore` properties for release |

**Which files would be affected**: Android build pipeline. The release variant (`./gradlew assembleRelease`) would sign with the debug keystore instead of a release keystore.

**Which tests would break**: Local unit tests are unaffected. Instrumentation tests on device/emulator would fail if the debug keystore has expired (debug certs are typically valid 365 days from generation) or if the signing identity mismatch causes APK install failures.

**What functionality might break**: 
- Debug keystore expiration: debug certificates are valid for ~1 year; if the keystore is old, `assembleRelease` would fail with `Keystore was tampered with` or `Alias name not found`.
- App store distribution: release APKs signed with a debug keystore cannot be uploaded to Google Play Store — they require a valid release keystore.
- Certificate rotation: if the debug keystore is rotated, any release builds signed with the old debug keystore would break for existing users upgrading the app.
- Debuggability: since release already uses debug signing, changing it "back to debug" may not change behavior unless the current config is altered (e.g., removing the `signingConfigs.debug` reference and letting release use no signing config, which would fail).

**Risk level**: **Medium** — The release build is already configured to sign with the debug keystore (line 103). Changing it "back to debug" may be a no-op unless the intent is to either:
- Remove the debug signing config reference entirely (would cause build failure),
- Or replace it with a proper release keystore configuration.

**Migration recommendations**:
1. If the goal is to use a release keystore, add a `signingConfigs.release` block pointing to a `release.keystore` file and update `buildTypes.release.signingConfig signingConfigs.release`.
2. If the goal is to keep using debug signing for release builds (not recommended for store distribution), ensure the debug keystore is within its validity period (check `keytool -list -v -printcert debug.keystore`).
3. For Google Play deployment, always use a dedicated release keystore; never sign releases with the debug keystore.
4. Add a CI check that verifies `assembleRelease` succeeds and the resulting APK has the expected signing fingerprint.

---
*End of Impact Analysis*