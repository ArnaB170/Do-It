package expo.modules.doitwallpaper

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.RectF
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Native 60fps 16-bit pixel-art "Naruto vs Pain" renderer for the Android Live Wallpaper service.
 * Draws onto a reusable 300x200 software framebuffer and blits with nearest-neighbor filtering
 * (`isFilterBitmap = false`) so every sprite, speech bubble, and VFX particle stays razor-sharp.
 */
class PixelBattleRenderer {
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

  // State tracking across frames
  private var trackedTaskId: String? = null
  private var prevDoneCount = 0
  private var prevProgress = 0.0
  private var prevOutcome = "ongoing"

  private var mode = "exchange"
  private var modeTime = 0f
  private var modeDur = 2.6f
  private var exchangeCycle = 0
  private var elapsed = 0f

  private var narutoX = 86f
  private var narutoY = GROUND_Y.toFloat()
  private var painX = 214f
  private var painY = GROUND_Y.toFloat()
  private var narutoPose = "idle0"
  private var painPose = "idle0"

  private var narutoHpVis = 100f
  private var narutoTrailHp = 100f
  private var painHpVis = 100f
  private var painTrailHp = 100f

  private var hitstop = 0f
  private var shakeMag = 0f
  private var narutoFlash = 0f
  private var painFlash = 0f
  private var rasenganCharge = 0f
  private var rasenganX = 0f
  private var rasenganY = 0f
  private var clashX = 0f
  private var clashY = 0f
  private var clashTimer = 0f
  private var shockwaveX = 0f
  private var shockwaveY = 0f
  private var shockwaveProgress = 0f
  private var shockwavePurple = false
  private var koFlash = 0f
  private var koText = ""

  private data class Projectile(
    val kind: String,
    var x: Float,
    var y: Float,
    val vx: Float,
    val vy: Float,
    var life: Float,
    val maxLife: Float
  )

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

  private data class Afterimage(
    val side: String,
    val x: Float,
    val y: Float,
    val pose: String,
    var alpha: Float
  )

  private val projectiles = ArrayList<Projectile>(8)
  private val particles = ArrayList<Particle>(64)
  private val popups = ArrayList<Popup>(8)
  private val afterimages = ArrayList<Afterimage>(12)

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
    val outcome = when {
      d.finale -> "naruto-wins"
      timeUsed >= 1.0 -> "pain-wins"
      else -> "ongoing"
    }
    val narutoHp = when (outcome) {
      "naruto-wins" -> max(20, ((1.0 - timeUsed * 0.65) * 100.0).roundToInt())
      "pain-wins" -> 0
      else -> max(1, ((1.0 - timeUsed) * 100.0).roundToInt())
    }
    val painHp = when (outcome) {
      "naruto-wins" -> 0
      "pain-wins" -> max(15, ((1.0 - progress) * 100.0).roundToInt())
      else -> max(1, ((1.0 - progress) * 100.0).roundToInt())
    }
    val dominant = if (outcome == "naruto-wins") "naruto"
    else if (outcome == "pain-wins") "pain"
    else if (narutoHp >= painHp) "naruto"
    else "pain"

    if (trackedTaskId != taskId) {
      resetForTask(taskId, d, progress, outcome, narutoHp, painHp)
    } else {
      val completedStep = d.doneCount > prevDoneCount || progress > prevProgress + 0.001
      val undoneStep = d.doneCount < prevDoneCount || progress < prevProgress - 0.001
      val outcomeChanged = outcome != prevOutcome && outcome != "ongoing"

      if (calmMode) {
        if (completedStep || outcomeChanged) {
          painHpVis = painHp.toFloat()
          narutoHpVis = narutoHp.toFloat()
        }
        if (outcome != "ongoing") {
          mode = if (outcome == "naruto-wins") "naruto-victory-loop" else "pain-victory-loop"
          modeTime = 0f
        }
      } else if (completedStep) {
        if (outcome == "naruto-wins") {
          triggerFinalBlow("naruto-wins")
        } else {
          triggerStepHit(max(8, ((progress - prevProgress) * 100.0).roundToInt()))
        }
      } else if (undoneStep) {
        triggerUndoCounter()
      } else if (outcomeChanged) {
        triggerFinalBlow(outcome)
      }

      prevDoneCount = d.doneCount
      prevProgress = progress
      prevOutcome = outcome
    }

    if (!calmMode) {
      stepSimulation(rawDt.coerceIn(0f, 0.05f), narutoHp, painHp, outcome, dominant)
    } else {
      narutoHpVis = narutoHp.toFloat()
      narutoTrailHp = narutoHp.toFloat()
      painHpVis = painHp.toFloat()
      painTrailHp = painHp.toFloat()
    }

