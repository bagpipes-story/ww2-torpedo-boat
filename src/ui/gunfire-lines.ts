// 「輸送船が炎上！」など（v0.9.1 IP1。37mm・40mm で輸送船を沈める＝systems/transport-gunfire）の 2 行目の出来事の時計と文。ui/strait-line-clock が 1 つ持ち、flags・shown を毎フレーム呼ぶ
// （ui/under-lines・barrage-lines と同じ作法: 2 行目に出ていた ms の和が GUNFIRE_EVENT_SHOW_MS に届くまで旗＝上の行に隠れている間は待つ）。
// 読むのはテレメトリの t.transportGunSeq（出来事の通し番号）と t.transportGunKind（TG_FIRE 炎上・TG_BLAST 燃料の誘爆・TG_BURNT 機関部炎上で沈む）だけ。番号が増えたら始め、出ている間に
// 増えたら文を替えて 4 秒を数え直す。重い組で輸送船を撃たない世界は番号が 0 のまま＝旗も 0（ほかの任務は 1 ビットも変わらない）。音の合図にしない（音の層はこのファイルを import しない）。
// Phaser・DOM を読まない。確保しない（文は決まった 3 つ）。
import { GUNFIRE_BLAST_JA, GUNFIRE_BURNT_JA, GUNFIRE_EVENT_SHOW_MS, GUNFIRE_FIRE_JA } from '../config/gunfire-hud-config';
import { HUD_COLOR_STRONG } from '../config/hud-text-config';
import type { BoatTelemetry } from '../core/boat-telemetry';
import { TG_BLAST, TG_FIRE } from '../core/transport-gunfire';
import type { HudLine } from './hud-lines';
import { MISSION_GUNFIRE_EVENT, MODE_FLAG_GUNFIRE_EVENT } from './mission-mode';
import { GUNFIRE_EN } from '../i18n/en/hud';

const FIRE_LINE: HudLine = { text: GUNFIRE_FIRE_JA, color: HUD_COLOR_STRONG };
const BLAST_LINE: HudLine = { text: GUNFIRE_BLAST_JA, color: HUD_COLOR_STRONG };
const BURNT_LINE: HudLine = { text: GUNFIRE_BURNT_JA, color: HUD_COLOR_STRONG };

/** 出来事の種類 → 2 行目の文 */
export function gunfireLine(kind: number): HudLine {
  return kind === TG_FIRE ? FIRE_LINE : kind === TG_BLAST ? BLAST_LINE : BURNT_LINE;
}

/** gunfireLine の英語（v0.11.0 S3a。us_02 の既定の Elco 80 の 40mm で出る＝共通の HUD） */
const FIRE_LINE_EN: HudLine = { text: GUNFIRE_EN.fire, color: HUD_COLOR_STRONG };
const BLAST_LINE_EN: HudLine = { text: GUNFIRE_EN.blast, color: HUD_COLOR_STRONG };
const BURNT_LINE_EN: HudLine = { text: GUNFIRE_EN.burnt, color: HUD_COLOR_STRONG };
export function gunfireLineEn(kind: number): HudLine {
  return kind === TG_FIRE ? FIRE_LINE_EN : kind === TG_BLAST ? BLAST_LINE_EN : BURNT_LINE_EN;
}

export class GunfireLineClock {
  /** 見た通し番号・出している種類（0 は無し）・始めた通し番号・出ていた ms の和・前のフレームに出ていた */
  private seenSeq = 0;
  kind = 0;
  private seq = 0;
  private onMs = 0;
  private onPrev = false;
  private prevShownMs = 0;
  /** 2 行目のキー（ui/mission-line-keys の lKey） */
  get key(): number {
    return this.seq;
  }

  /** 毎フレーム（モードを決める前）: MODE_FLAG_GUNFIRE_EVENT */
  flags(t: BoatTelemetry, _nowMs: number): number {
    if (t.transportGunSeq > this.seenSeq) {
      this.seenSeq = t.transportGunSeq;
      this.kind = t.transportGunKind;
      this.onMs = 0;
      this.seq++;
    }
    if (this.kind !== 0 && this.onMs >= GUNFIRE_EVENT_SHOW_MS) this.kind = 0;
    return this.kind !== 0 ? MODE_FLAG_GUNFIRE_EVENT : 0;
  }

  /** モードが決まった後（nowMs は flags と同じ時刻）: 前のフレームから今まで出ていた ms を足す */
  shown(mode: number, nowMs: number): void {
    if (this.onPrev) this.onMs += nowMs - this.prevShownMs;
    this.onPrev = mode === MISSION_GUNFIRE_EVENT;
    this.prevShownMs = nowMs;
  }
}
