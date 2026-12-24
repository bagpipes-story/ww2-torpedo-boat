// ストアの「艇の装備」の図の艇（v0.13.7）: 艇の絵 1 枚に、手前の舷の魚雷・立っている砲・付いている品・選んだ品（まだなら薄く重ねて見せる）と輪を重ねる。艇は種類ごとに 1 回だけ描き、装備が替わっても
// 描き直さない（重ねる絵だけを作り直す＝品を選んだ時だけ）。1 つの Container（単位は艇の長さ 800・原点は艇尾の喫水線）で、波の揺れは y だけを動かす。
// 絵のテクスチャ（assets/store-art-queue の ensureBoat・ensureThumb）は呼ぶ側がそろえてから作る。
import Phaser from 'phaser';
import {
  STORE_BOAT_BOX, STORE_CREW_BOX, STORE_CUT_BOX, STORE_DOME_BOX, STORE_RACK_X, STORE_TORP_BOX, storeCrewSpot, storeDeckTilt, storeSheer, type StorePaintBox, type StoreTorpLook,
} from '../assets/store-boat-parts';
import { storeKey } from '../assets/store-art-queue';
import { ensureSparks } from '../assets/store-spark-art';
import { STORE_GEAR_ART, STORE_STANDING_GUNS, type StoreBoatId, type StoreFit } from '../config/store-gear-config';
import { STAGE_AMBER, STAGE_BLUE, STAGE_MS, STORE_ART_NAME, type GearGeo } from '../config/store-stage-config';
import { dashedEllipse } from './store-gear-layout';

/** 艇に付ける品: 品の id・絵の名（assets の storeArtId）・付く所 */
export interface BoatPiece {
  readonly id: string;
  readonly artId: string;
  readonly fit: StoreFit;
}
/** on = 付いている／preview = 薄く重ねて見せる（破線の輪）／bare = まだ付けずに破線の輪だけ（台から降りてくる間） */
export type BoatPieceMode = 'on' | 'preview' | 'bare';

export interface BoatLook {
  /** 付いている品（選んだ品を除く） */
  readonly fitted: readonly BoatPiece[];
  readonly sel: BoatPiece;
  readonly mode: BoatPieceMode;
  /** 自分の物（輪の色が青。まだなら琥珀） */
  readonly mine: boolean;
}

/** はじめから立っている重い砲の絵の名（表は config/store-gear-config） */
const standing = (type: StoreBoatId): string[] => STORE_STANDING_GUNS[type].map((g) => `gun_${g}`);
/** 薄く見せる品の濃さ（架台の魚雷は少し薄い） */
const PREVIEW_A = 0.9;
const PREVIEW_TORP_A = 0.85;
const BLINK_A = 0.35;
/** 波の揺れ px */
const BOB_PX = 1.5;

/** 図の艇に要る絵の名（吊りの大きい絵を除く）: 立っている砲と、付いている品・選んだ品の小さい絵 */
export function boatThumbs(type: StoreBoatId, look: Pick<BoatLook, 'fitted' | 'sel'>): string[] {
  const out = new Set<string>(standing(type));
  for (const p of [...look.fitted, look.sel]) if (p.fit.w > 0 && !p.fit.look) out.add(p.artId);
  return [...out];
}

export class StoreBoatView {
  readonly root: Phaser.GameObjects.Container;
  private readonly parts: Phaser.GameObjects.Image[] = [];
  /** 選んだ品の絵（点滅・現れ方） */
  private picked: Phaser.GameObjects.Image[] = [];
  private pickedA = 1;
  private readonly glow: Phaser.GameObjects.Image;
  private readonly ring: Phaser.GameObjects.Graphics;

  constructor(private readonly scene: Phaser.Scene, private readonly g: GearGeo, readonly type: StoreBoatId, depth: number) {
    this.root = scene.add.container(g.boatX, g.boatY).setScale(g.boatK).setDepth(depth).setName(STORE_ART_NAME);
    this.root.add(this.image(`boat-${type}`, 0, 0, STORE_BOAT_BOX));
    this.glow = scene.add.image(0, 0, ensureSparks(scene).glow).setBlendMode(Phaser.BlendModes.ADD);
    this.ring = scene.add.graphics();
    this.root.add([this.glow, this.ring]);
  }

  /** 装備の並びを替える（品を選んだ時・付いた時だけ。重ねる絵を作り直す） */
  show(o: BoatLook): void {
    this.scene.tweens.killTweensOf(this.picked);
    for (const p of this.parts) p.destroy();
    this.parts.length = 0;
    this.picked = [];
    const on = (id: string): boolean => o.fitted.some((p) => p.id === id) || (o.sel.id === id && o.mode === 'on');
    const preview = o.mode === 'preview' ? o.sel : null;
    this.torpedoes(on, preview);
    for (const id of standing(this.type)) if (!on(id)) this.piece({ id, artId: id, fit: STORE_GEAR_ART[id]!.fit });
    for (const p of o.fitted) this.piece(p);
    if (o.mode !== 'bare') {
      const from = this.parts.length;
      if (o.mode === 'on' || o.sel.fit.look !== 'crew') this.piece(o.sel);
      this.picked.push(...this.parts.slice(from));
    }
    if (o.mode === 'on' && o.sel.fit.look === 'rack') this.picked = this.parts.filter((p) => p.getData('rack') === true);
    this.pickedA = preview ? (preview.fit.look === 'rack' ? PREVIEW_TORP_A : PREVIEW_A) : 1;
    for (const p of this.picked) p.setAlpha(this.pickedA);
    this.drawRing(o.sel.fit, o.mode === 'on', o.mine);
  }

