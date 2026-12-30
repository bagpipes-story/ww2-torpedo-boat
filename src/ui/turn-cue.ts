// 曲がれの合図（v0.13.20）: 自艇のそばの板の「今する事」の文から、舵輪と自艇の脇の矢印の向きを決める（どちらへでも・左・右・その方位へ）。
// 文を読むのは文が変わった時だけ（正規表現は確保する＝§7）。毎フレームは覚えた結果と、舵の向き・爆弾の段だけを見る。任務（scenes/hud-scene）と殴り込み（scenes/raid-hud-scene）が 1 つずつ持つ。
import { AS_T_FALLING, AS_T_RUN } from '../core/air-strike';
import type { BoatTelemetry } from '../core/boat-telemetry';
import { TURN_ANY, TURN_LEFT, TURN_NONE, TURN_RIGHT, TURN_TO, type HudView } from '../core/hud-view';
import { wrapDeg180 } from '../core/units';
import { LINE_ORDER } from './line-level';
import { turnDegOf, wantsOpposite, wantsTurn } from './line-split';

/** 舵がこれより切れていれば「旋回中」（逆へ） */
const TURNING = 0.12;
/** その方位へ向いた（矢印を消す）・また外れた（出し直す）の開き（度） */
const ON_COURSE = { in: 14, out: 28 } as const;
/** 爆撃の段の文（読むだけ） */
const BOMB_RUN = /投下|進路|Bomb/;
const BOMB_DROP = /投下|Bomb/;

export class TurnCue {
  private text = '';
  private turn = false;
  private deg = NaN;
  private bomb = false;
  private drop = false;
  private opposite = false;
  private onCourse = false;

  private read(text: string): void {
    this.text = text;
    this.turn = wantsTurn(text);
    this.deg = this.turn ? turnDegOf(text) : NaN;
    this.onCourse = false;
    this.bomb = BOMB_RUN.test(text);
    this.drop = BOMB_DROP.test(text);
    this.opposite = wantsOpposite(text);
  }

  /** t は任務だけ（殴り込みは null）。rudder は今の舵（右が正） */
  write(v: HudView, t: BoatTelemetry | null, text: string, kind: number, rudder: number): void {
    v.turn = TURN_NONE;
    if (kind !== LINE_ORDER) return;
    if (text !== this.text) this.read(text);
    if (!this.turn) return;
    if (!Number.isNaN(this.deg)) {
      this.onCourse = Math.abs(wrapDeg180(this.deg - v.headingDeg)) < (this.onCourse ? ON_COURSE.out : ON_COURSE.in);
      if (this.onCourse) return; // 言われた方へ向けた: 板は残し、矢印は消える（できたと分かる）
      v.turn = TURN_TO;
      v.turnDeg = this.deg;
      return;
    }
    const falling = t === null || t.dawn.threat === AS_T_FALLING || t.dawn.threat === AS_T_RUN || t.planeBombAir || t.patrol.threat === AS_T_FALLING || t.evac.enabled || this.bomb;
    if (!falling) return;
    v.turn = Math.abs(rudder) > TURNING && (this.opposite || this.drop) ? (rudder > 0 ? TURN_LEFT : TURN_RIGHT) : TURN_ANY;
  }
}
