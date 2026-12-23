// ストアの殴り込みのタブのドック（v0.13.1 S1。ユーザーの要望「スロットの見た目はドック風にしてください」・「友軍艦をストアで育てていく体験」）の見せ方の定数と日本語の語。
// 右の列に 4 つのドライドックを 1 枚の岸壁の絵として並べる: 左の端に港の水路（4 つのドックがみな水路へ開く）・扉船（ケーソン）・渠底（段の付いた壁・盤木）・右の岸壁に塗ったドックの番号と艦の級と状態。
// 艦は同じ縮尺（DOCK_PX_PER_M）で艦首を水路へ向けて据える＝改装で艦が大きくなるのが見える（S2・S3）。配備していないドックは水を張ったまま（艦がいない）。
// 論理 px（ストアの画面の 1280 × 720）。ゲームの強さの値ではない（艦の寸法・値段は data）。何も import しない（tests/store-dock が node で読む）。

/** 1 つのドックの行の高さ（store-layout-config の右の列。4 行と間 3 つで左の札 3 枚と同じ 312） */
export const STORE_DOCK_H = 72;
export const STORE_DOCK_GAP_Y = 8;
/** 行の中の置き方（行の左端からの x）: 水路・扉船・渠底・岸壁（番号と字） */
export const DOCK_CHANNEL_W = 28;
export const DOCK_CAISSON_W = 6;
export const DOCK_BASIN_W = 330;
/** 渠底の上下の岸壁の幅（渠底の高さは 72 − 2 × 8 = 56） */
export const DOCK_RIM_Y = 8;
/** 渠の壁の段（祭壇。外から内へ 3 px ずつ 2 段）と盤木（艦の中心線。幅 6・高さ 4・間 14） */
export const DOCK_ALTAR_STEP = 3;
export const DOCK_KEEL_W = 6;
export const DOCK_KEEL_H = 4;
export const DOCK_KEEL_PITCH = 14;
/**
 * 艦の縮尺（px/m）と、扉船から艦首までの間。v0.13.1 IP1（ユーザーの S2 の実機の感想「ドッグの絵で戦艦がはみ出してしまってる」）: S1 の 1.42 では戦艦 ノースカロライナ級 222 m が
 * 315 px で、扉船の後の 8 px から渠の奥の段（内へ 3 px ずつ 2 段）にかかっていた → 1.28（戦艦 284 px・奥の段まで 30 px 余る。駆逐艦 147・軽巡 238・重巡 263 px＝改装ごとに大きくなる）
 */
export const DOCK_PX_PER_M = 1.28;
export const DOCK_SHIP_GAP = 8;
/** 岸壁のドックの番号（塗った字。中心は渠底の右端から 22）と、艦の級・状態の字の左端（渠底の右端から 48）と右の余白 */
export const DOCK_NUMBER_DX = 22;
export const DOCK_NUMBER_PX = 30;
export const DOCK_TEXT_DX = 48;
export const DOCK_TEXT_PAD_R = 12;
export const DOCK_CLASS_PX = 22;
export const DOCK_STATE_PX = 20;
/** 字の縦の中心（行の上端から） */
export const DOCK_CLASS_DY = 24;
export const DOCK_STATE_DY = 50;
/** 次の改装の影（v0.13.1 IP3-4b。選んだドックに次の段の艦を同じ縮尺・青で薄く＝改装で艦が大きくなるのが先に見える）の α */
export const DOCK_GHOST_ALPHA = 0.5;
/** 岸壁の継ぎ目（間） */
export const DOCK_JOINT_PITCH = 56;

/** 色（夜の画面に合う暗い岸壁。艦は味方の青いフレッチャー級の絵のまま） */
export const DOCK_QUAY_COLOR = 0x3b4148;
export const DOCK_JOINT_COLOR = 0x30353b;
export const DOCK_COPING_COLOR = 0x7d858e;
export const DOCK_ALTAR_COLORS: readonly number[] = [0x31373d, 0x2a2f35];
export const DOCK_FLOOR_COLOR = 0x22272c;
export const DOCK_KEEL_COLOR = 0x8b6b45;
export const DOCK_CAISSON_COLOR = 0x8a949e;
export const DOCK_CAISSON_EDGE_COLOR = 0x252a2f;
export const DOCK_WATER_COLOR = 0x173a55;
export const DOCK_WAVE_COLOR = 0x5b93ba;
export const DOCK_WAVE_ALPHA = 0.8;
/** 水を張った渠（配備していないドック） */
export const DOCK_FLOODED_COLOR = 0x173d5a;
export const DOCK_RAIL_COLOR = 0x59606a;
export const DOCK_BOLLARD_COLOR = 0x9aa3ac;
export const DOCK_NUMBER_COLOR = '#d9dee4';

