// 海峡の両岸の字（v0.8.0 S2。us_04「ブラケット海峡の夜」ほか。陸の絵は v0.13.17 から systems/land-fx）: 島の名（labels。陸の中ほど）・切れ目の名（水道の真ん中の海の上）・揚陸の地の名と矢印（「ビラ →」）。
// 起動時に 1 回だけ作り、毎フレーム触らない。論理の状態は読むだけ。
import type Phaser from 'phaser';
import { DEPTH } from '../config/game-config';
import { COAST_LABEL_FONT_PX } from '../config/hunt-config';
import { landLabelStyle } from '../config/land-label-config';
import type { ShoreSide, ShoresSetup } from '../config/shores-mission-data';
import { STRAIT_LANDING_ARROW_EAST_JA, STRAIT_LANDING_ARROW_WEST_JA } from '../config/strait-art-config';
import type { TransitSetup } from '../config/transit-mission-data';
import { isEn } from '../i18n/lang';
import { eastEn, shoreLabelEn } from '../i18n/en/strait';

/** 世界から読む物（WorldSetup の一部） */
export interface StraitSetupView {
  readonly mission: { readonly bounds: { readonly width: number; readonly height: number } };
  readonly shores?: ShoresSetup;
  readonly transit?: TransitSetup;
}

export class StraitTerrain {
  private readonly labels: Phaser.GameObjects.Text[] = [];

  constructor(scene: Phaser.Scene, s: StraitSetupView) {
    const sh = s.shores;
    if (!sh) return;
    const { width, height } = s.mission.bounds;
    this.side(scene, sh.north, -sh.north.landM / 2);
    this.side(scene, sh.south, height + sh.south.landM / 2);
    // 揚陸の地（列が抜ける縁の外。北の陸の上）の名と矢印
    const tr = s.transit;
    if (tr) {
      const east = tr.inbound.edge === 'west';
      const name = isEn() ? eastEn(tr.vilaLabelJa) : tr.vilaLabelJa; // 英語は v0.11.0 S5（i18n/en/strait。矢印は同じ字）
      const text = east ? `${name} ${STRAIT_LANDING_ARROW_EAST_JA}` : `${STRAIT_LANDING_ARROW_WEST_JA} ${name}`;
      this.label(scene, east ? width + sh.north.landM / 2 : -sh.north.landM / 2, -sh.north.landM / 2, text);
    }
  }

  /** 1 辺の字: 島の名（陸の中ほど）と切れ目の名（切れ目の真ん中・陸と同じ深さの海の上） */
  private side(scene: Phaser.Scene, side: ShoreSide, y: number): void {
    for (const l of side.labels) this.label(scene, l.x, y, isEn() ? shoreLabelEn(l.labelJa) : l.labelJa); // 英語は v0.11.0 S5（i18n/en/strait）
    for (const gap of side.gaps) this.label(scene, (gap.x0 + gap.x1) / 2, y, isEn() ? shoreLabelEn(side.gapLabelJa) : side.gapLabelJa);
  }

  private label(scene: Phaser.Scene, x: number, y: number, text: string): void {
    this.labels.push(scene.add.text(x, y, text, landLabelStyle(COAST_LABEL_FONT_PX)).setOrigin(0.5).setDepth(DEPTH.shallows));
  }

  destroy(): void {
    for (const l of this.labels) l.destroy();
    this.labels.length = 0;
  }
}
