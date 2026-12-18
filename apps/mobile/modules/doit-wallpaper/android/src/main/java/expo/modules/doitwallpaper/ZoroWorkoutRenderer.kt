package expo.modules.doitwallpaper

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.RectF
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Native 60fps 16-bit pixel-art "Zoro's Workout" renderer for the Android Live Wallpaper service.
 * Draws onto a reusable 300x200 software framebuffer and blits with nearest-neighbor filtering
 * (`isFilterBitmap = false`) so every sprite, katana rack, and speech bubble stays razor-sharp.
 */
class ZoroWorkoutRenderer {
  private val buffer: Bitmap = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888)
  private val bufCanvas: Canvas = Canvas(buffer)
  private val p = Paint().apply {
    isAntiAlias = false
    isFilterBitmap = false
    style = Paint.Style.FILL
  }
  private val blitPaint = Paint().apply {
    isAntiAlias = false
    isFilterBitmap = false
  }
  private val srcRect = Rect(0, 0, W, H)

  private var trackedTaskId: String? = null
  private var prevDoneCount = 0
  private var prevProgress = 0.0
  private var prevTier = "sleeping"

  private var elapsed = 0f
  private var repPhase = 0f
  private var pose = "sleep0"
  private var repsDone = 0
  private var intensityVis = 0f
  private var shakeMag = 0f
  private var surgeTimer = 0f
  private var wakeBurstTimer = 0f
  private var slashTimer = 0f
  private var shockwaveProgress = 0f
  private var flashAlpha = 0f
  private var zzzTimer = 0f

  private data class Particle(
    var x: Float,
    var y: Float,
    val vx: Float,
    var vy: Float,
    val size: Int,
    val color: Int,
    var life: Float,
    val maxLife: Float,
    val gravity: Float
  )

  private data class Popup(
    val text: String,
    val x: Float,
    var y: Float,
    val color: Int,
    var life: Float,
    val maxLife: Float
  )

  private val particles = ArrayList<Particle>(64)
  private val popups = ArrayList<Popup>(12)

  fun render(
    canvas: Canvas,
    dest: RectF,
    taskId: String,
    d: LiveDerived,
    rawDt: Float,
    calmMode: Boolean
  ) {
    val progress = d.progress.coerceIn(0.0, 1.0)
    val timeUsed = d.timeUsed.coerceIn(0.0, 1.0)
    val intensity = (progress * 100.0).roundToInt()
    val tier = when {
      d.finale -> "complete"
      timeUsed >= 1.0 -> "overdue"
      progress <= 0.0 -> "sleeping"
      progress <= 0.33 -> "warmup"
      progress <= 0.66 -> "heavy"
      else -> "overdrive"
    }
    val bandanaOn = tier == "overdrive" || tier == "complete" || (tier == "overdue" && progress > 0.66)
    val weightLabel = when (tier) {
      "complete" -> "MAX"
      "overdue" -> if (progress > 0.0) "$intensity%" else "REST"
      "sleeping" -> "ZZZ"
      "warmup" -> "500 KG"
      "heavy" -> "2 TON"
      else -> "4 TON"
    }

    if (trackedTaskId != taskId) {
      trackedTaskId = taskId
      prevDoneCount = d.doneCount
      prevProgress = progress
      prevTier = tier
      repPhase = 0f
      repsDone = 0
      intensityVis = intensity.toFloat()
      pose = initialPose(tier)
      surgeTimer = 0f
      wakeBurstTimer = 0f
      slashTimer = 0f
      shockwaveProgress = 0f
      flashAlpha = 0f
      zzzTimer = 0f
      particles.clear()
      popups.clear()
    } else {
      val completedStep = d.doneCount > prevDoneCount || progress > prevProgress + 0.001
      if (calmMode) {
        intensityVis = intensity.toFloat()
        pose = initialPose(tier)
      } else if (completedStep) {
        triggerPowerUp(prevTier, tier)
      } else if (tier == "complete" && prevTier != "complete") {
        triggerComplete()
      }
      prevDoneCount = d.doneCount
      prevProgress = progress
      prevTier = tier
    }

    if (!calmMode) {
      stepSimulation(rawDt.coerceIn(0f, 0.05f), tier, progress.toFloat(), intensity)
    } else {
      intensityVis = intensity.toFloat()
    }

    drawFrame(tier, intensity, weightLabel, bandanaOn, calmMode)
    canvas.drawBitmap(buffer, srcRect, dest, blitPaint)
  }

  private fun initialPose(tier: String): String = when (tier) {
    "sleeping" -> "sleep0"
    "warmup" -> "pushup0"
    "heavy" -> "lift0"
    "overdrive" -> "overdrive0"
    "complete" -> "victory"
    else -> "tired"
  }

  private fun triggerPowerUp(prev: String, next: String) {
    surgeTimer = 1.15f
    shockwaveProgress = 0.03f
    shakeMag = if (next == "overdrive") 4.8f else 3.2f
    if (prev == "sleeping" && next != "sleeping") {
      wakeBurstTimer = 1.0f
      popups.add(Popup("WAKE UP!", CENTER_X.toFloat(), (GROUND_Y - 70).toFloat(), C_GOLD, 0f, 1.2f))
      spawnBurst(CENTER_X.toFloat(), (GROUND_Y - 22).toFloat(), SPARKS_WARM, 14, 72f)
      return
    }
    if (next == "complete") {
      triggerComplete()
      return
    }
    val label = when (next) {
      "overdrive" -> "4 TON HAKI!"
      "heavy" -> "2 TON LIFT!"
      else -> "500 KG!"
    }
    val col = if (next == "overdrive") C_GREEN_HI else C_GOLD
    popups.add(Popup(label, CENTER_X.toFloat(), (GROUND_Y - 74).toFloat(), col, 0f, 1.2f))
    spawnBurst(CENTER_X.toFloat(), (GROUND_Y - 22).toFloat(), if (next == "overdrive") SPARKS_HAKI else SPARKS_WARM, 16, 88f)
  }

  private fun triggerComplete() {
    slashTimer = 1.45f
    surgeTimer = 1.6f
    flashAlpha = 0.85f
    shakeMag = 6.2f
    shockwaveProgress = 0.02f
    popups.add(Popup("SANTORYU!", CENTER_X.toFloat(), (GROUND_Y - 78).toFloat(), C_GREEN_HI, 0f, 1.35f))
    spawnBurst(CENTER_X.toFloat(), (GROUND_Y - 22).toFloat(), SPARKS_HAKI, 24, 128f)
  }

  private fun stepSimulation(dt: Float, tier: String, progress: Float, intensity: Int) {
    elapsed += dt
    intensityVis += (intensity - intensityVis) * (1f - exp(-dt * 10f))
    shakeMag = max(0f, shakeMag - dt * 16f)
    surgeTimer = max(0f, surgeTimer - dt)
    wakeBurstTimer = max(0f, wakeBurstTimer - dt)
    slashTimer = max(0f, slashTimer - dt)
    flashAlpha = max(0f, flashAlpha - dt * 2.6f)

    if (shockwaveProgress > 0f) {
      shockwaveProgress += dt * 1.9f
      if (shockwaveProgress >= 1f) shockwaveProgress = 0f
    }

    for (i in particles.size - 1 downTo 0) {
      val pt = particles[i]
      pt.vy += pt.gravity * dt
      pt.x += pt.vx * dt
      pt.y += pt.vy * dt
      pt.life += dt
      if (pt.life >= pt.maxLife) particles.removeAt(i)
    }
    for (i in popups.size - 1 downTo 0) {
      val pop = popups[i]
      pop.y -= 17f * dt
      pop.life += dt
      if (pop.life >= pop.maxLife) popups.removeAt(i)
    }

    val prevPhase = repPhase
    when (tier) {
      "sleeping" -> {
        repPhase += dt * 1.1f
        pose = if (sin(repPhase) > 0f) "sleep0" else "sleep1"
        zzzTimer += dt
        if (zzzTimer >= 1.1f) {
          zzzTimer = 0f
          popups.add(Popup(if (elapsed.toInt() % 2 == 0) "Zzz" else "zZ", (CENTER_X + 20).toFloat(), (GROUND_Y - 46).toFloat(), 0xffd4ecff.toInt(), 0f, 1.5f))
        }
      }
      "warmup" -> {
        repPhase += dt * (2.6f + progress * 2.2f)
        val s = sin(repPhase)
        pose = if (s > 0f) "pushup1" else "pushup0"
        if (sin(prevPhase) <= 0f && s > 0f) {
          repsDone++
          particles.add(Particle((CENTER_X - 8 + (repsDone * 7) % 16).toFloat(), (GROUND_Y - 12).toFloat(), if (repsDone % 2 == 0) 14f else -14f, -18f, 2, 0xff9ae3ff.toInt(), 0f, 0.45f, 65f))
        }
      }
      "heavy" -> {
        repPhase += dt * (3.2f + (progress - 0.33f) * 3.0f)
        val s = sin(repPhase)
        pose = if (s > 0f) "lift1" else "lift0"
        if (sin(prevPhase) <= 0f && s > 0f) {
          repsDone++
          shakeMag = max(shakeMag, 1.4f)
          spawnBurst(CENTER_X.toFloat(), (GROUND_Y - 2).toFloat(), SPARKS_WARM, 4, 34f)
        }
      }
      "overdrive" -> {
        repPhase += dt * (4.6f + (progress - 0.66f) * 4.5f)
        val s = sin(repPhase)
        pose = if (s > 0f) "overdrive1" else "overdrive0"
        if (sin(prevPhase) <= 0f && s > 0f) {
          repsDone++
          shakeMag = max(shakeMag, 2.5f)
          spawnBurst(CENTER_X.toFloat(), (GROUND_Y - 18).toFloat(), SPARKS_HAKI, 6, 56f)
        }
        if (floor(prevPhase * 3f) != floor(repPhase * 3f)) {
          particles.add(Particle(CENTER_X - 16f + (elapsed * 73f) % 32f, (GROUND_Y - 4).toFloat(), ((elapsed * 29f) % 10f - 5f) * 2f, -(24f + (elapsed * 17f) % 18f), 2, if ((elapsed * 10f).toInt() % 2 == 0) C_GREEN_HI else C_ENMA, 0f, 0.75f, -10f))
        }
      }
      "complete" -> {
        pose = "victory"
        if (floor((elapsed - dt) * 6f) != floor(elapsed * 6f)) {
          particles.add(Particle(28f + (elapsed * 113f) % 244f, (GROUND_Y - 2).toFloat(), ((elapsed * 37f) % 10f - 5f) * 1.4f, -(18f + (elapsed * 19f) % 14f), 2, if ((elapsed * 8f).toInt() % 2 == 0) C_GREEN_HI else C_GOLD, 0f, 1.5f, -4f))
        }
      }
      else -> {
        pose = "tired"
        if (floor((elapsed - dt) * 3f) != floor(elapsed * 3f)) {
          particles.add(Particle(CENTER_X + ((elapsed * 23f) % 8f - 4f), (GROUND_Y - 26).toFloat(), 4f, -14f, 2, 0xffd9e2ec.toInt(), 0f, 0.9f, -2f))
        }
      }
    }
  }

  private fun spawnBurst(x: Float, y: Float, palette: IntArray, count: Int, speed: Float) {
    for (i in 0 until count) {
      val a = (PI.toFloat() * 2f * i) / count + ((elapsed * 13f + i) % 1f) * 0.4f
      val spd = speed * (0.4f + (((i * 23 + 5) % 10) / 10f) * 0.85f)
      particles.add(Particle(x, y, cos(a) * spd, sin(a) * spd - 16f, if (i % 3 == 0) 3 else 2, palette[i % palette.size], 0f, 0.35f + (i % 4) * 0.12f, 85f))
    }
  }

  private fun fillRect(x: Int, y: Int, w: Int, h: Int, color: Int) {
    p.color = color
    bufCanvas.drawRect(x.toFloat(), y.toFloat(), (x + w).toFloat(), (y + h).toFloat(), p)
  }

  private fun ditherBand(yStart: Int, height: Int, c1: Int, c2: Int) {
    fillRect(0, yStart, W, height, c1)
    p.color = c2
    for (y in yStart until yStart + height) {
      var x = y and 1
      while (x < W) {
        bufCanvas.drawRect(x.toFloat(), y.toFloat(), (x + 1).toFloat(), (y + 1).toFloat(), p)
        x += 2
      }
    }
  }

  private fun drawPixelCircle(cx: Int, cy: Int, r: Int, color: Int) {
    p.color = color
    val rr = r * r
    for (dy in -r..r) {
      val span = floor(sqrt(max(0, rr - dy * dy).toDouble())).toInt()
      bufCanvas.drawRect((cx - span).toFloat(), (cy + dy).toFloat(), (cx + span + 1).toFloat(), (cy + dy + 1).toFloat(), p)
    }
  }

  private fun drawPixelEllipse(cx: Int, cy: Int, rx: Int, ry: Int, color: Int) {
    p.color = color
    for (dy in -ry..ry) {
      val ratio = 1.0 - (dy * dy).toDouble() / (ry * ry).toDouble()
      if (ratio < 0.0) continue
      val span = floor(rx * sqrt(ratio)).toInt()
      bufCanvas.drawRect((cx - span).toFloat(), (cy + dy).toFloat(), (cx + span + 1).toFloat(), (cy + dy + 1).toFloat(), p)
    }
  }

  private fun drawFrame(tier: String, intensity: Int, weightLabel: String, bandanaOn: Boolean, calmMode: Boolean) {
    val t = if (calmMode) 0f else elapsed
    bufCanvas.save()
    if (!calmMode && shakeMag > 0.25f) {
      bufCanvas.translate((sin(elapsed * 65f) * shakeMag).roundToInt().toFloat(), (cos(elapsed * 78f) * shakeMag * 0.7f).roundToInt().toFloat())
    }

    fillRect(-10, -10, W + 20, H + 20, 0xff121a21.toInt())
    drawSkyAndOcean(tier, t, calmMode)
    drawShipDeckAndProps(tier, t, calmMode)

    // Grounded elliptical contact shadow directly flush beneath Zoro's boots/hands
    val shadowRx = if (tier == "sleeping" || tier == "warmup") 27 else 20
    drawPixelEllipse(CENTER_X, GROUND_Y, shadowRx, 3, Color.argb(132, 20, 13, 7))

    // Stepped pixel Haki / victory aura behind Zoro (no boxy rectangles!)
    if (!calmMode && (tier == "overdrive" || tier == "complete" || surgeTimer > 0f)) {
      val isGreen = tier == "overdrive" || surgeTimer > 0f
      val wobble = (sin(elapsed * 12f) * 2f).roundToInt()
      val cy = GROUND_Y - 28
      drawPixelEllipse(CENTER_X, cy, 32 + wobble, 34, if (isGreen) Color.argb(56, 73, 232, 101) else Color.argb(56, 255, 210, 63))
      drawPixelEllipse(CENTER_X, cy + 2, 24, 28 + kotlin.math.abs(wobble), if (isGreen) Color.argb(76, 124, 240, 131) else Color.argb(76, 255, 240, 156))
      val flameH = 14 + (sin(elapsed * 16f) * 4f).roundToInt()
      for (i in -2..2) {
        if (i == 0) continue
        val fx = CENTER_X + i * 11
        val fy = GROUND_Y - 22 - ((kotlin.math.abs(i) + (elapsed * 10f).toInt()) % 3) * 6
        val fc = if (isGreen) (if (i % 2 == 0) Color.argb(90, 124, 240, 131) else Color.argb(90, 199, 92, 212)) else Color.argb(90, 255, 232, 102)
        fillRect(fx - 2, fy - flameH, 4, flameH, fc)
        fillRect(fx - 1, fy - flameH - 4, 2, 4, fc)
      }
    }

    drawSprite(zoroSprite(pose), CENTER_X, GROUND_Y, 2)
    drawBarbellOverlay(tier, calmMode)
    drawVfx(tier, calmMode)
    bufCanvas.restore()

    drawHud(tier, intensity, weightLabel, bandanaOn, calmMode)
    drawCompleteBanner(tier)
    drawSpeechBubble(tier)
  }

  private fun drawBarbellOverlay(tier: String, calmMode: Boolean) {
    if (pose != "lift0" && pose != "lift1" && pose != "overdrive0" && pose != "overdrive1") return
    val isOverdrive = pose == "overdrive0" || pose == "overdrive1"
    val isLockout = pose == "lift1" || pose == "overdrive1"
    val spriteTop = GROUND_Y - 64
    val barY = if (isLockout) spriteTop + 8 else spriteTop + 30
    val halfSpan = if (isOverdrive) 44 else 38
    val plateR = if (isOverdrive) 15 else 12
    val barX0 = CENTER_X - halfSpan

    fillRect(barX0 - 4, barY - 2, halfSpan * 2 + 8, 5, C_INK)
    fillRect(barX0 - 3, barY - 1, halfSpan * 2 + 6, 3, 0xff6e7d94.toInt())
    fillRect(barX0 - 2, barY - 1, halfSpan * 2 + 4, 1, 0xffc2d2e8.toInt())

    val pulseHaki = isOverdrive && !calmMode && sin(elapsed * 14f) > 0f
    for (side in intArrayOf(-1, 1)) {
      val px = CENTER_X + side * halfSpan
      val py = barY + if (isOverdrive) 1 else 0
      if (isOverdrive) {
        drawPixelCircle(px, py, plateR + 2, if (pulseHaki) C_GREEN_HI else C_ENMA)
      }
      drawPixelCircle(px, py, plateR + 1, C_INK)
      drawPixelCircle(px, py, plateR, 0xff3d4859.toInt())
      drawPixelCircle(px, py, plateR - 2, 0xff596880.toInt())
      drawPixelCircle(px, py, plateR - 5, 0xff2b3342.toInt())
      fillRect(px - 6, py - plateR + 2, 7, 2, 0xffa3b5cf.toInt())
      fillRect(px - plateR + 2, py - 5, 2, 6, 0xffa3b5cf.toInt())
      drawPixelCircle(px, py, 6, 0xff1a212e.toInt())
      val rivetCol = if (isOverdrive) C_GREEN_HI else 0xff97a9c2.toInt()
      fillRect(px - 1, py - plateR + 3, 2, 2, rivetCol)
      fillRect(px - 1, py + plateR - 4, 2, 2, rivetCol)
      if (tier == "overdrive") {
        drawPixelText("2T", px, py - 2, C_GREEN_HI, ALIGN_CENTER, C_INK)
      } else if (tier == "heavy") {
        drawPixelText("1T", px, py - 2, 0xffffe866.toInt(), ALIGN_CENTER, C_INK)
      }
    }
  }

  private fun drawSkyAndOcean(tier: String, t: Float, calmMode: Boolean) {
    when (tier) {
      "sleeping" -> {
        fillRect(0, 0, W, 46, 0xff1c4a78.toInt())
        ditherBand(46, 12, 0xff1c4a78.toInt(), 0xff357cb5.toInt())
        fillRect(0, 58, W, 24, 0xff357cb5.toInt())
        ditherBand(82, 12, 0xff357cb5.toInt(), 0xff6dbde0.toInt())
        fillRect(0, 94, W, 18, 0xff6dbde0.toInt())
        drawPixelCircle(250, 52, 14, 0xffffe894.toInt())
        drawPixelCircle(250, 52, 10, 0xfffff8cc.toInt())
      }
      "warmup", "heavy" -> {
        fillRect(0, 0, W, 42, 0xff26234a.toInt())
        ditherBand(42, 12, 0xff26234a.toInt(), 0xff5f3758.toInt())
        fillRect(0, 54, W, 22, 0xff5f3758.toInt())
        ditherBand(76, 12, 0xff5f3758.toInt(), 0xffb85c48.toInt())
        fillRect(0, 88, W, 24, 0xffb85c48.toInt())
        drawPixelCircle(242, 98, 20, 0xffe88b4f.toInt())
        drawPixelCircle(242, 98, 14, 0xffffd261.toInt())
      }
      "overdrive" -> {
        fillRect(0, 0, W, 44, 0xff0b1719.toInt())
        ditherBand(44, 12, 0xff0b1719.toInt(), 0xff133328.toInt())
        fillRect(0, 56, W, 24, 0xff133328.toInt())
        ditherBand(80, 12, 0xff133328.toInt(), 0xff235e40.toInt())
        fillRect(0, 92, W, 20, 0xff235e40.toInt())
        drawPixelCircle(252, 54, 13, 0xff2d7849.toInt())
        drawPixelCircle(252, 54, 10, 0xffb9f5bd.toInt())
        drawPixelCircle(251, 53, 7, 0xffebffed.toInt())
      }
      "complete" -> {
        fillRect(0, 0, W, 44, 0xff143038.toInt())
        ditherBand(44, 12, 0xff143038.toInt(), 0xff256654.toInt())
        fillRect(0, 56, W, 24, 0xff256654.toInt())
        ditherBand(80, 12, 0xff256654.toInt(), 0xffb5a64e.toInt())
        fillRect(0, 92, W, 20, 0xffb5a64e.toInt())
        drawPixelCircle(CENTER_X, 102, 24, 0xffe8d26b.toInt())
        drawPixelCircle(CENTER_X, 102, 17, 0xfffff4b0.toInt())
        if (!calmMode) {
          val ray = Color.argb(23, 124, 240, 131)
          fillRect(88, 27, 26, 121, ray)
          fillRect(184, 27, 28, 121, ray)
        }
      }
      else -> {
        fillRect(0, 0, W, 48, 0xff101724.toInt())
        ditherBand(48, 14, 0xff101724.toInt(), 0xff1b283f.toInt())
        fillRect(0, 62, W, 28, 0xff1b283f.toInt())
        ditherBand(90, 12, 0xff1b283f.toInt(), 0xff2e415e.toInt())
        fillRect(0, 102, W, 10, 0xff2e415e.toInt())
      }
    }

    val cloudBody = when (tier) {
      "overdrive" -> 0xff1e4234.toInt()
      "overdue" -> 0xff26344c.toInt()
      "sleeping" -> 0xffebf6ff.toInt()
      else -> 0xff875360.toInt()
    }
    val cloudTop = when (tier) {
      "overdrive" -> 0xff45a365.toInt()
      "overdue" -> 0xff405270.toInt()
      "sleeping" -> 0xffffffff.toInt()
      else -> 0xffe3a674.toInt()
    }
    val shift = ((t * 3.5f) % (W + 70)).roundToInt()
    for (i in 0 until 4) {
      val cx = ((i * 88 - shift + W + 70) % (W + 70)) - 35
      val cy = 62 + (i % 2) * 16
      fillRect(cx, cy + 4, 38, 6, cloudBody)
      fillRect(cx + 6, cy + 1, 24, 4, cloudBody)
      fillRect(cx + 8, cy + 1, 18, 2, cloudTop)
    }

    val seaDeep = when (tier) {
      "overdrive" -> 0xff0e2924.toInt()
      "overdue" -> 0xff142033.toInt()
      "warmup", "heavy" -> 0xff28395e.toInt()
      else -> 0xff15517a.toInt()
    }
    val seaMid = when (tier) {
      "overdrive" -> 0xff1b4d3e.toInt()
      "overdue" -> 0xff20334d.toInt()
      "warmup", "heavy" -> 0xff4c4a6b.toInt()
      else -> 0xff247ba3.toInt()
    }
    val crest = when (tier) {
      "overdrive" -> C_GREEN_HI
      "complete" -> 0xfffff0a6.toInt()
      "warmup", "heavy" -> 0xffffba61.toInt()
      else -> 0xff9fe3ff.toInt()
    }
    fillRect(0, 108, W, 12, seaDeep)
    fillRect(0, 120, W, 16, seaMid)
    val wSpeed = if (tier == "overdrive") 14f else 6f
    for (i in 0 until 16) {
      val wx = ((i * 27f + t * wSpeed) % W).toInt()
      val wy = 112 + (i % 4) * 5
      fillRect(wx, wy, 5 + (i % 3) * 2, 1, crest)
    }
  }

  private fun drawShipDeckAndProps(tier: String, t: Float, calmMode: Boolean) {
    fillRect(0, 130, W, 4, 0xff5c3920.toInt())
    fillRect(0, 130, W, 1, 0xff8a5a36.toInt())
    fillRect(0, 134, W, 1, 0xff3b2312.toInt())
    var rx = 14
    while (rx < W) {
      fillRect(rx, 134, 4, 14, 0xff4d2f1a.toInt())
      fillRect(rx, 134, 1, 14, 0xff7a4e2e.toInt())
      rx += 28
    }

    // Mast
    fillRect(48, 27, 18, 121, 0xff422714.toInt())
    fillRect(50, 27, 12, 121, 0xff6e472b.toInt())
    fillRect(51, 27, 4, 121, 0xff91623e.toInt())
    fillRect(47, 126, 20, 4, 0xffcfa76b.toInt())
    fillRect(47, 132, 20, 3, 0xffcfa76b.toInt())
    fillRect(47, 130, 20, 2, 0xff8f6d3d.toInt())

    // Deck planks
    fillRect(0, 148, W, H - 148, 0xff6e472b.toInt())
    fillRect(0, 148, W, 2, 0xff9e6d43.toInt())
    var py = 158
    while (py < H) {
      fillRect(0, py, W, 1, 0xff54341e.toInt())
      var px = if (py % 20 == 0) 18 else 42
      while (px < W) {
        fillRect(px, py - 9, 1, 10, 0xff54341e.toInt())
        fillRect(px + 2, py - 7, 1, 1, 0xff2f1b0d.toInt())
        fillRect(px + 2, py - 2, 1, 1, 0xff2f1b0d.toInt())
        px += 56
      }
      py += 10
    }

    // Sake bottle & cup
    fillRect(74, 158, 7, 12, C_INK)
    fillRect(75, 162, 5, 7, 0xff2f4f46.toInt())
    fillRect(76, 157, 3, 5, C_PAPER)
    fillRect(75, 164, 5, 2, 0xffd9483b.toInt())
    fillRect(84, 165, 5, 5, C_INK)
    fillRect(85, 166, 3, 3, 0xffb88a58.toInt())

    // Spare iron weight plates
    val plateLevels = if (tier == "overdrive" || tier == "complete") 1 else if (tier == "heavy") 2 else 3
    for (i in 0 until plateLevels) {
      val wy = 166 - i * 4
      fillRect(14 + i * 2, wy, 24 - i * 4, 4, C_INK)
      fillRect(15 + i * 2, wy + 1, 22 - i * 4, 2, 0xff485466.toInt())
      fillRect(16 + i * 2, wy + 1, 14 - i * 3, 1, 0xff8a9ab0.toInt())
    }

    // 3-Katana Sword Rack (Wado Ichimonji, Sandai Kitetsu, Enma)
    fillRect(236, 144, 4, 26, C_INK)
    fillRect(262, 144, 4, 26, C_INK)
    fillRect(234, 167, 34, 4, C_INK)
    fillRect(237, 145, 2, 24, 0xff472c1a.toInt())
    fillRect(263, 145, 2, 24, 0xff472c1a.toInt())
    fillRect(235, 168, 32, 2, 0xff472c1a.toInt())

    drawSword(148, C_PAPER, C_GOLD)
    drawSword(154, 0xffd9483b.toInt(), C_GOLD)
    drawSword(160, 0xff2c1f3a.toInt(), C_ENMA)
    if ((tier == "overdrive" || tier == "complete") && !calmMode) {
      val col = if (sin(t * 9f) > 0f) C_GREEN_HI else C_ENMA
      fillRect(228, 159, 34, 1, col)
      fillRect(232 + ((t * 16f) % 28).toInt(), 157, 2, 2, col)
    }

    if (tier == "overdue" && !calmMode) {
      for (i in 0 until 20) {
        val x = (((i * 39f + t * 48f) % (W + 30)) - 15).toInt()
        val y = (28 + ((i * 57f + t * 175f) % 140)).toInt()
        fillRect(x, y, 1, 5, 0xff7690b8.toInt())
      }
    }
  }

  private fun drawSword(sy: Int, sheath: Int, guard: Int) {
    fillRect(226, sy - 1, 48, 4, C_INK)
    fillRect(227, sy, 36, 2, sheath)
    fillRect(263, sy - 1, 2, 4, guard)
    fillRect(265, sy, 8, 2, 0xff1f1d2b.toInt())
  }

  private fun drawVfx(tier: String, calmMode: Boolean) {
    if (shockwaveProgress > 0f && shockwaveProgress < 1f) {
      val rx = 14f + shockwaveProgress * 92f
      val ry = rx * 0.24f
      val col = if (tier == "overdrive" || tier == "complete") C_GREEN_HI else C_GOLD
      val steps = 160
      for (i in 0 until steps) {
        val a = (PI.toFloat() * 2f * i) / steps
        val sx = (CENTER_X + cos(a) * rx).roundToInt()
        val sy = (GROUND_Y - 2 + sin(a) * ry).roundToInt()
        fillRect(sx, sy, 2, 2, col)
        if (i % 2 == 0) fillRect(sx, sy, 1, 1, Color.WHITE)
      }
    }
    if (!calmMode && (tier == "overdrive" || surgeTimer > 0f)) {
      val bolts = if (tier == "overdrive") 4 else 3
      for (i in 0 until bolts) {
        val phase = (elapsed * 12f + i * 3).toInt()
        val side = if (i % 2 == 0) -1 else 1
        val bx = CENTER_X + side * (26 + (phase % 14))
        val by = GROUND_Y - 46 + ((phase * 7) % 28)
        fillRect(bx, by, 2, 7, if (i % 2 == 0) C_GREEN_HI else C_ENMA)
        fillRect(bx + side * 2, by + 6, 2, 7, if (i % 2 == 0) C_GREEN_HI else C_ENMA)
        fillRect(bx + 1, by + 2, 1, 4, C_INK)
      }
    }
    if (wakeBurstTimer > 0f) {
      val bx = CENTER_X + 24
      val by = GROUND_Y - 66
      fillRect(bx, by, 7, 13, C_INK)
      fillRect(bx + 1, by + 1, 5, 11, C_GOLD)
      fillRect(bx + 3, by + 2, 1, 5, C_INK)
      fillRect(bx + 3, by + 9, 1, 1, C_INK)
    }
    if (slashTimer > 0f) {
      val pr = 1f - slashTimer / 1.45f
      if (pr < 0.72f) {
        val len = (pr * 190f).roundToInt()
        for (s in -1..1) {
          val yOff = s * 16
          var k = 0
          while (k < len) {
            val sx = 58 + k
            val sy = (156 - k * 0.44f + yOff).roundToInt()
            fillRect(sx, sy, 3, 2, if (s == 0) Color.WHITE else C_GREEN_HI)
            fillRect(sx - 1, sy + 2, 2, 1, C_ENMA)
            k += 2
          }
        }
      }
    }
    for (pt in particles) {
      if (1f - pt.life / pt.maxLife <= 0.1f) continue
      fillRect(pt.x.roundToInt(), pt.y.roundToInt(), pt.size, pt.size, pt.color)
    }
    for (pop in popups) {
      drawPixelText(pop.text, pop.x.roundToInt(), pop.y.roundToInt(), pop.color, ALIGN_CENTER, C_INK)
    }
  }

  private fun drawHud(tier: String, intensity: Int, weightLabel: String, bandanaOn: Boolean, calmMode: Boolean) {
    fillRect(0, 0, W, 27, Color.argb(194, 14, 18, 24))
    fillRect(0, 26, W, 1, 0xff294035.toInt())

    fillRect(4, 4, 18, 18, C_INK)
    fillRect(5, 5, 16, 16, if (bandanaOn) C_GREEN_HI else 0xff2e8542.toInt())
    fillRect(6, 6, 14, 14, 0xff1b242e.toInt())
    drawSprite(if (bandanaOn) ZORO_BANDANA_PORTRAIT else ZORO_PORTRAIT, 13, 20, 1)

    val tierTitle = when (tier) {
      "sleeping" -> "SLEEPING"
      "warmup" -> "WARMUP"
      "heavy" -> "HEAVY"
      "overdrive" -> "OVERDRIVE"
      "complete" -> "MAXED OUT"
      else -> "TIME UP"
    }
    val tierColor = if (tier == "overdrive" || tier == "complete") C_GREEN_HI else if (tier == "overdue") 0xffff7888.toInt() else C_GOLD
    drawPixelText("ZORO", 25, 5, C_GREEN_HI, ALIGN_LEFT, C_INK)
    drawPixelText(tierTitle, 64, 5, tierColor, ALIGN_LEFT, C_INK)
    drawPixelText("$intensity%", 234, 5, C_PAPER, ALIGN_RIGHT, C_INK)

    fillRect(24, 12, 211, 10, C_INK)
    fillRect(25, 13, 209, 8, 0xff1f2a33.toInt())
    val fillW = ((209f * intensityVis.coerceIn(0f, 100f)) / 100f).roundToInt()
    if (fillW > 0) {
      val pulse = !calmMode && tier == "overdrive" && sin(elapsed * 10f) > 0f
      val fillCol = if (pulse) 0xffb8ffba.toInt() else if (tier == "overdue") 0xffd9483b.toInt() else if (tier == "heavy") 0xfff4b41b.toInt() else 0xff49b854.toInt()
      val hiCol = if (pulse) Color.WHITE else if (tier == "overdue") 0xffff998a.toInt() else if (tier == "heavy") 0xffffe866.toInt() else 0xff8cf593.toInt()
      fillRect(25, 13, fillW, 8, fillCol)
      fillRect(25, 13, fillW, 2, hiCol)
    }
    val tickCol = Color.argb(115, 20, 16, 28)
    for (i in 1..2) fillRect(25 + (209 * i) / 3, 14, 1, 6, tickCol)

    fillRect(240, 4, 55, 18, C_INK)
    fillRect(241, 5, 53, 16, if (bandanaOn) C_GREEN_HI else C_GOLD)
    fillRect(242, 6, 51, 14, 0xff172026.toInt())
    drawPixelText("LOAD", 268, 7, 0xff9eb3c2.toInt(), ALIGN_CENTER, null)
    drawPixelText(weightLabel, 268, 13, if (bandanaOn) C_GREEN_HI else C_GOLD, ALIGN_CENTER, null)
  }

  private fun drawSpeechBubble(tier: String) {
    if (slashTimer > 0.45f) return
    val text = when (tier) {
      "sleeping" -> "Zzz... The more you complete, the harder I work!"
      "warmup" -> "Hmph... The more you complete, the harder I work!"
      "heavy" -> "2 tons! Keep ticking steps and I'll lift heavier!"
      "overdrive" -> "Bandana's on! Finish strong-full power!"
      "complete" -> "Hmph... Nothing happened. Every step done!"
      else -> "Oi! Time's up-reset the clock and let's finish!"
    }
    val lines = wrapPixelText(text, 152)
    var lineW = 0
    for (l in lines) lineW = max(lineW, measurePixelText(l))
    val bw = max(64, lineW + 14)
    val bh = lines.size * 7 + 7
    val bx = (CENTER_X - bw / 2).coerceIn(6, W - bw - 6)
    val by = if (tier == "complete") 46 else 31
    val accent = if (tier == "overdue") 0xffd9483b.toInt() else if (tier == "overdrive") C_GREEN_HI else 0xff2e8542.toInt()

    fillRect(bx + 1, by, bw - 2, bh, C_INK)
    fillRect(bx, by + 1, bw, bh - 2, C_INK)
    fillRect(bx + 2, by + 1, bw - 4, bh - 2, C_PAPER)
    fillRect(bx + 1, by + 2, bw - 2, bh - 4, C_PAPER)
    fillRect(bx + 2, by + 2, 2, bh - 4, accent)
    fillRect(bx + 4, by + bh - 2, bw - 6, 1, 0xffd9d2c5.toInt())

    val tailX = CENTER_X.coerceIn(bx + 12, bx + bw - 12)
    fillRect(tailX - 2, by + bh, 5, 2, C_INK)
    fillRect(tailX - 1, by + bh + 2, 3, 2, C_INK)
    fillRect(tailX, by + bh + 4, 2, 1, C_INK)
    fillRect(tailX - 1, by + bh - 1, 3, 2, C_PAPER)
    fillRect(tailX, by + bh + 1, 2, 2, C_PAPER)

    var ty = by + 4
    for (line in lines) {
      drawPixelText(line, bx + 7, ty, 0xff141923.toInt(), ALIGN_LEFT, null)
      ty += 7
    }
  }

  private fun drawCompleteBanner(tier: String) {
    if (flashAlpha > 0.08f) {
      fillRect(0, 27, W, H - 27, Color.argb(min(166, (flashAlpha * 166f).roundToInt()), 235, 255, 238))
    }
    if (tier != "complete" || slashTimer > 0.65f) return
    val label = "TRAINING COMPLETE!"
    val bw = measurePixelText(label) + 16
    val bx = (W - bw) / 2
    fillRect(bx, 30, bw, 13, C_INK)
    fillRect(bx + 1, 31, bw - 2, 11, C_GREEN_HI)
    fillRect(bx + 2, 32, bw - 4, 9, 0xff14261f.toInt())
    drawPixelText(label, W / 2, 34, 0xffffe866.toInt(), ALIGN_CENTER, C_INK)
  }

  private fun drawSprite(rows: Array<String>, centerX: Int, bottomY: Int, scale: Int) {
    val spH = rows.size
    val spW = rows[0].length
    val x0 = centerX - (spW * scale) / 2
    val y0 = bottomY - spH * scale
    for (r in 0 until spH) {
      val line = rows[r]
      var c = 0
      while (c < spW) {
        val ch = line[c]
        if (ch == '.') { c++; continue }
        var end = c + 1
        while (end < spW && line[end] == ch) end++
        val col = zoroColor(ch)
        if (col != 0) {
          p.color = col
          bufCanvas.drawRect(
            (x0 + c * scale).toFloat(),
            (y0 + r * scale).toFloat(),
            (x0 + end * scale).toFloat(),
            (y0 + (r + 1) * scale).toFloat(),
            p
          )
        }
        c = end
      }
    }
  }

  private fun glyphAdvance(ch: Char): Int = when (ch) {
    'i', 'l', '!', '.', ',', '\'', ':', ' ' -> 3
    else -> 5
  }

  private fun measurePixelText(text: String): Int {
    var w = 0
    for (i in 0 until text.length) w += glyphAdvance(text[i])
    return max(0, w - 1)
  }

  private fun wrapPixelText(text: String, maxWidth: Int): List<String> {
    val words = text.split(' ').filter { it.isNotEmpty() }
    val lines = ArrayList<String>(4)
    var cur = ""
    for (word in words) {
      val test = if (cur.isEmpty()) word else "$cur $word"
      if (cur.isEmpty() || measurePixelText(test) <= maxWidth) cur = test
      else { lines.add(cur); cur = word }
    }
    if (cur.isNotEmpty()) lines.add(cur)
    return lines
  }

  private fun drawPixelText(text: String, x: Int, y: Int, color: Int, align: Int, shadowColor: Int?) {
    val totalW = measurePixelText(text)
    val startX = when (align) {
      ALIGN_CENTER -> x - totalW / 2
      ALIGN_RIGHT -> x - totalW
      else -> x
    }
    if (shadowColor != null) drawTextPass(text, startX + 1, y + 1, shadowColor)
    drawTextPass(text, startX, y, color)
  }

  private fun drawTextPass(text: String, startX: Int, baseY: Int, color: Int) {
    p.color = color
    var cx = startX
    for (i in 0 until text.length) {
      val ch = text[i]
      val glyph = FONT_4X6[ch] ?: FONT_4X6[ch.uppercaseChar()] ?: FONT_4X6[' ']!!
      for (gy in glyph.indices) {
        val row = glyph[gy]
        for (gx in 0 until row.length) {
          if (row[gx] == '#') {
            bufCanvas.drawRect((cx + gx).toFloat(), (baseY + gy).toFloat(), (cx + gx + 1).toFloat(), (baseY + gy + 1).toFloat(), p)
          }
        }
      }
      cx += glyphAdvance(ch)
    }
  }

  companion object {
    const val W = 300
    const val H = 200
    private const val GROUND_Y = 174
    private const val CENTER_X = 148
    private const val ALIGN_LEFT = 0
    private const val ALIGN_CENTER = 1
    private const val ALIGN_RIGHT = 2

    private val C_INK = 0xff14101c.toInt()
    private val C_PAPER = 0xfff7f4eb.toInt()
    private val C_GOLD = 0xffffd23f.toInt()
    private val C_GREEN_HI = 0xff7cf083.toInt()
    private val C_ENMA = 0xffc75cd4.toInt()

    private val SPARKS_WARM = intArrayOf(0xffffd23f.toInt(), 0xff53bf5a.toInt(), 0xfff7f4eb.toInt())
    private val SPARKS_HAKI = intArrayOf(0xff7cf083.toInt(), 0xffc75cd4.toInt(), 0xffffd23f.toInt(), 0xff1c1d28.toInt())

    private fun zoroColor(ch: Char): Int = when (ch) {
      'k' -> 0xff14101c.toInt()
      'w' -> 0xfff7f4eb.toInt()
      's' -> 0xffefc097.toInt()
      'S' -> 0xffffdfc4.toInt()
      'd' -> 0xffbf845b.toInt()
      'r' -> 0xffd9483b.toInt()
      'g' -> 0xff46b852.toInt()
      'G' -> 0xff7cf083.toInt()
      'h' -> 0xff1f612f.toInt()
      'H' -> 0xff2f8f47.toInt()
      'b' -> 0xff1a1b26.toInt()
      'B' -> 0xff383c4f.toInt()
      'p' -> 0xff202736.toInt()
      'P' -> 0xff344057.toInt()
      'y' -> 0xffffd23f.toInt()
      'i' -> 0xff566378.toInt()
      'I' -> 0xff97a9c2.toInt()
      'j' -> 0xff2b3342.toInt()
      'v' -> 0xffc75cd4.toInt()
      else -> 0
    }

    private fun zoroSprite(pose: String): Array<String> = when (pose) {
      "sleep1" -> ZORO_SLEEP1
      "pushup0" -> ZORO_PUSHUP0
      "pushup1" -> ZORO_PUSHUP1
      "lift0" -> ZORO_LIFT0
      "lift1" -> ZORO_LIFT1
      "overdrive0" -> ZORO_OVERDRIVE0
      "overdrive1" -> ZORO_OVERDRIVE1
      "victory" -> ZORO_VICTORY
      "tired" -> ZORO_TIRED
      else -> ZORO_SLEEP0
    }

    private val ZORO_SLEEP0 = arrayOf(
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "......k..k..k...................",
      ".....kGkkGkkGk..................",
      "....kGGgggggGGk.................",
      "...khggGGGGGgghk................",
      "...kghgsssssghgk................",
      "...kyskkssskksk.................",
      "...ksssdssddssk.................",
      "..kSSssSSssSSsskk...............",
      ".kSSdsrdsSSsdSSSSkkk............",
      ".kssskSdsrsSSkSSsSSskk..........",
      ".kddskSSddSSSkppPPpppkkk........",
      "..kkkHHHHHHHHkpppPPppbbbk.......",
      "...khhhhhhhhhkppppppbbbbbk......",
      "...kppPPpppppppppbbkbbbbbk......",
      "...kppppppppppppppbkbbbbbk......",
      "....kkkkkkkkkkkkkkkkkkkkk......."
    )

    private val ZORO_SLEEP1 = arrayOf(
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "......k..k..k...................",
      ".....kGkkGkkGk..................",
      "....kGGgggggGGk.................",
      "...khggGGGGGgghk................",
      "...kghgsssssghgk................",
      "...kyskkssskksk.................",
      "...ksssdswwwssk.................",
      "..kSSssSSssSSsskk...............",
      ".kSSdsrdsSSsdSSSSkkk............",
      ".kSSssSdsrsSSkSSsSSskk..........",
      ".kssskSSddSSSkSSsSSsSkkk........",
      ".kddkHHHHHHHHkppPPpppbbbk.......",
      "..kkkhhhhhhhhkpppPPpbbbbbk......",
      "...kppppppppppppppppbbbbbk......",
      "...kppPPpppppppppbbkbbbbbk......",
      "...kppppppppppppppbkbbbbbk......",
      "....kkkkkkkkkkkkkkkkkkkkk......."
    )

    private val ZORO_PUSHUP0 = arrayOf(
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "...........kkkkkkkkkk...........",
      "..........kIIIIIIIIIIk..........",
      ".........kIiiiiiiiiiiIk.........",
      "....k..k.kjijjijjijjijk.........",
      "...kGkkGkkkkkkkkkkkkkkk.........",
      "..kGGggGgkSSssSSsSSHHkkk........",
      ".khgggggghSSdrssSSdHHppppkk.....",
      ".kssssssskSSssSSSSsHHppPPppkk...",
      ".kskksssdkkSSSk..kkpppppppbbbk..",
      "..kswwssdk.kddk....kkkkkkkkbbk..",
      "...kkkkkk..ksskk..........kbbk..",
      "...........kkkkk..........kkkk.."
    )

    private val ZORO_PUSHUP1 = arrayOf(
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "...........kkkkkkkkkk...........",
      "..........kIIIIIIIIIIk..........",
      ".........kIiiiiiiiiiiIk.........",
      "....k..k.kjijjijjijjijk.........",
      "...kGkkGkkkkkkkkkkkkkkk.........",
      "..kGGggGgkSSssSSsSSHHkkk........",
      ".khgggggghSSdrssSSdHHppppkk.....",
      ".kssssssskSSssSSSSsHHppPPppkk...",
      ".kskksssdkkSSsk...kkppppppbbbk..",
      "..ksssssdk.kddk.....kkkkkkkbbk..",
      "...kkkkkk..kssk...........kbbk..",
      "...........kddk...........kbbk..",
      "...........kssk...........kbbk..",
      "...........kddkk..........kbbk..",
      "...........kkkkk..........kkkk.."
    )

    private val ZORO_LIFT0 = arrayOf(
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "............k..k..k.............",
      "...........kGkkGkkGk............",
      "..........kGGgggggGGk...........",
      ".........khggGGGGGgghk..........",
      ".........kghgsssssghgk..........",
      ".........kyskwksskwksk..........",
      ".........ksssdssddssk...........",
      "....kkkk.ksssdwwsddsk.kkkk......",
      "...kSSskkkSSssSSssSSkkkSSsk.....",
      "...kSSskkSSdsrdsSSsdSSkSSsk.....",
      "...kddskkSSskSdsrsSSksskddk.....",
      "....kkSSkddk.kSSddSSkSSkkk......",
      ".....kkk.....kHHHHHHk.kk........",
      ".............khhhhhhk...........",
      "............kppppppppk..........",
      "...........kpPPppppPPpk.........",
      "..........kppppk..kppppk........",
      ".........kppPPk....kPPppk.......",
      ".........kppppk....kppppk.......",
      "........kppPPk......kPPppk......",
      "........kppppk......kppppk......",
      "........kbbbbk......kbbbbk......",
      ".......kbBBbbk......kbbBBbk.....",
      ".......kbbbbbk......kbbbbbk.....",
      ".......kkkkkkk......kkkkkkk....."
    )

    private val ZORO_LIFT1 = arrayOf(
      "................................",
      "................................",
      "................................",
      "......kkkk............kkkk......",
      ".....kSSsk............kSSsk.....",
      ".....kSSsk............kSSsk.....",
      "......kddk..k..k..k...kddk......",
      "......kSSk.kGkkGkkGk..kSSk......",
      ".......kSSkGGgggggGGkkSSk.......",
      ".......kddkggGGGGGgghkddk.......",
      "........kSSgsssssghgSSk.........",
      ".........kyskwksskwksk..........",
      ".........ksssdwwsddsk...........",
      "..........kSSssSSssSSk..........",
      "..........kSSdsrdsSSSk..........",
      "..........kSSskSdsrsSk..........",
      "...........kSSddSSddk...........",
      "...........kHHHHHHHHk...........",
      "...........khhhhhhhhk...........",
      "..........kppppppppppk..........",
      ".........kpPPppppppPPpk.........",
      ".........kppppk..kppppk.........",
      "........kppPPk....kPPppk........",
      "........kppppk....kppppk........",
      "........kppPPk....kPPppk........",
      "........kppppk....kppppk........",
      "........kppppk....kppppk........",
      "........kbbbbk....kbbbbk........",
      ".......kbBBbbk....kbbBBbk.......",
      ".......kbbbbbk....kbbbbbk.......",
      ".......kbbbbbk....kbbbbbk.......",
      ".......kkkkkkk....kkkkkkk......."
    )

    private val ZORO_OVERDRIVE0 = arrayOf(
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "............k..k..k.............",
      "...........kGkkGkkGk............",
      "..........kGGgggggGGk...........",
      "........kkbbbbbbbbbbbk..........",
      "......kkbBbbbbbbbbbbbbk.........",
      ".....kbb..kyskwksskwksk.........",
      ".........ksssdssddssk...........",
      "....kkkk.ksssdwwsddsk.kkkk......",
      "...kSSskkkSSssSSssSSkkkSSsk.....",
      "...kSSskkSSdsrdsSSsdSSkSSsk.....",
      "...kddskkSSskSdsrsSSksskddk.....",
      "....kkSSkddk.kSSddSSkSSkkk......",
      ".....kkk.....kHHHHHHk.kk........",
      ".............khhhhhhk...........",
      "............kppppppppk..........",
      "...........kpPPppppPPpk.........",
      "..........kppppk..kppppk........",
      ".........kppPPk....kPPppk.......",
      ".........kppppk....kppppk.......",
      "........kppPPk......kPPppk......",
      "........kppppk......kppppk......",
      "........kbbbbk......kbbbbk......",
      ".......kbBBbbk......kbbBBbk.....",
      ".......kbbbbbk......kbbbbbk.....",
      ".......kkkkkkk......kkkkkkk....."
    )

    private val ZORO_OVERDRIVE1 = arrayOf(
      "................................",
      "................................",
      "................................",
      "......kkkk............kkkk......",
      ".....kSSsk............kSSsk.....",
      ".....kSSsk............kSSsk.....",
      "......kddk..k..k..k...kddk......",
      "......kSSk.kGkkGkkGk..kSSk......",
      ".......kSSkbbbbbbbbbk.kSSk......",
      "......kkbBbbbbbbbbbbbkSSk.......",
      ".....kbbkSSksssssskSSkddk.......",
      ".........kyskwksskwksk..........",
      ".........ksssdwwsddsk...........",
      "..........kSSssSSssSSk..........",
      "..........kSSdsrdsSSSk..........",
      "..........kSSskSdsrsSk..........",
      "...........kSSddSSddk...........",
      "...........kHHHHHHHHk...........",
      "...........khhhhhhhhk...........",
      "..........kppppppppppk..........",
      ".........kpPPppppppPPpk.........",
      ".........kppppk..kppppk.........",
      "........kppPPk....kPPppk........",
      "........kppppk....kppppk........",
      "........kppPPk....kPPppk........",
      "........kppppk....kppppk........",
      "........kppppk....kppppk........",
      "........kbbbbk....kbbbbk........",
      ".......kbBBbbk....kbbBBbk.......",
      ".......kbbbbbk....kbbbbbk.......",
      ".......kbbbbbk....kbbbbbk.......",
      ".......kkkkkkk....kkkkkkk......."
    )

    private val ZORO_VICTORY = arrayOf(
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "............k..k..k.............",
      "...........kGkkGkkGk............",
      "..........kGGgggggGGk...........",
      "........kkbbbbbbbbbbbk..........",
      "......kkbBbbbbbbbbbbbbk.........",
      ".....kbb..kyskwksskwksk.........",
      "..........ksssdwwssddsk.........",
      "...........kssddddssk...........",
      ".........kkSSssSSssSSkk.........",
      "........kSSsSSdsrdsSSsSk........",
      ".......kSSskkksssskkkSSSk.......",
      ".......kSSkSSdSSSSdSSkSSk.......",
      ".......kddkddSSkkSSddkddk.......",
      "........kkkkkkkkkkkkkkkk........",
      "..........kHHHHHHHHHHk..........",
      "..........khhhhhhhhhhk..........",
      ".........kppppppppppppk.........",
      "........kpPPppppppppPPpk........",
      "........kppppkk..kkppppk........",
      "........kppPPk....kPPppk........",
      "........kppppk....kppppk........",
      "........kppPPk....kPPppk........",
      "........kbbbbk....kbbbbk........",
      ".......kbBBbbk....kbbBBbk.......",
      ".......kbbbbbk....kbbbbbk.......",
      ".......kbbbbbk....kbbbbbk.......",
      ".......kkkkkkk....kkkkkkk......."
    )

    private val ZORO_TIRED = arrayOf(
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "............k..k..k.............",
      "...........kGkkGkkGk............",
      "..........kGGgggggGGk...........",
      ".........khggGGGGGgghk..........",
      ".........kghgsssssghgk..........",
      ".........kyskdkssdksk...........",
      ".........ksssdwwsddsk...........",
      "........kkSSssSSssSSkk..........",
      ".......kSSsSSdsrdsSSsSk.........",
      "......kSSskSSsdssrsSkSSk........",
      "......kddk.kSSddSSddkddk........",
      ".......kkk.kHHHHHHHHkkk.........",
      "...........khhhhhhhhk...........",
      "..........kppppppppppk..........",
      ".........kpPPppppppPPpk.........",
      ".........kppppk..kppppk.........",
      ".........kppPPk..kPPppk.........",
      ".........kppppk..kppppk.........",
      ".........kbbbbk..kbbbbk.........",
      "........kbBBbbk..kbbBBbk........",
      "........kbbbbbk..kbbbbbk........",
      "........kbbbbbk..kbbbbbk........",
      "........kkkkkkk..kkkkkkk........"
    )

    private val ZORO_PORTRAIT = arrayOf(
      "...k..k..k....",
      "..kGkkGkkgk...",
      ".kGGgggggGGk..",
      "khggGGGGgghhk.",
      ".ksssssssssk..",
      ".kyskwksskwk..",
      ".ksssdkssddk..",
      "..ksswwwwsk...",
      "..kssddddsk...",
      ".kSSssSSssSSk.",
      ".kSSdsrdsSSSk.",
      ".kSSsdssrsSSk.",
      ".kSSddSSddSSk.",
      ".kkkkkkkkkkkk."
    )

    private val ZORO_BANDANA_PORTRAIT = arrayOf(
      "...k..k..k....",
      "..kGkkGkkgk...",
      ".kbbbbbbbbbk..",
      "kbBbbbbbbbbbk.",
      ".kbbksssskbbk.",
      ".kyskGksskGk..",
      ".ksssdkssddk..",
      "..ksswwwwsk...",
      "..kssddddsk...",
      ".kSSssSSssSSk.",
      ".kSSdsrdsSSSk.",
      ".kSSsdssrsSSk.",
      ".kSSddSSddSSk.",
      ".kkkkkkkkkkkk."
    )

    private val FONT_4X6: Map<Char, Array<String>> = mapOf(
      'A' to arrayOf(".##.", "#..#", "####", "#..#", "#..#", "...."),
      'B' to arrayOf("###.", "#..#", "###.", "#..#", "###.", "...."),
      'C' to arrayOf(".###", "#...", "#...", "#...", ".###", "...."),
      'D' to arrayOf("###.", "#..#", "#..#", "#..#", "###.", "...."),
      'E' to arrayOf("####", "#...", "###.", "#...", "####", "...."),
      'F' to arrayOf("####", "#...", "###.", "#...", "#...", "...."),
      'G' to arrayOf(".###", "#...", "#.##", "#..#", ".###", "...."),
      'H' to arrayOf("#..#", "#..#", "####", "#..#", "#..#", "...."),
      'I' to arrayOf("###.", ".#..", ".#..", ".#..", "###.", "...."),
      'J' to arrayOf("..##", "...#", "...#", "#..#", ".##.", "...."),
      'K' to arrayOf("#..#", "#.#.", "##..", "#.#.", "#..#", "...."),
      'L' to arrayOf("#...", "#...", "#...", "#...", "####", "...."),
      'M' to arrayOf("#..#", "####", "####", "#..#", "#..#", "...."),
      'N' to arrayOf("#..#", "##.#", "#.##", "#..#", "#..#", "...."),
      'O' to arrayOf(".##.", "#..#", "#..#", "#..#", ".##.", "...."),
      'P' to arrayOf("###.", "#..#", "###.", "#...", "#...", "...."),
      'Q' to arrayOf(".##.", "#..#", "#..#", "#.#.", ".#.#", "...."),
      'R' to arrayOf("###.", "#..#", "###.", "#.#.", "#..#", "...."),
      'S' to arrayOf(".###", "#...", ".##.", "...#", "###.", "...."),
      'T' to arrayOf("####", ".#..", ".#..", ".#..", ".#..", "...."),
      'U' to arrayOf("#..#", "#..#", "#..#", "#..#", ".##.", "...."),
      'V' to arrayOf("#..#", "#..#", "#..#", ".##.", ".##.", "...."),
      'W' to arrayOf("#..#", "#..#", "####", "####", "#..#", "...."),
      'X' to arrayOf("#..#", ".##.", ".##.", ".##.", "#..#", "...."),
      'Y' to arrayOf("#..#", "#..#", ".##.", ".#..", ".#..", "...."),
      'Z' to arrayOf("####", "..#.", ".#..", "#...", "####", "...."),
      'a' to arrayOf("....", ".###", "#..#", "#..#", ".###", "...."),
      'b' to arrayOf("#...", "#...", "###.", "#..#", "###.", "...."),
      'c' to arrayOf("....", ".###", "#...", "#...", ".###", "...."),
      'd' to arrayOf("...#", "...#", ".###", "#..#", ".###", "...."),
      'e' to arrayOf("....", ".##.", "####", "#...", ".###", "...."),
      'f' to arrayOf("..##", ".#..", "###.", ".#..", ".#..", "...."),
      'g' to arrayOf("....", ".###", "#..#", ".###", "...#", ".##."),
      'h' to arrayOf("#...", "#...", "###.", "#..#", "#..#", "...."),
      'i' to arrayOf(".#..", "....", ".#..", ".#..", ".#..", "...."),
      'j' to arrayOf("..#.", "....", "..#.", "..#.", "#.#.", ".#.."),
      'k' to arrayOf("#...", "#.#.", "##..", "#.#.", "#.#.", "...."),
      'l' to arrayOf(".#..", ".#..", ".#..", ".#..", "..#.", "...."),
      'm' to arrayOf("....", "##.#", "####", "#..#", "#..#", "...."),
      'n' to arrayOf("....", "###.", "#..#", "#..#", "#..#", "...."),
      'o' to arrayOf("....", ".##.", "#..#", "#..#", ".##.", "...."),
      'p' to arrayOf("....", "###.", "#..#", "###.", "#...", "#..."),
      'q' to arrayOf("....", ".###", "#..#", ".###", "...#", "...#"),
      'r' to arrayOf("....", ".###", "#...", "#...", "#...", "...."),
      's' to arrayOf("....", ".###", "##..", "..##", "###.", "...."),
      't' to arrayOf(".#..", "###.", ".#..", ".#..", "..#.", "...."),
      'u' to arrayOf("....", "#..#", "#..#", "#..#", ".###", "...."),
      'v' to arrayOf("....", "#..#", "#..#", ".##.", ".##.", "...."),
      'w' to arrayOf("....", "#..#", "####", "####", "#..#", "...."),
      'x' to arrayOf("....", "#..#", ".##.", ".##.", "#..#", "...."),
      'y' to arrayOf("....", "#..#", ".###", "...#", ".##.", "...."),
      'z' to arrayOf("....", "####", "..#.", ".#..", "####", "...."),
      '0' to arrayOf(".##.", "#.##", "##.#", "#..#", ".##.", "...."),
      '1' to arrayOf(".#..", "##..", ".#..", ".#..", "###.", "...."),
      '2' to arrayOf("###.", "...#", ".##.", "#...", "####", "...."),
      '3' to arrayOf("###.", "...#", ".##.", "...#", "###.", "...."),
      '4' to arrayOf("#..#", "#..#", "####", "...#", "...#", "...."),
      '5' to arrayOf("####", "#...", "###.", "...#", "###.", "...."),
      '6' to arrayOf(".###", "#...", "###.", "#..#", ".##.", "...."),
      '7' to arrayOf("####", "...#", "..#.", ".#..", ".#..", "...."),
      '8' to arrayOf(".##.", "#..#", ".##.", "#..#", ".##.", "...."),
      '9' to arrayOf(".##.", "#..#", ".###", "...#", ".##.", "...."),
      '!' to arrayOf(".#..", ".#..", ".#..", "....", ".#..", "...."),
      '?' to arrayOf("###.", "...#", ".##.", "....", ".#..", "...."),
      '.' to arrayOf("....", "....", "....", "....", ".#..", "...."),
      ',' to arrayOf("....", "....", "....", "..#.", ".#..", "...."),
      '\'' to arrayOf(".#..", ".#..", "....", "....", "....", "...."),
      '-' to arrayOf("....", "....", "###.", "....", "....", "...."),
      '+' to arrayOf("....", ".#..", "###.", ".#..", "....", "...."),
      ':' to arrayOf("....", ".#..", "....", ".#..", "....", "...."),
      '%' to arrayOf("#..#", "..#.", ".#..", "#..#", "....", "...."),
      ' ' to arrayOf("....", "....", "....", "....", "....", "....")
    )
  }
}
