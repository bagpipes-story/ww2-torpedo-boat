// 上中央の「任務の行」（v0.8.5 IP7。v0.13.20 から画面のいちばん上の 1 行）: 成否に関わる数（救助の数・残存・上陸・揚陸・撃破・報告・僚艇の HP）を、
// 知らせ・呼びかけに替えられずにいつも出す（実機 2 回目「成否判定に関わる任務メッセージと通常メッセージは段落分けて表示」・実機 3 回目「シナリオの任務メッセージはDday同様に分けて表示」）。
// 板（囲い・塗り）は無し（実機 3 回目「文字の色はそのままで良いですが、囲いと塗りつぶしは不要です」）。色は任務の橙（達成で青・未達で警告の色）のまま、札は小さく薄く・数は太く一段明るく（ui/line-runs の taskRuns）。
// 置き場所と色は config/objective-hud-config、任務ごとの文とキーは ui/objective-specs（救助は ui/rescue-texts）。成否の数の無い任務（沈めて帰る・生きて帰る）は Hud が作らない。
// §7: 毎フレームは spec.key（数を詰めた整数。確保しない）を前の値と比べるだけ。キーが変わった時だけ文を組んで 1 枚の絵に描き直す。
import type Phaser from 'phaser';
import { DEPTH, GAME_WIDTH } from '../config/game-config';
import { TASK_LINE_Y } from '../config/hud-dial-config';
import { TOP_LINE } from '../config/hud-sea-config';
import { HOME_COLOR_TEXT, HUD_COLOR_WARN } from '../config/hud-text-config';
import { OBJECTIVE_LINE_BRIGHT, OBJECTIVE_LINE_COLOR, OBJECTIVE_LINE_PX, OBJECTIVE_LINE_RIM_PX, OBJECTIVE_TAG_PX } from '../config/objective-hud-config';
import type { BoatTelemetry } from '../core/boat-telemetry';
import { layoutRuns, taskRuns } from './line-runs';
import { OBJ_TONE_DONE, OBJ_TONE_WARN, type ObjectiveSpec } from './objective-specs';
import { RichText } from './rich-text';

/** 任務の行の字の上端 y */
export const OBJECTIVE_LINE_Y = TASK_LINE_Y;
/** 字の幅の上限 px（左上の札の右 left から、技能の列の左まで） */
export const objectiveLineMaxPx = (w: number, left: number): number => w - TOP_LINE.right - left;
/** 色の段（ui/objective-specs の OBJ_TONE_*）の字の色と、数の色（同じ色相で一段明るい） */
export const objectiveToneColor = (tone: number): string => (tone === OBJ_TONE_DONE ? HOME_COLOR_TEXT : tone === OBJ_TONE_WARN ? HUD_COLOR_WARN : OBJECTIVE_LINE_COLOR);

export class ObjectiveLine {
  private readonly text: RichText;
  private lastKey = -1;
  /** 左上の札の右端（v0.13.20）: 真ん中に置くと掛かる長い行は、その右へずらす */
  leftLimit = 0;
  private lastLeft = 0;

  constructor(scene: Phaser.Scene, private readonly spec: ObjectiveSpec) {
    this.text = new RichText(scene, OBJECTIVE_LINE_PX, TOP_LINE.rowPx, OBJECTIVE_LINE_RIM_PX).setDepth(DEPTH.hud);
  }

  /** 毎フレーム（数が変わった時と、札の幅が変わった時だけ組み直す） */
  refresh(t: BoatTelemetry): void {
    const key = this.spec.key(t);
    if (key === this.lastKey && this.leftLimit === this.lastLeft) return;
    this.lastKey = key;
    this.lastLeft = this.leftLimit;
    const { text: tx, spec } = this;
    const words = spec.text(t);
    const tone = spec.tone(t);
    const color = objectiveToneColor(tone);
    const lay = layoutRuns(taskRuns(words, OBJECTIVE_LINE_PX, OBJECTIVE_TAG_PX, color, OBJECTIVE_LINE_BRIGHT[tone] ?? color), objectiveLineMaxPx(GAME_WIDTH, this.leftLimit), tx.measure);
    tx.show(words, lay, color);
    tx.place(Math.max(GAME_WIDTH / 2, this.leftLimit + lay.w / 2), OBJECTIVE_LINE_Y);
  }

  /** 今の字の真ん中と半分の幅（端の印が避ける） */
  get centerX(): number {
    return this.text.x;
  }
  get halfW(): number {
    return this.text.displayWidth / 2 + 6;
  }

  destroy(): void {
    this.text.destroy();
  }
}
