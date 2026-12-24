// ストアの「艇の装備」の札の帯（v0.13.7）: 札が全部入れば並べるだけ、入らなければ丸ごとの札だけを見せて横に払う（左右の端のボタンに隠れた数）。押しと払いの見分け・止まる所・選んだ札を見せる動きの
// 規則は core/store-strip（純粋）。ここは指の出来事を渡し、札の x を書く。払いと滑りの間は確保なし（§7）。
// 押しは指を離した時に決まる（払える帯は横に 18 px 動けば払い＝選ばない。帯の上か下へ滑らせて離してもやめた事になる）。払った勢いで滑っている間に触れれば止まるだけ、選んだ札を見せる動き（と端のボタンの 1 ページ）の間の押しはふつうの押し＝離せば続きへ滑る
// （途中で止めると選んだ札が隠れたままになる）。道具と試験が札の rect に出す座標の無い down／up は押しとみなす。
import Phaser from 'phaser';
import { DEPTH } from '../config/game-config';
import { STORE_BG } from '../config/store-layout-config';
import { GEAR_CAP as P, GEAR_CARD, GEAR_LINE, STAGE_AMBER, STAGE_BLUE, STAGE_COL, STAGE_M } from '../config/store-stage-config';
import { STRIP_LIGHT_MS, STRIP_SETTLE_MS, STRIP_Y0, STRIP_Y1, StripDrag, stripCardX, stripClamp, stripGeo, stripHidden, stripPage, stripReveal, type StripGeo } from '../core/store-strip';
import type { StoreGearCard } from './store-gear-card';
import { StoreLabel } from './store-label';
import { storeTap } from './store-moment';

const BG = parseInt(STORE_BG.slice(1), 16);
const OFF_A = 0.35;
type Ptr = Phaser.Input.Pointer;
const num = (v: number | undefined): number => v ?? NaN;

/** 端のボタン（硝子の板と矢印・隠れている数） */
interface Cap {
  readonly dir: -1 | 1;
  readonly x: number;
  readonly hit: Phaser.GameObjects.Zone;
  readonly g: Phaser.GameObjects.Graphics;
  readonly n: StoreLabel;
}

export class StoreGearStrip {
  readonly geo: StripGeo;
  /** 払った px（滑りの tween が書く） */
  px = 0;
  private first = 0;
  private sel = -1;
  private readonly drag: StripDrag;
  private gliding = false;
  /** 払った勢いで滑っている（触れれば止まるだけ） */
  private flung = false;
  private readonly back: Phaser.GameObjects.Zone;
  private readonly lit: Phaser.GameObjects.Rectangle;
  private litTimer?: Phaser.Time.TimerEvent;
  /** 押している札（光らせる物。無ければ −1） */
  private held = -1;
  private readonly caps: Cap[] = [];
  /** 払っている間だけ、端のボタンの下で札を隠す板 */
  private readonly plates: Phaser.GameObjects.Rectangle[] = [];
  private readonly line: Phaser.GameObjects.Rectangle[] = [];
  private capDown = 0;

