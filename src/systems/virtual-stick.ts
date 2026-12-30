// 舵輪の指の受け口（docs/02 §5。v0.3.1 から左下に固定・v0.13.20 から絵は ui/helm-face が 1 枚の絵で描く）。
// 倒した方向が目標方位（画面上=北）、倒した量が目標速度（中立=停止、いっぱいで全速）。カメラは回転しないので画面の向き＝世界の方位。
// 原点の決め方（ハイブリッド）: 台座に触れればその中心が原点（縁に触れればすぐ倒した扱い＝固定スティックの直感）。
// 左半分の台座の外に触れればその点が原点（置いただけで動き出さない。v0.2.1 の「触れた点が中立」を残す）。つまみはどちらでも台座の上。
// 台座は動かさず、指が半径を越えてもつまみは縁で止まる（v0.2.1 実機: 台座が指についてくる方式は不評だった）。
// v0.13.20 舵の持ち越し: 離してから 0.45 秒の内に一時停止のまわりの丸（静音・全景など）を押せば、最後の命令を最大 1.5 秒続ける（丸を押しに行く間に艇が止まって曲がれなくなるのを防ぐ）。
// スティックに触れるか、［切替］・一時停止で終わる。離したままなら今までどおり中立＝停止。結果は共有 InputState に書く（確保しない）。
import Phaser from 'phaser';
import { GAME_WIDTH } from '../config/game-config';
import { STICK_DEAD_ZONE, STICK_FIXED_CENTER_X, STICK_FIXED_CENTER_Y, STICK_GRAB_RATIO, STICK_RADIUS } from '../config/ui-config';
import { stickToCommand, type InputState } from '../core/input-state';

/** 舵の持ち越し: 離してから丸を押すまでの限りと、続ける長さ（ms） */
export const HELM_HOLD_WINDOW_MS = 450;
export const HELM_HOLD_MAX_MS = 1500;

