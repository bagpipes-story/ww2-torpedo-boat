// 夜明けの帯（v0.6.1。spec §8.3。v0.13.20 で「夜の計器」の姿に）: 画面の中ほどの上に、日の印（空襲なら機の印）・大きい見出し・説明 2 行までを DAWN_BANNER_MS だけ出す。夜明けのラッチで 1 回だけ。
// 板は敷かない（海と敵を隠さない）: 字のうしろの柔らかい暗がりと、見出しの両脇へ伸びる細い線だけ。命中の印（ui/stamp）と同じ作り。
// §7: Text 3 つは HUD の create で 1 回だけ作る。文を組むのは出す瞬間の 1 回（ui/dawn-lines の dawnBannerLines）。毎フレームは濃さ（alpha）だけで、tween は使わない。
// v0.6.11 S5（jp_03。spec-v0611-r2 §10.1「中央の帯 2 秒」）: 空襲下の退避の予告（波の予告と、もう一度来る編隊の予告し直し）も同じ帯に EVAC_BANNER_MS（ui/evac-lines の evacBannerLines。
// 予告の通し番号 t.evac.annSeq が変わったとき）。240 秒の帯は dawnBannerLines が「第1次の空襲が去った」にする。evac の無い任務は今のまま。
import Phaser from 'phaser';
import { DAWN_BANNER_FADE_MS, DAWN_BANNER_MS } from '../config/dawn-config';
import { DEPTH, GAME_WIDTH } from '../config/game-config';
import { hudTextStyle } from '../config/ui-config';
import { INK_AMBER, INK_RED, TXT_AMBER, TXT_IVORY, TXT_RED, TXT_RIM } from '../config/hud-ink-config';
import type { HudFrame } from '../assets/hud-atlas-build';
import type { BoatTelemetry } from '../core/boat-motion';
import { DAWN_AIR_ENEMY } from '../core/dawn-air';
import { EVAC_BANNER_MS } from '../config/evac-config';
import type { HudDrawable } from '../systems/hud-layer';
import type { HudPen } from '../systems/hud-pen';
import { dawnBannerLines } from './dawn-lines';
import { dawnBannerLinesEn } from './dawn-lines-en';
import { isEn } from '../i18n/lang';
import { evacBannerLines } from './evac-lines';
import { evacBannerLinesEn } from './evac-lines-en';

/** 印・見出し・説明 2 行の高さ（論理 px）と字の大きさ、両脇の線の長さ */
const ICON_Y = 160;
const LINE_Y: readonly number[] = [206, 246, 274];
const LINE_PX: readonly number[] = [40, 22, 22];
const RULE = 170;
/** 字の幅の限り（左の丸の右から技能の列の左まで。真ん中にそろえるので狭い側の 2 倍） */
const MAX_W = 2 * (GAME_WIDTH / 2 - 184);

export class DawnBanner implements HudDrawable {
  /** 見出しと説明 2 行 */
  private readonly texts: Phaser.GameObjects.Text[] = [];
  private readonly glow: HudFrame;
  private readonly veil: HudFrame;
  private readonly sun: HudFrame;
  private readonly plane: HudFrame;
  /** 出した（夜明けに 1 回だけ。HUD を作った時点で夜明けの後なら出さない） */
  private shown: boolean;
  /** 消える時刻 ms（0 は出していない）と、出た時刻・今の濃さ・警告か */
  private untilMs = 0;
  private fromMs = 0;
  private a = 0;
  private open = 0;
  private warn = false;
  /** 出している行の数 */
  private rows = 1;
  /** 見た空襲下の退避の予告の通し番号（v0.6.11 S5。HUD を作った時点の予告は出さない） */
  private seenAnn: number;

  constructor(scene: Phaser.Scene, pen: HudPen, alreadyReached: boolean, annSeq = 0) {
    this.shown = alreadyReached;
    this.seenAnn = annSeq;
    this.glow = pen.frameOf('glow');
    this.veil = pen.frameOf('veil');
    this.sun = pen.frameOf('sun');
    this.plane = pen.frameOf('plane');
    for (let i = 0; i < 3; i++) {
      const st = { ...hudTextStyle(LINE_PX[i]!, TXT_IVORY), ...(i === 0 ? { fontStyle: 'bold' } : {}), stroke: TXT_RIM, strokeThickness: i === 0 ? 8 : 5, padding: { x: 2, y: 2 } };
      this.texts.push(scene.add.text(GAME_WIDTH / 2, LINE_Y[i]!, '', st).setOrigin(0.5).setDepth(DEPTH.hud + 2).setVisible(false));
    }
  }

