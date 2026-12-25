// 殴り込みモード（v0.10.1 S1a。CLAUDE.md §2「殴り込みモード」）の戦闘の絵とカメラの見せ方の定数。ゲームの強さの値ではない（論理に効く値は data/raid.json のまま）。何も import しない。
// 絵は任務の物をそのまま使う（艇 tex-boat-us_elco80・艦 tex-battleship-fuso・tex-cruiser-mogami・tex-destroyer・味方の青いフレッチャー級 tex-destroyer-ally-us・輪 tex-evac-ring・魚雷・雷跡・弾・水柱）。

/** 隊の番号（隊長艇の上の「1」〜「4」。jp_03 の隊の番号と同じ置き方）: 画面の上の文字 px と、隊長艇の中心から上へ画面 px（ズームに依らず同じ大きさ） */
export const RAID_SQUAD_LABEL_PX = 22;
export const RAID_SQUAD_LABEL_OFFSET_PX = 30;
/** 隊の番号の色: 乗っている隊・方針で動く隊・離脱している隊（魚雷を撃ち終えて海域の外へ） */
export const RAID_SQUAD_COLOR_BOARDED = '#ffe27a';
export const RAID_SQUAD_COLOR_AUTO = '#9fd0ff';
export const RAID_SQUAD_COLOR_OUT = '#7a8796';
/** 乗っている隊の隊長艇の輪（tex-evac-ring を流用）: 半径 m・色（乗っているだけ＝方針のまま・人の操縦）・濃さ */
export const RAID_BOARD_RING_M = 55;
export const RAID_BOARD_RING_TINT_AUTO = 0xffe27a;
export const RAID_BOARD_RING_TINT_MANUAL = 0x7fe0d0;
export const RAID_BOARD_RING_ALPHA = 0.85;
/** 探照灯の扇の濃さ（任務は 1 隻ずつで 0.2。殴り込みは 5〜7 隻の扇が重なって海が白く飛ぶので薄く。煙幕で線が切れた時はこれに任務と同じ倍率を掛ける） */
export const RAID_SEARCHLIGHT_ALPHA = 0.11;
/** 水柱のプール（任務の 32 より多い。艦 7 隻の主砲と 25mm・味方の駆逐艦の砲）と、砲口の閃光の Image の数 */
export const RAID_SPLASH_POOL = 64;
export const RAID_MUZZLE_POOL = 16;
/** 雷跡の点のプール（魚雷 68 本が同時に走れる海。任務は 240） */
export const RAID_WAKE_DOT_POOL = 360;
/** カメラ: 見張り（押している間）とピンチの引きの下限（12 × 10 km の海。任務の camera_zoom_min 0.5 より引く）。既定と上限は任務と同じ data の camera_zoom_default・max */
export const RAID_ZOOM_MIN = 0.32;
/** 魚雷の命中・艇の沈没でカメラを揺らすのは、カメラの追う点からこの距離の内だけ（m。遠くの隊の命中では揺らさない） */
export const RAID_SHAKE_NEAR_M = 1600;
/**
 * 艇の機銃の曳光弾（絵だけ。systems/raid-mg-view）: Image のプールの数（Elco 80 の速い組 480 発/分・500 m/秒 × time_scale 5 で射程 600 m を 0.24 秒＝1 隻に 2 発ほど。12 隻みなが撃っても 24 発。
 * 尽きれば古い玉から使い直す）・1 発ごとの向きの散らばり（度。発の通し番号の hash で ±半分）・1 フレームに 1 隻が出す上限（長いフレームの後に同じ点へ溜めて出さない）。
 * 間隔・速さ・消える距離は艇の gun_battery（boats.json）
 */
export const RAID_MG_TRACER_POOL = 48;
export const RAID_MG_SPREAD_DEG = 4;
export const RAID_MG_SPAWN_MAX_PER_FRAME = 2;
/**
 * v0.10.1 IP2（ユーザーの要望 2026-12-05「…主砲、副砲、敵の駆逐艦の魚雷から集中砲火…」）: 扶桑型・最上の主砲（味方の駆逐艦がいる夜の main の組）の絵: 飛んでいる弾の点の大きさの倍・砲口の閃光の
 * 大きさの倍（任務の MUZZLE_FLASH_SCALE に掛ける）。ヘッドレスの画面写しで決めた見え方
 */
