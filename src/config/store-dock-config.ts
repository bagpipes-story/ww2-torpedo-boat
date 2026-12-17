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
/** 艦の縮尺（px/m。戦艦 ノースカロライナ級 222 m が渠底 330 − 2 × 8 に収まる＝S3）と、扉船から艦首までの間 */
export const DOCK_PX_PER_M = 1.42;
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
export const DOCK_CLASS_JA = { dd: '駆逐艦' } as const;
export const DOCK_CLASS_FULL_JA = { dd: '駆逐艦（フレッチャー級）' } as const;
export const DOCK_EMPTY_JA = '未配備';
export const DOCK_DEPLOYED_JA = '配備済み';
export const DOCK_DEPLOY_JA = '配備する';
export const DOCK_CONFIRM_JA = '本当に配備';
export const DOCK_OWNED_SUB_JA = '編成の画面で選べる';
export const DOCK_WHERE_JA = '使う所: 殴り込み（編成の画面でドックを選んで出す）';
/** 配備したドックの説明（艦の級・魚雷・船体は data から。改装の道は S2・S3 で作る） */
export const dockDeployedDescJa = (n: number, cls: string, torpedoes: number, hull: string): string =>
  `${DOCK_NAME_JA(n)} ・ ${cls}: 魚雷 ${torpedoes} 本・船体 ${hull}。 自動で動き、照らされた敵の駆逐艦を砲で撃つ。 改装（軽巡 → 重巡 → 戦艦か水上機母艦）は準備中`;
