// 殴り込みモードの旗艦の札（v0.10.4 S3。ユーザーの決め U-A16〔2026-12-11〕「捷一号の艦＋武蔵」: 18 面から大和型の武蔵が護衛に入る＝上から見ると大和と同じ形なので、旗艦の大和に印を付けて見分ける）。
// 11 面からの面で旗艦と同じ記録の艦が護衛にいる時だけ作る（ほかの面は何も作らない＝1〜10 面の絵は前と同じ）。旗艦の上に「旗艦」の字（ズームに依らず同じ画面の大きさ・隊の番号と同じ置き方）。沈み始めたら隠す。
// 見た目だけ（世界は読むだけ）。§7: Text は作る時に 1 つだけ・毎フレームは位置だけ（字は変えない）・ズームが変わった時だけ大きさ。英語は「Flagship」（v0.11.0 S6）。
import type Phaser from 'phaser';
import { FX_DEPTH } from '../config/fx-depth-config';
import { DEPTH } from '../config/game-config';
import { RAID_FLAG_LABEL_COLOR, RAID_FLAG_LABEL_JA, RAID_FLAG_LABEL_OFFSET_PX, RAID_FLAG_LABEL_PX } from '../config/raid-art-config';
import { hudMarkStyle } from '../config/ui-config';
import { raidFlagLabelOn } from '../core/raid-endless';
import { RAID_FLAGSHIP, type RaidWorld } from '../core/raid-types';
import { pick } from '../i18n/lang';
import { RAID_MARK_EN } from '../i18n/en/raid';

export class RaidFlagLabel {
  private readonly text: Phaser.GameObjects.Text | null;
  /** 旗艦の船体の絵の長さと幅の半分（世界の単位。向きに合わせて船体の上端のすぐ上へ置く） */
  private readonly halfLen: number;
  private readonly halfBeam: number;
  private lastZoom = NaN;

  constructor(scene: Phaser.Scene, private readonly w: RaidWorld, flagHull: Phaser.GameObjects.Image | undefined) {
    this.halfLen = flagHull ? Math.max(flagHull.displayWidth, flagHull.displayHeight) / 2 : 0;
    this.halfBeam = flagHull ? Math.min(flagHull.displayWidth, flagHull.displayHeight) / 2 : 0;
    this.text = raidFlagLabelOn(w.setup.stage.n, w.setup.rules.stages.length, w.ships.map((x) => x.kit.enemyId)) ? scene.add.text(0, 0, pick(RAID_FLAG_LABEL_JA, RAID_MARK_EN.flagship), hudMarkStyle(RAID_FLAG_LABEL_PX, RAID_FLAG_LABEL_COLOR)).setOrigin(0.5, 1).setDepth(FX_DEPTH.mark).setFontStyle('bold') : null;
  }

  /** 毎フレーム（艦の絵の後）。zoom はカメラの論理ズーム・pano は全景の間（旗艦の印〔★と距離〕が旗艦の所に立つので、字を重ねない。v0.13.20 IP1） */
  update(zoom: number, pano = false): void {
    const t = this.text;
    if (t === null) return;
    const f = this.w.ships[RAID_FLAGSHIP]!;
    const show = !f.sinking && !pano;
    if (t.visible !== show) t.setVisible(show);
    if (!show) return;
    if (zoom !== this.lastZoom) {
      this.lastZoom = zoom;
      t.setScale(1 / zoom);
    }
    // 船体（長さの軸は艦首の向き）の画面の上下の半分＝|半長 × cos(向き)| ＋ |半幅 × sin(向き)|。その上に札の下端
    const h = (f.state.headingDeg * Math.PI) / 180;
    const up = Math.abs(this.halfLen * Math.cos(h)) + Math.abs(this.halfBeam * Math.sin(h));
    t.setPosition(f.state.x, f.state.y - up - RAID_FLAG_LABEL_OFFSET_PX / zoom);
  }

  destroy(): void {
    this.text?.destroy();
  }
}
