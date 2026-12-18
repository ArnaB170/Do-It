/**
 * Handcrafted 16-bit pixel-art Roronoa Zoro sprites (32x32, 10 distinct poses)
 * and 14x14 HUD portraits (with & without black bandana).
 * Every pose is bottom-aligned flush to row 31 so Zoro sits squarely on the deck
 * at integer scale = 2 (64x64 px) with dark warm outlines (#14101c) and 3-tone shading.
 */
import type { ZoroPose } from "./zoro-workout-logic";
import type { PixelSprite } from "./pixel-battle-sprites";

export const ZORO_PALETTE: Record<string, string> = {
  k: "#14101c", // Deep warm-ink outline
  w: "#f7f4eb", // White highlight / teeth / glint
  s: "#efc097", // Athletic tanned skin base
  S: "#ffdfc4", // Skin muscle highlight
  d: "#bf845b", // Muscle shadow / crease
  r: "#d9483b", // Crimson chest scar / Sandai Kitetsu
  g: "#46b852", // Iconic moss-green hair mid
  G: "#7cf083", // Green hair highlight / Haki emerald
  h: "#1f612f", // Haramaki sash shadow / dark hair root
  H: "#2f8f47", // Haramaki waist sash mid
  b: "#1a1b26", // Black bandana / boots / straps
  B: "#383c4f", // Charcoal highlight on bandana/boots
  p: "#202736", // Training pants base
  P: "#344057", // Pants muscle highlight
  y: "#ffd23f", // 3 gold earrings / brass tsuba
  i: "#566378", // Iron weight mid
  I: "#97a9c2", // Iron metallic highlight
  j: "#2b3342", // Iron deep shadow
  v: "#c75cd4", // Enma violet-magenta Haki glint
};

/* ------------------------------------------------------------------ */
/* Sleep poses (32x32, relaxed nap on deck, chest breathing)          */
/* ------------------------------------------------------------------ */

const ZORO_SLEEP0: PixelSprite = {
  width: 32,
  height: 32,
  rows: [
    "................................", // 0
    "................................", // 1
    "................................", // 2
    "................................", // 3
    "................................", // 4
    "................................", // 5
    "................................", // 6
    "................................", // 7
    "................................", // 8
    "................................", // 9
    "................................", // 10
    "................................", // 11
    "................................", // 12
    "................................", // 13
    "................................", // 14
    "................................", // 15
    "......k..k..k...................", // 16
    ".....kGkkGkkGk..................", // 17
    "....kGGgggggGGk.................", // 18
    "...khggGGGGGgghk................", // 19
    "...kghgsssssghgk................", // 20
    "...kyskkssskksk.................", // 21
    "...ksssdssddssk.................", // 22
    "..kSSssSSssSSsskk...............", // 23
    ".kSSdsrdsSSsdSSSSkkk............", // 24
    ".kssskSdsrsSSkSSsSSskk..........", // 25
    ".kddskSSddSSSkppPPpppkkk........", // 26
    "..kkkHHHHHHHHkpppPPppbbbk.......", // 27
    "...khhhhhhhhhkppppppbbbbbk......", // 28
    "...kppPPpppppppppbbkbbbbbk......", // 29
    "...kppppppppppppppbkbbbbbk......", // 30
    "....kkkkkkkkkkkkkkkkkkkkk.......", // 31
  ],
};

const ZORO_SLEEP1: PixelSprite = {
  width: 32,
  height: 32,
  rows: [
    "................................", // 0
    "................................", // 1
    "................................", // 2
    "................................", // 3
    "................................", // 4
    "................................", // 5
    "................................", // 6
    "................................", // 7
    "................................", // 8
    "................................", // 9
    "................................", // 10
    "................................", // 11
    "................................", // 12
    "................................", // 13
    "................................", // 14
    "......k..k..k...................", // 15
    ".....kGkkGkkGk..................", // 16
    "....kGGgggggGGk.................", // 17
    "...khggGGGGGgghk................", // 18
    "...kghgsssssghgk................", // 19
    "...kyskkssskksk.................", // 20
    "...ksssdswwwssk.................", // 21
    "..kSSssSSssSSsskk...............", // 22
    ".kSSdsrdsSSsdSSSSkkk............", // 23
    ".kSSssSdsrsSSkSSsSSskk..........", // 24
    ".kssskSSddSSSkSSsSSsSkkk........", // 25
    ".kddkHHHHHHHHkppPPpppbbbk.......", // 26
    "..kkkhhhhhhhhkpppPPpbbbbbk......", // 27
    "...kppppppppppppppppbbbbbk......", // 28
    "...kppPPpppppppppbbkbbbbbk......", // 29
    "...kppppppppppppppbkbbbbbk......", // 30
    "....kkkkkkkkkkkkkkkkkkkkk.......", // 31
  ],
};

