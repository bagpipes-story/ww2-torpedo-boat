// ストアの「艇の装備」の札 1 枚（v0.13.7）: 品の絵・短い名・下の帯（交換できる値段 = 琥珀／足りない値段 = 灰と財布の割合／装着中 = 青と印／外している／まだのご褒美 = 金の杯と 13 の升）・枠・「次」。
// 絵は後から来る（1 コマに 1 枚描く＝assets/store-art-queue）。横へ払う間は place が x を書くだけ。枠と帯を描き直すのは選んだ時だけ（§7）。
import Phaser from 'phaser';
import { STORE_GLOW_PX, ensureSparks } from '../assets/store-spark-art';
import { STORE_THUMB_W, storeKey } from '../assets/store-art-queue';
import { addTrophyImage } from '../assets/trophy-art';
import { DEPTH } from '../config/game-config';
import { STORE_NEXT_JA } from '../config/store-gear-config';
import { GEAR_CARD as C, STAGE_AMBER, STAGE_BLUE, STAGE_COL, STAGE_GOLD, STAGE_MS, type StageRect } from '../config/store-stage-config';
import { STRIP_Y0, STRIP_Y1 } from '../core/store-strip';
import { STORE_STAGE_EN } from '../i18n/en/store-stage';
import { pick } from '../i18n/lang';
import { StoreLabel, StoreNextTag } from './store-label';

/** can = 今の点で交換できる／short = 足りない／on = 装着中／off = 外している／reward = まだのご褒美 */
export type GearCardKind = 'can' | 'short' | 'on' | 'off' | 'reward';
export interface GearCardSpec {
  readonly id: string;
  readonly name: string;
  readonly kind: GearCardKind;
  /** 帯の字（値段・装着中・n/13） */
  readonly text: string;
  /** 点 ÷ 値段（short の時） */
  readonly ratio: number;
  readonly done: number;
  readonly total: number;
  /** 次の目標（一番安いまだの品） */
  readonly next: boolean;
  readonly w: number;
}

const BLACK = 0x050b14;
const TOP: Readonly<Record<GearCardKind, number>> = { can: 0x2c2a2b, short: 0x111d2b, on: 0x123451, off: 0x111d2b, reward: 0x2c2410 };
const GLOW = { r: 0.62, ry: 56, dy: 30, on: 0x4d9ae0, warm: 0xffb765 } as const;
const STATE: Readonly<Record<GearCardKind, { px: number; dy: number; color: string; bold?: boolean; flat?: boolean }>> = {
  can: { px: 19, dy: 16, color: STAGE_COL.price, bold: true, flat: true },
  short: { px: 18, dy: 13, color: STAGE_COL.soft },
  on: { px: 17, dy: 15, color: STAGE_COL.blue },
  off: { px: 17, dy: 15, color: STAGE_COL.soft },
  reward: { px: 18, dy: 12, color: STAGE_COL.gold, bold: true },
};
const CUP = 21;
const DIM_NAME = '#b4c3d2';

export class StoreGearCard {
  /** 触る所（道具と試験は座標の無い pointerdown／up を出す） */
  readonly rect: Phaser.GameObjects.Rectangle;
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly glow: Phaser.GameObjects.Image;
  private readonly front: Phaser.GameObjects.Graphics;
  private readonly name: StoreLabel;
  private readonly state: StoreLabel;
  private readonly cup: Phaser.GameObjects.Image | null;
  private readonly tag: StoreNextTag | null;
  private thumb: Phaser.GameObjects.Image | null = null;
  private x = NaN;
  private seen = true;
  private said = true;
  private sel = false;

