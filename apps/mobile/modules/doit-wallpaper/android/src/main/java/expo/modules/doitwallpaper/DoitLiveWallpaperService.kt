package expo.modules.doitwallpaper

import android.app.KeyguardManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.service.wallpaper.WallpaperService
import android.view.Choreographer
import android.view.MotionEvent
import android.view.SurfaceHolder
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin

private data class RenderSnapshot(
  val version: Long,
  val fileLastModified: Long,
  val sceneLastModified: Long,
  val framesLastModified: Long,
  val state: LiveTaskState?,
  val sceneBitmap: Bitmap?,
  val blurredBackdrop: Bitmap?,
  val sceneFrames: List<Bitmap>?,
  val sceneFramesFps: Float,
  val sceneFramesPixel: Boolean
)

private data class AmbientParticle(
  val x0: Float,
  val y0: Float,
  val radiusScale: Float,
  val vx: Float,
  val vy: Float,
  val phase: Float,
  val speed: Float,
  val colorIndex: Int
)

/**
 * Android Live Wallpaper rendering the pinned Do-It task at 60fps using Choreographer + hardware canvas:
 * - Animated scene overlays inside every theme card (bonsai, night-skyline, potion-jar, constellation, default)
 * - Smooth interpolated progress bar, live countdown, time-used marker, pace, and checklist
 * - Optional "Lock screen only" privacy/calm mode that keeps the home screen clean when unlocked
 * - Calm / Low-Stimulation mode that pauses all motion and drops redraw cadence to save battery
 */
class DoitLiveWallpaperService : WallpaperService() {
  override fun onCreateEngine(): Engine = DoitEngine()

  inner class DoitEngine : Engine() {
    private val mainHandler = Handler(Looper.getMainLooper())
    private val choreographer = Choreographer.getInstance()
    private val loader = Executors.newSingleThreadExecutor()
    private val destroyed = AtomicBoolean(false)

    private var keyguardManager: KeyguardManager? = null
    private var receiverRegistered = false
    @Volatile
    private var isDeviceLocked = true
    private var lastLockCheckMs = 0L

    @Volatile
    private var visible = false
    @Volatile
    private var surfaceReady = false
    @Volatile
    private var widthPx = 0
    @Volatile
    private var heightPx = 0
    @Volatile
    private var snapshot = RenderSnapshot(0L, 0L, 0L, 0L, null, null, null, null, 9f, true)

    private var loadingQueued = false
    private val startMs = SystemClock.uptimeMillis()
    private var lastAnimUptimeMs = 0L

    // Smooth progress interpolation state
    private var lastProgressTaskId: String? = null
    private var displayedProgress = -1f

    // Reusable Paints & Typefaces (used on mainHandler render thread only, zero per-frame allocations)
    private val pixelBattleRenderer = PixelBattleRenderer()
    private val zoroWorkoutRenderer = ZoroWorkoutRenderer()
    private val shadowMonarchRenderer = ShadowMonarchRenderer()
    private val lofiDeskRenderer = LofiDeskRenderer()
    private val boldTypeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
    private val regularTypeface = Typeface.create(Typeface.DEFAULT, Typeface.NORMAL)

    private val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val strokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }
    private val bitmapPaint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
    private val pixelBitmapPaint = Paint().apply { isAntiAlias = false; isFilterBitmap = false }
    private val textPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val panelPaint = Paint(Paint.ANTI_ALIAS_FLAG)

    private val clipPath = Path()
    private val checkPath = Path()
    private val overlayPath = Path()
    private val rectTmp = RectF()
    private val sceneBounds = RectF()
    private val dueFormat = SimpleDateFormat("EEE, MMM d, h:mm a", Locale.getDefault())

    // Cached static layout / shader values
    private var cachedScrimH = -1f
    private var cachedScrimShader: LinearGradient? = null
    private var cachedTitleKey = ""
    private var cachedTitleLines: List<String> = emptyList()
    private var cachedDueEndMs = Long.MIN_VALUE
    private var cachedDueText = ""
    private var cachedPaletteThemeId = ""
    private var cachedPalette: IntArray = particlePalette("default")

    private val particles: List<AmbientParticle> = List(26) { idx ->
      val s1 = seeded(idx * 17 + 3)
      val s2 = seeded(idx * 31 + 7)
      val s3 = seeded(idx * 47 + 11)
      val s4 = seeded(idx * 61 + 19)
      val s5 = seeded(idx * 79 + 23)
      AmbientParticle(
        x0 = s1,
        y0 = s2,
        radiusScale = 0.35f + s3 * 0.75f,
        vx = (s4 - 0.5f) * 0.012f,
        vy = -(0.006f + s5 * 0.012f),
        phase = s3 * 6.28318f,
        speed = 0.8f + s4 * 1.4f,
        colorIndex = idx
      )
    }

    private val storeListener: () -> Unit = {
      if (!destroyed.get()) requestReload(force = true)
    }

    private val lockReceiver = object : BroadcastReceiver() {
      override fun onReceive(context: Context?, intent: Intent?) {
        if (destroyed.get()) return
        val action = intent?.action ?: return
        val nextLocked = when (action) {
          Intent.ACTION_SCREEN_OFF -> true
          Intent.ACTION_USER_PRESENT -> checkDeviceLocked()
          Intent.ACTION_SCREEN_ON -> {
            if (snapshot.state?.calmMode != true) {
              when (snapshot.state?.themeId) {
                "shadow-monarch" -> shadowMonarchRenderer.onScreenWake()
                "lofi-desk" -> lofiDeskRenderer.onScreenWake()
              }
            }
            checkDeviceLocked()
          }
          else -> return
        }
        if (nextLocked != isDeviceLocked) {
          isDeviceLocked = nextLocked
          lastLockCheckMs = SystemClock.uptimeMillis()
          if (visible && surfaceReady) drawFrame()
        }
      }
    }

    private val vsyncCallback = object : Choreographer.FrameCallback {
      override fun doFrame(frameTimeNanos: Long) {
        if (destroyed.get() || !visible || !surfaceReady) return
        if (snapshot.state?.calmMode == true) {
          scheduleDrawLoop()
          return
        }
        drawFrame()
        if (!destroyed.get() && visible && surfaceReady && snapshot.state?.calmMode != true) {
          choreographer.postFrameCallback(this)
        }
      }
    }

    private val calmRunnable = object : Runnable {
      override fun run() {
        if (destroyed.get() || !visible || !surfaceReady) return
        drawFrame()
        if (!destroyed.get() && visible && surfaceReady) {
          if (snapshot.state?.calmMode == true) {
            mainHandler.postDelayed(this, 10_000L)
          } else {
            scheduleDrawLoop()
          }
        }
      }
    }

    override fun onCreate(surfaceHolder: SurfaceHolder?) {
      super.onCreate(surfaceHolder)
      setTouchEventsEnabled(true)
      keyguardManager = applicationContext.getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager
      isDeviceLocked = checkDeviceLocked()
      registerLockReceiver()
      LiveWallpaperStore.addListener(storeListener)
      requestReload(force = true)
    }

    override fun onSurfaceCreated(holder: SurfaceHolder?) {
      super.onSurfaceCreated(holder)
      surfaceReady = true
      isDeviceLocked = checkDeviceLocked()
      requestReload(force = false)
      scheduleDrawLoop()
    }

    override fun onSurfaceChanged(holder: SurfaceHolder?, format: Int, width: Int, height: Int) {
      super.onSurfaceChanged(holder, format, width, height)
      widthPx = width
      heightPx = height
      surfaceReady = width > 0 && height > 0
      drawFrame()
      scheduleDrawLoop()
    }

