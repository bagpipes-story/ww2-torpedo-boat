// 殴り込みモード（v0.10.1 S1a）の艇の絵: 全部の隊の艇（tex-boat-us_elco80。12 枚）・隊の番号（隊長艇の上の「1」〜「4」＝jp_03 の隊の番号と同じ置き方。ズームに依らず同じ大きさ）・
// 乗っている隊の隊長艇の輪（tex-evac-ring を流用。方針のままは黄・人の操縦は青緑）・隊ごとの煙幕（systems/smoke-screen を隊の数だけ）。
// 沈む絵は tween を使わず、絵が沈み始めを見てからの実秒で縮み・傾き・薄れ（sea.sink_s）。海域を出た艇（離脱）は隠す。世界は読むだけ。§7: 物は作る時だけ・字は見え方が変わった時だけ。
import type Phaser from 'phaser';
import { EVAC_RING_TEX_RADIUS_UNITS } from '../config/evac-config';
import { FX_DEPTH } from '../config/fx-depth-config';
import { DEPTH, RENDER_SCALE, TEXTURE_KEYS, artImageScale, boatTextureKey } from '../config/game-config';
import {
  RAID_BOARD_RING_ALPHA, RAID_BOARD_RING_M, RAID_BOARD_RING_TINT_AUTO, RAID_BOARD_RING_TINT_MANUAL, RAID_SQUAD_COLOR_AUTO, RAID_SQUAD_COLOR_BOARDED, RAID_SQUAD_COLOR_OUT, RAID_SQUAD_LABEL_OFFSET_PX,
  RAID_SQUAD_LABEL_PX,
} from '../config/raid-art-config';
import { SINK_SCALE_TO, SINK_TILT_DEG, hudMarkStyle } from '../config/ui-config';
import { ringNumberPx, viewRingFade } from '../config/view-config';
import { raidLeaderOf } from '../core/raid-manual';
import { RAID_PH_WITHDRAW, type RaidWorld } from '../core/raid-types';
import { SmokeScreen } from './smoke-screen';
import { SHIP_LIGHT } from './ship-lights';

export class RaidBoatsView {
  /** 艇の絵（unit の順。絵の層 systems/raid-art の航跡・炎が読む） */
  readonly imgs: Phaser.GameObjects.Image[] = [];
  private readonly labels: Phaser.GameObjects.Text[] = [];
  private readonly smokes: SmokeScreen[] = [];
  private readonly ring: Phaser.GameObjects.Image;
  private readonly scale: number;
  /** 艇ごと: 沈み始めてからの見た目の秒（NaN は浮いている・Infinity は沈み終えたか海域を出た） */
  private readonly sinkAge: Float32Array;
  /** 隊ごとの番号の見え方（0 隠す・1 方針・2 乗っている・3 離脱＝灰）と、前のズーム・輪の色（人の操縦か） */
  private readonly lastLook: Int8Array;
  private lastZoom = NaN;
  private lastManual = -1;
  private readonly sinkS: number;

  constructor(scene: Phaser.Scene, private readonly w: RaidWorld) {
    const key = boatTextureKey(w.setup.rules.player.boatId);
    this.scale = artImageScale(key);
    this.sinkS = w.setup.rules.sea.sinkS;
    for (const b of w.boats) this.imgs.push(scene.add.image(b.state.x, b.state.y, key).setScale(this.scale).setPipeline(SHIP_LIGHT).setDepth(DEPTH.playerBoat).setAngle(b.state.headingDeg));
    this.sinkAge = new Float32Array(w.boats.length).fill(NaN);
    for (let i = 0; i < w.squads.length; i++) {
      this.labels.push(scene.add.text(0, 0, String(i + 1), hudMarkStyle(RAID_SQUAD_LABEL_PX, RAID_SQUAD_COLOR_AUTO)).setOrigin(0.5, 1).setDepth(FX_DEPTH.mark).setVisible(false));
      this.smokes.push(new SmokeScreen(scene, w.setup.smoke, w.setup.rules.player.smokePool));
    }
    this.lastLook = new Int8Array(w.squads.length).fill(-1);
    this.ring = scene.add.image(0, 0, TEXTURE_KEYS.evacRing).setScale(RAID_BOARD_RING_M / EVAC_RING_TEX_RADIUS_UNITS / RENDER_SCALE).setTint(RAID_BOARD_RING_TINT_AUTO).setAlpha(RAID_BOARD_RING_ALPHA).setDepth(FX_DEPTH.mark).setVisible(false);
  }

