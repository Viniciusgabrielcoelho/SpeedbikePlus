package com.speedbikeplus

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

/**
 * Registra o módulo nativo do cockpit. O listener de notificações
 * [CockpitMediaListenerService] é vinculado pelo Android via AndroidManifest.xml
 * e usado como ComponentName por MediaSessionManager.getActiveSessions().
 */
class CockpitPackage : ReactPackage {
  @Suppress("OVERRIDE_DEPRECATION")
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
      listOf(CockpitModule(reactContext), SecureStorageModule(reactContext))

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
      emptyList()
}
