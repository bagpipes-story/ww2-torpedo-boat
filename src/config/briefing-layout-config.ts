// 出撃準備（Briefing）の置き方・字の段・色・動きの秒と新しい語（論理 px。高さ 720・幅 1280〜1584）。v0.13.5 で作り直した: Title の一枚絵の続きの画面＝左に題と目的、右の柱に今夜の海図と
// 敵の識別表と「出撃」、下に計器（見える・見つかる距離・時計・燃料・魚雷）と史実。値は設計の既定（ゲームの強さの値ではない）。何も import しない（ui/briefing-layout・tests が node で読む）。
// ユーザーの要望（2026-12-23）「…出撃準備画面や任務達成（未達）画面もプロのゲームクリエイターとして改良して欲しいです。」

/** 論理の高さ・左の列の x・右の余白・下端（史実の行と「出撃」の下） */
export const BRF_H = 720;
export const BRF_X = 32;
export const BRF_M = 24;
export const BRF_BOTTOM = 698;
/** 左の列の幅（論理幅 × 割合・上限）と右の柱の幅（1280 で MIN、1560 で +ADD） */
export const BRF_LEFT_FRAC = 0.475;
export const BRF_LEFT_MAX = 664;
export const BRF_RAIL_MIN = 300;
export const BRF_RAIL_ADD = 60;
export const BRF_W0 = 1280;
export const BRF_W1 = 1560;
/** 右の柱の上端・「出撃」と「装備」の高さ・ボタンの間・計器と柱の間 */
export const BRF_RAIL_TOP = 104;
export const BRF_CTA_H = 104;
export const BRF_CTA_PX = 40;
export const BRF_CTA_WAIT_PX = 18;
export const BRF_LOADOUT_H = 80;
export const BRF_LOADOUT_PX = 24;
export const BRF_LOADOUT_SUB_PX = 17;
/** 「装備」が押下を受け始めるまで（ms）: Title の「出撃準備」と同じ所にあるので、ゆっくりした 2 度押しで切り替わらないように長く */
export const BRF_LOADOUT_GUARD_MS = 800;
export const BRF_RAIL_GAP = 12;
export const BRF_CONSOLE_GAP = 28;
export const BRF_RAIL_PAD = 12;
/** 「← 任務一覧」 */
export const BRF_BACK_W = 200;
export const BRF_BACK_H = 76;
export const BRF_BACK_Y = 16;
export const BRF_BACK_PX = 22;
export const BRF_BACK_PAD = 16;
/** 頭の行: 日付・場所と札（難易度・史実モード） */
export const BRF_HEAD_Y = 53;
export const BRF_HEAD_PX = 20;
export const BRF_HEAD_GAP = 14;
export const BRF_TAG_Y = 51;
export const BRF_TAG_H = 25;
export const BRF_TAG_PAD = 9;
export const BRF_TAG_GAP = 10;
/** 題（中心の y）と金の杯 */
export const BRF_TITLE_PX = 48;
export const BRF_TITLE_Y = 78;
export const BRF_TITLE_EXTRA_W = 24;
export const BRF_CUP_PX = 40;
export const BRF_CUP_GAP = 26;
export const BRF_CUP_Y = 82;
export const BRF_CUP_LABEL_DX = 48;
export const BRF_CUP_LABEL_Y = 91;
export const BRF_CUP_LABEL_PX = 18;
/** 左の列の上端・小さい見出しの字・字の下限 */
export const BRF_COL_TOP = 146;
export const BRF_LABEL_PX = 16;
export const BRF_MIN_PX = 16;
/** 左の列の下端と計器の線の間 */
export const BRF_COL_GAP = 8;

/** 字の段: [字の大きさ, 行の高さ, 収まるとみなす行の数] */
export type FitStep = readonly [number, number, number];
/** 左の列の詰めの段: 計器の上に収まる初めの段を使う（最後の段は必ず使う）。runin = 「成功」「危険」の見出しを 1 行目の頭に置く */
export interface BriefDensity {
  goal: FitStep;
  body: number;
  lineH: number;
  gap: number;
  label: number;
  runin: boolean;
}
export const BRF_DENSITIES: readonly BriefDensity[] = [
  { goal: [26, 35, 3], body: 20, lineH: 27, gap: 16, label: 23, runin: false },
  { goal: [24, 32, 4], body: 20, lineH: 26, gap: 13, label: 22, runin: false },
  { goal: [24, 31, 4], body: 20, lineH: 26, gap: 12, label: 22, runin: true },
  { goal: [22, 28, 5], body: 20, lineH: 25, gap: 11, label: 21, runin: true },
  { goal: [20, 26, 6], body: 19, lineH: 24, gap: 9, label: 20, runin: true },
  { goal: [20, 25, 7], body: 18, lineH: 22, gap: 6, label: 19, runin: true },
  { goal: [19, 23, 8], body: 17, lineH: 20, gap: 5, label: 18, runin: true }, // 今の任務では使わない（港内空襲の一言が一番長い英語の夜に足された時だけ）
];
/** 左の列の印（帰投の輪・危険・手がかり）の幅と、危険の項目の間 */
export const BRF_ICON_W = 30;
export const BRF_CHIP_GAP_X = 22;
export const BRF_CHIP_GAP_Y = 3;

