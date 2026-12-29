// 引き上げの台車の絵（v0.13.17 IP1。jp_03。絵だけ＝世界の記録は読むだけ）: ドックごとに 1 台。空の時は波打ち際で待ち、上げる艇が決まると斜路を下りて艇の下に付き、一緒に坑口の屋根の下へ入る（艇の絵は systems/evac-boats-view）。
// 3 隻とも上げ終えるか、上げるのをやめると、ゆっくり波打ち際へ戻る。止まっている間は何も書かない。絵ができるまで（急いで出撃した時）は出さない。
import type Phaser from 'phaser';
import { cradleArt, evacArtReady } from '../assets/evac-terrain-art';
import { CRADLE, CRADLE_DEPTH } from '../config/evac-dock-art-config';
import { SHELTER_CAVE } from '../core/evac-data';
import type { EvacShelterView } from '../assets/evac-terrain-art';

/** 岸の線から d m（海が負）の所の沈み具合 0〜1 */
const wetAt = (d: number): number => Math.max(0, Math.min(1, (d + 3) / (CRADLE.wetY + 3)));
const mixCh = (sh: number, k: number): number => Math.round(255 + (((CRADLE.wetTint >> sh) & 255) - 255) * k) << sh;
const tintAt = (k: number): number => mixCh(16, k) | mixCh(8, k) | mixCh(0, k);

export class EvacCradles {
  /** 隠れ場所ごと（壕でなければ null のまま） */
  private readonly imgs: (Phaser.GameObjects.Image | null)[];
  private readonly at: Float64Array;
  private readonly goal: Float64Array;
  private lastS = NaN;
  private made = false;
  private readonly art = cradleArt();

  constructor(private readonly scene: Phaser.Scene, private readonly shelters: readonly EvacShelterView[], private readonly shoreY: number) {
    this.imgs = shelters.map(() => null);
    this.at = new Float64Array(shelters.length).fill(shoreY + CRADLE.restY);
    this.goal = new Float64Array(shelters.length).fill(NaN);
  }
  /** この隠れ場所で上げている艇の絵の y（毎フレーム。書かなかった所は戻る） */
  carry(shelter: number, y: number): void {
    this.goal[shelter] = y;
  }
  /** nowS は世界の時計（一時停止と命中スローで止まる・遅くなる） */
  update(nowS: number): void {
    const dt = Math.min(0.1, Math.max(0, nowS - this.lastS)) || 0;
    this.lastS = nowS;
    if (!this.made && !this.make()) return;
    for (let i = 0; i < this.imgs.length; i++) {
      const img = this.imgs[i], rest = this.shoreY + CRADLE.restY, busy = !Number.isNaN(this.goal[i]!), to = busy ? this.goal[i]! : rest;
      this.goal[i] = NaN;
      const y = this.at[i]!;
      if (!img || y === to) continue;
      const step = (busy ? CRADLE.downMps : CRADLE.backMps) * dt, next = y + Math.max(-step, Math.min(step, to - y));
      this.at[i] = next;
      this.soak(img, next);
    }
  }
  /** 水に入った側ほど青く薄く（四隅の色。前の端と後ろの端で別） */
  private soak(img: Phaser.GameObjects.Image, y: number): void {
    const d = y - this.shoreY, sea = wetAt(d - CRADLE.halfL), land = wetAt(d + CRADLE.halfL), a = tintAt(sea), b = tintAt(land);
    img.setY(y).setTint(a, a, b, b).setAlpha(1 - (1 - CRADLE.wetAlpha) * wetAt(d));
  }
  private make(): boolean {
    const { place: p } = this.art;
    if (!evacArtReady(this.scene, this.art)) return false;
    for (let i = 0; i < this.imgs.length; i++) if (this.shelters[i]!.kind === SHELTER_CAVE) this.soak((this.imgs[i] = this.scene.add.image(this.shelters[i]!.x, 0, p.key).setScale(p.scale).setDepth(CRADLE_DEPTH)), this.at[i]!);
    return (this.made = true);
  }
  destroy(): void {
    for (const img of this.imgs) img?.destroy();
  }
}