  /** 帯の下端（出ていなければ 0）と半分の幅（縁の印と命令の板が避ける） */
  get bottom(): number {
    return this.untilMs === 0 ? 0 : LINE_Y[Math.max(1, this.rows - 1)]! + 16;
  }
  get halfW(): number {
    return Math.max(200, this.texts[0]!.displayWidth / 2, this.texts[1]!.displayWidth / 2, this.texts[2]!.displayWidth / 2) + 14;
  }

  /** 毎フレーム: 夜明けに達した最初のフレームで出し、濃さを進める */
  refresh(t: BoatTelemetry, nowMs: number): void {
    if (!this.shown && t.dawn.reached) {
      this.shown = true;
      this.show(isEn() ? dawnBannerLinesEn(t) : dawnBannerLines(t), t.dawn.air === DAWN_AIR_ENEMY && t.dawn.strikeEnabled, nowMs);
    } else if (t.evac.enabled && t.evac.annSeq !== this.seenAnn) {
      this.seenAnn = t.evac.annSeq;
      if (t.evac.annKind !== 0) this.show(isEn() ? evacBannerLinesEn(t.evac) : evacBannerLines(t.evac), true, nowMs, EVAC_BANNER_MS);
    }
    this.update(nowMs);
  }

  /** lines は [見出し, 説明…]（3 行まで）。warn なら見出しを警告色に。ms は出す長さ（既定は夜明けの帯の DAWN_BANNER_MS） */
  show(lines: readonly string[], warn: boolean, nowMs: number, ms: number = DAWN_BANNER_MS): void {
    for (let i = 0; i < this.texts.length; i++) {
      const tx = this.texts[i]!;
      tx.setText(lines[i] ?? '').setVisible(i < lines.length).setAlpha(0);
      tx.setScale(Math.min(1, MAX_W / Math.max(1, tx.width))); // 英語の長い説明が左の丸に掛からない
      if (i === 0) tx.setColor(warn ? TXT_RED : TXT_AMBER);
    }
    this.warn = warn;
    this.rows = Math.min(this.texts.length, lines.length);
    this.fromMs = nowMs;
    this.untilMs = nowMs + ms;
    this.a = -1;
  }

  /** 始まりの 0.25 秒で現れ、終わりの DAWN_BANNER_FADE_MS で薄くし、時間が来たら隠す（濃さが変わったときだけ setAlpha） */
  update(nowMs: number): void {
    if (this.untilMs === 0) return;
    const left = this.untilMs - nowMs;
    if (left <= 0) {
      for (let i = 0; i < this.texts.length; i++) this.texts[i]!.setVisible(false);
      this.untilMs = 0;
      return;
    }
    this.open = Math.min(1, (nowMs - this.fromMs) / 420);
    const a = Math.min(1, (nowMs - this.fromMs) / 250, left / DAWN_BANNER_FADE_MS);
    if (a === this.a) return;
    this.a = a;
    for (let i = 0; i < this.texts.length; i++) this.texts[i]!.setAlpha(a);
  }

  draw(p: HudPen): void {
    if (this.untilMs === 0 || this.a <= 0) return;
    const ink = this.warn ? INK_RED : INK_AMBER;
    const x = GAME_WIDTH / 2;
    const wide = this.halfW - 14;
    const y0 = ICON_Y - 40;
    const y1 = LINE_Y[this.rows - 1]! + 42;
    p.imgXY(this.veil, x, (y0 + y1) / 2, (wide * 2.6 + 80) / this.veil.w, (y1 - y0) / this.veil.h, 0x02060d, 0.5 * this.a);
    p.img(this.glow, x, ICON_Y, ink, 0.34 * this.a, 1.1);
    p.img(this.warn ? this.plane : this.sun, x, ICON_Y, ink, this.a, 0.92);
    for (let s = -1; s <= 1; s += 2) {
      p.line(x + s * 30, ICON_Y, x + s * (30 + RULE * this.open), ICON_Y, 2.4, ink, 0.95 * this.a, 0);
    }
  }

  destroy(): void {
    for (const tx of this.texts) tx.destroy();
    this.texts.length = 0;
  }
}