    override fun onTouchEvent(event: MotionEvent?) {
      if (event?.action == MotionEvent.ACTION_DOWN) {
        val st = snapshot.state
        if (st != null && !st.calmMode && sceneBounds.width() > 0f && sceneBounds.height() > 0f) {
          val nx = (event.x - sceneBounds.left) / sceneBounds.width()
          val ny = (event.y - sceneBounds.top) / sceneBounds.height()
          if (nx in 0f..1f && ny in 0f..1f) {
            when (st.themeId) {
              "shadow-monarch" -> shadowMonarchRenderer.onTouch(nx, ny)
              "lofi-desk" -> lofiDeskRenderer.onTap(nx, ny)
            }
          }
        }
      }
      super.onTouchEvent(event)
    }

    override fun onVisibilityChanged(visible: Boolean) {
      this.visible = visible
      if (visible) {
        if (snapshot.state?.calmMode != true) {
          when (snapshot.state?.themeId) {
            "shadow-monarch" -> shadowMonarchRenderer.onScreenWake()
            "lofi-desk" -> lofiDeskRenderer.onScreenWake()
          }
        }
        isDeviceLocked = checkDeviceLocked()
        lastLockCheckMs = SystemClock.uptimeMillis()
        lastAnimUptimeMs = lastLockCheckMs
        val currentMod = LiveWallpaperStore.stateFileLastModified(applicationContext)
        val currentSceneMod = LiveWallpaperStore.sceneFileLastModified(applicationContext)
        val currentFramesMod = LiveWallpaperStore.sceneFramesLastModified(applicationContext)
        val currentVer = LiveWallpaperStore.getVersion()
        val snap = snapshot
        if (snap.version != currentVer || snap.fileLastModified != currentMod || snap.sceneLastModified != currentSceneMod || snap.framesLastModified != currentFramesMod) {
          requestReload(force = true)
        }
        drawFrame()
        scheduleDrawLoop()
      } else {
        stopDrawLoop()
      }
    }

    override fun onSurfaceDestroyed(holder: SurfaceHolder?) {
      surfaceReady = false
      stopDrawLoop()
      super.onSurfaceDestroyed(holder)
    }

    override fun onDestroy() {
      destroyed.set(true)
      visible = false
      surfaceReady = false
      stopDrawLoop()
      mainHandler.removeCallbacksAndMessages(null)
      unregisterLockReceiver()
      LiveWallpaperStore.removeListener(storeListener)
      loader.shutdownNow()
      super.onDestroy()
    }

    private fun stopDrawLoop() {
      choreographer.removeFrameCallback(vsyncCallback)
      mainHandler.removeCallbacks(calmRunnable)
    }

    private fun scheduleDrawLoop() {
      stopDrawLoop()
      if (destroyed.get() || !visible || !surfaceReady) return
      if (snapshot.state?.calmMode == true) {
        mainHandler.postDelayed(calmRunnable, 10_000L)
      } else {
        choreographer.postFrameCallback(vsyncCallback)
      }
    }