  /** cards は札の並びの順。onPick は並びの番号 */
  constructor(private readonly scene: Phaser.Scene, private readonly width: number, private readonly cards: readonly StoreGearCard[], first: number, private readonly onPick: (k: number) => void) {
    this.geo = stripGeo(width, cards.length);
    this.drag = new StripDrag(this.geo);
    this.first = stripClamp(this.geo, first);
    this.px = this.first * this.geo.pitch;
    const z = DEPTH.hud;
    const h = STRIP_Y1 - STRIP_Y0;
    this.back = scene.add.zone(width / 2, STRIP_Y0 + h / 2, width, h).setDepth(z - 0.5).setInteractive();
    this.listen(this.back, -1);
    cards.forEach((c, k) => this.listen(c.rect, k));
    this.lit = scene.add.rectangle(0, GEAR_CARD.y + GEAR_CARD.h / 2, this.geo.w, GEAR_CARD.h, 0xffffff, 0.12).setDepth(z + 1.5).setVisible(false);
    if (this.geo.scroll) this.ends(z);
    scene.input.on(Phaser.Input.Events.POINTER_MOVE, this.onMove, this);
    scene.input.on(Phaser.Input.Events.POINTER_UP, this.onUp, this);
    scene.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.onUp, this);
    this.lay();
  }

  /** 札 k を選ぶ（枠と、見える所までの最小の動き）。now は動かさずに置く。head は種類の頭の札（種類のボタンと開いた時だけ）＝その札を左端へ、札 k が見えなければその先まで */
  select(k: number, now: boolean, head = this.first): void {
    if (this.sel !== k) {
      this.cards[this.sel]?.select(false);
      this.cards[k]?.select(true);
      this.sel = k;
    }
    this.glide(stripReveal(this.geo, head, k), now);
  }

  /** 左端の札の番号（滑っている間は止まる先） */
  scroll(): number {
    return this.first;
  }

  destroy(): void {
    this.scene.tweens.killTweensOf(this);
    this.litTimer?.remove(false);
    this.scene.input.off(Phaser.Input.Events.POINTER_MOVE, this.onMove, this);
    this.scene.input.off(Phaser.Input.Events.POINTER_UP, this.onUp, this);
    this.scene.input.off(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.onUp, this);
    for (const c of this.cards) c.destroy();
    for (const c of this.caps) {
      c.hit.destroy();
      c.g.destroy();
      c.n.destroy();
    }
    for (const o of [this.back, this.lit, ...this.plates, ...this.line]) o.destroy();
    this.caps.length = this.plates.length = this.line.length = 0;
  }

  // ---- 指 ----
  private listen(o: Phaser.GameObjects.GameObject, k: number): void {
    o.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, (p: Ptr) => this.onDown(p, k));
    o.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, this.onUp, this);
  }

  private onDown(p: Ptr, k: number): void {
    if (this.drag.active) return;
    const lit = (this.held = this.drag.down(p.id, num(p.worldX), num(p.downTime), k, this.px, this.gliding && this.flung));
    if (this.gliding) this.halt();
    this.litTimer?.remove(false);
    this.litTimer = undefined;
    if (lit >= 0) this.litTimer = this.scene.time.delayedCall(STRIP_LIGHT_MS, () => this.light(lit));
  }

  private onMove(p: Ptr): void {
    if (!this.drag.active) return;
    const drags = this.drag.move(p.id, num(p.worldX), num(p.moveTime), num(p.worldY));
    if (this.drag.left) this.light(-1);
    else if (!this.litTimer) this.light(this.held); // 札の外から戻った
    if (!drags) return;
    this.px = this.drag.scroll;
    this.moving(true);
    this.lay();
  }

  private onUp(p: Ptr): void {
    if (!this.drag.active) return;
    const k = this.drag.up(p.id, num(p.worldX), num(p.upTime), p.wasCanceled, num(p.worldY));
    if (this.drag.active) return; // 別の指
    this.light(-1);
    if (k >= 0) {
      storeTap();
      this.onPick(k);
    } else if (this.geo.scroll) this.glide(this.drag.moved ? this.drag.settle() : this.first, false, true);
  }

  /** 触れている札が明るくなる（60 ms 後。払いになれば消える） */
  private light(k: number): void {
    this.litTimer?.remove(false);
    this.litTimer = undefined;
    this.lit.setVisible(k >= 0);
    if (k >= 0) this.lit.x = stripCardX(this.geo, k, this.px) + this.geo.w / 2;
  }

  // ---- 動き ----
  private glide(first: number, now: boolean, flung = false): void {
    this.first = stripClamp(this.geo, first);
    this.flung = flung;
    const to = this.first * this.geo.pitch;
    this.scene.tweens.killTweensOf(this);
    this.gliding = !now && Math.abs(to - this.px) > 0.5;
    this.mark();
    if (!this.gliding) {
      this.px = to;
      this.moving(false);
      this.lay();
      return;
    }
    this.moving(true);
    this.scene.tweens.add({ targets: this, px: to, duration: STRIP_SETTLE_MS, ease: 'Cubic.easeOut', onUpdate: this.lay, callbackScope: this, onComplete: () => { this.gliding = false; this.moving(false); this.lay(); } });
  }
  /** 滑っている途中に触れた: その場で止める（離した時に、払った勢いなら近い札へ・ほかは前の行き先へ） */
  private halt(): void {
    this.scene.tweens.killTweensOf(this);
    this.gliding = false;
  }

  private moving(v: boolean): void {
    for (const p of this.plates) p.setVisible(v);
  }

  /** 札の x と見える札・位置の線 */
  private lay(): void {
    const { x0, k, pitch, w, n } = this.geo;
    const right = x0 + k * pitch;
    for (let i = 0; i < n; i++) {
      const x = stripCardX(this.geo, i, this.px);
      this.cards[i]!.place(x, x > x0 - w && x < right - 1, x > x0 - 1 && x + w < right, x > -1 && x + w < this.width + 1);
    }
    const thumb = this.line[1];
    if (thumb) thumb.x = GEAR_LINE.x + ((this.width - 2 * GEAR_LINE.x) * Math.max(0, Math.min(this.geo.maxFirst, this.px / pitch))) / n;
  }

  // ---- 端のボタンと位置の線（払う帯だけ） ----
  private ends(z: number): void {
    const W = this.width;
    const cy = GEAR_CARD.y + GEAR_CARD.h / 2;
    for (const x of [35, W - 35]) this.plates.push(this.scene.add.rectangle(x, STRIP_Y0 + 68, 70, 136, BG, 1).setDepth(z + 2).setVisible(false));
    const room = W - 2 * GEAR_LINE.x;
    this.line.push(this.scene.add.rectangle(GEAR_LINE.x, GEAR_LINE.y, room, GEAR_LINE.h, STAGE_BLUE, 0.2).setOrigin(0, 0).setDepth(z + 1));
    this.line.push(this.scene.add.rectangle(GEAR_LINE.x, GEAR_LINE.y, (room * this.geo.k) / this.geo.n, GEAR_LINE.h, STAGE_BLUE, 0.9).setOrigin(0, 0).setDepth(z + 1.1));
    for (const dir of [-1, 1] as const) {
      const x = dir < 0 ? STAGE_M : W - STAGE_M - P.w;
      const hit = this.scene.add.zone(x + P.w / 2, cy, P.hitW, P.hitH).setDepth(z + 2.5).setInteractive();
      hit.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => { this.capDown = dir; });
      hit.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, (p: Ptr) => this.onCap(p, dir));
      const n = new StoreLabel(this.scene, x + P.w / 2, GEAR_CARD.y + P.countDy, P.countPx, STAGE_COL.soft, { align: 'center', v: 'mid', depth: z + 2.3 });
      this.caps.push({ dir, x, hit, g: this.scene.add.graphics().setDepth(z + 2.2).setPosition(x, GEAR_CARD.y), n });
    }
  }

  /** 端のボタン: 1 枚を残して 1 ページ（隠れた札が無い側は押せない） */
  private onCap(p: Ptr, dir: -1 | 1): void {
    const mine = this.capDown === dir && !p.wasCanceled && !this.drag.active;
    this.capDown = 0;
    const to = stripPage(this.geo, this.first, dir);
    if (!mine || to === this.first) return;
    storeTap();
    this.glide(to, false);
  }

  /** 端のボタンの見た目（隠れている数・選んだ札が隠れている側は琥珀） */
  private mark(): void {
    if (this.caps.length === 0) return;
    const h = stripHidden(this.geo, this.first, this.sel);
    for (const c of this.caps) {
      const n = c.dir < 0 ? h.left : h.right;
      const here = c.dir < 0 ? h.selLeft : h.selRight;
      const a = n > 0 ? 1 : OFF_A;
      const col = here ? STAGE_AMBER : 0xdbe9f6;
      const g = c.g.clear().setAlpha(a);
      g.fillStyle(0x071220, 0.8).fillRect(0, 0, P.w, GEAR_CARD.h).lineStyle(2, here ? STAGE_AMBER : STAGE_BLUE, here ? 0.95 : 0.42).strokeRect(0, 0, P.w, GEAR_CARD.h);
      const m = P.w / 2;
      g.lineStyle(4, col, 1).beginPath().moveTo(m - c.dir * 7, P.chevronDy - 15).lineTo(m + c.dir * 7, P.chevronDy).lineTo(m - c.dir * 7, P.chevronDy + 15).strokePath();
      c.n.show(n > 0).set(`+${n}`, Infinity, 0, here ? STAGE_COL.amber : STAGE_COL.soft);
    }
  }
}