export class VirtualStick {
  /** つまみの論理座標（ui/helm-face が描く） */
  knobX = STICK_FIXED_CENTER_X;
  knobY = STICK_FIXED_CENTER_Y;
  /** 命令を持ち越している間 */
  holding = false;
  private pointerId = -1;
  private originX = 0;
  private originY = 0;
  private readonly tmp = new Phaser.Math.Vector2();
  private readonly cmd = { speed01: 0, headingDeg: NaN };
  private releasedAt = -Infinity;
  private holdUntil = 0;
  private readonly last = { speed01: 0, headingDeg: NaN, x: STICK_FIXED_CENTER_X, y: STICK_FIXED_CENTER_Y };

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly input: InputState,
  ) {
    scene.input.on(Phaser.Input.Events.POINTER_DOWN, this.onDown, this);
    scene.input.on(Phaser.Input.Events.POINTER_MOVE, this.onMove, this);
    scene.input.on(Phaser.Input.Events.POINTER_UP, this.onUp, this);
    scene.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.onUp, this);
  }

  /** 指が乗っている */
  get active(): boolean {
    return this.pointerId !== -1;
  }
  /** 命じている針路（度。無ければ NaN。キーボードの命令も含む） */
  get orderDeg(): number {
    return this.input.speed01 > 0 ? this.input.headingDeg : NaN;
  }
  /** 命じている速さ（0〜1。キーボードの命令も含む） */
  get order01(): number {
    return this.input.speed01;
  }

  /** ポインタの canvas 座標を HUD の論理座標へ（このシーンのカメラ基準） */
  private toLogical(p: Phaser.Input.Pointer): Phaser.Math.Vector2 {
    return this.scene.cameras.main.getWorldPoint(p.x, p.y, this.tmp);
  }

  private onDown(p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]): void {
    // ボタン（左半分の「一時停止」。v0.5.1）の上で始まった指はスティックにしない
    if (this.pointerId !== -1 || over.length > 0) return;
    const v = this.toLogical(p);
    if (v.x >= GAME_WIDTH / 2) return; // 右半分はボタン領域（v0.1.3〜）
    this.take(p, v);
  }

  private take(p: Phaser.Input.Pointer, v: Phaser.Math.Vector2): void {
    this.holding = false;
    this.pointerId = p.id;
    this.input.stickActive = true;
    if (this.onBase(v)) {
      // 台座の上: 台座の中心が原点。触れた位置がそのまま倒した量になる
      this.originX = STICK_FIXED_CENTER_X;
      this.originY = STICK_FIXED_CENTER_Y;
      this.applyFinger(v.x, v.y);
    } else {
      // 台座の外: 触れた点が原点（中立）。つまみは台座の上に描く
      this.originX = v.x;
      this.originY = v.y;
      this.knobX = STICK_FIXED_CENTER_X;
      this.knobY = STICK_FIXED_CENTER_Y;
      this.input.speed01 = 0;
      this.input.headingDeg = NaN;
    }
  }

  private onBase(v: { x: number; y: number }): boolean {
    const bx = v.x - STICK_FIXED_CENTER_X;
    const by = v.y - STICK_FIXED_CENTER_Y;
    const grab = STICK_RADIUS * STICK_GRAB_RATIO;
    return bx * bx + by * by <= grab * grab;
  }

  /** 再開の後の待ちが明けた時: もう台座に乗っている指をスティックにする（ui/battle-hud） */
  tryAdopt(p: Phaser.Input.Pointer): boolean {
    if (this.pointerId !== -1 || !p.isDown) return false;
    const v = this.toLogical(p);
    if (!this.onBase(v)) return false;
    this.take(p, v);
    return true;
  }

  /** 指の論理座標から、つまみの位置と目標方位・目標速度を更新する。つまみは台座の中心からの差で描き、縁（半径）で止める */
  private applyFinger(x: number, y: number): void {
    const dx = x - this.originX;
    const dy = y - this.originY;
    const len = Math.hypot(dx, dy);
    const k = len > STICK_RADIUS ? STICK_RADIUS / len : 1;
    this.knobX = STICK_FIXED_CENTER_X + dx * k;
    this.knobY = STICK_FIXED_CENTER_Y + dy * k;
    stickToCommand(dx, dy, STICK_RADIUS, STICK_DEAD_ZONE, this.cmd);
    this.input.speed01 = this.cmd.speed01;
    this.input.headingDeg = this.cmd.headingDeg;
  }

  private onMove(p: Phaser.Input.Pointer): void {
    if (p.id !== this.pointerId || !p.isDown) return;
    const v = this.toLogical(p);
    this.applyFinger(v.x, v.y);
  }

  private onUp(p: Phaser.Input.Pointer): void {
    if (p.id !== this.pointerId) return;
    const l = this.last;
    l.speed01 = this.input.speed01;
    l.headingDeg = this.input.headingDeg;
    l.x = this.knobX;
    l.y = this.knobY;
    this.cancel();
    this.releasedAt = this.scene.time.now;
  }

  /** 丸を押した: 離したばかりなら最後の命令を続ける */
  holdOrder(): void {
    const now = this.scene.time.now;
    if (this.pointerId !== -1 || this.holding || now - this.releasedAt > HELM_HOLD_WINDOW_MS || !(this.last.speed01 > 0)) return;
    this.holding = true;
    this.holdUntil = now + HELM_HOLD_MAX_MS;
    this.input.stickActive = true; // 偽のままだとキーボードの受け口が毎フレーム消す（systems/keyboard-input）
    this.input.speed01 = this.last.speed01;
    this.input.headingDeg = this.last.headingDeg;
    this.knobX = this.last.x;
    this.knobY = this.last.y;
  }

  /** 毎フレーム: 持ち越しの終わりだけ見る */
  update(): void {
    if (this.holding && this.scene.time.now >= this.holdUntil) this.cancel();
  }

  /** 持ち越しだけをやめる（［切替］。指が乗っていれば何もしない） */
  dropHold(): void {
    this.releasedAt = -Infinity;
    if (this.holding) this.cancel();
  }

  /** 離したことにする（一時停止でも。v0.5.1）。中立＝停止 */
  cancel(): void {
    this.pointerId = -1;
    this.holding = false;
    this.releasedAt = -Infinity;
    this.knobX = STICK_FIXED_CENTER_X;
    this.knobY = STICK_FIXED_CENTER_Y;
    this.input.stickActive = false;
    this.input.headingDeg = NaN;
    this.input.speed01 = 0;
  }

  destroy(): void {
    this.scene.input.off(Phaser.Input.Events.POINTER_DOWN, this.onDown, this);
    this.scene.input.off(Phaser.Input.Events.POINTER_MOVE, this.onMove, this);
    this.scene.input.off(Phaser.Input.Events.POINTER_UP, this.onUp, this);
    this.scene.input.off(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.onUp, this);
  }
}