/* ------------------------------------------------------------------ */
/* Tier 1 Warmup: Horizontal Pushups w/ 500 KG Iron Plate on Back     */
/* ------------------------------------------------------------------ */

const ZORO_PUSHUP0: PixelSprite = {
  width: 32,
  height: 32,
  rows: [
    "................................", // 0
    "................................", // 1
    "................................", // 2
    "................................", // 3
    "................................", // 4
    "................................", // 5
    "................................", // 6
    "................................", // 7
    "................................", // 8
    "................................", // 9
    "................................", // 10
    "................................", // 11
    "................................", // 12
    "................................", // 13
    "................................", // 14
    "................................", // 15
    "................................", // 16
    "................................", // 17
    "................................", // 18
    "................................", // 19
    "...........kkkkkkkkkk...........", // 20
    "..........kIIIIIIIIIIk..........", // 21
    ".........kIiiiiiiiiiiIk.........", // 22
    "....k..k.kjijjijjijjijk.........", // 23
    "...kGkkGkkkkkkkkkkkkkkk.........", // 24
    "..kGGggGgkSSssSSsSSHHkkk........", // 25
    ".khgggggghSSdrssSSdHHppppkk.....", // 26
    ".kssssssskSSssSSSSsHHppPPppkk...", // 27
    ".kskksssdkkSSSk..kkpppppppbbbk..", // 28
    "..kswwssdk.kddk....kkkkkkkkbbk..", // 29
    "...kkkkkk..ksskk..........kbbk..", // 30
    "...........kkkkk..........kkkk..", // 31
  ],
};

const ZORO_PUSHUP1: PixelSprite = {
  width: 32,
  height: 32,
  rows: [
    "................................", // 0
    "................................", // 1
    "................................", // 2
    "................................", // 3
    "................................", // 4
    "................................", // 5
    "................................", // 6
    "................................", // 7
    "................................", // 8
    "................................", // 9
    "................................", // 10
    "................................", // 11
    "................................", // 12
    "................................", // 13
    "................................", // 14
    "................................", // 15
    "................................", // 16
    "...........kkkkkkkkkk...........", // 17
    "..........kIIIIIIIIIIk..........", // 18
    ".........kIiiiiiiiiiiIk.........", // 19
    "....k..k.kjijjijjijjijk.........", // 20
    "...kGkkGkkkkkkkkkkkkkkk.........", // 21
    "..kGGggGgkSSssSSsSSHHkkk........", // 22
    ".khgggggghSSdrssSSdHHppppkk.....", // 23
    ".kssssssskSSssSSSSsHHppPPppkk...", // 24
    ".kskksssdkkSSsk...kkppppppbbbk..", // 25
    "..ksssssdk.kddk.....kkkkkkkbbk..", // 26
    "...kkkkkk..kssk...........kbbk..", // 27
    "...........kddk...........kbbk..", // 28
    "...........kssk...........kbbk..", // 29
    "...........kddkk..........kbbk..", // 30
    "...........kkkkk..........kkkk..", // 31
  ],
};

/* ------------------------------------------------------------------ */
/* Tier 2 Heavy: Standing Overhead Press (front-rack -> lockout)      */
/* Massive round iron barbell plates are overlaid around his hands!   */
/* ------------------------------------------------------------------ */