  constructor(private readonly scene: Phaser.Scene, private readonly s: GearCardSpec) {
    const z = DEPTH.hud;
    this.rect = scene.add.rectangle(0, (STRIP_Y0 + STRIP_Y1) / 2, s.w, STRIP_Y1 - STRIP_Y0, 0, 0).setDepth(z).setName(`card-${s.id}`).setInteractive();
    this.back = scene.add.graphics().setDepth(z + 0.1).setY(C.y);
    this.back.fillGradientStyle(TOP[s.kind], TOP[s.kind], BLACK, BLACK, 0.95).fillRect(0, 0, s.w, C.h);
    // にじみは札の外へ出さない（絵の画素で切り抜く）
    const gw = 2 * GLOW.r * s.w;
    const k = STORE_GLOW_PX / gw;
    const kv = STORE_GLOW_PX / (2 * GLOW.ry);
    this.glow = scene.add.image(0, C.y + GLOW.dy, ensureSparks(scene).glow).setDisplaySize(gw, 2 * GLOW.ry).setTint(s.kind === 'on' ? GLOW.on : GLOW.warm).setBlendMode(Phaser.BlendModes.ADD).setDepth(z + 0.15);
    this.glow.setCrop(((gw - s.w) / 2) * k, (GLOW.ry - GLOW.dy) * kv, s.w * k, STORE_GLOW_PX);
    this.front = scene.add.graphics().setDepth(z + 0.3).setY(C.y);
    this.name = new StoreLabel(scene, 0, C.y + C.nameDy, C.namePx, s.kind === 'short' ? DIM_NAME : STAGE_COL.text, { bold: true, v: 'bottom' });
    this.name.set(s.name, s.w - 2 * C.nameDx, 16 / C.namePx);
    const st = STATE[s.kind];
    this.state = new StoreLabel(scene, 0, C.y + C.stripDy + st.dy, st.px, st.color, { v: 'mid', align: s.kind === 'reward' ? 'left' : 'center', bold: st.bold === true, flat: st.flat === true });
    this.state.set(s.text, s.w - 12, 16 / st.px);
    this.cup = s.kind === 'reward' ? addTrophyImage(scene, 0, C.y + C.stripDy + 1, CUP, z + 1) : null;
    this.tag = s.next ? new StoreNextTag(scene, pick(STORE_NEXT_JA, STORE_STAGE_EN.next)) : null;
    this.draw();
  }

  /** 札の左端の x と見え方（払っている間は毎回。同じなら何もしない）: seen は一部でも見える・whole は丸ごと見える（触れるのは丸ごとの札だけ）・words は字を出すか（画面の外へ出る字は出さない） */
  place(x: number, seen: boolean, whole: boolean, words: boolean): void {
    if (seen !== this.seen) {
      this.seen = seen;
      this.back.visible = this.glow.visible = this.front.visible = seen;
      if (this.thumb) this.thumb.visible = seen;
      if (this.cup) this.cup.visible = seen;
    }
    if (words !== this.said) {
      this.said = words;
      this.name.show(words);
      this.state.show(words);
      this.tag?.show(words);
    }
    this.rect.visible = whole;
    if (x === this.x) return;
    this.x = x;
    const { w } = this.s;
    const cx = x + w / 2;
    this.rect.x = cx;
    this.back.x = this.front.x = x;
    this.glow.x = cx;
    if (this.thumb) this.thumb.x = cx;
    this.name.move(x + C.nameDx);
    this.state.move(this.s.kind === 'reward' ? cx - 12 : this.s.kind === 'on' ? cx + 8 : cx);
    if (this.cup) this.cup.x = cx - 40;
    this.tag?.place(x + w - 4 - this.tag.width, C.y + 4);
  }

  /** 絵が描けた（fresh ＝ 今描けた → 薄くから） */
  art(key: string, fresh: boolean): void {
    if (this.thumb) return;
    const a = this.lit ? 1 : 0.55;
    this.thumb = this.scene.add.image(this.x + this.s.w / 2, C.y + C.floorDy, storeKey(key)).setOrigin(0.5, 0.85).setDisplaySize(STORE_THUMB_W, (STORE_THUMB_W * 400) / 760).setDepth(DEPTH.hud + 0.2).setVisible(this.seen).setAlpha(fresh ? 0 : a);
    if (fresh) this.scene.tweens.add({ targets: this.thumb, alpha: a, duration: STAGE_MS.thumbIn });
  }