export const RAID_MAIN_SHELL_SCALE = 1.6;
export const RAID_MAIN_MUZZLE_SCALE = 2.2;
/**
 * v0.10.1 IP3（ユーザーの要望 2026-12-06「戦艦の主砲の水柱はもっと大きく差別化してください。」）: 主砲の着弾の絵（砲の id＝enemies.json の ship_guns ごと）。
 * column＝外れ弾の水柱の大きさの倍（魚雷の命中の水柱＝config/column-art-config の高さ 190 m・塊の半径 62〜108 m に掛ける。速く立ち上がって崩れ、泡の輪と霧が残る）・
 * blast＝直撃の爆発の大きさの倍（爆発の大きい版＝systems/explosion-fx に掛ける。水柱は立てない）。副砲・護衛の主砲・機銃は任務と同じ小さい水柱のまま（IP2 の 1.9 倍の水柱はやめた）
 */
export interface RaidMainShellArt {
  readonly column: number;
  readonly blast: number;
}
export const RAID_MAIN_SHELL_ART: Readonly<Record<string, RaidMainShellArt>> = {
  main_356mm: { column: 0.6, blast: 0.5 },
  main_203mm: { column: 0.4, blast: 0.35 },
  // v0.10.4 S0: 大和型の 46 cm（35.6 cm より一回り大きい＝口径の比 約 1.3 倍。魚雷の命中の柱よりは小さい）
  main_460mm: { column: 0.75, blast: 0.65 },
};
/** 表に無い主砲の id（data に主砲を足した時。tests/raid-ip3 が今の記録の id はみな表にあると確かめる）は小さい方 */
export const RAID_MAIN_SHELL_ART_FALLBACK: RaidMainShellArt = { column: 0.4, blast: 0.35 };
/**
 * 主砲の水柱の枠（1 本は霧まで 6.2 秒。v0.10.3 までは主砲を持つのは面ごとに旗艦 1 隻で枠 6。v0.10.4 S0 から面に最大 5 隻＝10 面の大和型・金剛型 2・妙高型 2 で 1 分に 77.5 発・
 * 倍速で同時に約 17 本＝枠 18。尽きれば一番古い枠を使い直す。
 * 落ちる水滴のプールは任務の柱と同じ COLUMN_RAIN_POOL）
 */
export const RAID_MAIN_COLUMN_SLOTS = 18;
/**
 * v0.10.1 IP2: 護衛の駆逐艦が味方の駆逐艦へ撃つ九三式の絵（systems/raid-torpedo-view の 2 つ目）: 魚雷の絵の色（味方の魚雷と見分ける赤み）・雷跡の点の濃さの倍（九三式は航跡がほぼ見えない＝薄く。
 * 0 にはしない＝上から見る殴り込みの画面で向かってくるのが分かる）・雷跡の点のプール（護衛 6 隻 × 8 本）
 */
export const RAID_ENEMY_TORPEDO_TINT = 0xffa080;
export const RAID_ENEMY_WAKE_ALPHA_FACTOR = 0.5;
export const RAID_ENEMY_WAKE_DOT_POOL = 120;

/**
 * v0.10.4 S2（ユーザーの決め U-A12）: 夜の水上機の絵（systems/raid-air-view。見た目だけ＝世界は読むだけ）。照明弾の光の濃さは任務の照明弾（STARSHELL_ALPHA）の 0.7 倍
 * （殴り込みは照明弾が何発も重なる＝重ね塗りで画面が白くならないように）・艇に当たった爆弾の爆発は大きい爆発の 0.5 倍（沈めば沈みの大きい爆発が別に出る）
 */
export const RAID_FLARE_ALPHA_FACTOR = 0.7;
export const RAID_BOMB_BLAST_SIZE = 0.5;
/**
 * v0.13.1 IP3（ユーザーの言葉 2026-12-18「ブラックキャットの爆撃が外れても水面で水柱ではなく爆発のグラフィックが表示されているような気がします」）: ブラックキャット（味方の水上機母艦の機）の
 * 爆弾の外れは的の艦の脇に白い水柱（systems/torpedo-column-fx。魚雷の命中の柱＝高さ 190 m の倍＝約 86 m。主砲の 35.6 cm の 0.6 より小さい）。当たりは今までどおり RAID_BOMB_BLAST_SIZE の爆発。
 * 柱の枠は水上機母艦のいる夜だけ作る（尽きれば一番古い枠を使い直す）。設計の既定（画面写しで確かめた見え方）
 */
