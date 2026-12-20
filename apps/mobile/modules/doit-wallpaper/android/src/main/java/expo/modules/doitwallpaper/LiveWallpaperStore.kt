package expo.modules.doitwallpaper

import android.content.Context
import android.graphics.Color
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.util.concurrent.CopyOnWriteArraySet
import java.util.concurrent.atomic.AtomicLong
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min

data class LiveStep(
  val id: String,
  val label: String,
  val done: Boolean,
  val weight: Double
)

data class LiveTaskState(
  val taskId: String,
  val title: String,
  val themeId: String,
  val background: String,
  val deadlineStartMs: Long,
  val deadlineEndMs: Long,
  val steps: List<LiveStep>,
  val updatedAtMs: Long,
  val calmMode: Boolean = false,
  val gentleOverdue: Boolean = true,
  val hideTimer: Boolean = false,
  val lockScreenOnly: Boolean = false,
  val accentColors: List<String> = emptyList()
)

data class LiveSceneFrames(
  val files: List<File>,
  val fps: Float,
  val pixel: Boolean
)

data class LiveDerived(
  val progress: Double,
  val timeUsed: Double,
  val pace: Double,
  val finale: Boolean,
  val doneCount: Int,
  val total: Int
)

data class LivePaceStatus(
  val kind: String,
  val label: String,
  val colorInt: Int
)

data class LiveCountdown(
  val text: String,
  val overdue: Boolean
)

data class PickedLiveSteps(
  val shown: List<LiveStep>,
  val more: Int
)

/**
 * Atomic on-disk storage and pure progress/time math for Do-It's live wallpaper.
 */
object LiveWallpaperStore {
  private const val MAX_JSON_CHARS = 262_144
  private const val MAX_STEPS = 6
  private const val DIR_NAME = "doit-live-wallpaper"
  private const val STATE_FILE = "state.json"
  private const val SCENE_FILE = "scene.png"
  private const val SCENE_TASK_FILE = "scene_task.txt"
  private const val FRAMES_DIR = "frames"
  private const val FRAMES_META_FILE = "meta.json"
  private const val MAX_SCENE_FRAMES = 16

  private val version = AtomicLong(1L)
  private val listeners = CopyOnWriteArraySet<() -> Unit>()
  private val ioLock = Any()

  fun getVersion(): Long = version.get()

  fun addListener(listener: () -> Unit) {
    listeners.add(listener)
  }

  fun removeListener(listener: () -> Unit) {
    listeners.remove(listener)
  }

  private fun notifyChanged() {
    version.incrementAndGet()
    for (listener in listeners) {
      try {
        listener()
      } catch (_: Throwable) {
      }
    }
  }

  private fun storeDir(context: Context): File {
    val dir = File(context.filesDir, DIR_NAME)
    if (!dir.exists()) dir.mkdirs()
    return dir
  }

  fun stateFileLastModified(context: Context): Long {
    val f = File(storeDir(context), STATE_FILE)
    return if (f.isFile) f.lastModified() else 0L
  }

  fun sceneFileLastModified(context: Context): Long {
    val f = File(storeDir(context), SCENE_FILE)
    return if (f.isFile) f.lastModified() else 0L
  }

  fun sceneFramesLastModified(context: Context): Long {
    val f = File(File(storeDir(context), FRAMES_DIR), FRAMES_META_FILE)
    return if (f.isFile) f.lastModified() else 0L
  }

  fun saveState(context: Context, rawJson: String) {
    if (rawJson.length > MAX_JSON_CHARS) {
      throw WallpaperFileException("Live wallpaper state payload is too large.")
    }
    val parsed = parseState(rawJson)
      ?: throw WallpaperFileException("Invalid live wallpaper state payload.")

    synchronized(ioLock) {
      val dir = storeDir(context)
      writeTextAtomic(File(dir, STATE_FILE), rawJson)
      val sceneTaskFile = File(dir, SCENE_TASK_FILE)
      val existingTaskId = if (sceneTaskFile.isFile) sceneTaskFile.readText(Charsets.UTF_8).trim() else null
      if (existingTaskId != null && existingTaskId != parsed.taskId) {
        File(dir, SCENE_FILE).delete()
        sceneTaskFile.delete()
        clearFramesUnsafe(dir)
      }
    }
    notifyChanged()
  }

  fun loadState(context: Context): LiveTaskState? {
    val raw = synchronized(ioLock) {
      val f = File(storeDir(context), STATE_FILE)
      if (!f.isFile) return null
      try {
        f.readText(Charsets.UTF_8)
      } catch (_: Throwable) {
        null
      }
    } ?: return null
    return parseState(raw)
  }