const ZORO_LIFT0: PixelSprite = {
  width: 32,
  height: 32,
  rows: [
    "................................", // 0
    "................................", // 1
    "................................", // 2
    "................................", // 3
    "................................", // 4
    "................................", // 5
    "................................", // 6
    "............k..k..k.............", // 7
    "...........kGkkGkkGk............", // 8
    "..........kGGgggggGGk...........", // 9
    ".........khggGGGGGgghk..........", // 10
    ".........kghgsssssghgk..........", // 11
    ".........kyskwksskwksk..........", // 12
    ".........ksssdssddssk...........", // 13
    "....kkkk.ksssdwwsddsk.kkkk......", // 14
    "...kSSskkkSSssSSssSSkkkSSsk.....", // 15
    "...kSSskkSSdsrdsSSsdSSkSSsk.....", // 16
    "...kddskkSSskSdsrsSSksskddk.....", // 17
    "....kkSSkddk.kSSddSSkSSkkk......", // 18
    ".....kkk.....kHHHHHHk.kk........", // 19
    ".............khhhhhhk...........", // 20
    "............kppppppppk..........", // 21
    "...........kpPPppppPPpk.........", // 22
    "..........kppppk..kppppk........", // 23
    ".........kppPPk....kPPppk.......", // 24
    ".........kppppk....kppppk.......", // 25
    "........kppPPk......kPPppk......", // 26
    "........kppppk......kppppk......", // 27
    "........kbbbbk......kbbbbk......", // 28
    ".......kbBBbbk......kbbBBbk.....", // 29
    ".......kbbbbbk......kbbbbbk.....", // 30
    ".......kkkkkkk......kkkkkkk.....", // 31
  ],
};

const ZORO_LIFT1: PixelSprite = {
  width: 32,
  height: 32,
  rows: [
    "................................", // 0
    "................................", // 1
    "................................", // 2
    "......kkkk............kkkk......", // 3
    ".....kSSsk............kSSsk.....", // 4
    ".....kSSsk............kSSsk.....", // 5
    "......kddk..k..k..k...kddk......", // 6
    "......kSSk.kGkkGkkGk..kSSk......", // 7
    ".......kSSkGGgggggGGkkSSk.......", // 8
    ".......kddkggGGGGGgghkddk.......", // 9
    "........kSSgsssssghgSSk.........", // 10
    ".........kyskwksskwksk..........", // 11
    ".........ksssdwwsddsk...........", // 12
    "..........kSSssSSssSSk..........", // 13
    "..........kSSdsrdsSSSk..........", // 14
    "..........kSSskSdsrsSk..........", // 15
    "...........kSSddSSddk...........", // 16
    "...........kHHHHHHHHk...........", // 17
    "...........khhhhhhhhk...........", // 18
    "..........kppppppppppk..........", // 19
    ".........kpPPppppppPPpk.........", // 20
    ".........kppppk..kppppk.........", // 21
    "........kppPPk....kPPppk........", // 22
    "........kppppk....kppppk........", // 23
    "........kppPPk....kPPppk........", // 24
    "........kppppk....kppppk........", // 25
    "........kppppk....kppppk........", // 26
    "........kbbbbk....kbbbbk........", // 27
    ".......kbBBbbk....kbbBBbk.......", // 28
    ".......kbbbbbk....kbbbbbk.......", // 29
    ".......kbbbbbk....kbbbbbk.......", // 30
    ".......kkkkkkk....kkkkkkk.......", // 31
  ],
};

/* ------------------------------------------------------------------ */
/* Tier 3 Overdrive: BLACK BANDANA ON + 4-TON HAKI BARBELL            */
/* ------------------------------------------------------------------ */

const ZORO_OVERDRIVE0: PixelSprite = {
  width: 32,
  height: 32,
  rows: [
    "................................", // 0
    "................................", // 1
    "................................", // 2
    "................................", // 3
    "................................", // 4
    "................................", // 5
    "................................", // 6
    "............k..k..k.............", // 7
    "...........kGkkGkkGk............", // 8
    "..........kGGgggggGGk...........", // 9
    "........kkbbbbbbbbbbbk..........", // 10
    "......kkbBbbbbbbbbbbbbk.........", // 11
    ".....kbb..kyskwksskwksk.........", // 12
    ".........ksssdssddssk...........", // 13
    "....kkkk.ksssdwwsddsk.kkkk......", // 14
    "...kSSskkkSSssSSssSSkkkSSsk.....", // 15
    "...kSSskkSSdsrdsSSsdSSkSSsk.....", // 16
    "...kddskkSSskSdsrsSSksskddk.....", // 17
    "....kkSSkddk.kSSddSSkSSkkk......", // 18
    ".....kkk.....kHHHHHHk.kk........", // 19
    ".............khhhhhhk...........", // 20
    "............kppppppppk..........", // 21
    "...........kpPPppppPPpk.........", // 22
    "..........kppppk..kppppk........", // 23
    ".........kppPPk....kPPppk.......", // 24
    ".........kppppk....kppppk.......", // 25
    "........kppPPk......kPPppk......", // 26
    "........kppppk......kppppk......", // 27
    "........kbbbbk......kbbbbk......", // 28
    ".......kbBBbbk......kbbBBbk.....", // 29
    ".......kbbbbbk......kbbbbbk.....", // 30
    ".......kkkkkkk......kkkkkkk.....", // 31
  ],
};

