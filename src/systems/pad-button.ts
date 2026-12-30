// 押す盤 1 つの指の受け口（v0.13.20。systems/hold-button の後の形）: 絵は持たない（ui/pad-faces が HUD の 1 枚の絵で描く）。見えない四角（Zone）で受け、当たりは呼ぶ側の式。
// 押下は盤の上で、離しは同じ指ならどこでも拾う。iOS が指を取り上げた時（touchcancel。ホームの払い・通知の引き下ろし）は「離した」と数えない＝撃たない・煙を張らない（押している旗だけは戻す）。
// 出だしの armMs は受けない（前の画面の「出撃」の 2 度押し）。adopt が真の盤は、その間から押したままの指を armMs の終わりで引き継ぐ（機銃だけ。魚雷と扇は引き継がない）。§7: 確保は作る時だけ。
import Phaser from 'phaser';

export interface PadHandlers {
  /** 押した（指の論理座標） */
  down?: (x: number, y: number) => void;
  /** 指が動いた */
  move?: (x: number, y: number) => void;
  /** 離した（押していた実秒）。cancelled は指を取り上げられた・一時停止で取り消した */
  up?: (holdS: number, cancelled: boolean) => void;
}

export interface PadOptions {
  readonly armMs?: number;
  readonly adopt?: boolean;
  readonly name?: string;
}

export class PadButton {
  /** 押している見た目 0〜1（滑らかに。ui/pad-faces が読む） */
  press01 = 0;
  /** 断られた押しの揺れの残り ms */
  shakeMs = 0;
  private readonly zone: Phaser.GameObjects.Zone;
  private pointer: Phaser.Input.Pointer | null = null;
  private pointerId = -1;
  private pressedAt = -1;
  private armed: boolean;
  private waiting: Phaser.Input.Pointer | null = null;
  private readonly armTimer: Phaser.Time.TimerEvent | null;
  private readonly tmp = new Phaser.Math.Vector2();

  constructor(
    private readonly scene: Phaser.Scene,
    /** 当たりの外接の四角（論理 px） */
    private readonly box: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number },
    /** 点が当たりか（論理座標） */
    private readonly hit: (x: number, y: number) => boolean,
    private readonly on: PadHandlers,
    private readonly opts: PadOptions = {},
  ) {
    const w = box.x1 - box.x0;
    const h = box.y1 - box.y0;
    this.zone = scene.add.zone(box.x0 + w / 2, box.y0 + h / 2, w, h).setDepth(1);
    if (opts.name !== undefined) this.zone.setName(opts.name);
    this.zone.setInteractive(new Phaser.Geom.Rectangle(0, 0, w, h), (_a: unknown, x: number, y: number) => hit(box.x0 + x, box.y0 + y));
    this.armed = opts.armMs === undefined;
    this.armTimer = opts.armMs === undefined ? null : scene.time.delayedCall(opts.armMs, () => this.arm());
    this.zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, this.onDown, this);
    scene.input.on(Phaser.Input.Events.POINTER_MOVE, this.onMove, this);
    scene.input.on(Phaser.Input.Events.POINTER_UP, this.onUp, this);
    scene.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.onUp, this);
  }

  get pressed(): boolean {
    return this.pointerId !== -1;
  }
  get heldS(): number {
    return this.pointerId === -1 ? 0 : (this.scene.time.now - this.pressedAt) / 1000;
  }

  private arm(): void {
    this.armed = true;
    const p = this.waiting;
    this.waiting = null;
    if (p && p.isDown && this.opts.adopt) this.take(p);
  }

  /** 一時停止の後の待ちが明けた時に、もう押している指を引き継ぐ（ui/battle-hud が呼ぶ。adopt の盤だけ） */
  tryAdopt(p: Phaser.Input.Pointer): boolean {
    if (!this.opts.adopt || !this.armed || this.pressed || !p.isDown) return false;
    const v = this.at(p);
    if (!this.hit(v.x, v.y)) return false;
    this.take(p);
    return true;
  }

  private at(p: Phaser.Input.Pointer): Phaser.Math.Vector2 {
    return this.scene.cameras.main.getWorldPoint(p.x, p.y, this.tmp);
  }

  private take(p: Phaser.Input.Pointer): void {
    this.pointer = p;
    this.pointerId = p.id;
    this.pressedAt = this.scene.time.now;
    const v = this.at(p);
    this.on.down?.(v.x, v.y);
  }

  private onDown(p: Phaser.Input.Pointer): void {
    if (this.pointerId !== -1) return;
    if (!this.armed) {
      this.waiting = p;
      return;
    }
    this.take(p);
  }

  private onMove(p: Phaser.Input.Pointer): void {
    if (p.id !== this.pointerId || !this.on.move) return;
    const v = this.at(p);
    this.on.move(v.x, v.y);
  }

  private onUp(p: Phaser.Input.Pointer): void {
    if (this.waiting === p) this.waiting = null;
    if (this.pointerId === -1 || p.id !== this.pointerId) return;
    this.release(p.wasCanceled);
  }

  private release(cancelled: boolean): void {
    const holdS = this.heldS;
    this.pointerId = -1;
    this.pointer = null;
    this.pressedAt = -1;
    this.on.up?.(holdS, cancelled);
  }

  /** 押しかけを取り消す（一時停止・指の取り上げ） */
  cancel(): void {
    if (this.pointerId !== -1) this.release(true);
  }

  /** 断られた（使えない時の押し） */
  deny(): void {
    this.shakeMs = 220;
  }

  /** 毎フレーム: 見た目の時計だけ */
  tick(dtMs: number): void {
    const to = this.pressed ? 1 : 0;
    this.press01 += (to - this.press01) * Math.min(1, dtMs / (to === 1 ? 35 : 90));
    if (Math.abs(to - this.press01) < 0.01) this.press01 = to;
    if (this.shakeMs > 0) this.shakeMs = Math.max(0, this.shakeMs - dtMs);
  }

  /** 断りの揺れの横のずれ px */
  get shakeX(): number {
    return this.shakeMs > 0 ? Math.sin((this.shakeMs / 220) * Math.PI * 5) * 4 * (this.shakeMs / 220) : 0;
  }

  destroy(): void {
    this.zone.off(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, this.onDown, this);
    this.scene.input.off(Phaser.Input.Events.POINTER_MOVE, this.onMove, this);
    this.scene.input.off(Phaser.Input.Events.POINTER_UP, this.onUp, this);
    this.scene.input.off(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.onUp, this);
    this.armTimer?.remove(false);
    this.zone.destroy();
  }
}
