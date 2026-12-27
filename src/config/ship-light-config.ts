// 艦と艇を照らす光の見せ方の定数（systems/ship-lights の光の枠と、systems/ship-light-shader の式が読む）。絵だけ＝世界は読まない・書かない。何も import しない。
// 決め: 白いストロボにしない（ユーザーの言葉「フラッシュのような白色や輝度は落ち着かせてください」）＝火の光は橙から赤へ冷えて消える。船体に足す光の合計に上限を置く＝敵の赤・味方の青が残る。

/** 1 フレームに GPU へ渡す光の数: 橙の光（爆発・砲口・火災）・冷たい光（探照灯・星弾・照明弾）・影も落とす光の数（橙の強い順。冷たい光は一番強い 1 つ） */
export const SHIP_LIGHT_WARM = 8;
export const SHIP_LIGHT_COOL = 4;
export const SHIP_LIGHT_MAX = SHIP_LIGHT_WARM + SHIP_LIGHT_COOL;
export const SHIP_LIGHT_SHADOWED = 3;
/** 数に入る境のなめらかさ: 次に強い光よりこの割合だけ強ければ全部の濃さ（同じ強さなら 0＝入れ替わる時にぱっと変わらない） */
export const SHIP_LIGHT_EASE = 0.12;

/** 火の光（systems/light-fx の枠）が船体を照らす時の見え方。枠の今の明るさ 0〜1 と半径は光の持ち主が決める（ともり方・薄れ・またたき・昼の弱めも） */
export interface HullLamp {
  /** 灯の高さ（単位） */
  readonly z: number;
  /** 船体へ届く半径: 枠の半径の倍と、下限 m（海より高い船体は、海の光より遠くでも照る） */
  readonly reach: number;
  readonly minM: number;
  /** 明るさ 1 の強さ */
  readonly gain: number;
  /** 始めの色 → 冷めた色（白くしない＝橙から赤へ） */
  readonly c0: readonly [number, number, number];
  readonly c1: readonly [number, number, number];
}
/** 光の種類（systems/light-slots の LIGHT_KIND の順: 大きい爆発・小さい爆発と命中・主砲の砲口・ほかの砲口・燃え続ける火・水の中の爆発〔船体は照らさない〕） */
export const HULL_LAMPS: readonly (HullLamp | null)[] = [
  { z: 34, reach: 4.4, minM: 500, gain: 19, c0: [1, 0.58, 0.24], c1: [0.95, 0.22, 0.06] },
  { z: 18, reach: 5, minM: 300, gain: 10, c0: [1, 0.62, 0.3], c1: [0.9, 0.26, 0.08] },
  { z: 14, reach: 3.4, minM: 500, gain: 11, c0: [1, 0.66, 0.34], c1: [0.95, 0.32, 0.1] },
  { z: 9, reach: 4, minM: 180, gain: 5.5, c0: [1, 0.68, 0.38], c1: [0.95, 0.38, 0.14] },
  { z: 24, reach: 1.6, minM: 300, gain: 7.5, c0: [1, 0.46, 0.16], c1: [1, 0.46, 0.16] },
  null,
];
/** 探照灯（筋に入った艇と艦を、灯の側から冷たい白で。灯のすぐ近く＝自分の船体は照らさない） */
export const SHIP_SEARCH_LIGHT = { z: 26, gain: 0.62, color: [0.86, 0.94, 1] as readonly [number, number, number], minM: 90 } as const;
/** 星弾と照明弾（高い所のやわらかい灯。真上から照らす） */
export const SHIP_FLARE_LIGHT = { z: 260, gain: 0.5, color: [0.94, 0.98, 0.9] as readonly [number, number, number] } as const;
/** 冷たい光を選ぶ重み: どの船体も照らしていない灯りの下限（一覧に無い停泊中の船も照らせる） */
export const SHIP_COOL_IDLE = 0.12;

/** 光の落ち方: 近い山の幅（m）・遠い裾の割合と幅（m。隣の艦まで届くが、長い艦の反対の端は暗い） */
export const LAMP_NEAR_M = 62;
export const LAMP_FAR: readonly [number, number] = [0.3, 700];
/** 船体に足す光の頭打ち（月の光の何倍まで）・濃い色の面も染める割合（青い艦も橙に）・全体の丸みの照り */
export const LAMP_CAP = 3.2;
export const LAMP_NEUTRAL = 0.42;
export const LAMP_FORM = 0.3;

/** 自動の切り下げ: 光の絵の艦が出ている間、1 コマの平均がこの ms を超えたままこの秒が過ぎたら、その回の遊びの間は焼いた 1 枚の絵へ（保存しない） */
export const STEP_DOWN_MS = 24;
export const STEP_DOWN_S = 3;
/** 艦の出ていない画面でも遅い端末（低電力モードの 30 コマなど）は、その速さ × この倍を境にする＝艦の絵のせいでない遅さでは切り下げない */
export const STEP_DOWN_IDLE = 1.35;
