// 戦闘の絵の重さの段（絵だけ）: 0＝全部・1＝塗る画素を減らし、細かい演出も減らす・2＝さらに艦を焼いた 1 枚の絵に、灯りの海を平らな光に。戦闘の間の 1 コマの本当の間が GFX_SLOW_MS より遅いまま GFX_SLOW_S 秒続いたら、わけを確かめてから 1 段下げる
// （下げて速くなった段は、その回の遊びの間は戻さない・保存しない＝次に開いた時はまた全部から）。始まりの GFX_WARM_S 秒・一時停止・命中スロー・裏へ回った間は数えない。
// 絵のせいでない遅さ（低電力モードの 30 コマなど）では下げない: ① 戦闘の無い画面でも同じだけ遅い ② 1 コマの仕事（描き終わるまで待って測る。systems/gfx-watch）が GFX_FREE_MS に収まっている＝間が空いているのは画面の側の決まり。
// 仕事が重ければ下げてみて（1 コマの間は画面の刻みに丸まる＝重い端末もぴったり 33.3 ms で並ぶので、揃っているかどうかでは見分けない）、段 2 まで下げても 30 コマのまま 1 割も速くならなければ元の段へ戻す（その遅さが、この端末のふつう）。30 コマより遅いなら画面の側の決まりではない＝下げたまま。
// 戻すのは 1 つの戦闘で 1 回だけ＝絵が行ったり来たりしない（戻した後にもっと遅くなれば、また下げて、もう戻さない）。
// 替わる時は GFX_FADE_S 秒で溶け合う（detail・plain）。段の中身を決めるのは読む側（塗る画素＝gfx-watch・航跡＝hull-water-trail・煙幕＝smoke-screen・煙＝fire-view・艦の光＝ship-lights と ship-light-pipeline・灯りの海＝sea-pipeline）。Phaser に依らない。
import { GFX_CAP_MS, GFX_FADE_S, GFX_FREE_MS, GFX_GAIN, GFX_IDLE_MUL, GFX_SETTLE_S, GFX_SHARES, GFX_SLOW_MS, GFX_SLOW_S, GFX_TRY_S, GFX_WARM_S, GFX_WORK_FRAMES } from '../config/ship-light-config';

const towards = (v: number, to: number, step: number): number => (v < to ? Math.min(to, v + step) : Math.max(to, v - step));
/** 測り始めの 2 コマは、前のコマの描き残しを待つ分が混じる */
const WORK_SKIP = 2;
/** 60 コマの端末で 1 コマ落ちたと見る間 ms */
const LATE_MS = 21;

export class GfxLevel {
  level = 0;
  /** 細かい演出の濃さ（段 1 から 0 へ）・簡単な絵の割合（段 2 で 1 へ） */
  detail = 1;
  plain = 0;
  /** 艦の光の描画が作れない端末（艦はいつも焼いた 1 枚の絵） */
  broken = false;
  private forced = false;
  private battle = false;
  /** 絵のせいでない 1 コマの ms・戦闘の 1 コマの ms（均した値）・戦闘に入ってからか段を替えてからの秒・数え始めるまでの秒・遅いまま続いた秒 */
  private idle = 0;
  private lit = 0;
  private t = 0;
  private wait = GFX_WARM_S;
  private slow = 0;
  /** 1 コマの仕事の ms を測っているコマの数（−1＝測っていない）と、測り始めてからの秒 */
  private asked = -1;
  private askS = 0;
  private readonly works = new Float64Array(GFX_WORK_FRAMES);
  /** 下げてみている間: 下げる前の 1 コマの ms（0＝試していない）と段。back＝この戦闘で 1 回戻した */
  private before = 0;
  private from = 0;
  private back = false;

  /** 艦を焼いた 1 枚の絵だけで描くか */
  get flat(): boolean {
    return this.broken || this.plain >= 1;
  }

  /** 塗る画素の辺の割合（戦闘の間だけ） */
  get share(): number {
    return this.battle ? GFX_SHARES[this.level]! : 1;
  }

  /** 1 コマの仕事の ms を測ってほしい（測ったら work へ） */
  get asks(): boolean {
    return this.asked >= 0;
  }

  /** このコマの本当の間 deltaMs は、この端末のふつうより遅れているか（任務の中で絵を焼く仕事が譲る。assets/mission-art） */
  late(deltaMs: number): boolean {
    return deltaMs > Math.max(LATE_MS, this.idle * GFX_IDLE_MUL);
  }

  /** 段を決めて自動の切り下げを止める（?debug&gfx=0|1|2） */
  force(level: number): void {
    this.forced = true;
    this.level = Math.max(0, Math.min(2, Math.floor(level)));
    this.settle();
  }