export const RAID_CAT_BOMB_COLUMN = 0.45;
/**
 * 柱の枠の数の上限（v0.13.1 IP3 の見直し）: 枠は夜ごとに機の数から作る（systems/raid-art＝core/raid-blackcat の raidCatBombsWithin で、柱が見えている間〔崩れ終わるまで
 * column-art-config の COLUMN_FALL_END_S の実秒＝倍速で世界の秒は × TIME_BOOST_FACTOR〕に着きうる爆弾の数。見えている柱を使い直さない）。上限は一番多い夜＝搭載機数 Lv5 の 7 機 ×
 * 水上機母艦 4 隻（destroyers_max）× 爆弾 2 発 × 1 回（6.4 秒 ＜ harass_gap_s 15 秒）＝56 枠（1 枠に Image 13 枚＝728 枚。作るのは戦闘の始めの 1 回・見えない間は描かない）。
 * 改装していない母艦 1 隻（2 機）の夜は 4 枠。tests/raid-bomb-column がこの上限と一番多い夜の数を結ぶ
 */
export const RAID_BOMB_COLUMN_SLOTS_MAX = 56;

/** v0.10.4 S2b: 撃墜した水上機の空中の爆発（大きい爆発の倍。小さめ） */
export const RAID_PLANE_DOWN_SIZE = 0.35;
/**
 * v0.10.4 S3（ユーザーの決め U-A16「捷一号の艦＋武蔵」）: 旗艦と同じ艦（大和型の武蔵）が護衛にいる面だけ、旗艦の上に出す札（勝ちは旗艦の撃沈だけ＝U-A11。上から見ると大和と武蔵は同じ形）。
 * 画面の上の文字 px と、船体の端から上へ画面 px（ズームに依らず同じ。隊の番号と同じ置き方）・色（隊の番号の色と分ける金）
 */
export const RAID_FLAG_LABEL_JA = '旗艦';
export const RAID_FLAG_LABEL_PX = 22;
export const RAID_FLAG_LABEL_OFFSET_PX = 8;
export const RAID_FLAG_LABEL_COLOR = '#ffcf5a';

// ---- v0.13.9 友軍艦の追加装備の見せ方（ユーザーの要望 2026-12-24「また、駆逐艦、軽巡、重巡、戦艦、水上母艦の追加装備を各３つ足してそれぞれ５つの追加装備があるようにしてください」） ----
// 絵の大きさは夜の設定の値（setup の倍率・被害）から決める＝ストアの段を読まない。どれも買っていない夜は 1 倍・物も作らない（前の夜と同じ絵）。値はみな設計の既定（ユーザー未確認。画面写しで決めた）

/**
 * 駆逐艦 水中聴音（systems/raid-sonar-view）: 魚雷を聞きつけて舵を切った艦から広がる淡い緑の輪（海の上・艦の下。衝撃波の輪の絵）。輪の数（1 隻 1 つ）は駆逐艦の数・寿命の実秒・始まりと終わりの半径 m・
 * 色・始まりの濃さ・2 つ目の輪が出るまでの割合（1 つでは絵の少ない夜の海でも 1 回またたくだけで見落とした）
 */
export const RAID_SONAR_RING_S = 0.9;
export const RAID_SONAR_RING_FROM_M = 60;
export const RAID_SONAR_RING_TO_M = 290;
export const RAID_SONAR_RING_TINT = 0x8dffc4;
export const RAID_SONAR_RING_ALPHA = 0.75;
export const RAID_SONAR_RINGS_PER_SHIP = 2;
export const RAID_SONAR_RING_LAG_S = 0.28;
/** 駆逐艦 大型弾頭: 命中の水柱と爆発の大きさの倍＝1 本を何本ぶんに数えるか（power）のこの乗（1.5・1.75・2 本ぶん → 約 1.19・1.27・1.35 倍。1 はそのまま） */
export const RAID_WARHEAD_SIZE_EXP = 0.43;
export function raidWarheadSize(power: number): number {
  return power > 1 ? Math.pow(power, RAID_WARHEAD_SIZE_EXP) : 1;
}
/** 軽巡 無閃光火薬: 砲口の閃光の大きさの倍＝当たる長さの倍率（hitLength）のこの乗（0.9・0.8・0.7 → 約 0.73・0.51・0.34 倍。1 はそのまま）と、この倍より小さい閃光は火花を機銃の数に */
export const RAID_FLASHLESS_FLASH_EXP = 3;
export function raidFlashScale(hitLength: number): number {
  return hitLength < 1 ? Math.pow(hitLength, RAID_FLASHLESS_FLASH_EXP) : 1;
}
/**
 * 軽巡 星弾（systems/raid-star-view）: 照らされた艦の上の落下傘の光。光の溜まりの半径 m（やわらかい縁。1 隻を照らすのが分かる大きさ）・色（青みの白＝敵の照明弾の橙・ブラックキャットの黄みの白と
 * 見分ける）・濃さ（加算）・重ねる深さ（船体と焼け跡の上・艇の下）・芯の半径 m と濃さと揺らぎ（割合と 1 秒の回数）・開く時の芯の倍と開き切る実秒・芯が降りてくる高さ m（艦の上から）。
 * v0.13.10（ユーザーの実機の言葉 2026-12-25「照明弾の星がストロボ的な白色すぎて少し眩しく感じます。」）: 芯は光芒の星（砲口の閃光の絵）をやめて縁の溶ける丸い光に・1 秒に 3 回の明滅をやめて
 * ゆっくりした揺らぎに・開く瞬間の 3 倍の閃きをやめて 1 秒かけてともる・色と濃さを落とした
 */