  fun getPinnedTaskId(context: Context): String? {
    return loadState(context)?.taskId
  }

  fun saveSceneImage(context: Context, cacheFile: File, taskId: String): Boolean {
    if (taskId.isBlank()) return false
    var saved = false
    synchronized(ioLock) {
      val pinnedId = loadStateUnsafe(context)?.taskId ?: return false
      if (pinnedId != taskId) return false
      val dir = storeDir(context)
      val dest = File(dir, SCENE_FILE)
      val tmp = File(dir, "$SCENE_FILE.tmp")
      FileInputStream(cacheFile).use { input ->
        FileOutputStream(tmp).use { output ->
          input.copyTo(output)
          output.fd.sync()
        }
      }
      if (!tmp.renameTo(dest)) {
        tmp.copyTo(dest, overwrite = true)
        tmp.delete()
      }
      writeTextAtomic(File(dir, SCENE_TASK_FILE), taskId)
      clearFramesUnsafe(dir)
      saved = true
    }
    if (saved) notifyChanged()
    return saved
  }

  fun saveSceneFrames(
    context: Context,
    cacheFiles: List<File>,
    taskId: String,
    fps: Int,
    pixel: Boolean
  ): Boolean {
    if (taskId.isBlank() || cacheFiles.isEmpty()) return false
    var saved = false
    synchronized(ioLock) {
      val pinnedId = loadStateUnsafe(context)?.taskId ?: return false
      if (pinnedId != taskId) return false
      val dir = storeDir(context)
      val fDir = File(dir, FRAMES_DIR)
      if (!fDir.exists()) fDir.mkdirs()

      val count = min(cacheFiles.size, MAX_SCENE_FRAMES)
      for (i in 0 until count) {
        val src = cacheFiles[i]
        val name = "f_${i.toString().padStart(2, '0')}.png"
        val dest = File(fDir, name)
        val tmp = File(fDir, "$name.tmp")
        FileInputStream(src).use { input ->
          FileOutputStream(tmp).use { output ->
            input.copyTo(output)
            output.fd.sync()
          }
        }
        if (!tmp.renameTo(dest)) {
          tmp.copyTo(dest, overwrite = true)
          tmp.delete()
        }
      }
      // Remove any leftover frames from a previously longer loop.
      fDir.listFiles()?.forEach { child ->
        val m = Regex("^f_(\\d+)\\.png$").find(child.name)
        if (m != null) {
          val idx = m.groupValues[1].toIntOrNull() ?: MAX_SCENE_FRAMES
          if (idx >= count) child.delete()
        }
      }

      val meta = JSONObject().apply {
        put("taskId", taskId)
        put("count", count)
        put("fps", fps.coerceIn(1, 24))
        put("pixel", pixel)
      }
      writeTextAtomic(File(fDir, FRAMES_META_FILE), meta.toString())

      // Mirror frame 0 into scene.png so blurred backdrop & fallback stay in sync.
      val firstFrame = File(fDir, "f_00.png")
      if (firstFrame.isFile) {
        val sceneDest = File(dir, SCENE_FILE)
        val sceneTmp = File(dir, "$SCENE_FILE.tmp")
        FileInputStream(firstFrame).use { input ->
          FileOutputStream(sceneTmp).use { output ->
            input.copyTo(output)
            output.fd.sync()
          }
        }
        if (!sceneTmp.renameTo(sceneDest)) {
          sceneTmp.copyTo(sceneDest, overwrite = true)
          sceneTmp.delete()
        }
        writeTextAtomic(File(dir, SCENE_TASK_FILE), taskId)
      }
      saved = true
    }
    if (saved) notifyChanged()
    return saved
  }

  fun getSceneFrames(context: Context, expectedTaskId: String): LiveSceneFrames? {
    if (expectedTaskId.isBlank()) return null
    synchronized(ioLock) {
      val fDir = File(storeDir(context), FRAMES_DIR)
      val metaFile = File(fDir, FRAMES_META_FILE)
      if (!metaFile.isFile) return null
      return try {
        val obj = JSONObject(metaFile.readText(Charsets.UTF_8))
        if (obj.optString("taskId", "") != expectedTaskId) return null
        val count = obj.optInt("count", 0).coerceIn(0, MAX_SCENE_FRAMES)
        if (count <= 0) return null
        val fps = obj.optDouble("fps", 9.0).toFloat().coerceIn(1f, 24f)
        val pixel = obj.optBoolean("pixel", true)
        val files = ArrayList<File>(count)
        for (i in 0 until count) {
          val f = File(fDir, "f_${i.toString().padStart(2, '0')}.png")
          if (!f.isFile) return null
          files.add(f)
        }
        LiveSceneFrames(files = files, fps = fps, pixel = pixel)
      } catch (_: Throwable) {
        null
      }
    }
  }