  /** 戦闘の世界を作った・捨てた */
  setBattle(on: boolean): void {
    if (!on && this.before > 0) this.level = this.from; // 試している途中で終わった＝効いたか分からない
    this.battle = on;
    this.before = 0;
    this.back = false;
    this.settle(); // 前の戦闘の溶け合いの途中を持ち越さない
    this.restart(GFX_WARM_S);
  }

  /** 見た目を今の段にそろえる（溶け合わずに） */
  private settle(): void {
    this.detail = this.level >= 1 ? 0 : 1;
    this.plain = this.level >= 2 ? 1 : 0;
  }

  private restart(waitS: number): void {
    this.t = 0;
    this.wait = waitS;
    this.lit = 0;
    this.slow = 0;
    this.asked = -1;
  }

  /** 戦闘の無い画面の 1 コマ（deltaMs は本当の間）。速い方へはすぐ・遅い方へはゆっくり寄せる（絵を作っている間のたまの長いコマを、端末の速さと思わない） */
  rest(deltaMs: number): void {
    if (this.battle || !(deltaMs > 0) || deltaMs > 250) return;
    this.idle = this.idle === 0 ? deltaMs : this.idle + (deltaMs - this.idle) * (deltaMs < this.idle ? 0.3 : 0.02);
  }

  /** 戦闘の 1 コマ（deltaMs は本当の間・hold は命中スローの間） */
  frame(deltaMs: number, hold = false): void {
    if (!(deltaMs > 0)) return;
    if (deltaMs > 250) return this.restart(this.before > 0 ? GFX_SETTLE_S : GFX_WARM_S); // 裏へ回った・読み込みの 1 コマ
    const dt = deltaMs / 1000;
    this.detail = towards(this.detail, this.level >= 1 ? 0 : 1, dt / GFX_FADE_S);
    this.plain = towards(this.plain, this.level >= 2 ? 1 : 0, dt / GFX_FADE_S);
    this.t += dt;
    if (this.forced || this.t < this.wait) return;
    this.lit = this.lit === 0 ? deltaMs : this.lit + (deltaMs - this.lit) * 0.05;
    if (this.lit < this.idle) this.idle = this.lit; // 本当はもっと速い（低電力モードを切った）
    if (hold) return;
    if (this.lit <= Math.max(GFX_SLOW_MS, this.idle * GFX_IDLE_MUL)) {
      this.slow = 0;
      this.asked = -1;
      if (this.t > this.wait + GFX_TRY_S) this.before = 0; // 今の段で足りている
      return;
    }
    if (this.level === 2 && this.before === 0) return; // もう下げる段が無い
    if (this.asked >= 0) {
      this.askS += dt;
      if (this.askS > 1) this.judge(NaN); // 測れない端末
      return;
    }
    this.slow += dt;
    if (this.slow <= (this.before > 0 ? GFX_TRY_S : GFX_SLOW_S)) return;
    this.asked = 0;
    this.askS = 0;
  }

  /** 1 コマの仕事（世界を進めてから描き終わるまで）の ms。GFX_WORK_FRAMES コマそろったら決める */
  work(ms: number): void {
    if (this.asked < 0) return;
    this.works[this.asked++] = ms;
    if (this.asked < this.works.length) return;
    const w = this.works.subarray(WORK_SKIP).sort(); // 数秒に 1 回だけ
    this.judge(w[w.length >> 1]!);
  }

  /** 遅いまま続いた: 仕事 work ms（NaN＝測れない）で、わけを決める */
  private judge(work: number): void {
    const trying = this.before > 0;
    if (work < GFX_FREE_MS) this.capped(); // ② 仕事は 1/60 秒に収まっている
    else if (this.level < 2) {
      if (!trying) {
        this.before = this.lit;
        this.from = this.level;
      }
      this.level++;
    } else if (this.lit <= GFX_CAP_MS && this.lit > this.before * (1 - GFX_GAIN)) this.capped(); // 下げても 30 コマのまま
    else this.before = 0; // まだ遅いが、絵の重さのせい（間の前後は戦闘の忙しさでも変わる＝速くなったかだけでは決めない）
    this.restart(GFX_SETTLE_S); // 今の段の速さを、また始めから測る
  }

  /** この遅さは絵のせいでない: 今の間をふつうとみなし、試していた段は元へ戻す（1 つの戦闘で 1 回） */
  private capped(): void {
    this.idle = this.lit;
    if (this.before > 0 && !this.back) {
      this.level = this.from;
      this.back = true;
    }
    this.before = 0;
  }
}
/** ゲームに 1 つ */
export const gfxLevel = new GfxLevel();