/** 計器の字の組: 名・一言・距離・一言の行・史実の字の大きさと行の間（px） */
export interface ConsoleStyle {
  /** 数字の名（夜明けまで・燃料・月の語） */
  label: number;
  /** 数字の下の一言: 字・行の高さ・上端 */
  cap: number;
  capLh: number;
  capDy: number;
  /** 距離の棒: 字・1 本目の上端・間・数字の列の幅 */
  bar: number;
  barTop: number;
  barStep: number;
  barNumW: number;
  /** 数字の行の高さ（一言が 1 行・2 行） */
  h: number;
  h2: number;
  /** 一言の行の字の段: [字, 行の高さ, 印の幅]（2 つ目は行が減る時だけ） */
  notes: readonly (readonly [number, number, number])[];
  history: readonly FitStep[];
  /** この組を使ってよい計器の線の一番上 y（絵を隠し過ぎない。0 = いつでも） */
  minHairY: number;
}
/** 字の組の段: 左の列の詰めを変えずに入る、いちばん大きい組を使う（最後は必ず使える組） */
export const BRF_CONSOLE_STYLES: readonly ConsoleStyle[] = [
  { label: 19, cap: 18, capLh: 21, capDy: 72, bar: 18, barTop: 28, barStep: 24, barNumW: 82, h: 97, h2: 117, notes: [[20, 26, 27]], history: [[20, 27, 3]], minHairY: 455 },
  { label: 18, cap: 17, capLh: 20, capDy: 71, bar: 17, barTop: 26, barStep: 22, barNumW: 77, h: 93, h2: 112, notes: [[19, 24, 25], [18, 23, 24]], history: [[19, 25, 2], [18, 24, 4]], minHairY: 440 },
  { label: 17, cap: 16, capLh: 19, capDy: 70, bar: 16, barTop: 25, barStep: 21, barNumW: 72, h: 90, h2: 106, notes: [[17, 22, 23], [16, 20, 23]], history: [[18, 24, 2], [17, 23, 3], [16, 21, 5]], minHairY: 0 },
];
export const BRF_FIG_NUM_PX = 46;
export const BRF_FIG_UNIT_PX = 20;
export const BRF_FIG_GAP_NARROW = 26;
export const BRF_FIG_GAP_WIDE = 38;
export const BRF_FIG_WIDE_W = 1400;
/** 距離の棒の枠: 最小の幅（時計の一言を 1 行に置いてよいか）・最大の幅 */
export const BRF_GAUGE_MIN_W = 370;
/** 棒の枠がこれより狭い夜は、時計の一言を燃料の下まで通して棒に幅を譲る */
export const BRF_GAUGE_SPAN_W = 330;
export const BRF_GAUGE_MAX_W = 480;
export const BRF_BAR_H = 10;
/** 溝がこれより短い夜は、組の名（「Spotted at」）を 2 本の上の行に置いて溝を長くする（3 本の差が見えるように） */
export const BRF_BAR_TRACK_MIN = 130;
/** その時の 1 本目の上端・組の名の行・2 本の間と、2 本の名の字下げ */
export const BRF_BAR_STACK = { top: 23, step: 19, indent: 12 } as const;
/** 魚雷の印（1 本）の幅・間 */
export const BRF_TORP_W = 46;
export const BRF_TORP_STEP_X = 50;
export const BRF_TORP_STEP_Y = 13;
export const BRF_TORP_DY = 73;

/** 敵の識別表: 行の間（海図が柱の幅 × CHART_MIN より低くならない初めの値）・海図の高さの上限（柱の幅の倍）・見出しの字の段・後ろの句の字の段 */
export const BRF_ENEMY_PITCHES: readonly number[] = [54, 48, 44, 40, 36, 32, 28];
export const BRF_CHART_MIN = 0.7;
export const BRF_CHART_MAX = 1.08;
export const BRF_ENEMY_HEAD_STEPS: readonly FitStep[] = [[19, 25, 1], [17, 23, 1], [16, 21, 1]];
export const BRF_ENEMY_EXTRA_STEPS: readonly FitStep[] = [[17, 22, 2], [16, 20, 4]];
export const BRF_ENEMY_NAME_PX = 17;
/** 名を大きくする字の段と、その時に残す艦影の倍率 */
export const BRF_ENEMY_NAME_BIG: readonly number[] = [19, 18];
export const BRF_ENEMY_SHIP_MIN = 1.3;
export const BRF_ENEMY_COUNT_PX = 22;

/** 港内空襲の札（2 択）: 見出しの字の段（選ぶ前の警報と選んだ後の答えで同じ段）・ボタンの高さ（2 行目が 1 行・2 行）・題の字 */
export const BRF_RAID_HEAD_STEPS: readonly FitStep[] = [[19, 25, 3], [18, 23, 4], [17, 22, 6]];
export const BRF_RAID_BTN_H = 74;
export const BRF_RAID_BTN_H2 = 84;
/** 札の縁とボタンの間（見出しより狭く＝英語の長い題がボタンの縁に触れない） */
export const BRF_RAID_BTN_PAD = 6;
export const BRF_RAID_TITLE_PX = 22;
export const BRF_RAID_SUB_PX = 16;