  private fun clearFramesUnsafe(dir: File) {
    val fDir = File(dir, FRAMES_DIR)
    if (!fDir.exists()) return
    fDir.listFiles()?.forEach { it.delete() }
    fDir.delete()
  }

  fun updateDisplayPrefs(
    context: Context,
    calmMode: Boolean,
    gentleOverdue: Boolean,
    hideTimer: Boolean,
    lockScreenOnly: Boolean
  ) {
    var updated = false
    synchronized(ioLock) {
      val f = File(storeDir(context), STATE_FILE)
      if (!f.isFile) return
      try {
        val obj = JSONObject(f.readText(Charsets.UTF_8))
        obj.put("calmMode", calmMode)
        obj.put("gentleOverdue", gentleOverdue)
        obj.put("hideTimer", hideTimer)
        obj.put("lockScreenOnly", lockScreenOnly)
        writeTextAtomic(f, obj.toString())
        updated = true
      } catch (_: Throwable) {
      }
    }
    if (updated) notifyChanged()
  }

  fun getSceneImageFile(context: Context, expectedTaskId: String): File? {
    if (expectedTaskId.isBlank()) return null
    synchronized(ioLock) {
      val dir = storeDir(context)
      val sceneFile = File(dir, SCENE_FILE)
      val sceneTaskFile = File(dir, SCENE_TASK_FILE)
      if (!sceneFile.isFile || !sceneTaskFile.isFile) return null
      val owner = try {
        sceneTaskFile.readText(Charsets.UTF_8).trim()
      } catch (_: Throwable) {
        return null
      }
      return if (owner == expectedTaskId) sceneFile else null
    }
  }

  fun clear(context: Context) {
    synchronized(ioLock) {
      val dir = storeDir(context)
      File(dir, STATE_FILE).delete()
      File(dir, SCENE_FILE).delete()
      File(dir, SCENE_TASK_FILE).delete()
      clearFramesUnsafe(dir)
    }
    notifyChanged()
  }

  private fun loadStateUnsafe(context: Context): LiveTaskState? {
    val f = File(storeDir(context), STATE_FILE)
    if (!f.isFile) return null
    return try {
      parseState(f.readText(Charsets.UTF_8))
    } catch (_: Throwable) {
      null
    }
  }

  private fun writeTextAtomic(dest: File, content: String) {
    val tmp = File(dest.parentFile, "${dest.name}.tmp")
    FileOutputStream(tmp).use { out ->
      out.write(content.toByteArray(Charsets.UTF_8))
      out.fd.sync()
    }
    if (!tmp.renameTo(dest)) {
      dest.writeText(content, Charsets.UTF_8)
      tmp.delete()
    }
  }

  internal fun parseState(rawJson: String): LiveTaskState? {
    return try {
      val obj = JSONObject(rawJson)
      val taskId = obj.optString("taskId", "").trim()
      val title = obj.optString("title", "").trim()
      val themeId = obj.optString("themeId", "bonsai").trim().ifEmpty { "bonsai" }
      val bgRaw = obj.optString("background", "#0e0f11").trim()
      val background = if (Regex("^#[0-9a-fA-F]{3,8}$").matches(bgRaw)) bgRaw else "#0e0f11"
      if (taskId.isEmpty() || !obj.has("deadlineStartMs") || !obj.has("deadlineEndMs")) return null
      val deadlineStartMs = obj.getLong("deadlineStartMs")
      val deadlineEndMs = obj.getLong("deadlineEndMs")
      val updatedAtMs = obj.optLong("updatedAtMs", System.currentTimeMillis())
      val stepsArr = obj.optJSONArray("steps") ?: JSONArray()
      val steps = ArrayList<LiveStep>(stepsArr.length())
      for (i in 0 until stepsArr.length()) {
        val item = stepsArr.optJSONObject(i) ?: continue
        val sid = item.optString("id", "").trim()
        val label = item.optString("label", "").trim()
        if (sid.isEmpty() || label.isEmpty()) continue
        val done = item.optBoolean("done", false)
        val rawW = item.optDouble("weight", 1.0)
        val weight = if (rawW.isFinite() && rawW > 0.0) rawW else 1.0
        steps.add(LiveStep(id = sid, label = label, done = done, weight = weight))
      }
      val calmMode = obj.optBoolean("calmMode", false)
      val gentleOverdue = obj.optBoolean("gentleOverdue", true)
      val hideTimer = obj.optBoolean("hideTimer", false)
      val lockScreenOnly = obj.optBoolean("lockScreenOnly", false)
      val colorsArr = obj.optJSONArray("accentColors")
      val accentColors = ArrayList<String>(3)
      if (colorsArr != null) {
        val hexRe = Regex("^#[0-9a-fA-F]{3,8}$")
        for (i in 0 until min(colorsArr.length(), 3)) {
          val c = colorsArr.optString(i, "").trim()
          if (hexRe.matches(c)) accentColors.add(c)
        }
      }
      LiveTaskState(
        taskId = taskId,
        title = title.ifEmpty { "Untitled task" },
        themeId = themeId,
        background = background,
        deadlineStartMs = deadlineStartMs,
        deadlineEndMs = deadlineEndMs,
        steps = steps,
        updatedAtMs = updatedAtMs,
        calmMode = calmMode,
        gentleOverdue = gentleOverdue,
        hideTimer = hideTimer,
        lockScreenOnly = lockScreenOnly,
        accentColors = accentColors
      )
    } catch (_: Throwable) {
      null
    }
  }

