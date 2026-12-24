// ストアの殴り込みのタブの魚雷艇の桟橋（v0.13.8。ユーザーの要望「友軍艦をストアで育てていく体験」＝買った隊が港に並ぶ）: 背骨の両側に 8 つの隊（1 段に 2 つ・3 隻ずつ・艇首は外）。全体が 1 つのボタン＝
// 隊の札（表の 1 枚目）。持っている隊は青い艇・次の隊は琥珀の影と値段の札（枠の下の縁）・その先は番号だけ。桟橋と灯りは母港の絵（assets/store-port-paint）に描いてある。
// 物は作る時に 1 回（§7）。選ぶと次の隊の枠と影が濃くなり、1 回目の押しで影が点滅、交換の後の 1 回だけ新しい隊の 3 隻が沖から泊まる所へ入る。
import type Phaser from 'phaser';
import type { StoreArtQueue } from '../assets/store-art-queue';
import { PATH_ART_K, boatPiece } from '../assets/store-path-paint';
import { DEPTH, artImageScale, boatTextureKey } from '../config/game-config';
import type { GameData } from '../config/game-data';
import { getRaidRules } from '../config/raid-data';
import { PORT_BERTH as B, PORT_BERTHS, PORT_BERTH_BOATS, portBasinRect, portBerthRect, portBoatAt, portGeo, portRowY, portTagRect } from '../config/store-port-config';
import { PORT_COL, STORE_RAID_BLINK_ALPHA, STORE_RAID_BLINK_MS, STORE_RAID_BOAT_FROM, STORE_RAID_BOAT_GAP_MS, STORE_RAID_BOAT_MS, STORE_SKIN_HIT } from '../config/store-raid-config';
import { STAGE_AMBER, STAGE_COL } from '../config/store-stage-config';
import { MenuButton } from './menu-ui';
import { StoreLabel } from './store-label';
import { StorePic } from './store-pic';
import { storeBerthPrice, type StoreBasinSpec } from './store-raid-parts';

export class StoreBasin {
  readonly btn: MenuButton;
  private readonly boats: StorePic[] = [];
  /** 次の隊の影・枠・値段の札 */
  private readonly next: Phaser.GameObjects.Image[] = [];
  private readonly frame: Phaser.GameObjects.Rectangle | null = null;
  private readonly tag: Phaser.GameObjects.Rectangle[] = [];
  private readonly labels: StoreLabel[] = [];
  private on = false;
  /** 次の隊の影の濃さの進み（点滅） */
  private readonly beat = { v: 1 };
  private blink: Phaser.Tweens.Tween | null = null;
  /** 初めて開いた時の現れ方（港の絵と一緒に。1 が普通）と、値段の札の板の濃さ */
  private v = 1;
  private readonly tagA: number[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    art: StoreArtQueue,
    data: GameData,
    private readonly width: number,
    private readonly spec: StoreBasinSpec,
    onTap: () => void,
  ) {
    const g = portGeo(width);
    const n = spec.squads;
    const pt = boatPiece(scene, data, width);
    for (let s = 1; s <= n; s++) {
      for (let b = 0; b < PORT_BERTH_BOATS; b++) {
        const at = portBoatAt(s, b, width);
        this.boats.push(new StorePic(scene, art, at.x + (at.dir * at.len) / 2, at.y, DEPTH.hud - 1).set(pt, (img) => void img.setScale(1 / PATH_ART_K).setFlipX(at.dir > 0)));
      }
    }
    for (let s = 1; s <= PORT_BERTHS; s++) {
      const x = s % 2 === 1 ? g.px0 + B.numberL : g.px0 + g.ptW - B.numberR;
      this.label(x, portRowY(Math.floor((s - 1) / 2)) + g.rowH / 2, B.numberPx, s <= n ? PORT_COL.berthOn : s === n + 1 ? STAGE_COL.price : PORT_COL.berthLater).set(String(s));
    }
    if (n < PORT_BERTHS) {
      const key = boatTextureKey(getRaidRules(data).player.boatId);
      const r = portBerthRect(n + 1, width);
      for (let b = 0; b < PORT_BERTH_BOATS; b++) {
        const at = portBoatAt(n + 1, b, width);
        const img = scene.add.image(at.x + (at.dir * at.len) / 2, at.y, key).setTintFill(STAGE_AMBER).setDepth(DEPTH.hud - 1).setAlpha(B.nextA);
        img.setScale((artImageScale(key) * g.k * B.boatK) / data.hitRateModel.world.sprite_scale).setAngle(at.dir < 0 ? -90 : 90);
        this.next.push(img);
      }
      this.frame = scene.add.rectangle(r.x, r.y, r.w, r.h).setOrigin(0, 0).setStrokeStyle(B.frame, STAGE_AMBER, 1).setDepth(DEPTH.hud + 1).setVisible(false);
      this.price(n + 1);
    }
    this.btn = new MenuButton(scene, { ...portBasinRect(width), title: '', titlePx: B.numberPx, align: 'center', name: 'raid-squad', skin: STORE_SKIN_HIT, bare: true }, onTap);
  }

