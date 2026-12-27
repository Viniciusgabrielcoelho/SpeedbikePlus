package com.speedbikeplus

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.ActivityInfo
import android.media.MediaMetadata
import android.media.session.MediaController
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.net.Uri
import android.provider.Settings
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

/**
 * Módulo nativo do cockpit: trava orientação e lê/controla a sessão de mídia
 * ativa do Android via MediaSessionManager.
 */
class CockpitModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "CockpitModule"

  @ReactMethod
  fun lockPortrait(promise: Promise) {
    setOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT, promise)
  }

  @ReactMethod
  fun lockLandscape(promise: Promise) {
    setOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE, promise)
  }

  @ReactMethod
  fun unlockOrientation(promise: Promise) {
    setOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED, promise)
  }

  @ReactMethod
  fun getMediaState(promise: Promise) {
    val state = Arguments.createMap()
    val controller = activeController()
    if (controller == null) {
      state.putBoolean("available", false)
      state.putString("title", "")
      state.putString("artist", "")
      state.putBoolean("playing", false)
      promise.resolve(state)
      return
    }

    val metadata: MediaMetadata? = try {
      controller.metadata
    } catch (e: Exception) {
      null
    }
    val isPlaying = isPlaying(controller)

    state.putBoolean("available", true)
    state.putString("title", metadata?.getString(MediaMetadata.METADATA_KEY_TITLE) ?: "")
    state.putString("artist", metadata?.getString(MediaMetadata.METADATA_KEY_ARTIST) ?: "")
    state.putBoolean("playing", isPlaying)
    promise.resolve(state)
  }

  @ReactMethod
  fun togglePlay(promise: Promise) {
    promise.resolve(dispatchMediaAction { controller, playing ->
      val controls = controller.transportControls
      if (playing) controls.pause() else controls.play()
      true
    })
  }

  @ReactMethod
  fun skipNext(promise: Promise) {
    promise.resolve(dispatchMediaAction { controller, _ ->
      controller.transportControls.skipToNext()
      true
    })
  }

  @ReactMethod
  fun skipPrevious(promise: Promise) {
    promise.resolve(dispatchMediaAction { controller, _ ->
      controller.transportControls.skipToPrevious()
      true
    })
  }

  @ReactMethod
  fun openNotificationAccessSettings(promise: Promise) {
    try {
      val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      reactApplicationContext.startActivity(intent)
      promise.resolve(null)
    } catch (e: Exception) {
      try {
        val fallback = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS)
        fallback.data = Uri.parse("package:${reactApplicationContext.packageName}")
        fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        reactApplicationContext.startActivity(fallback)
        promise.resolve(null)
      } catch (fallbackError: Exception) {
        promise.reject("SETTINGS_ERROR", fallbackError.message, fallbackError)
      }
    }
  }

  @ReactMethod
  fun isNotificationAccessGranted(promise: Promise) {
    promise.resolve(hasNotificationAccess())
  }

  private fun setOrientation(orientation: Int, promise: Promise) {
    reactApplicationContext.runOnUiQueueThread {
      try {
        val activity = reactApplicationContext.currentActivity
        if (activity == null) {
          promise.reject("NO_ACTIVITY", "Activity indisponível para alterar orientação.")
          return@runOnUiQueueThread
        }
        activity.requestedOrientation = orientation
        promise.resolve(null)
      } catch (e: Exception) {
        promise.reject("ORIENTATION_ERROR", e.message, e)
      }
    }
  }

  private fun listenerComponent(): ComponentName =
      ComponentName(reactApplicationContext, CockpitMediaListenerService::class.java)

  private fun hasNotificationAccess(): Boolean {
    return try {
      val enabled = Settings.Secure.getString(
          reactApplicationContext.contentResolver,
          "enabled_notification_listeners",
      )
      val target = listenerComponent().flattenToString()
      !enabled.isNullOrBlank() &&
          enabled.split(':').any { it.trim().equals(target, ignoreCase = true) }
    } catch (e: Exception) {
      false
    }
  }

  private fun isPlaying(controller: MediaController): Boolean {
    val playbackState = try {
      controller.playbackState?.state
    } catch (e: Exception) {
      null
    }
    return playbackState == PlaybackState.STATE_PLAYING ||
        playbackState == PlaybackState.STATE_BUFFERING
  }

  /** Retorna a sessão em reprodução (ou a primeira ativa), liberando as demais. */
  private fun activeController(): MediaController? {
    if (!hasNotificationAccess()) {
      return null
    }
    return try {
      val manager = reactApplicationContext.getSystemService(Context.MEDIA_SESSION_SERVICE)
          as? MediaSessionManager ?: return null
      val sessions = manager.getActiveSessions(listenerComponent())
      sessions.firstOrNull { isPlaying(it) } ?: sessions.firstOrNull()
    } catch (e: SecurityException) {
      null
    } catch (e: Exception) {
      null
    }
  }

  /** Usa TransportControls (evita toggle duplo de ACTION_DOWN + ACTION_UP). */
  private fun dispatchMediaAction(
      action: (controller: MediaController, playing: Boolean) -> Unit,
  ): Boolean {
    val controller = activeController() ?: return false
    return try {
      action(controller, isPlaying(controller))
      true
    } catch (e: SecurityException) {
      false
    } catch (e: Exception) {
      false
    }
  }
}
