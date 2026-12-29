// 「暗い岸を背に」の合図（v0.8.1 IP1 の実機のユーザー「暗い岸という視覚的表現がマップになく…」。us_06）の見せ方の定数。v0.13.17 で林に覆われた黒い尾根の影に描き直した（前は波線の帯を上に重ねていた）。
// ゲームの強さの値ではない（背に岸の規則は data の shore_backdrop）。何も import しない。
/** 黒い尾根の帯の、岸の際から奥への m [暗くなり始め, 暗い, 明るくなり始め, 元の明るさ]（前の絵と同じほどの奥行き。奥の端は長くぼけて、線にならない。陸の名の字に掛けない） */
export const DARK_SHORE_M: readonly [number, number, number, number] = [16, 32, 156, 246];
/** 帯の中の明るさ（1 が元の林）と、尾根の海の側の斜面の月の明るさ・背の陸の側へ落ちる陰の暗さ */
export const DARK_SHORE_LIGHT = 0.15;
export const DARK_SHORE_RIM = 0.66;
export const DARK_SHORE_SHADE = 0.04;
/** 斜面の明るさが背へ上る幅 m・背の後ろの陰の幅 m */
export const DARK_SHORE_FLANK_M = 24;
export const DARK_SHORE_LEE_M = 46;
/** 帯のすぐ後ろの林の明るさ（黒い帯を浮き立たせる。絵に焼き込むので、朝も不自然でない強さ） */
export const DARK_SHORE_BACK = 1.22;
/** 尾根の背の、岸の際から奥への m と、背の線の揺れ m [大きい波, 小さい波]・波の長さ m・尾根が続く長さの目安 m */
export const DARK_SHORE_RIDGES: readonly number[] = [62, 104, 166];
export const DARK_SHORE_WAVE: readonly [number, number] = [70, 24];
export const DARK_SHORE_WAVE_M: readonly [number, number] = [310, 88];
export const DARK_SHORE_RUN_M = 260;
/** 影の色・深さ（陸の絵の上・寄せ波と灯りの下）・夜明けの進み [薄れ始め, 消える] */
export const DARK_SHORE_RGB: readonly [number, number, number] = [2, 5, 9];
export const DARK_SHORE_DEPTH = 0.92;
export const DARK_SHORE_DAWN: readonly [number, number] = [0.2, 0.85];