  private label(x: number, y: number, px: number, color: string, flat = false): StoreLabel {
    const t = new StoreLabel(this.scene, x, y, px, color, { bold: true, align: 'center', v: 'mid', flat, depth: DEPTH.hud + 2 });
    this.labels.push(t);
    return t;
  }
  /** 次の隊の値段の札: 枠の下の縁に付いた帯（枠と同じ幅。選ぶと枠がこの上に出て 1 つの物になる） */
  private price(s: number): void {
    const { price, bare, buy } = this.spec;
    const r = portTagRect(s, this.width);
    const { text, px } = storeBerthPrice(price, bare, r.w);
    this.label(r.x + r.w / 2, r.y + r.h / 2 + 1, px, buy ? STAGE_COL.price : STAGE_COL.soft, true).set(text, r.w - B.frame, 16 / px);
    const plate = (h: number, c: number, a: number): void => {
      this.tag.push(this.scene.add.rectangle(r.x, r.y, r.w, h, c).setOrigin(0, 0).setDepth(DEPTH.hud + 0.5).setAlpha(a));
      this.tagA.push(a);
    };
    plate(r.h, buy ? PORT_COL.buyFill : PORT_COL.darkFill, buy ? 0.95 : 0.92);
    if (buy) plate(2, STAGE_AMBER, 0.8);
  }

  /** 初めて開いた時: 影・枠・番号・値段の札の濃さ（港の絵が出るまで 0 → 絵と一緒に 1） */
  veil(v: number): void {
    this.v = v;
    this.shade();
    this.frame?.setAlpha(v);
    this.tag.forEach((t, i) => t.setAlpha(this.tagA[i]! * v));
    for (const t of this.labels) t.alpha(v);
  }

  setSelected(v: boolean): void {
    this.on = v;
    this.frame?.setVisible(v);
    this.shade();
  }
  /** 1 回目の押し: 次の隊の影が点滅（false で戻す） */
  preview(on: boolean): void {
    if (on === (this.blink !== null)) return;
    this.blink?.remove();
    this.blink = null;
    this.beat.v = 1;
    this.shade();
    if (on) this.blink = this.scene.tweens.add({ targets: this.beat, v: STORE_RAID_BLINK_ALPHA, duration: STORE_RAID_BLINK_MS, yoyo: true, repeat: -1, onUpdate: () => this.shade() });
  }
  private shade(): void {
    for (const i of this.next) i.setAlpha((this.on ? B.nextOnA : B.nextA) * this.beat.v * this.v);
  }

  /** 交換の後に 1 回: 新しい隊（最後の 3 隻）が沖から入る */
  arrive(): void {
    const s = this.spec.squads;
    for (let b = 0; b < PORT_BERTH_BOATS; b++) {
      const p = this.boats[(s - 1) * PORT_BERTH_BOATS + b];
      if (!p) return;
      const at = portBoatAt(s, b, this.width);
      const x1 = at.x + (at.dir * at.len) / 2;
      const x0 = x1 + at.dir * STORE_RAID_BOAT_FROM;
      p.fade.v = 0;
      p.apply();
      p.img.setX(x0);
      this.scene.tweens.add({
        targets: p.fade, v: 1, delay: b * STORE_RAID_BOAT_GAP_MS, duration: STORE_RAID_BOAT_MS, ease: 'Cubic.easeOut',
        onUpdate: () => {
          p.img.setX(x0 + (x1 - x0) * p.fade.v);
          p.apply();
        },
      });
    }
  }

  destroy(): void {
    this.blink?.remove();
    this.blink = null;
    for (const p of this.boats) p.destroy();
    for (const o of [...this.next, ...this.tag, this.frame]) o?.destroy();
    for (const t of this.labels) t.destroy();
    this.boats.length = this.next.length = this.tag.length = this.labels.length = 0;
    this.btn.destroy();
  }
}
