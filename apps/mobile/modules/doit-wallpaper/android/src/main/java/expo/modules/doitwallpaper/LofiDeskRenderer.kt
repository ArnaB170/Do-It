package expo.modules.doitwallpaper

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.RectF
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Native 60fps 16-bit pixel-art "Lo-Fi Cat Desk" renderer for the Android Live Wallpaper service.
 * Draws onto a reusable 300x200 software framebuffer (ARGB_8888) and blits with nearest-neighbor
 * filtering (isFilterBitmap = false) so every sprite, dithered lamp cone, and Cassette HUD pixel
 * stays razor-sharp. Zero per-frame heap allocations inside render().
 * Mirrors lofi-desk-logic.ts, lofi-desk-sprites.ts, and lofi-desk-render.ts.
 */
class LofiDeskRenderer {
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

  // Thread-safe hooks driven by DoitLiveWallpaperService lock/touch events
  @Volatile private var pendingWake = false
  @Volatile private var pendingTap = false
  @Volatile private var pendingTapX = 0f
  @Volatile private var pendingTapY = 0f

  private var trackedTaskId: String? = null
  private var prevDoneCount = 0
  private var prevProgress = 0.0
  private var prevStage = "rain-off"

  private var elapsed = 0f
  private var progressVis = 0f
  private var nextCatActionIn = 12.5f
  private var catAction = "none"
  private var catActionTimer = 0f
  private var catActionToggle = 0
  private var catEarPerkTimer = 0f
  private var petTimer = 0f
  private var eqPaletteIndex = 0
  private var lampFlashTimer = 0f
  private var pageTurnTimer = 0f
  private var sipTeaTimer = 0f
  private var wakeTimer = 0f
  private var plantPopTimer = 0f
  private var sunriseBloomTimer = 0f
  private var shootingStarTimer = 0f
  private var shootingStarX = 40f
  private var shootingStarY = 42f
  private var butterflyPhase = 0f
  private var nextSteamIn = 0.25f
  private var nextShootingStarIn = 2.2f
  private var rngState = 0x64a17e2d

  // Pre-allocated fixed pools (zero per-frame allocations)
  private val rainX = FloatArray(34)
  private val rainY = FloatArray(34)
  private val rainSpeed = FloatArray(34)
  private val rainLen = IntArray(34)

  private val dropX = FloatArray(8)
  private val dropY = FloatArray(8)
  private val dropSpeed = FloatArray(8)
  private val dropLen = IntArray(8)
  private val dropWiggle = FloatArray(8)

  private val dustX = FloatArray(16)
  private val dustY = FloatArray(16)
  private val dustVx = FloatArray(16)
  private val dustVy = FloatArray(16)
  private val dustPhase = FloatArray(16)

  private val steamActive = BooleanArray(10)
  private val steamX = FloatArray(10)
  private val steamY = FloatArray(10)
  private val steamAge = FloatArray(10)
  private val steamMaxAge = FloatArray(10)
  private val steamDrift = FloatArray(10)

  private val ptActive = BooleanArray(52)
  private val ptKind = IntArray(52) // 0=dust, 1=note, 2=heart, 3=pollen
  private val ptX = FloatArray(52)
  private val ptY = FloatArray(52)
  private val ptVx = FloatArray(52)
  private val ptVy = FloatArray(52)
  private val ptLife = FloatArray(52)
  private val ptMaxLife = FloatArray(52)
  private val ptColor = IntArray(52)
  private var ptCursor = 0

  private val popActive = BooleanArray(6)
  private val popText = Array(6) { "" }
  private val popX = FloatArray(6)
  private val popY = FloatArray(6)
  private val popVy = FloatArray(6)
  private val popLife = FloatArray(6)
  private val popMaxLife = FloatArray(6)
  private val popColor = IntArray(6)
  private var popCursor = 0

  // Reusable computed status fields
  private var sStage = "rain-off"
  private var sLampOn = false
  private var sPlantStage = 0
  private var sCandleLevel = 1f
  private var sBehindPace = false
  private var sStickyNotes = 0
  private var sStackedPages = 0
  private var sWhisper = "Mochi is saving your spot..."
  private var sDoneCount = 0
  private var sTotal = 0
  private var sProgress = 0f

  private var mochiPosX = 162
  private var mochiPosY = 156

