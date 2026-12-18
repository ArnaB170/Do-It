package expo.modules.doitwallpaper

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
import android.os.Handler
import android.os.Looper
import android.service.wallpaper.WallpaperService
import android.view.SurfaceHolder
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin

private data class RenderSnapshot(
  val version: Long,
  val fileLastModified: Long,
  val sceneLastModified: Long,
  val state: LiveTaskState?,
  val sceneBitmap: Bitmap?,
  val blurredBackdrop: Bitmap?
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
 * Android Live Wallpaper rendering the pinned Do-It task:
 * scene artwork (or themed fallback), blurred backdrop, ambient floating particles,
 * and a dark glass panel with live countdown, progress bar, time-used marker, pace, and checklist.
 */
class DoitLiveWallpaperService : WallpaperService() {
  override fun onCreateEngine(): Engine = DoitEngine()

  inner class DoitEngine : Engine() {
    private val mainHandler = Handler(Looper.getMainLooper())
    private val loader = Executors.newSingleThreadExecutor()
    private val destroyed = AtomicBoolean(false)

    @Volatile
    private var visible = false
    @Volatile
    private var surfaceReady = false
    @Volatile
    private var widthPx = 0
    @Volatile
    private var heightPx = 0
    @Volatile
    private var snapshot = RenderSnapshot(0L, 0L, 0L, null, null, null)

    private var loadingQueued = false
    private val startMs = android.os.SystemClock.uptimeMillis()

    // Reusable Paints (used on mainHandler render thread only)
    private val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val strokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }
    private val bitmapPaint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
    private val textPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val panelShadowPaint = Paint(Paint.ANTI_ALIAS_FLAG)

    private val clipPath = Path()
    private val checkPath = Path()
    private val rectTmp = RectF()
    private val dueFormat = SimpleDateFormat("EEE, MMM d, h:mm a", Locale.getDefault())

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

    private val frameRunnable = object : Runnable {
      override fun run() {
        if (destroyed.get() || !visible || !surfaceReady) return
        drawFrame()
        if (!destroyed.get() && visible && surfaceReady) {
          mainHandler.postDelayed(this, 33L)
        }
      }
    }

    override fun onCreate(surfaceHolder: SurfaceHolder?) {
      super.onCreate(surfaceHolder)
      LiveWallpaperStore.addListener(storeListener)
      requestReload(force = true)
    }

    override fun onSurfaceCreated(holder: SurfaceHolder?) {
      super.onSurfaceCreated(holder)
      surfaceReady = true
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

    override fun onVisibilityChanged(visible: Boolean) {
      this.visible = visible
      if (visible) {
        val currentMod = LiveWallpaperStore.stateFileLastModified(applicationContext)
        val currentSceneMod = LiveWallpaperStore.sceneFileLastModified(applicationContext)
        val currentVer = LiveWallpaperStore.getVersion()
        val snap = snapshot
        if (snap.version != currentVer || snap.fileLastModified != currentMod || snap.sceneLastModified != currentSceneMod) {
          requestReload(force = true)
        }
        drawFrame()
        scheduleDrawLoop()
      } else {
        mainHandler.removeCallbacks(frameRunnable)
      }
    }

    override fun onSurfaceDestroyed(holder: SurfaceHolder?) {
      surfaceReady = false
      mainHandler.removeCallbacks(frameRunnable)
      super.onSurfaceDestroyed(holder)
    }

    override fun onDestroy() {
      destroyed.set(true)
      visible = false
      surfaceReady = false
      mainHandler.removeCallbacksAndMessages(null)
      LiveWallpaperStore.removeListener(storeListener)
      loader.shutdownNow()
      super.onDestroy()
    }

    private fun scheduleDrawLoop() {
      mainHandler.removeCallbacks(frameRunnable)
      if (!destroyed.get() && visible && surfaceReady) {
        mainHandler.post(frameRunnable)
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
            val state = LiveWallpaperStore.loadState(applicationContext)
            var sceneBitmap: Bitmap? = null
            var blurred: Bitmap? = null
            if (state != null) {
              val sceneFile = LiveWallpaperStore.getSceneImageFile(applicationContext, state.taskId)
              if (sceneFile != null && sceneFile.isFile) {
                sceneBitmap = decodeBoundedBitmap(sceneFile.absolutePath, 1440)
                if (sceneBitmap != null) {
                  blurred = makeBlurredBackdrop(sceneBitmap)
                }
              }
            }
            snapshot = RenderSnapshot(
              version = ver,
              fileLastModified = mod,
              sceneLastModified = sceneMod,
              state = state,
              sceneBitmap = sceneBitmap,
              blurredBackdrop = blurred
            )
            if (!destroyed.get() && visible && surfaceReady) {
              mainHandler.post { drawFrame() }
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
        canvas = holder.lockCanvas() ?: return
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

    private fun renderCanvas(canvas: Canvas, w: Float, h: Float) {
      val snap = snapshot
      val state = snap.state
      val elapsedSec = ((android.os.SystemClock.uptimeMillis() - startMs).coerceAtLeast(0L)) / 1000f
      val u = w / 100f

      if (state == null) {
        drawEmptyState(canvas, w, h, u, elapsedSec)
        return
      }

      val bgColor = parseColorSafe(state.background, Color.rgb(0x0e, 0x0f, 0x11))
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

      // 1. Backdrop: theme color + blurred scene (or themed radial glow) + darkening scrim
      canvas.drawColor(bgColor)
      val blurBmp = snap.blurredBackdrop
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
        drawBackdropGlow(canvas, w, h, state.themeId)
      }

      fillPaint.shader = LinearGradient(
        0f, 0f, 0f, h,
        intArrayOf(Color.argb(77, 0, 0, 0), Color.argb(64, 0, 0, 0), Color.argb(158, 0, 0, 0)),
        floatArrayOf(0f, 0.45f, 1f),
        Shader.TileMode.CLAMP
      )
      canvas.drawRect(0f, 0f, w, h, fillPaint)
      fillPaint.shader = null

      // Subtle ambient particles behind the scene & panel
      drawParticles(canvas, w, h, u, elapsedSec, particlePalette(state.themeId))

      // 2. Scene card (sharp artwork with rounded corners, or themed placeholder card)
      val sceneRadius = 4.5f * u
      rectTmp.set(sceneX, sceneY, sceneX + sceneW, sceneY + sceneH)
      canvas.save()
      clipPath.reset()
      clipPath.addRoundRect(rectTmp, sceneRadius, sceneRadius, Path.Direction.CW)
      canvas.clipPath(clipPath)
      fillPaint.color = bgColor
      canvas.drawRect(rectTmp, fillPaint)
      if (sceneBmp != null && sceneBmp.width > 0 && sceneBmp.height > 0) {
        canvas.drawBitmap(sceneBmp, null, rectTmp, bitmapPaint)
      } else {
        drawFallbackSceneArt(canvas, rectTmp, u, state.themeId)
      }
      canvas.restore()

      rectTmp.set(sceneX + 0.5f, sceneY + 0.5f, sceneX + sceneW - 0.5f, sceneY + sceneH - 0.5f)
      strokePaint.color = Color.argb(36, 255, 255, 255)
      strokePaint.strokeWidth = max(1f, 0.25f * u)
      canvas.drawRoundRect(rectTmp, sceneRadius, sceneRadius, strokePaint)

      // 3. Live Panel
      val nowMs = System.currentTimeMillis()
      val d = LiveWallpaperStore.derive(state.steps, state.deadlineStartMs, state.deadlineEndMs, nowMs)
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

      textPaint.typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
      textPaint.textSize = titleSize
      val titleLines = wrapText(state.title, textPaint, innerW, 2)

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

      // Panel shadow + fill + border
      rectTmp.set(panelX, py, panelX + panelW, py + panelH)
      val panelRadius = 5.5f * u
      panelShadowPaint.color = Color.argb(204, 12, 13, 15)
      panelShadowPaint.setShadowLayer(6f * u, 0f, 1.5f * u, Color.argb(115, 0, 0, 0))
      canvas.drawRoundRect(rectTmp, panelRadius, panelRadius, panelShadowPaint)

      rectTmp.set(panelX + 0.5f, py + 0.5f, panelX + panelW - 0.5f, py + panelH - 0.5f)
      strokePaint.color = Color.argb(26, 255, 255, 255)
      strokePaint.strokeWidth = max(1f, 0.25f * u)
      canvas.drawRoundRect(rectTmp, panelRadius, panelRadius, strokePaint)

      val x0 = panelX + pad
      var y = py + pad

      // Title
      textPaint.color = COLOR_TEXT
      textPaint.typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
      textPaint.textSize = titleSize
      textPaint.textAlign = Paint.Align.LEFT
      for (line in titleLines) {
        drawTopText(canvas, line, x0, y, textPaint)
        y += titleSize * 1.2f
      }

      // Due date
      textPaint.typeface = Typeface.create(Typeface.DEFAULT, Typeface.NORMAL)
      textPaint.textSize = subSize
      textPaint.color = COLOR_TEXT2
      val dueText = "Due ${dueFormat.format(Date(state.deadlineEndMs))}"
      drawTopText(canvas, fitText(dueText, textPaint, innerW), x0, y + 0.3f * u, textPaint)
      y += subSize * 1.9f

      // Countdown · pace on left, % on right
      textPaint.typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
      textPaint.textSize = metaSize
      val pctText = "${(d.progress * 100.0).roundToInt()}%"
      val pctW = textPaint.measureText(pctText)

      textPaint.color = if (d.finale) COLOR_GOOD else COLOR_ACCENT
      textPaint.textAlign = Paint.Align.RIGHT
      drawTopText(canvas, pctText, x0 + innerW, y, textPaint)

      textPaint.textAlign = Paint.Align.LEFT
      val maxLeftW = max(1f, innerW - pctW - 3f * u)
      val fittedCountdown = fitText(countdown.text, textPaint, maxLeftW)
      textPaint.color = if (countdown.overdue && !d.finale) COLOR_BAD else COLOR_TEXT
      drawTopText(canvas, fittedCountdown, x0, y, textPaint)
      val cw = min(textPaint.measureText(fittedCountdown), maxLeftW)

      if (!d.finale && status.kind != "overdue") {
        textPaint.typeface = Typeface.create(Typeface.DEFAULT, Typeface.NORMAL)
        textPaint.textSize = metaSize * 0.82f
        textPaint.color = status.colorInt
        val paceText = " · ${status.label}"
        if (cw + textPaint.measureText(paceText) < maxLeftW) {
          drawTopText(canvas, paceText, x0 + cw, y + metaSize * 0.12f, textPaint)
        }
      }
      y += metaSize * 1.6f

      // Progress bar with moving time-used marker
      rectTmp.set(x0, y, x0 + innerW, y + barH)
      fillPaint.color = Color.argb(31, 255, 255, 255)
      canvas.drawRoundRect(rectTmp, barH / 2f, barH / 2f, fillPaint)
      if (d.progress > 0.0) {
        val fillW = max(barH, (innerW * d.progress.toFloat()))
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
        textPaint.typeface = Typeface.create(Typeface.DEFAULT, Typeface.NORMAL)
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
        textPaint.typeface = Typeface.create(Typeface.DEFAULT, if (step.done) Typeface.NORMAL else Typeface.BOLD)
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
        textPaint.typeface = Typeface.create(Typeface.DEFAULT, Typeface.NORMAL)
        textPaint.textSize = labelSize * 0.95f
        textPaint.color = COLOR_TEXT2
        drawTopText(canvas, "+${picked.more} more", x0 + box + 3f * u, y + (rowH - labelSize) / 2f, textPaint)
      }
    }

    private fun drawEmptyState(canvas: Canvas, w: Float, h: Float, u: Float, elapsedSec: Float) {
      canvas.drawColor(Color.rgb(0x0e, 0x0f, 0x11))
      fillPaint.shader = RadialGradient(
        w * 0.5f, h * 0.42f, max(w, h) * 0.55f,
        Color.argb(46, 0xd9, 0xb2, 0x6f), Color.TRANSPARENT, Shader.TileMode.CLAMP
      )
      canvas.drawRect(0f, 0f, w, h, fillPaint)
      fillPaint.shader = null

      drawParticles(canvas, w, h, u, elapsedSec, particlePalette("default"))

      textPaint.textAlign = Paint.Align.CENTER
      textPaint.typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
      textPaint.textSize = 7.2f * u
      textPaint.color = COLOR_TEXT
      drawTopText(canvas, "Do-It", w / 2f, h * 0.46f, textPaint)

      textPaint.typeface = Typeface.create(Typeface.DEFAULT, Typeface.NORMAL)
      textPaint.textSize = 3.8f * u
      textPaint.color = COLOR_TEXT2
      drawTopText(canvas, "Pin a task in Do-It to display live progress.", w / 2f, h * 0.46f + 10.5f * u, textPaint)
      textPaint.textAlign = Paint.Align.LEFT
    }

    private fun drawBackdropGlow(canvas: Canvas, w: Float, h: Float, themeId: String) {
      val palette = particlePalette(themeId)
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

    private fun drawFallbackSceneArt(canvas: Canvas, bounds: RectF, u: Float, themeId: String) {
      val palette = particlePalette(themeId)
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
        else -> "Do-It"
      }
      textPaint.textAlign = Paint.Align.CENTER
      textPaint.typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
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