  /** 毎フレーム（固定ステップの後・絵の層の前）。boarded は乗っている隊（-1 は無し）・zoom はカメラの論理ズーム（字の大きさを画面で一定に） */
  update(realDt: number, boarded: number, zoom: number): void {
    const w = this.w;
    for (let i = 0; i < w.boats.length; i++) this.updateBoat(i, realDt);
    const zoomed = zoom !== this.lastZoom;
    if (zoomed) {
      this.lastZoom = zoom;
      for (const tx of this.labels) tx.setScale(1 / zoom);
      this.ring.setAlpha(RAID_BOARD_RING_ALPHA * viewRingFade(zoom));
    }
    const off = RAID_SQUAD_LABEL_OFFSET_PX / zoom;
    const offRing = ringNumberPx(RAID_BOARD_RING_M * zoom, RAID_SQUAD_LABEL_OFFSET_PX, RAID_SQUAD_LABEL_PX) / zoom; // 乗っている隊の輪の線が番号に掛からない
    for (let i = 0; i < w.squads.length; i++) {
      const sq = w.squads[i]!;
      const lead = raidLeaderOf(sq);
      const look = lead === null ? 0 : i === boarded ? 2 : sq.phase >= RAID_PH_WITHDRAW ? 3 : 1;
      const tx = this.labels[i]!;
      if (look !== this.lastLook[i]) {
        this.lastLook[i] = look;
        tx.setVisible(look > 0).setColor(look === 2 ? RAID_SQUAD_COLOR_BOARDED : look === 3 ? RAID_SQUAD_COLOR_OUT : RAID_SQUAD_COLOR_AUTO).setFontStyle(look === 2 ? 'bold' : '');
      }
      if (lead !== null) tx.setPosition(lead.state.x, lead.state.y - (look === 2 ? offRing : off));
      this.smokes[i]!.updateVisuals(sq.smoke, w.setup.smoke);
    }
    const bs = boarded >= 0 ? w.squads[boarded]! : null;
    const bl = bs ? raidLeaderOf(bs) : null;
    if (bl === null) {
      if (this.ring.visible) this.ring.setVisible(false);
      return;
    }
    const manual = bs!.manual ? 1 : 0;
    if (manual !== this.lastManual) {
      this.lastManual = manual;
      this.ring.setTint(manual ? RAID_BOARD_RING_TINT_MANUAL : RAID_BOARD_RING_TINT_AUTO);
    }
    this.ring.setPosition(bl.state.x, bl.state.y);
    if (!this.ring.visible) this.ring.setVisible(true);
  }

  private updateBoat(i: number, realDt: number): void {
    const b = this.w.boats[i]!;
    const img = this.imgs[i]!;
    let age = this.sinkAge[i]!;
    if (age === Infinity) return;
    if (b.afloat && !b.gone) {
      img.setPosition(b.state.x, b.state.y).setAngle(b.state.headingDeg);
      return;
    }
    if (b.gone) {
      this.sinkAge[i] = Infinity;
      img.setVisible(false);
      return;
    }
    age = Number.isNaN(age) ? 0 : age + realDt;
    const f = age / this.sinkS;
    if (f >= 1) {
      this.sinkAge[i] = Infinity;
      img.setVisible(false);
      return;
    }
    this.sinkAge[i] = age;
    img.setAngle(b.state.headingDeg + SINK_TILT_DEG * f).setScale(this.scale * (1 - (1 - SINK_SCALE_TO) * f)).setAlpha(1 - f);
  }

  destroy(): void {
    for (const g of this.imgs) g.destroy();
    for (const t of this.labels) t.destroy();
    for (const s of this.smokes) s.destroy();
    this.ring.destroy();
    this.imgs.length = 0;
  }
}