/** 語（日本語。英語は i18n/en/store の DOCK_EN） */
export const DOCK_NAME_JA = (n: number): string => `第 ${n} ドック`;
export const DOCK_CLASS_JA = { dd: '駆逐艦', cl: '軽巡', ca: '重巡', bb: '戦艦', av: '水上機母艦' } as const;
export const DOCK_CLASS_FULL_JA = { dd: '駆逐艦（フレッチャー級）', cl: '軽巡（クリーブランド級）', ca: '重巡（バルチモア級）', bb: '戦艦（ノースカロライナ級）', av: '水上機母艦（カーチス）' } as const;
export const DOCK_EMPTY_JA = '未配備';
export const DOCK_DEPLOYED_JA = '配備済み';
export const DOCK_DEPLOY_JA = '配備する';
export const DOCK_CONFIRM_JA = '本当に配備';
export const DOCK_OWNED_SUB_JA = '編成の画面で選べる';
export const DOCK_WHERE_JA = '使う所: 殴り込み（編成の画面でドックを選んで出す）';
/** 配備したドックの説明（艦の級・魚雷・船体は data から。改装の道は S2・S3 で作る） */
/** v0.13.1 S2: 配備したドックの説明（今の艦の値と働き＋次の改装の行） */
export const dockDeployedDescJa = (n: number, cls: string, stats: string, role: string, next: string): string => `${DOCK_NAME_JA(n)} ・ ${cls}: ${stats}。 ${role}\n${next}`;
/** 段ごとの値（魚雷・船体・母艦の機の数は data から。v0.13.1 IP3-4: 船体は艦級の応急修理込み・機の数は搭載機数込み）と働き（ユーザーの決め U-A19・U-A20） */
export const dockStatsJa = (ship: 'dd' | 'cl' | 'ca' | 'bb' | 'av', torpedoes: number, hull: string, cats: number): string =>
  ship === 'dd' ? `魚雷 ${torpedoes} 本・船体 ${hull}` : ship === 'cl' ? `6 インチ砲・船体 ${hull}` : ship === 'ca' ? `8 インチ砲・船体 ${hull}` : ship === 'bb' ? `16 インチ砲・船体 ${hull}` : `ブラックキャット ${cats} 機・船体 ${hull}`;
export const DOCK_ROLE_JA = {
  dd: '自動で動き、照らされた敵の駆逐艦を砲で撃つ。',
  cl: '敵の駆逐艦・軽巡・水上機母艦を砲で撃つ。魚雷なし。',
  ca: '巡洋艦まで砲で撃つ（旗艦が重巡の面は旗艦にも）。魚雷なし。',
  bb: '戦艦と旗艦まで砲で撃ち、旗艦への命中は沈むまでの魚雷の本数を削る。',
  av: '友軍の後ろを離れて着いていき（友軍艦が尽きれば砲で撃ちに行く）、 ブラックキャットが照明弾と爆弾で敵の見張りを引きつけ、 味方の艦の砲を観測する。',
} as const;
/** 次の改装の行（改装した艦の働きを短く。重巡は 2 つのどちらか 1 つ・最終段は「最終段」） */
const NEXT_ROLE_JA = {
  cl: '軽巡（クリーブランド級）＝6 インチ砲で駆逐艦・軽巡を撃つ',
  ca: '重巡（バルチモア級）＝8 インチ砲で巡洋艦まで撃つ',
  bb: '戦艦（ノースカロライナ級）＝16 インチ砲で戦艦と旗艦まで撃つ',
  av: '水上機母艦（カーチス）＝ブラックキャットが見張りを引きつける',
} as const;
export const DOCK_NEXT_JA = {
  dd: `次の改装: ${NEXT_ROLE_JA.cl}`,
  cl: `次の改装: ${NEXT_ROLE_JA.ca}`,
  ca: `次の改装（どちらか 1 つ・替えられない）: ${NEXT_ROLE_JA.bb} ／ ${NEXT_ROLE_JA.av}`,
  bb: '最終段（これ以上の改装は無い）',
  av: '最終段（これ以上の改装は無い）',
} as const;
export const DOCK_REFITTED_JA = '改装済み';
export const DOCK_REFIT_CONFIRM_JA = '本当に改装';
export const dockRefitTitleJa = (cls: string): string => `${cls}へ改装`;
export const dockRefitStateJa = (price: string): string => `改装 ${price} 点`;
/**
 * v0.13.1 IP4-1（ユーザーの要望「特定のドッグを選択中に左側の駆逐艦〜水上機母艦までのボタンのうち、購入済みの艦種を選んだ場合はその艦種にチェンジできるようにしてください」）:
 * 替える時の主ボタン（「駆逐艦にする」・「第 1 ドック ・ 無料」）と、替えられる艦が 2 つ以上のドックの説明の 2 行目
 */
export const dockSwitchTitleJa = (cls: string): string => `${cls}にする`;
export const dockSwitchSubJa = (n: number): string => `${DOCK_NAME_JA(n)} ・ 無料`;
export const dockFitsWhereJa = (classes: readonly string[]): string => `左の艦級のタブで替える（無料）: ${classes.join(' ・ ')}`;
