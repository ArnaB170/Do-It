/**
 * Handcrafted 16-bit pixel-art sprite matrices, HUD portraits, and 4x6 bitmap font
 * for the "Naruto vs Pain" theme. Every sprite uses dark warm outlines (#14101c)
 * and 3-tone shading so silhouettes stay sharp at 300x200 and integer upscales.
 */
import type { NarutoPose, PainPose } from "./pixel-battle-logic";

export interface PixelSprite {
  readonly width: number;
  readonly height: number;
  readonly rows: readonly string[];
}

export const PIXEL_PALETTE: Record<string, string> = {
  // Outlines, metals & neutral skin
  k: "#14101c", // Deep warm-ink outline
  w: "#f7f4eb", // Crisp off-white trim / highlight
  m: "#8b95ad", // Headband steel mid
  n: "#d2dced", // Steel shine
  s: "#f6caa6", // Naruto skin base
  d: "#cf936e", // Naruto skin shadow
  p: "#e6e0f0", // Pain pale Deva skin
  q: "#b4aac6", // Pain pale skin shadow

  // Naruto Shippuden (hair, blue Konoha band, orange/black jumpsuit, blue eyes)
  y: "#f4b41b", // Blonde hair mid
  Y: "#ffe866", // Blonde hair tip highlight
  h: "#b56f12", // Blonde hair root shadow
  b: "#202538", // Navy headband / black Shippuden top
  B: "#3a425e", // Jacket charcoal highlight
  o: "#ff7a1a", // Shippuden bright orange
  O: "#ffad42", // Orange highlight
  r: "#c44210", // Orange shadow / crimson Uzumaki trim
  e: "#3399ff", // Naruto blue eye

  // Pain / Tendo (burnt orange hair, Akatsuki black cloak, red clouds, Rinnegan)
  g: "#e57b32", // Pain burnt-orange hair mid
  G: "#ffa854", // Pain hair highlight
  t: "#943e14", // Pain hair shadow
  a: "#1b1926", // Akatsuki cloak dark base
  A: "#34304a", // Akatsuki cloak fold highlight
  c: "#cc1f30", // Akatsuki crimson cloud / collar lining
  C: "#ff4757", // Crimson highlight
  v: "#bfa2ff", // Rinnegan pale violet
  V: "#7c52c9", // Rinnegan deep purple ring

  // Chakra / Impact
  z: "#47d7ff", // Rasengan cyan
  Z: "#c7f8ff", // Rasengan bright core
};

/* ------------------------------------------------------------------ */
/* Naruto Uzumaki (28x34, facing right)                                */
/* ------------------------------------------------------------------ */

const NARUTO_IDLE0: PixelSprite = {
  width: 28,
  height: 34,
  rows: [
    ".........k..k..k............", // 0
    "........kYkkykkYk...........", // 1
    ".......kYYyyyyyYYk..........", // 2
    "......kYyyyyyyyyYYk.........", // 3
    ".....khyyYYYYYyyyyhk........", // 4
    ".....kbbbbbbbbbbbbk.........", // 5
    "....kBbbmmnnnnmmbbBk........", // 6
    ".....kbbmmkmmkmmbbk.........", // 7
    "......khhssssssssk..........", // 8
    "......kssskssskssk..........", // 9
    ".....kskekssssskek..........", // 10
    ".....ksddssssssddsk.........", // 11
    "......kssdwwwwdssk..........", // 12
    ".......kssddddssk...........", // 13
    "......kbwwkkkkwwbk..........", // 14
    "....kkOBbbbbbbbBOkk.........", // 15
    "...kOObBBBBBBBBBboOk........", // 16
    "..kOorbBbBBBBBBbBroOk.......", // 17
    "..ksskbBbbbrrbbbBkssk.......", // 18
    "..kdk.kbbbbbbbbbbk.kdk......", // 19
    "......koooooooook...........", // 20
    "......korrrrrrrok...........", // 21
    "......koooookooook..........", // 22
    "......koook..kwwok..........", // 23
    "......koork..kwwrk..........", // 24
    ".....koook....koook.........", // 25
    ".....kork......kork.........", // 26
    ".....koork....koork.........", // 27
    ".....kork......kork.........", // 28
    ".....kssbk....kssbk.........", // 29
    "....kbbssk....kbbssk........", // 30
    "....kbbbbk....kbbbbk........", // 31
    "....kkkkkk....kkkkkk........", // 32
    "............................", // 33
  ],
};

