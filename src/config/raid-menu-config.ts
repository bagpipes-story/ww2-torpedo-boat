// 殴り込みの編成の画面（v0.13.11 で作り直し。scenes/raid-menu-scene・ui/raid-menu-*）と Title の入口の置き方・色・秒・語。論理 px（高さ 720・幅 W = 1280〜1584。どれも W の関数）。
// 画面は 1 枚の夜の海＝今夜の海図: 上の段（面の帯・味方を足す・戻る）→ 海（左に面の中身・右に上から見た敵の艦隊と、選んだ方針の攻め方の線）→ 味方の段（左にドックの友軍艦・右に魚雷艇の隊
// ＝線はこの隊の札から艦隊へ伸びる。波状攻撃だけは海の上に並ぶ波の列から）→ 全体方針 5 枚 → 下の段（装備・方針の説明・出撃）。色の決めはストアと同じ（琥珀＝選んでいる・次に押す／青＝自分の物で出す／灰＝まだ）。
// 値の import は store-stage-config の置き方の関数だけ（tests が node で読める）。ゲームの強さの値ではない（data/raid.json と別）。
import { STAGE_M, STAGE_TOP_H, STAGE_TOP_Y, stageBackRect, stageLerp, type StageRect } from './store-stage-config';
import type { TitleSkin } from './title-layout-config';

export type RaidMenuRect = StageRect;

/** Title の「殴り込み」（13 任務の達成か ?debug&raidopen の端末だけ。閉じている端末には何も出さない。置き場は ui/title-layout の doors。v0.13.3）: 2 行目は届いた面 */
export const TITLE_RAID_JA = '殴り込み';
export const TITLE_RAID_PX = 26;
export const TITLE_RAID_SUB_PX = 18;

// ---- 上の段: 左に面の帯（◀・番号の札・▶。真ん中のビルド番号にかからない所まで）・右に「味方を足す」と「← タイトルへ」 ----
/** 真ん中のビルド番号のために空ける片側の幅（ブランチ名の付いた長い番号の半分と間） */
export const RAID_MENU_LABEL_HALF = 158;
export const RAID_MENU_STAGE_GAP = 6;
export const RAID_MENU_ARROW_PREV_JA = '◀';
export const RAID_MENU_ARROW_NEXT_JA = '▶';
export const RAID_MENU_ARROW_PX = 26;
/** 面の札の数（今の面を真ん中に寄せて並べる。先のまだ届いていない面も錠を付けて見せる） */
export const raidMenuNodes = (W: number): number => (W < 1420 ? 4 : 5);
export function raidMenuStageRects(W: number): { readonly prev: RaidMenuRect; readonly next: RaidMenuRect; readonly nodes: readonly RaidMenuRect[] } {
  const n = raidMenuNodes(W);
  const y = STAGE_TOP_Y;
  const h = STAGE_TOP_H;
  const aw = Math.round(stageLerp(W, 60, 70));
  const x1 = Math.floor(W / 2 - RAID_MENU_LABEL_HALF);
  const w = Math.floor((x1 - STAGE_M - 2 * aw - (n + 1) * RAID_MENU_STAGE_GAP) / n);
  const nodes = Array.from({ length: n }, (_, i): RaidMenuRect => ({ x: STAGE_M + aw + RAID_MENU_STAGE_GAP + i * (w + RAID_MENU_STAGE_GAP), y, w, h }));
  return { prev: { x: STAGE_M, y, w: aw, h }, next: { x: nodes[n - 1]!.x + w + RAID_MENU_STAGE_GAP, y, w: aw, h }, nodes };
}
/** 札の並びの頭の面: 今の面を真ん中（4 枚なら左から 2 枚目）に、1 面より前へは出ない */
export const raidMenuFirstNode = (stage: number, nodes: number): number => Math.max(1, stage - Math.floor((nodes - 1) / 2));
/** 札の中: 番号と下の印（勝利・未勝利・錠） */
export const RAID_MENU_NODE = { numPx: 30, numY: 28, statePx: 16, stateY: 57, checkDx: -24, lockA: 0.5 } as const;
export const RAID_MENU_WON_JA = '勝利';
export const RAID_MENU_NOT_WON_JA = '未勝利';

