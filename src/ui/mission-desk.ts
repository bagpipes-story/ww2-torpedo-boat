// 任務の 2 行目の文（ui/mission-line が覚え書きに組む）→ 命令の板と上の 1 行（v0.13.20。分け方は ui/line-desk）。「今まさに危ない」はテレメトリの段から決める（文は読まない）。
// §7: 文・色・モード・危なさのどれかが変わった時だけ切り直す（毎フレームは比べるだけ）。
import { HOME_COLOR_TEXT, HUD_COLOR_WARN } from '../config/hud-text-config';
import { HUD_COLOR_KPI } from '../config/result-text-config';
import { AS_T_FALLING, AS_T_RUN } from '../core/air-strike';
import type { BoatTelemetry } from '../core/boat-telemetry';
import type { HudView } from '../core/hud-view';
import { SP_RUN } from '../core/seaplane';
import { INK_LINE_GOOD, INK_LINE_OWN, INK_LINE_PLAIN, INK_LINE_WARN, createDeskOut, deskOf, type DeskOut } from './line-desk';
import { LINE_GUIDE, LINE_NONE, LINE_ORDER, TONE_BAD, TONE_PLAIN, TONE_SLOW } from './line-level';
import { joinPieces, lineShape } from './line-split';
import type { LineBuffer } from './line-buffer';
import { MISSION_BATTERY, MISSION_EVAC, MISSION_PATROL_ATTACK, MISSION_PLANE_ATTACK, MISSION_RESCUE_EVENT, MISSION_STRIKE } from './mission-mode';
import { TurnCue } from './turn-cue';

const BOMB = /爆弾投下|Bomb away/;
const MINE = /^(機雷！|Mine!)/;

/** そのモードの赤い行が、今まさに落ちてくる・進路に入られた・照らされている時か */
export function dangerNow(mode: number, t: BoatTelemetry, text: string): boolean {
  switch (mode) {
    case MISSION_STRIKE: return t.dawn.threat === AS_T_FALLING || t.dawn.threat === AS_T_RUN;
    case MISSION_PATROL_ATTACK: return t.patrol.threat === AS_T_FALLING || t.patrol.threat === AS_T_RUN;
    case MISSION_PLANE_ATTACK: return t.planeBombAir || t.planePhase === SP_RUN || (t.planeFlareOn && !t.destroyerSunk);
    case MISSION_BATTERY: return t.batteryAlerted;
    case MISSION_EVAC: return BOMB.test(text);
    case MISSION_RESCUE_EVENT: return MINE.test(text);
    default: return false;
  }
}

export class MissionDesk {
  readonly out: DeskOut = createDeskOut();
  private readonly cue = new TurnCue();
  private raw = '';
  private color = '';
  private mode = -1;
  private danger = false;
  private actShape = '';
  private actS = 0;
  private held = false;
  /** 今 板に出す文（琥珀の「減速」は数秒で上の 1 行へ移る） */
  act = '';
  why = '';
  /** 赤い板か */
  get red(): boolean { return this.out.red; }
  line = '';
  kind = LINE_NONE;
  tone = TONE_PLAIN;

  constructor(private readonly buffer: LineBuffer) {}

  private read(mode: number, danger: boolean): void {
    const { buffer: b, out } = this;
    this.raw = b.text;
    this.color = b.color;
    this.mode = mode;
    this.danger = danger;
    const ink = b.color === HUD_COLOR_WARN ? INK_LINE_WARN : b.color === HUD_COLOR_KPI ? INK_LINE_GOOD : b.color === HOME_COLOR_TEXT ? INK_LINE_OWN : INK_LINE_PLAIN;
    deskOf({ mode, ink, danger, text: b.text }, out);
    const shape = lineShape(out.act);
    if (shape !== this.actShape) {
      this.actShape = shape;
      this.actS = 0;
      this.held = false;
    }
    this.put();
  }

  /** 板と行へ: 琥珀の「減速」は出しておく秒を過ぎたら、上の 1 行の琥珀に移る（舵輪の輪は出たまま） */
  private put(): void {
    const { out } = this;
    this.act = this.held ? '' : out.act;
    this.why = this.held ? '' : out.why;
    this.line = !this.held ? out.line : joinPieces([out.why, out.act, out.line].filter((s) => s !== ''));
    this.kind = this.held ? LINE_GUIDE : out.kind;
    this.tone = this.held && out.tone !== TONE_BAD ? TONE_SLOW : out.tone;
  }

  /** 毎フレーム（mission-line の refresh の後）。dt は実秒 */
  update(mode: number, t: BoatTelemetry, v: HudView, dt: number): void {
    const danger = dangerNow(mode, t, this.buffer.text);
    if (this.buffer.text !== this.raw || this.buffer.color !== this.color || mode !== this.mode || danger !== this.danger) this.read(mode, danger);
    const { out } = this;
    this.actS += dt;
    const held = out.act !== '' && this.actS > out.holdS;
    if (held !== this.held) {
      this.held = held;
      this.put();
    }
    this.cue.write(v, t, this.raw, this.act === '' ? 0 : LINE_ORDER, t.rudder);
  }
}