const NARUTO_IDLE1: PixelSprite = {
  width: 28,
  height: 34,
  rows: [
    "............................", // 0
    ".........k..k..k............", // 1
    "........kYkkykkYk...........", // 2
    ".......kYYyyyyyYYk..........", // 3
    "......kYyyyyyyyyYYk.........", // 4
    ".....khyyYYYYYyyyyhk........", // 5
    ".....kbbbbbbbbbbbbk.........", // 6
    "....kBbbmmnnnnmmbbBk........", // 7
    ".....kbbmmkmmkmmbbk.........", // 8
    "......khhssssssssk..........", // 9
    "......kssskssskssk..........", // 10
    ".....kskekssssskek..........", // 11
    ".....ksddssssssddsk.........", // 12
    "......kssdwwwwdssk..........", // 13
    "......kbwwkkkkwwbk..........", // 14
    "....kkOBbbbbbbbBOkk.........", // 15
    "...kOObBBBBBBBBBboOkk.......", // 16
    "..kOorbBbBBBBBBbBrsssk......", // 17
    "..ksskbBbbbrrbbbBkdkk.......", // 18
    "..kdk.kbbbbbbbbbbk..........", // 19
    "......koooooooook...........", // 20
    "......korrrrrrrok...........", // 21
    "......koooookooook..........", // 22
    "......koook..kwwok..........", // 23
    ".....koook....kwwrk.........", // 24
    ".....kork......koook........", // 25
    "....koook......koork........", // 26
    "....kork........kork........", // 27
    "....kssbk......kssbk........", // 28
    "...kbbssk......kbbssk.......", // 29
    "...kbbbbk......kbbbbk.......", // 30
    "...kkkkkk......kkkkkk.......", // 31
    "............................", // 32
    "............................", // 33
  ],
};

const NARUTO_DASH: PixelSprite = {
  width: 28,
  height: 34,
  rows: [
    "............................", // 0
    "............................", // 1
    "...........k..k..k..........", // 2
    "..........kYkkykkYk.........", // 3
    ".........kYYyyyyyYYk........", // 4
    "........khyyYYYYYyyhk.......", // 5
    "........kbbbbbbbbbbbk.......", // 6
    ".....kkkBbbmmnnnmmbbBk......", // 7
    "....kbbb.kbbmmkmmkbbk.......", // 8
    "........khhssssssssk........", // 9
    "........kssskssskssk........", // 10
    ".......kskekssssskek........", // 11
    ".......ksddssssssddsk.......", // 12
    "........kssddwwddssk........", // 13
    "......kkbwwkkkkwwbk.........", // 14
    "....kOOBbbbbbbbBOk..........", // 15
    "...kOOrbBBBBBBBBboOkk.......", // 16
    "..kssskbbbbbrrbbbBsssk......", // 17
    "...kdk.kbbbbbbbbbBkdk.......", // 18
    "......koooooooook...........", // 19
    ".....korrrrrrrok............", // 20
    "....koooookooook............", // 21
    "...koook....kwwok...........", // 22
    "..kork.......kwwrk..........", // 23
    ".koork........koook.........", // 24
    ".kssbk.........koork........", // 25
    "kbbssk.........kork.........", // 26
    "kbbbbk.........kssbk........", // 27
    "kkkkkk........kbbssk........", // 28
    "..............kbbbbk........", // 29
    "..............kkkkkk........", // 30
    "............................", // 31
    "............................", // 32
    "............................", // 33
  ],
};

const NARUTO_STRIKE: PixelSprite = {
  width: 28,
  height: 34,
  rows: [
    "............................", // 0
    "...........k..k..k..........", // 1
    "..........kYkkykkYk.........", // 2
    ".........kYYyyyyyYYk........", // 3
    "........khyyYYYYYyyhk.......", // 4
    "........kbbbbbbbbbbbk.......", // 5
    "....kkkkBbbmmnnnmmbbBk......", // 6
    "...kbbb..kbbmmkmmkbbk.......", // 7
    "........khhssssssssk........", // 8
    "........kssskssskssk........", // 9
    ".......kskekssssskek........", // 10
    ".......ksddsswwssddsk.......", // 11
    "........kssddddddssk........", // 12
    ".......kbwwkkkkwwbk.........", // 13
    ".....kkOBbbbbbbbBOkkkk......", // 14
    "....kOObBBBBBBBBBoOoooOsk...", // 15
    "...kOorkbBBBBBBBBbbbbssdk...", // 16
    "...ksskkbbbbbrrbbbkkkkkk....", // 17
    "....kdk.kbbbbbbbbbk.........", // 18
    ".......koooooooook..........", // 19
    "......korrrrrrrok...........", // 20
    ".....koooookooook...........", // 21
    "....koook....kwwook.........", // 22
    "...kork.......kwwrk.........", // 23
    "..koork........koook........", // 24
    ".kork...........koork.......", // 25
    ".kssbk..........kork........", // 26
    "kbbssk..........kssbk.......", // 27
    "kbbbbk.........kbbssk.......", // 28
    "kkkkkk.........kbbbbk.......", // 29
    "...............kkkkkk.......", // 30
    "............................", // 31
    "............................", // 32
    "............................", // 33
  ],
};

