/**
 * Handcrafted 16-bit pixel-art sprites & icons for the "Lo-Fi Cat Desk" theme.
 * Palette uses warm dark-ink outlines (#140e18), 3-tone shading for the cozy hoodie & ginger tabby,
 * and warm highlights for the amber desk lamp & morning sunrise.
 */
export interface LofiSprite {
  readonly width: number;
  readonly height: number;
  readonly rows: readonly string[];
}

export const LOFI_PALETTE: Readonly<Record<string, string>> = {
  k: "#140e18", // warm dark-ink outline
  K: "#241a28", // soft dark shadow / trousers
  h: "#2f1f24", // dark espresso hair
  H: "#5a3936", // chestnut hair highlight
  s: "#f2c6a0", // warm skin
  d: "#d49a76", // shaded skin
  r: "#e88c8c", // rosy blush cheek
  w: "#f6ead7", // cream / mug / paper / cat belly & paws
  W: "#d9c5a9", // shaded cream
  b: "#3e5c76", // cozy slate-blue hoodie
  B: "#5e82a3", // warm lit hoodie highlight
  n: "#283b4d", // dark hoodie shadow
  p: "#47364f", // headphones band & cups
  P: "#876c91", // headphone rim highlight
  a: "#f4b860", // warm amber accent / brass
  A: "#ffdf9e", // bright golden highlight
  o: "#e8834a", // ginger tabby mid fur
  O: "#f5a664", // sunlit ginger highlight
  t: "#b8532a", // dark tabby stripe / deep ginger shade
  g: "#4f9d69", // mug leaf / botanical green
  G: "#8fd18b", // soft sage highlight
  c: "#8f5b3c", // wood / tea liquid / pen barrel
  e: "#e89c9e", // pink nose / inner ear
  y: "#2b212a", // closed eye / pupil / ink
};

// Exact 26x30 Study Partner builder helper (pads/trims? NO — we write exact 26x30 rows and validate them!)
const PARTNER_IDLE_DARK_0: LofiSprite = {
  width: 26,
  height: 30,
  rows: [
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
    ".....kkk.........kkk......",
  ],
};

const PARTNER_IDLE_DARK_1: LofiSprite = {
  width: 26,
  height: 30,
  rows: [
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
    "....kKKKkkkkkkkkkKKKk.....",
  ],
};

const PARTNER_WRITE_0: LofiSprite = {
  width: 26,
  height: 30,
  rows: [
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
    ".....kkk.......kkk........",
  ],
};

const PARTNER_WRITE_1: LofiSprite = {
  width: 26,
  height: 30,
  rows: [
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
    ".....kkk.......kkk........",
  ],
};

const PARTNER_PAGE_TURN: LofiSprite = {
  width: 26,
  height: 30,
  rows: [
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
    "....kkk..........kkk......",
  ],
};

const PARTNER_SIP_TEA: LofiSprite = {
  width: 26,
  height: 30,
  rows: [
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
    "....kkk..........kkk......",
  ],
};

const PARTNER_LATE_VIGIL: LofiSprite = {
  width: 26,
  height: 30,
  rows: [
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
    "....kkk..........kkk......",
  ],
};

const PARTNER_STRETCH_VICTORY: LofiSprite = {
  width: 26,
  height: 30,
  rows: [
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
    "......kkk........kkk......",
  ],
};

const PARTNER_MORNING_TEA: LofiSprite = {
  width: 26,
  height: 30,
  rows: [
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
    "....kkk..........kkk......",
  ],
};

// Exact 18x15 "Mochi" the Orange Tabby Cat sprites
const MOCHI_SLEEP_0: LofiSprite = {
  width: 18,
  height: 15,
  rows: [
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
    "..................",
  ],
};

const MOCHI_SLEEP_1: LofiSprite = {
  width: 18,
  height: 15,
  rows: [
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
    "..................",
  ],
};

const MOCHI_WAKE_STRETCH: LofiSprite = {
  width: 18,
  height: 15,
  rows: [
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
    "..................",
  ],
};

const MOCHI_LOAF_0: LofiSprite = {
  width: 18,
  height: 15,
  rows: [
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
    "..................",
  ],
};

const MOCHI_LOAF_1: LofiSprite = {
  width: 18,
  height: 15,
  rows: [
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
    "..................",
  ],
};

const MOCHI_WINDOW_WATCH: LofiSprite = {
  width: 18,
  height: 15,
  rows: [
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
    "..................",
  ],
};

const MOCHI_PAW_BOOP: LofiSprite = {
  width: 18,
  height: 15,
  rows: [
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
    "..................",
  ],
};

const MOCHI_ELBOW_NUDGE: LofiSprite = {
  width: 18,
  height: 15,
  rows: [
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
    "..................",
  ],
};

const MOCHI_HAPPY_PET: LofiSprite = {
  width: 18,
  height: 15,
  rows: [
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
    "..................",
  ],
};

const MOCHI_SILL_SUNBATHE: LofiSprite = {
  width: 18,
  height: 15,
  rows: [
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
    "..................",
  ],
};

