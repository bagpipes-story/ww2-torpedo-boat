// 礁と浅瀬の絵の持ち主（v0.13.2。config/shoal-art-config・assets/shoal-art）: 底の絵は海の面の下（波・格子の線・月のきらめきが上を流れる）、寄せ波は海の面の上でゆっくり寄せて引く。
// 浅瀬のある任務だけ world-art が作る（無い任務は null）。座礁の範囲（core/shallows の長方形）は読むだけ。岸の陸と名の字は entities/shallows のまま。
// §7: 確保は constructor だけ。毎フレームは寄せ波の α だけ、夜明けの段が変わった時だけ色を掛け直す。
import type Phaser from 'phaser';
import { splitTiles, type LandPiece, type LandTile } from '../assets/land-beyond';
import { ensureShoalTextures, type ShoalPlacement, type ShoalSource } from '../assets/shoal-art';
import { SEA_LIGHT_STEPS } from '../config/dawn-config';
import { LAND_BEYOND } from '../config/sea-art-config';
import type { MoonPhase } from '../core/visibility';
import { SHOAL_ART_PX_PER_M, SHOAL_BED_DEPTH, SHOAL_DAY_TINT, SHOAL_FOAM_ALPHA, SHOAL_FOAM_DEPTH, SHOAL_FOAM_EBB, SHOAL_FOAM_PERIOD_S, SHOAL_FOAM_WHITEN, SHOAL_TINT } from '../config/shoal-art-config';
import { mixRgb } from '../assets/sea-shape';
import { bakeTint, cornerAlpha, flatRenderer } from './canvas-tint';

export interface ShoalMissionView extends ShoalSource {
  readonly moon: MoonPhase;
}

/** 岸いっぱいの浅瀬の底を、岸の線の先（陸の側へ揺れる波打ち際の水の下）へ続ける幅 m */
const SHOAL_TAIL_M = 44;

export class ShoalFx {
  private readonly beds: Phaser.GameObjects.Image[] = [];
  private readonly foams: Phaser.GameObjects.Image[] = [];
  /** 岸の線の先へ続けた底（色は底と同じ） */
  private readonly tails: Phaser.GameObjects.Image[] = [];
  /** 海域の縁の外へ続く切れ（濃さの左右）。縁の内の絵は null */
  private readonly ends: (LandPiece | null)[] = [];
  /** 寄せ波の時のずれ（絵ごと。縁の外の切れは隣の絵と同じ＝縁の線で白さが変わらない） */
  private readonly phase: number[] = [];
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

  private readonly flat: boolean;

  private constructor(private readonly scene: Phaser.Scene, m: ShoalMissionView) {
    this.flat = flatRenderer(scene);
    this.moon = m.moon;
    const scale = 1 / SHOAL_ART_PX_PER_M;
    for (const p of ensureShoalTextures(scene, m)) {
      for (let c = 0; c < p.copies; c++) {
        const x = p.x + c * p.stepM;
        this.day.push(SHOAL_DAY_TINT[p.kind]);
        this.night.push(m.moon === 'day' ? SHOAL_DAY_TINT[p.kind] : SHOAL_TINT[m.moon]);
        this.beds.push(scene.add.image(x, p.y, p.bedKey).setOrigin(0, 0).setScale(scale).setDepth(SHOAL_BED_DEPTH));
        this.foams.push(scene.add.image(x, p.y, p.foamKey).setOrigin(0, 0).setScale(scale).setDepth(SHOAL_FOAM_DEPTH));
        this.ends.push(null);
        this.phase.push(this.phase.length * 1.7);
        if (this.onShore(m, p)) this.tail(scene, m, p, x, 0, p.stepM, scale);
      }
      if (p.x === 0 && p.copies * p.stepM >= m.bounds.width) this.beyond(scene, m, p, scale);
    }
    this.applyStep(0);
  }

  private onShore(m: ShoalMissionView, p: ShoalPlacement): boolean { return !!m.coast && p.x === 0 && p.copies * p.stepM >= m.bounds.width; }
  /** 岸の線の先へ、底の絵の岸の側を上下に返して続ける（線で切れて見えない。座礁の範囲は同じ）。x は絵の左の端・cut と w はその中の範囲 m */
  private tail(scene: Phaser.Scene, m: ShoalMissionView, p: ShoalPlacement, x: number, cut: number, w: number, scale: number): Phaser.GameObjects.Image {
    const img = scene.add.image(x, m.bounds.height - 0.6, p.bedKey).setOrigin(0, 1).setScale(scale, -scale).setDepth(SHOAL_BED_DEPTH);
    img.setCrop(cut / scale, img.height - SHOAL_TAIL_M / scale, w / scale, SHOAL_TAIL_M / scale);
    this.tails.push(img);
    return img;
  }