const NARUTO_HURT: PixelSprite = {
  width: 28,
  height: 34,
  rows: [
    "............................", // 0
    ".....k..k..k................", // 1
    "....kYkkykkYk...............", // 2
    "...kYYyyyyyYYk..............", // 3
    "..khyyYYYYYyyhk.............", // 4
    "..kbbbbbbbbbbbk.............", // 5
    ".kBbbmmnnnmmbbBk............", // 6
    "..kbbmmkmmkbbk..............", // 7
    "...khhssssssssk.............", // 8
    "...kssskssskssk.............", // 9
    "..ksddssssssddsk............", // 10
    "..ksddsswwssddsk............", // 11
    "...kssddddddssk.............", // 12
    "....kbwwkkwwbk..............", // 13
    "..kkOBbbbbbbBOkk............", // 14
    ".kOObBBBBBBBBboOk...........", // 15
    "ksskkbBBBBBBbBrsssk.........", // 16
    "kdk.kbbbbbbbbbkdkk..........", // 17
    ".....kbbbbbbbk..............", // 18
    ".....koooooook..............", // 19
    ".....korrrrrok..............", // 20
    "....koooookoook.............", // 21
    "....koork..kwwok............", // 22
    "...koook....kwwrk...........", // 23
    "...kork......koork..........", // 24
    "..koork.......kork..........", // 25
    "..kssbk.......kssbk.........", // 26
    ".kbbssk......kbbssk.........", // 27
    ".kbbbbk......kbbbbk.........", // 28
    ".kkkkkk......kkkkkk.........", // 29
    "............................", // 30
    "............................", // 31
    "............................", // 32
    "............................", // 33
  ],
};

const NARUTO_VICTORY: PixelSprite = {
  width: 28,
  height: 34,
  rows: [
    "...................kssk.....", // 0
    "........k..k..k...kssdk.....", // 1
    ".......kYkkykkYk..kOOk......", // 2
    "......kYYyyyyyYYkkOOrk......", // 3
    ".....khyyYYYYYyyhkOOk.......", // 4
    ".....kbbbbbbbbbbbkOrk.......", // 5
    "....kBbbmmnnnnmmbBOk........", // 6
    ".....kbbmmkmmkmmbbk.........", // 7
    "......khhssssssssk..........", // 8
    "......kssskssskssk..........", // 9
    ".....kskekssssskek..........", // 10
    ".....ksddsswwwwsddsk........", // 11
    "......kssddssddssk..........", // 12
    "......kbwwkkkkwwbk..........", // 13
    "....kkOBbbbbbbbBOk..........", // 14
    "...kOObBBBBBBBBbOk..........", // 15
    "..kOorbBbBBBBBBbBk..........", // 16
    "..ksskbBbbbrrbbbbk..........", // 17
    "..kdk.kbbbbbbbbbbk..........", // 18
    "......koooooooook...........", // 19
    "......korrrrrrrok...........", // 20
    "......koooookooook..........", // 21
    "......koork..kwwok..........", // 22
    ".....koook....kwwrk.........", // 23
    ".....kork......koork........", // 24
    ".....koork.....kork.........", // 25
    ".....kork......koork........", // 26
    ".....kssbk.....kssbk........", // 27
    "....kbbssk....kbbssk........", // 28
    "....kbbbbk....kbbbbk........", // 29
    "....kkkkkk....kkkkkk........", // 30
    "............................", // 31
    "............................", // 32
    "............................", // 33
  ],
};

const NARUTO_DOWN: PixelSprite = {
  width: 28,
  height: 34,
  rows: [
    "............................", // 0
    "............................", // 1
    "............................", // 2
    "............................", // 3
    "............................", // 4
    "............................", // 5
    "............................", // 6
    "............................", // 7
    "............................", // 8
    "............................", // 9
    "............................", // 10
    "............................", // 11
    "............................", // 12
    "............................", // 13
    "............................", // 14
    "............................", // 15
    "............................", // 16
    "............................", // 17
    "............................", // 18
    "............................", // 19
    "............................", // 20
    "............................", // 21
    "............................", // 22
    ".....k.k....................", // 23
    "...kYYyYyk..................", // 24
    "..khyyyyyyk...kkkkkk........", // 25
    "..kbbmnmbhskkObbbbboOkkk....", // 26
    "..kssdkssssskBBBBbboooooo...", // 27
    "...kssddkssdkbbbbbrroooook..", // 28
    "....kkkkkkkkbbbbbboorwwork..", // 29
    ".......kssdkbbbbboooowwok...", // 30
    "........kkkkkkkkkbbkkbbk....", // 31
    ".................kkkkkkkk...", // 32
    "............................", // 33
  ],
};

export const NARUTO_SPRITES: Record<NarutoPose, PixelSprite> = {
  idle0: NARUTO_IDLE0,
  idle1: NARUTO_IDLE1,
  dash: NARUTO_DASH,
  strike: NARUTO_STRIKE,
  hurt: NARUTO_HURT,
  victory: NARUTO_VICTORY,
  down: NARUTO_DOWN,
};

