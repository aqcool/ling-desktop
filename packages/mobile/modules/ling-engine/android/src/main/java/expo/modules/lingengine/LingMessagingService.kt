package expo.modules.lingengine

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import com.google.firebase.FirebaseApp
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import expo.modules.interfaces.permissions.Permissions
import expo.modules.kotlin.Promise

class LingMessagingService : FirebaseMessagingService() {
  companion object {
    private const val CHANNEL = "ling_activity"
    private const val NOTICE = 0 // Share the notification slot used by Firebase for this tag.
    private const val PREFS = "ling_delivery"

    fun post(context: Context, title: String, body: String?, tag: String, nid: Long): Boolean {
      val manager = context.getSystemService(NotificationManager::class.java) ?: return false
      if (!manager.areNotificationsEnabled()) return false
      if (Build.VERSION.SDK_INT >= 26) {
        manager.createNotificationChannel(NotificationChannel(CHANNEL, "Ling", NotificationManager.IMPORTANCE_DEFAULT))
        if (manager.getNotificationChannel(CHANNEL)?.importance == NotificationManager.IMPORTANCE_NONE) return false
      }
      val launch = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return false
      launch.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
      val tap = PendingIntent.getActivity(context, 0, launch, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
      val builder = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(context, CHANNEL) else Notification.Builder(context)
      builder.setSmallIcon(R.drawable.ling_notification)
        .setContentTitle(title)
        .setContentText(body)
        .setVisibility(Notification.VISIBILITY_PRIVATE)
        .setContentIntent(tap).setAutoCancel(true)
      builder.extras.putLong("nid", nid)
      manager.notify(tag, NOTICE, builder.build())
      return true
    }

    fun register(context: Context, permissions: Permissions?, prompt: Boolean, promise: Promise) {
      if (FirebaseApp.getApps(context).none { it.name == FirebaseApp.DEFAULT_APP_NAME }) {
        promise.resolve(mapOf("status" to "unavailable"))
        return
      }
      val manager = requireNotNull(context.getSystemService(NotificationManager::class.java))
      if (Build.VERSION.SDK_INT >= 26) {
        manager.createNotificationChannel(NotificationChannel(CHANNEL, "Ling", NotificationManager.IMPORTANCE_DEFAULT))
      }
      fun subscribe() {
        if (!manager.areNotificationsEnabled() ||
            (Build.VERSION.SDK_INT >= 26 && manager.getNotificationChannel(CHANNEL)?.importance == NotificationManager.IMPORTANCE_NONE)) {
          promise.resolve(mapOf("status" to "denied"))
          return
        }
        FirebaseMessaging.getInstance().token.addOnCompleteListener { task ->
          if (task.isSuccessful) promise.resolve(mapOf("status" to "ok", "token" to task.result, "environment" to "production"))
          else promise.resolve(mapOf("status" to "failed"))
        }
      }
      if (Build.VERSION.SDK_INT >= 33 && prompt && permissions != null &&
          !permissions.hasGrantedPermissions(Manifest.permission.POST_NOTIFICATIONS)) {
        permissions.askForPermissions({ subscribe() }, Manifest.permission.POST_NOTIFICATIONS)
      } else subscribe()
    }

    fun setEnabled(context: Context, enabled: Boolean, promise: Promise) {
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean("enabled", enabled).apply()
      if (FirebaseApp.getApps(context).any { it.name == FirebaseApp.DEFAULT_APP_NAME }) {
        val messaging = FirebaseMessaging.getInstance()
        messaging.isAutoInitEnabled = enabled
        if (!enabled) {
          messaging.deleteToken().addOnCompleteListener { promise.resolve(it.isSuccessful) }
          return
        }
      }
      promise.resolve(enabled)
    }
  }

  override fun onMessageReceived(message: RemoteMessage) {
    if (!getSharedPreferences(PREFS, MODE_PRIVATE).getBoolean("enabled", false)) return
    val data = message.data
    val manager = getSystemService(NotificationManager::class.java) ?: return
    if (!manager.areNotificationsEnabled()) return
    val active = manager.activeNotifications.filter { it.id == NOTICE }
    for (item in data["clear"].orEmpty().split(',')) {
      val tag = item.substringBeforeLast('@')
      val limit = item.substringAfterLast('@', "").toLongOrNull() ?: continue
      val old = active.find { it.tag == tag } ?: continue
      // Firebase-rendered notifications lack custom extras. Keep them if delivery was after the cutoff.
      if (old.notification.extras.getLong("nid", old.postTime) <= limit) manager.cancel(tag, NOTICE)
    }
    // Firebase renders notification payloads in the background. Foreground alerts belong to the conversation.
    if (data["type"] == "clear" || message.notification != null) return
    val title = data["title"] ?: return
    val tag = data["tag"] ?: message.messageId ?: return
    val nid = data["nid"]?.toLongOrNull() ?: message.sentTime
    if (active.any { it.tag == tag && it.notification.extras.getLong("nid") >= nid }) return
    post(this, title, data["body"], tag, nid)
  }
}
