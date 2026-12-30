// 命令の板の一生（v0.13.20。純粋。tests/plate-life）: 今 言われている命令（ui/line-desk の答え）→ 板に出ている物。確保しない。
// - 出たら 1.2 秒は消えない。替えてよいのは、赤い命令（次の数秒で痛む）・もっと低い速さ・別のする事（「今すぐ止まれ！」→「全速で走り 投下で転舵」＝前の命令はもう逆の事を言っている）だけ。別の命令は「できた」ではない＝静かな姿を挟まない。
// - できたら（言われた方へ向けた・琥珀の命令がもう言われていない）すぐ静かな姿（calm）になり、0.5 秒で去る。向けた命令は上の 1 行へ移り（moved）、大きく外れたらまた赤で出る。
// - 速さの限りが 2 つ（浅瀬 15 kt と機 18 kt など）が入れ替わる間は、低い方を出し続ける（数が読むうちに替わらない）。高い方は上の 1 行が言う（other）。
//   守るまで出す限り（浅瀬＝座礁は任務の終わり）は、ほかの知らせが行を取っている間も、超えていれば出し続ける。
// - 守れた速さをすぐ（3 秒の内に）また破ったら、次は 1 秒続けて守るまで静まらない（限りのすぐ上と下を針が揺れても、板が点いたり消えたりしない）。
export const PLATE_LIFE = { minS: 1.2, calmS: 0.5, slowKeepS: 2.5, sureS: 1, soonS: 3 } as const;

/** 今 言われている命令（act が '' なら無し）。shape は数字を除いた文の鍵・kt は速さの限り（速さの命令でなければ NaN）・holdS は板に出しておく秒 */
export interface PlateWant { act: string; why: string; red: boolean; holdS: number; shape: string; kt: number }

export class PlateLife {
  /** 板に出す文（'' は出さない） */
  act = '';
  why = '';
  red = false;
  /** できた・もう言われていない: 静かな姿 */
  calm = false;
  /** 言われ続けているが、板は言い終えた（上の 1 行が言う） */
  moved = false;
  /** 板は前の低い速さのまま。今の命令は上の 1 行が言う */
  other = false;
  private shape = '';
  private kt = NaN;
  /** 守るまで出す命令か */
  private firm = false;
  private ageS = 0;
  private calmS = 0;
  private awayS = 0;
  /** 静まるまでに、続けて守る秒・最後に静まった速さの限りと、それからの秒 */
  private sureS = 0;
  private lastKt = NaN;
  private lastS = 0;

  /** 毎フレーム（実秒）。obeyed は言われた方位へ向けた（ui/turn-cue）・overKt は今まさに超えている速さの限り（無ければ NaN） */
  step(w: PlateWant, obeyed: boolean, overKt: number, dt: number): void {
    this.ageS += dt;
    this.lastS += dt;
    this.calmS = this.calm ? this.calmS + dt : 0;
    this.other = false;
    // 同じ文でも、限りの速さか「守るまで出す」が違えば別の命令（暴風の 18 kt を言い終えた後の、浅瀬の 12 kt も板に出る）
    if (w.act !== '' && w.shape === this.shape && w.red === this.red && Object.is(w.kt, this.kt) && (w.holdS === Infinity) === this.firm) return this.same(w, obeyed);
    if (this.act !== '' && this.stays(w, overKt, dt)) return;
    this.awayS = 0;
    if (w.act === '') {
      this.act = this.why = this.shape = '';
      this.calm = this.moved = false;
      this.kt = NaN;
    } else this.begin(w);
  }

  private begin(w: PlateWant): void {
    this.act = w.act;
    this.why = w.why;
    this.red = w.red;
    this.shape = w.shape;
    this.kt = w.kt;
    this.firm = w.holdS === Infinity;
    this.ageS = this.calmS = this.awayS = 0;
    this.calm = this.moved = false;
    this.wobble(w.kt);
  }

  /** 速さの命令がまた出た: 守れてからまだ間も無ければ、次に静まるのは慎重に */
  private wobble(kt: number): void {
    this.sureS = kt === this.lastKt && this.lastS < PLATE_LIFE.soonS ? PLATE_LIFE.sureS : 0;
  }

  /** 同じ命令が続いている（数字だけの違いは書き替える） */
  private same(w: PlateWant, obeyed: boolean): void {
    this.awayS = 0;
    if (!obeyed && this.calm) {
      if (this.moved) return this.begin(w); // 大きく外れた: もう一度
      this.calm = false;
      this.wobble(w.kt);
    } else if (obeyed) this.calm = true;
    const { minS, calmS } = PLATE_LIFE;
    if (this.calm ? this.calmS >= calmS && this.ageS >= minS : this.ageS > w.holdS) this.moved = true;
    this.act = this.moved ? '' : w.act;
    this.why = this.moved ? '' : w.why;
  }

  /** 別の命令か、もう無い: 今の板がまだ譲らないか */
  private stays(w: PlateWant, overKt: number, dt: number): boolean {
    if (w.red) return false;
    const { minS, calmS, slowKeepS } = PLATE_LIFE;
    this.awayS += dt;
    const still = this.firm && this.kt === overKt;
    if (w.act !== '' && !Number.isNaN(this.kt) && !Number.isNaN(w.kt)) {
      if (w.kt < this.kt) return false;
      this.calm = false;
      this.other = (still || this.awayS < slowKeepS) && w.kt > this.kt;
      return this.other || this.ageS < minS;
    }
    if (still) {
      this.calm = false;
      return true;
    }
    if (w.act !== '') return false;
    if (this.awayS < this.sureS) {
      this.calm = false;
      return true;
    }
    this.calm = true;
    this.lastKt = this.kt;
    this.lastS = 0;
    return this.ageS < minS || (!this.red && this.calmS < calmS); // 琥珀（減速・止まれ・識別）は「できた」を半秒見せる。赤（爆弾・航過）は過ぎたらすぐ去る
  }
}
