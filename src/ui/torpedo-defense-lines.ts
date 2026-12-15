// 「魚雷が敵の銃撃で爆発」（v0.10.0 S0b Part B。史実モードの魚雷への射撃＝systems/torpedo-defense。文は設計の既定）の 2 行目の出来事の時計と文、Result の 1 行。
// ui/strait-line-clock が 1 つ持ち、flags・shown を毎フレーム呼ぶ（ui/barrage-lines と同じ作法: 2 行目に出ていた ms の和が TORPEDO_DEFENSE_EVENT_SHOW_MS に届くまで旗＝上の行に隠れている間は待つ。
// 出ている間に次の魚雷が壊されれば 4 秒を数え直す・通し番号は変えない＝setText しない）。読むのはテレメトリの数 t.torpedoesShotDown だけ。史実モードでない世界は数が 0 のまま＝旗も 0
// （ほかの世界は 1 ビットも変わらない）。音の合図にしない（音の層はこのファイルを import しない。爆発の音は絵の水中爆発が鳴らす）。Phaser・DOM を読まない。確保は Result の文を組む時だけ。
import { TORPEDO_DEFENSE_EVENT_SHOW_MS, TORPEDO_DEFENSE_LINE_JA, TORPEDO_DEFENSE_RESULT_JA } from '../config/torpedo-defense-hud-config';
import { HUD_COLOR_WARN } from '../config/hud-text-config';
import type { BoatTelemetry } from '../core/boat-telemetry';
import type { HudLine } from './hud-lines';
import { MISSION_TDEF_EVENT, MODE_FLAG_TDEF_EVENT } from './mission-mode';
import { torpedoDefenseResultEn } from '../i18n/en/result';
import { TORPEDO_DEFENSE_EN } from '../i18n/en/hud';

/** 2 行目の文（警告の色＝自艇の魚雷が当たらずに終わった知らせ。「近すぎて船体の下を通過」と同じ色） */
export const TORPEDO_DEFENSE_LINE: HudLine = { text: TORPEDO_DEFENSE_LINE_JA, color: HUD_COLOR_WARN };
export const TORPEDO_DEFENSE_LINE_EN: HudLine = { text: TORPEDO_DEFENSE_EN, color: HUD_COLOR_WARN }; // 英語（v0.11.0 S5。i18n/en/hud）

/** Result の 1 行（壊された魚雷が 1 本以上の夜だけ。ui/result-body が魚雷の行の後に出す） */
export function torpedoDefenseResultLineJa(destroyed: number): string {
  return `${TORPEDO_DEFENSE_RESULT_JA} ${destroyed} 本`;
}

/** torpedoDefenseResultLineJa の英語（v0.11.0 S3b。Result の本文。2 行目の出来事の行は S5） */
export function torpedoDefenseResultLineEn(destroyed: number): string {
  return torpedoDefenseResultEn(destroyed);
}

export class TorpedoDefenseLineClock {
  /** 見た数・出している・始めた通し番号・出ていた ms の和・前のフレームに出ていた */
  private seenCount = 0;
  private active = false;
  private seq = 0;
  private onMs = 0;
  private onPrev = false;
  private prevShownMs = 0;
  /** 2 行目のキー（ui/mission-line-keys の lKey） */
  get key(): number {
    return this.seq;
  }

  /** 毎フレーム（モードを決める前）: MODE_FLAG_TDEF_EVENT */
  flags(t: BoatTelemetry, _nowMs: number): number {
    const n = t.torpedoesShotDown;
    if (n > this.seenCount) {
      this.seenCount = n;
      if (!this.active) {
        this.active = true;
        this.seq++;
      }
      this.onMs = 0;
    }
    if (this.active && this.onMs >= TORPEDO_DEFENSE_EVENT_SHOW_MS) this.active = false;
    return this.active ? MODE_FLAG_TDEF_EVENT : 0;
  }

  /** モードが決まった後（nowMs は flags と同じ時刻）: 前のフレームから今まで出ていた ms を足す */
  shown(mode: number, nowMs: number): void {
    if (this.onPrev) this.onMs += nowMs - this.prevShownMs;
    this.onPrev = mode === MISSION_TDEF_EVENT;
    this.prevShownMs = nowMs;
  }
}
