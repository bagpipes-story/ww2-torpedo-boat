// 自艇の航跡の覚え（v0.13.12。一時停止の海図の点線）: 前の点から stepM 進むごとに 1 点。満ちたら 1 つおきに詰めて間を倍にする（長い任務でも決まった数で全部の道が残る）。
// 飛んだ時（空襲下の退避の［切替］＝別の隊長艇へ乗り換え）は、その点から始め直す。固定長（作る時だけ確保・毎フレームは確保しない＝§7）。読むだけで世界は変えない。
export class TrackLog {
  /** x, y の順（count 点） */
  readonly xy: Float32Array;
  count = 0;
  private step2: number;

  constructor(private readonly capacity: number, stepM: number, private readonly jumpM: number) {
    this.xy = new Float32Array(capacity * 2);
    this.step2 = stepM * stepM;
  }

  push(x: number, y: number): void {
    if (Number.isNaN(x) || Number.isNaN(y)) return;
    const a = this.xy;
    if (this.count > 0) {
      const dx = x - a[this.count * 2 - 2]!;
      const dy = y - a[this.count * 2 - 1]!;
      const d2 = dx * dx + dy * dy;
      if (d2 < this.step2) return;
      if (d2 > this.step2 * 9 && d2 > this.jumpM * this.jumpM) this.count = 0;
    }
    if (this.count === this.capacity) {
      const n = this.capacity >> 1;
      for (let i = 1; i < n; i++) {
        a[i * 2] = a[i * 4]!;
        a[i * 2 + 1] = a[i * 4 + 1]!;
      }
      this.count = n;
      this.step2 *= 4;
    }
    a[this.count * 2] = x;
    a[this.count * 2 + 1] = y;
    this.count++;
  }
}
