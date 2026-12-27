// 煙幕の中の船体と印のまわりで、煙がほどけて薄くなる「すき間」の見せ方（systems/smoke-gaps・smoke-pen・smoke-pipeline）。見た目だけ＝隠れる規則（core/smoke の円）は変えない。何も import しない。
// わけ: 厚い煙の土手にしたら、中の自艇がまるで見えなくなった（v0.13.14 は薄い円なので見えた）。遊ぶ人にはいつも、自分の艇の場所と艇首の向きが見える。

/** 1 つの煙の玉が覚えるすき間の数（近い順） */
export const GAP_NEAR = 4;
/** 1 つの煙幕のまわりで覚えるすき間の数 */
export const GAP_MAX = 48;
/** すき間の広さ: 船体の外へ m（長さの向き・幅の向き）と、引いた画面での最小の px（どちらも、この線で煙が半分ほど戻る） */
export const GAP_OUT_M: readonly [number, number] = [15, 13];
export const GAP_OUT_PX = 11;
/** 艇は艇尾から煙を湧かせる＝すき間を艇首の側へ寄せる（船体の長さの割合） */
export const GAP_AHEAD = 0.1;
/** この長さ m からは艦: 船体の外への m と深さ（自分の艇ほどは開かない。v0.13.14 の、煙ごしに形の分かる見え方） */
export const GAP_SHIP_FROM_M = 90;
export const GAP_SHIP_OUT_M = 5;
export const GAP_SHIP_K = 0.87;
/** すき間の断面: 楕円の中の場所 d（d² で）[開き切る所, 煙が戻り切る所]・開き切った所に残る煙（玉 1 枚の濃さの割合。玉は 6〜8 枚重なる） */
export const GAP_D2: readonly [number, number] = [0.25, 3];
export const GAP_REST = 0.045;
/** 縁の崩し: 玉の明るい所ほど煙が残り、暗い所ほど早くほどける（丸い穴に見えない） */
export const GAP_RAGGED = 0.95;
/** すき間の形のゆがみ（長さと幅の割合）と、煙が艇のまわりをゆっくり渦巻く速さ（ラジアン/秒） */
export const GAP_SWIRL = 0.11;
export const GAP_SWIRL_PER_S = 0.45;
/** 救助の任務（us_07）の印のすき間の半径 m: 水路のブイ・機雷（警告の光の輪まで）・生存者の群 [横, 縦, 札の分の下への寄せ] と深さ（群は並んで浮く＝大きく開けると、煙幕がすき間だらけになる） */
export const GAP_BUOY_M = 19;
export const GAP_MINE_M = 26;
export const GAP_GROUP_M: readonly [number, number, number] = [23, 35, 16];
export const GAP_GROUP_K = 0.96;