  /** 海域の幅いっぱいの岸沿いの浅瀬は、縁の外へも同じ模様で続いて外の海と一緒に溶ける（座礁の範囲は data の四角のまま＝外へは誰も出られない。assets/land-beyond） */
  private beyond(scene: Phaser.Scene, m: ShoalMissionView, p: ShoalPlacement, scale: number): void {
    const W = m.bounds.width;
    const step = p.stepM;
    const tiles: LandTile[] = [];
    for (let x = -step; x > -LAND_BEYOND.fadeM - step; x -= step) tiles.push({ x, row: 0, cut: 0, w: step, flipX: false });
    for (let x = p.copies * step; x < W + LAND_BEYOND.fadeM; x += step) tiles.push({ x, row: 0, cut: 0, w: step, flipX: false });
    const [first, last] = [this.phase[this.phase.length - p.copies]!, this.phase[this.phase.length - 1]!];
    for (const t of splitTiles(tiles, W, this.flat).outer) {
      for (const [list, key, depth] of [[this.beds, p.bedKey, SHOAL_BED_DEPTH], [this.foams, p.foamKey, SHOAL_FOAM_DEPTH]] as const) {
        const img = scene.add.image(t.x - t.cut, p.y, key).setScale(scale).setDepth(depth).setOrigin(0, 0);
        list.push(img.setCrop(t.cut / scale, 0, t.w / scale, img.height));
        cornerAlpha(img, this.flat, t.aL, t.aR, t.aL, t.aR);
      }
      if (this.onShore(m, p)) cornerAlpha(this.tail(scene, m, p, t.x - t.cut, t.cut, t.w, scale), this.flat, t.aL, t.aR, t.aL, t.aR);
      this.day.push(SHOAL_DAY_TINT[p.kind]);
      this.night.push(m.moon === 'day' ? SHOAL_DAY_TINT[p.kind] : SHOAL_TINT[m.moon]);
      this.ends.push(t);
      this.phase.push(t.x < 0 ? first : last);
    }
  }

  /** 毎フレーム（world-art から）: 寄せ波の濃さ。浅瀬ごとに少しずらす */
  update(realDt: number, step: number): void {
    if (step !== this.step) this.applyStep(step);
    this.t += realDt;
    const w = (Math.PI * 2) / SHOAL_FOAM_PERIOD_S;
    for (let i = 0; i < this.foams.length; i++) {
      const k = 0.5 + 0.5 * Math.sin(this.t * w + this.phase[i]!);
      const a = this.foamAlpha * (SHOAL_FOAM_EBB + (1 - SHOAL_FOAM_EBB) * k);
      const e = this.ends[i];
      if (e) cornerAlpha(this.foams[i]!, this.flat, a * e.aL, a * e.aR, a * e.aL, a * e.aR);
      else this.foams[i]!.setAlpha(a);
    }
  }

  /** 夜明けの段（0〜SEA_LIGHT_STEPS）: 夜の色から昼の色へ */
  private applyStep(step: number): void {
    this.step = step;
    const f = step <= 0 ? 0 : step >= SEA_LIGHT_STEPS ? 1 : step / SEA_LIGHT_STEPS;
    for (let i = 0; i < this.beds.length; i++) {
      const tint = mixRgb(this.night[i]!, this.day[i]!, f);
      this.beds[i]!.setTint(tint);
      const foam = mixRgb(tint, 0xffffff, SHOAL_FOAM_WHITEN);
      this.foams[i]!.setTint(foam);
      if (!this.flat) continue;
      bakeTint(this.scene, this.beds[i]!.texture.key, tint);
      bakeTint(this.scene, this.foams[i]!.texture.key, foam);
    }
    for (const t of this.tails) t.setTint(mixRgb(this.night[0]!, this.day[0]!, f));
    this.foamAlpha = SHOAL_FOAM_ALPHA[this.moon] + (SHOAL_FOAM_ALPHA.day - SHOAL_FOAM_ALPHA[this.moon]) * f;
  }

  destroy(): void {
    for (const b of this.beds) b.destroy();
    for (const b of this.foams) b.destroy();
    for (const b of this.tails) b.destroy();
    this.tails.length = 0;
    this.beds.length = 0;
    this.foams.length = 0;
  }
}
