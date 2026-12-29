// 1 コマに少しずつ進める仕事の道具（v0.13.17）: 絵を焼く仕事は Generator（1 回の next ＝ 数 ms より短い 1 切れ）で書き、呼ぶ側が時計を見て止める。どこで止めても同じ画素。何も import しない。
export type Steps<T = void> = Generator<void, T>;
/** 止まらずに最後まで */
export function drain<T>(g: Steps<T>): T {
  for (;;) {
    const r = g.next();
    if (r.done) return r.value;
  }
}