    drawFrameToBuffer(narutoHp, painHp, outcome, dominant, calmMode)
    canvas.drawBitmap(buffer, srcRect, dest, blitPaint)
  }

  private fun resetForTask(
    taskId: String,
    d: LiveDerived,
    progress: Double,
    outcome: String,
    narutoHp: Int,
    painHp: Int
  ) {
    trackedTaskId = taskId
    prevDoneCount = d.doneCount
    prevProgress = progress
    prevOutcome = outcome
    mode = when (outcome) {
      "naruto-wins" -> "naruto-victory-loop"
      "pain-wins" -> "pain-victory-loop"
      else -> "exchange"
    }
    modeTime = 0f
    modeDur = if (mode == "exchange") 2.6f else 4.0f
    exchangeCycle = 0
    narutoX = when (outcome) {
      "naruto-wins" -> 132f
      "pain-wins" -> 66f
      else -> 86f
    }
    narutoY = GROUND_Y.toFloat()
    painX = when (outcome) {
      "naruto-wins" -> 228f
      "pain-wins" -> 170f
      else -> 214f
    }
    painY = if (outcome == "pain-wins") (GROUND_Y - 18).toFloat() else GROUND_Y.toFloat()
    narutoPose = when (outcome) {
      "naruto-wins" -> "victory"
      "pain-wins" -> "down"
      else -> "idle0"
    }
    painPose = when (outcome) {
      "naruto-wins" -> "down"
      "pain-wins" -> "victory"
      else -> "idle0"
    }
    narutoHpVis = narutoHp.toFloat()
    narutoTrailHp = narutoHp.toFloat()
    painHpVis = painHp.toFloat()
    painTrailHp = painHp.toFloat()
    hitstop = 0f
    shakeMag = 0f
    narutoFlash = 0f
    painFlash = 0f
    rasenganCharge = 0f
    clashTimer = 0f
    shockwaveProgress = 0f
    koFlash = 0f
    koText = when (outcome) {
      "naruto-wins" -> "NARUTO WINS!"
      "pain-wins" -> "PAIN WINS"
      else -> ""
    }
    projectiles.clear()
    particles.clear()
    popups.clear()
    afterimages.clear()
  }

  private fun triggerStepHit(dmgPct: Int) {
    if (mode == "naruto-finale" || mode == "pain-finale") return
    mode = "naruto-special"
    modeTime = 0f
    modeDur = 1.38f
    hitstop = 0f
    rasenganCharge = 0.25f
    clashTimer = 0f
    shockwaveProgress = 0f
    koText = ""
    popups.add(
      Popup(
        text = "RASENGAN -$dmgPct",
        x = painX.coerceIn(92f, 248f) - 4f,
        y = (GROUND_Y - 46).toFloat(),
        color = C_CYAN,
        life = 0f,
        maxLife = 1.25f
      )
    )
  }

  private fun triggerUndoCounter() {
    if (mode == "naruto-finale" || mode == "pain-finale") return
    mode = "pain-counter"
    modeTime = 0f
    modeDur = 0.98f
    hitstop = 0f
    rasenganCharge = 0f
    shockwaveX = painX - 10f
    shockwaveY = painY - 22f
    shockwaveProgress = 0.02f
    shockwavePurple = true
    popups.add(
      Popup(
        text = "ALMIGHTY PUSH!",
        x = max(55f, narutoX + 12f),
        y = (GROUND_Y - 48).toFloat(),
        color = C_VIOLET,
        life = 0f,
        maxLife = 1.0f
      )
    )
  }

  private fun triggerFinalBlow(outcome: String) {
    hitstop = 0f
    projectiles.clear()
    afterimages.clear()
    koFlash = 0f
    if (outcome == "naruto-wins") {
      mode = "naruto-finale"
      modeTime = 0f
      modeDur = 1.9f
      koText = "NARUTO WINS!"
      popups.add(Popup("RASENSHURIKEN!", 150f, (GROUND_Y - 58).toFloat(), C_GOLD_HI, 0f, 1.3f))
    } else {
      mode = "pain-finale"
      modeTime = 0f
      modeDur = 1.9f
      koText = "PAIN WINS"
      popups.add(Popup("SHINRA TENSEI!", 150f, (GROUND_Y - 60).toFloat(), C_VIOLET, 0f, 1.3f))
    }
  }

  private fun stepSimulation(
    dt: Float,
    narutoHp: Int,
    painHp: Int,
    outcome: String,
    dominant: String
  ) {
    elapsed += dt

    val hpRate = 1f - exp(-dt * 12f)
    val trailRate = 1f - exp(-dt * 3.2f)
    narutoHpVis += (narutoHp - narutoHpVis) * hpRate
    painHpVis += (painHp - painHpVis) * hpRate
    if (narutoTrailHp < narutoHpVis) narutoTrailHp = narutoHpVis
    else narutoTrailHp += (narutoHp - narutoTrailHp) * trailRate
    if (painTrailHp < painHpVis) painTrailHp = painHpVis
    else painTrailHp += (painHp - painTrailHp) * trailRate

    shakeMag = max(0f, shakeMag - dt * 18f)
    narutoFlash = max(0f, narutoFlash - dt * 4.5f)
    painFlash = max(0f, painFlash - dt * 4.5f)
    clashTimer = max(0f, clashTimer - dt)
    koFlash = max(0f, koFlash - dt * 2.4f)

    if (shockwaveProgress > 0f) {
      shockwaveProgress += dt * 1.9f
      if (shockwaveProgress >= 1f) shockwaveProgress = 0f
    }

    for (i in afterimages.size - 1 downTo 0) {
      afterimages[i].alpha -= dt * 3.6f
      if (afterimages[i].alpha <= 0f) afterimages.removeAt(i)
    }
    for (i in projectiles.size - 1 downTo 0) {
      val pr = projectiles[i]
      pr.x += pr.vx * dt
      pr.y += pr.vy * dt
      pr.life += dt
      if (pr.life >= pr.maxLife || pr.x < -30f || pr.x > W + 30f) {
        projectiles.removeAt(i)
      }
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
      pop.y -= 18f * dt
      pop.life += dt
      if (pop.life >= pop.maxLife) popups.removeAt(i)
    }

    if (hitstop > 0f) {
      hitstop = max(0f, hitstop - dt)
      return
    }

    val prevT = modeTime
    modeTime += dt

    val diff = (narutoHp - painHp) / 100f
    val biasX = (diff * 26f).coerceIn(-24f, 24f)
    val narutoAnchor = 86f + biasX
    val painAnchor = 214f + biasX * 0.75f

    when (mode) {
      "exchange" -> {
        if (outcome == "naruto-wins") { triggerFinalBlow("naruto-wins"); return }
        if (outcome == "pain-wins") { triggerFinalBlow("pain-wins"); return }
        if (modeTime >= modeDur) {
          modeTime -= modeDur
          exchangeCycle = (exchangeCycle + 1) % 3
        }
        val u = (modeTime / modeDur).coerceIn(0f, 1f)
        val prevU = (prevT / modeDur).coerceIn(0f, 1f)

        if (u < 0.34f) {
          val bob = sin(u * PI.toFloat() * 6f)
          narutoX = lerp(narutoX, narutoAnchor + bob * 3f, 0.18f)
          painX = lerp(painX, painAnchor - bob * 2.5f, 0.18f)
          narutoY = GROUND_Y.toFloat()
          painY = GROUND_Y - 2f - abs(sin(elapsed * 2.6f)) * 3f
          narutoPose = if (bob > 0f) "idle0" else "idle1"
          painPose = if (bob < 0f) "idle0" else "idle1"
          rasenganCharge = 0f
        } else if (u < 0.52f) {
          val a = (u - 0.34f) / 0.18f
          if (dominant == "naruto") {
            narutoX = lerp(narutoAnchor, painAnchor - 36f, a)
            painX = lerp(painAnchor, painAnchor + 4f, a)
            narutoPose = "dash"
            painPose = "idle1"
            rasenganCharge = if (exchangeCycle == 1) a * 0.65f else 0f
            if (floor(prevU * 40f) != floor(u * 40f)) {
              afterimages.add(Afterimage("naruto", narutoX - 5f, narutoY, "dash", 0.45f))
            }
            if (prevU < 0.36f && u >= 0.36f) spawnDust(narutoX, GROUND_Y.toFloat(), -1, 5)
          } else {
            painX = lerp(painAnchor, narutoAnchor + 38f, a)
            narutoX = lerp(narutoAnchor, narutoAnchor - 4f, a)
            painPose = "advance"
            narutoPose = "idle1"
            painY = GROUND_Y - 4f
            rasenganCharge = 0f
            if (floor(prevU * 40f) != floor(u * 40f)) {
              afterimages.add(Afterimage("pain", painX + 5f, painY, "advance", 0.42f))
            }
            if (prevU < 0.38f && u >= 0.38f && exchangeCycle == 1) {
              projectiles.add(Projectile("rod", painX - 16f, (GROUND_Y - 22).toFloat(), -175f, 0f, 0f, 0.45f))
            }
          }
        } else if (u < 0.72f) {
          if (prevU < 0.52f && u >= 0.52f) {
            if (dominant == "naruto") {
              painFlash = 0.85f
              shakeMag = 2.4f
              clashX = painX - 12f
              clashY = (GROUND_Y - 22).toFloat()
              clashTimer = 0.18f
              val spCols = if (exchangeCycle == 1) SPARKS_CYAN else SPARKS_GOLD
              spawnSparks(clashX, clashY, spCols, 9, 68f)
            } else {
              narutoFlash = 0.85f
              shakeMag = 2.6f
              clashX = narutoX + 12f
              clashY = (GROUND_Y - 22).toFloat()
              clashTimer = 0.18f
              shockwaveX = painX - 10f
              shockwaveY = (GROUND_Y - 22).toFloat()
              shockwaveProgress = 0.05f
              shockwavePurple = true
              spawnSparks(clashX, clashY, SPARKS_PURPLE, 9, 66f)
            }
          }
          if (dominant == "naruto") {
            narutoX = painAnchor - 32f
            narutoPose = "strike"
            painPose = if (u < 0.65f) "hurt" else "idle1"
            painX = painAnchor + sin((u - 0.52f) * PI.toFloat() * 3f) * 8f
            rasenganCharge = if (exchangeCycle == 1 && u < 0.58f) 0.7f else 0f
          } else {
            painX = narutoAnchor + 36f
            painPose = "attack"
            narutoPose = if (u < 0.66f) "hurt" else "dash"
            narutoX = narutoAnchor - sin((u - 0.52f) * PI.toFloat() * 3f) * 10f
            rasenganCharge = 0f
          }
        } else if (u < 0.88f) {
          val r = (u - 0.72f) / 0.16f
          val arc = sin(r * PI.toFloat()) * 11f
          narutoX = lerp(if (dominant == "naruto") painAnchor - 32f else narutoAnchor - 8f, narutoAnchor, r)
          painX = lerp(if (dominant == "naruto") painAnchor + 6f else narutoAnchor + 36f, painAnchor, r)
          narutoY = GROUND_Y - (if (dominant == "naruto") arc else arc * 0.4f)
          painY = GROUND_Y - (if (dominant == "pain") arc * 0.8f else 4f)
          narutoPose = "idle1"
          painPose = "idle0"
          rasenganCharge = 0f
          if (prevU < 0.86f && u >= 0.86f) spawnDust(narutoX, GROUND_Y.toFloat(), 1, 4)
        } else {
          narutoX = narutoAnchor
          painX = painAnchor
          narutoY = GROUND_Y.toFloat()
          painY = GROUND_Y - 2f
          narutoPose = "idle0"
          painPose = "idle0"
          rasenganCharge = 0f
        }
        rasenganX = narutoX + 15f
        rasenganY = narutoY - 20f
      }

      "naruto-special" -> {
        val t = modeTime
        val startX = (narutoAnchor - 10f).coerceIn(56f, 120f)
        val targetX = painAnchor.coerceIn(185f, 238f)
        if (t < 0.30f) {
          val c = t / 0.30f
          narutoX = startX
          narutoY = GROUND_Y.toFloat()
          painX = targetX
          painY = GROUND_Y - 2f
          narutoPose = "dash"
          painPose = "idle1"
          rasenganCharge = 0.25f + c * 0.85f
          rasenganX = narutoX + 13f
          rasenganY = narutoY - 19f
          if (floor(prevT * 30f) != floor(t * 30f)) spawnSparks(rasenganX, rasenganY, SPARKS_CYAN, 3, 28f)
        } else if (t < 0.50f) {
          val dFrac = (t - 0.30f) / 0.20f
          narutoX = lerp(startX, targetX - 24f, dFrac)
          narutoY = GROUND_Y - sin(dFrac * PI.toFloat()) * 6f
          painX = targetX
          narutoPose = "dash"
          painPose = "idle1"
          rasenganCharge = 1.05f
          rasenganX = narutoX + 16f
          rasenganY = narutoY - 20f
          if (floor(prevT * 45f) != floor(t * 45f)) {
            afterimages.add(Afterimage("naruto", narutoX - 8f, narutoY, "dash", 0.65f))
          }
        } else if (t < 0.78f) {
          if (prevT < 0.50f && t >= 0.50f) {
            hitstop = 0.08f
            shakeMag = 5.5f
            painFlash = 1.0f
            clashX = targetX - 8f
            clashY = (GROUND_Y - 22).toFloat()
            clashTimer = 0.28f
            shockwaveX = clashX
            shockwaveY = clashY
            shockwaveProgress = 0.03f
            shockwavePurple = false
            spawnSparks(clashX, clashY, SPARKS_CYAN, 18, 115f)
            spawnDust(targetX, GROUND_Y.toFloat(), 1, 8)
          }
          val k = (t - 0.50f) / 0.28f
          narutoX = targetX - 24f
          narutoY = GROUND_Y.toFloat()
          narutoPose = "strike"
          painPose = "hurt"
          painX = (targetX + k * 28f).coerceIn(175f, 258f)
          painY = GROUND_Y - sin(k * PI.toFloat()) * 8f
          rasenganCharge = max(0f, 1.0f - k * 1.4f)
          rasenganX = narutoX + 18f
          rasenganY = narutoY - 20f
        } else {
          val r = ((t - 0.78f) / (modeDur - 0.78f)).coerceIn(0f, 1f)
          narutoX = lerp(targetX - 24f, narutoAnchor, r)
          narutoY = GROUND_Y - sin(r * PI.toFloat()) * 12f
          painX = lerp((targetX + 28f).coerceIn(175f, 258f), painAnchor, r)
          painY = GROUND_Y - 2f
          narutoPose = if (r < 0.75f) "idle1" else "idle0"
          painPose = if (r < 0.45f) "hurt" else "idle1"
          rasenganCharge = 0f
        }
        if (modeTime >= modeDur) {
          if (outcome != "ongoing") {
            triggerFinalBlow(outcome)
          } else {
            mode = "exchange"
            modeTime = 0f
            modeDur = 2.6f
          }
        }
      }

      "pain-counter" -> {
        val u = (modeTime / modeDur).coerceIn(0f, 1f)
        if (prevT < 0.14f && modeTime >= 0.14f) {
          shakeMag = 4.2f
          narutoFlash = 0.9f
          clashX = narutoX + 10f
          clashY = (GROUND_Y - 22).toFloat()
          clashTimer = 0.24f
          spawnSparks(clashX, clashY, SPARKS_PURPLE, 14, 92f)
          spawnDust(narutoX, GROUND_Y.toFloat(), -1, 7)
        }
        if (u < 0.55f) {
          painPose = "attack"
          narutoPose = "hurt"
          narutoX = lerp(narutoAnchor, max(46f, narutoAnchor - 26f), u / 0.55f)
          painX = painAnchor - 8f
          painY = GROUND_Y - 6f
        } else {
          val r = (u - 0.55f) / 0.45f
          painPose = "idle0"
          narutoPose = "idle1"
          narutoX = lerp(max(46f, narutoAnchor - 26f), narutoAnchor, r)
          painX = lerp(painAnchor - 8f, painAnchor, r)
          painY = GROUND_Y - 2f
        }
        narutoY = GROUND_Y.toFloat()
        if (modeTime >= modeDur) {
          if (outcome != "ongoing") {
            triggerFinalBlow(outcome)
          } else {
            mode = "exchange"
            modeTime = 0f
            modeDur = 2.6f
          }
        }
      }

      "naruto-finale" -> {
        val t = modeTime
        if (t < 0.45f) {
          val c = t / 0.45f
          narutoX = 76f
          narutoY = GROUND_Y.toFloat()
          painX = 222f
          painY = GROUND_Y - 4f
          narutoPose = "dash"
          painPose = "idle1"
          rasenganCharge = 0.5f + c * 0.9f
          rasenganX = narutoX + 4f
          rasenganY = narutoY - 36f
          if (floor(prevT * 28f) != floor(t * 28f)) spawnSparks(rasenganX, rasenganY, SPARKS_CYAN, 4, 48f)
        } else if (t < 0.78f) {
          if (prevT < 0.45f && t >= 0.45f) {
            rasenganCharge = 0f
            projectiles.add(Projectile("rasenshuriken", 92f, (GROUND_Y - 26).toFloat(), 380f, 6f, 0f, 0.42f))
          }
          narutoPose = "strike"
          painPose = "idle1"
          narutoX = 86f
        } else if (t < 1.35f) {
          if (prevT < 0.78f && t >= 0.78f) {
            projectiles.clear()
            hitstop = 0.1f
            shakeMag = 7.5f
            painFlash = 1.0f
            koFlash = 1.0f
            clashX = 220f
            clashY = (GROUND_Y - 24).toFloat()
            clashTimer = 0.55f
            shockwaveX = 220f
            shockwaveY = (GROUND_Y - 24).toFloat()
            shockwaveProgress = 0.02f
            shockwavePurple = false
            spawnSparks(220f, (GROUND_Y - 24).toFloat(), SPARKS_CYAN, 26, 145f)
            spawnDust(222f, GROUND_Y.toFloat(), 1, 10)
          }
          val k = (t - 0.78f) / 0.57f
          narutoPose = "strike"
          painPose = if (k < 0.65f) "hurt" else "down"
          painX = (220f + k * 14f).coerceIn(220f, 240f)
          painY = if (k < 0.65f) GROUND_Y - sin(k * PI.toFloat()) * 12f else GROUND_Y.toFloat()
        } else {
          narutoX = lerp(narutoX, 132f, 0.12f)
          narutoY = GROUND_Y.toFloat()
          narutoPose = "victory"
          painPose = "down"
          painX = 232f
          painY = GROUND_Y.toFloat()
        }
        if (modeTime >= modeDur) {
          mode = "naruto-victory-loop"
          modeTime = 0f
          modeDur = 4.0f
        }
      }

      "pain-finale" -> {
        val t = modeTime
        if (t < 0.48f) {
          val r = t / 0.48f
          painX = lerp(painX, 178f, 0.15f)
          painY = lerp(GROUND_Y.toFloat(), (GROUND_Y - 26).toFloat(), r)
          painPose = "victory"
          narutoPose = "idle1"
          narutoX = 86f
          narutoY = GROUND_Y.toFloat()
          if (floor(prevT * 24f) != floor(t * 24f)) spawnSparks(painX, painY - 24f, SPARKS_PURPLE, 3, 42f)
        } else if (t < 1.32f) {
          if (prevT < 0.48f && t >= 0.48f) {
            hitstop = 0.09f
            shakeMag = 7.5f
            narutoFlash = 1.0f
            koFlash = 1.0f
            clashX = 90f
            clashY = (GROUND_Y - 20).toFloat()
            clashTimer = 0.48f
            shockwaveX = painX
            shockwaveY = painY - 22f
            shockwaveProgress = 0.02f
            shockwavePurple = true
            spawnSparks(92f, (GROUND_Y - 18).toFloat(), SPARKS_PURPLE, 24, 138f)
            spawnDust(76f, GROUND_Y.toFloat(), -1, 10)
          }
          val k = (t - 0.48f) / 0.84f
          painPose = "victory"
          narutoPose = if (k < 0.65f) "hurt" else "down"
          narutoX = (86f - k * 22f).coerceIn(54f, 86f)
          narutoY = if (k < 0.65f) GROUND_Y - sin(k * PI.toFloat()) * 14f else GROUND_Y.toFloat()
        } else {
          painX = 172f
          painY = (GROUND_Y - 20).toFloat()
          painPose = "victory"
          narutoPose = "down"
          narutoX = 66f
          narutoY = GROUND_Y.toFloat()
        }
        if (modeTime >= modeDur) {
          mode = "pain-victory-loop"
          modeTime = 0f
          modeDur = 4.0f
        }
      }

      "naruto-victory-loop" -> {
        if (outcome != "naruto-wins") {
          mode = if (outcome == "pain-wins") "pain-victory-loop" else "exchange"
          modeTime = 0f
          koText = if (outcome == "pain-wins") "PAIN WINS" else ""
          return
        }
        narutoX = lerp(narutoX, 132f, 0.1f)
        narutoY = GROUND_Y.toFloat()
        narutoPose = "victory"
        painPose = "down"
        painX = 232f
        painY = GROUND_Y.toFloat()
        koText = "NARUTO WINS!"
        if (floor(prevT * 6f) != floor(modeTime * 6f)) {
          particles.add(
            Particle(
              x = 20f + ((elapsed * 97f) % 260f),
              y = (GROUND_Y - 2).toFloat(),
              vx = (((elapsed * 31f) % 10f) - 5f) * 1.4f,
              vy = -(16f + ((elapsed * 13f) % 12f)),
              size = 2,
              color = if ((elapsed * 10f).toInt() % 2 == 0) C_GOLD_HI else C_CYAN,
              life = 0f,
              maxLife = 1.6f,
              gravity = -4f
            )
          )
        }
      }

      "pain-victory-loop" -> {
        if (outcome != "pain-wins") {
          mode = if (outcome == "naruto-wins") "naruto-victory-loop" else "exchange"
          modeTime = 0f
          koText = if (outcome == "naruto-wins") "NARUTO WINS!" else ""
          return
        }
        painX = 172f
        painY = GROUND_Y - 19f - sin(elapsed * 2.2f) * 3f
        painPose = "victory"
        narutoX = 66f
        narutoY = GROUND_Y.toFloat()
        narutoPose = "down"
        koText = "PAIN WINS"
      }
    }
  }

  private fun spawnDust(x: Float, y: Float, dir: Int, count: Int) {
    for (i in 0 until count) {
      val s = ((elapsed * 37f + i * 19f) % 10f) / 10f
      particles.add(
        Particle(
          x = x + (s - 0.5f) * 10f,
          y = y - 2f - i,
          vx = dir * (18f + s * 28f),
          vy = -(10f + s * 20f),
          size = if (i % 2 == 0) 3 else 2,
          color = if (i % 3 == 0) 0xff857a94.toInt() else 0xff5b5169.toInt(),
          life = 0f,
          maxLife = 0.35f + s * 0.25f,
          gravity = 40f
        )
      )
    }
  }

  private fun spawnSparks(x: Float, y: Float, palette: IntArray, count: Int, speed: Float) {
    for (i in 0 until count) {
      val angle = (PI.toFloat() * 2f * i) / count + ((elapsed * 7f + i) % 1f) * 0.35f
      val spd = speed * (0.45f + (((i * 29 + 7) % 10) / 10f) * 0.85f)
      particles.add(
        Particle(
          x = x,
          y = y,
          vx = cos(angle) * spd,
          vy = sin(angle) * spd - 12f,
          size = if (i % 3 == 0) 3 else 2,
          color = palette[i % palette.size],
          life = 0f,
          maxLife = 0.32f + (i % 4) * 0.1f,
          gravity = 95f
        )
      )
    }
  }

  /* ------------------------------------------------------------------ */
  /* Drawing to 300x200 framebuffer                                     */
  /* ------------------------------------------------------------------ */

  private fun fillRect(x: Int, y: Int, w: Int, h: Int, color: Int) {
    p.color = color
    bufCanvas.drawRect(x.toFloat(), y.toFloat(), (x + w).toFloat(), (y + h).toFloat(), p)
  }

  private fun ditherBand(yStart: Int, height: Int, c1: Int, c2: Int) {
    fillRect(0, yStart, W, height, c1)
    p.color = c2
    for (y in yStart until yStart + height) {
      val startX = y and 1
      var x = startX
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
      bufCanvas.drawRect(
        (cx - span).toFloat(),
        (cy + dy).toFloat(),
        (cx + span + 1).toFloat(),
        (cy + dy + 1).toFloat(),
        p
      )
    }
  }

  private fun drawFrameToBuffer(
    narutoHp: Int,
    painHp: Int,
    outcome: String,
    dominant: String,
    calmMode: Boolean
  ) {
    bufCanvas.save()
    if (!calmMode && shakeMag > 0.25f) {
      val sx = (sin(elapsed * 65f) * shakeMag).roundToInt()
      val sy = (cos(elapsed * 80f) * shakeMag * 0.7f).roundToInt()
      bufCanvas.translate(sx.toFloat(), sy.toFloat())
    }

    fillRect(-10, -10, W + 20, H + 20, 0xff12101d.toInt())
    drawSkyAndStage(outcome, dominant, calmMode)
    drawFighters(calmMode)
    drawVfx(calmMode)
    bufCanvas.restore()

    drawHud(narutoHp, painHp, calmMode)
    drawOutcomeBanner(outcome)
    drawSpeechBubble(narutoHp, painHp, outcome)
  }

  private fun drawSkyAndStage(outcome: String, dominant: String, calmMode: Boolean) {
    val storm = dominant == "pain" || outcome == "pain-wins"
    val t = if (calmMode) 0f else elapsed

    if (!storm) {
      fillRect(0, 0, W, 46, 0xff19152c.toInt())
      ditherBand(46, 12, 0xff19152c.toInt(), 0xff2c2047.toInt())
      fillRect(0, 58, W, 24, 0xff2c2047.toInt())
      ditherBand(82, 12, 0xff2c2047.toInt(), 0xff5a3254.toInt())
      fillRect(0, 94, W, 22, 0xff5a3254.toInt())
      ditherBand(116, 10, 0xff5a3254.toInt(), 0xffa8524e.toInt())
      fillRect(0, 126, W, 26, 0xffa8524e.toInt())

      drawPixelCircle(78, 124, 21, 0xffc4634b.toInt())
      drawPixelCircle(78, 124, 15, 0xffe88b4f.toInt())
      drawPixelCircle(78, 124, 10, 0xffffcf70.toInt())

      for (i in TWILIGHT_STARS.indices) {
        val sx = TWILIGHT_STARS[i][0]
        val sy = TWILIGHT_STARS[i][1]
        val twinkle = calmMode || ((t * 2f + i).toInt() % 3) != 0
        fillRect(sx, sy, 1, 1, if (twinkle) 0xffcbbcf0.toInt() else 0xff6c5d99.toInt())
      }
    } else {
      fillRect(0, 0, W, 48, 0xff0e0c1a.toInt())
      ditherBand(48, 14, 0xff0e0c1a.toInt(), 0xff191532.toInt())
      fillRect(0, 62, W, 28, 0xff191532.toInt())
      ditherBand(90, 14, 0xff191532.toInt(), 0xff2b1f4a.toInt())
      fillRect(0, 104, W, 48, 0xff2b1f4a.toInt())

      drawPixelCircle(228, 56, 13, 0xff493678.toInt())
      drawPixelCircle(228, 56, 11, 0xffcfc3f0.toInt())
      drawPixelCircle(227, 55, 8, 0xffefeaff.toInt())
      fillRect(230, 52, 3, 2, 0xffb3a3db.toInt())
      fillRect(223, 58, 2, 3, 0xffb3a3db.toInt())
      fillRect(228, 61, 2, 2, 0xffb3a3db.toInt())
    }

    if (storm && !calmMode) {
      val cycle = t % 6.2f
      if (cycle < 0.09f || (cycle > 0.16f && cycle < 0.22f)) {
        fillRect(0, 24, W, 124, Color.argb(51, 0xc9, 0xa6, 0xff))
      }
    }

    val cloudFar = if (storm) 0xff231b3d.toInt() else 0xff4b3159.toInt()
    val cloudLit = if (storm) 0xff3d2f63.toInt() else 0xffb56468.toInt()
    val shift1 = ((t * 4f) % (W + 80)).roundToInt()
    for (i in 0 until 4) {
      val cx = ((i * 92 - shift1 + W + 80) % (W + 80)) - 40
      val cy = 44 + (i % 2) * 18
      fillRect(cx, cy + 4, 42, 6, cloudFar)
      fillRect(cx + 6, cy + 2, 30, 3, cloudFar)
      fillRect(cx + 12, cy, 16, 3, cloudFar)
      fillRect(cx + 13, cy + 1, 14, 1, cloudLit)
      fillRect(cx + 8, cy + 3, 18, 1, cloudLit)
    }

    val rimFar = if (storm) 0xff171229.toInt() else 0xff301f3d.toInt()
    val rimNear = if (storm) 0xff221a3b.toInt() else 0xff3f2a4f.toInt()
    for (step in 0 until 6) {
      fillRect(0, 118 + step * 5, 42 + step * 8, 6, rimFar)
    }
    fillRect(108, 134, 82, 16, rimFar)
    fillRect(122, 126, 26, 12, rimFar)
    fillRect(128, 120, 12, 8, rimFar)
    fillRect(158, 128, 22, 10, rimFar)
    fillRect(216, 126, 84, 24, rimFar)
    fillRect(240, 102, 22, 26, rimFar)
    fillRect(244, 92, 14, 12, rimFar)
    fillRect(248, 82, 6, 12, rimFar)
    fillRect(250, 74, 2, 9, rimFar)
    fillRect(270, 106, 16, 22, rimFar)
    fillRect(274, 96, 8, 12, rimFar)

    val litDot = if (storm) 0xff9b6eff.toInt() else 0xfff4b41b.toInt()
    fillRect(250, 86, 2, 2, litDot)
    fillRect(277, 101, 2, 2, litDot)
    fillRect(22, 126, 2, 2, litDot)

    fillRect(0, 138, 44, 12, rimNear)
    fillRect(0, 134, 24, 6, rimNear)
    fillRect(254, 136, 46, 14, rimNear)
    fillRect(268, 132, 32, 6, rimNear)
    val rimEdge = if (storm) 0xff352954.toInt() else 0xff613f66.toInt()
    fillRect(0, 134, 24, 1, rimEdge)
    fillRect(24, 138, 20, 1, rimEdge)
    fillRect(268, 132, 32, 1, rimEdge)
    fillRect(254, 136, 14, 1, rimEdge)

    fillRect(0, 148, W, H - 148, 0xff2b2238.toInt())
    fillRect(0, 148, W, 2, if (storm) 0xff4b3b66.toInt() else 0xff704d66.toInt())
    fillRect(0, 150, W, 10, 0xff3a2d4a.toInt())

    val crack = 0xff1e1729.toInt()
    fillRect(0, 174, W, 26, crack)
    fillRect(34, 156, 26, 2, crack)
    fillRect(118, 162, 54, 2, crack)
    fillRect(216, 157, 32, 2, crack)
    fillRect(58, 168, 18, 2, crack)
    fillRect(170, 170, 44, 2, crack)

    drawRock(20, 158, 5, 3)
    drawRock(72, 178, 7, 3)
    drawRock(138, 184, 8, 4)
    drawRock(202, 166, 4, 2)
    drawRock(264, 179, 6, 3)
    drawRock(104, 153, 4, 2)

    if (outcome == "naruto-wins" && !calmMode) {
      val ray = Color.argb(20, 0xff, 0xe0, 0x73)
      fillRect(72, 24, 26, 126, ray)
      fillRect(126, 24, 34, 126, ray)
    } else if (storm && !calmMode) {
      val rainCol = 0xff6c7eb0.toInt()
      for (i in 0 until 24) {
        val rx = (((i * 37f + t * 55f) % (W + 40)) - 20).toInt()
        val ry = (28 + ((i * 53f + t * 190f) % 140)).toInt()
        fillRect(rx, ry, 1, 5, rainCol)
        fillRect(rx - 1, ry + 5, 1, 3, rainCol)
      }
    }
  }

  private fun drawRock(x: Int, y: Int, w: Int, h: Int) {
    fillRect(x, y, w, h, 0xff4d3d5e.toInt())
    fillRect(x, y + h, w, 1, 0xff171122.toInt())
  }

  private fun drawFighters(calmMode: Boolean) {
    val bobTail = if (!calmMode && sin(elapsed * 10f) > 0f) 1 else 0
    val shadowCol = Color.argb(140, 12, 8, 22)

    val nW = max(10, ((if (narutoPose == "down") 26 else 18) - max(0f, GROUND_Y - narutoY) * 0.25f).roundToInt())
    fillRect(narutoX.roundToInt() - nW / 2, GROUND_Y - 1, nW, 3, shadowCol)
    val pW = max(10, ((if (painPose == "down") 26 else 20) - max(0f, GROUND_Y - painY) * 0.25f).roundToInt())
    fillRect(painX.roundToInt() - pW / 2, GROUND_Y - 1, pW, 3, shadowCol)

    for (aft in afterimages) {
      val sp = if (aft.side == "naruto") narutoSprite(aft.pose) else painSprite(aft.pose)
      drawSprite(sp, aft.x, aft.y, flashWhite = false, alphaFrac = (aft.alpha * 0.55f).coerceIn(0.15f, 1f))
    }

    if (narutoPose != "down") {
      val nx = narutoX.roundToInt()
      val ny = narutoY.roundToInt()
      fillRect(nx - 11, ny - 26 + bobTail, 4, 2, 0xff202538.toInt())
      fillRect(nx - 14, ny - 25 - bobTail, 3, 2, 0xff202538.toInt())
    }

    if (!calmMode && (mode == "naruto-special" || mode == "naruto-victory-loop")) {
      val cx = narutoX.roundToInt()
      val cy = (narutoY - 17f).roundToInt()
      val aura = if (mode == "naruto-special") Color.argb(72, 85, 216, 255) else Color.argb(61, 255, 232, 102)
      fillRect(cx - 13, cy - 12, 26, 24, aura)
      fillRect(cx - 15, cy - 8, 30, 16, aura)
    }
    if (!calmMode && (mode == "pain-finale" || mode == "pain-victory-loop")) {
      val px = painX.roundToInt()
      val py = (painY - 17f).roundToInt()
      val aura = Color.argb(61, 185, 132, 255)
      fillRect(px - 15, py - 14, 30, 28, aura)
      fillRect(px - 17, py - 9, 34, 18, aura)
    }

    drawSprite(painSprite(painPose), painX, painY, flashWhite = painFlash > 0.65f, alphaFrac = 1f)
    drawSprite(narutoSprite(narutoPose), narutoX, narutoY, flashWhite = narutoFlash > 0.65f, alphaFrac = 1f)
  }

  private fun drawVfx(calmMode: Boolean) {
    if (shockwaveProgress > 0f && shockwaveProgress < 1f) {
      val rad = (8f + shockwaveProgress * 82f).roundToInt()
      val outerCol = if (shockwavePurple) C_VIOLET else C_CYAN
      for (i in 0 until 72) {
        val ang = (PI.toFloat() * 2f * i) / 72f
        val sx = (shockwaveX + cos(ang) * rad).roundToInt()
        val sy = (shockwaveY + sin(ang) * rad * 0.72f).roundToInt()
        fillRect(sx, sy, 2, 2, outerCol)
        if (rad > 14 && i % 2 == 0) {
          val ix = (shockwaveX + cos(ang) * (rad - 2)).roundToInt()
          val iy = (shockwaveY + sin(ang) * (rad - 2) * 0.72f).roundToInt()
          fillRect(ix, iy, 1, 1, Color.WHITE)
        }
      }
    }

    if (rasenganCharge > 0.05f) {
      val r = max(2, (5f * rasenganCharge).roundToInt())
      val rx = rasenganX.roundToInt()
      val ry = rasenganY.roundToInt()
      fillRect(rx - r, ry - r + 1, r * 2, r * 2 - 2, 0xff22a8e6.toInt())
      fillRect(rx - r + 1, ry - r, r * 2 - 2, r * 2, 0xff22a8e6.toInt())
      fillRect(rx - r + 1, ry - r + 1, r * 2 - 2, r * 2 - 2, C_CYAN)
      fillRect(rx - 2, ry - 2, 4, 4, Color.WHITE)
      if (!calmMode) {
        for (i in 0 until 4) {
          val a = elapsed * 16f + (PI.toFloat() * i) / 2f
          val ox = rx + (cos(a) * (r + 2)).roundToInt()
          val oy = ry + (sin(a) * (r + 2)).roundToInt()
          fillRect(ox, oy, 2, 2, if (i % 2 == 0) 0xffc7f8ff.toInt() else C_CYAN)
        }
      }
    }

    for (pr in projectiles) {
      val px = pr.x.roundToInt()
      val py = pr.y.roundToInt()
      if (pr.kind == "rod") {
        fillRect(px - 6, py - 1, 12, 2, C_INK)
        fillRect(px - 6, py, 3, 1, C_VIOLET)
      } else if (pr.kind == "rasenshuriken") {
        val spin = elapsed * 26f
        for (i in 0 until 4) {
          val a = spin + (PI.toFloat() * i) / 2f
          var dist = 4
          while (dist <= 13) {
            val bx = px + (cos(a) * dist).roundToInt()
            val by = py + (sin(a) * dist).roundToInt()
            fillRect(bx - 1, by - 1, 3, 3, if (dist > 9) 0xffb8f5ff.toInt() else C_CYAN)
            dist += 2
          }
        }
        fillRect(px - 5, py - 5, 10, 10, C_CYAN)
        fillRect(px - 3, py - 3, 6, 6, Color.WHITE)
      }
    }

    if (clashTimer > 0f) {
      val cx = clashX.roundToInt()
      val cy = clashY.roundToInt()
      val len = if (clashTimer > 0.25f) 16 else 11
      fillRect(cx - len, cy - 1, len * 2, 2, Color.WHITE)
      fillRect(cx - 1, cy - len, 2, len * 2, Color.WHITE)
      var d = -len + 3
      while (d <= len - 3) {
        fillRect(cx + d, cy + d, 2, 2, C_GOLD_HI)
        fillRect(cx + d, cy - d, 2, 2, C_GOLD_HI)
        d += 2
      }
    }

    for (pt in particles) {
      val a = 1f - pt.life / pt.maxLife
      if (a <= 0.1f) continue
      fillRect(pt.x.roundToInt(), pt.y.roundToInt(), pt.size, pt.size, pt.color)
    }

    for (pop in popups) {
      drawPixelText(pop.text, pop.x.roundToInt(), pop.y.roundToInt(), pop.color, ALIGN_CENTER, C_INK)
    }
  }

  private fun drawArcadeBar(
    x: Int,
    y: Int,
    w: Int,
    h: Int,
    hp: Float,
    trailHp: Float,
    alignRight: Boolean,
    fillColor: Int,
    hiColor: Int,
    lowPulse: Boolean
  ) {
    fillRect(x - 1, y - 1, w + 2, h + 2, C_INK)
    fillRect(x, y, w, h, 0xff2a233d.toInt())

    val clampedHp = hp.coerceIn(0f, 100f)
    val clampedTrail = trailHp.coerceIn(clampedHp, 100f)
    val hpW = ((w * clampedHp) / 100f).roundToInt()
    val trailW = ((w * clampedTrail) / 100f).roundToInt()

    if (trailW > hpW) {
      val tx = if (!alignRight) x + hpW else x + w - trailW
      fillRect(tx, y, trailW - hpW, h, 0xfffff1b8.toInt())
    }
    if (hpW > 0) {
      val fx = if (!alignRight) x else x + w - hpW
      fillRect(fx, y, hpW, h, if (lowPulse) 0xffff5252.toInt() else fillColor)
      fillRect(fx, y, hpW, 2, if (lowPulse) 0xffffb8b8.toInt() else hiColor)
    }

    val tickCol = Color.argb(115, 20, 16, 28)
    for (i in 1..3) {
      fillRect(x + ((w * i) / 4f).roundToInt(), y + 1, 1, h - 2, tickCol)
    }
  }

  private fun drawHud(narutoHp: Int, painHp: Int, calmMode: Boolean) {
    fillRect(0, 0, W, 27, Color.argb(184, 14, 11, 24))
    fillRect(0, 26, W, 1, 0xff2d2445.toInt())

    // Naruto Portrait
    fillRect(4, 4, 18, 18, C_INK)
    fillRect(5, 5, 16, 16, 0xffff9c38.toInt())
    fillRect(6, 6, 14, 14, 0xff241d36.toInt())
    drawSprite(NARUTO_PORTRAIT, 13f, 20f, flashWhite = false, alphaFrac = 1f)

    // Pain Portrait
    fillRect(W - 22, 4, 18, 18, C_INK)
    fillRect(W - 21, 5, 16, 16, 0xffcc1f30.toInt())
    fillRect(W - 20, 6, 14, 14, 0xff241d36.toInt())
    drawSprite(PAIN_PORTRAIT, (W - 13).toFloat(), 20f, flashWhite = false, alphaFrac = 1f)

    drawPixelText("NARUTO", 25, 5, C_GOLD_HI, ALIGN_LEFT, C_INK)
    drawPixelText(narutoHp.toString(), 132, 5, C_PAPER, ALIGN_RIGHT, C_INK)

    drawPixelText("PAIN", W - 25, 5, 0xffff7888.toInt(), ALIGN_RIGHT, C_INK)
    drawPixelText(painHp.toString(), 168, 5, C_PAPER, ALIGN_LEFT, C_INK)

    val lowPulseN = !calmMode && narutoHp in 1..25 && sin(elapsed * 10f) > 0f
    val lowPulseP = !calmMode && painHp in 1..25 && sin(elapsed * 10f) > 0f
    val nBarColor = if (narutoHp > 50) 0xff5bd158.toInt() else if (narutoHp > 25) 0xfff4b41b.toInt() else 0xffe84a3c.toInt()
    val nBarHi = if (narutoHp > 50) 0xffa9f79c.toInt() else if (narutoHp > 25) C_GOLD_HI else 0xffff998a.toInt()

    drawArcadeBar(25, 13, 107, 8, narutoHpVis, narutoTrailHp, false, nBarColor, nBarHi, lowPulseN)
    drawArcadeBar(168, 13, 107, 8, painHpVis, painTrailHp, true, 0xffcc1f30.toInt(), 0xffff6b7a.toInt(), lowPulseP)

    fillRect(140, 6, 20, 15, C_INK)
    fillRect(141, 7, 18, 13, 0xfff4b41b.toInt())
    fillRect(142, 8, 16, 11, 0xff3a1b2d.toInt())
    drawPixelText("VS", 150, 11, C_GOLD_HI, ALIGN_CENTER, C_INK)
  }

  private fun drawSpeechBubble(narutoHp: Int, painHp: Int, outcome: String) {
    if (mode == "naruto-special" && modeTime > 0.25f && modeTime < 0.72f) return
    if ((mode == "naruto-finale" || mode == "pain-finale") && modeTime < 1.25f) return

    val text = when (outcome) {
      "naruto-wins" -> "Yeahhh! We beat Pain and finished the task!"
      "pain-wins" -> "Reset the deadline... I won't give up!"
      else -> if (narutoHp < painHp) "Complete the task and help me win!"
      else "Yeahhh! Let's keep this pace and finish the task!"
    }

    val lines = wrapPixelText(text, 128)
    var lineW = 0
    for (l in lines) lineW = max(lineW, measurePixelText(l))
    val bw = max(46, lineW + 12)
    val bh = lines.size * 7 + 7

    val anchorX = narutoX.roundToInt()
    val bx = (anchorX - bw / 2).coerceIn(5, W - bw - 5)
    val minY = if (koText.isNotEmpty()) 48 else 30
    val targetBottom = max(minY + bh, narutoY.roundToInt() - 40)
    val by = (targetBottom - bh).coerceIn(minY, 118 - bh)

    val accentBar = if (outcome == "pain-wins" || (outcome == "ongoing" && narutoHp < painHp)) {
      0xffcc1f30.toInt()
    } else {
      0xfff57c20.toInt()
    }

    fillRect(bx + 1, by, bw - 2, bh, C_INK)
    fillRect(bx, by + 1, bw, bh - 2, C_INK)
    fillRect(bx + 2, by + 1, bw - 4, bh - 2, C_PAPER)
    fillRect(bx + 1, by + 2, bw - 2, bh - 4, C_PAPER)
    fillRect(bx + 2, by + 2, 2, bh - 4, accentBar)
    fillRect(bx + 4, by + bh - 2, bw - 6, 1, 0xffd9d2c5.toInt())

    val tailX = anchorX.coerceIn(bx + 8, bx + bw - 10)
    fillRect(tailX - 2, by + bh, 5, 2, C_INK)
    fillRect(tailX - 1, by + bh + 2, 3, 2, C_INK)
    fillRect(tailX, by + bh + 4, 2, 1, C_INK)
    fillRect(tailX - 1, by + bh - 1, 3, 2, C_PAPER)
    fillRect(tailX, by + bh + 1, 2, 2, C_PAPER)

    var ty = by + 4
    for (line in lines) {
      drawPixelText(line, bx + 7, ty, 0xff19152c.toInt(), ALIGN_LEFT, null)
      ty += 7
    }
  }

  private fun drawOutcomeBanner(outcome: String) {
    if (koFlash > 0.15f) {
      val a = min(166, (koFlash * 166f).roundToInt())
      fillRect(0, 27, W, H - 27, Color.argb(a, 255, 255, 255))
    }

    val showStamp = mode == "naruto-victory-loop" ||
      mode == "pain-victory-loop" ||
      (mode == "naruto-finale" && modeTime >= 0.85f) ||
      (mode == "pain-finale" && modeTime >= 0.55f)
    if (!showStamp) return

    val isKoBurst = (mode == "naruto-finale" && modeTime < 1.32f) ||
      (mode == "pain-finale" && modeTime < 1.05f)
    val label = when {
      isKoBurst -> "K.O.!"
      outcome == "naruto-wins" -> "NARUTO WINS!"
      else -> "PAIN WINS"
    }
    val fg = when {
      isKoBurst -> Color.WHITE
      outcome == "naruto-wins" -> C_GOLD_HI
      else -> 0xffd9b8ff.toInt()
    }
    val border = if (outcome == "naruto-wins") 0xfff57c20.toInt() else 0xff8c56d8.toInt()
    val bw = measurePixelText(label) + 16
    val bx = (W - bw) / 2
    val by = 31

    fillRect(bx, by, bw, 13, C_INK)
    fillRect(bx + 1, by + 1, bw - 2, 11, border)
    fillRect(bx + 2, by + 2, bw - 4, 9, 0xff1b152b.toInt())
    drawPixelText(label, W / 2, by + 4, fg, ALIGN_CENTER, C_INK)
  }

  private fun drawSprite(
    rows: Array<String>,
    centerX: Float,
    bottomY: Float,
    flashWhite: Boolean,
    alphaFrac: Float
  ) {
    val spH = rows.size
    val spW = rows[0].length
    val x0 = centerX.roundToInt() - spW / 2
    val y0 = bottomY.roundToInt() - spH
    val alpha = (alphaFrac * 255f).roundToInt().coerceIn(0, 255)

    for (r in 0 until spH) {
      val line = rows[r]
      var c = 0
      while (c < spW) {
        val ch = line[c]
        if (ch == '.') {
          c++
          continue
        }
        var end = c + 1
        while (end < spW && line[end] == ch) end++
        val base = if (flashWhite) Color.WHITE else paletteColor(ch)
        if (base != 0) {
          p.color = if (alpha < 255) {
            Color.argb(alpha, Color.red(base), Color.green(base), Color.blue(base))
          } else {
            base
          }
          bufCanvas.drawRect(
            (x0 + c).toFloat(),
            (y0 + r).toFloat(),
            (x0 + end).toFloat(),
            (y0 + r + 1).toFloat(),
            p
          )
        }
        c = end
      }
    }
  }

  private fun glyphAdvance(ch: Char): Int = when (ch) {
    'i', 'l', '!', '.', ',', '\'', ':' -> 3
    ' ' -> 3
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
      if (cur.isEmpty() || measurePixelText(test) <= maxWidth) {
        cur = test
      } else {
        lines.add(cur)
        cur = word
      }
    }
    if (cur.isNotEmpty()) lines.add(cur)
    return lines
  }

  private fun drawPixelText(
    text: String,
    x: Int,
    y: Int,
    color: Int,
    align: Int,
    shadowColor: Int?
  ) {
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
            bufCanvas.drawRect(
              (cx + gx).toFloat(),
              (baseY + gy).toFloat(),
              (cx + gx + 1).toFloat(),
              (baseY + gy + 1).toFloat(),
              p
            )
          }
        }
      }
      cx += glyphAdvance(ch)
    }
  }

  private fun lerp(a: Float, b: Float, t: Float): Float {
    val f = t.coerceIn(0f, 1f)
    return a + (b - a) * f
  }

  companion object {
    const val W = 300
    const val H = 200
    private const val GROUND_Y = 166
    private const val ALIGN_LEFT = 0
    private const val ALIGN_CENTER = 1
    private const val ALIGN_RIGHT = 2

    private val C_INK = 0xff14101c.toInt()
    private val C_PAPER = 0xfff7f4eb.toInt()
    private val C_GOLD_HI = 0xffffe866.toInt()
    private val C_CYAN = 0xff55d8ff.toInt()
    private val C_VIOLET = 0xffc9a6ff.toInt()

    private val SPARKS_GOLD = intArrayOf(0xffffd23f.toInt(), 0xffff9c38.toInt(), Color.WHITE)
    private val SPARKS_CYAN = intArrayOf(0xff55d8ff.toInt(), 0xffb8f5ff.toInt(), Color.WHITE, 0xffffe866.toInt())
    private val SPARKS_PURPLE = intArrayOf(0xffc9a6ff.toInt(), 0xff8c56d8.toInt(), Color.WHITE)
    private val TWILIGHT_STARS = arrayOf(
      intArrayOf(24, 33), intArrayOf(58, 41), intArrayOf(94, 31), intArrayOf(134, 37),
      intArrayOf(176, 32), intArrayOf(214, 39), intArrayOf(252, 34), intArrayOf(282, 43),
      intArrayOf(42, 54), intArrayOf(116, 52), intArrayOf(198, 56), intArrayOf(268, 58)
    )

    private fun paletteColor(ch: Char): Int = when (ch) {
      'k' -> 0xff14101c.toInt()
      'w' -> 0xfff7f4eb.toInt()
      'm' -> 0xff8b95ad.toInt()
      'n' -> 0xffd2dced.toInt()
      's' -> 0xfff6caa6.toInt()
      'd' -> 0xffcf936e.toInt()
      'p' -> 0xffe6e0f0.toInt()
      'q' -> 0xffb4aac6.toInt()
      'y' -> 0xfff4b41b.toInt()
      'Y' -> 0xffffe866.toInt()
      'h' -> 0xffb56f12.toInt()
      'b' -> 0xff202538.toInt()
      'B' -> 0xff3a425e.toInt()
      'o' -> 0xffff7a1a.toInt()
      'O' -> 0xffffad42.toInt()
      'r' -> 0xffc44210.toInt()
      'e' -> 0xff3399ff.toInt()
      'g' -> 0xffe57b32.toInt()
      'G' -> 0xffffa854.toInt()
      't' -> 0xff943e14.toInt()
      'a' -> 0xff1b1926.toInt()
      'A' -> 0xff34304a.toInt()
      'c' -> 0xffcc1f30.toInt()
      'C' -> 0xffff4757.toInt()
      'v' -> 0xffbfa2ff.toInt()
      'V' -> 0xff7c52c9.toInt()
      'z' -> 0xff47d7ff.toInt()
      'Z' -> 0xffc7f8ff.toInt()
      else -> 0
    }

    private fun narutoSprite(pose: String): Array<String> = when (pose) {
      "idle1" -> NARUTO_IDLE1
      "dash" -> NARUTO_DASH
      "strike" -> NARUTO_STRIKE
      "hurt" -> NARUTO_HURT
      "victory" -> NARUTO_VICTORY
      "down" -> NARUTO_DOWN
      else -> NARUTO_IDLE0
    }

    private fun painSprite(pose: String): Array<String> = when (pose) {
      "idle1" -> PAIN_IDLE1
      "advance" -> PAIN_ADVANCE
      "attack" -> PAIN_ATTACK
      "hurt" -> PAIN_HURT
      "victory" -> PAIN_VICTORY
      "down" -> PAIN_DOWN
      else -> PAIN_IDLE0
    }

    private val NARUTO_IDLE0 = arrayOf(
      ".........k..k..k............",
      "........kYkkykkYk...........",
      ".......kYYyyyyyYYk..........",
      "......kYyyyyyyyyYYk.........",
      ".....khyyYYYYYyyyyhk........",
      ".....kbbbbbbbbbbbbk.........",
      "....kBbbmmnnnnmmbbBk........",
      ".....kbbmmkmmkmmbbk.........",
      "......khhssssssssk..........",
      "......kssskssskssk..........",
      ".....kskekssssskek..........",
      ".....ksddssssssddsk.........",
      "......kssdwwwwdssk..........",
      ".......kssssssssk...........",
      "......kbwwkkkkwwbk..........",
      "....kkOBbbbbbbbBOkk.........",
      "...kOObBBBBBBBBBboOk........",
      "..kOorbBbBBBBBBbBroOk.......",
      "..ksskbBbbbrrbbbBkssk.......",
      "..kdk.kbbbbbbbbbbk.kdk......",
      "......koooooooook...........",
      "......korrrrrrrok...........",
      "......koooookooook..........",
      "......koook..kwwok..........",
      "......koork..kwwrk..........",
      ".....koook....koook.........",
      ".....kork......kork.........",
      ".....koork....koork.........",
      ".....kork......kork.........",
      ".....kssbk....kssbk.........",
      "....kbbssk....kbbssk........",
      "....kbbbbk....kbbbbk........",
      "....kkkkkk....kkkkkk........",
      "............................"
    )

    private val NARUTO_IDLE1 = arrayOf(
      "............................",
      ".........k..k..k............",
      "........kYkkykkYk...........",
      ".......kYYyyyyyYYk..........",
      "......kYyyyyyyyyYYk.........",
      ".....khyyYYYYYyyyyhk........",
      ".....kbbbbbbbbbbbbk.........",
      "....kBbbmmnnnnmmbbBk........",
      ".....kbbmmkmmkmmbbk.........",
      "......khhssssssssk..........",
      "......kssskssskssk..........",
      ".....kskekssssskek..........",
      ".....ksddssssssddsk.........",
      "......kssdwwwwdssk..........",
      "......kbwwkkkkwwbk..........",
      "....kkOBbbbbbbbBOkk.........",
      "...kOObBBBBBBBBBboOkk.......",
      "..kOorbBbBBBBBBbBrsssk......",
      "..ksskbBbbbrrbbbBkdkk.......",
      "..kdk.kbbbbbbbbbbk..........",
      "......koooooooook...........",
      "......korrrrrrrok...........",
      "......koooookooook..........",
      "......koook..kwwok..........",
      ".....koook....kwwrk.........",
      ".....kork......koook........",
      "....koook......koork........",
      "....kork........kork........",
      "....kssbk......kssbk........",
      "...kbbssk......kbbssk.......",
      "...kbbbbk......kbbbbk.......",
      "...kkkkkk......kkkkkk.......",
      "............................",
      "............................"
    )

    private val NARUTO_DASH = arrayOf(
      "............................",
      "............................",
      "...........k..k..k..........",
      "..........kYkkykkYk.........",
      ".........kYYyyyyyYYk........",
      "........khyyYYYYYyyhk.......",
      "........kbbbbbbbbbbbk.......",
      ".....kkkBbbmmnnnmmbbBk......",
      "....kbbb.kbbmmkmmkbbk.......",
      "........khhssssssssk........",
      "........kssskssskssk........",
      ".......kskekssssskek........",
      ".......ksddssssssddsk.......",
      "........kssddwwddssk........",
      "......kkbwwkkkkwwbk.........",
      "....kOOBbbbbbbbBOk..........",
      "...kOOrbBBBBBBBBboOkk.......",
      "..kssskbbbbbrrbbbBsssk......",
      "...kdk.kbbbbbbbbbBkdk.......",
      "......koooooooook...........",
      ".....korrrrrrrok............",
      "....koooookooook............",
      "...koook....kwwok...........",
      "..kork.......kwwrk..........",
      ".koork........koook.........",
      ".kssbk.........koork........",
      "kbbssk.........kork.........",
      "kbbbbk.........kssbk........",
      "kkkkkk........kbbssk........",
      "..............kbbbbk........",
      "..............kkkkkk........",
      "............................",
      "............................",
      "............................"
    )

    private val NARUTO_STRIKE = arrayOf(
      "............................",
      "...........k..k..k..........",
      "..........kYkkykkYk.........",
      ".........kYYyyyyyYYk........",
      "........khyyYYYYYyyhk.......",
      "........kbbbbbbbbbbbk.......",
      "....kkkkBbbmmnnnmmbbBk......",
      "...kbbb..kbbmmkmmkbbk.......",
      "........khhssssssssk........",
      "........kssskssskssk........",
      ".......kskekssssskek........",
      ".......ksddsswwssddsk.......",
      "........kssddddddssk........",
      ".......kbwwkkkkwwbk.........",
      ".....kkOBbbbbbbbBOkkkk......",
      "....kOObBBBBBBBBBoOoooOsk...",
      "...kOorkbBBBBBBBBbbbbssdk...",
      "...ksskkbbbbbrrbbbkkkkkk....",
      "....kdk.kbbbbbbbbbk.........",
      ".......koooooooook..........",
      "......korrrrrrrok...........",
      ".....koooookooook...........",
      "....koook....kwwook.........",
      "...kork.......kwwrk.........",
      "..koork........koook........",
      ".kork...........koork.......",
      ".kssbk..........kork........",
      "kbbssk..........kssbk.......",
      "kbbbbk.........kbbssk.......",
      "kkkkkk.........kbbbbk.......",
      "...............kkkkkk.......",
      "............................",
      "............................",
      "............................"
    )

    private val NARUTO_HURT = arrayOf(
      "............................",
      ".....k..k..k................",
      "....kYkkykkYk...............",
      "...kYYyyyyyYYk..............",
      "..khyyYYYYYyyhk.............",
      "..kbbbbbbbbbbbk.............",
      ".kBbbmmnnnmmbbBk............",
      "..kbbmmkmmkbbk..............",
      "...khhssssssssk.............",
      "...kskksssskksk.............",
      "..ksddssssssddsk............",
      "..ksddsswwssddsk............",
      "...kssddddddssk.............",
      "....kbwwkkwwbk..............",
      "..kkOBbbbbbbBOkk............",
      ".kOObBBBBBBBBboOk...........",
      "ksskkbBBBBBBbBrsssk.........",
      "kdk.kbbbbbbbbbkdkk..........",
      ".....kbbbbbbbk..............",
      ".....koooooook..............",
      ".....korrrrrok..............",
      "....koooookoook.............",
      "....koork..kwwok............",
      "...koook....kwwrk...........",
      "...kork......koork..........",
      "..koork.......kork..........",
      "..kssbk.......kssbk.........",
      ".kbbssk......kbbssk.........",
      ".kbbbbk......kbbbbk.........",
      ".kkkkkk......kkkkkk.........",
      "............................",
      "............................",
      "............................",
      "............................"
    )

    private val NARUTO_VICTORY = arrayOf(
      "...................kssk.....",
      "........k..k..k...kssdk.....",
      ".......kYkkykkYk..kOOk......",
      "......kYYyyyyyYYkkOOrk......",
      ".....khyyYYYYYyyhkOOk.......",
      ".....kbbbbbbbbbbbkOrk.......",
      "....kBbbmmnnnnmmbBOk........",
      ".....kbbmmkmmkmmbbk.........",
      "......khhssssssssk..........",
      "......kssskssskssk..........",
      ".....kskekssssskek..........",
      ".....ksddsswwwwsddsk........",
      "......kssddssddssk..........",
      "......kbwwkkkkwwbk..........",
      "....kkOBbbbbbbbBOk..........",
      "...kOObBBBBBBBBbOk..........",
      "..kOorbBbBBBBBBbBk..........",
      "..ksskbBbbbrrbbbbk..........",
      "..kdk.kbbbbbbbbbbk..........",
      "......koooooooook...........",
      "......korrrrrrrok...........",
      "......koooookooook..........",
      "......koork..kwwok..........",
      ".....koook....kwwrk.........",
      ".....kork......koork........",
      ".....koork.....kork.........",
      ".....kork......koork........",
      ".....kssbk.....kssbk........",
      "....kbbssk....kbbssk........",
      "....kbbbbk....kbbbbk........",
      "....kkkkkk....kkkkkk........",
      "............................",
      "............................",
      "............................"
    )

    private val NARUTO_DOWN = arrayOf(
      "............................",
      "............................",
      "............................",
      "............................",
      "............................",
      "............................",
      "............................",
      "............................",
      "............................",
      "............................",
      "............................",
      "............................",
      "............................",
      "............................",
      "............................",
      "............................",
      "............................",
      "............................",
      "............................",
      "............................",
      "............................",
      "............................",
      "............................",
      ".....k.k....................",
      "...kYYyYyk..................",
      "..khyyyyyyk...kkkkkk........",
      "..kbbmnmbhskkObbbbboOkkk....",
      "..kssdkssssskBBBBbboooooo...",
      "...kssddkssdkbbbbbrroooook..",
      "....kkkkkkkkbbbbbboorwwork..",
      ".......kssdkbbbbboooowwok...",
      "........kkkkkkkkkbbkkbbk....",
      ".................kkkkkkkk...",
      "............................"
    )

    private val PAIN_IDLE0 = arrayOf(
      "...........k..k..k..........",
      "..........kGkkGkkgk.........",
      ".........kGGgggggGGk........",
      "........kGggggggggtGk.......",
      ".......ktggGGGGgggttk.......",
      "........kbbbbbbbbbbk........",
      ".......kBbbmmnnnmmbbk.......",
      "........kbbmmkmmkbbk........",
      ".......kppppppppppqpk.......",
      ".......kpvVkpppppvVpk.......",
      ".......kpvvppppppvvpk.......",
      "......kccppppqkqqppcck......",
      "......kCccpppddpppccCk......",
      "......kacccpppppppccack.....",
      ".....kaaaccckkpkkcccaAAk....",
      "....kaAAAaaaacccaaaaAAAak...",
      "....kaaaaawwwccaawwaaAAak...",
      "...kpaaaawCCCcwawCCcwaaaak..",
      "...kqk.kaawccwkaawccwaaAAk..",
      ".......kaaawwaaaawwaaaaak...",
      ".......kaAAAAAAAAaaaaAAak...",
      "......kaaawwwaaaawwcaaaaak..",
      "......kaaawCCcwaawCCcaaaak..",
      "......kaAAwwccwaaawwaAAAak..",
      ".....kaaaaawwaaaaaaaaaaAAk..",
      ".....kaaAAAAAAAAaaaaaaaAAk..",
      ".....kaaaaaaaaaawwwaaaaaaak.",
      ".....kaAAaaAAaaawCCcaaaaAAk.",
      "......kaaaaaaaaaawwaaaaaaak.",
      "......kccaaaaaaaaaaaaaaacck.",
      ".......kkkbbbkkkkkkbbbkkkk..",
      ".........kppbk....kppbk.....",
      ".........kkkkk....kkkkk.....",
      "............................"
    )

    private val PAIN_IDLE1 = arrayOf(
      "............................",
      "...........k..k..k..........",
      "..........kGkkGkkgk.........",
      ".........kGGgggggGGk........",
      "........kGggggggggtGk.......",
      ".......ktggGGGGgggttk.......",
      "........kbbbbbbbbbbk........",
      ".......kBbbmmnnnmmbbk.......",
      "........kbbmmkmmkbbk........",
      ".......kppppppppppqpk.......",
      ".......kpvVkpppppvVpk.......",
      ".......kpvvppppppvvpk.......",
      "......kccppppqkqqppcck......",
      "......kCccpppddpppccCk......",
      "......kacccpppppppccack.....",
      ".....kaaaccckkpkkcccaAAk....",
      "....kaAAAaaaacccaaaaAAAak...",
      "....kaaaaawwwccaawwaaAAak...",
      "...kpaaaawCCCcwawCCcwaaaak..",
      "...kqk.kaawccwkaawccwaaAAk..",
      ".......kaaawwaaaawwaaaaak...",
      ".......kaAAAAAAAAaaaaAAak...",
      "......kaaawwwaaaawwcaaaaak..",
      "......kaaawCCcwaawCCcaaaak..",
      "......kaAAwwccwaaawwaAAAak..",
      ".....kaaaaawwaaaaaaaaaaAAk..",
      ".....kaaAAAAAAAAaaaaaaaAAk..",
      ".....kaaaaaaaaaawwwaaaaaaak.",
      ".....kaAAaaAAaaawCCcaaaaAAk.",
      "......kaaaaaaaaaawwaaaaaaak.",
      "......kccaaaaaaaaaaaaaaacck.",
      ".......kkkbbbkkkkkkbbbkkkk..",
      ".........kppbk....kppbk.....",
      ".........kkkkk....kkkkk....."
    )

    private val PAIN_ADVANCE = arrayOf(
      "............................",
      ".........k..k..k............",
      "........kGkkGkkgk...........",
      ".......kGGgggggGGk..........",
      "......ktggGGGGgggttk........",
      ".......kbbbbbbbbbbk.........",
      "......kBbbmmnnnmmbbk........",
      ".......kbbmmkmmkbbk.........",
      "......kppppppppppqpk........",
      "......kpvVkpppppvVpk........",
      "......kpvvppppppvvpk........",
      ".....kccppppqkqqppcck.......",
      ".....kCccpppddpppccCk.......",
      "..kkkkacccpppppppccack......",
      ".kppppaaaccckkpkkcccaAAkk...",
      ".kqqqaaaawwwccaawwaaAAAAak..",
      "......kaawCCCcwawCCcwaAAAak.",
      "......kaAAwccwkaawccwaAAAak.",
      "......kaaaawwaaaawwaaAAaaak.",
      "......kaaAAAAAAAAaaaaAAAaak.",
      ".......kaaawwwaaaawwcaAAaak.",
      ".......kaaawCCcwaawCCcaAAak.",
      ".......kaAAwwccwaaawwaAAAak.",
      ".......kaaaaawwaaaaaaaaaaak.",
      ".......kaaAAAAAAAAaaaaaaaak.",
      "........kaaaaaaaaawwwaaaaak.",
      "........kaAAaaAAaaawCCcaaaak",
      ".........kaaaaaaaaaawwaaaak.",
      ".........kccaaaaaaaaaaaacck.",
      "..........kkkbbbkkkkbbbkkk..",
      "............kppbk..kppbk....",
      "............kkkkk..kkkkk....",
      "............................",
      "............................"
    )

    private val PAIN_ATTACK = arrayOf(
      "............................",
      "..........k..k..k...........",
      ".........kGkkGkkgk..........",
      "........kGGgggggGGk.........",
      ".......ktggGGGGgggttk.......",
      "........kbbbbbbbbbbk........",
      ".......kBbbmmnnnmmbbk.......",
      "........kbbmmkmmkbbk........",
      ".......kppppppppppqpk.......",
      ".......kpvVkpppppvVpk.......",
      ".......kpvvppppppvvpk.......",
      "......kccppppqkqqppcck......",
      "kkkk..kCccpppddpppccCk......",
      "kpppkkacccpppppppccack......",
      "kqqkaaaaaccckkpkkcccaAAkk...",
      "kkkkaAAAaaaacccaaaaAAAAak...",
      "....kaaaawwwccaawwaaAAAAak..",
      "....kaaawCCCcwawCCcwaAAAak..",
      ".....kaAAwccwkaawccwaAAAak..",
      ".....kaaaawwaaaawwaaAAaaak..",
      ".....kaaAAAAAAAAaaaaAAAaak..",
      "......kaaawwwaaaawwcaAAaak..",
      "......kaaawCCcwaawCCcaAAak..",
      "......kaAAwwccwaaawwaAAAak..",
      ".......kaaaaawwaaaaaaaaaaak.",
      ".......kaaAAAAAAAAaaaaaaaak.",
      ".......kaaaaaaaaawwwaaaaak..",
      ".......kaAAaaAAaawCCcaaaak..",
      "........kaaaaaaaaaawwaaaak..",
      "........kccaaaaaaaaaaacck...",
      ".........kkkbbbkkkkbbbkkk...",
      "...........kppbk..kppbk.....",
      "...........kkkkk..kkkkk.....",
      "............................"
    )

    private val PAIN_HURT = arrayOf(
      "............................",
      "..............k..k..k.......",
      ".............kGkkGkkgk......",
      "............kGGgggggGGk.....",
      "...........ktggGGGGgggttk...",
      "............kbbbbbbbbbbk....",
      "...........kBbbmmnnnmmbbk...",
      "............kbbmmkmmkbbk....",
      "...........kppppppppppqpk...",
      "...........kpkkppppppkkpk...",
      "..........kppqqkpkqqpppk....",
      ".........kccppqqkkkkkppcck..",
      ".........kCccpppppppppccCk..",
      ".........kaccckkpkkcccack...",
      "........kaAAAaaaacccaaaaAAk.",
      ".......kaaaaawwwccaawwaaAAk.",
      "......kpaaaawCCCcwawCCcwaaak",
      "......kqk.kaawccwkaawccwaaak",
      "..........kaaawwaaaawwaaaak.",
      "..........kaAAAAAAAAaaaaAAk.",
      ".........kaaawwwaaaawwcaaaak",
      ".........kaaawCCcwaawCCcaaak",
      ".........kaAAwwccwaaawwaAAak",
      "........kaaaaawwaaaaaaaaaaak",
      "........kaaAAAAAAAAaaaaaaAAk",
      "........kaaaaaaaaaawwwaaaaak",
      "........kaAAaaAAaaawCCcaaaak",
      ".........kaaaaaaaaaawwaaaaak",
      ".........kccaaaaaaaaaaaacck.",
      "..........kkkbbbkkkkkkbbbkk.",
      "............kppbk....kppbk..",
      "............kkkkk....kkkkk..",
      "............................",
      "............................"
    )

    private val PAIN_VICTORY = arrayOf(
      "...........k..k..k..........",
      "..........kGkkGkkgk.........",
      ".........kGGgggggGGk........",
      "........kGggggggggtGk.......",
      ".......ktggGGGGgggttk.......",
      "........kbbbbbbbbbbk........",
      ".......kBbbmmnnnmmbbk.......",
      "........kbbmmkmmkbbk........",
      ".......kppppppppppqpk.......",
      ".......kpvVkpppppvVpk.......",
      ".......kpvvppppppvvpk.......",
      "......kccppppqkqqppcck......",
      "......kCccpppddpppccCk......",
      "..kkk.kacccpppppppccack.kkk.",
      ".kppkkaaaaaccckkpkkcccaakppk",
      "kqqkaAAAaaaacccaaaaAAAAakqqk",
      "kkk.kaaaawwwccaawwaaAAak.kkk",
      "....kaaaawCCCcwawCCcwaak....",
      ".....kaAAwccwkaawccwaAAk....",
      ".....kaaaawwaaaawwaaaaak....",
      ".....kaaAAAAAAAAaaaaAAak....",
      "....kaaaawwwaaaawwcaaaaak...",
      "....kaaaawCCcwaawCCcaaaak...",
      "....kaaAAwwccwaaawwaAAAak...",
      "...kaaaaaawwaaaaaaaaaaaAAk..",
      "...kaaaAAAAAAAAaaaaaaaaAAk..",
      "...kaaaaaaaaaaawwwaaaaaaaak.",
      "...kaaAAaaAAaaawCCcaaaaaAAk.",
      "....kaaaaaaaaaaawwaaaaaaaak.",
      "....kccaaaaaaaaaaaaaaaaacck.",
      ".....kkkbbbkkkkkkkkbbbkkkk..",
      ".......kppbk......kppbk.....",
      ".......kkkkk......kkkkk.....",
      "............................"
    )

    private val PAIN_DOWN = arrayOf(
      "............................",
      "............................",
      "............................",
      "............................",
      "............................",
      "............................",
      "............................",
      "............................",
      "............................",
      "............................",
      "............................",
      "............................",
      "............................",
      "............................",
      "............................",
      "............................",
      "............................",
      "............................",
      "............................",
      "............................",
      "............................",
      "............................",
      "............................",
      "..................k.k.......",
      ".................kGGgGk.....",
      "......kkkkkk....kggggggtk...",
      "...kccaaaaaaaaackbbmnmbbk...",
      "..kaaawwaawwCCcaaappkqppk...",
      ".kaaaCCcaaawccaaaaqqkppk....",
      ".kaaawwaaAAAAaaaaaaaaack....",
      "..kppbaaaaaaaaaaaccaack.....",
      "...kkkkkkkkkkkkkkkkkkk......",
      "............................",
      "............................"
    )

    private val NARUTO_PORTRAIT = arrayOf(
      "....k..k..k...",
      "...kYkkykkYk..",
      "..kYYyyyyyYYk.",
      ".khyyYYYYYyyhk",
      ".kbbbbbbbbbbk.",
      ".kbbmmnnmmbbk.",
      ".khhssssssshk.",
      ".kskekssskek..",
      ".ksrrsddsrrsk.",
      "..kssddddssk..",
      "..kbwwkkwwbk..",
      ".kOObBBBBboOk.",
      ".kOorbBbbBrOk.",
      ".kkkkkkkkkkkk."
    )

    private val PAIN_PORTRAIT = arrayOf(
      "....k..k..k...",
      "...kGkkgkkGk..",
      "..kGGgggggGGk.",
      ".ktggGGGGggtk.",
      "..kbbbbbbbbk..",
      "..kbbmnkmbbk..",
      ".kppppppppqpk.",
      ".kpvVkpppvVpk.",
      ".kpppqkpqpppk.",
      "kccpppddpppcck",
      "kaacccppcccaak",
      "kaaawwccwwaaak",
      "kaawCCcaawCCck",
      "kkkkkkkkkkkkkk"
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