/* ------------------------------------------------------------------ */
/* Pain / Deva Path (28x34, facing left)                               */
/* ------------------------------------------------------------------ */

const PAIN_IDLE0: PixelSprite = {
  width: 28,
  height: 34,
  rows: [
    "...........k..k..k..........", // 0
    "..........kGkkGkkgk.........", // 1
    ".........kGGgggggGGk........", // 2
    "........kGggggggggtGk.......", // 3
    ".......ktggGGGGgggttk.......", // 4
    "........kbbbbbbbbbbk........", // 5
    ".......kBbbmmnnnmmbbk.......", // 6
    "........kbbmmkmmkbbk........", // 7
    ".......kppppppppppqpk.......", // 8
    ".......kpvVkpppppvVpk.......", // 9
    ".......kpvvppppppvvpk.......", // 10
    "......kccppppqkqqppcck......", // 11
    "......kCccpppddpppccCk......", // 12
    "......kacccpppppppccack.....", // 13
    ".....kaaaccckkpkkcccaAAk....", // 14
    "....kaAAAaaaacccaaaaAAAak...", // 15
    "....kaaaaawwwccaawwaaAAak...", // 16
    "...kpaaaawCCCcwawCCcwaaaak..", // 17
    "...kqk.kaawccwkaawccwaaAAk..", // 18
    ".......kaaawwaaaawwaaaaak...", // 19
    ".......kaAAAAAAAAaaaaAAak...", // 20
    "......kaaawwwaaaawwcaaaaak..", // 21
    "......kaaawCCcwaawCCcaaaak..", // 22
    "......kaAAwwccwaaawwaAAAak..", // 23
    ".....kaaaaawwaaaaaaaaaaAAk..", // 24
    ".....kaaAAAAAAAAaaaaaaaAAk..", // 25
    ".....kaaaaaaaaaawwwaaaaaaak.", // 26
    ".....kaAAaaAAaaawCCcaaaaAAk.", // 27
    "......kaaaaaaaaaawwaaaaaaak.", // 28
    "......kccaaaaaaaaaaaaaaacck.", // 29
    ".......kkkbbbkkkkkkbbbkkkk..", // 30
    ".........kppbk....kppbk.....", // 31
    ".........kkkkk....kkkkk.....", // 32
    "............................", // 33
  ],
};

const PAIN_IDLE1: PixelSprite = {
  width: 28,
  height: 34,
  rows: [
    "............................", // 0
    "...........k..k..k..........", // 1
    "..........kGkkGkkgk.........", // 2
    ".........kGGgggggGGk........", // 3
    "........kGggggggggtGk.......", // 4
    ".......ktggGGGGgggttk.......", // 5
    "........kbbbbbbbbbbk........", // 6
    ".......kBbbmmnnnmmbbk.......", // 7
    "........kbbmmkmmkbbk........", // 8
    ".......kppppppppppqpk.......", // 9
    ".......kpvVkpppppvVpk.......", // 10
    ".......kpvvpkpkppvvpk.......", // 11
    "......kccppqqkpkqqppcck.....", // 12
    "......kCccppkkkkkppccCk.....", // 13
    "......kacccpppppppccack.....", // 14
    ".....kaaaccckkpkkcccaAAk....", // 15
    "....kaAAAaaaacccaaaaAAAak...", // 16
    "...kpaaaawCCCcwawCCcwaaaak..", // 17
    "...kqk.kaawccwkaawccwaaAAk..", // 18
    ".......kaaawwaaaawwaaaaak...", // 19
    ".......kaAAAAAAAAaaaaAAak...", // 20
    "......kaaawwwaaaawwcaaaaak..", // 21
    "......kaaawCCcwaawCCcaaaak..", // 22
    "......kaAAwwccwaaawwaAAAak..", // 23
    ".....kaaaaawwaaaaaaaaaaAAk..", // 24
    ".....kaaAAAAAAAAaaaaaaaAAk..", // 25
    ".....kaaaaaaaaaawwwaaaaaaak.", // 26
    ".....kaAAaaAAaaawCCcaaaaAAk.", // 27
    "......kaaaaaaaaaawwaaaaaaak.", // 28
    "......kccaaaaaaaaaaaaaaacck.", // 29
    ".......kkkbbbkkkkkkbbbkkkk..", // 30
    ".........kppbk....kppbk.....", // 31
    ".........kkkkk....kkkkk.....", // 32
    "............................", // 33
  ],
};

