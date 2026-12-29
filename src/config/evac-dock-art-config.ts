// 運天港の 3 つの魚雷艇ドックの絵の定数（v0.13.17 IP1。jp_03。assets/evac-dock-*。ゲームの強さの値ではない）。座標は壕の x と岸の線からの m（x は右・y は陸の奥が正。海は負）。何も import しない（型だけ）。
// ユーザー（2026-12-29）「運天港のドックもグラフィック改善してください。」・U10「もう少し視覚的にレール（ドッグ）であることがわかるように」＝コンクリートの岸壁と引き上げ斜路・真っ直ぐな 2 本のレールと台車・巻き上げ機・崖へ入るアーチの坑口。
// 記録にあること: 艇を納める壕を掘り、壕から海の側へ艇を運ぶレールを敷いた（総務省「今帰仁村における戦災の状況」。WebSearch の抜粋のみ・本文未読）。
// 想定（確かめられない）: 壕の数と場所・コンクリートの坑口と岸壁・台車・巻き上げ機と起重機・燃料と魚雷の置き場・網の偽装。艇は絵が約 2 倍なので、置いた物も約 2 倍の大きさ。
import type { PieceId } from './land-kit-config';
import type { LandRgb } from './land-palette-config';

/** 絵 1 枚の範囲（2 の累乗の画素 512 × 256）: 左右・海の側・陸の側。海の中の斜路はこの海の側の端で継ぐ */
export const DOCK_ART_HALF_W_M = 128;
export const DOCK_ART_SEA_M = 24;
export const DOCK_ART_LAND_M = 104;
export const DOCK_PX_PER_M = 2;
/** 海の中の斜路の絵（128 × 256 px）の幅の半分と、ドックの絵の海の側の端からの長さ（余りは透明） */
export const DOCK_SLIP_HALF_W_M = 32;
export const DOCK_SLIP_LEN_M = 128;

/** 岸壁の前の面（岸の線より海へ 8 m の内）・笠石の幅・エプロンの奥の端・高さ m */
export const QUAY_FRONT_M = -6;
export const QUAY_COPE_M = 3.4;
export const APRON_BACK_M = 37;
export const APRON_Z = 4;
/** 斜路（幅は evac-config の EVAC_RAMP_W_M）: 岸の線での高さ・1 m ごとに上がる高さ・両脇の笠石の幅 */
export const RAMP_Z0 = -1.4;
export const RAMP_RISE = 0.17;
export const RAMP_COPE_M = 3.6;

/** レールと枕木（まっすぐ。太さは見張りのズームでも 2 本に見える） */
export const TRACK = { gaugeM: 8, railW: 3.4, headW: 1.8, bedHalfM: 15, tieHalfM: 14, tieH: 3.8, tieStep: 9 } as const;

/**
 * 坑口: 開いた所の床の線 y・内のアーチの半分の幅と高さ・巻き立ての厚み・筒の奥の端・斜路の上を渡る口の梁の y [手前, 奥]・梁の手前の陰の濃さ・梁の奥で真っ暗になるまで m・
 * 奥のあばら（y・太さ・明るさ）・屋根の 1 枚（艇の上に重ねる）の範囲・上げた艇の絵が止まる y（艇の後ろの端〔18 m〕まで真っ暗の中＝消える瞬間が見えない）
 */
export const PORTAL = {
  y: 20, inX: 18, inY: 17, ring: 6.4, back: 62, lip: [13.6, 17] as readonly [number, number], shade: 0.34, fade: 9.5,
  ribs: [[21.6, 2.2, 0.4], [26.8, 1.9, 0.24], [31.6, 1.6, 0.13]] as readonly (readonly [number, number, number])[],
  roofHalfW: 32, roofY0: 6, roofY1: 70, stopY: 46,
} as const;
/** 屋根の 1 枚の深さ: 艇と船体に掛かる火の光の上・煙幕の下 */
export const DOCK_ROOF_DEPTH = 10.7;

