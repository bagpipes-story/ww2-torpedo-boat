// 殴り込みモード（v0.10.1 S1a）の戦闘の出来事の記録: 上中央 3 行目の知らせ（「旗艦に命中 3/7」「護衛の駆逐艦を撃沈」「第 2 隊の艇が沈没」「魚雷が敵の銃撃で爆発」「自動: 包囲連携へ切り替え」…）の元。
// 世界の見た目と音の口（core/raid-types の RaidFx。systems/raid-fx-bridge）と乗り換え（systems/raid-battle）が書き、HUD（ui/raid-desk）が通し番号の変わりを読む＝世界の状態には書かない。
// 固定長の輪（作る時だけ確保）。文は ui/raid-lines。Phaser 非依存。
export const RAID_EV_FLAG_HIT = 1; // a＝旗艦への命中の数・b＝沈む本数
export const RAID_EV_FLAG_DUD = 2;
export const RAID_EV_ESCORT_HIT = 3; // a＝艦の番号・b＝艦種（RAID_SHIP_CLASS_IDS の番号。v0.10.4 S0）
export const RAID_EV_ESCORT_DUD = 4;
export const RAID_EV_ESCORT_SUNK = 5; // a＝弾薬庫の誘爆 1 ＋ 艦種 × 2（v0.10.4 S0。駆逐艦は今までどおり 0）・b＝艦の番号
export const RAID_EV_FLAG_SUNK = 6; // a＝1 なら弾薬庫の誘爆
export const RAID_EV_BOAT_SUNK = 7; // a＝隊・b＝隊に残る艇
export const RAID_EV_ALLY_SUNK = 8; // a＝味方の駆逐艦の番号（v0.13.1 S1 からドックの番号 − 1）
export const RAID_EV_SHOT_DOWN = 9;
export const RAID_EV_LAUNCH = 10; // a＝隊（-1 は味方の艦）・b＝味方の艦の段（v0.13.1 IP1。軽巡と重巡も撃つ。0 は駆逐艦＝今までの知らせ）
export const RAID_EV_BOARD = 11; // a＝隊（乗った＝方針のまま）
export const RAID_EV_MANUAL = 12; // a＝隊（操縦を始めた）
export const RAID_EV_AUTO = 13; // a＝隊（乗ったまま方針に戻した＝1 隊だけの時の［切替］）
export const RAID_EV_DOCTRINE = 14; // a＝全体方針「自動」が夜の間に替えた方針（RAID_DOCTRINE_*。v0.10.1 IP1。寄る前の隊の役と進路が替わる知らせ）
export const RAID_EV_ENEMY_TORPEDO = 15; // a＝撃った艦の番号（v0.10.1 IP2。護衛の駆逐艦が味方の駆逐艦へ雷撃）
export const RAID_EV_ALLY_TORPEDOED = 16; // a＝味方の駆逐艦の番号（v0.13.1 S1 からドックの番号 − 1）・b＝1 なら不発（v0.10.1 IP2。敵の魚雷が味方の駆逐艦に命中）
export const RAID_EV_DOCTRINE_SET = 17; // a＝一時停止の画面で替えた全体方針（RAID_DOCTRINE_*。v0.10.1 S1b・ユーザーの決め U-A2。寄る前の隊から替わる）
export const RAID_EV_DAWN_RUSH = 18; // 夜明けの締め切りで待っていた隊が突撃した（v0.10.3 IP2。夜に 1 回。core/raid-deadline）
// v0.10.4 S2（ユーザーの決め U-A12）: 夜の水上機（core/raid-air。systems/raid-fx-bridge が書く）。23 は S2d の撃墜の予約
export const RAID_EV_AIR_LAUNCH = 19; // 最初の発進（夜に 1 回）
export const RAID_EV_AIR_FLARE = 20; // a＝照らされた隊（-1 は分からない）
export const RAID_EV_AIR_BOMB_HIT = 21; // a＝狙われた隊・b＝当たった艇の数
export const RAID_EV_AIR_GROUNDED = 22; // a＝飛べずに終わった機の数（積む艦が沈んだ）
// v0.10.4 S2b（ユーザーの答え 2026-12-10「乗っている隊への警告は照明弾！と爆撃進路！転舵でかわせだけでいいです」「水上機を撃てるようにお願いします」）
export const RAID_EV_AIR_DOWN = 23; // 乗っている隊の機銃が水上機を撃墜した
export const RAID_EV_AIR_FLARE_ME = 24; // 乗っている隊が照明弾で照らされた（「照明弾！」）
export const RAID_EV_AIR_RUN_ME = 25; // 乗っている隊が爆撃進路に入られた（「爆撃進路！ 転舵でかわせ」）
// v0.13.1 S2（ユーザーの決め U-A20）: ブラックキャット。RAID_EV_ALLY_SUNK の b は艦の段（core/raid-refit の RAID_TIER_*。駆逐艦 0＝今までの知らせ）・RAID_EV_ALLY_TORPEDOED の b は
//   不発 1 ＋ 段 × 2・RAID_EV_ENEMY_TORPEDO の b は駆逐艦でない味方の艦がいる夜 1（「味方の艦へ」）
export const RAID_EV_CAT_ARRIVE = 26; // 最初のブラックキャットが敵艦隊の上空に着いた（夜に 1 回）
// v0.13.1 IP4（ユーザーの要望 2026-12-20「水上機母艦がいなくなったら画面外にフェードアウト（基地に帰投）」）
export const RAID_EV_CAT_RECALL = 27; // 母艦が沈み、飛んでいたブラックキャットが基地へ帰り始めた（母艦ごとに 1 回）・a＝母艦のドックの番号 − 1
// v0.13.1 IP5（ユーザーの要望 2026-12-21「最終的に友軍艦が全滅したら水上機母艦自身も主砲で攻撃しにいくようにしてください。」）
export const RAID_EV_TENDER_ATTACK = 28; // 友軍艦が尽きて水上機母艦が砲撃に向かった（夜に 1 回）・a＝母艦のドックの番号 − 1
// v0.13.9（ユーザーの要望 2026-12-24「…追加装備を各３つ足してそれぞれ５つの追加装備があるようにしてください」）: 友軍艦の追加装備の知らせ（買った夜だけ）
export const RAID_EV_SONAR = 29; // 駆逐艦が水中聴音で九三式を聞きつけて舵を切った（同じ艦は RAID_SONAR_EVENT_GAP_S の内に重ねない）・a＝ドックの番号 − 1
export const RAID_EV_STAR = 30; // 軽巡が星弾で敵の艦を照らした（夜に 1 回。撃ち合いの始まりの後＝config/raid-hud-config の RAID_STAR_EVENT_AFTER_S）
export const RAID_EV_FLAG_CALL = 31; // ブラックキャットが艇の求めで旗艦を照らした（求めのたび。照明弾を落とした時）
// v0.14.0: 魚雷艇のロケット弾（core/raid-rockets。買った夜だけ）
export const RAID_EV_ROCKET = 32; // 乗っている隊がロケット弾の斉射を始めた（夜に 1 回）・a＝隊
export const RAID_EV_HUSHED = 33; // ロケット弾が当たった護衛の探照灯と砲が止まった（乗っている隊の分は RAID_HUSH_EVENT_GAP_S に 1 回・ほかの隊は夜に 1 回）・a＝艦の番号・b＝艦種

