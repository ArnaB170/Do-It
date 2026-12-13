package expo.modules.doitwallpaper

import android.app.WallpaperManager
import android.content.Context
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
 * Sets a PNG from the app's cache directory as the lock screen and/or home screen wallpaper,
 * using Android's WallpaperManager. Only files inside the app's own cache are accepted.
 */
class DoitWallpaperModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("DoitWallpaper")

    Function("isSupported") {
      val wm = WallpaperManager.getInstance(context)
      wm.isWallpaperSupported && wm.isSetWallpaperAllowed
    }

    // Runs off the main thread (AsyncFunction default queue); decoding a full-screen PNG takes a moment.
    AsyncFunction("setWallpaperAsync") { fileUri: String, target: String ->
      val flags = when (target) {
        "lock" -> WallpaperManager.FLAG_LOCK
        "home" -> WallpaperManager.FLAG_SYSTEM
        "both" -> WallpaperManager.FLAG_SYSTEM or WallpaperManager.FLAG_LOCK
        else -> throw WallpaperFileException("Unknown target \"$target\".")
      }

      val path = Uri.parse(fileUri).path ?: throw WallpaperFileException("Invalid file URI.")
      val file = File(path).canonicalFile
      val cache = context.cacheDir.canonicalFile
      if (!file.path.startsWith(cache.path + File.separator)) {
        throw WallpaperFileException("Only images created by the app can be used.")
      }
      if (!file.isFile) throw WallpaperFileException("The image file is missing.")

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
  }
}
