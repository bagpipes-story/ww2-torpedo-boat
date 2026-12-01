// 中破の煙（v0.9.1 IP2。実機 2 回目のユーザーの要望「HPが半分になった段階で煙を上げる」）の点と、絵だけの揺れの式。Phaser 非依存・確保しない・乱数を引かない
// （世界の乱数の系列にも Math.random にも触らない＝世界は 1 ビットも変わらない。揺れは決まった整数の hash）。
// 中破: 沈む本数が 2 以上の艦で、命中が沈む本数の半分以上（駆逐艦 2 本中 1・重巡 3 本中 2・戦艦 6 本中 3）。1 本で沈む艦（輸送船の魚雷）は魚雷では中破にならない。
// 輸送船は 37mm・40mm の炎上（core/transport-gunfire の burning＝溜まりが沈む溜まりの半分）が中破。

/** 魚雷の命中で中破か（沈む本数 2 以上・命中が半分以上） */
export function torpedoHalfDamaged(hitsTaken: number, hitsToSink: number): boolean {
  return hitsToSink >= 2 && hitsTaken * 2 >= hitsToSink;
}

/** 絵だけの揺れ: 整数 n → [0, 1)（決まった hash。同じ n なら同じ値） */
export function smokeHash01(n: number): number {
  let x = (n ^ 61) ^ (n >>> 16);
  x = Math.imul(x, 9);
  x ^= x >>> 4;
  x = Math.imul(x, 0x27d4eb2d);
  x ^= x >>> 15;
  return (x >>> 0) / 4294967296;
}

/** 寿命の割合 u（0〜1）での玉の半径 m（r0 から r1 へ、初めに速く膨らむ） */
export function damageSmokeRadiusM(u: number, r0: number, r1: number): number {
  return r0 + (r1 - r0) * Math.sqrt(u < 0 ? 0 : u > 1 ? 1 : u);
}

/** 寿命の割合 u での α（fadeIn までに上がり、後は (1 − u) で下がる。hiddenS 秒見えない持ち主の玉は hideS で消える） */
export function damageSmokeAlpha(u: number, maxAlpha: number, fadeIn: number, hiddenS: number, hideS: number): number {
  if (u >= 1) return 0;
  const a = maxAlpha * Math.min(1, u / fadeIn) * (1 - u);
  return hiddenS <= 0 ? a : a * Math.max(0, 1 - hiddenS / hideS);
}