/** v0.10.4 S0: 護衛の知らせの艦種（記録の ship_class。番号が出来事の値＝駆逐艦は 0 で今までの知らせと同じ。ほかの艦種の記録は駆逐艦の扱い）。水上機母艦は v0.10.4 S2c（末尾＝前の番号は同じ） */
export const RAID_SHIP_CLASS_IDS = ['destroyer', 'light_cruiser', 'heavy_cruiser', 'battleship', 'seaplane_tender'] as const;

export interface RaidEventLog {
  /** 書いた数（通し番号。0 は何も無い） */
  seq: number;
  readonly kind: Uint8Array;
  readonly a: Int16Array;
  readonly b: Int16Array;
  /** 世界の秒（w.nowS） */
  readonly atS: Float64Array;
}

/** 作る時だけ確保（ring は 1 以上） */
export function createRaidEventLog(ring: number): RaidEventLog {
  const n = Math.max(1, Math.floor(ring));
  return { seq: 0, kind: new Uint8Array(n), a: new Int16Array(n), b: new Int16Array(n), atS: new Float64Array(n) };
}

/** 1 件書く（輪がいっぱいなら一番古い所へ） */
export function pushRaidEvent(log: RaidEventLog, kind: number, a: number, b: number, atS: number): void {
  const i = log.seq % log.kind.length;
  log.kind[i] = kind;
  log.a[i] = a;
  log.b[i] = b;
  log.atS[i] = atS;
  log.seq++;
}

/** 通し番号 seq（1 から）の件の輪の中の番号。輪から落ちた・まだ無い件は -1 */
export function raidEventIndex(log: RaidEventLog, seq: number): number {
  if (seq < 1 || seq > log.seq || log.seq - seq >= log.kind.length) return -1;
  return (seq - 1) % log.kind.length;
}
