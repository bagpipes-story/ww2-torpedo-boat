// 煙幕の中の船体と印のまわりで、煙がほどけて薄くなる「すき間」の見せ方（systems/smoke-gaps・smoke-pen・smoke-pipeline）。見た目だけ＝隠れる規則（core/smoke の円）は変えない。何も import しない。
// 船体（自艇・隊の艇・僚艇・艦）は見え隠れする（v0.13.16 IP2。ユーザーの言葉「薄けりゃ見えるし、濃ければ見えないくらいの見え隠れの感覚がよい」）: 船体のまわりの煙を少しだけ薄くし、あとは煙の重なりに任せる＝縁や薄い所では透け、重なった所では隠れる。
// 印（水路のブイ・機雷・生存者の群）はすき間を開けて見せる＝危険と目標は煙で隠さない。
/** 1 つの煙の玉が覚えるすき間の数（近い順） */
export const GAP_NEAR = 4;
/** 1 つの煙幕のまわりで覚えるすき間の数 */
export const GAP_MAX = 48;
/** 船体のまわりの薄い所の広さ: 船体の外へ m（長さの向き・幅の向き）と深さ（1＝印と同じく開き切る。残る煙は玉 1 枚の濃さの 1 − 深さ × (1 − GAP_REST) 倍） */
export const HULL_OUT_M: readonly [number, number] = [2, 1];
export const HULL_K = 0.9;
/** 見え隠れ: 船体の上をゆっくり流れる濃い所の強さ（深さが半ばの所だけに効く＝開き切った印には、ほとんど効かない） */
export const HULL_PATCH = 0.75;
/** 引いた画面での、薄い所とすき間の広さの下限 px（印／船体） */
export const GAP_OUT_PX = 11;
export const HULL_OUT_PX = 2;
/** 印のすき間の広さの下限が効き始める m */
export const GAP_OUT_M = 13;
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
