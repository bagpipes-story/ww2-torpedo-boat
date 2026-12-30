// 殴り込みモード（v0.10.1 S1a。CLAUDE.md §2「殴り込みモード」）の戦闘の世界の持ち主（Phaser 非依存の部分。tests/raid-battle が node で回す）: 模擬と同じ世界（core/raid-world の
// createRaidWorld・stepRaidWorld）を固定ステップで進め（倍速は core/control-toggles の boostedFrames＝1 フレームに世界の 1 回分を 2 回）、HUD の入力（InputState）を乗っている隊へ渡す。
// 乗り換えの規則（設計の既定・ユーザー未確認。ユーザーの決め U-A1「指揮＋乗り換え」の形）:
// - 人はいつも 1 隊に乗っている（初めは第 1 隊）。乗っただけでは隊は艦隊の全体方針のまま動く（カメラはその隊長艇を追う）。
// - スティックに触れるか魚雷か機銃を撃った瞬間に、その隊を人の操縦にする（core/raid-units の raidSetManual）。以後スティックの針路と倒し量（静音は静音の上限まで縮める＝systems/world-boat と
//   同じ）が隊長艇の指令（僚艇は続く）。魚雷はタップで戦える艇がみな今の艇首の向きへ 1 本、長押しで扇 2〜4 本。機銃は押している間、戦える艇がみな撃つ＝陽動の閃光の規則で遠くの敵に見つかる
//   （艦には効かない。core/raid-manual）。煙幕は乗っている隊の煙幕（方針で動いている間も張れる）。
// - ［切替］は次の乗れる隊（番号の順に回る）へ。降りた隊は方針に戻る（撃ちかけの手撃ちの斉射は捨てる）。乗れる隊が 1 つだけなら、その隊を方針に戻すだけ。
// - 乗っている隊の艇がみな沈むか海域を出れば、次の乗れる隊へ自動で移る。
// - 全体方針「自動」が夜の間に方針を替えたら出来事の行で知らせる（v0.10.1 IP1。寄る前の隊が向きを変える理由が分かるように）。
// - 一時停止の画面で全体方針を替えられる（v0.10.1 S1b・ユーザーの決め U-A2。setDoctrine＝core/raid-doctrine の raidSetDoctrine。寄る前の隊の役から替わる）。替えたら出来事の行で知らせる。
// 決着の後は入力を捨てる。世界の状態は入力の消費（固定ステップの前）でだけ書く＝同じ入力の列なら同じ夜。
import { RAID_EVENT_RING } from '../config/raid-hud-config';
import { MAX_STEPS_PER_FRAME } from '../config/step-config';
import { boostFactorOf, boostedFrames } from '../core/control-toggles';
import { engineCap01 } from '../core/engine-trouble';
import { FixedStepper } from '../core/fixed-stepper';
import { discardFireInput, releaseLostSquad, type InputState } from '../core/input-state';
import { RAID_DOCTRINE_AUTO } from '../core/raid-data';
import { raidSetDoctrine } from '../core/raid-doctrine';
import { RAID_EV_AUTO, RAID_EV_BOARD, RAID_EV_DAWN_RUSH, RAID_EV_DOCTRINE, RAID_EV_DOCTRINE_SET, RAID_EV_MANUAL, createRaidEventLog, pushRaidEvent, type RaidEventLog } from '../core/raid-events';
import { raidLeaderOf, raidLeaveSquad, raidManualFire, raidManualGun, raidManualGunRelease, raidNextSquad, raidSquadBoardable } from '../core/raid-manual';
import type { RaidEndNote } from '../core/raid-progress';
import type { RaidStoreNote } from '../core/raid-allies';
import { RAID_END_NONE, type RaidForce, type RaidSetup, type RaidWorld } from '../core/raid-types';
import { raidSetManual } from '../core/raid-units';
import { createRaidWorld, stepRaidWorld } from '../core/raid-world';
import { startSmoke } from '../core/smoke';
import { RaidFxBridge } from './raid-fx-bridge';
import { RaidStrikeFeed } from './raid-strike-feed';

/** HUD からの頼み（夜の終わりの板のボタン。raid-scene が読んで動く。v0.10.1 S1b: 次の面へ・編成へ） */
export const RAID_REQ_NONE = 0;
export const RAID_REQ_RETRY = 1;
export const RAID_REQ_TITLE = 2;
export const RAID_REQ_NEXT = 3;
export const RAID_REQ_MENU = 4;

