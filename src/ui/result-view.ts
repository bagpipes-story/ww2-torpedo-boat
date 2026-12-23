// Result の画面の組み（v0.13.6）: 文書（ui/result-view-data）から一枚絵・表の面・得点の帯・戦闘記録を作り、現れ方の時計を進める。tween は使わない（飛ばすのは終わりの姿を 1 回書くだけ）。
// 現れ終わった後の毎フレームは一枚絵の 2 つの Image の位置だけ。戦闘記録の字は現れ終わった次のコマに作る。
import type Phaser from 'phaser';
import { revealPlan, easeSine, seg, type RevealPlan } from '../core/result-reveal';
import { ResultFront } from './result-front';
import { ResultHero } from './result-hero';
import { resultMeasure } from './result-kit';
import { ResultLogView } from './result-log';
import { ResultStrip } from './result-strip';
import type { ResultDoc } from './result-view-data';

/** 1 コマで進める時計の上限（初めのコマは長い） */
const DT_MAX_MS = 100;

export class ResultView {
  private readonly plan: RevealPlan;
  private readonly hero: ResultHero;
  private readonly front: ResultFront;
  private readonly strip: ResultStrip;
  private readonly measure: ReturnType<typeof resultMeasure>;
  private log: ResultLogView | null = null;
  /** 現れ方の時計 ms（∞ = 終わった） */
  private t = 0;
  private open = false;

  constructor(private readonly scene: Phaser.Scene, missionId: string, private readonly doc: ResultDoc, bellGapMs: number) {
    this.plan = revealPlan({ achieved: doc.achieved, returned: doc.returned, values: doc.points.map((p) => p.value), reward: doc.reward !== '', bellGapMs });
    this.hero = new ResultHero(scene, missionId, doc.scene, doc.sceneOpts, doc.achieved);
    this.measure = resultMeasure(scene);
    this.front = new ResultFront(scene, doc, this.plan, this.measure.m);
    this.strip = new ResultStrip(scene, doc, this.plan, this.measure.m);
    this.apply(0);
  }

  /** 現れ始めてからの ms（ボタンの濃さと、早い押しを受けない判定） */
  get time(): number {
    return this.t;
  }
  get logOpen(): boolean {
    return this.open;
  }

  update(dtMs: number): void {
    if (this.t < Infinity) {
      this.t += Math.min(dtMs, DT_MAX_MS);
      if (this.t >= this.plan.done) this.t = Infinity;
      this.apply(this.t);
    } else if (this.log === null) this.buildLog();
    this.hero.update(dtMs, easeSine(seg(this.t, 0, this.plan.curtain)), easeSine(seg(this.t, this.plan.glow0, this.plan.glowMs)));
  }

  /** 残りを飛ばして終わりの姿に（合計は正しい数・音なし） */
  finish(): void {
    if (this.t === Infinity) return;
    this.t = Infinity;
    this.apply(Infinity);
  }

  /** 戦闘記録を開く・閉じる（戻りは開いたか） */
  toggleLog(): boolean {
    this.finish();
    this.buildLog();
    this.open = !this.open;
    this.log!.setVisible(this.open);
    if (this.open) {
      this.front.hide();
      this.strip.hide();
    } else {
      this.front.show();
      this.strip.apply(Infinity);
    }
    return this.open;
  }

  /** 絵も戦闘記録も作り切る（画面写しの道具だけ） */
  complete(): void {
    this.finish();
    this.hero.finish();
    this.hero.update(0, 1, 1);
    this.buildLog();
  }

  /** シーンを出る時（測りに使う画面外の字は display list に無いので自分で消す） */
  destroy(): void {
    if (this.log === null) this.measure.destroy();
  }

  private buildLog(): void {
    if (this.log !== null) return;
    this.log = new ResultLogView(this.scene, this.doc, this.measure.m);
    this.measure.destroy();
  }

  private apply(t: number): void {
    this.front.apply(t);
    this.strip.apply(t);
  }
}