  /** 選んだ輪がふわりと出る（品を替えた時） */
  pop(): void {
    this.scene.tweens.killTweensOf([this.ring, this.glow]);
    const s = this.glow.scaleX;
    const t = this.glow.scaleY;
    this.ring.setScale(1.22).setAlpha(0);
    this.glow.setScale(s * 0.6, t * 0.6);
    this.scene.tweens.add({ targets: this.ring, scale: 1, alpha: 1, duration: STAGE_MS.slide, ease: 'Cubic.easeOut' });
    this.scene.tweens.add({ targets: this.glow, scaleX: s, scaleY: t, duration: STAGE_MS.slide, ease: 'Cubic.easeOut' });
    for (const p of this.picked) p.setAlpha(0);
    if (this.picked.length > 0) this.scene.tweens.add({ targets: this.picked, alpha: this.pickedA, duration: STAGE_MS.slide, ease: 'Cubic.easeOut' });
  }

  /** 2 回押しの 1 回目: 重ねた品が明滅する */
  blink(on: boolean): void {
    this.scene.tweens.killTweensOf(this.picked);
    for (const p of this.picked) p.setAlpha(this.pickedA);
    if (on && this.picked.length > 0) this.scene.tweens.add({ targets: this.picked, alpha: BLINK_A, duration: STAGE_MS.blink, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  /** 波の揺れ（u は −1〜1。毎コマ数を書くだけ） */
  sway(u: number): void {
    this.root.y = this.g.boatY + BOB_PX * u;
  }

  destroy(): void {
    this.scene.tweens.killTweensOf([this.ring, this.glow, this.root, ...this.picked]);
    this.root.destroy();
  }

  private image(name: string, x: number, y: number, b: StorePaintBox): Phaser.GameObjects.Image {
    return this.scene.add.image(x, y, storeKey(name)).setOrigin(b.ox / b.w, b.oy / b.h).setDisplaySize(b.w, b.h);
  }
  /** 輪の下へ足す（足した順に手前） */
  private put(o: Phaser.GameObjects.Image): Phaser.GameObjects.Image {
    this.root.addAt(o, 1 + this.parts.length);
    this.parts.push(o);
    return o;
  }

  /** 手前の舷の魚雷: 4 本の艇は前後の 2 つ・6 本なら 3 つ。Mk 13 を積めば短く太い魚雷。選んだまだの魚雷の品は、その架台の 1 本だけを薄く見せる */
  private torpedoes(on: (id: string) => boolean, preview: BoatPiece | null): void {
    const look: StoreTorpLook = this.type === 'us_elco77' ? 'tube' : on('torp_mk13') ? 'short' : 'long';
    const rack = preview?.fit.look === 'rack' ? preview : null;
    STORE_RACK_X.forEach((x, i) => {
      const mine = rack !== null && Math.abs(rack.fit.x - x) < 1;
      if (!mine && i === 1 && !on('torp_rack6')) return;
      const t = this.put(this.image(`torp-${mine && rack.id === 'torp_mk13' ? 'short' : look}`, x, -storeSheer(x), STORE_TORP_BOX).setRotation(-storeDeckTilt(x)));
      t.setData('rack', true);
      if (mine) this.picked.push(t);
    });
  }

  /** 品 1 つ（架台の魚雷は torpedoes が置く） */
  private piece(p: BoatPiece): void {
    const f = p.fit;
    if (f.look === 'rack') return;
    if (f.look === 'crew') {
      const c = storeCrewSpot(this.type);
      this.put(this.image(`crew-${this.type}`, c.x, -c.y, STORE_CREW_BOX));
    } else if (f.look === 'dome') this.put(this.image('dome', f.x, -f.y, STORE_DOME_BOX));
    else {
      if (f.cut) this.put(this.image('cut', f.x, -f.cy, STORE_CUT_BOX));
      this.put(this.scene.add.image(f.x, -f.y, storeKey(`thumb-${p.artId}`)).setOrigin(0.5, 0.85).setDisplaySize(f.w, (f.w * 400) / 760).setFlipX(f.flip === true));
    }
  }

  /** 付く所の輪: まだは破線・付いていれば実線。自分の物は青・ほかは琥珀 */
  private drawRing(f: StoreFit, solid: boolean, mine: boolean): void {
    const c = mine ? STAGE_BLUE : STAGE_AMBER;
    const k = 1 / this.g.boatK;
    this.scene.tweens.killTweensOf([this.ring, this.glow]);
    this.glow.setPosition(f.x, -f.cy).setDisplaySize(f.rx * 2.7, f.ry * 3).setTint(c).setAlpha(solid ? 0.22 : 0.34);
    const g = this.ring.setPosition(f.x, -f.cy).setScale(1).setAlpha(1).clear().lineStyle(2.6 * k, c, 0.95);
    const rx = f.rx + 4 * k;
    const ry = f.ry + 4 * k;
    if (solid) {
      g.strokeEllipse(0, 0, rx * 2, ry * 2, 64);
      return;
    }
    for (const d of dashedEllipse(rx, ry, 9 * k, 6 * k)) {
      g.beginPath().moveTo(d[0]!, d[1]!);
      for (let i = 2; i < d.length; i += 2) g.lineTo(d[i]!, d[i + 1]!);
      g.strokePath();
    }
  }
}
