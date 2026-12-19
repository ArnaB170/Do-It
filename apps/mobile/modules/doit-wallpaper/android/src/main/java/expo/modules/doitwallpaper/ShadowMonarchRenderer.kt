package expo.modules.doitwallpaper

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.RectF
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Native 60fps 16-bit pixel-art "Shadow Monarch" renderer for the Android Live Wallpaper service.
 * Draws onto a reusable 300x200 software framebuffer (`ARGB_8888`) and blits with nearest-neighbor
 * filtering (`isFilterBitmap = false`) so every sprite, reflection, and System HUD pixel stays razor-sharp.
 * Mirrors `shadow-monarch-logic.ts`, `shadow-monarch-sprites.ts`, and `shadow-monarch-render.ts`.
 */
class ShadowMonarchRenderer {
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
  @Volatile private var pendingWakeFlare = false
  @Volatile private var pendingTouchRipple = false
  @Volatile private var pendingTouchX = W / 2f
  @Volatile private var pendingTouchY = GROUND_Y.toFloat()

  private var trackedTaskId: String? = null
  private var prevDoneCount = 0
  private var prevProgress = 0.0
  private var prevUnlocked = 0
  private var prevRank = "E"
  private var prevTier = "dormant"

  private var elapsed = 0f
  private var raidCycle = 0f
  private var monarchX = 96f
  private var monarchPose = "hoodie0"

  private var enemyX = 236f
  private var enemyHurtTimer = 0f
  private var enemyRespawnTimer = 0f
  private var assassinBlinkTimer = 0f
  private var assassinStrikeX = 222
  private var tankPulseTimer = 0f
  private var knightSlashTimer = 0f
  private var mageCastTimer = 0f
  private var wyvernX = 120
  private var wyvernY = 68

  private var ariseTimer = 0f
  private var hitStopTimer = 0f
  private var invertFlashTimer = 0f
  private var crossSlashTimer = 0f
  private var pillarX = 192
  private var pillarTimer = 0f
  private var poolRadius = 0f

  private var finaleTimer = 0f
  private var statueShattered = false
  private var statueCrackProgress = 0f
  private var gateShattered = false

