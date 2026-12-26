package com.speedbikeplus

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.ActivityInfo
import android.media.MediaMetadata
import android.media.session.MediaController
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.provider.Settings
import android.view.KeyEvent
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
    val isPlaying = try {
      val playbackState = controller.playbackState?.state
      playbackState == PlaybackState.STATE_PLAYING ||
          playbackState == PlaybackState.STATE_BUFFERING
    } catch (e: Exception) {
      false
    }

    state.putBoolean("available", true)
    state.putString("title", metadata?.getString(MediaMetadata.METADATA_KEY_TITLE) ?: "")
    state.putString("artist", metadata?.getString(MediaMetadata.METADATA_KEY_ARTIST) ?: "")
    state.putBoolean("playing", isPlaying)
    promise.resolve(state)
  }

  @ReactMethod
  fun togglePlay(promise: Promise) {
    promise.resolve(dispatchMediaKey(KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE))
  }

  @ReactMethod
  fun skipNext(promise: Promise) {
    promise.resolve(dispatchMediaKey(KeyEvent.KEYCODE_MEDIA_NEXT))
  }

  @ReactMethod
  fun skipPrevious(promise: Promise) {
    promise.resolve(dispatchMediaKey(KeyEvent.KEYCODE_MEDIA_PREVIOUS))
  }

  @ReactMethod
  fun openNotificationAccessSettings(promise: Promise) {
    try {
      val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      reactApplicationContext.startActivity(intent)
      promise.resolve(null)
    } catch (e: Exception) {
      promise.reject("SETTINGS_ERROR", e.message, e)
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
      !enabled.isNullOrBlank() && enabled.contains(listenerComponent().flattenToString())
    } catch (e: Exception) {
      false
    }
  }

  /** Retorna a sessão em reprodução (ou a primeira ativa), se houver acesso. */
  private fun activeController(): MediaController? {
    if (!hasNotificationAccess()) {
      return null
    }
    return try {
      val manager = reactApplicationContext.getSystemService(Context.MEDIA_SESSION_SERVICE)
          as? MediaSessionManager ?: return null
      val sessions = manager.getActiveSessions(listenerComponent())
      val playing = sessions.firstOrNull { session ->
        val playbackState = try {
          session.playbackState?.state
        } catch (e: Exception) {
          null
        }
        playbackState == PlaybackState.STATE_PLAYING ||
            playbackState == PlaybackState.STATE_BUFFERING
      }
      playing ?: sessions.firstOrNull()
    } catch (e: SecurityException) {
      null
    } catch (e: Exception) {
      null
    }
  }

  private fun dispatchMediaKey(keyCode: Int): Boolean {
    val controller = activeController() ?: return false
    return try {
      val down = controller.dispatchMediaButtonEvent(KeyEvent(KeyEvent.ACTION_DOWN, keyCode))
      val up = controller.dispatchMediaButtonEvent(KeyEvent(KeyEvent.ACTION_UP, keyCode))
      down || up
    } catch (e: SecurityException) {
      false
    } catch (e: Exception) {
      false
    }
  }
}