const PAIN_ADVANCE: PixelSprite = {
  width: 28,
  height: 34,
  rows: [
    "............................", // 0
    ".........k..k..k............", // 1
    "........kGkkGkkgk...........", // 2
    ".......kGGgggggGGk..........", // 3
    "......ktggGGGGgggttk........", // 4
    ".......kbbbbbbbbbbk.........", // 5
    "......kBbbmmnnnmmbbk........", // 6
    ".......kbbmmkmmkbbk.........", // 7
    "......kppppppppppqpk........", // 8
    "......kpvVkpppppvVpk........", // 9
    "......kpvvppppppvvpk........", // 10
    ".....kccppppqkqqppcck.......", // 11
    ".....kCccpppddpppccCk.......", // 12
    "..kkkkacccpppppppccack......", // 13
    ".kppppaaaccckkpkkcccaAAkk...", // 14
    ".kqqqaaaawwwccaawwaaAAAAak..", // 15
    "......kaawCCCcwawCCcwaAAAak.", // 16
    "......kaAAwccwkaawccwaAAAak.", // 17
    "......kaaaawwaaaawwaaAAaaak.", // 18
    "......kaaAAAAAAAAaaaaAAAaak.", // 19
    ".......kaaawwwaaaawwcaAAaak.", // 20
    ".......kaaawCCcwaawCCcaAAak.", // 21
    ".......kaAAwwccwaaawwaAAAak.", // 22
    ".......kaaaaawwaaaaaaaaaaak.", // 23
    ".......kaaAAAAAAAAaaaaaaaak.", // 24
    "........kaaaaaaaaawwwaaaaak.", // 25
    "........kaAAaaAAaaawCCcaaaak", // 26
    ".........kaaaaaaaaaawwaaaak.", // 27
    ".........kccaaaaaaaaaaaacck.", // 28
    "..........kkkbbbkkkkbbbkkk..", // 29
    "............kppbk..kppbk....", // 30
    "............kkkkk..kkkkk....", // 31
    "............................", // 32
    "............................", // 33
  ],
};

const PAIN_ATTACK: PixelSprite = {
  width: 28,
  height: 34,
  rows: [
    "............................", // 0
    "..........k..k..k...........", // 1
    ".........kGkkGkkgk..........", // 2
    "........kGGgggggGGk.........", // 3
    ".......ktggGGGGgggttk.......", // 4
    "........kbbbbbbbbbbk........", // 5
    ".......kBbbmmnnnmmbbk.......", // 6
    "........kbbmmkmmkbbk........", // 7
    ".......kppppppppppqpk.......", // 8
    ".......kpvVkpppppvVpk.......", // 9
    ".......kpvvppppppvvpk.......", // 10
    "......kccppppqkqqppcck......", // 11
    "kkkk..kCccpppddpppccCk......", // 12
    "kpppkkacccpppppppccack......", // 13
    "kqqkaaaaaccckkpkkcccaAAkk...", // 14
    "kkkkaAAAaaaacccaaaaAAAAak...", // 15
    "....kaaaawwwccaawwaaAAAAak..", // 16
    "....kaaawCCCcwawCCcwaAAAak..", // 17
    ".....kaAAwccwkaawccwaAAAak..", // 18
    ".....kaaaawwaaaawwaaAAaaak..", // 19
    ".....kaaAAAAAAAAaaaaAAAaak..", // 20
    "......kaaawwwaaaawwcaAAaak..", // 21
    "......kaaawCCcwaawCCcaAAak..", // 22
    "......kaAAwwccwaaawwaAAAak..", // 23
    ".......kaaaaawwaaaaaaaaaaak.", // 24
    ".......kaaAAAAAAAAaaaaaaaak.", // 25
    ".......kaaaaaaaaawwwaaaaak..", // 26
    ".......kaAAaaAAaawCCcaaaak..", // 27
    "........kaaaaaaaaaawwaaaak..", // 28
    "........kccaaaaaaaaaaacck...", // 29
    ".........kkkbbbkkkkbbbkkk...", // 30
    "...........kppbk..kppbk.....", // 31
    "...........kkkkk..kkkkk.....", // 32
    "............................", // 33
  ],
};

const PAIN_HURT: PixelSprite = {
  width: 28,
  height: 34,
  rows: [
    "............................", // 0
    "..............k..k..k.......", // 1
    ".............kGkkGkkgk......", // 2
    "............kGGgggggGGk.....", // 3
    "...........ktggGGGGgggttk...", // 4
    "............kbbbbbbbbbbk....", // 5
    "...........kBbbmmnnnmmbbk...", // 6
    "............kbbmmkmmkbbk....", // 7
    "...........kppppppppppqpk...", // 8
    "...........kpkkppppppkkpk...", // 9
    "..........kppqqkpkqqpppk....", // 10
    ".........kccppqqkkkkkppcck..", // 11
    ".........kCccpppppppppccCk..", // 12
    ".........kaccckkpkkcccack...", // 13
    "........kaAAAaaaacccaaaaAAk.", // 14
    ".......kaaaaawwwccaawwaaAAk.", // 15
    "......kpaaaawCCCcwawCCcwaaak", // 16
    "......kqk.kaawccwkaawccwaaak", // 17
    "..........kaaawwaaaawwaaaak.", // 18
    "..........kaAAAAAAAAaaaaAAk.", // 19
    ".........kaaawwwaaaawwcaaaak", // 20
    ".........kaaawCCcwaawCCcaaak", // 21
    ".........kaAAwwccwaaawwaAAak", // 22
    "........kaaaaawwaaaaaaaaaaak", // 23
    "........kaaAAAAAAAAaaaaaaAAk", // 24
    "........kaaaaaaaaaawwwaaaaak", // 25
    "........kaAAaaAAaaawCCcaaaak", // 26
    ".........kaaaaaaaaaawwaaaaak", // 27
    ".........kccaaaaaaaaaaaacck.", // 28
    "..........kkkbbbkkkkkkbbbkk.", // 29
    "............kppbk....kppbk..", // 30
    "............kkkkk....kkkkk..", // 31
    "............................", // 32
    "............................", // 33
  ],
};