  private var wakeFlareTimer = 0f
  private var shakeMag = 0f
  private var flashAlpha = 0f
  private var progressVis = 0f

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
    val x: Float,
    val y: Float,
    val pose: String,
    var alpha: Float
  )

  private data class Projectile(
    val kind: Int, // 0 crescent, 1 arcane, 2 wyvern-flame
    var x: Float,
    var y: Float,
    val vx: Float,
    val vy: Float,
    var life: Float,
    val maxLife: Float
  )

  private data class Shard(
    var x: Float,
    var y: Float,
    var vx: Float,
    var vy: Float,
    val size: Int,
    val color: Int,
    val crystal: Boolean,
    var life: Float,
    val maxLife: Float
  )

  private data class Ripple(
    val x: Int,
    val y: Int,
    var progress: Float,
    val color: Int
  )

  private val particles = ArrayList<Particle>(64)
  private val popups = ArrayList<Popup>(8)
  private val afterimages = ArrayList<Afterimage>(8)
  private val projectiles = ArrayList<Projectile>(12)
  private val shards = ArrayList<Shard>(52)
  private val ripples = ArrayList<Ripple>(6)

  /** Queues a 0.5s Sovereign Wake Eye-Flare + aura pulse when the lock screen wakes. */
  fun onScreenWake() {
    pendingWakeFlare = true
  }

  /** Queues a violet/cyan shadow ripple ring on the obsidian cavern floor at normalized scene coords. */
  fun onTouch(normX: Float, normY: Float) {
    pendingTouchX = (normX.coerceIn(0f, 1f) * W)
    pendingTouchY = (normY.coerceIn(0f, 1f) * H)
    pendingTouchRipple = true
  }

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
    val pace = if (d.pace.isFinite()) d.pace else progress - timeUsed
    val doneCount = max(0, d.doneCount)
    val total = max(0, d.total)

    val unlocked = when {
      d.finale -> 5
      doneCount <= 0 && progress <= 0.0 -> 0
      total >= 5 -> min(5, if (doneCount > 0) doneCount else ceil(progress * 5.0).toInt())
      else -> min(5, max(1, (progress * 5.0).roundToInt()))
    }
    val sovereignTier = if (d.finale || total >= 5) max(0, doneCount - 5) else 0
    val rank = when {
      d.finale || unlocked >= 5 -> "MONARCH"
      unlocked == 0 -> "E"
      unlocked == 1 -> "C"
      unlocked == 2 -> "B"
      unlocked == 3 -> "A"
      else -> "S"
    }
    val overdue = !d.finale && timeUsed >= 1.0
    val redGate = !d.finale && (overdue || pace < -0.15 || timeUsed >= 0.85)
    val tier = when {
      d.finale -> "complete"
      overdue -> "overdue"
      unlocked == 0 && progress <= 0.0 -> "dormant"
      else -> "raid"
    }

    if (pendingWakeFlare) {
      pendingWakeFlare = false
      if (!calmMode) {
        wakeFlareTimer = 0.5f
        addRipple(monarchX.roundToInt(), GROUND_Y, C_CYAN)
      }
    }
    if (pendingTouchRipple) {
      pendingTouchRipple = false
      if (!calmMode) {
        val rx = pendingTouchX.roundToInt().coerceIn(16, W - 16)
        val ry = pendingTouchY.roundToInt().coerceIn(GROUND_Y, H - 8)
        addRipple(rx, ry, C_VIOLET)
      }
    }

    if (trackedTaskId != taskId) {
      trackedTaskId = taskId
      prevDoneCount = doneCount
      prevProgress = progress
      prevUnlocked = unlocked
      prevRank = rank
      prevTier = tier
      raidCycle = 0f
      monarchX = when (tier) {
        "complete" -> 150f
        "dormant" -> 96f
        else -> 112f
      }
      monarchPose = when (tier) {
        "complete" -> "sovereign0"
        "overdue" -> "hold"
        "dormant" -> "hoodie0"
        else -> "sovereign0"
      }
      progressVis = progress.toFloat()
      statueShattered = tier == "complete"
      gateShattered = tier == "complete"
      statueCrackProgress = if (tier == "complete") 1f else 0f
      ariseTimer = 0f
      finaleTimer = 0f
      pillarTimer = 0f
      poolRadius = 0f
      hitStopTimer = 0f
      invertFlashTimer = 0f
      crossSlashTimer = 0f
      flashAlpha = 0f
      particles.clear()
      popups.clear()
      afterimages.clear()
      projectiles.clear()
      shards.clear()
      ripples.clear()
    } else {
      val completedStep = doneCount > prevDoneCount || progress > prevProgress + 0.001
      if (calmMode) {
        progressVis = progress.toFloat()
        statueShattered = tier == "complete"
        gateShattered = tier == "complete"
        statueCrackProgress = if (tier == "complete") 1f else 0f
        monarchPose = when (tier) {
          "complete" -> "sovereign0"
          "overdue" -> "hold"
          "dormant" -> "hoodie0"
          else -> "sovereign0"
        }
      } else if (completedStep) {
        if (tier == "complete") triggerFinale()
        else triggerArise(unlocked > prevUnlocked, rank != prevRank, rank, unlocked, sovereignTier)
      } else if (tier == "complete" && prevTier != "complete") {
        triggerFinale()
      }
      prevDoneCount = doneCount
      prevProgress = progress
      prevUnlocked = unlocked
      prevRank = rank
      prevTier = tier
    }

    if (!calmMode) {
      stepSimulation(rawDt.coerceIn(0f, 0.05f), tier, progress.toFloat(), unlocked, sovereignTier, redGate)
    } else {
      progressVis = progress.toFloat()
    }

    drawFrame(tier, rank, unlocked, sovereignTier, redGate, calmMode)
    canvas.drawBitmap(buffer, srcRect, dest, blitPaint)
  }

  private fun addRipple(x: Int, y: Int, color: Int) {
    ripples.add(Ripple(x, y, 0.02f, color))
    if (ripples.size > 4) ripples.removeAt(0)
  }

  private fun triggerArise(newlySummoned: Boolean, rankedUp: Boolean, rank: String, unlocked: Int, sovereignTier: Int) {
    val names = arrayOf("BLADE KNIGHT", "IRON VANGUARD", "HIGH MAGE", "ASSASSIN", "SKY WYVERN")
    val gName = names[(unlocked - 1).coerceIn(0, 4)]

    ariseTimer = 2.4f
    hitStopTimer = 0.066f
    invertFlashTimer = 0.08f
    crossSlashTimer = 0.42f
    pillarX = (enemyX - 8f).roundToInt().coerceIn(166, 226)
    pillarTimer = 0f
    poolRadius = 8f
    enemyHurtTimer = 0.55f
    shakeMag = 5.4f
    flashAlpha = 0.55f

    val startX = monarchX
    val strikeX = max(118f, (pillarX - 34).toFloat())
    for (i in 0 until 4) {
      val f = i / 4f
      afterimages.add(Afterimage(startX + (strikeX - startX) * f, GROUND_Y.toFloat(), if (i % 2 == 0) "dash" else "slash", 0.72f - i * 0.14f))
    }
    monarchX = strikeX
    monarchPose = "slash"
    addRipple(pillarX, GROUND_Y, C_CYAN)

    val label = when {
      newlySummoned && rankedUp -> "+1 SHADOW - RANK $rank!"
      newlySummoned -> "+1 $gName!"
      else -> "SOVEREIGN +${max(1, sovereignTier)}!"
    }
    popups.add(Popup(label, (pillarX - 24).coerceIn(70, W - 70).toFloat(), (GROUND_Y - 70).toFloat(), C_CYAN, 0f, 1.75f))
    spawnBurst(pillarX.toFloat(), (GROUND_Y - 22).toFloat(), SPARKS_SHADOW, 20, 92f, 50f)
  }

  private fun triggerFinale() {
    ariseTimer = 0f
    finaleTimer = 2.5f
    hitStopTimer = 0.07f
    invertFlashTimer = 0.09f
    crossSlashTimer = 0.65f
    statueShattered = false
    gateShattered = false
    statueCrackProgress = 0.12f
    shakeMag = 6.8f
    flashAlpha = 0.85f
    projectiles.clear()
    addRipple(STATUE_X, GROUND_Y, C_GOLD)
    popups.add(Popup("RANK UP: MONARCH!", W / 2f, 92f, C_GOLD, 0f, 2.2f))
    spawnBurst(STATUE_X.toFloat(), (GROUND_Y - 52).toFloat(), SPARKS_FINALE, 26, 124f, 60f)
  }

  private fun shatterStatueAndGate() {
    if (statueShattered) return
    statueShattered = true
    gateShattered = true
    shakeMag = 7.6f
    flashAlpha = 0.92f
    addRipple(STATUE_X, GROUND_Y, C_GOLD)

    val stoneColors = intArrayOf(0xff292e4a.toInt(), 0xff444b6e.toInt(), 0xff5b6487.toInt(), 0xff181a33.toInt())
    val crystalColors = intArrayOf(C_CYAN, C_VIOLET, C_LAVENDER, C_GOLD)
    for (i in 0 until 48) {
      val isGate = i >= 38
      val baseX = if (isGate) GATE_X else STATUE_X
      val crystal = isGate || i % 3 == 0
      val ox = (i * 17) % 44 - 22
      val oy = (i * 29) % 80
      val angle = -PI.toFloat() * 0.12f - ((i * 13) % 24) * 0.035f
      val spd = (44 + (i * 23) % 98).toFloat()
      shards.add(
        Shard(
          x = (baseX + ox).toFloat(),
          y = (GROUND_Y - 12 - oy).toFloat(),
          vx = cos(angle) * spd * (if (isGate) 0.95f else if (ox >= 0) 0.95f else -0.9f),
          vy = -abs(sin(angle) * spd) - 22f,
          size = if (crystal) 3 else 3 + i % 3,
          color = if (crystal) crystalColors[i % crystalColors.size] else stoneColors[i % stoneColors.size],
          crystal = crystal,
          life = 0f,
          maxLife = 1.35f + (i % 5) * 0.2f
        )
      )
    }
  }

  private fun spawnBurst(x: Float, y: Float, colors: IntArray, count: Int, speed: Float, gravity: Float) {
    for (i in 0 until count) {
      val a = (PI.toFloat() * 2f * i) / count + ((elapsed * 11f + i) % 1f) * 0.35f
      val spd = speed * (0.45f + (((i * 19 + 7) % 10) / 10f) * 0.85f)
      particles.add(
        Particle(x, y, cos(a) * spd, sin(a) * spd - 18f, if (i % 3 == 0) 3 else 2, colors[i % colors.size], 0f, 0.4f + (i % 4) * 0.12f, gravity)
      )
    }
  }

  private fun stepSimulation(dt: Float, tier: String, progress: Float, unlocked: Int, sovereignTier: Int, redGate: Boolean) {
    elapsed += dt
    progressVis += (progress - progressVis) * (1f - exp(-dt * 10f))
    if (invertFlashTimer > 0f) invertFlashTimer = max(0f, invertFlashTimer - dt)
    if (wakeFlareTimer > 0f) wakeFlareTimer = max(0f, wakeFlareTimer - dt)
    if (hitStopTimer > 0f) {
      hitStopTimer = max(0f, hitStopTimer - dt)
      return
    }

    shakeMag = max(0f, shakeMag - dt * 15f)
    flashAlpha = max(0f, flashAlpha - dt * 2.3f)
    crossSlashTimer = max(0f, crossSlashTimer - dt)
    enemyHurtTimer = max(0f, enemyHurtTimer - dt)
    assassinBlinkTimer = max(0f, assassinBlinkTimer - dt)
    tankPulseTimer = max(0f, tankPulseTimer - dt)
    knightSlashTimer = max(0f, knightSlashTimer - dt)
    mageCastTimer = max(0f, mageCastTimer - dt)

    for (i in ripples.size - 1 downTo 0) {
      ripples[i].progress += dt * 1.65f
      if (ripples[i].progress >= 1f) ripples.removeAt(i)
    }
    for (i in afterimages.size - 1 downTo 0) {
      afterimages[i].alpha -= dt * 2.1f
      if (afterimages[i].alpha <= 0f) afterimages.removeAt(i)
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
      pop.y -= 14f * dt
      pop.life += dt
      if (pop.life >= pop.maxLife) popups.removeAt(i)
    }
    for (i in shards.size - 1 downTo 0) {
      val sh = shards[i]
      sh.vy += (if (sh.crystal) 36f else 148f) * dt
      sh.x += sh.vx * dt
      sh.y += sh.vy * dt
      if (sh.y > GROUND_Y && sh.vy > 0f) {
        sh.y = GROUND_Y.toFloat()
        sh.vy *= -0.3f
        sh.vx *= 0.72f
      }
      sh.life += dt
      if (sh.life >= sh.maxLife) shards.removeAt(i)
    }

    wyvernX = (138f + sin(elapsed * 0.9f) * 38f).roundToInt()
    wyvernY = (70f + cos(elapsed * 1.7f) * 6f).roundToInt()

    if (tier == "complete") {
      if (finaleTimer > 0f) {
        val prev = finaleTimer
        finaleTimer = max(0f, finaleTimer - dt)
        statueCrackProgress = ((2.5f - finaleTimer) / 1.15f).coerceIn(0f, 1f)
        monarchPose = if (finaleTimer > 1.35f) "arise" else "sovereign0"
        monarchX += (150f - monarchX) * min(1f, dt * 8f)
        if (prev > 1.35f && finaleTimer <= 1.35f) shatterStatueAndGate()
      } else {
        statueShattered = true
        gateShattered = true
        statueCrackProgress = 1f
        monarchX += (150f - monarchX) * min(1f, dt * 6f)
        monarchPose = if (sin(elapsed * 2.2f) >= 0f) "sovereign0" else "sovereign1"
      }
      if (floor((elapsed - dt) * 7f) != floor(elapsed * 7f)) {
        val col = when ((elapsed * 9f).toInt() % 3) {
          0 -> C_GOLD
          else -> if ((elapsed * 9f).toInt() % 2 == 0) C_CYAN else 0xffc77dff.toInt()
        }
        particles.add(Particle(28f + (elapsed * 97f) % 244f, (GROUND_Y - 2).toFloat(), ((elapsed * 31f) % 10f - 5f) * 1.2f, -(16f + (elapsed * 19f) % 15f), 2, col, 0f, 1.4f, -4f))
      }
      return
    }

    statueShattered = false
    gateShattered = false
    statueCrackProgress = 0f

    if (ariseTimer > 0f) {
      val prev = ariseTimer
      ariseTimer = max(0f, ariseTimer - dt)
      if (ariseTimer > 2.02f) {
        monarchPose = "slash"
        poolRadius = min(20f, poolRadius + dt * 40f)
      } else if (ariseTimer > 1.25f) {
        if (prev > 2.02f) shakeMag = max(shakeMag, 4.6f)
        monarchPose = "arise"
        poolRadius = min(34f, poolRadius + dt * 28f)
        if (floor(prev * 12f) != floor(ariseTimer * 12f)) {
          particles.add(Particle(pillarX - 24f + (elapsed * 83f) % 48f, (GROUND_Y - 1).toFloat(), 0f, -(30f + (elapsed * 29f) % 22f), 2, if ((elapsed * 14f).toInt() % 2 == 0) C_VIOLET else C_CYAN, 0f, 0.62f, -14f))
        }
      } else {
        if (prev > 1.25f) {
          pillarTimer = 1.25f
          shakeMag = max(shakeMag, 5.0f)
          flashAlpha = max(flashAlpha, 0.55f)
          spawnBurst(pillarX.toFloat(), (GROUND_Y - 18).toFloat(), SPARKS_FINALE, 18, 86f, 52f)
        }
        monarchPose = "arise"
        pillarTimer = max(0f, pillarTimer - dt)
        poolRadius = max(0f, poolRadius - dt * 24f)
      }
    } else {
      pillarTimer = max(0f, pillarTimer - dt)
      poolRadius = max(0f, poolRadius - dt * 32f)
    }

    if (tier == "dormant") {
      monarchX += (94f - monarchX) * min(1f, dt * 6f)
      monarchPose = if (sin(elapsed * 1.9f) >= 0f) "hoodie0" else "hoodie1"
      projectiles.clear()
      if (floor((elapsed - dt) * 4f) != floor(elapsed * 4f)) {
        particles.add(Particle(GATE_X - 12f + (elapsed * 41f) % 24f, GROUND_Y - 10f - (elapsed * 53f) % 52f, 7f + (elapsed * 13f) % 7f, -10f, 2, if (redGate) C_RED else C_CYAN, 0f, 0.9f, -4f))
      }
      return
    }

    if (tier == "overdue" && ariseTimer <= 0f) {
      monarchX += (104f - monarchX) * min(1f, dt * 5f)
      monarchPose = "hold"
      raidCycle += dt * 2.0f
    } else if (ariseTimer <= 0f) {
      val prevCycle = raidCycle
      raidCycle += dt * (2.6f + unlocked * 0.34f)
      monarchX += (112f - monarchX) * min(1f, dt * 6f)
      monarchPose = if (sin(raidCycle) >= 0f) "sovereign0" else "sovereign1"

      if (enemyRespawnTimer > 0f) {
        enemyRespawnTimer = max(0f, enemyRespawnTimer - dt)
        if (enemyRespawnTimer == 0f) enemyX = 264f
      } else if (enemyX > 218f) {
        enemyX = max(218f, enemyX - dt * 16f)
      }

      val prevTick = floor(prevCycle * 1.4f).toInt()
      val nextTick = floor(raidCycle * 1.4f).toInt()
      if (prevTick != nextTick && enemyRespawnTimer <= 0f) {
        when (abs(nextTick) % 5) {
          0 -> if (unlocked >= 1) {
            knightSlashTimer = 0.38f
            projectiles.add(Projectile(0, 158f, (GROUND_Y - 18).toFloat(), 145f, 0f, 0f, 0.72f))
          }
          1 -> if (unlocked >= 2) {
            tankPulseTimer = 0.52f
            addRipple(184, GROUND_Y, C_CYAN)
            spawnBurst(184f, (GROUND_Y - 14).toFloat(), intArrayOf(C_CYAN, C_VIOLET), 6, 40f, 38f)
          }
          2 -> if (unlocked >= 3) {
            mageCastTimer = 0.45f
            projectiles.add(Projectile(1, 76f, (GROUND_Y - 40).toFloat(), 162f, 12f, 0f, 0.95f))
            projectiles.add(Projectile(1, 72f, (GROUND_Y - 30).toFloat(), 154f, 5f, 0f, 0.95f))
          }
          3 -> if (unlocked >= 4) {
            assassinBlinkTimer = 0.42f
            assassinStrikeX = max(198, enemyX.roundToInt() - 10)
            enemyHurtTimer = 0.28f
            enemyX = min(266f, enemyX + 7f)
            spawnBurst(enemyX, (GROUND_Y - 20).toFloat(), intArrayOf(C_CYAN, C_LAVENDER), 8, 62f, 48f)
          }
          4 -> if (unlocked >= 5) {
            projectiles.add(Projectile(2, (wyvernX + 14).toFloat(), (wyvernY + 4).toFloat(), 112f, 102f, 0f, 0.95f))
          }
        }
      }
    }

    for (i in projectiles.size - 1 downTo 0) {
      val pr = projectiles[i]
      pr.x += pr.vx * dt
      pr.y += pr.vy * dt
      pr.life += dt
      val hit = enemyRespawnTimer <= 0f && abs(pr.x - enemyX) <= 16f && pr.y >= GROUND_Y - 38f && pr.y <= GROUND_Y + 6f
      if (hit) {
        enemyHurtTimer = 0.26f
        enemyX += 5f
        spawnBurst(enemyX - 4f, min((GROUND_Y - 12).toFloat(), pr.y), intArrayOf(C_CYAN, 0xffc77dff.toInt(), C_RED), 6, 54f, 70f)
        if (enemyX >= 260f) {
          spawnBurst(enemyX, (GROUND_Y - 18).toFloat(), SPARKS_SHADOW, 12, 74f, 70f)
          enemyRespawnTimer = 0.72f
        }
        projectiles.removeAt(i)
        continue
      }
      if (pr.life >= pr.maxLife || pr.x > W + 16f || pr.y > GROUND_Y + 6f) {
        projectiles.removeAt(i)
      }
    }

    if (floor((elapsed - dt) * 10f) != floor(elapsed * 10f)) {
      val span = 50 + unlocked * 24 + sovereignTier * 6
      val sx = max(20f, monarchX - 36f + (elapsed * 107f) % span)
      val col = if (redGate && (elapsed * 7f).toInt() % 3 == 0) C_RED else if ((elapsed * 11f).toInt() % 2 == 0) C_VIOLET else C_CYAN
      particles.add(Particle(sx, GROUND_Y - 6f - (elapsed * 37f) % 24f, ((elapsed * 17f) % 8f - 4f) * 1.1f, -(18f + (elapsed * 23f) % 16f), 2, col, 0f, 0.72f, -8f))
    }
  }

  private fun fillRect(x: Int, y: Int, w: Int, h: Int, color: Int) {
    p.color = color
    bufCanvas.drawRect(x.toFloat(), y.toFloat(), (x + w).toFloat(), (y + h).toFloat(), p)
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
    if (rx <= 0 || ry <= 0) return
    p.color = color
    for (dy in -ry..ry) {
      val ratio = 1.0 - (dy * dy).toDouble() / (ry * ry).toDouble()
      if (ratio < 0.0) continue
      val span = floor(rx * sqrt(ratio)).toInt()
      bufCanvas.drawRect((cx - span).toFloat(), (cy + dy).toFloat(), (cx + span + 1).toFloat(), (cy + dy + 1).toFloat(), p)
    }
  }

  private fun drawEllipseRing(cx: Int, cy: Int, rx: Int, ry: Int, color: Int, steps: Int = 72) {
    p.color = color
    for (i in 0 until steps) {
      val a = (PI.toFloat() * 2f * i) / steps
      val px = (cx + cos(a) * rx).roundToInt()
      val py = (cy + sin(a) * ry).roundToInt()
      bufCanvas.drawRect(px.toFloat(), py.toFloat(), (px + 2).toFloat(), (py + 1).toFloat(), p)
    }
  }

  private fun drawPixelLine(x0: Int, y0: Int, x1: Int, y1: Int, color: Int, thickness: Int = 1) {
    val dx = x1 - x0
    val dy = y1 - y0
    val steps = max(max(abs(dx), abs(dy)), 1)
    p.color = color
    for (i in 0..steps) {
      val px = (x0 + (dx * i) / steps)
      val py = (y0 + (dy * i) / steps)
      bufCanvas.drawRect(px.toFloat(), py.toFloat(), (px + thickness).toFloat(), (py + thickness).toFloat(), p)
    }
  }

  private fun drawFrame(tier: String, rank: String, unlocked: Int, sovereignTier: Int, redGate: Boolean, calmMode: Boolean) {
    val t = if (calmMode) 0f else elapsed
    bufCanvas.save()
    if (!calmMode && shakeMag > 0.25f) {
      bufCanvas.translate((sin(elapsed * 68f) * shakeMag).roundToInt().toFloat(), (cos(elapsed * 82f) * shakeMag * 0.65f).roundToInt().toFloat())
    }

    drawCavern(tier, sovereignTier, redGate, t, calmMode)
    drawGate(redGate, t, calmMode)
    drawBossStatue(tier, redGate, t, calmMode)
    drawWetFloor(tier, unlocked, redGate, t, calmMode)
    drawSquadAndMonarch(tier, unlocked, t, calmMode)
    drawVfxAndCutscenes(tier, t, calmMode)
    bufCanvas.restore()

    drawSystemHud(tier, rank, unlocked, redGate, calmMode)
  }

  private fun drawCavern(tier: String, sovereignTier: Int, redGate: Boolean, t: Float, calmMode: Boolean) {
    fillRect(-12, -12, W + 24, GROUND_Y + 12, 0xff07070e.toInt())
    val bandCol = when {
      redGate -> Color.argb(36, 217, 56, 72)
      tier == "complete" -> Color.argb(20, 255, 210, 76)
      else -> Color.argb(36, 90, 24, 154)
    }
    fillRect(-12, 118, W + 24, 48, bandCol)
    fillRect(-12, 146, W + 24, 20, if (redGate) Color.argb(20, 217, 56, 72) else Color.argb(13, 61, 242, 255))

    val runeCol = Color.argb(64, if (redGate) 0xff else 0x3d, if (redGate) 0x2e else 0xf2, if (redGate) 0x54 else 0xff)
    for (px in intArrayOf(14, 96, 178, 276)) {
      fillRect(px, 26, 16, GROUND_Y - 26, 0xff0d0e1a.toInt())
      fillRect(px + 2, 26, 4, GROUND_Y - 26, 0xff16182c.toInt())
      fillRect(px - 2, 34, 20, 4, 0xff232642.toInt())
      fillRect(px - 2, GROUND_Y - 6, 20, 6, 0xff232642.toInt())
      fillRect(px + 8, 56, 1, 10, runeCol)
      fillRect(px + 7, 74, 3, 1, runeCol)
      fillRect(px + 8, 86, 1, 8, runeCol)
    }

    fillRect(-12, 26, W + 24, 8, 0xff0a0b15.toInt())
    var x = 0
    while (x < W) {
      val h = 6 + (x * 13) % 14
      fillRect(x, 26, 10, h, 0xff0a0b15.toInt())
      fillRect(x + 2, 26 + h, 5, 4, 0xff0a0b15.toInt())
      x += 18
    }

    if (sovereignTier > 0 || tier == "complete") {
      val count = min(10, if (tier == "complete") 8 else sovereignTier * 2 + 2)
      for (i in 0 until count) {
        val ex = 26 + (i * 29) % 248
        if (abs(ex - STATUE_X) < 26 || abs(ex - GATE_X) < 22) continue
        val ey = 132 + (i % 3) * 10
        val alpha = if (calmMode) 140 else ((0.65f + 0.35f * sin(t * 3.5f + i)) * 140f).roundToInt()
        val ec = Color.argb(alpha.coerceIn(40, 200), 0x3d, 0xf2, 0xff)
        fillRect(ex, ey, 2, 1, ec)
        fillRect(ex + 4, ey, 2, 1, ec)
      }
    }
  }

  private fun drawGate(redGate: Boolean, t: Float, calmMode: Boolean) {
    if (gateShattered) {
      fillRect(GATE_X - 22, GROUND_Y - 12, 10, 12, 0xff181a33.toInt())
      fillRect(GATE_X + 12, GROUND_Y - 16, 10, 16, 0xff181a33.toInt())
      fillRect(GATE_X - 20, GROUND_Y - 11, 4, 8, 0xff292e4a.toInt())
      fillRect(GATE_X + 14, GROUND_Y - 14, 4, 10, 0xff292e4a.toInt())
      fillRect(GATE_X - 12, GROUND_Y - 2, 24, 1, C_GOLD)
      return
    }
    val outer = if (redGate) 0xffb51938.toInt() else 0xff189cc4.toInt()
    val mid = if (redGate) C_RED else C_CYAN
    val core = if (redGate) 0xffffd6de.toInt() else 0xffd8fbff.toInt()
    val wob = if (calmMode) 0 else (sin(t * 5f) * 1.4f).roundToInt()

    drawPixelEllipse(GATE_X, GROUND_Y - 36, 26 + abs(wob), 38, Color.argb(56, Color.red(outer), Color.green(outer), Color.blue(outer)))
    fillRect(GATE_X - 22, GROUND_Y - 72, 44, 72, 0xff121424.toInt())
    fillRect(GATE_X - 20, GROUND_Y - 70, 40, 70, 0xff232740.toInt())
    fillRect(GATE_X - 15, GROUND_Y - 64, 30, 64, C_INK)
    drawPixelEllipse(GATE_X, GROUND_Y - 32, 14, 28, outer)
    drawPixelEllipse(GATE_X + wob, GROUND_Y - 32, 10, 22, mid)
    drawPixelEllipse(GATE_X - wob, GROUND_Y - 32, 5, 13, core)
    if (!calmMode) {
      for (i in 0 until 6) {
        val a = t * 3.4f + (i * PI.toFloat() * 2f) / 6f
        fillRect((GATE_X + cos(a) * 10f).roundToInt(), (GROUND_Y - 32 + sin(a) * 21f).roundToInt(), 2, 2, if (i % 2 == 0) core else mid)
      }
    }
  }

  private fun drawBossStatue(tier: String, redGate: Boolean, t: Float, calmMode: Boolean) {
    if (statueShattered) {
      fillRect(STATUE_X - 30, GROUND_Y - 12, 60, 12, 0xff141626.toInt())
      fillRect(STATUE_X - 26, GROUND_Y - 14, 20, 8, 0xff292e4a.toInt())
      fillRect(STATUE_X + 6, GROUND_Y - 16, 18, 10, 0xff292e4a.toInt())
      fillRect(STATUE_X - 22, GROUND_Y - 14, 8, 2, 0xff5b6487.toInt())
      fillRect(STATUE_X + 8, GROUND_Y - 16, 10, 2, 0xff5b6487.toInt())
      fillRect(STATUE_X - 4, GROUND_Y - 8, 2, 2, C_CYAN)
      fillRect(STATUE_X + 12, GROUND_Y - 6, 3, 2, C_CYAN)
      fillRect(STATUE_X - 18, GROUND_Y - 5, 3, 2, C_VIOLET)
      return
    }
    fillRect(STATUE_X - 30, GROUND_Y - 16, 60, 16, 0xff0e101d.toInt())
    fillRect(STATUE_X - 26, GROUND_Y - 14, 52, 14, 0xff1b1f36.toInt())
    fillRect(STATUE_X - 26, GROUND_Y - 14, 52, 2, 0xff292e4a.toInt())
    fillRect(STATUE_X - 24, GROUND_Y - 66, 48, 52, 0xff141728.toInt())
    fillRect(STATUE_X - 20, GROUND_Y - 64, 40, 48, 0xff1f233b.toInt())
    fillRect(STATUE_X - 28, GROUND_Y - 62, 12, 22, 0xff292e4a.toInt())
    fillRect(STATUE_X + 16, GROUND_Y - 62, 12, 22, 0xff292e4a.toInt())
    fillRect(STATUE_X - 14, GROUND_Y - 44, 28, 12, 0xff292e4a.toInt())
    fillRect(STATUE_X - 2, GROUND_Y - 44, 4, 12, 0xff181a33.toInt())
    fillRect(STATUE_X - 14, GROUND_Y - 86, 28, 24, 0xff141728.toInt())
    fillRect(STATUE_X - 12, GROUND_Y - 84, 24, 20, 0xff292e4a.toInt())
    fillRect(STATUE_X - 12, GROUND_Y - 92, 4, 8, 0xff292e4a.toInt())
    fillRect(STATUE_X - 2, GROUND_Y - 96, 4, 12, 0xff292e4a.toInt())
    fillRect(STATUE_X + 8, GROUND_Y - 92, 4, 8, 0xff292e4a.toInt())
    fillRect(STATUE_X - 12, GROUND_Y - 84, 24, 2, 0xff485175.toInt())
    fillRect(STATUE_X - 26, GROUND_Y - 62, 8, 2, 0xff485175.toInt())
    fillRect(STATUE_X - 8, GROUND_Y - 70, 16, 3, C_INK)
    for (gx in -6..4 step 4) fillRect(STATUE_X + gx, GROUND_Y - 70, 2, 2, 0xff5b6487.toInt())

    if (tier != "dormant" || redGate) {
      val laser = redGate || statueCrackProgress > 0f
      fillRect(STATUE_X - 9, GROUND_Y - 78, 6, 3, if (laser) C_RED else 0xffb51938.toInt())
      fillRect(STATUE_X + 3, GROUND_Y - 78, 6, 3, if (laser) C_RED else 0xffb51938.toInt())
      fillRect(STATUE_X - 7, GROUND_Y - 77, 3, 1, if (laser) 0xffffd6de.toInt() else 0xffff5c6c.toInt())
      fillRect(STATUE_X + 4, GROUND_Y - 77, 3, 1, if (laser) 0xffffd6de.toInt() else 0xffff5c6c.toInt())
      if (laser && !calmMode) {
        val ba = ((0.25f + 0.15f * sin(t * 14f)) * 255f).roundToInt().coerceIn(20, 140)
        val bc = Color.argb(ba, 0xff, 0x2e, 0x54)
        drawPixelLine(STATUE_X - 6, GROUND_Y - 77, STATUE_X - 64, GROUND_Y - 26, bc, 2)
        drawPixelLine(STATUE_X + 6, GROUND_Y - 77, STATUE_X - 44, GROUND_Y - 20, bc, 2)
      }
    }

    if (statueCrackProgress > 0.05f) {
      val pr = statueCrackProgress
      drawPixelLine(STATUE_X, GROUND_Y - 50, STATUE_X - (20f * pr).roundToInt(), GROUND_Y - 72, 0xffc77dff.toInt(), 1)
      drawPixelLine(STATUE_X, GROUND_Y - 50, STATUE_X + (22f * pr).roundToInt(), GROUND_Y - 68, C_CYAN, 1)
      drawPixelLine(STATUE_X, GROUND_Y - 50, STATUE_X - (16f * pr).roundToInt(), GROUND_Y - 22, C_LAVENDER, 1)
      drawPixelLine(STATUE_X, GROUND_Y - 50, STATUE_X + (18f * pr).roundToInt(), GROUND_Y - 26, C_VIOLET, 1)
    }
  }

  private fun drawWetFloor(tier: String, unlocked: Int, redGate: Boolean, t: Float, calmMode: Boolean) {
    val ripple = if (calmMode) 0 else sin(t * 4.5f).roundToInt()
    fillRect(-12, GROUND_Y, W + 24, H - GROUND_Y + 12, 0xff090914.toInt())
    fillRect(-12, GROUND_Y, W + 24, 1, 0xff181a30.toInt())
    var y = GROUND_Y + 7
    while (y < H) {
      fillRect(-12, y, W + 24, 1, 0xff111326.toInt())
      y += 9
    }
    var x = 22
    while (x < W) {
      fillRect(x, GROUND_Y + 1, 1, H - GROUND_Y, 0xff111326.toInt())
      x += 36
    }

    bufCanvas.save()
    bufCanvas.clipRect(0, GROUND_Y + 1, W, H)
    if (!gateShattered) {
      val gc = if (redGate) Color.argb(72, 0xff, 0x2e, 0x54) else Color.argb(72, 0x3d, 0xf2, 0xff)
      drawPixelEllipse(GATE_X + ripple, GROUND_Y + 16, 16, 16, gc)
    }
    drawSprite(monarchSprite(monarchPose), monarchX.roundToInt() + ripple, GROUND_Y + 1, 2, false, true, 76, 0)

    val frameAlt = !calmMode && sin(t * 5f) >= 0f
    for (i in 0 until unlocked) {
      val kind = GENERAL_ORDER[i]
      if (kind == "wyvern" && tier != "complete") continue
      val gx = if (tier == "complete") KNEEL_X[i] else if (kind == "assassin" && assassinBlinkTimer > 0f) assassinStrikeX else RAID_X[i]
      val sp = if (tier == "complete") generalKneel(kind) else generalFrame(kind, frameAlt)
      drawSprite(sp, gx - ripple, GROUND_Y + 1, 1, tier == "complete" && gx > 150, true, 76, 0)
    }

    var sy = GROUND_Y + 2
    while (sy < H) {
      fillRect(0, sy, W, 1, Color.argb(56, 7, 7, 14))
      sy += 2
    }
    bufCanvas.restore()

    for (r in ripples) {
      val rx = (8f + r.progress * 52f).roundToInt()
      val ry = max(3, (rx * 0.24f).roundToInt())
      val ra = ((1f - r.progress).coerceIn(0.1f, 1f) * 255f).roundToInt()
      drawEllipseRing(r.x, r.y + 2, rx, ry, Color.argb(ra, Color.red(r.color), Color.green(r.color), Color.blue(r.color)))
    }
  }

  private fun drawEyeRibbon(x: Int, y: Int, t: Float) {
    for (i in 0 until 4) {
      val ox = -i * 2 - 1
      val oy = (sin(t * 14f + i * 0.9f) * 1.4f).roundToInt()
      val a = ((0.72f - i * 0.16f) * 255f).roundToInt().coerceIn(20, 200)
      fillRect(x + ox, y + oy, 2, 1, Color.argb(a, 0x3d, 0xf2, 0xff))
    }
  }

  private fun drawSquadAndMonarch(tier: String, unlocked: Int, t: Float, calmMode: Boolean) {
    val frameAlt = !calmMode && sin(t * 6.5f) >= 0f
    val wakeActive = !calmMode && wakeFlareTimer > 0f
    val wakeAlpha = if (wakeActive) min(1f, wakeFlareTimer / 0.5f) else 0f

    for (g in afterimages) {
      drawSprite(monarchSprite(g.pose), g.x.roundToInt(), g.y.roundToInt(), 2, false, false, (g.alpha * 140f).roundToInt().coerceIn(20, 180), C_VIOLET)
    }

    if (!calmMode && (unlocked >= 4 || tier == "complete" || wakeActive)) {
      val auraBase = if (tier == "complete") C_GOLD else if (wakeActive) C_CYAN else C_VIOLET
      val a1 = if (wakeActive) ((0.34f * wakeAlpha + 0.14f) * 255f).roundToInt() else 52
      drawPixelEllipse(monarchX.roundToInt(), GROUND_Y - 26, 22, 30, Color.argb(a1.coerceIn(20, 140), Color.red(auraBase), Color.green(auraBase), Color.blue(auraBase)))
      drawPixelEllipse(monarchX.roundToInt(), GROUND_Y - 28, 15, 24, Color.argb((a1 * 0.85f).roundToInt().coerceIn(18, 120), 0xe0, 0xaa, 0xff))
    }

    for (i in 0 until unlocked) {
      val kind = GENERAL_ORDER[i]
      val kneeling = tier == "complete"
      val gx = when {
        kneeling -> KNEEL_X[i]
        kind == "wyvern" -> wyvernX
        kind == "assassin" && assassinBlinkTimer > 0f -> assassinStrikeX
        else -> RAID_X[i]
      }
      val gy = when {
        kneeling -> GROUND_Y
        kind == "wyvern" -> wyvernY
        kind == "mage" -> GROUND_Y - 12 + (sin(t * 3.5f) * 3f).roundToInt()
        else -> GROUND_Y
      }
      if (kind != "wyvern" || kneeling) {
        drawPixelEllipse(gx, GROUND_Y, 10, 2, Color.argb(128, 4, 4, 10))
      }
      if (kind == "mage" && !kneeling) {
        drawEllipseRing(gx, gy + 2, 13, 4, if (mageCastTimer > 0f) 0xffc7faff.toInt() else C_CYAN, 48)
      }
      val sp = if (kneeling) generalKneel(kind) else generalFrame(kind, frameAlt)
      drawSprite(sp, gx, gy, 1, kneeling && gx > 150, false, 255, 0)

      if (kind == "tank" && tankPulseTimer > 0f && !kneeling) {
        drawEllipseRing(gx + 12, gy - 12, 8, 12, Color.argb((min(0.8f, tankPulseTimer * 1.5f) * 255f).roundToInt(), 0x3d, 0xf2, 0xff), 24)
      }
      if (kind == "assassin" && assassinBlinkTimer > 0f && !kneeling) {
        drawPixelLine(gx + 4, gy - 22, gx + 20, gy - 6, C_CYAN, 2)
        drawPixelLine(gx + 20, gy - 22, gx + 4, gy - 6, C_LAVENDER, 2)
      }
      if (!calmMode && !kneeling) {
        drawEyeRibbon(gx, gy - (if (kind == "wyvern") 11 else 18), t + i)
      }
      if (wakeActive) {
        val wa = (wakeAlpha * 255f).roundToInt().coerceIn(0, 255)
        val ey = gy - (if (kind == "wyvern") 10 else if (kneeling) 13 else 19)
        fillRect(gx - 5, ey, 11, 2, Color.argb(wa, 0xc7, 0xfa, 0xff))
        fillRect(gx - 9, ey + 1, 19, 1, Color.argb(wa, 0x3d, 0xf2, 0xff))
      }
    }

    drawPixelEllipse(monarchX.roundToInt(), GROUND_Y, 18, 3, Color.argb(142, 4, 4, 10))
    drawSprite(monarchSprite(monarchPose), monarchX.roundToInt(), GROUND_Y, 2, false, false, 255, 0)
    if (tier != "dormant" && !calmMode) {
      drawEyeRibbon(monarchX.roundToInt() - 2, GROUND_Y - 48, t)
    }
    if (wakeActive && tier != "dormant") {
      val wa = (wakeAlpha * 255f).roundToInt().coerceIn(0, 255)
      val mx = monarchX.roundToInt()
      fillRect(mx - 6, GROUND_Y - 49, 14, 2, Color.argb(wa, 255, 255, 255))
      fillRect(mx - 14, GROUND_Y - 48, 30, 1, Color.argb(wa, 0x3d, 0xf2, 0xff))
    }

    if (tier != "dormant" && tier != "complete" && enemyRespawnTimer <= 0f) {
      drawPixelEllipse(enemyX.roundToInt(), GROUND_Y, 12, 3, Color.argb(128, 4, 4, 10))
      drawSprite(if (frameAlt) SENTINEL_1 else SENTINEL_0, enemyX.roundToInt(), GROUND_Y, 1, true, false, 255, if (enemyHurtTimer > 0.08f) Color.WHITE else 0)
    }
  }

  private fun drawVfxAndCutscenes(tier: String, t: Float, calmMode: Boolean) {
    for (pr in projectiles) {
      val px = pr.x.roundToInt()
      val py = pr.y.roundToInt()
      when (pr.kind) {
        0 -> {
          fillRect(px - 2, py - 9, 4, 18, C_VIOLET)
          fillRect(px + 1, py - 7, 2, 14, C_LAVENDER)
          fillRect(px + 2, py - 4, 2, 8, C_CYAN)
        }
        1 -> {
          drawPixelCircle(px, py, 3, C_CYAN)
          drawPixelCircle(px, py, 1, Color.WHITE)
          fillRect(px - 6, py - 1, 4, 2, C_VIOLET)
        }
        else -> {
          drawPixelCircle(px, py, 4, C_VIOLET)
          drawPixelCircle(px, py, 2, C_CYAN)
          fillRect(px - 5, py - 4, 3, 3, C_LAVENDER)
        }
      }
    }

    if (crossSlashTimer > 0f) {
      val sx = pillarX
      val sy = GROUND_Y - 26
      drawPixelLine(sx - 26, sy - 24, sx + 26, sy + 24, C_VIOLET, 4)
      drawPixelLine(sx - 24, sy - 22, sx + 24, sy + 22, C_CYAN, 2)
      drawPixelLine(sx + 26, sy - 24, sx - 26, sy + 24, C_VIOLET, 4)
      drawPixelLine(sx + 24, sy - 22, sx - 24, sy + 22, Color.WHITE, 2)
    }

    if (poolRadius > 1f) {
      val rx = poolRadius.roundToInt()
      val ry = max(3, (rx * 0.28f).roundToInt())
      if (ariseTimer > 1.25f && ariseTimer <= 2.02f) {
        fillRect(-12, 26, W + 24, H - 14, Color.argb(142, 4, 3, 10))
      }
      drawPixelEllipse(pillarX, GROUND_Y + 2, rx + 3, ry + 2, C_VIOLET)
      drawPixelEllipse(pillarX, GROUND_Y + 2, rx, ry, C_INK)
      drawEllipseRing(pillarX, GROUND_Y + 2, rx, ry, C_CYAN, 64)
      for (i in -2..2) {
        val tx = pillarX + i * (rx * 0.3f).roundToInt()
        val th = 8 + abs((sin(t * 14f + i) * 14f).roundToInt())
        fillRect(tx - 1, GROUND_Y - th, 3, th, C_INK)
        fillRect(tx, GROUND_Y - th, 1, 3, if (i % 2 == 0) C_VIOLET else C_CYAN)
      }
    }

    if (pillarTimer > 0f) {
      val alpha = min(1f, pillarTimer / 0.8f)
      val halfW = (10f * alpha).roundToInt() + 2
      val pa = (max(0.25f, alpha * 0.88f) * 255f).roundToInt().coerceIn(40, 235)
      fillRect(pillarX - halfW - 3, 26, (halfW + 3) * 2, GROUND_Y - 24, Color.argb(pa, 0x9d, 0x4e, 0xdd))
      fillRect(pillarX - halfW, 26, halfW * 2, GROUND_Y - 24, Color.argb(pa, 0x3d, 0xf2, 0xff))
      val inner = max(1, (halfW * 0.45f).roundToInt())
      fillRect(pillarX - inner, 26, inner * 2, GROUND_Y - 24, Color.argb(pa, 255, 255, 255))
    }

    for (sh in shards) {
      fillRect(sh.x.roundToInt() - 1, sh.y.roundToInt() - 1, sh.size + 2, sh.size + 2, C_INK)
      fillRect(sh.x.roundToInt(), sh.y.roundToInt(), sh.size, sh.size, sh.color)
    }
    for (pt in particles) {
      if (1f - pt.life / pt.maxLife <= 0.1f) continue
      fillRect(pt.x.roundToInt(), pt.y.roundToInt(), pt.size, pt.size, pt.color)
    }

    if (!calmMode && invertFlashTimer > 0f) {
      fillRect(-12, 26, W + 24, H - 14, Color.argb(92, 0xe0, 0xaa, 0xff))
    } else if (!calmMode && flashAlpha > 0.12f) {
      fillRect(-12, 26, W + 24, H - 14, Color.argb((min(0.24f, flashAlpha * 0.24f) * 255f).roundToInt(), 0x3d, 0xf2, 0xff))
    }

    if (ariseTimer > 0.35f && ariseTimer <= 2.02f) {
      val bw = 114
      val bx = (pillarX - bw - 12).coerceIn(12, W - bw - 12)
      val by = 36
      fillRect(bx, by, bw, 32, C_INK)
      fillRect(bx + 1, by + 1, bw - 2, 30, C_CYAN)
      fillRect(bx + 2, by + 2, bw - 4, 28, Color.argb(240, 10, 18, 38))
      drawPixelText("[!] SHADOW EXTRACTION", bx + bw / 2, by + 6, C_CYAN, ALIGN_CENTER, C_INK)
      drawPixelText("A  R  I  S  E", bx + bw / 2, by + 18, C_PAPER, ALIGN_CENTER, C_VIOLET)
    }

    for (pop in popups) {
      drawPixelText(pop.text, pop.x.roundToInt(), pop.y.roundToInt(), pop.color, ALIGN_CENTER, C_INK)
    }

    if (tier == "complete" && finaleTimer <= 1.45f) {
      val label = "[SYSTEM] QUEST CLEAR - LEVEL UP!"
      val bw = measurePixelText(label) + 18
      val bx = (W - bw) / 2
      fillRect(bx, 34, bw, 16, C_INK)
      fillRect(bx + 1, 35, bw - 2, 14, C_GOLD)
      fillRect(bx + 2, 36, bw - 4, 12, Color.argb(235, 12, 14, 30))
      drawPixelText(label, W / 2, 39, C_GOLD, ALIGN_CENTER, C_INK)
    }
  }

  private fun drawSystemHud(tier: String, rank: String, unlocked: Int, redGate: Boolean, calmMode: Boolean) {
    val accent = if (tier == "complete") C_GOLD else if (redGate) C_RED else C_CYAN
    fillRect(0, 0, W, 27, Color.argb(214, 7, 10, 22))
    fillRect(0, 26, W, 1, accent)

    fillRect(4, 4, 18, 18, C_INK)
    fillRect(5, 5, 16, 16, accent)
    fillRect(6, 6, 14, 14, 0xff0e1021.toInt())
    drawSprite(if (tier == "dormant") HUNTER_PORTRAIT else MONARCH_PORTRAIT, 13, 20, 1, false, false, 255, 0)

    drawPixelText("RANK $rank", 26, 5, accent, ALIGN_LEFT, C_INK)
    if (redGate) {
      val hi = calmMode || sin(elapsed * 8f) >= 0f
      drawPixelText("[! PENALTY ZONE !]", 134, 5, if (hi) 0xffff6b7a.toInt() else 0xffc71f37.toInt(), ALIGN_CENTER, C_INK)
    } else {
      drawPixelText("SHADOWS: $unlocked/5", 222, 5, C_PAPER, ALIGN_RIGHT, C_INK)
    }

    fillRect(25, 13, 198, 9, C_INK)
    fillRect(26, 14, 196, 7, 0xff14182e.toInt())
    val fillW = (196f * progressVis.coerceIn(0f, 1f)).roundToInt()
    if (fillW > 0) {
      fillRect(26, 14, fillW, 7, if (tier == "complete") C_GOLD else if (redGate) 0xffd93848.toInt() else C_VIOLET)
      fillRect(26, 14, fillW, 2, if (tier == "complete") 0xfffff0a6.toInt() else if (redGate) 0xffff5c6c.toInt() else C_CYAN)
    }

    fillRect(228, 4, 67, 18, C_INK)
    fillRect(229, 5, 65, 16, accent)
    fillRect(230, 6, 63, 14, 0xff0d1124.toInt())
    for (i in 0 until 5) {
      val dx = 238 + i * 11
      val dy = 13
      val col = if (i < unlocked) (if (tier == "complete") C_GOLD else if (i == 4) C_LAVENDER else C_CYAN) else 0xff232842.toInt()
      fillRect(dx - 3, dy - 1, 7, 3, C_INK)
      fillRect(dx - 1, dy - 3, 3, 7, C_INK)
      fillRect(dx - 2, dy, 5, 1, col)
      fillRect(dx - 1, dy - 1, 3, 3, col)
      fillRect(dx, dy - 2, 1, 5, col)
    }
  }

  private fun drawSprite(
    rows: Array<String>,
    centerX: Int,
    bottomY: Int,
    scale: Int,
    flipX: Boolean,
    flipY: Boolean,
    alpha: Int,
    tintColor: Int
  ) {
    val spH = rows.size
    val spW = rows[0].length
    val x0 = centerX - (spW * scale) / 2
    val y0 = if (flipY) bottomY else bottomY - spH * scale
    for (r in 0 until spH) {
      val line = rows[r]
      val dy = if (flipY) (spH - 1 - r) * scale else r * scale
      var c = 0
      while (c < spW) {
        val ch = line[c]
        if (ch == '.') { c++; continue }
        var end = c + 1
        while (end < spW && line[end] == ch) end++
        val base = if (tintColor != 0) tintColor else monarchColor(ch)
        if (base != 0) {
          p.color = if (alpha >= 255) base else Color.argb(alpha, Color.red(base), Color.green(base), Color.blue(base))
          val left = if (flipX) x0 + (spW - end) * scale else x0 + c * scale
          val right = if (flipX) x0 + (spW - c) * scale else x0 + end * scale
          bufCanvas.drawRect(left.toFloat(), (y0 + dy).toFloat(), right.toFloat(), (y0 + dy + scale).toFloat(), p)
        }
        c = end
      }
    }
  }

  private fun glyphAdvance(ch: Char): Int = when (ch) {
    'i', 'l', '!', '.', ',', '\'', ':', '[', ']', ' ' -> 3
    else -> 5
  }

  private fun measurePixelText(text: String): Int {
    var w = 0
    for (i in 0 until text.length) w += glyphAdvance(text[i])
    return max(0, w - 1)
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
    private const val GROUND_Y = 166
    private const val GATE_X = 44
    private const val STATUE_X = 244
    private const val ALIGN_LEFT = 0
    private const val ALIGN_CENTER = 1
    private const val ALIGN_RIGHT = 2

    private val GENERAL_ORDER = arrayOf("knight", "tank", "mage", "assassin", "wyvern")
    private val RAID_X = intArrayOf(152, 180, 66, 196, 136)
    private val KNEEL_X = intArrayOf(96, 204, 58, 242, 264)

    private val C_INK = 0xff080710.toInt()
    private val C_PAPER = 0xfff4f1fb.toInt()
    private val C_CYAN = 0xff3df2ff.toInt()
    private val C_VIOLET = 0xff9d4edd.toInt()
    private val C_LAVENDER = 0xffe0aaff.toInt()
    private val C_RED = 0xffff2e54.toInt()
    private val C_GOLD = 0xffffd24c.toInt()

    private val SPARKS_SHADOW = intArrayOf(C_INK, C_VIOLET, C_CYAN, C_LAVENDER)
    private val SPARKS_FINALE = intArrayOf(C_CYAN, 0xffc77dff.toInt(), C_GOLD, Color.WHITE)

    private fun monarchColor(ch: Char): Int = when (ch) {
      'k' -> 0xff080710.toInt()
      'K' -> 0xff151424.toInt()
      'v' -> 0xff9d4edd.toInt()
      'V' -> 0xffe0aaff.toInt()
      'p' -> 0xff5a189a.toInt()
      'c' -> 0xff3df2ff.toInt()
      'C' -> 0xffc7faff.toInt()
      's' -> 0xffedd2bc.toInt()
      'd' -> 0xffb8967c.toInt()
      'h' -> 0xff1c1f2e.toInt()
      'H' -> 0xff30364f.toInt()
      'r' -> 0xffd93848.toInt()
      'R' -> 0xffff5c6c.toInt()
      'm' -> 0xff4a536e.toInt()
      'M' -> 0xff7b87a6.toInt()
      'n' -> 0xff292e42.toInt()
      'g' -> 0xffffd24c.toInt()
      'w' -> 0xfff4f1fb.toInt()
      else -> 0
    }

    private fun monarchSprite(pose: String): Array<String> = when (pose) {
      "hoodie1" -> MONARCH_HOODIE1
      "sovereign0" -> MONARCH_SOVEREIGN0
      "sovereign1" -> MONARCH_SOVEREIGN1
      "dash" -> MONARCH_DASH
      "slash" -> MONARCH_SLASH
      "arise" -> MONARCH_ARISE
      "hold" -> MONARCH_HOLD
      else -> MONARCH_HOODIE0
    }

    private fun generalFrame(kind: String, alt: Boolean): Array<String> = when (kind) {
      "knight" -> if (alt) KNIGHT_1 else KNIGHT_0
      "tank" -> if (alt) TANK_1 else TANK_0
      "mage" -> if (alt) MAGE_1 else MAGE_0
      "assassin" -> if (alt) ASSASSIN_1 else ASSASSIN_0
      else -> if (alt) WYVERN_1 else WYVERN_0
    }

    private fun generalKneel(kind: String): Array<String> = when (kind) {
      "knight" -> KNIGHT_KNEEL
      "tank" -> TANK_KNEEL
      "mage" -> MAGE_KNEEL
      "assassin" -> ASSASSIN_KNEEL
      else -> WYVERN_KNEEL
    }

    // Sprite matrices are synced 1:1 from apps/web/lib/scene-renderer/shadow-monarch-sprites.ts
    private val MONARCH_HOODIE0 = arrayOf(
      "........................",
      "........................",
      "........................",
      "........................",
      ".........hhhhh..........",
      "........hHHhhhH.........",
      ".......hhkhhhhkh........",
      ".......hhssssshh........",
      ".......hsksksksh........",
      ".......hsssdsssh........",
      "........hsswssh.........",
      "........kHHHHHk.........",
      ".......kHhhhhhHk........",
      "......kHhHhhhHhHk.......",
      "......kHhhhhhhhHk.......",
      "......kHhhKKKhhHk.......",
      "......kHhkhhhkhHk.......",
      "......kHhkh.hkhHk.......",
      ".......khhhhhhhk........",
      ".......kKKkkkKKk........",
      ".......kKKk.kKKk........",
      ".......kHHk.kHHk........",
      ".......kKKk.kKKk........",
      ".......kKKk.kKKk........",
      ".......khhk.khhk........",
      ".......kkkk.kkkk........",
      "......khhhk.khhhk.......",
      "......kkkkk.kkkkk......."
    )
    private val MONARCH_HOODIE1 = arrayOf(
      "........................",
      "........................",
      "........................",
      "........................",
      "........................",
      ".........hhhhh..........",
      "........hHHhhhH.........",
      ".......hhkhhhhkh........",
      ".......hhssssshh........",
      ".......hsksksksh........",
      ".......hsssdsssh........",
      "........hsswssh.........",
      "........kHHHHHk.........",
      ".......kHhhhhhHk........",
      "......kHhHhhhHhHk.......",
      "......kHhhhhhhhHk.......",
      "......kHhhKKKhhHk.......",
      "......kHhkhhhkhHk.......",
      "......kHhkh.hkhHk.......",
      ".......khhhhhhhk........",
      ".......kKKkkkKKk........",
      ".......kKKk.kKKk........",
      ".......kHHk.kHHk........",
      ".......kKKk.kKKk........",
      ".......kKKk.kKKk........",
      ".......khhk.khhk........",
      "......khhhk.khhhk.......",
      "......kkkkk.kkkkk......."
    )
    private val MONARCH_SOVEREIGN0 = arrayOf(
      "...........vv.v.........",
      "..........vkKkkv........",
      ".........vkKKKKkv.......",
      "........vkkKKKKkkv......",
      ".........vksscskv.......",
      ".........vkskCskv.......",
      "..........kssdsd........",
      "........vv.kKKk.vv......",
      ".......vpvKKKKKKvpv.....",
      "......vpvKkkKKkkKpv.....",
      ".....vpvKKkKvvKkKKv.....",
      "....vpvKKKpKKKKpKKv.....",
      "...vpKKKkpKKKKKKpKvc....",
      "..vpKKKkpKKkKKkKKkcCc...",
      ".vpKKpkKKKKkKKkKKkcCc...",
      ".vppkKKKKKkpKKpKKkCc....",
      "vvpkKKKKkkKKKKKKKKv.....",
      "vpv.kKKkpKKKKKKKKkv.....",
      "vv..kKKk.kKKKKKKk.v.....",
      "....kKKk.kKKkkKKk.......",
      "....vKKv.kKK..KKk.......",
      "....vvv..kKK..KKk.......",
      ".........kpk..kpk.......",
      ".........kKK..KKk.......",
      ".........kKK..KKk.......",
      ".........kKK..KKk.......",
      "........vKKK..KKKv......",
      "........vvvv..vvvv......"
    )
    private val MONARCH_SOVEREIGN1 = arrayOf(
      "...........vv.v.........",
      "..........vkKkkv........",
      ".........vkKKKKkv.......",
      "........vkkKKKKkkv......",
      ".........vksscskv.......",
      ".........vkskCskv.......",
      "..........kssdsd........",
      "........vv.kKKk.vv......",
      ".......vpvKKKKKKvpv.....",
      "......vpvKkkKKkkKpv.....",
      ".....vpvKKkKvvKkKKv.....",
      "...vpvKKKKpKKKKpKKv.....",
      "..vpKKKKkpKKKKKKpKvc....",
      ".vpKKKKkpKKkKKkKKkcCc...",
      "vpKKKpkKKKKkKKkKKkcCc...",
      "vppkkKKKKKkpKKpKKkCc....",
      "vvp.kKKKkkKKKKKKKKv.....",
      "vv..kKKkpKKKKKKKKkv.....",
      "....kKKk.kKKKKKKk.v.....",
      "....kKKk.kKKkkKKk.......",
      "....vKKv.kKK..KKk.......",
      "....vvv..kKK..KKk.......",
      ".........kpk..kpk.......",
      ".........kKK..KKk.......",
      ".........kKK..KKk.......",
      ".........kKK..KKk.......",
      "........vKKK..KKKv......",
      "........vvvv..vvvv......"
    )
    private val MONARCH_DASH = arrayOf(
      "........................",
      "........................",
      "........................",
      "........................",
      "..............v.v.......",
      ".............vkpkv......",
      "............vkKKKkv.....",
      "...........vksscsskv....",
      "...........vkskCsksv....",
      "..........vvpkKkkKkpv...",
      "........vvpKKKKvKKKppv..",
      "......vvpKKKKKKKKKKppv..",
      "...vvvppKKKKkvkKKKppvv..",
      "..vvpppKKKKkKKkKKKKcCc..",
      ".vvpppKKKKkpKKpkKKccCc..",
      "vvpppKKKKkkKKKKkKkcCc...",
      "vvppKKKKkpKKKvKKKkk.....",
      ".vvKKKKkpKKk..kKKkv.....",
      "..vvKKkpKKk....kKKv.....",
      "...vv.kKKk.....kKKv.....",
      "......kpkv.....vkpkv....",
      ".....kKKk......kKKkv....",
      "....kKKk........kKKv....",
      "...kKKk.........kKKv....",
      "...kpkv.........vkpkv...",
      "..kKKk...........kKKv...",
      "..vKKk...........kKKv...",
      "..vvvv...........vvvv..."
    )
    private val MONARCH_SLASH = arrayOf(
      "....................Cc..",
      "...................cCc..",
      "..................cCc...",
      "...........v.v...cCc....",
      "..........vkpkv.cCc.....",
      ".........vkKKKkvCc......",
      "........vksscsskv.......",
      "........vkskCsksv.......",
      ".......vvpkKkkKkpv......",
      ".....vvpKKKKKKKKppv.....",
      "...vvppKKKKvKKKvKKpcCc..",
      "..vvppKKKKkkkkKKKkcCCc..",
      ".vvppKKKKkpKKKpkKKkCc...",
      "vvppKKKKkkKKKKkkKKkv....",
      "vvpKKKKkpKKKvKKpkKKv....",
      ".vKKKKkpKKk..kKKkKKv....",
      "..vvv.kKKk....kKKkv.....",
      "......kKKk....kKKkv.....",
      ".....kKKk......kKKkv....",
      ".....kpkv......vkpkv....",
      "....kKKk........kKKkv...",
      "....kKKk........kKKkv...",
      "...kKKk..........kKKkv..",
      "...kpkv..........vkpkv..",
      "...kKKk..........kKKkv..",
      "..vKKKk..........kKKKv..",
      "..vKKKk..........kKKKv..",
      "..vvvvv..........vvvvv.."
    )
    private val MONARCH_ARISE = arrayOf(
      "..........cCc...........",
      ".........cCVVc..vvv.....",
      "..........v.v..vCCcv....",
      ".........vkpkvvKKKv.....",
      "........vkKKKkvKKkv.....",
      ".......vksscsskKkv......",
      ".......vkskCskskkv......",
      "......vvpkKkkKkkv.......",
      ".....vpvKKKvKKKkv.......",
      "....vpvKKKkkkKKKpv......",
      "...vpKKKkpvvkpkKKpv.....",
      "..vpKKKkpKKKKKpKKKpv....",
      "..vpKKpkKKKvKKKkpKpv....",
      "..vppkKKKkkkkKKKKkpv....",
      ".vpvpkKKKpKKKpKKKkpv....",
      ".vpvvpKKKkKKKkKKKkpv....",
      ".vppvpKKKkkkkKKKKkv.....",
      "vvpvvpKKKpKKKpKKKkv.....",
      "vpvpvkKKk.kkk.kKKkv.....",
      "vppv.kKKk.....kKKkv.....",
      "vvv..kKKk.....kKKkv.....",
      ".....kpkv.....vkpkv.....",
      ".....kKKk.....kKKkv.....",
      ".....kKKk.....kKKkv.....",
      ".....kpkv.....vkpkv.....",
      ".....kKKk.....kKKkv.....",
      "....vKKKk.....kKKKv.....",
      "....vvvvv.....vvvvv....."
    )
    private val MONARCH_HOLD = arrayOf(
      "........................",
      "........................",
      "........................",
      "........................",
      "..........v.v...........",
      ".........vkpkv..........",
      "........vkKKKkv.........",
      ".......vksscsskv........",
      ".......vkskCsksv........",
      ".......vkssdsscv........",
      "......vvpkKkkKkpvv......",
      ".....vpvKKKvKKKvppv.....",
      "....vpvKKKkkkKKKkpvv....",
      "...vpKKKkpvvkpkKKKppv...",
      "...vpKKkpKKKKKpKKKpcCc..",
      "...vpKpkKKKvKKKkpKKcCc..",
      "...vppkKKKkkkkKKKKkcCc..",
      "...vppkKKKpKKKpKKKkv....",
      "...vpkKKKk.kkk.kKKkv....",
      "....vkKKk......kKKkv....",
      "....kKKk........kKKkv...",
      "....kpkv........vkpkv...",
      "....kKKk........kKKkv...",
      "....kKKk........kKKkv...",
      "...kKKk..........kKKkv..",
      "...kKKk..........kKKkv..",
      "..vKKKk..........kKKKv..",
      "..vvvvv..........vvvvv.."
    )
    private val KNIGHT_0 = arrayOf(
      ".....rrr............",
      "....rRRRrr..........",
      "...rRrrvvv..........",
      "....vvKKKkv......V..",
      "....vkcKcKv.....Vc..",
      "....vKKKKkv....Vc...",
      "...vvpKKKkpv..Vc....",
      "..vpKKKvKKkpvVc.....",
      "..vKKKKkKKKkpvc.....",
      "..vKKKKvKKKkvv......",
      ".vpKKkKKKkKKkv......",
      ".vpKKkKKKkKKkv......",
      "..vvvKKKKKvvv.......",
      "....vkKKKkv.........",
      "....vkKKKkv.........",
      "...vkKKkKKkv........",
      "...vkKK.KKkv........",
      "...vkKk.kKkv........",
      "...vKKk.kKKv........",
      "...vKKk.kKKv........",
      "...vpkv.vkpkv.......",
      "...vKKk.kKKkv.......",
      "..vKKKk.kKKKv.......",
      "..vvvvv.vvvvv......."
    )
    private val KNIGHT_1 = arrayOf(
      ".....rrRrr..........",
      "....rRRRrr..........",
      "...rRrrvvv..........",
      "....vvKKKkv.........",
      "....vkcKcKv.........",
      "....vKKKKkv.........",
      "...vvpKKKkpv........",
      "..vpKKKvKKkpv.......",
      "..vKKKKkKKKkpvvvvVV.",
      "..vKKKKvKKKkpcCCCCC.",
      ".vpKKkKKKkKKkvvvvVV.",
      ".vpKKkKKKkKKkv......",
      "..vvvKKKKKvvv.......",
      "....vkKKKkv.........",
      "....vkKKKkv.........",
      "...vkKKkKKkv........",
      "...vkKK.KKkv........",
      "...vkKk.kKkv........",
      "...vKKk.kKKv........",
      "..vKKKk.kKKkv.......",
      "..vpkv..vkpkv.......",
      "..vKKk...kKKv.......",
      ".vKKKk...kKKKv......",
      ".vvvvv...vvvvv......"
    )
    private val KNIGHT_KNEEL = arrayOf(
      "....................",
      "....................",
      "....................",
      "....................",
      "....................",
      "......rrr...........",
      ".....rRRRrr.........",
      "....rRrrvvv.........",
      ".....vvKKKkv........",
      ".....vkcKcKv...V....",
      ".....vKKKKkv...c....",
      "....vvpKKKkpv..c....",
      "...vpKKKvKKkpv.c....",
      "...vKKKKkKKKkpvc....",
      "...vKKKKvKKKkppv....",
      "...vpKKkKKKkKkv.....",
      "....vvvKKKKKkv......",
      ".....vkKKKKkv.......",
      "....vkKKkkKKv.......",
      "...vkKKk.kKKv.......",
      "...vKKk..kKKv.......",
      "..vKKKk.vkKKkv......",
      "..vKKKv.vKKKKv......",
      "..vvvvv.vvvvvv......"
    )
    private val TANK_0 = arrayOf(
      "....v..........v......",
      "...vVv.vvvvvv.vVv.....",
      "...vvvkKKKKKKkvvv.....",
      "....vkKKKKKKKKkv......",
      "....vkkcKKKKckkv......",
      "....vkKKKKKKKKkv......",
      "...vvpkKKKKKKkpvv.....",
      "..vpKKKKKKKKKKKKpv....",
      ".vpKKKKKKKKKKKKKKpv...",
      ".vpKKKvKKKKKKvKKKpv...",
      ".vpKKKkKKKKKKkKKcvvv..",
      ".vpKKKvKKKKKKvKKcKKcv.",
      ".vpKKKkKKKKKKkKcKKKKc.",
      "..vpKKKKKKKKKKkcKKKKc.",
      "..vvpKKKKKKKKKkcKKcKc.",
      "...vpKKKKKKKKKkcKKKKc.",
      "...vkKKKkkkKKKkcKKKKc.",
      "...vkKKk...kKKkcKKKKc.",
      "...vkKKk...kKKkccKKcc.",
      "...vkKKk...kKKk.cKKc..",
      "...vKKKk...kKKKv.cc...",
      "...vKKKk...kKKKv......",
      "...vpkpv...vpkpv......",
      "..vKKKKk...kKKKKv.....",
      "..vKKKKk...kKKKKv.....",
      "..vvvvvv...vvvvvv....."
    )
    private val TANK_1 = arrayOf(
      "....v..........v......",
      "...vVv.vvvvvv.vVv.....",
      "...vvvkKKKKKKkvvv.....",
      "....vkKKKKKKKKkv......",
      "....vkkcKKKKckkv......",
      "....vkKKKKKKKKkv......",
      "...vvpkKKKKKKkpvv.....",
      "..vpKKKKKKKKKKKKpv....",
      ".vpKKKKKKKKKKKKKKpv...",
      ".vpKKKvKKKKKKvKKcvvv..",
      ".vpKKKkKKKKKKkKcCCCCc.",
      ".vpKKKvKKKKKKvKcKKKKc.",
      ".vpKKKkKKKKKKkKcKKKKc.",
      "..vpKKKKKKKKKKkcKKcKc.",
      "..vvpKKKKKKKKKkcKKKKc.",
      "...vpKKKKKKKKKkcKKKKc.",
      "...vkKKKkkkKKKkcKKKKc.",
      "...vkKKk...kKKkccKKcc.",
      "...vkKKk...kKKk.cKKc..",
      "...vkKKk...kKKKv.cc...",
      "...vKKKk...kKKKv......",
      "...vKKKk...kKKKv......",
      "...vpkpv...vpkpv......",
      "..vKKKKk...kKKKKv.....",
      "..vKKKKk...kKKKKv.....",
      "..vvvvvv...vvvvvv....."
    )
    private val TANK_KNEEL = arrayOf(
      "......................",
      "......................",
      "......................",
      "......................",
      "......................",
      "......................",
      ".....v..........v.....",
      "....vVv.vvvvvv.vVv....",
      "....vvvkKKKKKKkvvv....",
      ".....vkKKKKKKKKkv.....",
      ".....vkkcKKKKckkv.....",
      ".....vkKKKKKKKKkv.....",
      "....vvpkKKKKKKkpvv....",
      "...vpKKKKKKKKKKKKpv...",
      "...vpKKKvKKKKvKKKcvv..",
      "...vpKKKkKKKKkKKcKKcv.",
      "...vpKKKvKKKKvKcKKKKc.",
      "....vpKKKKKKKKkcKKKKc.",
      "....vkKKKKKKKKkcKKcKc.",
      "....vkKKKkkKKKkcKKKKc.",
      "...vkKKKk..kKKkcKKKKc.",
      "...vKKKKk..kKKkccKKcc.",
      "...vKKKv...vKKKv.cc...",
      "..vKKKKk..vKKKKv......",
      "..vKKKKv..vKKKKv......",
      "..vvvvvv..vvvvvv......"
    )
    private val MAGE_0 = arrayOf(
      ".......vv.........",
      "......vKKv.....C..",
      ".....vkKKkv...cCc.",
      "....vkKKKKkv...c..",
      "....vkcKKckv...v..",
      "....vkKKKKkv...v..",
      "...vvpKKKKpvv..v..",
      "..vpKKKKKKKKpv.v..",
      "..vpKKvKKvKKpvvv..",
      ".vpKKKkKKkKKKpv...",
      ".vpKKKKKKKKKKpv...",
      ".vpKKKvKKvKKKpv...",
      "..vpKKKKKKKKpv.v..",
      "..vpKKKkkKKKpv.v..",
      "...vpKKKKKKpv..v..",
      "...vpKKvKKvpv..v..",
      "...vKKKKKKKKv..v..",
      "...vpKKKKKKpv..v..",
      "..vpKKKKKKKKpv.v..",
      "..vKKvKKKKvKKv.v..",
      "..vvv.vKKv.vvv.v..",
      "......vvvv.....v..",
      "....c..cc..c...v..",
      "...cCc....cCc..v.."
    )
    private val MAGE_1 = arrayOf(
      ".......vv.....cCc.",
      "......vKKv...cCCc.",
      ".....vkKKkv...cCc.",
      "....vkKKKKkv...c..",
      "....vkcKKckv...v..",
      "....vkKKKKkv...v..",
      "...vvpKKKKpvv..v..",
      "..vpKKKKKKKKpv.v..",
      "..vpKKvKKvKKpvvv..",
      ".vpKKKkKKkKKKpv...",
      ".vpKKKKKKKKKKpv...",
      ".vpKKKvKKvKKKpv...",
      "..vpKKKKKKKKpv.v..",
      "..vpKKKkkKKKpv.v..",
      "...vpKKKKKKpv..v..",
      "...vpKKvKKvpv..v..",
      "...vKKKKKKKKv..v..",
      "...vpKKKKKKpv..v..",
      "..vpKKKKKKKKpv.v..",
      "..vKKvKKKKvKKv.v..",
      "..vvv.vKKv.vvv.v..",
      "......vvvv.....v..",
      "...c...cc...c..v..",
      "..cCc......cCc.v.."
    )
    private val MAGE_KNEEL = arrayOf(
      "..................",
      "..................",
      "..................",
      "..................",
      "..................",
      "..................",
      ".......vv.........",
      "......vKKv........",
      ".....vkKKkv....c..",
      "....vkKKKKkv...v..",
      "....vkcKKckv...v..",
      "....vkKKKKkv...v..",
      "...vvpKKKKpvv..v..",
      "..vpKKKKKKKKpv.v..",
      "..vpKKvKKvKKpvvv..",
      ".vpKKKkKKkKKKpv...",
      ".vpKKKKKKKKKKpv...",
      ".vpKKKvKKvKKKpv...",
      "..vpKKKKKKKKpv....",
      "..vpKKKkkKKKpv....",
      "..vpKKKKKKKKpv....",
      ".vpKKKKKKKKKKpv...",
      ".vKKKvKKKKvKKKv...",
      ".vvvvvvvvvvvvvv..."
    )
    private val ASSASSIN_0 = arrayOf(
      "vv................vv",
      "vVv...vvvvvv.....vVv",
      "vpvv.vkKKKKkv...vvpv",
      ".vpvvkcKKKKckv.vvpv.",
      "..vpvvKKKKKKkvvvpv..",
      "...vvpKKvvKKpvvpv...",
      "....vpKKKKKKKppv....",
      "...vvKKKKKKKKKKvv...",
      "..vpKKKKvKKvKKKKpv..",
      ".cCpkKKKkKKkKKKkpCc.",
      "cCc.vKKKvKKvKKKv.cCc",
      ".c..vkKKKKKKKKkv..c.",
      "....vkKKkkkkKKkv....",
      "...vkKKk....kKKkv...",
      "...vkKKk....kKKkv...",
      "..vkKKk......kKKkv..",
      "..vpkv........vkpkv.",
      "..vKKk........kKKkv.",
      ".vKKKk........kKKKv.",
      ".vKKKk........kKKKv.",
      ".vKKKv........vKKKv.",
      ".vvvvv........vvvvv."
    )
    private val ASSASSIN_1 = arrayOf(
      ".vv..............vv.",
      ".vVv..vvvvvv....vVv.",
      ".vpv.vkKKKKkv..vvpv.",
      "..vpvkcKKKKckvvvvp..",
      "...vvvKKKKKKkvvvv...",
      "...vvpKKvvKKpvvv....",
      "....vpKKKKKKKppv....",
      "...vvKKKKKKKKKKvvc..",
      "..vpKKKKvKKvKKKKcCc.",
      ".vpKKKKKkKKkKKKKkCc.",
      ".vvvKKKvKKvKKKv..c..",
      "....vkKKKKKKKKkv....",
      "....vkKKkkkkKKkv....",
      "...vkKKk....kKKkv...",
      "...vkKKk....kKKkv...",
      "..vkKKk......kKKkv..",
      "..vpkv........vkpkv.",
      "..vKKk........kKKkv.",
      ".vKKKk........kKKKv.",
      ".vKKKk........kKKKv.",
      ".vKKKv........vKKKv.",
      ".vvvvv........vvvvv."
    )
    private val ASSASSIN_KNEEL = arrayOf(
      "....................",
      "....................",
      "....................",
      "....................",
      "....................",
      "....................",
      "......vvvvvv........",
      "..vv.vkKKKKkv..vv...",
      ".vpvvkcKKKKckvvvpv..",
      "..vpvvKKKKKKkvvpv...",
      "...vvpKKvvKKpvvv....",
      "...vvpKKKKKKKppv....",
      "..vpKKKKKKKKKKKpv...",
      "..vpKKKKvKKvKKKpv...",
      "...vKKKKkKKkKKKv....",
      "...vkKKKKKKKKkv.....",
      "...vkKKkkkkKKkv.....",
      "..vkKKk....kKKkv....",
      "..vKKk......kKKv....",
      ".vKKKk.....vkKKkv...",
      ".vKKKv.....vKKKKv...",
      ".vvvvv.....vvvvvv..."
    )
    private val WYVERN_0 = arrayOf(
      ".vv......................vv.",
      "vVVv....................vVVv",
      "vpKVv..................vVKpv",
      "vpKKVv................vVKKpv",
      ".vpKKVv...vvvvvv.....vVKKpv.",
      ".vppKKVv.vkKKKKkv...vVKKppv.",
      "..vppKKVvkKKKcKKkv.vVKKppv..",
      "...vppKKKKKKKKKKKKvVKKppv...",
      "....vvpKKKKKKKKKKKKKKppv....",
      ".....vvpKKKvKKKKvKKKppv.....",
      "......vvKKKKKKKKKKKKvv......",
      ".......vvKKKkkkkKKKvv.......",
      "........vkKKk..kKKkv........",
      ".......vkKKv....vKKkv.......",
      ".......vvvv......vvvv.......",
      ".........vv......vv.........",
      "..........v......v..........",
      "............................"
    )
    private val WYVERN_1 = arrayOf(
      "............................",
      "............................",
      "............................",
      "..........vvvvvv............",
      ".........vkKKKKkv...........",
      "........vkKKKcKKkv..........",
      "....vvvvpKKKKKKKKpvvvv......",
      "..vvpKKKpKKKKKKKKpKKKpvv....",
      ".vpKKKKKKvKKKKKKvKKKKKKpv...",
      "vVKKKKKKKKKKKKKKKKKKKKKKVv..",
      "vpKKKKppvKKKkkKKKvppKKKKpv..",
      ".vpKKppv.vkKKKKkv.vppKKpv...",
      "..vpKKpv..vkKKkv...vpKKpv...",
      "...vKKv...vkKKkv....vKKv....",
      "...vvv...vkKKkv......vvv....",
      ".........vvvvvv.............",
      "..........vv.vv.............",
      "............................"
    )
    private val WYVERN_KNEEL = arrayOf(
      "............................",
      "............................",
      "............................",
      "............................",
      "............................",
      "..........vvvvvv............",
      ".........vkKKKKkv...........",
      "........vkKKKcKKkv..........",
      ".......vvpKKKKKKKKpvv.......",
      ".....vvpKKKKKKKKKKKKpvv.....",
      "....vpKKKKKKKKKKKKKKKKpv....",
      "...vpKKKvKKKKKKKKKKvKKKpv...",
      "...vpKKKpKKKKKKKKKKpKKKpv...",
      "....vppKKKkkkkkkkkKKKppv....",
      "....vppKKKKKKKKKKKKKKppv....",
      ".....vvKKKKkk..kkKKKKvv.....",
      "......vKKKKv....vKKKKv......",
      "......vvvvvv....vvvvvv......"
    )
    private val SENTINEL_0 = arrayOf(
      ".......mmmmmm.........",
      "......mMMMMMMm........",
      ".....mMmMMMMmMm.......",
      ".....mMrrMMrrMm.......",
      ".....mMnMMMMnMm.......",
      "....nnMMMMMMMMnn......",
      "...nmMMMMmmMMMMmn.....",
      "..nmMMMmmMMmmMMMmn....",
      "..nMMMmmMMMMmmMMMn....",
      "..nMMmMMmMMmMMmMMn....",
      ".nmMMmMMMMMMMMmMMmn...",
      ".nMMMmMMmMMmMMmMMMn...",
      ".nMMMmMMMMMMMMmMMMn...",
      "..nMMnnMMMMMMnnMMn....",
      "..nnn..mMMMMm..nnn....",
      ".......mMMMMm.........",
      "......mMMmmMMm........",
      "......mMMnnMMm........",
      "......mMM..MMm........",
      ".....mMMm..mMMm.......",
      ".....mMMm..mMMm.......",
      ".....nMMn..nMMn.......",
      ".....mMMm..mMMm.......",
      "....mMMMm..mMMMm......",
      "....nMMMn..nMMMn......",
      "....nnnnn..nnnnn......"
    )
    private val SENTINEL_1 = arrayOf(
      ".......mmmmmm.........",
      "......mMMMMMMm........",
      ".....mMmMMMMmMm.......",
      ".....mMRRMMRRMm.......",
      ".....mMnMMMMnMm.......",
      "....nnMMMMMMMMnn......",
      "...nmMMMMmmMMMMmn.....",
      "..nmMMMmmMMmmMMMmn....",
      ".nmMMMmmMMMMmmMMMmn...",
      ".nMMMmMMmMMmMMmMMMn...",
      ".nMMMmMMMMMMMMmMMMn...",
      ".nMMMmMMmMMmMMmMMMn...",
      "..nMMmMMMMMMMMmMMn....",
      "..nMMnnMMMMMMnnMMn....",
      "...nn..mMMMMm..nn.....",
      ".......mMMMMm.........",
      "......mMMmmMMm........",
      "......mMMnnMMm........",
      ".....mMMm..mMMm.......",
      ".....mMMm..mMMm.......",
      "....mMMm....mMMm......",
      "....nMMn....nMMn......",
      "....mMMm....mMMm......",
      "...mMMMm....mMMMm.....",
      "...nMMMn....nMMMn.....",
      "...nnnnn....nnnnn....."
    )
    private val HUNTER_PORTRAIT = arrayOf(
      "....hhhhh.....",
      "...hHHhhhH....",
      "..hhkhhhhkh...",
      "..hhssssshh...",
      "..hsksksksh...",
      "..hsssdsssh...",
      "...hsswssh....",
      "...kHHHHHk....",
      "..kHhhhhhHk...",
      "..kHhHhhHhHk..",
      "..kHhhhhhhHk..",
      "..kHhhKKhhHk..",
      "..kHhhhhhhHk..",
      "..kkkkkkkkkk.."
    )
    private val MONARCH_PORTRAIT = arrayOf(
      "....v.v.v.....",
      "...vkKKKkv....",
      "..vkKKKKKkv...",
      "..vksscsskv...",
      "..vkskCsksv...",
      "..vkssdsscv...",
      "..vpkKkkKpv...",
      ".vpvKKKKKvpv..",
      ".vpKKvKKvKpv..",
      ".vpKKkKKkKpv..",
      ".vpKKKKKKKpv..",
      ".vppKvKKvppv..",
      "..vpKKKKKpv...",
      "..vvvvvvvvv..."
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
      '[' to arrayOf("##..", "#...", "#...", "#...", "##..", "...."),
      ']' to arrayOf("##..", ".#..", ".#..", ".#..", "##..", "...."),
      '/' to arrayOf("...#", "..#.", "..#.", ".#..", "#...", "...."),
      ' ' to arrayOf("....", "....", "....", "....", "....", "....")
    )
  }
}