export const RAID_MENU_BACK_JA = '← タイトルへ';
export const RAID_MENU_BACK_PX = 23;
export const raidMenuBackRect = (W: number): RaidMenuRect => stageBackRect(W);
/** 「味方を足す」（ストアが開いている端末だけ。押すとストアの「殴り込み」のタブで開き、右上は「← 編成」）。2 行目は財布「所持 N 点」 */
export const RAID_MENU_STORE_JA = '味方を足す';
export const RAID_MENU_STORE_PX = 23;
export const RAID_MENU_STORE_SUB_PX = 17;
export function raidMenuStoreRect(W: number): RaidMenuRect {
  const b = raidMenuBackRect(W);
  return { x: b.x - 12 - 224, y: b.y, w: 224, h: b.h };
}

// ---- 海: 左に面の中身の列・右に艦隊と攻め方の線 ----
export const RAID_MENU_SEA = { top: 100, bottom: 412 } as const;
/** 左の列（字は暗がりの上） */
export const raidMenuInfoW = (W: number): number => Math.round(stageLerp(W, 408, 456));
export const RAID_MENU_INFO = {
  x: 32, metaY: 106, metaPx: 20, nameY: 130, namePx: 46, nameMinK: 0.6, flagY: 192, flagPx: 21,
  statY: 226, statLabelPx: 16, statNumY: 246, statNumPx: 36, statUnitPx: 18, statGap: 6,
  escortY: 299, escortPx: 17, escortLh: 24, threatDy: 5, threatPx: 18, ruleY: 383, rulePx: 16,
} as const;
export const RAID_MENU_META_JA = (n: number): string => `殴り込み ${n} 面`;
/** 数の升の並び */
export const RAID_MENU_STATS = ['hits', 'escorts', 'speed', 'dawn'] as const;
export const RAID_MENU_STAT_JA = { hits: '旗艦を沈める魚雷', escorts: '護衛', speed: '速力', dawn: '夜明けまで' } as const;
export const RAID_MENU_UNIT_JA = { hits: '本', escorts: '隻' } as const;
export const RAID_MENU_FLAG_JA = (name: string): string => `旗艦 ${name}`;
/** 気を付ける事（面の data から。無ければ行を出さない）: 夜明けが近い・旗艦か護衛のレーダー・夜の水上機 */
export const RAID_MENU_THREAT_JA = { dawn: '夜明けが近い', radar: '敵のレーダー', planes: (n: number): string => `敵の水上機 ${n} 機` } as const;
/** この秒より短い夜を「夜明けが近い」と言う（ふつうの夜は 7 分） */
export const RAID_MENU_SHORT_NIGHT_S = 180;
export const RAID_MENU_LEAD_JA = '旗艦を沈めれば勝ち。勝つと次の面が開く';

/** 艦隊の図（上から見た形。艦首は左。前後と左右で縮尺が違う＝斜めから見た海の感じ。艦は位置の縮尺より大きく描く: 絵は shipK の大きさで 1 回作り、艦どうしが gap より近づかない大きさまで縮めて出す＝艦の少ない面ほど大きい。
 *  右の余白 padR は艦尾を回る線の道） */
export const RAID_MENU_FLEET = { cy: 212, halfH: 66, maxK: 0.2, kyK: 0.085, padL: 20, padR: 88, shipK0: 0.8, shipK1: 1, gapX: 14, gapY: 9 } as const;
/** 図の横の範囲（左の列の右から画面の右の余白まで） */
export function raidMenuFieldRect(W: number): RaidMenuRect {
  const x = RAID_MENU_INFO.x + raidMenuInfoW(W) + 12;
  return { x, y: RAID_MENU_SEA.top, w: W - STAGE_M - x, h: RAID_MENU_SEA.bottom - RAID_MENU_SEA.top };
}
export const raidMenuShipK = (W: number): number => stageLerp(W, RAID_MENU_FLEET.shipK0, RAID_MENU_FLEET.shipK1);
export const RAID_MENU_FLAGSHIP_JA = '旗艦';
export const RAID_MENU_FLAGSHIP_PX = 18;
export const RAID_MENU_DECOY_JA = '陽動';
export const RAID_MENU_DECOY_PX = 17;

/**
 * 波状攻撃の図（v0.13.13。ui/raid-menu-waves）: 艦隊を上へ寄せる px・撃つ所の縮尺（px/m。前後 kx と左右 ky）・艦にかからない余り・待つ列（一番後ろの列の下の余り・列の間〔3 列・2 列〕・後ろの列の艇の間）・
 * 1 列目が斜めに離れる線の横の長さと隣との間と曲がり始めのふくらみと傾き（下へ/横へ。data の cross_deg を kx・ky で見た傾き）・扇の終わりが旗艦へ向く長さ・煙の筋（両端の余り・太さ・濃さ）・波の番号の印
 */