  select(on: boolean): void {
    if (on === this.sel) return;
    this.sel = on;
    this.draw();
    if (!this.thumb) return;
    this.scene.tweens.killTweensOf(this.thumb);
    this.thumb.setAlpha(this.lit ? 1 : 0.55);
  }

  /** 札の枠（交換の白い光） */
  get box(): StageRect {
    return { x: this.x, y: C.y, w: this.s.w, h: C.h };
  }

  destroy(): void {
    if (this.thumb) this.scene.tweens.killTweensOf(this.thumb);
    for (const o of [this.rect, this.back, this.glow, this.front, this.thumb, this.cup]) o?.destroy();
    this.name.destroy();
    this.state.destroy();
    this.tag?.destroy();
  }

  /** 明るく見せる札（交換できる・自分の物・ご褒美・選んだ札） */
  private get lit(): boolean {
    return this.sel || this.s.kind !== 'short';
  }

  private draw(): void {
    const { w, kind } = this.s;
    const g = this.front.clear();
    const y = C.stripDy;
    const h = C.stripH;
    this.glow.setAlpha(this.lit ? 0.34 : 0.12);
    this.name.color(this.lit ? STAGE_COL.text : DIM_NAME);
    g.fillGradientStyle(0x040911, 0x040911, 0x040911, 0x040911, 0, 0, 0.95, 0.95).fillRect(0, 48, w, 48);
    if (kind === 'can') {
      g.fillStyle(this.sel ? 0xf2b04c : 0x4a3414, 1).fillRect(0, y, w, h);
      if (!this.sel) g.fillStyle(STAGE_AMBER, 0.8).fillRect(0, y, w, 2);
      this.state.color(this.sel ? STAGE_COL.ink : STAGE_COL.price);
    } else if (kind === 'short') {
      g.fillStyle(0x080f19, 0.95).fillRect(0, y, w, h);
      g.fillStyle(0xf2b04c, 0.2).fillRect(0, y + h - 4, w, 4).fillStyle(0xc98f3c, 1).fillRect(0, y + h - 4, w * this.s.ratio, 4);
      this.state.color(this.sel ? STAGE_COL.text : STAGE_COL.soft);
    } else if (kind === 'reward') {
      g.fillStyle(0x281e08, 0.95).fillRect(0, y, w, h);
      const n = this.s.total;
      const cw = (w - 12 - 2 * (n - 1)) / Math.max(1, n);
      for (let i = 0; i < n; i++) g.fillStyle(STAGE_GOLD, i < this.s.done ? 1 : 0.22).fillRect(6 + i * (cw + 2), y + h - 6, cw, 4);
    } else {
      g.fillStyle(kind === 'on' ? 0x143c60 : 0x121a24, 0.95).fillRect(0, y, w, h);
      if (kind === 'on') drawCheck(g, w / 2 - this.state.width / 2 - 6, y + 15, 6, 3);
    }
    const [c, a] = this.sel ? [STAGE_AMBER, 1] : kind === 'reward' ? [STAGE_GOLD, 0.55] : kind === 'on' ? [STAGE_BLUE, 0.7] : [0xa8cdf0, 0.36];
    g.lineStyle(this.sel ? C.frameOn : C.frame, c, a).strokeRect(0, 0, w, C.h);
  }
}

/** 印「✓」（青） */
export function drawCheck(g: Phaser.GameObjects.Graphics, x: number, y: number, s: number, lw: number): void {
  g.lineStyle(lw, STAGE_BLUE, 1).beginPath().moveTo(x - s, y).lineTo(x - s * 0.25, y + s * 0.75).lineTo(x + s, y - s * 0.8).strokePath();
}
