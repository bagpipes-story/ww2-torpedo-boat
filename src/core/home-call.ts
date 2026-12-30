// 帰る段の合図（v0.13.20。純粋。tests/plate-place）: 「帰投せよ」が立った時に 6 秒、自艇から家の方へ青い山形を流す。その後は、家の向きから 60 度より外れたまま 10 秒進んだ時にだけ、もう一度 6 秒。
export const HOME_CALL = { showS: 6, driftDeg: 60, driftS: 10, fadeS: 0.5 } as const;

export class HomeCall {
  private was = false;
  private leftS = 0;
  private driftS = 0;
  private a = 0;

  /** 毎フレーム: 帰る段か・艇首と家の方位（度。家が NaN なら出さない）。戻りは濃さ 0〜1 */
  step(goHome: boolean, headingDeg: number, homeDeg: number, dt: number): number {
    const on = goHome && !Number.isNaN(homeDeg);
    if (on && !this.was) this.leftS = HOME_CALL.showS;
    this.was = on;
    if (!on) {
      this.leftS = 0;
      this.driftS = 0;
    } else {
      this.leftS = Math.max(0, this.leftS - dt);
      const off = Math.abs(((((homeDeg - headingDeg) % 360) + 540) % 360) - 180);
      this.driftS = off > HOME_CALL.driftDeg && this.leftS === 0 ? this.driftS + dt : 0;
      if (this.driftS >= HOME_CALL.driftS) {
        this.leftS = HOME_CALL.showS;
        this.driftS = 0;
      }
    }
    const to = this.leftS > 0 ? 1 : 0;
    const step = dt / HOME_CALL.fadeS;
    this.a = to === 1 ? Math.min(1, this.a + step) : Math.max(0, this.a - step);
    return this.a;
  }
}

/** 帰る段を始めてよいか: 同じ瞬間に起きた命中の印が立つのを待ち、大きい印（命中・撃沈）が消えてから。始まった後の印では引っ込めない（山形が流れ直さない） */
const AFTER_S = 0.2;
export class HomeGate {
  private on = false;
  private waitS = 0;

  /** want は「帰投せよ」が立っている・busy は大きい印が出ている */
  step(want: boolean, busy: boolean, dt: number): boolean {
    if (!want) {
      this.on = false;
      this.waitS = 0;
    } else if (!this.on) {
      this.waitS = busy ? 0 : this.waitS + dt;
      this.on = this.waitS >= AFTER_S;
    }
    return this.on;
  }
}
