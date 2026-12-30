// 曲がれの合図（v0.13.20）: 自艇のそばの板の「今する事」の文から、舵輪と自艇の脇の矢印の向きを決める（用意・どちらへでも・左・右・その方位へ）。
// 段ごとの決め（段の中では舵を読み直さない＝従っても矢印は反対へ跳ばない）:
//   「投下で転舵」＝用意: 両側に、動かず薄く。「爆弾投下！ 転舵！」＝投下の瞬間に 1 回だけ片側に決め、着弾か次の文まで変えない: 「旋回と逆へ」なら曲がっていた側の反対、ほかは爆弾の落ちる点（海の上の輪）の反対。
//   「爆撃進路！ 転舵でかわせ」（夜の水上機）＝今すぐどちらへでも。「南東へ全速で転舵」＝その方位（向けたら消え、大きく外れたらまた出る）。
// 文を読むのは文が変わった時だけ（正規表現は確保する＝§7）。任務（ui/mission-desk）と殴り込み（scenes/raid-hud-scene）が 1 つずつ持つ。
import type { BoatTelemetry } from '../core/boat-telemetry';
import { TURN_ANY, TURN_LEFT, TURN_NONE, TURN_READY, TURN_RIGHT, TURN_TO, type HudView } from '../core/hud-view';
import { wrapDeg180 } from '../core/units';
import { LINE_ORDER } from './line-level';
import { turnDegOf, wantsOpposite, wantsTurn } from './line-split';

/** 舵がこれより切れていれば「旋回中」・艇首の動きを覚えておくフレーム数（固定ステップの無いフレームをまたぐ） */
const TURNING = 0.12;
const YAW_FRAMES = 6;
/** その方位へ向いた（矢印を消す）・また外れた（出し直す）の開き（度） */
const ON_COURSE = { in: 14, out: 28 } as const;
/** 爆撃の段の文（読むだけ）: 投下を待つ・今すぐかわす・落ちてくる */
const BOMB_READY = /投下で転舵|次の爆撃進路で転舵|転舵の用意|[Tt]urn at (?:the )?drop|Turn on its next run|Ready to turn/;
const BOMB_RUN = /爆撃進路|Bomb run/;
const BOMB_DROP = /爆弾投下|Bomb away|Bomb at the/;

export class TurnCue {
  private text = '';
  private turn = false;
  private deg = NaN;
  /** 用意・今すぐ（どちらへでも）と、落ちてくる段か */
  private phase = TURN_NONE;
  private drop = false;
  private opposite = false;
  /** この段で決めた片側（決める前は TURN_NONE） */
  private side = TURN_NONE;
  private lastDeg = NaN;
  private yaw = 0;
  private still = 0;
  /** 言われた方位へ向けた（板が静かになる。ui/mission-desk） */
  obeyed = false;

  private read(text: string): void {
    this.text = text;
    this.turn = wantsTurn(text);
    this.deg = this.turn ? turnDegOf(text) : NaN;
    this.obeyed = false;
    this.side = TURN_NONE;
    this.drop = BOMB_DROP.test(text);
    this.phase = BOMB_READY.test(text) ? TURN_READY : BOMB_RUN.test(text) ? TURN_ANY : TURN_NONE;
    this.opposite = wantsOpposite(text);
  }

  /** 毎フレーム。t は任務だけ（殴り込みは null）。rudder は今の舵（右が正）。kind が LINE_ORDER でなければ矢印は無し・次の命令で決め直す */
  write(v: HudView, t: BoatTelemetry | null, text: string, kind: number, rudder: number): void {
    v.turn = TURN_NONE;
    this.watch(v.headingDeg);
    if (kind !== LINE_ORDER) {
      this.text = '';
      this.obeyed = false;
      return;
    }
    if (text !== this.text) this.read(text);
    if (!this.turn) return;
    if (!Number.isNaN(this.deg)) {
      this.obeyed = Math.abs(wrapDeg180(this.deg - v.headingDeg)) < (this.obeyed ? ON_COURSE.out : ON_COURSE.in);
      if (this.obeyed) return; // 言われた方へ向けた: 矢印は消え、板は静かになる（できたと分かる）
      v.turn = TURN_TO;
      v.turnDeg = this.deg;
      return;
    }
    if (this.drop && this.side === TURN_NONE) this.side = this.pick(v, t, rudder);
    v.turn = this.drop ? this.side : this.phase;
  }

  /** 投下の瞬間の片側 */
  private pick(v: HudView, t: BoatTelemetry | null, rudder: number): number {
    const turning = this.yaw !== 0 ? this.yaw : Math.abs(rudder) > TURNING ? Math.sign(rudder) : 0;
    if (this.opposite && turning !== 0) return turning > 0 ? TURN_LEFT : TURN_RIGHT;
    const off = t?.hud ? wrapDeg180(t.hud.bombDeg - v.headingDeg) : NaN;
    // 輪が真っ直ぐ前か後ろなら、もう切っている側・帰投の側
    if (Math.abs(off) > 1 && Math.abs(off) < 179) return off > 0 ? TURN_LEFT : TURN_RIGHT;
    if (turning !== 0) return turning > 0 ? TURN_RIGHT : TURN_LEFT;
    return wrapDeg180(v.homeDeg - v.headingDeg) < 0 ? TURN_LEFT : TURN_RIGHT;
  }

  /** 艇首がどちらへ動いているか（投下の瞬間の旋回の向き。固定ステップの無いフレームでは前の答え） */
  private watch(deg: number): void {
    const d = Number.isNaN(this.lastDeg) ? 0 : wrapDeg180(deg - this.lastDeg);
    this.lastDeg = deg;
    if (Math.abs(d) > 0.01) {
      this.yaw = Math.sign(d);
      this.still = 0;
    } else if (++this.still > YAW_FRAMES) this.yaw = 0;
  }
}