export const RAID_MENU_WAVES = {
  lift: 36, kx: 0.155, ky: 0.078, clear: 10, rowBottom: 15, rowGap: 20, rowGap2: 30, colGap: 58, turn: 78, turnGap: 4, turnUp: 7, slant: 0.5, aim: 34,
  bandPad: 11, bandH: 30, smokeA: 0.66, smokeMaxA: 1, badgeDx: 32, badgeR: 9.5, badgePx: 16,
} as const;
/** 波状攻撃の動きの ms: 波が出る間・1 列目が撃つ所まで・斜めに煙を引いて離れる・後ろの波が走る・次の回までの間・現れて消える */
export const RAID_MENU_WAVE_MS = { gap: 950, front: 600, turn: 950, fan: 1900, rest: 900, fade: 220 } as const;

// ---- 味方の段: 左に 4 つのドック・右に魚雷艇の隊（−・8 つの札・＋） ----
export const RAID_MENU_FORCE = { capY: 416, capPx: 17, y: 441, h: 82, gap: 8, groupGap: 20 } as const;
const arrowW = (W: number): number => Math.round(stageLerp(W, 60, 72));
const berthW = (W: number): number => Math.floor(stageLerp(W, 51, 60));
/** 隊の組: k は隊の札（0 から）。右端は画面の余白まで */
export function raidMenuSquadRects(W: number, squads: number): { readonly prev: RaidMenuRect; readonly next: RaidMenuRect; readonly berths: readonly RaidMenuRect[] } {
  const F = RAID_MENU_FORCE;
  const aw = arrowW(W);
  const bw = berthW(W);
  const x1 = W - STAGE_M;
  const x0 = x1 - 2 * aw - squads * bw - 2 * F.gap;
  return {
    prev: { x: x0, y: F.y, w: aw, h: F.h },
    berths: Array.from({ length: squads }, (_, k): RaidMenuRect => ({ x: x0 + aw + F.gap + k * bw, y: F.y, w: bw, h: F.h })),
    next: { x: x1 - aw, y: F.y, w: aw, h: F.h },
  };
}
export function raidMenuDockRect(k: number, docks: number, W: number, squads = 8): RaidMenuRect {
  const F = RAID_MENU_FORCE;
  const right = raidMenuSquadRects(W, squads).prev.x - F.groupGap;
  const w = (right - STAGE_M - (docks - 1) * F.gap) / docks;
  return { x: STAGE_M + k * (w + F.gap), y: F.y, w, h: F.h };
}
/** ドックの札の中: 艦の絵（同じ縮尺。中心の y）・題（艦の級）・番号・出す印 */
export const RAID_MENU_DOCK = { shipDy: 32, padX: 9, titleDy: 72, titlePx: 18, titleMinK: 0.88, numPx: 16, offA: 0.3 } as const;
/** ドックの艦の縮尺（戦艦 222 m が札に収まる） */
export const raidMenuDockShipK = (W: number): number => (raidMenuDockRect(0, 4, W).w - 2 * 6) / 224;
/** 隊の札の中: 3 隻（隊長艇が前）と番号 */
export const RAID_MENU_BERTH = { boatLen: 25, leadDy: 24, wingDy: 38, wingDx: 13, numDy: 68, numPx: 17, offA: 0.26 } as const;
export const RAID_MENU_MINUS_JA = '−';
/** ＋ は全角の字（日本語）・+ は英語 */
export const RAID_MENU_PLUS_JA = '＋';
export const RAID_MENU_STEP_PX = 32;
export const RAID_MENU_SQUADS_JA = (squads: number, boats: number, owned: number): string => `魚雷艇 ${squads} 隊（${boats} 隻）${squads < owned ? ` ・ 手持ち ${owned} 隊` : ''}`;
export const RAID_MENU_SHIPS_JA = (ships: number, owned: number, upgrades: string): string => (owned === 0 ? '友軍艦 まだ配備していない' : `友軍艦 ${ships} 隻${ships < owned ? ` ・ 手持ち ${owned} 隻` : ''}${upgrades}`);

// ---- 全体方針の段 ----
export const RAID_MENU_DOCTRINE = { y: 533, h: 72, gap: 10, glyphW: 74, glyphH: 56, glyphX: 5, px: 23, minK: 0.7, subPx: 16 } as const;
export function raidMenuDoctrineRect(i: number, n: number, W: number): RaidMenuRect {
  const D = RAID_MENU_DOCTRINE;
  const w = (W - 2 * STAGE_M - (n - 1) * D.gap) / n;
  return { x: STAGE_M + i * (w + D.gap), y: D.y, w, h: D.h };
}
/** 自動の札の 2 行目（今夜の最初の選び） */
export const RAID_MENU_AUTO_JA = (name: string): string => `今夜: ${name}`;

