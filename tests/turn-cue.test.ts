// 曲がれの合図（v0.13.20。ui/turn-cue）: 方位の付いた命令は、言われた方へ向けたら矢印が消え（できたと分かる）、大きく外れたらまた出る。上の 1 行は赤にしない（赤く叫ぶのは板・札・舵輪だけ）。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TURN_NONE, TURN_TO, createHudView } from '../src/core/hud-view';
import { LINE_INFO, LINE_ORDER } from '../src/ui/line-level';
import { TurnCue } from '../src/ui/turn-cue';

const AWAY_JA = '南東へ全速で転舵';
const AWAY2_JA = '北へ全速で転舵';

describe('曲がれの矢印', () => {
  it('向けたら消え、28 度を超えて外れたらまた出る（14〜28 度の間でちらつかない）', () => {
    const v = createHudView();
    const cue = new TurnCue();
    const at = (deg: number, text: string = AWAY_JA): number => {
      v.headingDeg = deg;
      cue.write(v, null, text, LINE_ORDER, 0);
      return v.turn;
    };
    expect(at(45)).toBe(TURN_TO);
    expect(v.turnDeg).toBe(135);
    expect(at(115)).toBe(TURN_TO);
    expect(at(125)).toBe(TURN_NONE);
    expect(at(110)).toBe(TURN_NONE);
    expect(at(160)).toBe(TURN_NONE);
    expect(at(165)).toBe(TURN_TO);
    expect(at(135)).toBe(TURN_NONE);
    // 命令が替われば数え直す。0 度をまたいでも同じ
    expect(at(340, AWAY2_JA)).toBe(TURN_TO);
    expect(at(350, AWAY2_JA)).toBe(TURN_NONE);
    expect(at(27, AWAY2_JA)).toBe(TURN_NONE);
  });
  it('英語も同じ・板でない行では出さない', () => {
    const v = createHudView();
    const cue = new TurnCue();
    v.headingDeg = 0;
    cue.write(v, null, 'Turn SE at full speed', LINE_ORDER, 0);
    expect([v.turn, v.turnDeg]).toEqual([TURN_TO, 135]);
    cue.write(v, null, 'Turn SE at full speed', LINE_INFO, 0);
    expect(v.turn).toBe(TURN_NONE);
  });
  it('上の 1 行は赤を使わない', () => {
    expect(readFileSync('src/ui/info-line.ts', 'utf8')).not.toContain('TXT_RED');
  });
});
