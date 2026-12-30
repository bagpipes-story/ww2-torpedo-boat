// 任務の 2 行目の文（ui/mission-line が覚え書きに組む）→ 下の知らせの窓（v0.13.20）。ほかの計器がもう出している事（命中・撃破の数・弾倉の残り）は落とし、段と調子を決める。
// §7: 文が変わった時だけ切り直す（毎フレームは比べるだけ）。
import { HUD_COLOR_WARN } from '../config/hud-text-config';
import { HUD_COLOR_KPI } from '../config/result-text-config';
import type { BoatTelemetry } from '../core/boat-telemetry';
import type { HudView } from '../core/hud-view';
import type { Lamp } from './lamp';
import { lampKindOf } from './lamp-kind';
import { LAMP_NONE, TONE_BAD, TONE_GOOD, TONE_HOME, TONE_PLAIN } from './lamp-level';
import type { LineBuffer } from './line-buffer';
import { gunNews, quietNews } from './line-split';
import { MISSION_BARGE_RUN, MISSION_CALL, MISSION_GUN, MISSION_NORMAL } from './mission-mode';
import { TurnCue } from './turn-cue';

/** ［任務］の行がいつも出している事（僚艇の HP） */
const SHOWN = / [・·] (僚艇 HP|VIP boat HP) \d+/;
const URGENT = /減速|沿岸砲！|kt 以下|[Ss]low|guns!/;

export class MissionLamp {
  private readonly cue = new TurnCue();
  private raw = '';
  private color = '';
  private mode = -1;
  private text = '';
  private kind = LAMP_NONE;
  private tone = TONE_PLAIN;

  constructor(private readonly lamp: Lamp, private readonly line: LineBuffer) {}

  private read(mode: number): void {
    const { line } = this;
    this.raw = line.text;
    this.color = line.color;
    this.mode = mode;
    const warn = line.color === HUD_COLOR_WARN || (mode === MISSION_GUN && URGENT.test(line.text)); // 交換の間も浅瀬と沿岸砲は大きく
    this.text = mode === MISSION_NORMAL ? quietNews(line.text) : mode === MISSION_GUN || mode === MISSION_BARGE_RUN ? gunNews(line.text) : line.text.replace(SHOWN, '');
    this.kind = lampKindOf(mode, warn, this.text);
    this.tone = mode === MISSION_CALL ? TONE_HOME : warn ? TONE_BAD : line.color === HUD_COLOR_KPI ? TONE_GOOD : TONE_PLAIN;
  }

  /** 毎フレーム（mission-line の refresh の後）。dt は実秒 */
  update(mode: number, t: BoatTelemetry, v: HudView, dt: number): void {
    if (this.line.text !== this.raw || this.line.color !== this.color || mode !== this.mode) this.read(mode);
    this.lamp.update(this.text, this.kind, this.tone, dt);
    this.cue.write(v, t, this.text, this.kind, t.rudder);
  }
}