// ---- 下の段: 左に「装備」（効く品を装着している時だけ）・真ん中に方針の説明・右に「出撃」 ----
export const RAID_MENU_BOTTOM = { y: 615, h: 81 } as const;
export const RAID_MENU_SORTIE_JA = '出撃';
export const RAID_MENU_SORTIE_PX = 36;
export const raidMenuSortieRect = (W: number): RaidMenuRect => ({ x: W - STAGE_M - 330, y: RAID_MENU_BOTTOM.y, w: 330, h: RAID_MENU_BOTTOM.h });
export const RAID_MENU_LOADOUT_W = 300;
export const RAID_MENU_LOADOUT_PX = 24;
export const RAID_MENU_LOADOUT_SUB_PX = 18;
export const RAID_MENU_LOADOUT_DEFAULT_SUB_JA = '初期の装備 ・ タップで切替';
/** カスタムの 2 行目の幅の上限（枠の幅 − 左右の余白） */
export const RAID_MENU_LOADOUT_SUB_MAX_PX = RAID_MENU_LOADOUT_W - 32;
export const raidMenuLoadoutRect = (_W: number): RaidMenuRect => ({ x: STAGE_M, y: RAID_MENU_BOTTOM.y, w: RAID_MENU_LOADOUT_W, h: RAID_MENU_BOTTOM.h });
/** 方針の説明の所（装備のボタンが無い時は左の端から） */
export function raidMenuDescRect(W: number, gear: boolean): RaidMenuRect {
  const x = STAGE_M + (gear ? RAID_MENU_LOADOUT_W + 18 : 8);
  return { x, y: RAID_MENU_BOTTOM.y, w: raidMenuSortieRect(W).x - 18 - x, h: RAID_MENU_BOTTOM.h };
}
export const RAID_MENU_DESC = { headPx: 16, headH: 21, px: [18, 17, 16], lhK: 1.24 } as const;
export const RAID_MENU_DOCTRINE_LABEL_JA = '全体方針 ・ 夜の間も一時停止で替えられる';

// ---- 見た目 ----
/** 夜の海の上の硝子（ストアと Title と同じ紺）・選んだ札（琥珀）・出す味方（青）・まだの物 */
export const RAID_MENU_SKIN_GLASS: TitleSkin = { fill: 0x071220, fillA: 0.72, pressFill: 0x2a4a68, pressA: 0.88, stroke: 0x8fc8ff, strokeA: 0.42, selStroke: 0xffc66b };
export const RAID_MENU_SKIN_ON: TitleSkin = { fill: 0x123350, fillA: 0.86, pressFill: 0x2a4a68, pressA: 0.92, stroke: 0x8fc8ff, strokeA: 1, selStroke: 0x8fc8ff };
export const RAID_MENU_SKIN_PICK: TitleSkin = { fill: 0x33291a, fillA: 0.9, pressFill: 0x4a3a22, pressA: 0.95, stroke: 0xffc66b, strokeA: 1, selStroke: 0xffc66b };
export const RAID_MENU_SKIN_OFF: TitleSkin = { fill: 0x060c16, fillA: 0.62, pressFill: 0x060c16, pressA: 0.62, stroke: 0x8fa9c2, strokeA: 0.2, selStroke: 0x8fa9c2 };
/** 線の色: 攻める隊（青）・陽動（琥珀）・敵（赤みの灰）・旗艦（金） */
export const RAID_MENU_LINE = { lane: 0x8fc8ff, decoy: 0xffc66b, enemy: 0xff9a8a, flag: 0xffd76a } as const;
/** 動きの秒: 艦隊が入る・海の流れ px/秒・線の上の艇が 1 回走る秒と間・艦隊が上下へ寄る・探照灯の振り */
export const RAID_MENU_MS = { fleetIn: 420, fleetDx: 60, seaPxS: 9, run: 3000, rest: 500, lift: 260, sweep: 5200 } as const;
/** 探照灯（先頭の駆逐艦 2 隻まで）: 濃さ・長さ px・先の幅（長さの倍）・振れ幅（度）・色と、海の色（暗い青に寄せる）・航跡の濃さと色 */
export const RAID_MENU_LIGHT = { a: 0.62, len: 250, spread: 0.3, swing: 26, max: 2, beam: 0xcfe0ee, sea: 0x6f8fbe, wake: 0.9, foam: 0xc4d8ea } as const;
