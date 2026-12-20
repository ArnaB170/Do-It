package expo.modules.doitwallpaper

import android.app.WallpaperManager
import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.FileInputStream

internal class WallpaperNotAllowedException :
  CodedException("This device doesn't allow apps to change the wallpaper.")

internal class WallpaperFileException(message: String) : CodedException(message)

internal class WallpaperFailedException(cause: Throwable) :
  CodedException("Couldn't set the wallpaper: ${cause.localizedMessage}", cause)

/**
 * Sets static wallpapers or feeds state/artwork to DoitLiveWallpaperService using Android's
 * WallpaperManager. Only files inside the app's own cache directory are accepted.
 */
class DoitWallpaperModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private fun resolveCacheFile(fileUri: String): File {
    val path = Uri.parse(fileUri).path ?: throw WallpaperFileException("Invalid file URI.")
    val file = File(path).canonicalFile
    val cache = context.cacheDir.canonicalFile
    if (!file.path.startsWith(cache.path + File.separator)) {
      throw WallpaperFileException("Only images created by the app can be used.")
    }
    if (!file.isFile) throw WallpaperFileException("The image file is missing.")
    return file
  }

  override fun definition() = ModuleDefinition {
    Name("DoitWallpaper")

    Function("isSupported") {
      val wm = WallpaperManager.getInstance(context)
      wm.isWallpaperSupported && wm.isSetWallpaperAllowed
    }

    Function("isLiveWallpaperSupported") {
      val pm = context.packageManager
      val wm = WallpaperManager.getInstance(context)
      pm.hasSystemFeature(PackageManager.FEATURE_LIVE_WALLPAPER) && wm.isWallpaperSupported
    }

    Function("isLiveWallpaperActive") {
      val info = WallpaperManager.getInstance(context).wallpaperInfo ?: return@Function false
      info.packageName == context.packageName && info.serviceName == DoitLiveWallpaperService::class.java.name
    }

    Function("getPinnedTaskId") {
      LiveWallpaperStore.getPinnedTaskId(context)
    }

    // Runs off the main thread (AsyncFunction default queue); decoding a full-screen PNG takes a moment.
    AsyncFunction("setWallpaperAsync") { fileUri: String, target: String ->
      val flags = when (target) {
        "lock" -> WallpaperManager.FLAG_LOCK
        "home" -> WallpaperManager.FLAG_SYSTEM
        "both" -> WallpaperManager.FLAG_SYSTEM or WallpaperManager.FLAG_LOCK
        else -> throw WallpaperFileException("Unknown target \"$target\".")
      }

      val file = resolveCacheFile(fileUri)
      val wm = WallpaperManager.getInstance(context)
      if (!wm.isWallpaperSupported || !wm.isSetWallpaperAllowed) throw WallpaperNotAllowedException()

      try {
        FileInputStream(file).use { stream -> wm.setStream(stream, null, true, flags) }
      } catch (e: SecurityException) {
        throw WallpaperFailedException(e)
      } catch (e: java.io.IOException) {
        throw WallpaperFailedException(e)
      }
      true
    }

    AsyncFunction("saveLiveStateAsync") { stateJson: String ->
      LiveWallpaperStore.saveState(context, stateJson)
      true
    }

    AsyncFunction("updateLivePrefsAsync") { calmMode: Boolean, gentleOverdue: Boolean, hideTimer: Boolean, lockScreenOnly: Boolean ->
      LiveWallpaperStore.updateDisplayPrefs(context, calmMode, gentleOverdue, hideTimer, lockScreenOnly)
      true
    }

    AsyncFunction("saveLiveSceneImageAsync") { fileUri: String, taskId: String ->
      val file = resolveCacheFile(fileUri)
      LiveWallpaperStore.saveSceneImage(context, file, taskId)
    }

    AsyncFunction("saveLiveSceneFramesAsync") { fileUris: List<String>, taskId: String, fps: Int, pixel: Boolean ->
      val files = fileUris.map { resolveCacheFile(it) }
      LiveWallpaperStore.saveSceneFrames(context, files, taskId, fps, pixel)
    }

    AsyncFunction("clearLiveWallpaperAsync") {
      LiveWallpaperStore.clear(context)
      true
    }

    AsyncFunction("openLiveWallpaperPickerAsync") {
      val component = ComponentName(context, DoitLiveWallpaperService::class.java)
      val direct = Intent(WallpaperManager.ACTION_CHANGE_LIVE_WALLPAPER).apply {
        putExtra(WallpaperManager.EXTRA_LIVE_WALLPAPER_COMPONENT, component)
      }
      val activity = appContext.currentActivity
      try {
        if (activity != null) {
          activity.startActivity(direct)
        } else {
          direct.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          context.startActivity(direct)
        }
      } catch (_: ActivityNotFoundException) {
        val chooser = Intent(WallpaperManager.ACTION_LIVE_WALLPAPER_CHOOSER)
        if (activity != null) {
          activity.startActivity(chooser)
        } else {
          chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          context.startActivity(chooser)
        }
      }
      true
    }
  }
}