    private fun checkDeviceLocked(): Boolean {
      val km = keyguardManager ?: return false
      return try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP_MR1) {
          km.isKeyguardLocked || km.isDeviceLocked
        } else {
          km.isKeyguardLocked
        }
      } catch (_: Throwable) {
        km.isKeyguardLocked
      }
    }

    private fun registerLockReceiver() {
      if (receiverRegistered) return
      val filter = IntentFilter().apply {
        addAction(Intent.ACTION_SCREEN_ON)
        addAction(Intent.ACTION_SCREEN_OFF)
        addAction(Intent.ACTION_USER_PRESENT)
      }
      try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
          applicationContext.registerReceiver(lockReceiver, filter, Context.RECEIVER_NOT_EXPORTED)
        } else {
          applicationContext.registerReceiver(lockReceiver, filter)
        }
        receiverRegistered = true
      } catch (_: Throwable) {
      }
    }

    private fun unregisterLockReceiver() {
      if (!receiverRegistered) return
      receiverRegistered = false
      try {
        applicationContext.unregisterReceiver(lockReceiver)
      } catch (_: Throwable) {
      }
    }

    private fun requestReload(force: Boolean) {
      if (destroyed.get()) return
      synchronized(this) {
        if (loadingQueued && !force) return
        loadingQueued = true
      }
      try {
        loader.execute {
          try {
            if (destroyed.get()) return@execute
            val ver = LiveWallpaperStore.getVersion()
            val mod = LiveWallpaperStore.stateFileLastModified(applicationContext)
            val sceneMod = LiveWallpaperStore.sceneFileLastModified(applicationContext)
            val framesMod = LiveWallpaperStore.sceneFramesLastModified(applicationContext)
            val state = LiveWallpaperStore.loadState(applicationContext)
            var sceneBitmap: Bitmap? = null
            var blurred: Bitmap? = null
            var sceneFrames: List<Bitmap>? = null
            var sceneFramesFps = 9f
            var sceneFramesPixel = true
            if (state != null) {
              val storedFrames = LiveWallpaperStore.getSceneFrames(applicationContext, state.taskId)
              if (storedFrames != null && storedFrames.files.isNotEmpty()) {
                val decoded = ArrayList<Bitmap>(storedFrames.files.size)
                for (f in storedFrames.files) {
                  val bmp = decodeBoundedBitmap(f.absolutePath, 640)
                  if (bmp != null) decoded.add(bmp)
                }
                if (decoded.isNotEmpty()) {
                  sceneFrames = decoded
                  sceneFramesFps = storedFrames.fps
                  sceneFramesPixel = storedFrames.pixel
                  sceneBitmap = decoded[0]
                  blurred = makeBlurredBackdrop(decoded[0])
                }
              }
              if (sceneBitmap == null) {
                val sceneFile = LiveWallpaperStore.getSceneImageFile(applicationContext, state.taskId)
                if (sceneFile != null && sceneFile.isFile) {
                  sceneBitmap = decodeBoundedBitmap(sceneFile.absolutePath, 1440)
                  if (sceneBitmap != null) {
                    blurred = makeBlurredBackdrop(sceneBitmap)
                  }
                }
              }
            }
            snapshot = RenderSnapshot(
              version = ver,
              fileLastModified = mod,
              sceneLastModified = sceneMod,
              framesLastModified = framesMod,
              state = state,
              sceneBitmap = sceneBitmap,
              blurredBackdrop = blurred,
              sceneFrames = sceneFrames,
              sceneFramesFps = sceneFramesFps,
              sceneFramesPixel = sceneFramesPixel
            )
            if (!destroyed.get() && visible && surfaceReady) {
              mainHandler.post {
                drawFrame()
                scheduleDrawLoop()
              }
            }
          } catch (_: Throwable) {
          } finally {
            synchronized(this@DoitEngine) { loadingQueued = false }
          }
        }
      } catch (_: Throwable) {
        synchronized(this) { loadingQueued = false }
      }
    }

    private fun drawFrame() {
      if (destroyed.get() || !surfaceReady) return
      val holder = surfaceHolder ?: return
      var canvas: Canvas? = null
      try {
        canvas = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
          try {
            holder.lockHardwareCanvas()
          } catch (_: Throwable) {
            holder.lockCanvas()
          }
        } else {
          holder.lockCanvas()
        }
        if (canvas == null) return
        val w = canvas.width
        val h = canvas.height
        if (w <= 0 || h <= 0) return
        widthPx = w
        heightPx = h
        renderCanvas(canvas, w.toFloat(), h.toFloat())
      } catch (_: Throwable) {
      } finally {
        if (canvas != null) {
          try {
            holder.unlockCanvasAndPost(canvas)
          } catch (_: Throwable) {
          }
        }
      }
    }

    private fun getPalette(themeId: String, accentColors: List<String> = emptyList()): IntArray {
      val key = if (accentColors.isEmpty()) themeId else "$themeId|${accentColors.joinToString(",")}"
      if (key != cachedPaletteThemeId) {
        cachedPaletteThemeId = key
        cachedPalette = if (accentColors.isNotEmpty()) {
          accentColors.mapNotNull { hex ->
            try { Color.parseColor(hex) } catch (_: Throwable) { null }
          }.toIntArray().takeIf { it.isNotEmpty() } ?: particlePalette(themeId)
        } else {
          particlePalette(themeId)
        }
      }
      return cachedPalette
    }

    private fun drawBackdrop(canvas: Canvas, w: Float, h: Float, bgColor: Int, blurBmp: Bitmap?, themeId: String, accentColors: List<String> = emptyList()) {
      canvas.drawColor(bgColor)
      if (blurBmp != null && blurBmp.width > 0 && blurBmp.height > 0) {
        val aspect = blurBmp.width.toFloat() / blurBmp.height.toFloat()
        var dw = w
        var dh = w / aspect
        if (dh < h) {
          dh = h
          dw = h * aspect
        }
        rectTmp.set((w - dw) / 2f, (h - dh) / 2f, (w + dw) / 2f, (h + dh) / 2f)
        canvas.drawBitmap(blurBmp, null, rectTmp, bitmapPaint)
      } else {
        drawBackdropGlow(canvas, w, h, themeId, accentColors)
      }

      if (cachedScrimShader == null || cachedScrimH != h) {
        cachedScrimH = h
        cachedScrimShader = LinearGradient(
          0f, 0f, 0f, h,
          intArrayOf(Color.argb(77, 0, 0, 0), Color.argb(64, 0, 0, 0), Color.argb(158, 0, 0, 0)),
          floatArrayOf(0f, 0.45f, 1f),
          Shader.TileMode.CLAMP
        )
      }
      fillPaint.shader = cachedScrimShader
      canvas.drawRect(0f, 0f, w, h, fillPaint)
      fillPaint.shader = null
    }

    private fun renderCanvas(canvas: Canvas, w: Float, h: Float) {
      val snap = snapshot
      val state = snap.state
      val uptimeMs = SystemClock.uptimeMillis()
      val elapsedSec = ((uptimeMs - startMs).coerceAtLeast(0L)) / 1000f
      val dt = if (lastAnimUptimeMs > 0L) ((uptimeMs - lastAnimUptimeMs).coerceIn(0L, 120L) / 1000f) else 0.016f
      lastAnimUptimeMs = uptimeMs
      val u = w / 100f

      if (state == null) {
        drawEmptyState(canvas, w, h, u, elapsedSec)
        return
      }

      val bgColor = parseColorSafe(state.background, Color.rgb(0x0e, 0x0f, 0x11))

      // Refresh lock status periodically while visible when Lock-screen-only mode is enabled
      if (state.lockScreenOnly && !isPreview) {
        if (uptimeMs - lastLockCheckMs > 250L) {
          isDeviceLocked = checkDeviceLocked()
          lastLockCheckMs = uptimeMs
        }
        if (!isDeviceLocked) {
          // Home screen unlocked: keep home wallpaper calm, dark, and distraction-free
          drawBackdrop(canvas, w, h, bgColor, snap.blurredBackdrop, state.themeId, state.accentColors)
          return
        }
      }

      val sceneBmp = snap.sceneBitmap
      val sceneAspect = if (sceneBmp != null && sceneBmp.width > 0 && sceneBmp.height > 0) {
        sceneBmp.width.toFloat() / sceneBmp.height.toFloat()
      } else {
        1.5f
      }
      val safeTop = readStatusBarHeightPx().toFloat().coerceAtMost(h * 0.2f)

      // Layout matching packages/scene-core/src/wallpaper.ts
      val margin = 6f * u
      val top = max(h * 0.25f, safeTop + 20f * u)
      val bottom = h * 0.91f
      val gap = 4f * u
      val minPanel = min(h * 0.30f, 70f * u)

      var sceneW = w - 2f * margin
      var sceneH = sceneW / sceneAspect
      val maxSceneH = max(h * 0.12f, bottom - top - gap - minPanel)
      if (sceneH > maxSceneH) {
        sceneH = maxSceneH
        sceneW = sceneH * sceneAspect
      }
      val sceneX = (w - sceneW) / 2f
      val sceneY = top
      val panelX = margin
      val panelYArea = sceneY + sceneH + gap
      val panelW = w - 2f * margin
      val panelMaxH = max(0f, bottom - panelYArea)

      val nowMs = System.currentTimeMillis()
      val d = LiveWallpaperStore.derive(state.steps, state.deadlineStartMs, state.deadlineEndMs, nowMs)
      val targetProgress = d.progress.toFloat().coerceIn(0f, 1f)
      if (lastProgressTaskId != state.taskId || displayedProgress < 0f || state.calmMode) {
        lastProgressTaskId = state.taskId
        displayedProgress = targetProgress
      } else {
        val alpha = 1f - exp(-dt * 8f)
        displayedProgress += (targetProgress - displayedProgress) * alpha
        if (kotlin.math.abs(targetProgress - displayedProgress) < 0.001f) {
          displayedProgress = targetProgress
        }
      }

      // 1. Backdrop + subtle floating particles behind the scene card
      drawBackdrop(canvas, w, h, bgColor, snap.blurredBackdrop, state.themeId, state.accentColors)
      val palette = getPalette(state.themeId, state.accentColors)
      if (!state.calmMode) {
        drawParticles(canvas, w, h, u, elapsedSec, palette)
      }

      // 2. Live Theme Card (native 60fps Pixel Battle for naruto-pain, or artwork + live overlay)
      val sceneRadius = 4.5f * u
      sceneBounds.set(sceneX, sceneY, sceneX + sceneW, sceneY + sceneH)
      canvas.save()
      clipPath.reset()
      clipPath.addRoundRect(sceneBounds, sceneRadius, sceneRadius, Path.Direction.CW)
      canvas.clipPath(clipPath)
      fillPaint.color = bgColor
      canvas.drawRect(sceneBounds, fillPaint)
      if (state.themeId == "naruto-pain") {
        pixelBattleRenderer.render(canvas, sceneBounds, state.taskId, d, dt, state.calmMode)
      } else if (state.themeId == "zoro-workout") {
        zoroWorkoutRenderer.render(canvas, sceneBounds, state.taskId, d, dt, state.calmMode)
      } else if (state.themeId == "shadow-monarch") {
        shadowMonarchRenderer.render(canvas, sceneBounds, state.taskId, d, dt, state.calmMode)
      } else if (state.themeId == "lofi-desk") {
        lofiDeskRenderer.render(canvas, sceneBounds, state.taskId, d, dt, state.calmMode)
      } else if (!snap.sceneFrames.isNullOrEmpty()) {
        val frames = snap.sceneFrames
        val idx = if (state.calmMode || frames.size == 1) 0 else positiveMod((elapsedSec * snap.sceneFramesFps).toFloat(), frames.size.toFloat()).toInt().coerceIn(0, frames.size - 1)
        canvas.drawBitmap(frames[idx], null, sceneBounds, if (snap.sceneFramesPixel) pixelBitmapPaint else bitmapPaint)
      } else {
        if (sceneBmp != null && sceneBmp.width > 0 && sceneBmp.height > 0) {
          canvas.drawBitmap(sceneBmp, null, sceneBounds, bitmapPaint)
        } else {
          drawFallbackSceneArt(canvas, sceneBounds, u, state.themeId, palette)
        }
        if (!state.calmMode) {
          drawLiveThemeOverlay(canvas, sceneBounds, state.themeId, elapsedSec, displayedProgress, d.finale, palette)
        }
      }
      canvas.restore()

      rectTmp.set(sceneX + 0.5f, sceneY + 0.5f, sceneX + sceneW - 0.5f, sceneY + sceneH - 0.5f)
      strokePaint.color = Color.argb(36, 255, 255, 255)
      strokePaint.strokeWidth = max(1f, 0.25f * u)
      canvas.drawRoundRect(rectTmp, sceneRadius, sceneRadius, strokePaint)

      // 3. Live Panel
      val status = LiveWallpaperStore.paceStatus(d.finale, d.timeUsed, d.pace)
      val countdown = LiveWallpaperStore.formatCountdown(d.finale, state.deadlineEndMs, nowMs)

      val pad = 5.5f * u
      val innerW = max(1f, panelW - pad * 2f)
      val titleSize = 6.4f * u
      val subSize = 3.6f * u
      val metaSize = 4.4f * u
      val barH = 1.6f * u
      val rowH = 7.6f * u
      val labelSize = 4.2f * u
      val box = 4.4f * u

      textPaint.typeface = boldTypeface
      textPaint.textSize = titleSize
      val titleKey = "${state.taskId}|${state.title}|${innerW.roundToInt()}"
      val titleLines = if (titleKey == cachedTitleKey) {
        cachedTitleLines
      } else {
        val wrapped = wrapText(state.title, textPaint, innerW, 2)
        cachedTitleKey = titleKey
        cachedTitleLines = wrapped
        wrapped
      }

      val headerH = pad +
        titleLines.size * titleSize * 1.2f +
        subSize * 1.9f +
        metaSize * 1.6f +
        barH +
        4.5f * u

      val rowsFit = max(0, floor(((panelMaxH - headerH - pad * 0.8f) / rowH).toDouble()).toInt())
      val picked = LiveWallpaperStore.pickSteps(state.steps, rowsFit)
      val usedRows = picked.shown.size +
        (if (picked.more > 0 && rowsFit > 0) 1 else 0) +
        (if (state.steps.isEmpty()) 1 else 0)
      val panelH = min(panelMaxH, headerH + usedRows * rowH + pad * 0.9f)
      val py = panelYArea + panelMaxH - panelH
      val panelRadius = 5.5f * u

      // Hardware-safe soft elevation shadow behind glass panel (no setShadowLayer)
      rectTmp.set(panelX - 0.6f * u, py + 1.2f * u, panelX + panelW + 0.6f * u, py + panelH + 2.2f * u)
      panelPaint.color = Color.argb(92, 0, 0, 0)
      canvas.drawRoundRect(rectTmp, panelRadius + 0.8f * u, panelRadius + 0.8f * u, panelPaint)

      rectTmp.set(panelX, py, panelX + panelW, py + panelH)
      panelPaint.color = Color.argb(208, 12, 13, 15)
      canvas.drawRoundRect(rectTmp, panelRadius, panelRadius, panelPaint)

      rectTmp.set(panelX + 0.5f, py + 0.5f, panelX + panelW - 0.5f, py + panelH - 0.5f)
      strokePaint.color = Color.argb(28, 255, 255, 255)
      strokePaint.strokeWidth = max(1f, 0.25f * u)
      canvas.drawRoundRect(rectTmp, panelRadius, panelRadius, strokePaint)

      val x0 = panelX + pad
      var y = py + pad

      // Title
      textPaint.color = COLOR_TEXT
      textPaint.typeface = boldTypeface
      textPaint.textSize = titleSize
      textPaint.textAlign = Paint.Align.LEFT
      for (line in titleLines) {
        drawTopText(canvas, line, x0, y, textPaint)
        y += titleSize * 1.2f
      }

      // Due date
      textPaint.typeface = regularTypeface
      textPaint.textSize = subSize
      textPaint.color = COLOR_TEXT2
      if (state.deadlineEndMs != cachedDueEndMs) {
        cachedDueEndMs = state.deadlineEndMs
        cachedDueText = "Due ${dueFormat.format(Date(state.deadlineEndMs))}"
      }
      drawTopText(canvas, fitText(cachedDueText, textPaint, innerW), x0, y + 0.3f * u, textPaint)
      y += subSize * 1.9f

      // Countdown · pace on left, % on right
      textPaint.typeface = boldTypeface
      textPaint.textSize = metaSize
      val pctText = "${(displayedProgress * 100f).roundToInt()}%"
      val pctW = textPaint.measureText(pctText)

      textPaint.color = if (d.finale) COLOR_GOOD else COLOR_ACCENT
      textPaint.textAlign = Paint.Align.RIGHT
      drawTopText(canvas, pctText, x0 + innerW, y, textPaint)

      textPaint.textAlign = Paint.Align.LEFT
      val maxLeftW = max(1f, innerW - pctW - 3f * u)
      if (state.hideTimer && !d.finale) {
        val stepSummary = if (d.total == 0) "No steps yet" else "${d.doneCount} of ${d.total} steps"
        val fittedSummary = fitText(stepSummary, textPaint, maxLeftW)
        textPaint.color = COLOR_TEXT
        drawTopText(canvas, fittedSummary, x0, y, textPaint)
        val cw = min(textPaint.measureText(fittedSummary), maxLeftW)
        if (status.kind != "overdue") {
          textPaint.typeface = regularTypeface
          textPaint.textSize = metaSize * 0.82f
          textPaint.color = status.colorInt
          val paceText = " · ${status.label}"
          if (cw + textPaint.measureText(paceText) < maxLeftW) {
            drawTopText(canvas, paceText, x0 + cw, y + metaSize * 0.12f, textPaint)
          }
        }
      } else if (state.gentleOverdue && countdown.overdue && !d.finale) {
        val fittedGentle = fitText("Needs a new date", textPaint, maxLeftW)
        textPaint.color = COLOR_TEXT2
        drawTopText(canvas, fittedGentle, x0, y, textPaint)
      } else {
        val fittedCountdown = fitText(countdown.text, textPaint, maxLeftW)
        textPaint.color = if (countdown.overdue && !d.finale) COLOR_BAD else COLOR_TEXT
        drawTopText(canvas, fittedCountdown, x0, y, textPaint)
        val cw = min(textPaint.measureText(fittedCountdown), maxLeftW)

        if (!d.finale && status.kind != "overdue") {
          textPaint.typeface = regularTypeface
          textPaint.textSize = metaSize * 0.82f
          textPaint.color = status.colorInt
          val paceText = " · ${status.label}"
          if (cw + textPaint.measureText(paceText) < maxLeftW) {
            drawTopText(canvas, paceText, x0 + cw, y + metaSize * 0.12f, textPaint)
          }
        }
      }
      y += metaSize * 1.6f

      // Progress bar with smooth fill and moving time-used marker
      rectTmp.set(x0, y, x0 + innerW, y + barH)
      fillPaint.color = Color.argb(31, 255, 255, 255)
      canvas.drawRoundRect(rectTmp, barH / 2f, barH / 2f, fillPaint)
      if (displayedProgress > 0.002f) {
        val fillW = max(barH, innerW * displayedProgress)
        rectTmp.set(x0, y, min(x0 + innerW, x0 + fillW), y + barH)
        fillPaint.color = if (d.finale) COLOR_GOOD else COLOR_ACCENT
        canvas.drawRoundRect(rectTmp, barH / 2f, barH / 2f, fillPaint)
      }
      if (!d.finale) {
        val markerX = x0 + innerW * d.timeUsed.toFloat().coerceIn(0f, 1f)
        fillPaint.color = Color.argb(192, 255, 255, 255)
        canvas.drawRect(
          markerX - 0.2f * u,
          y - 0.8f * u,
          markerX + 0.2f * u,
          y + barH + 0.8f * u,
          fillPaint
        )
      }
      y += barH + 4.5f * u

      // Steps
      textPaint.textSize = labelSize
      if (state.steps.isEmpty()) {
        textPaint.typeface = regularTypeface
        textPaint.color = COLOR_TEXT3
        drawTopText(canvas, "No steps yet", x0, y + (rowH - labelSize) / 2f, textPaint)
      }
      for (step in picked.shown) {
        val by = y + (rowH - box) / 2f
        rectTmp.set(x0, by, x0 + box, by + box)
        if (step.done) {
          fillPaint.color = COLOR_ACCENT
          canvas.drawRoundRect(rectTmp, 1.1f * u, 1.1f * u, fillPaint)

          strokePaint.color = COLOR_ACCENT_INK
          strokePaint.strokeWidth = 0.7f * u
          strokePaint.strokeCap = Paint.Cap.ROUND
          strokePaint.strokeJoin = Paint.Join.ROUND
          checkPath.reset()
          checkPath.moveTo(x0 + box * 0.25f, by + box * 0.52f)
          checkPath.lineTo(x0 + box * 0.43f, by + box * 0.70f)
          checkPath.lineTo(x0 + box * 0.76f, by + box * 0.32f)
          canvas.drawPath(checkPath, strokePaint)
        } else {
          strokePaint.color = Color.argb(140, 255, 255, 255)
          strokePaint.strokeWidth = 0.4f * u
          canvas.drawRoundRect(rectTmp, 1.1f * u, 1.1f * u, strokePaint)
        }

        val lx = x0 + box + 3f * u
        val ly = y + (rowH - labelSize) / 2f - 0.2f * u
        textPaint.typeface = if (step.done) regularTypeface else boldTypeface
        textPaint.textSize = labelSize
        textPaint.color = if (step.done) COLOR_TEXT3 else COLOR_TEXT
        val label = fitText(step.label, textPaint, max(1f, innerW - box - 3f * u))
        drawTopText(canvas, label, lx, ly, textPaint)
        if (step.done) {
          val lw = textPaint.measureText(label)
          fillPaint.color = COLOR_TEXT3
          val strikeY = ly + labelSize * 0.55f
          canvas.drawRect(lx, strikeY, lx + lw, strikeY + max(1f, 0.22f * u), fillPaint)
        }
        y += rowH
      }
      if (picked.more > 0 && rowsFit > 0) {
        textPaint.typeface = regularTypeface
        textPaint.textSize = labelSize * 0.95f
        textPaint.color = COLOR_TEXT2
        drawTopText(canvas, "+${picked.more} more", x0 + box + 3f * u, y + (rowH - labelSize) / 2f, textPaint)
      }
    }

    /** Subtle ambient motion layered cleanly inside the clipped scene artwork card per theme. */
    private fun drawLiveThemeOverlay(
      canvas: Canvas,
      bounds: RectF,
      themeId: String,
      t: Float,
      progress: Float,
      finale: Boolean,
      palette: IntArray
    ) {
      val bw = bounds.width()
      val bh = bounds.height()
      if (bw <= 0f || bh <= 0f) return
      val su = bw / 100f

      when (themeId) {
        "bonsai" -> drawBonsaiOverlay(canvas, bounds, bw, bh, su, t, progress, finale)
        "night-skyline" -> drawNightSkylineOverlay(canvas, bounds, bw, bh, su, t, finale)
        "potion-jar" -> drawPotionJarOverlay(canvas, bounds, bw, bh, su, t, progress, finale)
        "constellation" -> drawConstellationOverlay(canvas, bounds, bw, bh, su, t, progress, finale)
        else -> drawDefaultOverlay(canvas, bounds, bw, bh, su, t, palette)
      }
    }

    private fun drawBonsaiOverlay(
      canvas: Canvas,
      bounds: RectF,
      bw: Float,
      bh: Float,
      su: Float,
      t: Float,
      progress: Float,
      finale: Boolean
    ) {
      // 1. Breathing warm sunlight shafts from top-left
      val beamAlphaBase = 10 + (progress * 10f).roundToInt()
      for (i in 0 until 2) {
        val pulse = 0.55f + 0.45f * sin(t * (0.45f + i * 0.15f) + i * 1.4f)
        val xStart = bounds.left + bw * (0.06f + i * 0.18f)
        val spread = bw * (0.14f + i * 0.04f)
        overlayPath.reset()
        overlayPath.moveTo(xStart, bounds.top)
        overlayPath.lineTo(xStart + spread, bounds.top)
        overlayPath.lineTo(xStart + spread + bw * 0.36f, bounds.bottom)
        overlayPath.lineTo(xStart + bw * 0.24f, bounds.bottom)
        overlayPath.close()
        fillPaint.color = Color.argb((beamAlphaBase * pulse).roundToInt().coerceIn(4, 34), 0xff, 0xe8, 0xb8)
        canvas.drawPath(overlayPath, fillPaint)
      }

      // 2. Drifting cherry-blossom petals (more plentiful as bonsai blooms toward completion)
      val petalCount = if (finale) 16 else 10
      for (i in 0 until petalCount) {
        val s1 = seeded(i * 19 + 5)
        val s2 = seeded(i * 37 + 11)
        val s3 = seeded(i * 53 + 17)
        val px = bounds.left + positiveMod(s1 + t * (0.018f + s3 * 0.014f) + sin(t * 0.9f + s2 * 6.28f) * 0.03f, 1.08f) * bw - bw * 0.04f
        val py = bounds.top + positiveMod(s2 + t * (0.028f + s3 * 0.022f), 1.08f) * bh - bh * 0.04f
        val fade = sin(clamp01((py - bounds.top) / bh) * Math.PI).toFloat().coerceIn(0.15f, 1f)
        val rot = t * (35f + s3 * 45f) + s1 * 180f
        val pr = (0.75f + s3 * 0.55f) * su
        canvas.save()
        canvas.translate(px, py)
        canvas.rotate(rot)
        fillPaint.color = Color.argb((fade * if (i % 3 == 0) 185f else 145f).roundToInt(), 0xf7, 0xc3, 0xd0)
        rectTmp.set(-pr * 1.4f, -pr * 0.72f, pr * 1.4f, pr * 0.72f)
        canvas.drawOval(rectTmp, fillPaint)
        canvas.restore()
      }

      // 3. Soft sunlit pollen / firefly motes near the foliage
      for (i in 0 until 6) {
        val s1 = seeded(i * 41 + 29)
        val s2 = seeded(i * 67 + 13)
        val mx = bounds.left + bw * (0.28f + s1 * 0.52f) + sin(t * 0.8f + i) * 2.2f * su
        val my = bounds.top + bh * (0.22f + s2 * 0.48f) + cos(t * 0.65f + i * 1.3f) * 1.8f * su
        val pulse = 0.35f + 0.65f * (0.5f + 0.5f * sin(t * 1.6f + i * 1.7f))
        fillPaint.color = Color.argb((pulse * 120f).roundToInt(), 0xff, 0xf1, 0xc2)
        canvas.drawCircle(mx, my, 0.55f * su, fillPaint)
      }
    }

    private fun drawNightSkylineOverlay(
      canvas: Canvas,
      bounds: RectF,
      bw: Float,
      bh: Float,
      su: Float,
      t: Float,
      finale: Boolean
    ) {
      // 1. Twinkling sky stars
      for (i in 0 until 16) {
        val sx = bounds.left + bw * (0.05f + seeded(i * 23 + 3) * 0.90f)
        val sy = bounds.top + bh * (0.06f + seeded(i * 43 + 7) * 0.46f)
        val twinkle = 0.25f + 0.75f * (0.5f + 0.5f * sin(t * (1.2f + seeded(i * 17) * 2.2f) + i * 2.1f))
        val r = (0.32f + seeded(i * 61) * 0.42f) * su
        fillPaint.color = Color.argb((twinkle * 175f).roundToInt(), 0xe8, 0xf0, 0xff)
        canvas.drawCircle(sx, sy, r, fillPaint)
      }

      // 2. Drifting translucent cloud wisps
      for (i in 0 until 2) {
        val cx = bounds.left + positiveMod(0.15f + i * 0.48f + t * (0.008f + i * 0.004f), 1.3f) * bw - bw * 0.15f
        val cy = bounds.top + bh * (0.16f + i * 0.11f)
        val cw = bw * (0.24f + i * 0.06f)
        val ch = bh * 0.065f
        fillPaint.color = Color.argb(14, 0xc8, 0xd8, 0xf0)
        rectTmp.set(cx - cw * 0.5f, cy - ch * 0.5f, cx + cw * 0.5f, cy + ch * 0.5f)
        canvas.drawRoundRect(rectTmp, ch * 0.5f, ch * 0.5f, fillPaint)
        rectTmp.set(cx - cw * 0.22f, cy - ch * 0.85f, cx + cw * 0.28f, cy + ch * 0.2f)
        canvas.drawRoundRect(rectTmp, ch * 0.5f, ch * 0.5f, fillPaint)
      }

      // 3. Soft warm city window glints along the skyline band
      for (i in 0 until 10) {
        val wx = bounds.left + bw * (0.08f + seeded(i * 71 + 11) * 0.84f)
        val wy = bounds.top + bh * (0.58f + seeded(i * 89 + 5) * 0.27f)
        val flicker = 0.25f + 0.75f * (0.5f + 0.5f * sin(t * (0.55f + seeded(i * 13) * 0.9f) + i * 1.9f))
        fillPaint.color = Color.argb((flicker * 135f).roundToInt(), 0xff, 0xd8, 0x8e)
        canvas.drawCircle(wx, wy, 0.42f * su, fillPaint)
      }

      // 4. Periodic shooting star across the upper sky
      val meteorCycle = positiveMod(t, 8.5f)
      if (meteorCycle < 1.0f) {
        val p = meteorCycle
        val mx = bounds.left + bw * (0.18f + p * 0.55f)
        val my = bounds.top + bh * (0.10f + p * 0.22f)
        val alpha = (sin(p * Math.PI).toFloat() * 190f).roundToInt().coerceIn(0, 210)
        strokePaint.color = Color.argb(alpha, 0xff, 0xf3, 0xd6)
        strokePaint.strokeWidth = 0.45f * su
        strokePaint.strokeCap = Paint.Cap.ROUND
        canvas.drawLine(mx - bw * 0.08f, my - bh * 0.032f, mx, my, strokePaint)
        fillPaint.color = Color.argb(alpha, 0xff, 0xff, 0xff)
        canvas.drawCircle(mx, my, 0.55f * su, fillPaint)
      }

      // 5. Extra celebratory sparkles when complete
      if (finale) {
        for (i in 0 until 6) {
          val fx = bounds.left + bw * (0.16f + i * 0.135f) + sin(t + i) * su
          val fy = bounds.top + bh * (0.20f + seeded(i * 29) * 0.18f)
          val pulse = 0.4f + 0.6f * (0.5f + 0.5f * sin(t * 2.4f + i))
          drawFourPointStar(canvas, fx, fy, 1.3f * su * pulse, Color.argb(175, 0xff, 0xd3, 0x8e))
        }
      }
    }

    private fun drawPotionJarOverlay(
      canvas: Canvas,
      bounds: RectF,
      bw: Float,
      bh: Float,
      su: Float,
      t: Float,
      progress: Float,
      finale: Boolean
    ) {
      // 1. Soft candle/alchemy glow flickering behind/around the flask
      val flicker = 0.72f + 0.28f * sin(t * 4.3f) * cos(t * 2.7f)
      val glowAlpha = ((18 + progress * 16f) * flicker).roundToInt().coerceIn(10, 44)
      val cx = bounds.centerX()
      val cy = bounds.top + bh * 0.62f
      fillPaint.color = Color.argb(glowAlpha, 0x38, 0xc9, 0xc0)
      canvas.drawCircle(cx, cy, bw * 0.24f, fillPaint)
      fillPaint.color = Color.argb((glowAlpha * 0.85f).roundToInt(), 0xff, 0xc9, 0x7a)
      canvas.drawCircle(bounds.left + bw * 0.22f, bounds.top + bh * 0.72f, bw * 0.12f, fillPaint)

      // 2. Rising effervescent bubbles inside the bottle region
      val bubbleCount = if (finale) 15 else 11
      for (i in 0 until bubbleCount) {
        val s1 = seeded(i * 29 + 7)
        val s2 = seeded(i * 47 + 13)
        val s3 = seeded(i * 73 + 19)
        val cycle = positiveMod(s2 + t * (0.11f + s3 * 0.08f), 1f)
        val by = bounds.top + bh * (0.82f - cycle * 0.56f)
        val bx = cx + (s1 - 0.5f) * bw * 0.28f + sin(t * 2.2f + s2 * 10f) * 1.4f * su
        val fade = sin(cycle * Math.PI).toFloat().coerceIn(0f, 1f)
        val br = (0.65f + s3 * 0.85f) * su
        val c = if (i % 2 == 0) Color.argb((fade * 140f).roundToInt(), 0x7a, 0xf2, 0xe8)
        else Color.argb((fade * 125f).roundToInt(), 0xd7, 0xc2, 0xff)
        fillPaint.color = c
        canvas.drawCircle(bx, by, br, fillPaint)
        fillPaint.color = Color.argb((fade * 180f).roundToInt(), 0xff, 0xff, 0xff)
        canvas.drawCircle(bx - br * 0.28f, by - br * 0.28f, br * 0.28f, fillPaint)
      }

      // 3. Ethereal ambient sparkles around the jar cork
      for (i in 0 until 5) {
        val wx = cx + sin(t * 0.9f + i * 1.5f) * bw * 0.18f
        val wy = bounds.top + bh * (0.16f + (i * 0.06f)) + cos(t * 1.1f + i) * su
        val alpha = (95f + 75f * sin(t * 2.0f + i)).roundToInt().coerceIn(30, 175)
        drawFourPointStar(canvas, wx, wy, 1.0f * su, Color.argb(alpha, 0xff, 0xe3, 0xa8))
      }
    }

    private fun drawConstellationOverlay(
      canvas: Canvas,
      bounds: RectF,
      bw: Float,
      bh: Float,
      su: Float,
      t: Float,
      progress: Float,
      finale: Boolean
    ) {
      // 1. Drifting aurora / nebula glow clouds
      val xDrift = sin(t * 0.35f) * bw * 0.06f
      val yDrift = cos(t * 0.28f) * bh * 0.04f
      val auraPulse = 0.65f + 0.35f * sin(t * 0.6f)
      fillPaint.color = Color.argb((22 * auraPulse).roundToInt(), 0x8f, 0xa6, 0xff)
      canvas.drawCircle(bounds.left + bw * 0.36f + xDrift, bounds.top + bh * 0.38f + yDrift, bw * 0.26f, fillPaint)
      fillPaint.color = Color.argb(((16 + progress * 14f) * auraPulse).roundToInt(), 0xf3, 0xb8, 0xd4)
      canvas.drawCircle(bounds.left + bw * 0.68f - xDrift, bounds.top + bh * 0.48f - yDrift, bw * 0.22f, fillPaint)

      // 2. Pulsing 4-point star flares
      val flareCount = if (finale) 10 else 7
      for (i in 0 until flareCount) {
        val sx = bounds.left + bw * (0.10f + seeded(i * 31 + 5) * 0.80f)
        val sy = bounds.top + bh * (0.10f + seeded(i * 59 + 11) * 0.58f)
        val pulse = 0.4f + 0.6f * (0.5f + 0.5f * sin(t * (1.5f + seeded(i * 19) * 1.6f) + i * 2.0f))
        val size = (0.9f + seeded(i * 41) * 0.85f) * su * pulse
        val c = if (i % 3 == 0) Color.argb((pulse * 200f).roundToInt(), 0xf8, 0xd0, 0xe8)
        else Color.argb((pulse * 210f).roundToInt(), 0xee, 0xf2, 0xff)
        drawFourPointStar(canvas, sx, sy, size, c)
      }

      // 3. Periodic slow meteor
      val meteorCycle = positiveMod(t + 2.2f, 7.2f)
      if (meteorCycle < 0.9f) {
        val p = meteorCycle / 0.9f
        val mx = bounds.left + bw * (0.78f - p * 0.52f)
        val my = bounds.top + bh * (0.12f + p * 0.26f)
        val alpha = (sin(p * Math.PI).toFloat() * 195f).roundToInt().coerceIn(0, 210)
        strokePaint.color = Color.argb(alpha, 0xd8, 0xe2, 0xff)
        strokePaint.strokeWidth = 0.45f * su
        strokePaint.strokeCap = Paint.Cap.ROUND
        canvas.drawLine(mx + bw * 0.08f, my - bh * 0.04f, mx, my, strokePaint)
        fillPaint.color = Color.argb(alpha, 0xff, 0xff, 0xff)
        canvas.drawCircle(mx, my, 0.5f * su, fillPaint)
      }
    }

    private fun drawDefaultOverlay(
      canvas: Canvas,
      bounds: RectF,
      bw: Float,
      bh: Float,
      su: Float,
      t: Float,
      palette: IntArray
    ) {
      val pulse = 0.6f + 0.4f * sin(t * 0.8f)
      val c = palette.firstOrNull() ?: COLOR_ACCENT
      fillPaint.color = Color.argb((20 * pulse).roundToInt(), Color.red(c), Color.green(c), Color.blue(c))
      canvas.drawCircle(bounds.centerX(), bounds.centerY(), bw * 0.26f, fillPaint)
      for (i in 0 until 8) {
        val mx = bounds.left + positiveMod(seeded(i * 23) + t * 0.015f, 1f) * bw
        val my = bounds.top + positiveMod(seeded(i * 47) - t * 0.02f, 1f) * bh
        val a = (70 + 60 * sin(t * 1.4f + i)).roundToInt().coerceIn(25, 145)
        fillPaint.color = Color.argb(a, Color.red(c), Color.green(c), Color.blue(c))
        canvas.drawCircle(mx, my, 0.55f * su, fillPaint)
      }
    }

    private fun drawFourPointStar(canvas: Canvas, cx: Float, cy: Float, r: Float, color: Int) {
      val inner = r * 0.28f
      overlayPath.reset()
      overlayPath.moveTo(cx, cy - r)
      overlayPath.lineTo(cx + inner, cy - inner)
      overlayPath.lineTo(cx + r, cy)
      overlayPath.lineTo(cx + inner, cy + inner)
      overlayPath.lineTo(cx, cy + r)
      overlayPath.lineTo(cx - inner, cy + inner)
      overlayPath.lineTo(cx - r, cy)
      overlayPath.lineTo(cx - inner, cy - inner)
      overlayPath.close()
      fillPaint.color = color
      canvas.drawPath(overlayPath, fillPaint)
    }

    private fun drawEmptyState(canvas: Canvas, w: Float, h: Float, u: Float, elapsedSec: Float) {
      canvas.drawColor(Color.rgb(0x0e, 0x0f, 0x11))
      fillPaint.shader = RadialGradient(
        w * 0.5f, h * 0.42f, max(w, h) * 0.55f,
        Color.argb(46, 0xd9, 0xb2, 0x6f), Color.TRANSPARENT, Shader.TileMode.CLAMP
      )
      canvas.drawRect(0f, 0f, w, h, fillPaint)
      fillPaint.shader = null

      drawParticles(canvas, w, h, u, elapsedSec, getPalette("default"))

      textPaint.textAlign = Paint.Align.CENTER
      textPaint.typeface = boldTypeface
      textPaint.textSize = 7.2f * u
      textPaint.color = COLOR_TEXT
      drawTopText(canvas, "Do-It", w / 2f, h * 0.46f, textPaint)

      textPaint.typeface = regularTypeface
      textPaint.textSize = 3.8f * u
      textPaint.color = COLOR_TEXT2
      drawTopText(canvas, "Pin a task in Do-It to display live progress.", w / 2f, h * 0.46f + 10.5f * u, textPaint)
      textPaint.textAlign = Paint.Align.LEFT
    }

    private fun drawBackdropGlow(canvas: Canvas, w: Float, h: Float, themeId: String, accentColors: List<String> = emptyList()) {
      val palette = getPalette(themeId, accentColors)
      val glow = palette.firstOrNull() ?: COLOR_ACCENT
      fillPaint.shader = RadialGradient(
        w * 0.5f, h * 0.36f, max(w, h) * 0.65f,
        Color.argb(56, Color.red(glow), Color.green(glow), Color.blue(glow)),
        Color.TRANSPARENT,
        Shader.TileMode.CLAMP
      )
      canvas.drawRect(0f, 0f, w, h, fillPaint)
      fillPaint.shader = null
    }

    private fun drawFallbackSceneArt(canvas: Canvas, bounds: RectF, u: Float, themeId: String, palette: IntArray) {
      val glow = palette.firstOrNull() ?: COLOR_ACCENT
      fillPaint.shader = RadialGradient(
        bounds.centerX(), bounds.centerY(), bounds.width() * 0.6f,
        Color.argb(72, Color.red(glow), Color.green(glow), Color.blue(glow)),
        Color.TRANSPARENT,
        Shader.TileMode.CLAMP
      )
      canvas.drawRect(bounds, fillPaint)
      fillPaint.shader = null

      val label = when (themeId) {
        "bonsai" -> "Bonsai"
        "night-skyline" -> "Night Skyline"
        "potion-jar" -> "Potion Jar"
        "constellation" -> "Constellation"
        "naruto-pain" -> "Naruto vs Pain"
        "zoro-workout" -> "Zoro's Workout"
        "shadow-monarch" -> "Shadow Monarch"
        "lofi-desk" -> "Lo-Fi Cat Desk"
        else -> "Do-It"
      }
      textPaint.textAlign = Paint.Align.CENTER
      textPaint.typeface = boldTypeface
      textPaint.textSize = 4.4f * u
      textPaint.color = Color.argb(180, 241, 239, 233)
      drawTopText(canvas, label, bounds.centerX(), bounds.centerY() - 2.4f * u, textPaint)
      textPaint.textAlign = Paint.Align.LEFT
    }

    private fun drawParticles(
      canvas: Canvas,
      w: Float,
      h: Float,
      u: Float,
      elapsedSec: Float,
      palette: IntArray
    ) {
      for (p in particles) {
        val px = positiveMod(p.x0 + p.vx * elapsedSec, 1f) * w
        val py = positiveMod(p.y0 + p.vy * elapsedSec, 1f) * h
        val pulse = 0.45f + 0.55f * (0.5f + 0.5f * sin(elapsedSec * p.speed + p.phase))
        val c = palette[p.colorIndex % palette.size]
        fillPaint.color = Color.argb((pulse * 88f).roundToInt().coerceIn(8, 120), Color.red(c), Color.green(c), Color.blue(c))
        canvas.drawCircle(px, py, p.radiusScale * 0.55f * u, fillPaint)
      }
    }

    private fun readStatusBarHeightPx(): Int {
      val resId = resources.getIdentifier("status_bar_height", "dimen", "android")
      return if (resId > 0) resources.getDimensionPixelSize(resId) else 0
    }

    private fun drawTopText(canvas: Canvas, text: String, x: Float, topY: Float, paint: Paint) {
      canvas.drawText(text, x, topY - paint.fontMetrics.ascent, paint)
    }

    private fun fitText(text: String, paint: Paint, maxWidth: Float): String {
      if (paint.measureText(text) <= maxWidth) return text
      var lo = 0
      var hi = text.length
      while (lo < hi) {
        val mid = ceil((lo + hi) / 2.0).toInt()
        val candidate = text.substring(0, mid).trimEnd() + "…"
        if (paint.measureText(candidate) <= maxWidth) lo = mid else hi = mid - 1
      }
      return text.substring(0, lo).trimEnd() + "…"
    }

    private fun wrapText(text: String, paint: Paint, maxWidth: Float, maxLines: Int): List<String> {
      val words = text.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }
      if (words.isEmpty()) return listOf("Untitled task")
      val lines = ArrayList<String>(maxLines)
      var line = ""
      for (i in words.indices) {
        val word = words[i]
        val test = if (line.isEmpty()) word else "$line $word"
        if (paint.measureText(test) <= maxWidth || line.isEmpty()) {
          line = test
          continue
        }
        lines.add(line)
        line = word
        if (lines.size == maxLines - 1) {
          line = words.subList(i, words.size).joinToString(" ")
          break
        }
      }
      if (line.isNotEmpty()) lines.add(line)
      return lines.take(maxLines).map { fitText(it, paint, maxWidth) }
    }
  }

  companion object {
    private val COLOR_TEXT = Color.rgb(0xf1, 0xef, 0xe9)
    private val COLOR_TEXT2 = Color.rgb(0xb9, 0xb4, 0xaa)
    private val COLOR_TEXT3 = Color.rgb(0x8a, 0x86, 0x7e)
    private val COLOR_ACCENT = Color.rgb(0xd9, 0xb2, 0x6f)
    private val COLOR_ACCENT_INK = Color.rgb(0x1a, 0x14, 0x08)
    private val COLOR_GOOD = Color.rgb(0x8f, 0xbf, 0x8a)
    private val COLOR_BAD = Color.rgb(0xe0, 0x8a, 0x78)

    private fun clamp01(v: Float): Float = v.coerceIn(0f, 1f)

    private fun seeded(n: Int): Float {
      val v = sin(n * 12.9898 + 78.233) * 43758.5453
      return (v - floor(v)).toFloat()
    }

    private fun positiveMod(v: Float, m: Float): Float {
      val r = v % m
      return if (r < 0f) r + m else r
    }

    private fun parseColorSafe(hex: String, fallback: Int): Int {
      return try {
        Color.parseColor(hex)
      } catch (_: Throwable) {
        fallback
      }
    }

    private fun particlePalette(themeId: String): IntArray = when (themeId) {
      "bonsai" -> intArrayOf(
        Color.rgb(0xf0, 0xb3, 0xbf),
        Color.rgb(0xfb, 0xe2, 0xe6),
        Color.rgb(0x8f, 0xaa, 0x84)
      )
      "night-skyline" -> intArrayOf(
        Color.rgb(0xff, 0xd3, 0x8e),
        Color.rgb(0xa8, 0xcd, 0xef),
        Color.rgb(0xe8, 0xed, 0xf5)
      )
      "potion-jar" -> intArrayOf(
        Color.rgb(0x38, 0xc9, 0xc0),
        Color.rgb(0xc9, 0xb3, 0xff),
        Color.rgb(0xff, 0xcf, 0x8a)
      )
      "constellation" -> intArrayOf(
        Color.rgb(0xee, 0xf1, 0xff),
        Color.rgb(0xaa, 0xb8, 0xff),
        Color.rgb(0xf3, 0xb8, 0xd4)
      )
      "naruto-pain" -> intArrayOf(
        Color.rgb(0xf5, 0x7c, 0x20),
        Color.rgb(0x55, 0xd8, 0xff),
        Color.rgb(0xcc, 0x1f, 0x30)
      )
      "zoro-workout" -> intArrayOf(
        Color.rgb(0x53, 0xbf, 0x5a),
        Color.rgb(0xff, 0xd2, 0x3f),
        Color.rgb(0xc7, 0x5c, 0xd4)
      )
      "shadow-monarch" -> intArrayOf(
        Color.rgb(0x9d, 0x4e, 0xdd),
        Color.rgb(0x3d, 0xf2, 0xff),
        Color.rgb(0xe0, 0xaa, 0xff)
      )
      "lofi-desk" -> intArrayOf(
        Color.rgb(0xf4, 0xb8, 0x60),
        Color.rgb(0xe8, 0x83, 0x4a),
        Color.rgb(0x9b, 0xb8, 0xff)
      )
      else -> intArrayOf(
        Color.rgb(0xd9, 0xb2, 0x6f),
        Color.rgb(0xf1, 0xef, 0xe9)
      )
    }

    private fun decodeBoundedBitmap(path: String, maxSide: Int): Bitmap? {
      val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
      BitmapFactory.decodeFile(path, bounds)
      if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null
      var sample = 1
      val largest = max(bounds.outWidth, bounds.outHeight)
      while (largest / sample > maxSide) sample *= 2
      val opts = BitmapFactory.Options().apply {
        inSampleSize = sample
        inPreferredConfig = Bitmap.Config.ARGB_8888
      }
      return BitmapFactory.decodeFile(path, opts)
    }

    /** Fast 2-pass box blur on a tiny downscaled bitmap so backdrop drawing stays smooth on every frame. */
    private fun makeBlurredBackdrop(src: Bitmap): Bitmap? {
      return try {
        val bw = 72
        val bh = 48
        val small = Bitmap.createScaledBitmap(src, bw, bh, true)
        val pixels = IntArray(bw * bh)
        small.getPixels(pixels, 0, bw, 0, 0, bw, bh)
        val tmp = IntArray(bw * bh)
        boxBlurPass(pixels, tmp, bw, bh, radius = 3)
        boxBlurPass(tmp, pixels, bw, bh, radius = 3)
        val out = Bitmap.createBitmap(bw, bh, Bitmap.Config.ARGB_8888)
        out.setPixels(pixels, 0, bw, 0, 0, bw, bh)
        out
      } catch (_: Throwable) {
        null
      }
    }

    private fun boxBlurPass(src: IntArray, dst: IntArray, w: Int, h: Int, radius: Int) {
      val horiz = IntArray(w * h)
      for (y in 0 until h) {
        val row = y * w
        for (x in 0 until w) {
          var r = 0; var g = 0; var b = 0; var count = 0
          for (dx in -radius..radius) {
            val xx = (x + dx).coerceIn(0, w - 1)
            val c = src[row + xx]
            r += Color.red(c)
            g += Color.green(c)
            b += Color.blue(c)
            count++
          }
          horiz[row + x] = Color.rgb(r / count, g / count, b / count)
        }
      }
      for (x in 0 until w) {
        for (y in 0 until h) {
          var r = 0; var g = 0; var b = 0; var count = 0
          for (dy in -radius..radius) {
            val yy = (y + dy).coerceIn(0, h - 1)
            val c = horiz[yy * w + x]
            r += Color.red(c)
            g += Color.green(c)
            b += Color.blue(c)
            count++
          }
          dst[y * w + x] = Color.rgb(r / count, g / count, b / count)
        }
      }
    }
  }
}
