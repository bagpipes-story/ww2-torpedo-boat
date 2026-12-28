// 船体 1 隻と水: 船体の中心が通った道の点の輪（位置・横の向き・通った距離・艇尾が通った時刻・泡の強さ）と、今の姿（位置・向き・曲がり具合・強さ）。systems/wake-fx が毎フレーム進め、systems/hull-water-draw が読んで描く。
// 道は艇尾でなく中心で覚える: 長い艦が舵を切ると艇尾は横へ大きく振れる（時間を縮めた海では数秒で 200 m）＝艇尾の跡を結ぶと航跡が鋭く折れて重なった。中心の道はなめらかで、泡は艇尾がその点に来た時に生まれる。
// §7: 確保は constructor だけ。
import type { HullWaterArt } from '../config/hull-water-config';

/** 点 1 つの値の数: x・y・横の向き nx・ny・通った距離 s・艇尾が通った時刻 t・強さ k・つながり（0＝前の点とつながない） */
export const TRAIL_COLS = 8;
const DEG = Math.PI / 180;
/** 一度にこの間隔の倍より遠くへ動いたら尾をつながない（やり直し・座席の切り替え） */
const JUMP = 7;
/** 点を 1 つ置くたびに、新しい方からこの数の点を前後の中ほどへ寄せる割合（曲がりの角を丸める） */
const RELAX_N = 10;
const RELAX = 0.25;
/** 沈み始めた船体の艦首の波が消える速さ（1 秒に減る強さ） */
const SINK_CALM = 1.7;

export class HullWater {
  readonly pts: Float32Array;
  readonly cap: number;
  /** 新しい点の番・ある点の数・新しい方から数えて、まだ艇尾が来ていない（船体の下の）点の数 */
  head = 0;
  count = 0;
  ahead = 0;
  // 今の姿
  x = 0;
  y = 0;
  /** 前の向き（単位）と右の向き */
  fx = 0;
  fy = -1;
  s = 0;
  k = 0;
  alpha = 0;
  /** 曲がり具合 −1〜1（右へ曲がるほど +。なめらかに追う） */
  turn = 0;
  /** 道の曲がり（1/m。右へ曲がれば正。なめらかに追う）: 飛沫の幕が艇の後ろで通った道に沿って曲がる */
  bend = 0;
  private hd = NaN;
  private lastS = 0;
  /** 今の船体と覚えた一番新しい点がつながっていない（跳んだ・隠れていた。次の点を置くまで） */
  broken = true;

  constructor(readonly art: HullWaterArt, readonly len: number, readonly beam: number, readonly profile: Float32Array, /** 泡の模様のずれ（船ごとに違う） */ readonly seed: number) {
    this.cap = art.cap + Math.ceil(len / 2 / art.spacingM) + 2; // 船体の下の分を足す
    this.pts = new Float32Array(this.cap * TRAIL_COLS);
  }

  /** 新しい方から j 番の点の置き場 */
  at(j: number): number {
    return ((this.head - 1 - j + this.cap * 2) % this.cap) * TRAIL_COLS;
  }

  follow(st: { readonly x: number; readonly y: number; readonly headingDeg: number; readonly speedMps: number }, k: number, alpha: number, now: number, dt: number, dead = false): void {
    const a = st.headingDeg * DEG;
    const nx = st.x;
    const ny = st.y;
    const step = Number.isNaN(this.hd) ? 0 : Math.hypot(nx - this.x, ny - this.y);
    if (dt > 0 && !Number.isNaN(this.hd)) {
      const dh = ((((st.headingDeg - this.hd) % 360) + 540) % 360) - 180;
      const want = Math.max(-1, Math.min(1, dh / dt / 90)); // 実秒 90 度/秒で 1（時間の圧縮 ×5 の後の旋回）
      this.turn += (want - this.turn) * Math.min(1, dt * 5);
      const c = step > 0.05 ? Math.max(-0.5, Math.min(0.5, (dh * DEG * this.beam) / step)) / this.beam : 0; // 船幅の 2 倍より小さい円にはしない
      this.bend += (c - this.bend) * Math.min(1, dt * 5);
      if (!dead) this.k += (k - this.k) * Math.min(1, dt * 2.6); // 泡は速さに少し遅れて立つ・消える
    } else if (Number.isNaN(this.hd)) this.k = k;
    this.hd = st.headingDeg;
    this.x = nx;
    this.y = ny;
    this.fx = Math.sin(a);
    this.fy = -Math.cos(a);
    this.alpha = alpha;
    if (dead) {
      this.k = alpha > 0 ? Math.max(0, this.k - dt * SINK_CALM) : 0; // 沈み始めた: 新しい泡は無し。艦首の波は行き足と一緒に消える（1 コマで消すと、船体の光まで跳んで見えた）。残した航跡は年を取って薄れる
      return;
    }
    if (alpha <= 0) {
      this.count = 0;
      this.ahead = 0;
      this.broken = true;
      return;
    }
    if (step > this.art.spacingM * JUMP) {
      this.broken = true;
      this.ahead = 0;
      this.lastS = this.s;
      return;
    }
    this.s += step;
    const p = this.pts;
    while (this.ahead > 0 && p[this.at(this.ahead - 1) + 4]! <= this.s - this.len / 2) { // 艇尾が来た: ここから泡
      this.ahead--;
      const i = this.at(this.ahead);
      p[i + 5] = now;
      p[i + 6] = this.k;
    }
    if (this.s - this.lastS < this.art.spacingM) return;
    this.lastS = this.s;
    const i = this.head * TRAIL_COLS;
    p[i] = nx;
    p[i + 1] = ny;
    p[i + 2] = -this.fy;
    p[i + 3] = this.fx;
    p[i + 4] = this.s;
    p[i + 5] = now;
    p[i + 6] = this.k;
    p[i + 7] = this.broken ? 0 : 1;
    this.broken = false;
    this.head = (this.head + 1) % this.cap;
    if (this.count < this.cap) this.count++;
    this.ahead = Math.min(this.ahead + 1, this.count);
    this.relax();
  }

  /** 角をならす: 点を前後の中ほどへ寄せ、横の向きも前後の点から引き直す */
  private relax(): void {
    const p = this.pts;
    const n = Math.min(RELAX_N, this.count - 2);
    for (let j = 1; j <= n; j++) {
      const a = this.at(j - 1); // 新しい側
      const i = this.at(j);
      const b = this.at(j + 1); // 古い側
      if (p[a + 7] === 0 || p[i + 7] === 0) break; // つながっていない所の先は触らない
      p[i] = p[i]! + RELAX * ((p[a]! + p[b]!) / 2 - p[i]!);
      p[i + 1] = p[i + 1]! + RELAX * ((p[a + 1]! + p[b + 1]!) / 2 - p[i + 1]!);
      const tx = p[a]! - p[b]!;
      const ty = p[a + 1]! - p[b + 1]!;
      const L = Math.hypot(tx, ty);
      if (L < 0.01) continue;
      p[i + 2] = -ty / L;
      p[i + 3] = tx / L;
    }
  }
}
