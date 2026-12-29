// 岸の陰の絵の見せ方の定数（v0.8.1 IP1。us_06。実機 1 回目のユーザー「暗い岸という視覚的表現がマップになく…」。assets/backdrop-art と systems/backdrop-fx が読む）。
// ゲームの強さの値ではない（背に岸の係数・距離は data/missions_seed.json の shore_backdrop。絵は判定に従うだけ＝core/backdrop-zone）。CLAUDE.md §2「アート」の作法。何も import しない。
// 絵の鍵は config/game-config の TEXTURE_KEYS に入れない（v0.7.0 からの棚卸し＝tests/art-inventory を変えない。radar-art-config と同じ置き場）。背に岸の無い任務は作らない。
// 陸の側の黒い尾根は v0.13.17 から陸の絵の中（config/land-dark-shore-config）。

/**
 * 岸の陰の海（止まった艦ごと。背に岸が効く自艇の位置の集合＝core/backdrop-zone を格子で塗る）: 格子の 1 辺 m（艇の長さ約 25 m の半分より小さく、テクスチャは横 750 px 以下）・
 * 色・α（一様。IP1 の絵の選び＝案 A: 岸へ近いほど濃くする案 B は艦のそばで薄くて境が読めなかった）・縁の α と幅（升の数。陰の外の升からこの数の内で縁の α へ寄せる＝
 * 判定が変わる線が見える）・境の升の滑らかさ（升の中の SUB × SUB 点で割合を見る＝縁がぎざぎざにならない）
 */
export const BACKDROP_ZONE_GRID_M = 8;
export const BACKDROP_ZONE_COLOR = 0x000308;
export const BACKDROP_ZONE_ALPHA = 0.4;
export const BACKDROP_ZONE_EDGE_ALPHA = 0.75;
export const BACKDROP_ZONE_EDGE_CELLS = 3;
export const BACKDROP_ZONE_EDGE_SUB = 4;
/** 岸の線の先（描いた波打ち際が奥まった所の海）へ、岸の線の行をそのまま続ける m。陸の絵の下 */
export const BACKDROP_ZONE_SHORE_M = 40;
/** 深さ（海の面と格子・きらめき 0.2 の上・帰投の輪と浅瀬 1・光 2・航跡 4・輝点 5・魚雷 8・艦 9・字の下）と、見せる艦が替わる時の α の薄れの ms（見た目の時計） */
export const BACKDROP_ZONE_DEPTH = 0.3;
export const BACKDROP_ZONE_FADE_MS = 400;
/** 艦を「知った」とみなすレーダーの輝点までの m（輝点は 50 m の格子に丸めて置く＝艦から 71 m の内。余裕を見て 100 m） */
export const BACKDROP_ZONE_RADAR_NEAR_M = 100;
/** 岸の陰の海の絵の鍵の頭（隊の艦の添字を足す。任務ごとに描き、世界の破棄で消す＝艦の位置は夜ごとに揺れる） */
export const BACKDROP_ZONE_TEX_PREFIX = 'tex-backdrop-zone-';
