// 殴り込みモードの旗艦の札（v0.10.4 S3。ユーザーの決め U-A16〔2026-12-11〕「捷一号の艦＋武蔵」: 18 面から大和型の武蔵が護衛に入る＝上から見ると大和と同じ形なので、旗艦の大和に印を付けて見分ける）。
// 旗艦と同じ記録の艦が護衛にいる面だけ作る（ほかの面は何も作らない＝絵は前と同じ）。旗艦の上に「旗艦」の字（ズームに依らず同じ画面の大きさ・隊の番号と同じ置き方）。沈み始めたら隠す。
// 見た目だけ（世界は読むだけ）。§7: Text は作る時に 1 つだけ・毎フレームは位置だけ（字は変えない）・ズームが変わった時だけ大きさ。
import type Phaser from 'phaser';
import { DEPTH } from '../config/game-config';
import { RAID_FLAG_LABEL_COLOR, RAID_FLAG_LABEL_JA, RAID_FLAG_LABEL_OFFSET_PX, RAID_FLAG_LABEL_PX } from '../config/raid-art-config';
import { hudTextStyle } from '../config/ui-config';
import { RAID_FLAGSHIP, type RaidWorld } from '../core/raid-types';

/** 旗艦と同じ記録の艦が護衛にいる（札が要る面） */
export function raidFlagLabelNeeded(w: Pick<RaidWorld, 'ships'>): boolean {
  const id = w.ships[RAID_FLAGSHIP]?.kit.enemyId;
  for (let i = 0; i < w.ships.length; i++) if (i !== RAID_FLAGSHIP && w.ships[i]!.kit.enemyId === id) return true;
  return false;
}

export class RaidFlagLabel {
  private readonly text: Phaser.GameObjects.Text | null;
  /** 旗艦の船体の絵の長い方の半分（世界の単位。どの向きでも札が船体に重ならない） */
  private readonly halfHull: number;
  private lastZoom = NaN;

  constructor(scene: Phaser.Scene, private readonly w: RaidWorld, flagHull: Phaser.GameObjects.Image | undefined) {
    this.halfHull = flagHull ? Math.max(flagHull.displayWidth, flagHull.displayHeight) / 2 : 0;
    this.text = raidFlagLabelNeeded(w) ? scene.add.text(0, 0, RAID_FLAG_LABEL_JA, hudTextStyle(RAID_FLAG_LABEL_PX, RAID_FLAG_LABEL_COLOR)).setOrigin(0.5, 1).setDepth(DEPTH.effects).setFontStyle('bold') : null;
  }

  /** 毎フレーム（艦の絵の後）。zoom はカメラの論理ズーム */
  update(zoom: number): void {
    const t = this.text;
    if (t === null) return;
    const f = this.w.ships[RAID_FLAGSHIP]!;
    if (f.sinking) {
      if (t.visible) t.setVisible(false);
      return;
    }
    if (zoom !== this.lastZoom) {
      this.lastZoom = zoom;
      t.setScale(1 / zoom);
    }
    t.setPosition(f.state.x, f.state.y - this.halfHull - RAID_FLAG_LABEL_OFFSET_PX / zoom);
  }

  destroy(): void {
    this.text?.destroy();
  }
}