const PAIN_VICTORY: PixelSprite = {
  width: 28,
  height: 34,
  rows: [
    "...........k..k..k..........", // 0
    "..........kGkkGkkgk.........", // 1
    ".........kGGgggggGGk........", // 2
    "........kGggggggggtGk.......", // 3
    ".......ktggGGGGgggttk.......", // 4
    "........kbbbbbbbbbbk........", // 5
    ".......kBbbmmnnnmmbbk.......", // 6
    "........kbbmmkmmkbbk........", // 7
    ".......kppppppppppqpk.......", // 8
    ".......kpvVkpppppvVpk.......", // 9
    ".......kpvvppppppvvpk.......", // 10
    "......kccppppqkqqppcck......", // 11
    "......kCccpppddpppccCk......", // 12
    "..kkk.kacccpppppppccack.kkk.", // 13
    ".kppkkaaaaaccckkpkkcccaakppk", // 14
    "kqqkaAAAaaaacccaaaaAAAAakqqk", // 15
    "kkk.kaaaawwwccaawwaaAAak.kkk", // 16
    "....kaaaawCCCcwawCCcwaak....", // 17
    ".....kaAAwccwkaawccwaAAk....", // 18
    ".....kaaaawwaaaawwaaaaak....", // 19
    ".....kaaAAAAAAAAaaaaAAak....", // 20
    "....kaaaawwwaaaawwcaaaaak...", // 21
    "....kaaaawCCcwaawCCcaaaak...", // 22
    "....kaaAAwwccwaaawwaAAAak...", // 23
    "...kaaaaaawwaaaaaaaaaaaAAk..", // 24
    "...kaaaAAAAAAAAaaaaaaaaAAk..", // 25
    "...kaaaaaaaaaaawwwaaaaaaaak.", // 26
    "...kaaAAaaAAaaawCCcaaaaaAAk.", // 27
    "....kaaaaaaaaaaawwaaaaaaaak.", // 28
    "....kccaaaaaaaaaaaaaaaaacck.", // 29
    ".....kkkbbbkkkkkkkkbbbkkkk..", // 30
    ".......kppbk......kppbk.....", // 31
    ".......kkkkk......kkkkk.....", // 32
    "............................", // 33
  ],
};

const PAIN_DOWN: PixelSprite = {
  width: 28,
  height: 34,
  rows: [
    "............................", // 0
    "............................", // 1
    "............................", // 2
    "............................", // 3
    "............................", // 4
    "............................", // 5
    "............................", // 6
    "............................", // 7
    "............................", // 8
    "............................", // 9
    "............................", // 10
    "............................", // 11
    "............................", // 12
    "............................", // 13
    "............................", // 14
    "............................", // 15
    "............................", // 16
    "............................", // 17
    "............................", // 18
    "............................", // 19
    "............................", // 20
    "............................", // 21
    "............................", // 22
    "..................k.k.......", // 23
    ".................kGGgGk.....", // 24
    "......kkkkkk....kggggggtk...", // 25
    "...kccaaaaaaaaackbbmnmbbk...", // 26
    "..kaaawwaawwCCcaaappkqppk...", // 27
    ".kaaaCCcaaawccaaaaqqkppk....", // 28
    ".kaaawwaaAAAAaaaaaaaaack....", // 29
    "..kppbaaaaaaaaaaaccaack.....", // 30
    "...kkkkkkkkkkkkkkkkkkk......", // 31
    "............................", // 32
    "............................", // 33
  ],
};

export const PAIN_SPRITES: Record<PainPose, PixelSprite> = {
  idle0: PAIN_IDLE0,
  idle1: PAIN_IDLE1,
  advance: PAIN_ADVANCE,
  attack: PAIN_ATTACK,
  hurt: PAIN_HURT,
  victory: PAIN_VICTORY,
  down: PAIN_DOWN,
};

/* ------------------------------------------------------------------ */
/* HUD Portraits (14x14)                                              */
/* ------------------------------------------------------------------ */

export const NARUTO_PORTRAIT: PixelSprite = {
  width: 14,
  height: 14,
  rows: [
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
    ".kkkkkkkkkkkk.",
  ],
};