/** 色（字は #rrggbb、絵は数） */
export const BRF_AMBER = 0xffc66b;
export const BRF_WARN = 0xff8a7a;
export const BRF_HOME = 0x8fc8ff;
export const BRF_TEXT = 0xe6eef7;
export const BRF_SOFT = 0x9fb3c8;
export const BRF_RADAR = 0x8fe0a8;
export const BRF_HIST_TAG = 0xf0d060;
export const BRF_WHITE = 0xffffff;
/** 右の柱の枠（ボタンの枠と同じ）と警報の札 */
export const BRF_PANEL_STROKE_A = 0.42;
export const BRF_ALARM_STROKE_A = 0.85;

/** 層の深さ: 一枚絵 1〜2.2・暗がり 4・「出撃」の灯り 5・柱の地 6・海図 7〜7.3（字とボタンは DEPTH.hud） */
export const BRF_DEPTH_SCRIM = 4;
export const BRF_DEPTH_GLOW = 5;
export const BRF_DEPTH_PANEL = 6;
export const BRF_DEPTH_CHART = 7;

/** 一枚絵の置き方: 倍率・絵の中で見せたい所の x（一枚絵の px。題の列と右の柱の間の真ん中に置く）・右の縁を越えて滑らせてよい px（続きは鏡の写し。写しの継ぎ目は右の柱の後ろ。
    2 択の夜は敵の表と札の間が空くので短く）・水平線の下の見せたい所の y */
export const BRF_HERO_ZOOM = 1.12;
export const BRF_HERO_SPILL = 300;
export const BRF_HERO_SPILL_RAID = 150;
export const BRF_HERO_BASE_Y = 470;
/** 幅 1560 からは手前の艇の全部が右の柱の左に入る所（艇が主役。遠くの艦は切れてよい） */
export const BRF_HERO_FOCUS: Readonly<Record<string, number>> = {
  us_01: 1175, us_02: 1268, us_03: 1302, us_04: 1202, us_05: 1108, us_06: 1298, us_07: 1244,
  jp_01: 1130, jp_02: 1090, jp_03: 1160, jp_04: 1130, jp_05: 1130, jp_06: 1130,
};
/** 幅 1280（空きが約 300 px＝艇の全部は入らない）では、艦と艇の両方が見える所。間の幅は間の値 */
export const BRF_HERO_FOCUS_NARROW: Readonly<Record<string, number>> = { us_02: 1150, us_03: 1120, us_04: 1130, us_06: 1190, us_07: 1140 };
export const BRF_HERO_FOCUS_DEFAULT = 1130;

/** 入りの動き（ms）: [始まり, 長さ, 横のずれ, 縦のずれ]。作り終わるのが遅れた段はできた時から始まる */
export type EntrySpec = readonly [number, number, number, number];
export const BRF_CAMERA_MS = 900;
export const BRF_TITLE_MS = 340;
export const BRF_ENTRY = {
  head: [60, 240, 0, 0],
  cta: [100, 240, 0, 16],
  hair: [120, 320, -200, 0],
  goal: [250, 250, -18, 0], // 題が上がり切ってから（字と字が重ならない）
  loadout: [200, 240, 0, 12],
  success: [310, 250, -18, 0],
  hazards: [370, 250, -18, 0],
  rail: [240, 260, 0, 12],
  raid: [300, 260, 0, 12],
  enemy: [360, 280, 20, 0],
  gauge: [400, 260, 0, 12],
  clock: [460, 260, 0, 12],
  threat: [520, 260, 0, 0],
  fuel: [520, 260, 0, 12],
  weapon: [580, 260, 0, 12],
  notes: [640, 260, 0, 8],
  history: [700, 300, 0, 6],
  trophy: [700, 300, 0, -14],
} as const satisfies Readonly<Record<string, EntrySpec>>;
/** 距離の棒と海図の輪が一緒に伸びる時 */
export const BRF_GROW_AT = 440;
export const BRF_GROW_MS = 460;
/** 輪が開き始める大きさ（1 が実寸） */
export const BRF_RING_FROM = 0.3;

/** 海図の新しい語（帰投は HUD の印と同じ語。英語は i18n/en/briefing の CHART_EN） */
export const CHART_START_JA = '出発';
export const CHART_HOME_JA = '帰投';
export const CHART_NORTH_JA = '北';
export const CHART_LANE_JA = '掃海された水路';
export const CHART_COVER_JA = '陰';

/** 値の行の物の名（ヘッドレスの道具が行ごとに読む。scripts/headless/brief-read） */
export const BRF_NAMES = {
  head: 'brief-head', title: 'brief-title', goal: 'brief-goal', success: 'brief-success', moon: 'brief-moon', enemy: 'brief-enemy',
  hazards: 'brief-hazards', terms: 'brief-terms', notes: 'brief-notes', history: 'brief-history', raid: 'brief-raid',
} as const;
