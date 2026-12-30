// 帰る段の合図（v0.13.20。純粋。tests/home-call）: 「帰投せよ」が立った時に 6 秒、自艇から家の方へ青い山形を流す。その後は、家の向きから 60 度より外れたまま 10 秒進んだ時にだけ、もう一度 6 秒。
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
    this.a = to > this.a ? Math.min(1, this.a + step) : Math.max(0, this.a - step);
    return this.a;
  }
}