  /* Pure math matching @do-it/scene-core -------------------------------- */

  fun derive(steps: List<LiveStep>, startMs: Long, endMs: Long, nowMs: Long): LiveDerived {
    var totalW = 0.0
    var doneW = 0.0
    var doneCount = 0
    for (s in steps) {
      val w = if (s.weight.isFinite() && s.weight > 0.0) s.weight else 1.0
      totalW += w
      if (s.done) {
        doneW += w
        doneCount++
      }
    }
    val progress = if (totalW > 0.0) doneW / totalW else 0.0
    val span = (endMs - startMs).toDouble()
    val timeUsed = if (span > 0.0) {
      ((nowMs - startMs).toDouble() / span).coerceIn(0.0, 1.0)
    } else if (nowMs >= endMs) {
      1.0
    } else {
      0.0
    }
    val finale = steps.isNotEmpty() && doneCount == steps.size
    return LiveDerived(
      progress = progress,
      timeUsed = timeUsed,
      pace = progress - timeUsed,
      finale = finale,
      doneCount = doneCount,
      total = steps.size
    )
  }

  fun paceStatus(finale: Boolean, timeUsed: Double, pace: Double): LivePaceStatus {
    val good = Color.rgb(0x8f, 0xbf, 0x8a)
    val warn = Color.rgb(0xd9, 0xb2, 0x6f)
    val bad = Color.rgb(0xe0, 0x8a, 0x78)
    return when {
      finale -> LivePaceStatus("complete", "Complete", good)
      timeUsed >= 1.0 -> LivePaceStatus("overdue", "Past the deadline", bad)
      pace < -0.2 -> LivePaceStatus("falling-behind", "Falling behind", bad)
      pace < -0.05 -> LivePaceStatus("slightly-behind", "Slightly behind", warn)
      pace > 0.05 -> LivePaceStatus("ahead", "Ahead", good)
      else -> LivePaceStatus("on-track", "On track", good)
    }
  }

  fun formatCountdown(finale: Boolean, endMs: Long, nowMs: Long): LiveCountdown {
    if (finale) return LiveCountdown("Complete", false)
    val ms = endMs - nowMs
    val overdue = ms < 0L
    var rest = kotlin.math.abs(ms) / 1000L
    val days = rest / 86400L; rest -= days * 86400L
    val hours = rest / 3600L; rest -= hours * 3600L
    val minutes = rest / 60L
    val seconds = rest - minutes * 60L
    val body = when {
      days > 0L -> "${days}d ${hours}h"
      hours > 0L -> "${hours}h ${minutes.toString().padStart(2, '0')}m"
      else -> "${minutes}m ${seconds.toString().padStart(2, '0')}s"
    }
    return if (overdue) LiveCountdown("$body overdue", true) else LiveCountdown("$body left", false)
  }

  fun pickSteps(steps: List<LiveStep>, maxRows: Int): PickedLiveSteps {
    val ordered = ArrayList<LiveStep>(steps.size)
    for (s in steps) if (!s.done) ordered.add(s)
    for (s in steps) if (s.done) ordered.add(s)
    val rows = max(0, floor(maxRows.toDouble()).toInt())
    var n = min(MAX_STEPS, min(rows, ordered.size))
    if (n < ordered.size && n == rows && n > 0) n -= 1
    return PickedLiveSteps(shown = ordered.subList(0, n), more = ordered.size - n)
  }
}