export const RAID_STAR_RADIUS_M = 430;
export const RAID_STAR_TINT = 0xa8c4ea;
export const RAID_STAR_ALPHA = 0.3;
export const RAID_STAR_GLOW_DEPTH = 9.7;
export const RAID_STAR_CORE_M = 52;
export const RAID_STAR_CORE_ALPHA = 0.8;
export const RAID_STAR_CORE_FLICKER = 0.05;
export const RAID_STAR_CORE_FLICKER_HZ = 0.5;
export const RAID_STAR_OPEN_SCALE = 1.4;
export const RAID_STAR_OPEN_S = 1;
export const RAID_STAR_FALL_M = 130;
/** 水上機母艦 魚雷艇の誘導: 求めで照らされた旗艦の光の色（同じ形の光を金色で＝軽巡の星弾の青みの白・火災の橙と見分ける。光っている間が突撃の好機） */
export const RAID_CALL_TINT = 0xffdf8a;
/** その間、画面の端の「旗艦 N m」も同じ金色に（ui/raid-markers。旗艦は画面の外にいる事が多く、好機がいつまで続くかが 4 秒の知らせだけでは分からなかった） */
export const RAID_CALL_MARK = { tint: RAID_CALL_TINT, text: '#ffdf8a' } as const;
/**
 * 重巡 VT 信管（systems/raid-vt-puffs）: 射程の内の敵の水上機の近くで開く小さな炸裂。1 機に同時に 3 つまで（プール＝同時に飛ぶ機の数 × 3）・次の 1 つまでの世界の秒・寿命の秒・煙の始まりと終わりの
 * 半径 m・光っている秒と光の半径 m と色・煙の色・濃さ・機からのずれ m
 */
export const RAID_VT_PUFFS_PER_PLANE = 3;
export const RAID_VT_PUFF_GAP_S = 0.42;
export const RAID_VT_PUFF_S = 1.2;
export const RAID_VT_PUFF_FROM_M = 18;
export const RAID_VT_PUFF_TO_M = 42;
export const RAID_VT_FLASH_S = 0.12;
export const RAID_VT_FLASH_M = 40;
export const RAID_VT_FLASH_TINT = 0xffd27a;
export const RAID_VT_SMOKE_TINT = 0xb4bcc6;
export const RAID_VT_ALPHA = 0.9;
export const RAID_VT_SPREAD_M = 60;
/**
 * 戦艦 両用砲指揮装置: 別の組を持つ戦艦 1 隻につき足す閃光と水柱の枠。足さなければ、4 隻の 18 面の 1 夜で、まだ見えている閃光を 46 回・水柱を 85 回使い直した。足すと 0 回
 * （同時に見えるのは 24 と 71 まで。倍速では前の夜と同じくらい使い直す＝一番古い物から）
 */
export const RAID_BATTERY_MUZZLE_ADD = 4;
export const RAID_BATTERY_SPLASH_ADD = 12;
/** 水上機母艦 1,000 ポンド爆弾: 爆弾の柱と爆発の大きさの倍（基準の被害 100＝1 倍・150・200・250 → 1.15・1.3・1.45 倍） */
export const RAID_CAT_BOMB_REF_DAMAGE = 100;
export const RAID_CAT_BOMB_SIZE_PER = 0.3;
export function raidCatBombSize(damage: number): number {
  return damage > RAID_CAT_BOMB_REF_DAMAGE ? 1 + RAID_CAT_BOMB_SIZE_PER * (damage / RAID_CAT_BOMB_REF_DAMAGE - 1) : 1;
}
