// 浅瀬の名のラベル（docs/02 §6.8、v0.3.2。礁と浅瀬の絵は v0.13.2 から systems/shoal-fx＝茶色の塗りと枠の線をやめた）と、岸の名のラベル（v0.4.2。陸と浜の絵は v0.13.17 から systems/land-fx）。起動時に 1 回だけ置く（毎フレーム触らない）。
import Phaser from 'phaser';
import { DEPTH } from '../config/game-config';
import { landLabelStyle } from '../config/land-label-config';
import { SHALLOW_LABEL_ALPHA, SHALLOW_LABEL_FONT_PX, SHALLOW_TEXT_COLOR, hudTextStyle } from '../config/ui-config';
import { COAST_LABEL_FONT_PX } from '../config/hunt-config';
import type { CoastBlock } from '../config/mission-data';
import type { ShallowRect } from '../core/shallows';
import { coastLabelEn, shoalLabelEn } from '../i18n/en/hud';
import { isEn } from '../i18n/lang';

export class ShallowsView {
  private readonly labels: Phaser.GameObjects.Text[] = [];

  constructor(scene: Phaser.Scene, rects: readonly ShallowRect[], coast: CoastBlock | null = null, bounds: { width: number; height: number } | null = null) {
    if (coast && bounds) {
      // 南の岸の名（陸の中央。陸の絵は v0.13.17 から systems/land-fx）
      this.labels.push(scene.add.text(bounds.width / 2, bounds.height + coast.landM / 2, isEn() ? coastLabelEn(coast.label) : coast.label, landLabelStyle(COAST_LABEL_FONT_PX)).setOrigin(0.5).setDepth(DEPTH.shallows));
    }
    for (const r of rects) {
      this.labels.push(scene.add.text(r.x + r.w / 2, r.y + r.h / 2, isEn() ? shoalLabelEn(r.label) : r.label, hudTextStyle(SHALLOW_LABEL_FONT_PX, SHALLOW_TEXT_COLOR)).setOrigin(0.5).setAlpha(SHALLOW_LABEL_ALPHA).setDepth(DEPTH.shallows));
    }
  }

  destroy(): void {
    for (const l of this.labels) l.destroy();
  }
}
