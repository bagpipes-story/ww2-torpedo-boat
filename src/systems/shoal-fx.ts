// 礁と浅瀬の絵の持ち主（v0.13.2。config/shoal-art-config・assets/shoal-art）: 底の絵は海の面の下（波・格子の線・月のきらめきが上を流れる）、寄せ波は海の面の上でゆっくり寄せて引く。
// 浅瀬のある任務だけ world-art が作る（無い任務は null）。座礁の範囲（core/shallows の長方形）は読むだけ。岸の陸と名の字は entities/shallows のまま。
// §7: 確保は constructor だけ。毎フレームは寄せ波の α だけ、夜明けの段が変わった時だけ色を掛け直す。
import type Phaser from 'phaser';
import { ensureShoalTextures, type ShoalSource } from '../assets/shoal-art';
import { SEA_LIGHT_STEPS } from '../config/dawn-config';
import type { MoonPhase } from '../core/visibility';
import { SHOAL_ART_PX_PER_M, SHOAL_BED_DEPTH, SHOAL_DAY_TINT, SHOAL_FOAM_ALPHA, SHOAL_FOAM_DEPTH, SHOAL_FOAM_EBB, SHOAL_FOAM_PERIOD_S, SHOAL_FOAM_WHITEN, SHOAL_TINT } from '../config/shoal-art-config';
import { mixRgb } from '../assets/sea-shape';

export interface ShoalMissionView extends ShoalSource {
  readonly moon: MoonPhase;
}

export class ShoalFx {
  private readonly beds: Phaser.GameObjects.Image[] = [];
  private readonly foams: Phaser.GameObjects.Image[] = [];
  /** 絵ごとの昼の色と夜の色（昼から始まる任務は夜も昼の色） */
  private readonly day: number[] = [];
  private readonly night: number[] = [];
  private readonly moon: MoonPhase;
  private step = -1;
  private foamAlpha = 0;
  private t = 0;

  static of(scene: Phaser.Scene, m: ShoalMissionView): ShoalFx | null {
    return m.shallows.length > 0 ? new ShoalFx(scene, m) : null;
  }

  private constructor(scene: Phaser.Scene, m: ShoalMissionView) {
    this.moon = m.moon;
    const scale = 1 / SHOAL_ART_PX_PER_M;
    for (const p of ensureShoalTextures(scene, m)) {
      for (let c = 0; c < p.copies; c++) {
        const x = p.x + c * p.stepM;
        this.day.push(SHOAL_DAY_TINT[p.kind]);
        this.night.push(m.moon === 'day' ? SHOAL_DAY_TINT[p.kind] : SHOAL_TINT[m.moon]);
        this.beds.push(scene.add.image(x, p.y, p.bedKey).setOrigin(0, 0).setScale(scale).setDepth(SHOAL_BED_DEPTH));
        this.foams.push(scene.add.image(x, p.y, p.foamKey).setOrigin(0, 0).setScale(scale).setDepth(SHOAL_FOAM_DEPTH));
      }
    }
    this.applyStep(0);
  }

  /** 毎フレーム（world-art から）: 寄せ波の濃さ。浅瀬ごとに少しずらす */
  update(realDt: number, step: number): void {
    if (step !== this.step) this.applyStep(step);
    this.t += realDt;
    const w = (Math.PI * 2) / SHOAL_FOAM_PERIOD_S;
    for (let i = 0; i < this.foams.length; i++) {
      const k = 0.5 + 0.5 * Math.sin(this.t * w + i * 1.7);
      this.foams[i]!.setAlpha(this.foamAlpha * (SHOAL_FOAM_EBB + (1 - SHOAL_FOAM_EBB) * k));
    }
  }

  /** 夜明けの段（0〜SEA_LIGHT_STEPS）: 夜の色から昼の色へ */
  private applyStep(step: number): void {
    this.step = step;
    const f = step <= 0 ? 0 : step >= SEA_LIGHT_STEPS ? 1 : step / SEA_LIGHT_STEPS;
    for (let i = 0; i < this.beds.length; i++) {
      const tint = mixRgb(this.night[i]!, this.day[i]!, f);
      this.beds[i]!.setTint(tint);
      this.foams[i]!.setTint(mixRgb(tint, 0xffffff, SHOAL_FOAM_WHITEN));
    }
    this.foamAlpha = SHOAL_FOAM_ALPHA[this.moon] + (SHOAL_FOAM_ALPHA.day - SHOAL_FOAM_ALPHA[this.moon]) * f;
  }

  destroy(): void {
    for (const b of this.beds) b.destroy();
    for (const b of this.foams) b.destroy();
    this.beds.length = 0;
    this.foams.length = 0;
  }
}
