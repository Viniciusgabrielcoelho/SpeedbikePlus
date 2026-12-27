package com.speedbikeplus

import android.content.Context
import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.security.KeyStore
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.Mac
import javax.crypto.SecretKey
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec

/**
 * Armazenamento seguro de segredos do app usando AndroidKeyStore (AES/GCM/NoPadding).
 * A chave simétrica nunca sai do keystore; SharedPreferences guarda apenas IV + ciphertext.
 * Também deriva o hash do PIN com PBKDF2WithHmacSHA256 (fallback HMAC-SHA256 em API 24/25).
 */
class SecureStorageModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "SecureStorageModule"

  private val prefs =
      reactContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

  @ReactMethod
  fun generateSalt(promise: Promise) {
    val salt = ByteArray(SALT_BYTES)
    SecureRandom().nextBytes(salt)
    promise.resolve(Base64.encodeToString(salt, Base64.NO_WRAP))
  }

  @ReactMethod
  fun setSecret(key: String, value: String, promise: Promise) {
    val alias = safeAlias(key, promise) ?: return
    try {
      val secret = getOrCreateKey(alias)
      val cipher = Cipher.getInstance(TRANSFORMATION)
      cipher.init(Cipher.ENCRYPT_MODE, secret)
      val iv = cipher.iv
      val cipherText = cipher.doFinal(value.toByteArray(Charsets.UTF_8))
      val payload =
          Base64.encodeToString(iv, Base64.NO_WRAP) + ":" +
              Base64.encodeToString(cipherText, Base64.NO_WRAP)
      prefs.edit().putString(key, payload).commit()
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("SECURE_WRITE_ERROR", e.message, e)
    }
  }

  @ReactMethod
  fun getSecret(key: String, promise: Promise) {
    val alias = safeAlias(key, promise) ?: return
    val payload = try {
      prefs.getString(key, null)
    } catch (e: Exception) {
      promise.reject("SECURE_READ_ERROR", e.message, e)
      return
    }
    if (payload == null) {
      promise.resolve(null)
      return
    }
    try {
      val parts = payload.split(":")
      if (parts.size != 2) {
        promise.reject("SECURE_READ_ERROR", "Registro criptografado corrompido.")
        return
      }
      val iv = Base64.decode(parts[0], Base64.NO_WRAP)
      val cipherText = Base64.decode(parts[1], Base64.NO_WRAP)
      val keyStore = KeyStore.getInstance(ANDROID_KEYSTORE)
      keyStore.load(null)
      val secret = keyStore.getKey(alias, null) as? SecretKey
          ?: throw IllegalStateException("Chave do AndroidKeyStore ausente para $key.")
      val cipher = Cipher.getInstance(TRANSFORMATION)
      cipher.init(Cipher.DECRYPT_MODE, secret, GCMParameterSpec(GCM_TAG_BITS, iv))
      val plain = String(cipher.doFinal(cipherText), Charsets.UTF_8)
      promise.resolve(plain)
    } catch (e: Exception) {
      promise.reject("SECURE_READ_ERROR", e.message, e)
    }
  }

  @ReactMethod
  fun deleteSecret(key: String, promise: Promise) {
    val alias = safeAlias(key, promise) ?: return
    try {
      val existed = prefs.contains(key)
      prefs.edit().remove(key).commit()
      val keyStore = KeyStore.getInstance(ANDROID_KEYSTORE)
      keyStore.load(null)
      if (keyStore.containsAlias(alias)) {
        keyStore.deleteEntry(alias)
      }
      promise.resolve(existed)
    } catch (e: Exception) {
      promise.reject("SECURE_DELETE_ERROR", e.message, e)
    }
  }

  @ReactMethod(isBlockingSynchronousMethod = true)
  fun generateSaltSync(): String {
    val salt = ByteArray(SALT_BYTES)
    SecureRandom().nextBytes(salt)
    return Base64.encodeToString(salt, Base64.NO_WRAP)
  }

  @ReactMethod
  fun pbkdf2Hash(pin: String, saltB64: String, iterations: Int, promise: Promise) {
    try {
      promise.resolve(derivePbkdf2(pin, saltB64, iterations))
    } catch (e: Exception) {
      promise.reject("KDF_ERROR", e.message, e)
    }
  }

  @ReactMethod(isBlockingSynchronousMethod = true)
  fun pbkdf2HashSync(pin: String, saltB64: String, iterations: Int): String =
      derivePbkdf2(pin, saltB64, iterations)

  private fun derivePbkdf2(pin: String, saltB64: String, iterations: Int): String {
    if (pin.length != 6 || !pin.all { it.isDigit() }) {
      throw IllegalArgumentException("O PIN deve ter exatamente 6 dígitos.")
    }
    if (iterations < MIN_ITERATIONS || iterations > MAX_ITERATIONS) {
      throw IllegalArgumentException("Iterações PBKDF2 fora do intervalo permitido.")
    }
    val salt = try {
      Base64.decode(saltB64, Base64.NO_WRAP)
    } catch (e: Exception) {
      throw IllegalArgumentException("Salt base64 inválido.", e)
    }
    if (salt.size < SALT_BYTES) {
      throw IllegalArgumentException("Salt deve ter pelo menos 16 bytes.")
    }
    val derived = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val spec = PBEKeySpec(pin.toCharArray(), salt, iterations, KEY_BITS)
      val factory = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")
      try {
        factory.generateSecret(spec).encoded
      } finally {
        spec.clearPassword()
      }
    } else {
      // API 24/25 não expõe PBKDF2WithHmacSHA256 no SecretKeyFactory.
      pbkdf2WithHmacSha256(pin.toByteArray(Charsets.UTF_8), salt, iterations, KEY_BITS / 8)
    }
    return Base64.encodeToString(derived, Base64.NO_WRAP)
  }

  private fun safeAlias(key: String, promise: Promise): String? {
    if (!KEY_PATTERN.matches(key)) {
      promise.reject("INVALID_KEY", "Chave de armazenamento seguro inválida.")
      return null
    }
    return "$KEY_ALIAS_PREFIX$key"
  }

  private fun getOrCreateKey(alias: String): SecretKey {
    val keyStore = KeyStore.getInstance(ANDROID_KEYSTORE)
    keyStore.load(null)
    (keyStore.getKey(alias, null) as? SecretKey)?.let { return it }
    val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE)
    generator.init(
        KeyGenParameterSpec.Builder(
            alias,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(KEY_BITS)
            .build(),
    )
    return generator.generateKey()
  }

  /** PBKDF2-HMAC-SHA256 equivalente ao algoritmo nativo, para API 24/25. */
  private fun pbkdf2WithHmacSha256(
      password: ByteArray,
      salt: ByteArray,
      iterations: Int,
      keyLengthBytes: Int,
  ): ByteArray {
    val mac = Mac.getInstance("HmacSHA256")
    mac.init(javax.crypto.spec.SecretKeySpec(password, "HmacSHA256"))
    val out = ByteArray(keyLengthBytes)
    val block = ByteArray(salt.size + 4)
    System.arraycopy(salt, 0, block, 0, salt.size)
    var offset = 0
    var counter = 1
    while (offset < keyLengthBytes) {
      block[salt.size] = (counter ushr 24).toByte()
      block[salt.size + 1] = (counter ushr 16).toByte()
      block[salt.size + 2] = (counter ushr 8).toByte()
      block[salt.size + 3] = counter.toByte()
      var u = mac.doFinal(block)
      val t = u.copyOf()
      for (i in 1 until iterations) {
        u = mac.doFinal(u)
        for (j in t.indices) {
          t[j] = (t[j].toInt() xor u[j].toInt()).toByte()
        }
      }
      val count = minOf(t.size, keyLengthBytes - offset)
      System.arraycopy(t, 0, out, offset, count)
      offset += count
      counter++
    }
    return out
  }

  companion object {
    private const val ANDROID_KEYSTORE = "AndroidKeyStore"
    private const val PREFS_NAME = "speedbike_secure_storage"
    private const val KEY_ALIAS_PREFIX = "speedbike_secure_key_"
    private const val TRANSFORMATION = "AES/GCM/NoPadding"
    private const val GCM_TAG_BITS = 128
    private const val KEY_BITS = 256
    private const val SALT_BYTES = 16
    private const val MIN_ITERATIONS = 100_000
    private const val MAX_ITERATIONS = 10_000_000
    private val KEY_PATTERN = Regex("^[A-Za-z0-9._-]{1,64}$")
  }
}