export const PAIN_PORTRAIT: PixelSprite = {
  width: 14,
  height: 14,
  rows: [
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
    "kkkkkkkkkkkkkk",
  ],
};

/* ------------------------------------------------------------------ */
/* Crisp 4x6 Bitmap Pixel Font (advance = 5px, lineHeight = 7px)      */
/* ------------------------------------------------------------------ */

const FONT_4X6: Record<string, readonly string[]> = {
  A: [".##.", "#..#", "####", "#..#", "#..#", "...."],
  B: ["###.", "#..#", "###.", "#..#", "###.", "...."],
  C: [".###", "#...", "#...", "#...", ".###", "...."],
  D: ["###.", "#..#", "#..#", "#..#", "###.", "...."],
  E: ["####", "#...", "###.", "#...", "####", "...."],
  F: ["####", "#...", "###.", "#...", "#...", "...."],
  G: [".###", "#...", "#.##", "#..#", ".###", "...."],
  H: ["#..#", "#..#", "####", "#..#", "#..#", "...."],
  I: ["###.", ".#..", ".#..", ".#..", "###.", "...."],
  J: ["..##", "...#", "...#", "#..#", ".##.", "...."],
  K: ["#..#", "#.#.", "##..", "#.#.", "#..#", "...."],
  L: ["#...", "#...", "#...", "#...", "####", "...."],
  M: ["#..#", "####", "####", "#..#", "#..#", "...."],
  N: ["#..#", "##.#", "#.##", "#..#", "#..#", "...."],
  O: [".##.", "#..#", "#..#", "#..#", ".##.", "...."],
  P: ["###.", "#..#", "###.", "#...", "#...", "...."],
  Q: [".##.", "#..#", "#..#", "#.#.", ".#.#", "...."],
  R: ["###.", "#..#", "###.", "#.#.", "#..#", "...."],
  S: [".###", "#...", ".##.", "...#", "###.", "...."],
  T: ["####", ".#..", ".#..", ".#..", ".#..", "...."],
  U: ["#..#", "#..#", "#..#", "#..#", ".##.", "...."],
  V: ["#..#", "#..#", "#..#", ".##.", ".##.", "...."],
  W: ["#..#", "#..#", "####", "####", "#..#", "...."],
  X: ["#..#", ".##.", ".##.", ".##.", "#..#", "...."],
  Y: ["#..#", "#..#", ".##.", ".#..", ".#..", "...."],
  Z: ["####", "..#.", ".#..", "#...", "####", "...."],
  a: ["....", ".###", "#..#", "#..#", ".###", "...."],
  b: ["#...", "#...", "###.", "#..#", "###.", "...."],
  c: ["....", ".###", "#...", "#...", ".###", "...."],
  d: ["...#", "...#", ".###", "#..#", ".###", "...."],
  e: ["....", ".##.", "####", "#...", ".###", "...."],
  f: ["..##", ".#..", "###.", ".#..", ".#..", "...."],
  g: ["....", ".###", "#..#", ".###", "...#", ".##."],
  h: ["#...", "#...", "###.", "#..#", "#..#", "...."],
  i: [".#..", "....", ".#..", ".#..", ".#..", "...."],
  j: ["..#.", "....", "..#.", "..#.", "#.#.", ".#.."],
  k: ["#...", "#.#.", "##..", "#.#.", "#.#.", "...."],
  l: [".#..", ".#..", ".#..", ".#..", "..#.", "...."],
  m: ["....", "##.#", "####", "#..#", "#..#", "...."],
  n: ["....", "###.", "#..#", "#..#", "#..#", "...."],
  o: ["....", ".##.", "#..#", "#..#", ".##.", "...."],
  p: ["....", "###.", "#..#", "###.", "#...", "#..."],
  q: ["....", ".###", "#..#", ".###", "...#", "...#"],
  r: ["....", ".###", "#...", "#...", "#...", "...."],
  s: ["....", ".###", "##..", "..##", "###.", "...."],
  t: [".#..", "###.", ".#..", ".#..", "..#.", "...."],
  u: ["....", "#..#", "#..#", "#..#", ".###", "...."],
  v: ["....", "#..#", "#..#", ".##.", ".##.", "...."],
  w: ["....", "#..#", "####", "####", "#..#", "...."],
  x: ["....", "#..#", ".##.", ".##.", "#..#", "...."],
  y: ["....", "#..#", ".###", "...#", ".##.", "...."],
  z: ["....", "####", "..#.", ".#..", "####", "...."],
  "0": [".##.", "#.##", "##.#", "#..#", ".##.", "...."],
  "1": [".#..", "##..", ".#..", ".#..", "###.", "...."],
  "2": ["###.", "...#", ".##.", "#...", "####", "...."],
  "3": ["###.", "...#", ".##.", "...#", "###.", "...."],
  "4": ["#..#", "#..#", "####", "...#", "...#", "...."],
  "5": ["####", "#...", "###.", "...#", "###.", "...."],
  "6": [".###", "#...", "###.", "#..#", ".##.", "...."],
  "7": ["####", "...#", "..#.", ".#..", ".#..", "...."],
  "8": [".##.", "#..#", ".##.", "#..#", ".##.", "...."],
  "9": [".##.", "#..#", ".###", "...#", ".##.", "...."],
  "!": [".#..", ".#..", ".#..", "....", ".#..", "...."],
  "?": ["###.", "...#", ".##.", "....", ".#..", "...."],
  ".": ["....", "....", "....", "....", ".#..", "...."],
  ",": ["....", "....", "....", "..#.", ".#..", "...."],
  "'": [".#..", ".#..", "....", "....", "....", "...."],
  "-": ["....", "....", "###.", "....", "....", "...."],
  "+": ["....", ".#..", "###.", ".#..", "....", "...."],
  ":": ["....", ".#..", "....", ".#..", "....", "...."],
  "%": ["#..#", "..#.", ".#..", "#..#", "....", "...."],
  "[": ["##..", "#...", "#...", "#...", "##..", "...."],
  "]": ["##..", ".#..", ".#..", ".#..", "##..", "...."],
  "/": ["...#", "..#.", "..#.", ".#..", "#...", "...."],
  "~": ["....", ".#.#", "#.#.", "....", "....", "...."],
  " ": ["....", "....", "....", "....", "....", "...."],
};