export class RaidBattle {
  readonly w: RaidWorld;
  readonly fx: RaidFxBridge;
  readonly events: RaidEventLog;
  /** 印・狙った艦・撃たれた向きの写し（v0.13.20。読むだけ） */
  readonly strikes: RaidStrikeFeed;
  /** 乗っている隊（-1 は乗れる隊が無い） */
  boarded = -1;
  /** カメラが追う点（乗っている隊の隊長艇。いなくなれば最後の点のまま）と、その艇首（見越しの向き） */
  readonly anchor = { x: 0, y: 0, headingDeg: 0 };
  /** HUD からの頼み（RAID_REQ_*） */
  request = RAID_REQ_NONE;
  /** 夜の終わりの面の進み（v0.10.1 S1b。raid-scene が決着を見た時に 1 回だけ systems/raid-storage で記録して書く。結果の板が読む。まだなら null） */
  endNote: RaidEndNote | null = null;
  /** 夜の終わりにストアへ足した点（v0.10.2。ユーザーの決め U-A7。endNote と同じフレームで 1 回だけ。結果の板が読む。まだなら null） */
  storeNote: RaidStoreNote | null = null;
  private readonly stepper: FixedStepper;
  /** 倍速の 2 回目を止める命中スローは殴り込みには無い（boostedFrames の読み口） */
  private readonly noSlow = { slowMoLeftS: 0 };
  /** 静音の上限 / 全速（スティックの倒し量を縮める倍率） */
  private readonly silentCap: number;

  constructor(setup: RaidSetup, force: RaidForce, seed: number, private readonly input: InputState) {
    this.events = createRaidEventLog(RAID_EVENT_RING);
    this.fx = new RaidFxBridge(this.events, force.squads);
    this.w = createRaidWorld(setup, force, seed, this.fx);
    this.fx.w = this.w;
    this.strikes = this.fx.strikes = new RaidStrikeFeed(this.w);
    if (this.w.air !== null) this.w.air.fx = this.fx; // v0.10.4 S2: 夜の水上機の出来事（水上機のいる面だけ）
    this.stepper = new FixedStepper(setup.stepS, MAX_STEPS_PER_FRAME);
    this.silentCap = engineCap01(setup.boat);
    this.board(raidNextSquad(this.w, -1));
    this.refreshAnchor();
  }

  /** 1 フレーム（realDt は実秒）。世界の 1 回分（入力の消費 → 固定ステップ）を回し（倍速は 2 回）、カメラの点を直す。戻りは回した回数 */
  frame(realDt: number): number {
    const n = boostedFrames(this.input.fastOn, boostFactorOf(this.input), this.noSlow, this.sub, realDt);
    this.refreshAnchor();
    this.strikes.update(this.boarded);
    return n;
  }

  private readonly sub = (realDt: number): void => {
    this.consumeInput();
    this.stepper.advance(realDt, this.step);
  };

  /**
   * 固定ステップ 1 回。全体方針「自動」が夜の間に方針を替えたら知らせる（v0.10.1 IP1: 寄る前の隊の役と進路が替わる。一時停止の画面で方針を替えた時は知らせない＝ここの前後だけを比べる）。
   * 夜明けの締め切りで待っていた隊が初めて突撃したら 1 回知らせる（v0.10.3 IP2）
   */
  private readonly step = (): void => {
    const w = this.w;
    const before = w.autoPick;
    const rushed = !Number.isNaN(w.dawnRushS);
    stepRaidWorld(w);
    if (w.doctrine === RAID_DOCTRINE_AUTO && w.autoPick !== before) pushRaidEvent(this.events, RAID_EV_DOCTRINE, w.autoPick, 0, w.nowS);
    if (!rushed && !Number.isNaN(w.dawnRushS)) pushRaidEvent(this.events, RAID_EV_DAWN_RUSH, 0, 0, w.nowS);
  };

