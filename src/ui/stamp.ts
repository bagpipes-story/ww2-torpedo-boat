// 命中と撃沈の印（v0.13.20）: 画面の中ほどの上に大きく「命中！」「撃沈！」（金）と相手の名。跳ねて出て、2 秒ほどで上へ薄れる。字は出る時だけ描く（動きは倍率と濃さだけ）。
import type Phaser from 'phaser';
import { STAMP_Y } from '../config/hud-dial-config';
import { DEPTH, GAME_WIDTH } from '../config/game-config';
import { hudTextStyle } from '../config/ui-config';
import { INK_GOLD, TXT_GOLD, TXT_IVORY, TXT_RIM } from '../config/hud-ink-config';
import type { HudFrame } from '../assets/hud-atlas-build';
import type { HudDrawable } from '../systems/hud-layer';
import type { HudPen } from '../systems/hud-pen';
import { isEn, pick } from '../i18n/lang';
import { STAMP_EN } from '../i18n/en/stamp';

export const STAMP_HIT_JA = '命中！';
export const STAMP_SUNK_JA = '撃沈！';
export const STAMP_KILL_JA = '撃破！';
/** 相手の名（core/hud-telemetry の TARGET_* の順） */
export const STAMP_TARGET_JA: readonly string[] = ['駆逐艦', '輸送船', '戦艦', '重巡', '軽巡', '水上機母艦', '大発', '旗艦'];
export const STAMP_HIT = 0;
export const STAMP_SUNK = 1;
export const STAMP_KILL = 2;

const LIFE_S = [2.1, 3, 2.1] as const;
const BIG_PX = 58;

export class Stamp implements HudDrawable {
  private readonly big: Phaser.GameObjects.Text;
  private readonly sub: Phaser.GameObjects.Text;
  private readonly glow: HudFrame;
  private kind = STAMP_HIT;
  private leftS = 0;
  private ageS = 0;
  private half = 0;

  constructor(scene: Phaser.Scene, pen: HudPen) {
    const x = GAME_WIDTH / 2;
    const st = (px: number, color: string, w: number): Phaser.Types.GameObjects.Text.TextStyle => ({ ...hudTextStyle(px, color), fontStyle: 'bold', stroke: TXT_RIM, strokeThickness: w, padding: { x: 2, y: 2 } });
    this.big = scene.add.text(x, STAMP_Y, '', st(BIG_PX, TXT_GOLD, 9)).setOrigin(0.5).setDepth(DEPTH.hud + 2).setVisible(false);
    this.sub = scene.add.text(x, STAMP_Y + 46, '', st(24, TXT_IVORY, 6)).setOrigin(0.5).setDepth(DEPTH.hud + 2).setVisible(false);
    this.glow = pen.frameOf('glow');
  }

  get shown(): boolean {
    return this.leftS > 0;
  }

  /** 出す: 種類・相手（TARGET_*）・何本目／沈む本数（出さなければ 0） */
  fire(kind: number, target: number, n = 0, of = 0): void {
    if (kind === STAMP_HIT && this.leftS > 0 && this.kind !== STAMP_HIT && this.ageS < 1.4) return; // 撃沈の印を同じ斉射の命中で消さない
    this.kind = kind;
    this.leftS = LIFE_S[kind]!;
    this.ageS = 0;
    this.big.setText(kind === STAMP_SUNK ? pick(STAMP_SUNK_JA, STAMP_EN.sunk) : kind === STAMP_KILL ? pick(STAMP_KILL_JA, STAMP_EN.kill) : pick(STAMP_HIT_JA, STAMP_EN.hit));
    const name = (isEn() ? STAMP_EN.target : STAMP_TARGET_JA)[target] ?? '';
    this.sub.setText(of > 1 && kind === STAMP_HIT ? `${name}  ${n}/${of}` : name);
    this.half = Math.max(this.big.width, this.sub.width) / 2;
    this.big.setVisible(true);
    this.sub.setVisible(true);
  }

  tick(dtS: number): void {
    if (this.leftS <= 0) return;
    this.leftS -= dtS;
    this.ageS += dtS;
    if (this.leftS <= 0) {
      this.big.setVisible(false);
      this.sub.setVisible(false);
      return;
    }
    const a = Math.min(1, this.leftS / 0.5);
    const pop = this.ageS < 0.16 ? 1.5 - 0.62 * (this.ageS / 0.16) : this.ageS < 0.28 ? 0.88 + 0.12 * ((this.ageS - 0.16) / 0.12) : 1;
    const y = STAMP_Y - (1 - a) * 16;
    this.big.setScale(pop).setAlpha(a * Math.min(1, this.ageS / 0.06)).setY(y);
    this.sub.setAlpha(a * Math.min(1, Math.max(0, (this.ageS - 0.12) / 0.12))).setY(y + 46);
  }

  draw(p: HudPen): void {
    if (this.leftS <= 0) return;
    const x = GAME_WIDTH / 2;
    const a = Math.min(1, this.leftS / 0.5);
    const open = Math.min(1, this.ageS / 0.22);
    const y = STAMP_Y - (1 - a) * 16 + 4;
    const burst = Math.max(0, 1 - this.ageS / 0.5);
    p.imgXY(this.glow, x, y + 10, (this.half * 3.4) / this.glow.w, 2.7, 0x02060d, 0.62 * a);
    p.imgXY(this.glow, x, y, (this.half * (3 + burst)) / this.glow.w, 1.6, INK_GOLD, (0.16 + 0.3 * burst) * a);
    const len = (this.kind === STAMP_SUNK ? 190 : 130) * open;
    for (let s = -1; s <= 1; s += 2) {
      const x0 = x + s * (this.half + 18);
      p.line(x0, y, x0 + s * len, y, 3, INK_GOLD, 0.95 * a, 0);
      if (this.kind === STAMP_SUNK) for (let i = -1; i <= 1; i += 2) p.line(x0, y + i * 8, x0 + s * len * 0.62, y + i * 8, 2, INK_GOLD, 0.6 * a, 0);
    }
  }

  destroy(): void {
    this.big.destroy();
    this.sub.destroy();
  }
}