export function glyphAdvance(ch: string): number {
  if (ch === "i" || ch === "l" || ch === "!" || ch === "." || ch === "," || ch === "'" || ch === ":" || ch === "[" || ch === "]") return 3;
  if (ch === " ") return 3;
  return 5;
}

export function measurePixelText(text: string): number {
  let w = 0;
  for (let i = 0; i < text.length; i++) w += glyphAdvance(text[i]);
  return Math.max(0, w - 1);
}

export function wrapPixelText(text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const word of words) {
    const test = cur ? `${cur} ${word}` : word;
    if (!cur || measurePixelText(test) <= maxWidth) {
      cur = test;
    } else {
      lines.push(cur);
      cur = word;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

export function drawPixelText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  align: "left" | "center" | "right" = "left",
  shadowColor?: string,
): void {
  const totalW = measurePixelText(text);
  let cursorX = Math.round(align === "center" ? x - totalW / 2 : align === "right" ? x - totalW : x);
  const baseY = Math.round(y);

  const drawPass = (ox: number, oy: number, fill: string) => {
    ctx.fillStyle = fill;
    let cx = cursorX;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      const glyph = FONT_4X6[ch] ?? FONT_4X6[ch.toUpperCase()] ?? FONT_4X6[" "];
      for (let gy = 0; gy < glyph.length; gy++) {
        const row = glyph[gy];
        for (let gx = 0; gx < row.length; gx++) {
          if (row[gx] === "#") ctx.fillRect(cx + gx + ox, baseY + gy + oy, 1, 1);
        }
      }
      cx += glyphAdvance(ch);
    }
  };

  if (shadowColor) drawPass(1, 1, shadowColor);
  drawPass(0, 0, color);
}

export function drawSprite(
  ctx: CanvasRenderingContext2D,
  sprite: PixelSprite,
  centerX: number,
  bottomY: number,
  options?: { flipX?: boolean; flashWhite?: boolean; alpha?: number },
): void {
  const x0 = Math.round(centerX - sprite.width / 2);
  const y0 = Math.round(bottomY - sprite.height);
  const flipX = !!options?.flipX;
  const flash = !!options?.flashWhite;
  const prevAlpha = ctx.globalAlpha;
  if (options?.alpha !== undefined) ctx.globalAlpha = prevAlpha * options.alpha;

  for (let row = 0; row < sprite.height; row++) {
    const line = sprite.rows[row];
    for (let col = 0; col < sprite.width; col++) {
      const ch = line[col];
      if (ch === ".") continue;
      const color = flash ? "#ffffff" : PIXEL_PALETTE[ch];
      if (!color) continue;
      const dx = flipX ? sprite.width - 1 - col : col;
      ctx.fillStyle = color;
      ctx.fillRect(x0 + dx, y0 + row, 1, 1);
    }
  }
  if (options?.alpha !== undefined) ctx.globalAlpha = prevAlpha;
}

/** Validates every row length and palette key across all sprites (used by Vitest). */
export function validateAllSprites(): string[] {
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
        if (ch !== "." && !PIXEL_PALETTE[ch]) {
          errors.push(`${name}[${idx}]: unknown palette key "${ch}"`);
        }
      }
    });
  };
  for (const [k, s] of Object.entries(NARUTO_SPRITES)) check(`naruto.${k}`, s);
  for (const [k, s] of Object.entries(PAIN_SPRITES)) check(`pain.${k}`, s);
  check("portrait.naruto", NARUTO_PORTRAIT);
  check("portrait.pain", PAIN_PORTRAIT);
  return errors;
}