export const PARTNER_SPRITES = {
  idleDark0: PARTNER_IDLE_DARK_0,
  idleDark1: PARTNER_IDLE_DARK_1,
  write0: PARTNER_WRITE_0,
  write1: PARTNER_WRITE_1,
  pageTurn: PARTNER_PAGE_TURN,
  sipTea: PARTNER_SIP_TEA,
  lateVigil: PARTNER_LATE_VIGIL,
  stretchVictory: PARTNER_STRETCH_VICTORY,
  morningTea: PARTNER_MORNING_TEA,
} as const;

export const MOCHI_SPRITES = {
  sleepNotebook0: MOCHI_SLEEP_0,
  sleepNotebook1: MOCHI_SLEEP_1,
  wakeStretch: MOCHI_WAKE_STRETCH,
  loaf0: MOCHI_LOAF_0,
  loaf1: MOCHI_LOAF_1,
  windowWatch: MOCHI_WINDOW_WATCH,
  pawBoop: MOCHI_PAW_BOOP,
  elbowNudge: MOCHI_ELBOW_NUDGE,
  happyPet: MOCHI_HAPPY_PET,
  sillSunbathe: MOCHI_SILL_SUNBATHE,
} as const;

export const ICON_MUSIC_NOTE: readonly string[] = [
  "..###",
  "..#.#",
  "..#..",
  "###..",
  "###..",
];

export const ICON_HEART: readonly string[] = [
  ".#.#.",
  "#####",
  "#####",
  ".###.",
  "..#..",
];

export const ICON_STAR: readonly string[] = [
  "..#..",
  "..#..",
  "#####",
  "..#..",
  "..#..",
];

export const ICON_BUTTERFLY_0: readonly string[] = [
  "##.##",
  "##.##",
  ".###.",
  "##.##",
  "#...#",
];

export const ICON_BUTTERFLY_1: readonly string[] = [
  ".....",
  ".###.",
  ".###.",
  ".###.",
  ".....",
];

export const HUD_CAT_ICON: LofiSprite = {
  width: 11,
  height: 9,
  rows: [
    ".kk.....kk.",
    "koekkkkkok.",
    "kpOOtttOOpk",
    "kpOoyeyOopk",
    "kOowwwwwOok",
    ".kOOOOOOOk.",
    "..kOOWWOk..",
    "...kkkkk...",
    "...........",
  ],
};

export function drawLofiSprite(
  ctx: CanvasRenderingContext2D,
  sprite: LofiSprite,
  centerX: number,
  bottomY: number,
  options?: { scale?: number; flipX?: boolean; alpha?: number; tintColor?: string },
): void {
  const scale = Math.max(1, Math.round(options?.scale ?? 1));
  const flipX = !!options?.flipX;
  const x0 = Math.round(centerX - (sprite.width * scale) / 2);
  const y0 = Math.round(bottomY - sprite.height * scale);
  const prevAlpha = ctx.globalAlpha;
  if (options?.alpha !== undefined) ctx.globalAlpha = prevAlpha * options.alpha;

  for (let row = 0; row < sprite.height; row++) {
    const line = sprite.rows[row];
    for (let col = 0; col < sprite.width; col++) {
      const ch = line[flipX ? sprite.width - 1 - col : col];
      if (ch === ".") continue;
      const color = options?.tintColor ?? LOFI_PALETTE[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x0 + col * scale, y0 + row * scale, scale, scale);
    }
  }
  ctx.globalAlpha = prevAlpha;
}

export function drawPixelIcon(
  ctx: CanvasRenderingContext2D,
  icon: readonly string[],
  x: number,
  y: number,
  color: string,
  shadowColor?: string,
  scale = 1,
): void {
  const bx = Math.round(x);
  const by = Math.round(y);
  if (shadowColor) {
    ctx.fillStyle = shadowColor;
    for (let r = 0; r < icon.length; r++) {
      const line = icon[r];
      for (let c = 0; c < line.length; c++) {
        if (line[c] === "#") ctx.fillRect(bx + c * scale + 1, by + r * scale + 1, scale, scale);
      }
    }
  }
  ctx.fillStyle = color;
  for (let r = 0; r < icon.length; r++) {
    const line = icon[r];
    for (let c = 0; c < line.length; c++) {
      if (line[c] === "#") ctx.fillRect(bx + c * scale, by + r * scale, scale, scale);
    }
  }
}

export function validateLofiDeskSprites(): string[] {
  const issues: string[] = [];
  const check = (name: string, s: LofiSprite) => {
    if (s.rows.length !== s.height) {
      issues.push(`${name}: expected ${s.height} rows, got ${s.rows.length}`);
    }
    for (let r = 0; r < s.rows.length; r++) {
      const row = s.rows[r];
      if (row.length !== s.width) {
        issues.push(`${name} row ${r}: expected width ${s.width}, got ${row.length}`);
      }
      for (let c = 0; c < row.length; c++) {
        const ch = row[c];
        if (ch !== "." && !LOFI_PALETTE[ch]) {
          issues.push(`${name} row ${r} col ${c}: unknown palette key "${ch}"`);
        }
      }
    }
  };

  for (const [k, s] of Object.entries(PARTNER_SPRITES)) check(`partner.${k}`, s);
  for (const [k, s] of Object.entries(MOCHI_SPRITES)) check(`mochi.${k}`, s);
  check("hud.cat", HUD_CAT_ICON);
  return issues;
}