const ZORO_OVERDRIVE1: PixelSprite = {
  width: 32,
  height: 32,
  rows: [
    "................................", // 0
    "................................", // 1
    "................................", // 2
    "......kkkk............kkkk......", // 3
    ".....kSSsk............kSSsk.....", // 4
    ".....kSSsk............kSSsk.....", // 5
    "......kddk..k..k..k...kddk......", // 6
    "......kSSk.kGkkGkkGk..kSSk......", // 7
    ".......kSSkbbbbbbbbbk.kSSk......", // 8
    "......kkbBbbbbbbbbbbbkSSk.......", // 9
    ".....kbbkSSksssssskSSkddk.......", // 10
    ".........kyskwksskwksk..........", // 11
    ".........ksssdwwsddsk...........", // 12
    "..........kSSssSSssSSk..........", // 13
    "..........kSSdsrdsSSSk..........", // 14
    "..........kSSskSdsrsSk..........", // 15
    "...........kSSddSSddk...........", // 16
    "...........kHHHHHHHHk...........", // 17
    "...........khhhhhhhhk...........", // 18
    "..........kppppppppppk..........", // 19
    ".........kpPPppppppPPpk.........", // 20
    ".........kppppk..kppppk.........", // 21
    "........kppPPk....kPPppk........", // 22
    "........kppppk....kppppk........", // 23
    "........kppPPk....kPPppk........", // 24
    "........kppppk....kppppk........", // 25
    "........kppppk....kppppk........", // 26
    "........kbbbbk....kbbbbk........", // 27
    ".......kbBBbbk....kbbBBbk.......", // 28
    ".......kbbbbbk....kbbbbbk.......", // 29
    ".......kbbbbbk....kbbbbbk.......", // 30
    ".......kkkkkkk....kkkkkkk.......", // 31
  ],
};

/* ------------------------------------------------------------------ */
/* Tier 4 Complete: Heroic Bandana Arms-Crossed "Nothing Happened"    */
/* ------------------------------------------------------------------ */

const ZORO_VICTORY: PixelSprite = {
  width: 32,
  height: 32,
  rows: [
    "................................", // 0
    "................................", // 1
    "................................", // 2
    "................................", // 3
    "................................", // 4
    "............k..k..k.............", // 5
    "...........kGkkGkkGk............", // 6
    "..........kGGgggggGGk...........", // 7
    "........kkbbbbbbbbbbbk..........", // 8
    "......kkbBbbbbbbbbbbbbk.........", // 9
    ".....kbb..kyskwksskwksk.........", // 10
    "..........ksssdwwssddsk.........", // 11
    "...........kssddddssk...........", // 12
    ".........kkSSssSSssSSkk.........", // 13
    "........kSSsSSdsrdsSSsSk........", // 14
    ".......kSSskkksssskkkSSSk.......", // 15
    ".......kSSkSSdSSSSdSSkSSk.......", // 16
    ".......kddkddSSkkSSddkddk.......", // 17
    "........kkkkkkkkkkkkkkkk........", // 18
    "..........kHHHHHHHHHHk..........", // 19
    "..........khhhhhhhhhhk..........", // 20
    ".........kppppppppppppk.........", // 21
    "........kpPPppppppppPPpk........", // 22
    "........kppppkk..kkppppk........", // 23
    "........kppPPk....kPPppk........", // 24
    "........kppppk....kppppk........", // 25
    "........kppPPk....kPPppk........", // 26
    "........kbbbbk....kbbbbk........", // 27
    ".......kbBBbbk....kbbBBbk.......", // 28
    ".......kbbbbbk....kbbbbbk.......", // 29
    ".......kbbbbbk....kbbbbbk.......", // 30
    ".......kkkkkkk....kkkkkkk.......", // 31
  ],
};

/* ------------------------------------------------------------------ */
/* Overdue / Tired Stance (hands on knees, steaming, ready to go)     */
/* ------------------------------------------------------------------ */