/** 色（昼の光の平らな面）: 明るすぎない打ち放し。艇（白）が斜路の上で沈まないよう、斜路の床は暗い */
export const DOCK_COLOR = {
  apron: [164, 162, 150], cope: [212, 206, 186], wall: [180, 175, 158], stain: [92, 86, 72], joint: [84, 80, 70], ramp: [128, 124, 110], bed: [74, 71, 64], tie: [122, 90, 58], rail: [40, 40, 42], head: [208, 206, 198], cable: [156, 152, 140],
  algae: [70, 84, 56], dirt: [146, 124, 90], fender: [62, 48, 36], iron: [58, 60, 62], roof: [112, 118, 112], rust: [132, 98, 68], steel: [172, 174, 160], timber: [156, 124, 82], frame: [172, 152, 118], silt: [126, 130, 112], drum: [96, 108, 92], torp: [122, 130, 134], brass: [186, 150, 84],
  dark: [6, 8, 9], deep: [56, 92, 118],
} as const satisfies Record<string, LandRgb>;
/** 偽装の網（東のドックだけ）: 布切れの 3 色・縁の綱 */
export const NET_COLOR = { a: [96, 100, 58], b: [64, 76, 44], c: [128, 114, 78], rope: [164, 152, 112] } as const satisfies Record<string, LandRgb>;
/** 裾と上の木: 陸の絵と同じ部品と、葉に掛ける色・林の縁の y（口の後ろ・左右の端）と左右の端の x */
export const WOOD = { pieces: ['under', 'ryuPine', 'itajii', 'fukugi'] as readonly PieceId[], leaf: [214, 210, 204] as LandRgb, midM: 62, sideM: 36, sideX: 92 } as const;

/** vault 筒の屋根（かまぼこ）・head 厚い壁と控え壁・rock 岩の張り出しの下の巻き立て */
export type PortalKind = 'vault' | 'head' | 'rock';
export type PropKind = 'winch' | 'crane' | 'drums' | 'torps' | 'timber' | 'crates' | 'stairs' | 'shed';
/** 種類・中心 x・y・向き（度。起重機は腕の向き・建物と魚雷は長い向き）・大きさ m（要る物だけ） */
export type DockProp = readonly [PropKind, number, number, number?, number?, number?];
export interface DockSpec {
  readonly portal: PortalKind;
  /** 岸壁の左の端と右の端 */
  readonly x0: number;
  readonly x1: number;
  readonly seed: number;
  readonly props: readonly DockProp[];
  /** 崖に垂らした偽装の網: 4 つの角（無いドックもある） */
  readonly net?: readonly (readonly [number, number])[];
}
/** 3 つのドック（data の evac.shelters の壕の順＝中・西・東） */
export const DOCKS: readonly DockSpec[] = [
  { // 中: かまぼこの坑口・左に巻き上げ小屋・右に起重機と魚雷の台車
    portal: 'vault', x0: -98, x1: 92, seed: 1,
    props: [['winch', -46, 13, 0], ['crane', 42, 6, 244], ['torps', 66, 22, 0], ['drums', -80, 24, 0, 5, 3], ['stairs', -72, 0], ['timber', 82, 6, 90], ['crates', -66, 8]],
  },
  { // 西: 厚い壁の坑口・右に巻き上げ小屋・左に長い修理小屋と起重機
    portal: 'head', x0: -88, x1: 102, seed: 2,
    props: [['winch', 46, 13, 0], ['shed', -66, 21, 0, 23, 9], ['crane', -36, 3, 288], ['torps', 82, 17, 0], ['stairs', 74, 0], ['drums', 59, 4, 0, 4, 2], ['timber', -76, 4, 0]],
  },
  { // 東: 岩の張り出しの下の坑口・狭い左の岸壁に起重機・右に燃料、崖に偽装の網
    portal: 'rock', x0: -70, x1: 96, seed: 3,
    props: [['winch', 44, 14, 0], ['crane', -42, 8, 298], ['drums', 74, 15, 0, 6, 3], ['timber', -58, 20, 90], ['stairs', -58, 0], ['crates', 62, 3], ['torps', 82, 2, 0]],
    net: [[29, 30], [88, 25], [82, 55], [36, 61]],
  },
];
/**
 * 艇を載せる台車（systems/evac-cradles）: 長さと幅の半分（横の梁は艇の両脇へ出る）・空の時に波打ち際で待つ y・下りる速さと戻る速さ（m/秒。絵だけ）・艇がレールの真ん中へ寄り終わる進み（上げる 12 秒のうちの割合）。
 * 水の中では薄く青く（濃さ・ここより沖で沈み切る y・色）
 */
export const CRADLE = { halfL: 14.5, halfW: 12.4, restY: -7, downMps: 46, backMps: 7, onRailK: 0.3, wetAlpha: 0.88, wetY: -40, wetTint: 0xb4dcec } as const;
/** 斜路を上がる艇首（北 0・時計回り。壕は南の岸＝南向き） */
export const HAUL_HEADING_DEG = 180;
/** 絵は 128 × 128 px */
export const CRADLE_ART_HALF_M = 20;
export const CRADLE_PX_PER_M = 3.2;
/** 台車の深さ: ドックの絵（landingMark 1.5）のすぐ上・航跡と艇の下 */
export const CRADLE_DEPTH = 1.6;
