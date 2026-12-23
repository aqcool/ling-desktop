package expo.modules.lingengine

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.AtomicFile
import java.io.File
import java.io.FileNotFoundException
import java.security.KeyStore
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

internal object PluginVault {
  private const val ALIAS = "ling.mobile.plugin-vault"

  private fun key(home: File): ByteArray {
    val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
    val persisted = AtomicFile(File(home, ".plugin-vault-key"))
    val sealed = try { persisted.readFully() } catch (_: FileNotFoundException) { null }
    val wrapping = store.getKey(ALIAS, null) as? SecretKey ?: run {
      check(sealed == null)
      val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
      val options = KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
        .setKeySize(256)
        .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
        .build()
      generator.init(options)
      generator.generateKey()
    }
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    if (sealed != null) {
      check(sealed.size == 60)
      cipher.init(Cipher.DECRYPT_MODE, wrapping, GCMParameterSpec(128, sealed.copyOfRange(0, 12)))
      return cipher.doFinal(sealed, 12, sealed.size - 12).also { check(it.size == 32) }
    }
    val secret = ByteArray(32).also { SecureRandom().nextBytes(it) }
    cipher.init(Cipher.ENCRYPT_MODE, wrapping)
    check(cipher.iv.size == 12)
    val output = persisted.startWrite()
    try {
      output.write(cipher.iv + cipher.doFinal(secret))
      persisted.finishWrite(output)
    } catch (error: Exception) {
      persisted.failWrite(output)
      secret.fill(0)
      throw error
    }
    return secret
  }

  fun prepare(home: File): String {
    val startup = File(home, ".plugin-key-startup")
    return try {
      check(home.exists() || home.mkdirs())
      check(!startup.exists() || startup.delete())
      val secret = key(home)
      try {
        check(startup.createNewFile())
        check(startup.setReadable(false, false) && startup.setReadable(true, true))
        check(startup.setWritable(false, false) && startup.setWritable(true, true))
        startup.writeBytes(secret)
      } finally {
        secret.fill(0)
      }
      startup.path
    } catch (_: Exception) {
      startup.delete()
      ""
    }
  }
}