  /**
   * 全体方針を替える（v0.10.1 S1b。一時停止の画面＝ユーザーの決め U-A2。世界が止まっている間に 1 回）。寄る前の隊の役は次の固定ステップで割り振り直す。
   * 決着の後・同じ方針は何もしない（false）。替えたら出来事の行で知らせる
   */
  setDoctrine(d: number): boolean {
    const w = this.w;
    if (w.end !== RAID_END_NONE || w.doctrine === d) return false;
    raidSetDoctrine(w, d);
    pushRaidEvent(this.events, RAID_EV_DOCTRINE_SET, d, 0, w.nowS);
    return true;
  }

  /** 乗る（前の隊は方針に戻す） */
  private board(next: number): void {
    const prev = this.boarded;
    if (prev >= 0 && prev !== next) raidLeaveSquad(this.w, prev);
    this.boarded = next;
    this.fx.boarded = next; // v0.10.4 S2b: 乗っている隊への水上機の警告
    if (next >= 0) pushRaidEvent(this.events, RAID_EV_BOARD, next, 0, this.w.nowS);
  }

  /** ［切替］: 次の乗れる隊へ。ほかに無ければ乗っている隊を方針に戻すだけ */
  private switchSquad(): void {
    const w = this.w;
    releaseLostSquad(this.input); // 機銃を押したままの乗り換え: 命じる針路の無い次の隊を方針から引き抜かない（その場で止まる）
    const next = raidNextSquad(w, this.boarded);
    if (next >= 0 && next !== this.boarded) this.board(next);
    else if (next >= 0 && w.squads[next]!.manual) {
      raidLeaveSquad(w, next);
      pushRaidEvent(this.events, RAID_EV_AUTO, next, 0, w.nowS);
    }
  }

  /** HUD の入力を世界へ（固定ステップの前に 1 回分） */
  private consumeInput(): void {
    const w = this.w;
    const input = this.input;
    raidManualGunRelease(w); // v0.10.4 S2b: 対空は押している間だけ（下の raidManualGun が押していれば書き直す）
    if (w.end !== RAID_END_NONE) {
      discardFireInput(input);
      input.smokeTap = false;
      input.switchTap = false;
      return;
    }
    if (this.boarded < 0 || !raidSquadBoardable(w.squads[this.boarded]!)) {
      const next = raidNextSquad(w, this.boarded);
      if (next !== this.boarded) this.board(next);
      releaseLostSquad(input); // 沈んだ隊に命じ続けていた舵と機銃で、次の隊を方針から引き抜かない（止まって撃たれる）
    }
    if (input.switchTap) {
      input.switchTap = false;
      this.switchSquad();
    }
    const i = this.boarded;
    if (i < 0) {
      discardFireInput(input);
      input.smokeTap = false;
      return;
    }
    const sq = w.squads[i]!;
    const fire = input.fireTap || !Number.isNaN(input.fireSalvoSpreadDeg) || input.gunHeld;
    if (!sq.manual && (fire || input.stickActive || input.speed01 > 0 || !Number.isNaN(input.headingDeg))) {
      raidSetManual(w, i, true);
      pushRaidEvent(this.events, RAID_EV_MANUAL, i, 0, w.nowS);
    }
    if (sq.manual) {
      sq.manualInput.headingDeg = input.headingDeg;
      sq.manualInput.speed01 = input.silentOn ? input.speed01 * this.silentCap : input.speed01;
    }
    if (input.fireTap) {
      input.fireTap = false;
      raidManualFire(w, i, 1);
    }
    if (!Number.isNaN(input.fireSalvoSpreadDeg)) {
      const n = input.fireSalvoCount;
      discardFireInput(input);
      raidManualFire(w, i, n);
    }
    if (input.gunHeld) raidManualGun(w, i); // 押している間（離しても閃光は flash_hold_s 残る）
    if (input.smokeTap) {
      input.smokeTap = false;
      startSmoke(sq.smoke, w.setup.smoke);
    }
  }

  /** 乗っている隊の隊長艇の点と艇首をカメラの点へ（いなければ前の点のまま） */
  private refreshAnchor(): void {
    const sq = this.boarded >= 0 ? this.w.squads[this.boarded] : undefined;
    const lead = sq ? raidLeaderOf(sq) : null;
    if (lead === null) return;
    this.anchor.x = lead.state.x;
    this.anchor.y = lead.state.y;
    this.anchor.headingDeg = lead.state.headingDeg;
  }
}
