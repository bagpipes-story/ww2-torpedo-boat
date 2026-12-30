// 海の上の名札（僚艇・帰投地点・礁の名など）を、「拡大」の間はふだんの大きさのまま、「全景」の間は隠す（v0.13.18）。名札は世界の大きさで描いてあるので、そのままだと拡大で 3 倍に、全景では粒になる
// （全景では端の印が物の所に立つ＝ui/edge-marker）。ふだんの引き・見張り・ピンチの範囲では何もしない（大きさは 1 のまま）。
// 自分で画面の大きさに合わせている字（VIEW_FIXED_NAME を付けた物）は触らない。確保は拡大か全景に入った時だけ（§7）。
import type Phaser from 'phaser';
import { VIEW_FIXED_NAME, viewLabelScale } from '../config/view-config';

export class ViewLabels {
  private readonly texts: Phaser.GameObjects.Text[] = [];
  private k = 1;

  constructor(private readonly scene: Phaser.Scene) {}

  /** 毎フレーム: カメラの論理のズーム */
  update(zoom: number): void {
    const k = viewLabelScale(zoom);
    if (k === this.k) return;
    if (this.k === 1) for (const c of this.scene.children.list) if (c.type === 'Text' && c.name !== VIEW_FIXED_NAME) this.texts.push(c as Phaser.GameObjects.Text);
    this.k = k;
    for (let i = 0; i < this.texts.length; i++) this.texts[i]!.setScale(k);
    if (k === 1) this.texts.length = 0;
  }
}