  // Pre-baked 2x2 dithered amber light cone (1 bitmap blit per frame instead of ~2,200 drawRects)
  private val lampConeBitmap: Bitmap = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888)
  private val lampConePaint = Paint().apply {
    isAntiAlias = false
    isFilterBitmap = false
  }
  private var cachedCountDone = -1
  private var cachedCountTotal = -1
  private var cachedCountPct = -1
  private var cachedCountLabel = "0%"

  init {
    bakeLampCone()
    resetPools()
  }

  private fun bakeLampCone() {
    val c = Canvas(lampConeBitmap)
    val bp = Paint().apply {
      isAntiAlias = false
      isFilterBitmap = false
      style = Paint.Style.FILL
    }
    val topX = 238
    val topY = 92
    val botY = 152
    var y = topY
    while (y < botY) {
      val frac = (y - topY).toFloat() / (botY - topY).toFloat()
      val halfW = (14f + frac * 108f).roundToInt()
      val cx = (topX - frac * 34f).roundToInt()
      val alphaOuter = 0.09f + 0.07f * (1f - frac)
      val alphaInner = 0.14f + 0.10f * (1f - frac)
      val cInA = argb(alphaInner, 0xffdf9e)
      val cInB = argb(alphaInner * 0.65f, 0xf4b860)
      val cOut = argb(alphaOuter, 0xf4b860)
      val cEdge = argb(alphaOuter * 0.5f, 0xf4b860)
      var x = cx - halfW
      while (x <= cx + halfW) {
        val dist = abs(x - cx).toFloat() / max(1, halfW).toFloat()
        val checker = (((x shr 1) + (y shr 1)) and 1) == 0
        when {
          dist < 0.48f -> {
            bp.color = if (checker) cInA else cInB
            c.drawRect(x.toFloat(), y.toFloat(), (x + 2).toFloat(), (y + 2).toFloat(), bp)
          }
          dist < 0.82f -> if (checker) {
            bp.color = cOut
            c.drawRect(x.toFloat(), y.toFloat(), (x + 2).toFloat(), (y + 2).toFloat(), bp)
          }
          ((x shr 1) and 1) == 0 && ((y shr 1) and 1) == 0 -> {
            bp.color = cEdge
            c.drawRect(x.toFloat(), y.toFloat(), (x + 2).toFloat(), (y + 2).toFloat(), bp)
          }
        }
        x += 2
      }
      y += 2
    }
  }

  fun onScreenWake() {
    pendingWake = true
  }

  fun onTap(normX: Float, normY: Float) {
    pendingTapX = normX.coerceIn(0f, 1f) * W
    pendingTapY = normY.coerceIn(0f, 1f) * H
    pendingTap = true
  }

  private fun nextRand(): Float {
    var x = rngState
    x = x xor (x shl 13)
    x = x xor (x ushr 17)
    x = x xor (x shl 5)
    rngState = x
    return ((x.toLong() and 0xffffffffL) % 10000L).toFloat() / 10000f
  }

  private fun resetPools() {
    rngState = 0x64a17e2d
    for (i in 0 until 34) {
      rainX[i] = 14f + nextRand() * 140f
      rainY[i] = 34f + nextRand() * 90f
      rainSpeed[i] = 78f + nextRand() * 44f
      rainLen[i] = 7 + (nextRand() * 6f).toInt()
    }
    for (i in 0 until 8) {
      dropX[i] = DROP_COLS[i].toFloat()
      dropY[i] = (38 + ((i * 19) % 72)).toFloat()
      dropSpeed[i] = 5f + (i % 3) * 2.4f
      dropLen[i] = 3 + (i % 2) * 2
      dropWiggle[i] = i * 1.17f
    }
    for (i in 0 until 16) {
      dustX[i] = 112f + nextRand() * 148f
      dustY[i] = 90f + nextRand() * 60f
      dustVx[i] = -4f + nextRand() * 8f
      dustVy[i] = -3f - nextRand() * 5f
      dustPhase[i] = nextRand() * (PI * 2.0).toFloat()
    }
    for (i in 0 until 10) {
      steamActive[i] = i < 5
      if (i < 5) {
        steamX[i] = 213f + if (i % 2 == 0) -1f else 2f
        steamY[i] = 136f - i * 4f
        steamAge[i] = i * 0.45f
        steamMaxAge[i] = 2.2f
        steamDrift[i] = (if (i % 2 == 0) -1f else 1f) * 3.5f
      }
    }
    for (i in 0 until 52) ptActive[i] = false
    for (i in 0 until 6) popActive[i] = false
  }

  private fun computeStatus(d: LiveDerived) {
    val progress = d.progress.toFloat().coerceIn(0f, 1f)
    val timeUsed = max(0f, d.timeUsed.toFloat())
    val pace = d.pace.toFloat()
    val done = d.doneCount
    val total = d.total

    sProgress = progress
    sDoneCount = done
    sTotal = total

    when {
      d.finale -> {
        sStage = "golden-sunrise"
        sLampOn = false
        sPlantStage = 4
      }
      timeUsed >= 1f -> {
        sStage = "late-vigil"
        sLampOn = true
        sPlantStage = when {
          progress > 0.66f -> 3
          progress > 0.33f -> 2
          progress > 0f -> 1
          else -> 0
        }
      }
      progress <= 0f && done == 0 -> {
        sStage = "rain-off"
        sLampOn = false
        sPlantStage = 0
      }
      progress <= 0.33f -> {
        sStage = "cozy-rain"
        sLampOn = true
        sPlantStage = 1
      }
      progress <= 0.66f -> {
        sStage = "clearing-moon"
        sLampOn = true
        sPlantStage = 2
      }
      else -> {
        sStage = "starry-predawn"
        sLampOn = true
        sPlantStage = 3
      }
    }

    sCandleLevel = (1f - timeUsed).coerceIn(0.08f, 1f)
    sBehindPace = !d.finale && timeUsed < 1f && pace < -0.15f
    sStickyNotes = if (done > 0 || progress > 0f) {
      if (total >= 6) min(6, done) else min(6, max(1, (progress * 6f).roundToInt()))
    } else 0
    sStackedPages = if (done == 0 && progress <= 0f) 0 else min(8, max(1, (progress * 8f).roundToInt()))

    sWhisper = when {
      sStage == "rain-off" -> "Mochi is saving your spot..."
      sStage == "late-vigil" -> "3 AM vigil. Still here with you."
      sStage == "golden-sunrise" -> "Nice work! Take a warm breath."
      sBehindPace -> "One tiny step is enough."
      else -> "Quiet flow... right here with you."
    }
    updateMochiPos()
  }

  private fun updateMochiPos() {
    when {
      sStage == "rain-off" -> { mochiPosX = 162; mochiPosY = 156 }
      sStage == "golden-sunrise" -> { mochiPosX = 58; mochiPosY = 132 }
      sStage == "late-vigil" || catAction == "elbowNudge" -> { mochiPosX = 146; mochiPosY = 158 }
      else -> { mochiPosX = 244; mochiPosY = 158 }
    }
  }

  private fun addPopup(text: String, x: Float, y: Float, color: Int, maxLife: Float) {
    val i = popCursor % 6
    popCursor++
    popActive[i] = true
    popText[i] = text
    popX[i] = x
    popY[i] = y
    popVy[i] = -12f
    popLife[i] = 0f
    popMaxLife[i] = maxLife
    popColor[i] = color
  }

  private fun addParticle(kind: Int, x: Float, y: Float, vx: Float, vy: Float, color: Int, maxLife: Float) {
    val i = ptCursor % 52
    ptCursor++
    ptActive[i] = true
    ptKind[i] = kind
    ptX[i] = x
    ptY[i] = y
    ptVx[i] = vx
    ptVy[i] = vy
    ptLife[i] = 0f
    ptMaxLife[i] = maxLife
    ptColor[i] = color
  }

  private fun triggerFinale() {
    sunriseBloomTimer = 2.2f
    addPopup("SESSION CLEAR!", 150f, 74f, C_GOLD, 2.4f)
    for (i in 0 until 20) {
      val a = (PI * 2.0 * i / 20.0).toFloat()
      val sp = 14f + nextRand() * 28f
      addParticle(
        3,
        80f + nextRand() * 140f,
        58f + nextRand() * 70f,
        kotlin.math.cos(a) * sp * 0.7f,
        -10f - nextRand() * 20f,
        FINALE_COLORS[i % FINALE_COLORS.size],
        1.6f + nextRand() * 1.1f
      )
    }
  }

  private fun triggerStepComplete(wasDark: Boolean, nowSunrise: Boolean) {
    if (wasDark && !nowSunrise) {
      lampFlashTimer = 0.7f
      catAction = "wakeStretch"
      catActionTimer = 2.0f
      nextCatActionIn = 12.0f
      updateMochiPos()
      addPopup("mrrp?", mochiPosX.toFloat(), (mochiPosY - 38).toFloat(), C_PEACH, 1.8f)
      addPopup("LO-FI ON", 236f, 56f, C_GOLD, 1.8f)
    }
    pageTurnTimer = 1.8f
    plantPopTimer = 0.8f
    addPopup("STEP CLEAR", 174f, 114f, C_AMBER, 1.6f)
    val eqPal = EQ_PALETTES[eqPaletteIndex % EQ_PALETTES.size]
    for (i in 0 until 3) {
      addParticle(1, (224 + i * 10).toFloat(), 36f, (-5 + i * 5).toFloat(), -16f - nextRand() * 8f, eqPal[i % 4], 1.4f)
    }
    for (i in 0 until 10) {
      addParticle(
        0,
        152f + nextRand() * 44f,
        138f + nextRand() * 10f,
        -16f + nextRand() * 32f,
        -20f - nextRand() * 20f,
        if (i % 2 == 0) C_GOLD else C_AMBER,
        1.0f + nextRand() * 0.5f
      )
    }
    if (nowSunrise) triggerFinale()
  }

  private fun triggerWakeGreeting() {
    wakeTimer = 1.8f
    sipTeaTimer = 1.8f
    catEarPerkTimer = 1.5f
    nextSteamIn = 0.05f
    var added = 0
    for (i in 0 until 10) {
      if (!steamActive[i] && added < 4) {
        steamActive[i] = true
        steamX[i] = 212f + (added % 3) * 2f
        steamY[i] = 136f - added * 2f
        steamAge[i] = 0f
        steamMaxAge[i] = 2.3f
        steamDrift[i] = (if (added % 2 == 0) -1f else 1f) * 4f
        added++
      }
    }
  }

  private fun handleTap(tx: Float, ty: Float) {
    val hx = mochiPosX - 24
    val hy = mochiPosY - 34
    if (tx >= hx && tx <= hx + 48 && ty >= hy && ty <= hy + 38) {
      petTimer = 1.6f
      catEarPerkTimer = 1.2f
      addPopup("purrr~", mochiPosX.toFloat(), (mochiPosY - 38).toFloat(), C_CORAL, 1.5f)
      for (i in 0 until 4) {
        addParticle(
          2,
          (mochiPosX - 10 + i * 7).toFloat(),
          (mochiPosY - 26).toFloat(),
          (-6 + i * 4).toFloat(),
          -18f - nextRand() * 8f,
          if (i % 2 == 0) C_CORAL else C_PEACH,
          1.25f + nextRand() * 0.35f
        )
      }
      return
    }
    if (tx >= 204 && tx <= 268 && ty >= 30 && ty <= 56) {
      eqPaletteIndex = (eqPaletteIndex + 1) % EQ_PALETTES.size
      val eqPal = EQ_PALETTES[eqPaletteIndex]
      addPopup("TRACK +1", 236f, 56f, eqPal[0], 1.25f)
      for (i in 0 until 4) {
        addParticle(
          1,
          (214 + i * 14).toFloat(),
          34f,
          (-8 + i * 5).toFloat(),
          -16f - nextRand() * 10f,
          eqPal[i % 4],
          1.35f + nextRand() * 0.3f
        )
      }
    }
  }

  fun render(target: Canvas, dst: RectF, taskId: String, d: LiveDerived, rawDt: Float, calmMode: Boolean) {
    computeStatus(d)
    if (trackedTaskId != taskId) {
      trackedTaskId = taskId
      prevDoneCount = d.doneCount
      prevProgress = d.progress
      prevStage = sStage
      progressVis = sProgress
      catAction = "none"
      catActionTimer = 0f
      petTimer = 0f
      lampFlashTimer = 0f
      pageTurnTimer = 0f
      sipTeaTimer = 0f
      wakeTimer = 0f
      plantPopTimer = 0f
      sunriseBloomTimer = 0f
      resetPools()
      updateMochiPos()
    } else if (!calmMode) {
      val completedStep = d.doneCount > prevDoneCount || d.progress > prevProgress + 0.001
      if (completedStep) {
        triggerStepComplete(prevStage == "rain-off", sStage == "golden-sunrise")
      } else if (sStage == "golden-sunrise" && prevStage != "golden-sunrise") {
        triggerFinale()
      }
      prevDoneCount = d.doneCount
      prevProgress = d.progress
      prevStage = sStage
    }

    if (pendingWake) {
      pendingWake = false
      if (!calmMode) triggerWakeGreeting()
    }
    if (pendingTap) {
      pendingTap = false
      if (!calmMode) handleTap(pendingTapX, pendingTapY)
    }

    val dt = if (calmMode) 0f else rawDt.coerceIn(0f, 0.05f)
    if (!calmMode) stepSim(dt) else progressVis = sProgress

    drawFrame(calmMode)
    target.drawBitmap(buffer, srcRect, dst, blitPaint)
  }

  private fun stepSim(dt: Float) {
    elapsed += dt
    progressVis += (sProgress - progressVis) * (1f - exp(-dt * 6f))
    butterflyPhase += dt * 1.9f

    if (lampFlashTimer > 0f) lampFlashTimer = max(0f, lampFlashTimer - dt)
    if (pageTurnTimer > 0f) pageTurnTimer = max(0f, pageTurnTimer - dt)
    if (sipTeaTimer > 0f) sipTeaTimer = max(0f, sipTeaTimer - dt)
    if (wakeTimer > 0f) wakeTimer = max(0f, wakeTimer - dt)
    if (petTimer > 0f) petTimer = max(0f, petTimer - dt)
    if (catEarPerkTimer > 0f) catEarPerkTimer = max(0f, catEarPerkTimer - dt)
    if (plantPopTimer > 0f) plantPopTimer = max(0f, plantPopTimer - dt)
    if (sunriseBloomTimer > 0f) sunriseBloomTimer = max(0f, sunriseBloomTimer - dt)

    val rainMult = when {
      sBehindPace -> 1.38f
      sStage == "clearing-moon" -> 0.65f
      sStage == "late-vigil" -> 0.72f
      else -> 1.0f
    }
    for (i in 0 until 34) {
      rainX[i] -= dt * 22f * rainMult
      rainY[i] += dt * rainSpeed[i] * rainMult
      if (rainY[i] > 128f || rainX[i] < 10f) {
        rainX[i] = 16f + nextRand() * 144f
        rainY[i] = 32f - nextRand() * 14f
      }
    }

    for (i in 0 until 8) {
      dropY[i] += dt * dropSpeed[i] * (if (sBehindPace) 1.25f else 1.0f)
      if (dropY[i] > 123f) {
        dropY[i] = 36f + nextRand() * 6f
        dropX[i] = 20f + nextRand() * 120f
      }
    }

    for (i in 0 until 16) {
      dustX[i] += (dustVx[i] + sin(elapsed * 1.4f + dustPhase[i]) * 3f) * dt
      dustY[i] += dustVy[i] * dt
      if (dustY[i] < 88f) {
        dustY[i] = 152f
        dustX[i] = 114f + nextRand() * 142f
      }
      if (dustX[i] < 102f) dustX[i] = 264f
      if (dustX[i] > 266f) dustX[i] = 104f
    }

    nextSteamIn -= dt
    val cadence = if (sStage == "starry-predawn") 0.28f else 0.42f
    if (nextSteamIn <= 0f) {
      nextSteamIn = cadence
      for (i in 0 until 10) {
        if (!steamActive[i]) {
          steamActive[i] = true
          steamX[i] = 213f + (nextRand() - 0.5f) * 4f
          steamY[i] = 136f
          steamAge[i] = 0f
          steamMaxAge[i] = if (sStage == "starry-predawn") 2.6f else 2.1f
          steamDrift[i] = (nextRand() - 0.5f) * 8f
          break
        }
      }
    }
    for (i in 0 until 10) {
      if (!steamActive[i]) continue
      steamAge[i] += dt
      steamY[i] -= dt * 11f
      steamX[i] += (sin(elapsed * 3.1f + i) * 3f + steamDrift[i] * 0.25f) * dt
      if (steamAge[i] >= steamMaxAge[i]) steamActive[i] = false
    }

    if (shootingStarTimer > 0f) {
      shootingStarTimer = max(0f, shootingStarTimer - dt)
    } else if (sStage == "starry-predawn") {
      nextShootingStarIn -= dt
      if (nextShootingStarIn <= 0f) {
        shootingStarTimer = 0.85f
        shootingStarX = 24f + nextRand() * 46f
        shootingStarY = 38f + nextRand() * 20f
        nextShootingStarIn = 5.5f + nextRand() * 5.0f
      }
    }

    if (catActionTimer > 0f) {
      catActionTimer = max(0f, catActionTimer - dt)
      if (catActionTimer <= 0f) {
        catAction = "none"
        nextCatActionIn = 12f + nextRand() * 6f
      }
    } else if (sStage == "cozy-rain" || sStage == "clearing-moon" || sStage == "starry-predawn") {
      nextCatActionIn -= dt
      if (nextCatActionIn <= 0f) {
        if (sBehindPace && nextRand() < 0.72f) {
          catAction = "elbowNudge"
        } else {
          catAction = if (catActionToggle % 2 == 0) "windowWatch" else "pawBoop"
          catActionToggle++
        }
        catActionTimer = 3.0f
      }
    } else {
      catAction = "none"
    }
    updateMochiPos()

    for (i in 0 until 52) {
      if (!ptActive[i]) continue
      ptLife[i] += dt
      ptX[i] += ptVx[i] * dt
      ptY[i] += ptVy[i] * dt
      if (ptKind[i] == 0) ptVy[i] += 18f * dt
      if (ptKind[i] == 1 || ptKind[i] == 2) ptX[i] += sin(ptLife[i] * 6f + i) * 8f * dt
      if (ptLife[i] >= ptMaxLife[i]) ptActive[i] = false
    }

    for (i in 0 until 6) {
      if (!popActive[i]) continue
      popLife[i] += dt
      popY[i] += popVy[i] * dt
      popVy[i] *= exp(-dt * 2.2f)
      if (popLife[i] >= popMaxLife[i]) popActive[i] = false
    }
  }

  private fun rect(x: Int, y: Int, w: Int, h: Int, color: Int) {
    p.color = color
    bufCanvas.drawRect(x.toFloat(), y.toFloat(), (x + w).toFloat(), (y + h).toFloat(), p)
  }

  private fun argb(a: Float, rgb: Int): Int {
    val ai = (a.coerceIn(0f, 1f) * 255f).roundToInt()
    return (ai shl 24) or (rgb and 0x00ffffff)
  }

  private fun circle(cx: Int, cy: Int, r: Int, color: Int) {
    p.color = color
    val rr = r * r
    for (dy in -r..r) {
      val span = floor(sqrt(max(0, rr - dy * dy).toDouble())).toInt()
      bufCanvas.drawRect((cx - span).toFloat(), (cy + dy).toFloat(), (cx + span + 1).toFloat(), (cy + dy + 1).toFloat(), p)
    }
  }

  private fun line(x0: Int, y0: Int, x1: Int, y1: Int, color: Int, thickness: Int) {
    val dx = x1 - x0
    val dy = y1 - y0
    val steps = max(max(abs(dx), abs(dy)), 1)
    p.color = color
    for (i in 0..steps) {
      val px = x0 + (dx * i) / steps
      val py = y0 + (dy * i) / steps
      bufCanvas.drawRect(px.toFloat(), py.toFloat(), (px + thickness).toFloat(), (py + thickness).toFloat(), p)
    }
  }

  private fun drawFrame(calm: Boolean) {
    val t = if (calm) 0f else elapsed
    rect(0, 0, W, H, 0xff0b1021.toInt())
    drawWallAndDecor(t, calm)
    drawWindow(t, calm)
    drawDitheredLampCone(t, calm)
    drawDeskAndProps(t, calm)
    drawLightingAndFx(t, calm)
    drawCassetteHud(t, calm)
  }

  private fun drawWallAndDecor(t: Float, calm: Boolean) {
    val wallBg = when {
      sStage == "golden-sunrise" -> 0xff2e2433.toInt()
      sLampOn -> 0xff1b1a2e.toInt()
      else -> 0xff121528.toInt()
    }
    rect(0, 0, W, DESK_Y + 2, wallBg)
    val stripe = when {
      sStage == "golden-sunrise" -> 0xff3b2c3b.toInt()
      sLampOn -> 0xff221f36.toInt()
      else -> 0xff171a30.toInt()
    }
    var x = 0
    while (x < W) {
      rect(x, 118, 2, 30, stripe)
      x += 12
    }
    rect(0, 118, W, 2, 0xff261c26.toInt())

    if (sLampOn) {
      circle(240, 96, 46, argb(0.08f, 0xf4b860))
      circle(240, 96, 28, argb(0.08f, 0xffdf9e))
    }

    // Wall shelf
    rect(164, 57, 124, 3, 0xff241614.toInt())
    rect(162, 52, 126, 5, 0xff6e4736.toInt())
    rect(162, 52, 126, 1, 0xff8a5c44.toInt())
    rect(174, 57, 3, 6, 0xff2e1f1b.toInt())
    rect(272, 57, 3, 6, 0xff2e1f1b.toInt())

    // Books on shelf
    for (i in BOOKS.indices) {
      val b = BOOKS[i]
      rect(b[0] - 1, b[1] - 1, b[2] + 2, b[3] + 1, C_INK)
      rect(b[0], b[1], b[2], b[3], b[4])
      rect(b[0], b[1] + 2, b[2], 2, b[5])
    }

    // Mini shelf vine
    rect(272, 43, 10, 9, 0xff3f6e4b.toInt())
    rect(273, 45, 8, 7, 0xff6e4736.toInt())
    rect(270, 41, 4, 4, 0xff4f9d69.toInt())
    rect(276, 39, 5, 5, 0xff4f9d69.toInt())
    rect(281, 43, 3, 8, 0xff4f9d69.toInt())
    rect(277, 40, 2, 2, 0xff8fd18b.toInt())
    rect(282, 46, 2, 2, 0xff8fd18b.toInt())

    // Boombox
    val bx = 208
    val by = 33
    val bw = 56
    val bh = 19
    val boomActive = sStage != "rain-off"
    val eqPal = EQ_PALETTES[eqPaletteIndex % EQ_PALETTES.size]
    rect(bx - 1, by - 1, bw + 2, bh + 1, C_INK)
    rect(bx, by, bw, bh, 0xff322638.toInt())
    rect(bx, by, bw, 2, 0xff54405c.toInt())
    rect(bx + 3, by + 4, 12, 12, 0xff19131a.toInt())
    rect(bx + bw - 15, by + 4, 12, 12, 0xff19131a.toInt())
    var gy = 5
    while (gy <= 14) {
      rect(bx + 5, by + gy, 8, 1, 0xff403147.toInt())
      rect(bx + bw - 13, by + gy, 8, 1, 0xff403147.toInt())
      gy += 3
    }
    rect(bx + 17, by + 4, 22, 8, 0xff19131a.toInt())
    rect(bx + 18, by + 5, 20, 6, if (boomActive) eqPal[0] else 0xff5e5466.toInt())
    val reelPhase = if (boomActive && !calm) (floor((t * 10f).toDouble()).toInt() and 1) else 0
    rect(bx + 21, by + 6, 4, 4, 0xff19131a.toInt())
    rect(bx + 31, by + 6, 4, 4, 0xff19131a.toInt())
    if (reelPhase == 0) {
      rect(bx + 22, by + 6, 2, 1, C_CREAM)
      rect(bx + 32, by + 9, 2, 1, C_CREAM)
    } else {
      rect(bx + 21, by + 7, 1, 2, C_CREAM)
      rect(bx + 34, by + 7, 1, 2, C_CREAM)
    }
    rect(bx + 17, by + 13, 22, 4, 0xff19131a.toInt())
    for (i in 0 until 4) {
      val barH = when {
        !boomActive -> 1
        calm -> if (i % 2 == 0) 3 else 2
        else -> 1 + ((sin(t * (7f + i * 1.9f) + i * 1.3f) * 0.5f + 0.5f) * 3.4f).toInt()
      }
      rect(bx + 19 + i * 5, by + 17 - barH, 3, barH, eqPal[i % 4])
    }

    // Corkboard (clear of lamp shade)
    val cx = 158
    val cy = 68
    val cw = 64
    val ch = 38
    rect(cx - 1, cy - 1, cw + 2, ch + 2, C_INK)
    rect(cx, cy, cw, ch, 0xff593b2e.toInt())
    rect(cx + 2, cy + 2, cw - 4, ch - 4, 0xff8a5c44.toInt())
    var sy = cy + 4
    while (sy < cy + ch - 4) {
      var sx = cx + 5 + (sy and 1) * 3
      while (sx < cx + cw - 5) {
        rect(sx, sy, 2, 1, 0xff704935.toInt())
        sx += 9
      }
      sy += 5
    }
    val noteCount = min(6, sStickyNotes)
    for (i in 0 until noteCount) {
      val nx = cx + NOTE_DX[i]
      val ny = cy + NOTE_DY[i]
      rect(nx + 1, ny + 1, 13, 12, argb(0.35f, 0x140e18))
      rect(nx, ny, 13, 12, NOTE_COLORS[i % NOTE_COLORS.size])
      rect(nx + 5, ny + 1, 2, 2, 0xffe8834a.toInt())
      rect(nx + 2, ny + 5, 8, 1, 0xff5e4a44.toInt())
      rect(nx + 2, ny + 8, 6, 1, 0xff5e4a44.toInt())
      if (i % 2 == 0) rect(nx + 2, ny + 10, 4, 1, 0xff5e4a44.toInt())
    }

    // Brass architect desk lamp
    line(276, 148, 284, 114, C_INK, 4)
    line(276, 148, 284, 114, 0xffa87643.toInt(), 2)
    line(284, 114, 252, 82, C_INK, 4)
    line(284, 114, 252, 82, C_AMBER, 2)
    rect(265, 145, 22, 6, C_INK)
    rect(266, 146, 20, 4, 0xff8a5c44.toInt())
    rect(268, 146, 16, 1, C_AMBER)
    rect(228, 80, 26, 13, C_INK)
    rect(230, 82, 22, 9, 0xff3e5c76.toInt())
    rect(232, 82, 18, 2, 0xff5e82a3.toInt())
    rect(232, 91, 18, 3, if (sLampOn) C_GOLD else 0xff5e5466.toInt())
    if (sLampOn) rect(237, 91, 8, 2, Color.WHITE)
  }

  private fun drawWindow(t: Float, calm: Boolean) {
    val wx = 12
    val wy = 32
    val ww = 136
    val wh = 94
    rect(wx - 4, wy - 3, ww + 8, wh + 10, 0xff19131a.toInt())
    rect(wx - 3, wy - 2, ww + 6, wh + 4, 0xff3d2822.toInt())
    rect(wx - 2, wy - 1, ww + 4, 2, 0xff54372d.toInt())

    val skyBands = when (sStage) {
      "golden-sunrise" -> SKY_SUNRISE
      "starry-predawn" -> SKY_STARRY
      "clearing-moon" -> SKY_MOON
      "late-vigil" -> SKY_VIGIL
      else -> SKY_RAIN
    }
    val bandH = (wh + skyBands.size - 1) / skyBands.size
    for (i in skyBands.indices) {
      val by = wy + i * bandH
      rect(wx, by, ww, min(bandH, wy + wh - by), skyBands[i])
    }

    if (sStage == "clearing-moon" || sStage == "starry-predawn") {
      for (i in STARS_X.indices) {
        if (sStage == "clearing-moon" && i % 2 == 1) continue
        val blink = if (calm) 1f else 0.45f + 0.55f * abs(sin(t * 2.1f + i * 1.3f))
        rect(STARS_X[i], STARS_Y[i], if (i % 5 == 0) 2 else 1, 1, if (blink > 0.72f) C_CREAM else C_BLUE)
        if (sStage == "starry-predawn" && i % 5 == 0 && blink > 0.85f) {
          drawPixelIcon(ICON_STAR, STARS_X[i] - 2, STARS_Y[i] - 2, C_GOLD, 0)
        }
      }
      circle(118, 48, 8, C_CREAM)
      circle(121, 46, 7, skyBands[0])
    }

    if (sStage == "starry-predawn" && shootingStarTimer > 0f) {
      val frac = 1f - shootingStarTimer / 0.85f
      val sx = (shootingStarX + frac * 68f).roundToInt()
      val sy = (shootingStarY + frac * 26f).roundToInt()
      line(sx - 16, sy - 6, sx, sy, C_BLUE, 1)
      line(sx - 8, sy - 3, sx, sy, C_GOLD, 1)
      rect(sx, sy, 2, 2, Color.WHITE)
    }

    if (sStage == "golden-sunrise") {
      circle(84, 108, 22, argb(0.22f, 0xffdf9e))
      circle(84, 108, 15, C_AMBER)
      circle(84, 108, 11, C_GOLD)
    }

    if (sStage != "starry-predawn") {
      val drift = if (calm) 0 else ((t * 3f).toInt() % 16)
      val cc = if (sStage == "golden-sunrise") argb(0.45f, 0xffccad) else argb(0.65f, 0x2a3458)
      rect(wx + 8 + (drift shr 1), wy + 12, 30, 5, cc)
      rect(wx + 14 + (drift shr 1), wy + 9, 18, 4, cc)
      rect(wx + 76 - (drift shr 2), wy + 16, 36, 5, cc)
      rect(wx + 84 - (drift shr 2), wy + 13, 20, 4, cc)
    }

    val sil = when (sStage) {
      "golden-sunrise" -> 0xff4e415e.toInt()
      "starry-predawn" -> 0xff11162c.toInt()
      else -> 0xff0e1326.toInt()
    }
    val roof = if (sStage == "golden-sunrise") 0xff9b6b76.toInt() else 0xff252f54.toInt()
    for (i in BLDG_X.indices) {
      val bx = BLDG_X[i]
      val bw = BLDG_W[i]
      val bh = BLDG_H[i]
      val by = wy + wh - bh
      rect(bx, by, bw, bh, sil)
      rect(bx, by, bw, 1, roof)
      var ry = by + 4
      while (ry < wy + wh - 5) {
        var rx = bx + 3
        while (rx < bx + bw - 4) {
          val hsh = (rx * 13 + ry * 7 + i * 23) and 7
          if (hsh < 3) {
            val wc = when {
              sStage == "golden-sunrise" -> argb(0.4f, 0xffdf9e)
              hsh == 0 -> C_AMBER
              hsh == 1 -> 0xffe8834a.toInt()
              else -> C_BLUE
            }
            rect(rx, ry, 2, 2, wc)
          }
          rx += 5
        }
        ry += 6
      }
    }

    if (sStage != "starry-predawn" && sStage != "golden-sunrise") {
      val count = when (sStage) {
        "clearing-moon" -> 12
        "late-vigil" -> 16
        else -> 34
      }
      val rc = if (sStage == "clearing-moon") argb(0.28f, 0x9bb8ff) else argb(0.46f, 0x9bb8ff)
      for (i in 0 until count) {
        val rx = rainX[i].roundToInt()
        val ry = rainY[i].roundToInt()
        if (rx in wx until (wx + ww) && ry in wy until (wy + wh)) {
          for (k in 0 until rainLen[i]) {
            val px = rx - (k * 0.35f).toInt()
            val py = ry + k
            if (px in wx until (wx + ww) && py in wy until (wy + wh)) {
              rect(px, py, 1, 1, rc)
            }
          }
        }
      }
    }

    if (sStage != "golden-sunrise") {
      for (i in 0 until 8) {
        val wob = if (calm) 0 else (sin(t * 2f + dropWiggle[i]) * 0.8f).roundToInt()
        val dx = (dropX[i].roundToInt() + wob).coerceIn(wx + 2, wx + ww - 3)
        val dy = dropY[i].roundToInt().coerceIn(wy + 2, wy + wh - 4)
        rect(dx, max(wy + 1, dy - dropLen[i] - 2), 1, dropLen[i] + 2, argb(0.28f, 0x9bb8ff))
        rect(dx, dy, 2, 2, argb(0.72f, 0xd6e4ff))
        rect(dx, dy, 1, 1, C_CREAM)
      }
    }

    // ~20%-opacity warm amber interior window reflection
    if (sLampOn && sStage != "golden-sunrise") {
      rect(102, 74, 16, 16, argb(0.2f, 0xf4b860))
      rect(96, 90, 28, 32, argb(0.2f, 0xf4b860))
      rect(126, 62, 16, 8, argb(0.2f, 0xf4b860))
      rect(128, 70, 12, 14, argb(0.2f, 0xffdf9e))
    }

    if (sStage == "golden-sunrise") {
      val bx = (48f + sin(butterflyPhase) * 20f).roundToInt()
      val by = (84f + sin(butterflyPhase * 2f) * 7f).roundToInt()
      val wing = if ((floor((t * 8f).toDouble()).toInt() and 1) == 0) ICON_BUTTERFLY_0 else ICON_BUTTERFLY_1
      drawPixelIcon(wing, bx, by, C_GOLD, 0xff6e4736.toInt())
    }

    // Muntin crossbars + translucent gleams + walnut windowsill
    rect(wx + 66, wy, 4, wh, 0xff3d2822.toInt())
    rect(wx, wy + 46, ww, 4, 0xff3d2822.toInt())
    rect(wx + 67, wy, 1, wh, 0xff54372d.toInt())
    rect(wx, wy + 47, ww, 1, 0xff54372d.toInt())
    line(wx + 8, wy + 18, wx + 22, wy + 4, argb(0.12f, 0xf6ead7), 1)
    line(wx + 80, wy + 24, wx + 98, wy + 6, argb(0.12f, 0xf6ead7), 1)

    rect(wx - 6, wy + wh, ww + 12, 6, 0xff5c3b2f.toInt())
    rect(wx - 6, wy + wh, ww + 12, 1, 0xff8a5c44.toInt())
    rect(wx - 4, wy + wh + 6, ww + 8, 2, 0xff2b1b17.toInt())
  }

  private fun drawDitheredLampCone(t: Float, calm: Boolean) {
    if (!sLampOn) return
    val warmMult = if (sStage == "late-vigil") 0.72f else 1.0f
    val flicker = if (calm) 1.0f else 0.96f + 0.04f * sin(t * 5.2f)
    lampConePaint.alpha = (warmMult * flicker * 255f).roundToInt().coerceIn(0, 255)
    bufCanvas.drawBitmap(lampConeBitmap, 0f, 0f, lampConePaint)
  }

  private fun drawDeskAndProps(t: Float, calm: Boolean) {
    rect(0, DESK_Y - 1, W, 54, 0xff2b1b17.toInt())
    rect(0, DESK_Y, W, 12, 0xff5c3b2f.toInt())
    rect(0, DESK_Y, W, 2, 0xff8a5c44.toInt())
    rect(10, DESK_Y + 5, 48, 1, 0xff4a2e25.toInt())
    rect(88, DESK_Y + 8, 62, 1, 0xff4a2e25.toInt())
    rect(190, DESK_Y + 4, 54, 1, 0xff4a2e25.toInt())
    rect(256, DESK_Y + 8, 40, 1, 0xff4a2e25.toInt())
    rect(0, DESK_Y + 12, W, 6, 0xff3d2822.toInt())
    rect(0, DESK_Y + 18, W, 36, 0xff1f1414.toInt())
    rect(14, DESK_Y + 23, 86, 22, 0xff2b1b17.toInt())
    rect(204, DESK_Y + 23, 84, 22, 0xff2b1b17.toInt())
    rect(48, DESK_Y + 32, 18, 3, 0xff6e4736.toInt())
    rect(237, DESK_Y + 32, 18, 3, 0xff6e4736.toInt())

    // Plant (5 stages)
    val px = 32
    val py = 152
    val pop = if (plantPopTimer > 0f && !calm) -(sin((plantPopTimer / 0.8f) * PI.toFloat()) * 3f).roundToInt() else 0
    rect(px - 10, py - 14, 20, 14, C_INK)
    rect(px - 11, py - 17, 22, 4, C_INK)
    rect(px - 9, py - 13, 18, 12, 0xffb85c3e.toInt())
    rect(px - 10, py - 16, 20, 3, 0xffd97a54.toInt())
    rect(px - 8, py - 16, 16, 2, 0xff3b2720.toInt())
    if (sPlantStage >= 1) {
      rect(px - 1, py - 24 + pop, 2, 8, 0xff4f9d69.toInt())
      rect(px - 5, py - 26 + pop, 4, 3, 0xff4f9d69.toInt())
      rect(px + 1, py - 25 + pop, 4, 3, 0xff4f9d69.toInt())
      rect(px - 4, py - 26 + pop, 2, 1, 0xff8fd18b.toInt())
      rect(px + 2, py - 25 + pop, 2, 1, 0xff8fd18b.toInt())
    }
    if (sPlantStage >= 2) {
      rect(px - 6, py - 30 + pop, 2, 14, 0xff4f9d69.toInt())
      rect(px + 4, py - 29 + pop, 2, 13, 0xff4f9d69.toInt())
      rect(px - 11, py - 31 + pop, 6, 4, 0xff4f9d69.toInt())
      rect(px + 5, py - 31 + pop, 6, 4, 0xff4f9d69.toInt())
      rect(px - 10, py - 31 + pop, 3, 2, 0xff8fd18b.toInt())
      rect(px + 6, py - 31 + pop, 3, 2, 0xff8fd18b.toInt())
    }
    if (sPlantStage >= 3) {
      rect(px - 13, py - 16 + pop, 3, 12, 0xff3b7d53.toInt())
      rect(px - 16, py - 8 + pop, 4, 4, 0xff3b7d53.toInt())
      rect(px + 10, py - 16 + pop, 3, 10, 0xff3b7d53.toInt())
      rect(px + 12, py - 9 + pop, 4, 3, 0xff3b7d53.toInt())
      rect(px - 15, py - 7 + pop, 2, 2, 0xff8fd18b.toInt())
      rect(px + 13, py - 8 + pop, 2, 1, 0xff8fd18b.toInt())
    }
    if (sPlantStage >= 4) {
      circle(px, py - 33 + pop, 4, C_AMBER)
      circle(px, py - 33 + pop, 2, C_GOLD)
      rect(px, py - 34 + pop, 1, 1, Color.WHITE)
    }

    // Candle (timeUsed)
    val kx = 58
    val ky = 152
    val jarH = 14
    val waxH = max(2, (10f * sCandleLevel).roundToInt())
    rect(kx - 5, ky - jarH, 10, jarH, argb(0.22f, 0x9bb8ff))
    rect(kx - 6, ky - 1, 12, 2, C_INK)
    rect(kx - 6, ky - jarH, 1, jarH, C_INK)
    rect(kx + 5, ky - jarH, 1, jarH, C_INK)
    rect(kx - 4, ky - waxH - 1, 8, waxH, 0xffe8a84a.toInt())
    rect(kx - 3, ky - waxH - 1, 6, 2, C_GOLD)
    val flick = if (calm) 0 else (floor((t * 7f).toDouble()).toInt() and 1)
    val flameY = ky - waxH - 4
    circle(kx, flameY, 7, argb(0.18f, 0xf4b860))
    rect(kx - 1 + flick, flameY - 2, 2, 4, 0xffe8834a.toInt())
    rect(kx, flameY - 1, 1, 2, C_GOLD)

    // Crumpled paper balls when behind pace
    if (sBehindPace) {
      rect(198, 151, 5, 4, 0xffd9c5a9.toInt())
      rect(205, 152, 4, 3, 0xffd9c5a9.toInt())
      rect(199, 151, 2, 2, C_CREAM)
      rect(206, 152, 2, 1, C_CREAM)
    }

    // Study Partner (scale 2)
    val partnerSprite = when {
      sStage == "rain-off" -> if ((floor((t * 1.1f).toDouble()).toInt() and 1) == 0) PARTNER_IDLE_DARK0 else PARTNER_IDLE_DARK1
      sStage == "golden-sunrise" -> if ((floor((t * 0.45f).toDouble()).toInt() and 1) == 0) PARTNER_STRETCH_VICTORY else PARTNER_MORNING_TEA
      sipTeaTimer > 0f || wakeTimer > 0f -> PARTNER_SIP_TEA
      pageTurnTimer > 0f -> PARTNER_PAGE_TURN
      sStage == "late-vigil" -> PARTNER_LATE_VIGIL
      else -> if ((floor((t * 2.8f).toDouble()).toInt() and 1) == 0) PARTNER_WRITE0 else PARTNER_WRITE1
    }
    drawSprite(partnerSprite, 108, 160, 2)

    // Headphone stand
    val hsx = 136
    rect(hsx - 4, 151, 8, 2, C_INK)
    rect(hsx - 1, 136, 2, 15, C_INK)
    if (sStage == "golden-sunrise") {
      rect(hsx - 5, 134, 10, 3, 0xff47364f.toInt())
      rect(hsx - 6, 137, 3, 6, 0xff47364f.toInt())
      rect(hsx + 3, 137, 3, 6, 0xff47364f.toInt())
      rect(hsx - 4, 134, 8, 1, 0xff876c91.toInt())
    }

    // Notebook
    val nbx = 144
    val nby = 149
    if (sStage == "rain-off" || sStage == "golden-sunrise") {
      rect(nbx, nby, 34, 9, C_INK)
      rect(nbx + 1, nby + 1, 32, 7, 0xff5c3b2f.toInt())
      rect(nbx + 3, nby + 6, 29, 2, C_CREAM)
      rect(nbx + 25, nby + 1, 2, 7, C_AMBER)
    } else {
      rect(nbx - 2, nby - 1, 40, 10, C_INK)
      rect(nbx, nby, 17, 8, C_CREAM)
      rect(nbx + 19, nby, 17, 8, C_CREAM)
      rect(nbx + 17, nby, 2, 8, 0xffd9c5a9.toInt())
      rect(nbx + 2, nby + 2, 12, 1, 0xff5e5466.toInt())
      rect(nbx + 2, nby + 4, 10, 1, 0xff5e5466.toInt())
      rect(nbx + 21, nby + 2, 11, 1, 0xff5e5466.toInt())
      rect(nbx + 21, nby + 4, 8, 1, 0xff5e5466.toInt())
    }

    // Stacked pages
    if (sStackedPages > 0) {
      val sx = 184
      for (i in 0 until sStackedPages) {
        val pyRow = 154 - i * 2
        rect(sx - 1, pyRow, 22, 3, C_INK)
        rect(sx, pyRow, 20, 2, if (i % 2 == 0) C_CREAM else 0xffe5d5bc.toInt())
        if (i % 2 == 0) rect(sx + 20, pyRow, 2, 2, TAB_COLORS[i % TAB_COLORS.size])
      }
    }

    // Steaming mug
    val mx = 212
    val my = 153
    rect(mx - 5, my - 11, 10, 11, C_INK)
    rect(mx + 5, my - 9, 3, 6, C_INK)
    rect(mx - 4, my - 10, 8, 9, C_CREAM)
    rect(mx - 4, my - 6, 8, 2, 0xff4f9d69.toInt())
    rect(mx - 3, my - 10, 6, 1, 0xff8f5b3c.toInt())
    for (i in 0 until 10) {
      if (!steamActive[i]) continue
      val a = 1f - steamAge[i] / steamMaxAge[i]
      if (a <= 0.12f) continue
      rect(steamX[i].roundToInt(), steamY[i].roundToInt(), 2, 2, argb(a * 0.58f, 0xf6ead7))
    }

    // Mochi (scale 2)
    val catSprite = when {
      sStage == "rain-off" -> if ((floor((t * 1.1f).toDouble()).toInt() and 1) == 0) MOCHI_SLEEP_NOTEBOOK0 else MOCHI_SLEEP_NOTEBOOK1
      petTimer > 0f -> MOCHI_HAPPY_PET
      sStage == "golden-sunrise" -> MOCHI_SILL_SUNBATHE
      catAction == "wakeStretch" -> MOCHI_WAKE_STRETCH
      catAction == "windowWatch" -> MOCHI_WINDOW_WATCH
      catAction == "pawBoop" -> MOCHI_PAW_BOOP
      catAction == "elbowNudge" || sStage == "late-vigil" -> MOCHI_ELBOW_NUDGE
      else -> if ((floor((t * 1.8f).toDouble()).toInt() and 1) == 0) MOCHI_LOAF0 else MOCHI_LOAF1
    }
    val perkY = if (catEarPerkTimer > 0f && !calm && (floor((t * 12f).toDouble()).toInt() and 1) == 0) -1 else 0
    drawSprite(catSprite, mochiPosX, mochiPosY + perkY, 2)

    if (sStage == "rain-off") {
      val bob = if (calm) 0 else (sin(t * 2.1f) * 2f).roundToInt()
      drawPixelText("z", mochiPosX + 12, mochiPosY - 26 + bob, C_BLUE, ALIGN_LEFT, C_INK)
      drawPixelText("Z", mochiPosX + 18, mochiPosY - 34 - bob, C_CREAM, ALIGN_LEFT, C_INK)
    }
  }

  private fun drawLightingAndFx(t: Float, calm: Boolean) {
    if (sStage == "golden-sunrise") {
      for (i in 0 until 4) {
        val startX = 28 + i * 32
        val beamColor = if (i % 2 == 0) argb(0.13f, 0xffdf9e) else argb(0.09f, 0xff9e7d)
        var y = 34
        while (y < 176) {
          val shift = ((y - 34) * 0.95f).roundToInt()
          rect(startX + shift, y, 16, 2, beamColor)
          y += 2
        }
      }
    }

    if (sLampOn || sStage == "golden-sunrise") {
      val dustBase = if (sStage == "golden-sunrise") argb(0.72f, 0xffdf9e) else argb(0.68f, 0xf4b860)
      for (i in 0 until 16) {
        val blink = if (calm) 0.8f else 0.45f + 0.55f * sin(t * 2.4f + dustPhase[i])
        if (blink > 0.35f) rect(dustX[i].roundToInt(), dustY[i].roundToInt(), 1, 1, dustBase)
      }
    }

    if (lampFlashTimer > 0f && !calm) {
      rect(0, 0, W, H, argb((lampFlashTimer / 0.7f) * 0.28f, 0xffdf9e))
    }

    for (i in 0 until 52) {
      if (!ptActive[i]) continue
      val a = (1f - ptLife[i] / ptMaxLife[i]).coerceIn(0f, 1f)
      val c = argb(a, ptColor[i])
      val sh = argb(a, 0x140e18)
      when (ptKind[i]) {
        1 -> drawPixelIcon(ICON_MUSIC_NOTE, ptX[i].roundToInt(), ptY[i].roundToInt(), c, sh)
        2 -> drawPixelIcon(ICON_HEART, ptX[i].roundToInt(), ptY[i].roundToInt(), c, sh)
        else -> rect(ptX[i].roundToInt(), ptY[i].roundToInt(), 2, 2, c)
      }
    }

    for (i in 0 until 6) {
      if (!popActive[i]) continue
      val a = ((1f - popLife[i] / popMaxLife[i]) * 1.35f).coerceIn(0f, 1f)
      val px = popX[i].roundToInt().coerceIn(38, W - 38)
      val py = popY[i].roundToInt().coerceIn(34, H - 18)
      val tw = measurePixelText(popText[i])
      rect(px - tw / 2 - 3, py - 2, tw + 6, 9, argb(a * 0.86f, 0x19131a))
      drawPixelText(popText[i], px, py, argb(a, popColor[i]), ALIGN_CENTER, argb(a, 0x140e18))
    }
  }

  private fun drawCassetteHud(t: Float, calm: Boolean) {
    val x = 6
    val y = 2
    val w = W - 12
    val h = 26
    rect(x - 1, y - 1, w + 2, h + 2, C_INK)
    rect(x, y, w, h, 0xff19131a.toInt())
    rect(x, y, w, 1, C_AMBER)
    rect(x, y + h - 1, w, 1, C_AMBER)
    rect(x, y, 1, h, C_AMBER)
    rect(x + w - 1, y, 1, h, C_AMBER)

    rect(x + 2, y + 2, w - 4, 11, 0xff2b2029.toInt())
    drawSprite(HUD_CAT_ICON, x + 10, y + 12, 1)
    drawPixelText("[LO-FI] STUDY", x + 19, y + 5, C_CREAM, ALIGN_LEFT, C_INK)

    val spin = if (sStage != "rain-off" && !calm) (floor((t * 8f).toDouble()).toInt() and 1) else 0
    for (rx in REEL_XS) {
      rect(rx, y + 4, 7, 7, C_INK)
      rect(rx + 1, y + 5, 5, 5, C_AMBER)
      rect(rx + 2, y + 6, 3, 3, 0xff19131a.toInt())
      if (spin == 0) {
        rect(rx + 3, y + 5, 1, 1, C_CREAM)
        rect(rx + 3, y + 9, 1, 1, C_CREAM)
      } else {
        rect(rx + 1, y + 7, 1, 1, C_CREAM)
        rect(rx + 5, y + 7, 1, 1, C_CREAM)
      }
    }

    val pct = (sProgress * 100f).roundToInt()
    if (sTotal != cachedCountTotal || sDoneCount != cachedCountDone || pct != cachedCountPct) {
      cachedCountTotal = sTotal
      cachedCountDone = sDoneCount
      cachedCountPct = pct
      cachedCountLabel = if (sTotal > 0) "PAGES: $sDoneCount/$sTotal" else "$pct%"
    }
    val countLabel = cachedCountLabel
    val countW = measurePixelText(countLabel)
    drawPixelText(countLabel, x + w - 6, y + 5, C_GOLD, ALIGN_RIGHT, C_INK)

    val barW = 54
    val barX = x + w - countW - barW - 14
    if (barX > x + 152) {
      rect(barX, y + 6, barW, 4, C_INK)
      rect(barX + 1, y + 7, barW - 2, 2, 0xff3d2822.toInt())
      val fillW = ((barW - 2) * progressVis.coerceIn(0f, 1f)).roundToInt()
      rect(barX + 1, y + 7, fillW, 2, if (sStage == "golden-sunrise") 0xff8fd18b.toInt() else C_AMBER)
    }

    rect(x + 2, y + 14, w - 4, 10, 0xff1e1620.toInt())
    val wc = when {
      sStage == "golden-sunrise" -> C_GOLD
      sBehindPace || sStage == "late-vigil" -> C_PEACH
      else -> 0xffd9c5a9.toInt()
    }
    drawPixelText(sWhisper, W / 2, y + 16, wc, ALIGN_CENTER, C_INK)
  }

  private fun drawSprite(rows: Array<String>, centerX: Int, bottomY: Int, scale: Int) {
    val h = rows.size
    val w = rows[0].length
    val x0 = centerX - (w * scale) / 2
    val y0 = bottomY - h * scale
    for (row in 0 until h) {
      val line = rows[row]
      for (col in 0 until w) {
        val ch = line[col]
        if (ch == '.') continue
        val color = spriteColor(ch)
        if (color != 0) rect(x0 + col * scale, y0 + row * scale, scale, scale, color)
      }
    }
  }

  private fun drawPixelIcon(icon: Array<String>, x: Int, y: Int, color: Int, shadowColor: Int) {
    if (shadowColor != 0) {
      for (r in icon.indices) {
        val line = icon[r]
        for (c in line.indices) {
          if (line[c] == '#') rect(x + c + 1, y + r + 1, 1, 1, shadowColor)
        }
      }
    }
    for (r in icon.indices) {
      val line = icon[r]
      for (c in line.indices) {
        if (line[c] == '#') rect(x + c, y + r, 1, 1, color)
      }
    }
  }

  private fun glyphAdvance(ch: Char): Int = when (ch) {
    'i', 'l', '!', '.', ',', '\'', ':', '[', ']', ' ' -> 3
    else -> 5
  }

  private fun measurePixelText(text: String): Int {
    var w = 0
    for (i in text.indices) w += glyphAdvance(text[i])
    return max(0, w - 1)
  }

  private fun drawPixelText(text: String, x: Int, y: Int, color: Int, align: Int, shadowColor: Int) {
    val totalW = measurePixelText(text)
    val startX = when (align) {
      ALIGN_CENTER -> x - totalW / 2
      ALIGN_RIGHT -> x - totalW
      else -> x
    }
    if (shadowColor != 0) drawTextPass(text, startX + 1, y + 1, shadowColor)
    drawTextPass(text, startX, y, color)
  }

  private fun drawTextPass(text: String, startX: Int, baseY: Int, color: Int) {
    p.color = color
    var cx = startX
    for (i in text.indices) {
      val ch = text[i]
      val glyph = FONT_4X6[ch] ?: FONT_4X6[ch.uppercaseChar()] ?: FONT_4X6[' ']!!
      for (gy in glyph.indices) {
        val row = glyph[gy]
        for (gx in row.indices) {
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
    private const val DESK_Y = 148
    private const val ALIGN_LEFT = 0
    private const val ALIGN_CENTER = 1
    private const val ALIGN_RIGHT = 2

    private val C_INK = 0xff140e18.toInt()
    private val C_CREAM = 0xfff6ead7.toInt()
    private val C_AMBER = 0xfff4b860.toInt()
    private val C_GOLD = 0xffffdf9e.toInt()
    private val C_PEACH = 0xfff7c797.toInt()
    private val C_CORAL = 0xffff9e7d.toInt()
    private val C_BLUE = 0xff9bb8ff.toInt()

    private val DROP_COLS = intArrayOf(26, 44, 62, 74, 96, 114, 128, 139)
    private val REEL_XS = intArrayOf(130, 148)
    private val NOTE_DX = intArrayOf(5, 24, 43, 7, 26, 44)
    private val NOTE_DY = intArrayOf(5, 6, 5, 20, 21, 20)
    private val NOTE_COLORS = intArrayOf(
      0xffffdf9e.toInt(), 0xfff7c797.toInt(), 0xff9bb8ff.toInt(),
      0xff8fd18b.toInt(), 0xffff9e7d.toInt(), 0xfff6ead7.toInt()
    )
    private val TAB_COLORS = intArrayOf(0xfff4b860.toInt(), 0xffff9e7d.toInt(), 0xff8fd18b.toInt(), 0xff9bb8ff.toInt())
    private val FINALE_COLORS = intArrayOf(C_GOLD, C_AMBER, C_CORAL, C_CREAM)

    private val EQ_PALETTES = arrayOf(
      intArrayOf(0xfff4b860.toInt(), 0xffffdf9e.toInt(), 0xffe8834a.toInt(), 0xfff6ead7.toInt()),
      intArrayOf(0xff8fd18b.toInt(), 0xff4f9d69.toInt(), 0xffffdf9e.toInt(), 0xfff6ead7.toInt()),
      intArrayOf(0xff9bb8ff.toInt(), 0xffc5d6ff.toInt(), 0xfff4b860.toInt(), 0xfff6ead7.toInt()),
      intArrayOf(0xffff9e7d.toInt(), 0xffe8834a.toInt(), 0xfff4b860.toInt(), 0xffffdf9e.toInt())
    )

    private val SKY_SUNRISE = intArrayOf(0xff6d5a7b.toInt(), 0xff9b6b76.toInt(), 0xffd88a6d.toInt(), 0xfff4b860.toInt(), 0xffffdf9e.toInt())
    private val SKY_STARRY = intArrayOf(0xff080d1e.toInt(), 0xff101833.toInt(), 0xff1a2547.toInt(), 0xff2e2d4f.toInt(), 0xff5b4156.toInt())
    private val SKY_MOON = intArrayOf(0xff090e20.toInt(), 0xff121a35.toInt(), 0xff1b2646.toInt(), 0xff233252.toInt(), 0xff2b3d5c.toInt())
    private val SKY_VIGIL = intArrayOf(0xff070914.toInt(), 0xff0d1124.toInt(), 0xff151a34.toInt(), 0xff1c2240.toInt(), 0xff22294a.toInt())
    private val SKY_RAIN = intArrayOf(0xff0b1021.toInt(), 0xff11182e.toInt(), 0xff18213d.toInt(), 0xff202a4a.toInt(), 0xff263354.toInt())

    private val STARS_X = intArrayOf(24, 38, 54, 72, 88, 104, 122, 136, 30, 62, 96, 130, 44, 112, 82, 18)
    private val STARS_Y = intArrayOf(42, 52, 40, 48, 39, 46, 41, 54, 62, 60, 58, 66, 44, 56, 42, 50)

    private val BLDG_X = intArrayOf(12, 26, 42, 54, 72, 86, 102, 116, 134)
    private val BLDG_W = intArrayOf(16, 18, 14, 20, 16, 18, 16, 20, 14)
    private val BLDG_H = intArrayOf(30, 42, 24, 38, 28, 46, 34, 40, 26)

    private val BOOKS = arrayOf(
      intArrayOf(168, 36, 6, 16, 0xff8f4a4a.toInt(), 0xffc7746d.toInt()),
      intArrayOf(175, 39, 6, 13, 0xff3e5c76.toInt(), 0xff6a91b3.toInt()),
      intArrayOf(182, 34, 5, 18, 0xff4f7a58.toInt(), 0xff82b38c.toInt()),
      intArrayOf(188, 41, 7, 11, 0xffa87643.toInt(), 0xfff4b860.toInt())
    )

    private fun spriteColor(ch: Char): Int = when (ch) {
      'k' -> 0xff140e18.toInt()
      'K' -> 0xff241a28.toInt()
      'h' -> 0xff2f1f24.toInt()
      'H' -> 0xff5a3936.toInt()
      's' -> 0xfff2c6a0.toInt()
      'd' -> 0xffd49a76.toInt()
      'r' -> 0xffe88c8c.toInt()
      'w' -> 0xfff6ead7.toInt()
      'W' -> 0xffd9c5a9.toInt()
      'b' -> 0xff3e5c76.toInt()
      'B' -> 0xff5e82a3.toInt()
      'n' -> 0xff283b4d.toInt()
      'p' -> 0xff47364f.toInt()
      'P' -> 0xff876c91.toInt()
      'a' -> 0xfff4b860.toInt()
      'A' -> 0xffffdf9e.toInt()
      'o' -> 0xffe8834a.toInt()
      'O' -> 0xfff5a664.toInt()
      't' -> 0xffb8532a.toInt()
      'g' -> 0xff4f9d69.toInt()
      'G' -> 0xff8fd18b.toInt()
      'c' -> 0xff8f5b3c.toInt()
      'e' -> 0xffe89c9e.toInt()
      'y' -> 0xff2b212a.toInt()
      else -> 0
    }

    private val PARTNER_IDLE_DARK0 = arrayOf(
      "..........................",
      "........kkkkkkkk..........",
      "......kkhhhhhhhhkk........",
      ".....khHHhhhhhhhhhk.......",
      "....khHhhhhhHHHHhhhk......",
      "....khhhhhhsssshhhhk......",
      "...khhhkkkssddsshhhk......",
      "...khhkssyssssysshhk......",
      "...khhkssrsssssrskhk......",
      "...khhksdsssssssskhk......",
      "....khkssddssssskhk.......",
      ".....kkkssddddsskk........",
      "......kppPkkkkPppk........",
      ".....kppPbbBBbbPppk.......",
      ".....kbbbBBBBbbbbbk.......",
      "....kbbbBbbwbbwbnbbk......",
      "....kbbBbbbwbbwbnnbbk.....",
      "....kbbBbbbbbbbbnnbbk.....",
      "....kbbBbbbbbbbbnnbbk.....",
      "....kbbBbbbbbbbbnnbbk.....",
      "....kbbbBbbbbbbnnnbbk.....",
      "....kbbbbbbnbbbnnnbbk.....",
      "....kbbnnnnnnnnnnnbbk.....",
      ".....kbbnnnnnnnnnbbk......",
      ".....kbbssnnnnnnssbk......",
      ".....kKKssKKnnKKssKk......",
      ".....kKKKKKKKKKKKKKk......",
      "....kKKKKKKKKKKKKKKKk.....",
      "....kKKKkkkkkkkkkKKKk.....",
      ".....kkk.........kkk......"
    )

    private val PARTNER_IDLE_DARK1 = arrayOf(
      "..........................",
      "..........................",
      "........kkkkkkkk..........",
      "......kkhhhhhhhhkk........",
      ".....khHHhhhhhhhhhk.......",
      "....khHhhhhhHHHHhhhk......",
      "....khhhhhhsssshhhhk......",
      "...khhhkkkssddsshhhk......",
      "...khhkssyssssysshhk......",
      "...khhkssrsssssrskhk......",
      "...khhksdsssssssskhk......",
      "....khkssddssssskhk.......",
      ".....kkkssddddsskk........",
      "......kppPkkkkPppk........",
      ".....kppPbbBBbbPppk.......",
      ".....kbbbBBBBbbbbbk.......",
      "....kbbbBbbwbbwbnbbk......",
      "....kbbBbbbwbbwbnnbbk.....",
      "....kbbBbbbbbbbbnnbbk.....",
      "....kbbBbbbbbbbbnnbbk.....",
      "....kbbBbbbbbbbbnnbbk.....",
      "....kbbbBbbbbbbnnnbbk.....",
      "....kbbbbbbnbbbnnnbbk.....",
      "....kbbnnnnnnnnnnnbbk.....",
      ".....kbbnnnnnnnnnbbk......",
      ".....kbbssnnnnnnssbk......",
      ".....kKKssKKnnKKssKk......",
      ".....kKKKKKKKKKKKKKk......",
      "....kKKKKKKKKKKKKKKKk.....",
      "....kKKKkkkkkkkkkKKKk....."
    )

    private val PARTNER_WRITE0 = arrayOf(
      "..........................",
      "........kkPPPPPkk.........",
      "......kkpPppppppPkk.......",
      ".....kphhHHhhhhhhhpkk.....",
      "....kpphhHhhhHHHHhhppk....",
      "....kPphhhhhsssshhhPpk....",
      "...kpPphhhkssddsshhPppk...",
      "...kPPphkssyssyssskPppk...",
      "...kpPphkssrsssssrkpppk...",
      "....kpphkssdsssssskhpk....",
      ".....kkpkssddsssskkpk.....",
      "......kkPkssddddskkk......",
      "......kbbbBBBBbbbbk.......",
      ".....kbbbBBBBbbbbbbk......",
      ".....kbbBBbbwbbwnbbk......",
      "....kbbbBBbbwbbwnbbbk.....",
      "....kbbBBbbbbbbbnnnbbk....",
      "....kbbBBbbbbbbbbnnbbk....",
      "....kbbBbbbbbbbbnnnbbkk...",
      "....kbbBbbbbbbbbnnnnbsaak.",
      "....kbbnnnnnnnnnnnbbsscck.",
      "....kbbnnnnnnnnnnnbbsskkk.",
      ".....kbbnnnnnnnnnbbsskk...",
      ".....kbbnnnnnnnnbbkkk.....",
      ".....kKKnnnnnnnKKk........",
      ".....kKKKKKKKKKKKk........",
      "....kKKKKKKKKKKKKKk.......",
      "....kKKKKKKKKKKKKKk.......",
      "....kKKKkkkkkkkKKKk.......",
      ".....kkk.......kkk........"
    )

    private val PARTNER_WRITE1 = arrayOf(
      "..........................",
      "........kkPPPPPkk.........",
      "......kkpPppppppPkk.......",
      ".....kphhHHhhhhhhhpkk.....",
      "....kpphhHhhhHHHHhhppk....",
      "....kPphhhhhsssshhhPpk....",
      "...kpPphhhkssddsshhPppk...",
      "...kPPphkssyssyssskPppk...",
      "...kpPphkssrsssssrkpppk...",
      "....kpphkssdsssssskhpk....",
      ".....kkpkssddsssskkpk.....",
      "......kkPkssddddskkk......",
      "......kbbbBBBBbbbbk.......",
      ".....kbbbBBBBbbbbbbk......",
      ".....kbbBBbbwbbwnbbk......",
      "....kbbbBBbbwbbwnbbbk.....",
      "....kbbBBbbbbbbbnnnbbk....",
      "....kbbBBbbbbbbbbnnbbk....",
      "....kbbBbbbbbbbbnnnbbk....",
      "....kbbBbbbbbbbbnnbbssk...",
      "....kbbnnnnnnnnnnnbbssaak.",
      "....kbbnnnnnnnnnnnbbsscck.",
      ".....kbbnnnnnnnnnbbsskkk..",
      ".....kbbnnnnnnnnbbkkk.....",
      ".....kKKnnnnnnnKKk........",
      ".....kKKKKKKKKKKKk........",
      "....kKKKKKKKKKKKKKk.......",
      "....kKKKKKKKKKKKKKk.......",
      "....kKKKkkkkkkkKKKk.......",
      ".....kkk.......kkk........"
    )

    private val PARTNER_PAGE_TURN = arrayOf(
      "........kkPPPPPkk.........",
      "......kkpPppppppPkk.......",
      ".....kphhHHhhhhhhhpkk.....",
      "....kpphhHhhhHHHHhhppk....",
      "....kPphhhhhsssshhhPpk....",
      "...kpPphhhkssddsshhPppk...",
      "...kPPphkssyssyssskPppk...",
      "...kpPphkssrsssssrkpppk...",
      "....kpphkssdsssssskhpk....",
      ".....kkpkssddsssskkpk.....",
      "......kkPkssddddskkk..kkk.",
      "......kbbbBBBBbbbbk.kkwwwk",
      ".....kbbbBBBBbbbbbbkwWWwwk",
      "....kbbbBBbbbbbbnnbbkwwwwk",
      "...kbbbBBbbbbbbbnnbbkWWwk.",
      "...kbbBBbbbbbbbbnnbbsskk..",
      "..kbbBBbbbbbwbbbbnnbbk....",
      "..kbbBbbbbbbwbbbbnnbbk....",
      "..kbbBbbbbbbbbbbnnnbbk....",
      "...kbbnnnnnnnnnnnnbbk.....",
      "...kbbnnnnnnnnnnnnbbk.....",
      "....kbbnnnnnnnnnnbbk......",
      "....kbbnnnnnnnnnnbbk......",
      "....kbbssnnnnnnssbbk......",
      "....kKKssKKnnKKssKKk......",
      "....kKKKKKKKKKKKKKKk......",
      "...kKKKKKKKKKKKKKKKKk.....",
      "...kKKKKKKKKKKKKKKKKk.....",
      "...kKKKkkkkkkkkkkKKKk.....",
      "....kkk..........kkk......"
    )

    private val PARTNER_SIP_TEA = arrayOf(
      "........kkPPPPPkk.........",
      "......kkpPppppppPkk.......",
      ".....kphhHHhhhhhhhpkk.....",
      "....kpphhHhhhHHHHhhppk....",
      "....kPphhhhhsssshhhPpk....",
      "...kpPphhhkssddsshhPppk...",
      "...kPPphkssyssyssskPppk...",
      "...kpPphkssrsssssrkpppk...",
      "....kpphkssdsskkwwkkpk....",
      ".....kkpkssddkwwgwwkwk....",
      "......kkPkssdkwwGwwkwk....",
      "......kbbbBBBkWwwwWkkk....",
      ".....kbbbBBBBbkkkkkbbk....",
      "....kbbbBBbbbbbbssbbbk....",
      "...kbbbBBbbbbbbbssbbbk....",
      "...kbbBBbbbbbbbbnnbbbk....",
      "..kbbBBbbbbbwbbbbnnbbk....",
      "..kbbBbbbbbbwbbbbnnbbk....",
      "..kbbBbbbbbbbbbbnnnbbk....",
      "...kbbnnnnnnnnnnnnbbk.....",
      "...kbbnnnnnnnnnnnnbbk.....",
      "....kbbnnnnnnnnnnbbk......",
      "....kbbnnnnnnnnnnbbk......",
      "....kbbnnnnnnnnnnbbk......",
      "....kKKnnnnnnnnnnKKk......",
      "....kKKKKKKKKKKKKKKk......",
      "...kKKKKKKKKKKKKKKKKk.....",
      "...kKKKKKKKKKKKKKKKKk.....",
      "...kKKKkkkkkkkkkkKKKk.....",
      "....kkk..........kkk......"
    )

    private val PARTNER_LATE_VIGIL = arrayOf(
      "..........................",
      "..........................",
      "..........................",
      "........kkPPPPPkk.........",
      "......kkpPppppppPkk.......",
      ".....kphhHHhhhhhhhpkk.....",
      "....kpphhHhhhHHHHhhppk....",
      "....kPphhhhhsssshhhPpk....",
      "...kpPphhhkssddsshhPppk...",
      "...kPPphkssyssyssskPppk...",
      "...kpPphkssrsssssrkpppk...",
      "....kpphkssdsssssskhpk....",
      ".....kkpkssddssskkkpk.....",
      "......kkPkssdddssskk......",
      "......kbbbBBssBbbbbk......",
      ".....kbbbBBssBBbbbbbk.....",
      "....kbbbBBssbbbbnnbbk.....",
      "...kbbbBBssbbbbbnnbbbk....",
      "...kbbBBssbbbbbbnnnbbk....",
      "..kbbBBssbbbwbbbbnnbbbk...",
      "..kbbBssbbbbwbbbbnnnbbk...",
      "..kbbBssbbbbbbbbnnnnbbk...",
      "...kbbssnnnnnnnnnnbbbk....",
      "...kbbnnnnnnnnnnnnbbk.....",
      "....kbbnnnnnnnnnnbbk......",
      "....kKKnnnnnnnnnnKKk......",
      "....kKKKKKKKKKKKKKKk......",
      "...kKKKKKKKKKKKKKKKKk.....",
      "...kKKKkkkkkkkkkkKKKk.....",
      "....kkk..........kkk......"
    )

    private val PARTNER_STRETCH_VICTORY = arrayOf(
      "..kkk................kkk..",
      "..kssk..............kssk..",
      "..kBBk...kkkkkkkk...kBBk..",
      "...kBBkkkhhhhhhhhkkkBBk...",
      "...kBBkhHHhhhhhhhhhkBBk...",
      "....kBkhHhhhHHHHhhhkBk....",
      "....kBkhhhhsssshhhhkBk....",
      ".....kBkhhkssddsshhkBk....",
      ".....kBBkssyssyssskBBk....",
      "......kBBksrsssssrBBk.....",
      "......kBBBssdssyyBBBk.....",
      ".......kBBBsdsssBBBk......",
      "......kbbbBBBBbbbbk.......",
      ".....kbbbBBBBbbbbbbk......",
      ".....kbbbBBwbbwbnbbk......",
      ".....kbbBBbwbbwbnnbbk.....",
      ".....kbbBbbbbbbbnnbbk.....",
      ".....kbbBbbbbbbbnnbbk.....",
      ".....kbbBbbbbbbbnnbbk.....",
      ".....kbbBbbbbbbbbnnbbk....",
      ".....kbbbnnnnnnnnnbbk.....",
      ".....kbbbnnnnnnnnnbbk.....",
      "......kbbnnnnnnnnbbk......",
      "......kbbnnnnnnnnbbk......",
      "......kKKnnnnnnnnKKk......",
      "......kKKKKKKKKKKKKk......",
      ".....kKKKKKKKKKKKKKKk.....",
      ".....kKKKKKKKKKKKKKKk.....",
      ".....kKKKkkkkkkkkKKKk.....",
      "......kkk........kkk......"
    )

    private val PARTNER_MORNING_TEA = arrayOf(
      "..........................",
      "........kkkkkkkk..........",
      "......kkhhhhhhhhkk........",
      ".....khHHhhhhhhhhhk.......",
      "....khHhhhhhHHHHhhhk......",
      "....khhhhhhsssshhhhk......",
      "...khhhkkkssddsshhhk......",
      "...khhkssyssysssshhk......",
      "...khhkssrsssssrskhk......",
      "...khhksdssssyysskhk......",
      "....khkssddsskkwwkk.......",
      ".....kkkssddkwwgwwkwk.....",
      "......kbbbBBkwwGwwkwk.....",
      ".....kbbbBBBkWwwwWkkk.....",
      "....kbbbBBbbbkkkkkbbk.....",
      "...kbbbBBbbbbbbbssbbbk....",
      "...kbbBBbbbbbbbbssbbbk....",
      "..kbbBBbbbbbwbbbbnnbbk....",
      "..kbbBbbbbbbwbbbbnnbbk....",
      "..kbbBbbbbbbbbbbnnnbbk....",
      "...kbbnnnnnnnnnnnnbbk.....",
      "...kbbnnnnnnnnnnnnbbk.....",
      "....kbbnnnnnnnnnnbbk......",
      "....kbbnnnnnnnnnnbbk......",
      "....kKKnnnnnnnnnnKKk......",
      "....kKKKKKKKKKKKKKKk......",
      "...kKKKKKKKKKKKKKKKKk.....",
      "...kKKKKKKKKKKKKKKKKk.....",
      "...kKKKkkkkkkkkkkKKKk.....",
      "....kkk..........kkk......"
    )

    private val MOCHI_SLEEP_NOTEBOOK0 = arrayOf(
      "..................",
      "..................",
      "..................",
      "..................",
      ".....kk....kk.....",
      "....koek..keok....",
      "...kOOottttoOok...",
      "..kOoootooootOok..",
      "..kOoyooooooyOOk..",
      ".kOootooeoootoOok.",
      ".kOooOowwwwoOOook.",
      ".kOOootooooootOok.",
      "..kOwwwwwwwwwwOk..",
      "...kkkkkkkkkkkk...",
      ".................."
    )

    private val MOCHI_SLEEP_NOTEBOOK1 = arrayOf(
      "..................",
      "..................",
      "..................",
      ".....kk....kk.....",
      "....koek..keok....",
      "...kOOottttoOok...",
      "..kOoootooootOok..",
      "..kOoyooooooyOOk..",
      ".kOootooeoootoOok.",
      ".kOooOowwwwoOOook.",
      ".kOOootooooootOok.",
      ".kOwwwwwwwwwwwwOk.",
      "..kOWWWWWWWWWWOk..",
      "...kkkkkkkkkkkk...",
      ".................."
    )

    private val MOCHI_WAKE_STRETCH = arrayOf(
      "...........kk.kk..",
      "..........koekek..",
      "..........kOOoOk..",
      "....kkkk..koyeyk..",
      "...ktOOtk.kOowOk..",
      "..kOOttOOkkoOOok..",
      "..kOotOOoOoooook..",
      ".kkOOoOOoOotOook..",
      ".kOokOOoOoooOOok..",
      ".kOok.kkwwwwOOok..",
      ".kwwk..kwwk.kwwk..",
      "kwwk...kwwk..kwwk.",
      ".kk.....kk....kk..",
      "..................",
      ".................."
    )

    private val MOCHI_LOAF0 = arrayOf(
      "..................",
      "..................",
      "....kk...kk.......",
      "...koek.keok......",
      "...kOOtttOOk......",
      "..kOootooOook.....",
      "..kOoyooeyOok.kk..",
      "..kOowwwwwOokktok.",
      ".kOOotOOooOOoktok.",
      ".kOOoOOtOoOOokook.",
      ".kOOoootooOOoook..",
      ".kOowwOoOowwoook..",
      "..kOWWkOOOWWkOk...",
      "...kkkkkkkkkkk....",
      ".................."
    )

    private val MOCHI_LOAF1 = arrayOf(
      "..................",
      "..................",
      "....kk...kk.......",
      "...koek.keok......",
      "...kOOtttOOk...kk.",
      "..kOootooOook.ktok",
      "..kOoyooeyOokktok.",
      "..kOowwwwwOokook..",
      ".kOOotOOooOOoook..",
      ".kOOoOOtOoOOook...",
      ".kOOoootooOOook...",
      ".kOowwOoOowwoook..",
      "..kOWWkOOOWWkOk...",
      "...kkkkkkkkkkk....",
      ".................."
    )

    private val MOCHI_WINDOW_WATCH = arrayOf(
      "....kk..kk........",
      "...koekkeok.......",
      "...kOottOOk.......",
      "..kOootooOOk......",
      "..kOoyooOOOk......",
      "...kOoowOOok......",
      "...kOotOOook......",
      "..kOOoOOtoook.....",
      "..kOotOOooook.kk..",
      "..kOOoOOtoookktok.",
      "..kOOoOOooookook..",
      "...kwwOOoOOoook...",
      "...kwwkOOWWkkk....",
      "....kk..kkk.......",
      ".................."
    )

    private val MOCHI_PAW_BOOP = arrayOf(
      "...........kk.....",
      "....kk.kk.kwwk....",
      "...koekek.kOok....",
      "...kOOtOk.kOok....",
      "..kOyoeOkkook.....",
      "..kOowwOOook......",
      "..kOOtOOooook.....",
      "..kOOoOOtoook.....",
      "..kOotOOooook.kk..",
      "..kOOoOOtoookktok.",
      "..kOOoOOooookook..",
      "...kwwOOoOOoook...",
      "...kwwkOOWWkkk....",
      "....kk..kkk.......",
      ".................."
    )

    private val MOCHI_ELBOW_NUDGE = arrayOf(
      "..................",
      "..................",
      "...kk...kk........",
      "..koek.keok.......",
      "..kOOtttOOk.......",
      ".kOootooOook......",
      ".kOoyooeyOok..kk..",
      ".kOrwwwwrOok.ktok.",
      "kOOotOOooOOoktok..",
      "kOOoOOtOoOOokook..",
      "kOOoootooOOoook...",
      ".kOowwOoOowwook...",
      "..kOWWkOOOWWkk....",
      "...kkkkkkkkkk.....",
      ".................."
    )

    private val MOCHI_HAPPY_PET = arrayOf(
      "..................",
      "....kk...kk.......",
      "...koek.keok......",
      "...kOOtttOOk......",
      "..kOootooOook.....",
      "..kOooyoyOook.....",
      "..kOrwoewoOrk.kk..",
      "..kOowwwwwOokktok.",
      ".kOOotOOooOOoktok.",
      ".kOOoOOtOoOOokook.",
      ".kOOoootooOOoook..",
      ".kOowwOoOowwoook..",
      "..kOWWkOOOWWkOk...",
      "...kkkkkkkkkkk....",
      ".................."
    )

    private val MOCHI_SILL_SUNBATHE = arrayOf(
      "..................",
      "...........kk.....",
      "...kk..kk.kwwk....",
      "..koekkeok.kOok...",
      "..kOOttOOk.kOok...",
      ".kOoyoeOkkkook....",
      ".kOrwwrOOOook.....",
      ".kOOtOOooOOok.....",
      "kOOoOOtOoOOok.kk..",
      "kOOoootooOOokktok.",
      ".kOowwwwwOOokook..",
      "..kOWWWWWWWokkk...",
      "...kkkkkkkkkk.....",
      "..................",
      ".................."
    )

    private val HUD_CAT_ICON = arrayOf(
      ".kk.....kk.",
      "koekkkkkok.",
      "kpOOtttOOpk",
      "kpOoyeyOopk",
      "kOowwwwwOok",
      ".kOOOOOOOk.",
      "..kOOWWOk..",
      "...kkkkk...",
      "..........."
    )

    private val ICON_MUSIC_NOTE = arrayOf(
      "..###",
      "..#.#",
      "..#..",
      "###..",
      "###.."
    )

    private val ICON_HEART = arrayOf(
      ".#.#.",
      "#####",
      "#####",
      ".###.",
      "..#.."
    )

    private val ICON_STAR = arrayOf(
      "..#..",
      "..#..",
      "#####",
      "..#..",
      "..#.."
    )

    private val ICON_BUTTERFLY_0 = arrayOf(
      "##.##",
      "##.##",
      ".###.",
      "##.##",
      "#...#"
    )

    private val ICON_BUTTERFLY_1 = arrayOf(
      ".....",
      ".###.",
      ".###.",
      ".###.",
      "....."
    )

    private val FONT_4X6: Map<Char, Array<String>> = mapOf(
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
      '!' to arrayOf(".#..", ".#..", ".#..", "....", ".#..", "...."),
      '?' to arrayOf("###.", "...#", ".##.", "....", ".#..", "...."),
      '.' to arrayOf("....", "....", "....", "....", ".#..", "...."),
      ',' to arrayOf("....", "....", "....", "..#.", ".#..", "...."),
      '\'' to arrayOf(".#..", ".#..", "....", "....", "....", "...."),
      '-' to arrayOf("....", "....", "###.", "....", "....", "...."),
      '+' to arrayOf("....", ".#..", "###.", ".#..", "....", "...."),
      ':' to arrayOf("....", ".#..", "....", ".#..", "....", "...."),
      '%' to arrayOf("#..#", "..#.", ".#..", "#..#", "....", "...."),
      '[' to arrayOf("##..", "#...", "#...", "#...", "##..", "...."),
      ']' to arrayOf("##..", ".#..", ".#..", ".#..", "##..", "...."),
      '/' to arrayOf("...#", "..#.", "..#.", ".#..", "#...", "...."),
      '~' to arrayOf("....", ".#.#", "#.#.", "....", "....", "...."),
      ' ' to arrayOf("....", "....", "....", "....", "....", "....")
    )
  }
}