const ZORO_TIRED: PixelSprite = {
  width: 32,
  height: 32,
  rows: [
    "................................", // 0
    "................................", // 1
    "................................", // 2
    "................................", // 3
    "................................", // 4
    "................................", // 5
    "................................", // 6
    "................................", // 7
    "................................", // 8
    "............k..k..k.............", // 9
    "...........kGkkGkkGk............", // 10
    "..........kGGgggggGGk...........", // 11
    ".........khggGGGGGgghk..........", // 12
    ".........kghgsssssghgk..........", // 13
    ".........kyskdkssdksk...........", // 14
    ".........ksssdwwsddsk...........", // 15
    "........kkSSssSSssSSkk..........", // 16
    ".......kSSsSSdsrdsSSsSk.........", // 17
    "......kSSskSSsdssrsSkSSk........", // 18
    "......kddk.kSSddSSddkddk........", // 19
    ".......kkk.kHHHHHHHHkkk.........", // 20
    "...........khhhhhhhhk...........", // 21
    "..........kppppppppppk..........", // 22
    ".........kpPPppppppPPpk.........", // 23
    ".........kppppk..kppppk.........", // 24
    ".........kppPPk..kPPppk.........", // 25
    ".........kppppk..kppppk.........", // 26
    ".........kbbbbk..kbbbbk.........", // 27
    "........kbBBbbk..kbbBBbk........", // 28
    "........kbbbbbk..kbbbbbk........", // 29
    "........kbbbbbk..kbbbbbk........", // 30
    "........kkkkkkk..kkkkkkk........", // 31
  ],
};

export const ZORO_SPRITES: Record<ZoroPose, PixelSprite> = {
  sleep0: ZORO_SLEEP0,
  sleep1: ZORO_SLEEP1,
  pushup0: ZORO_PUSHUP0,
  pushup1: ZORO_PUSHUP1,
  lift0: ZORO_LIFT0,
  lift1: ZORO_LIFT1,
  overdrive0: ZORO_OVERDRIVE0,
  overdrive1: ZORO_OVERDRIVE1,
  victory: ZORO_VICTORY,
  tired: ZORO_TIRED,
};

/* ------------------------------------------------------------------ */
/* HUD Portraits (14x14) - ALWAYS drawn via drawZoroSprite!           */
/* ------------------------------------------------------------------ */

export const ZORO_PORTRAIT: PixelSprite = {
  width: 14,
  height: 14,
  rows: [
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
    ".kkkkkkkkkkkk.",
  ],
};

export const ZORO_BANDANA_PORTRAIT: PixelSprite = {
  width: 14,
  height: 14,
  rows: [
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
    ".kkkkkkkkkkkk.",
  ],
};

export function drawZoroSprite(
  ctx: CanvasRenderingContext2D,
  sprite: PixelSprite,
  centerX: number,
  bottomY: number,
  options?: { alpha?: number; scale?: number },
): void {
  const scale = Math.max(1, Math.round(options?.scale ?? 1));
  const x0 = Math.round(centerX - (sprite.width * scale) / 2);
  const y0 = Math.round(bottomY - sprite.height * scale);
  const prevAlpha = ctx.globalAlpha;
  if (options?.alpha !== undefined) ctx.globalAlpha = prevAlpha * options.alpha;

  for (let row = 0; row < sprite.height; row++) {
    const line = sprite.rows[row];
    for (let col = 0; col < sprite.width; col++) {
      const ch = line[col];
      if (ch === ".") continue;
      const color = ZORO_PALETTE[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x0 + col * scale, y0 + row * scale, scale, scale);
    }
  }
  if (options?.alpha !== undefined) ctx.globalAlpha = prevAlpha;
}

/** Validates every row width and palette key across all Zoro sprites & portraits. */
export function validateZoroSprites(): string[] {
  const errors: string[] = [];
  const check = (name: string, sp: PixelSprite) => {
    if (sp.rows.length !== sp.height) {
      errors.push(`${name}: expected ${sp.height} rows, got ${sp.rows.length}`);
    }
    sp.rows.forEach((r, idx) => {
      if (r.length !== sp.width) {
        errors.push(`${name}[${idx}]: expected width ${sp.width}, got ${r.length}`);
      }
      for (const ch of r) {
        if (ch !== "." && !ZORO_PALETTE[ch]) {
          errors.push(`${name}[${idx}]: unknown palette key "${ch}"`);
        }
      }
    });
  };
  for (const [k, s] of Object.entries(ZORO_SPRITES)) check(`zoro.${k}`, s);
  check("portrait.zoro", ZORO_PORTRAIT);
  check("portrait.bandana", ZORO_BANDANA_PORTRAIT);
  return errors;
}
