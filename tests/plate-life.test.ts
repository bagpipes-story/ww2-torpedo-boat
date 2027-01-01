// 命令の板の一生（ui/plate-life。v0.13.20）: 出たら 1.2 秒は読める・できたら静かな姿で 0.5 秒・外れたらまた赤・速さの限りが入れ替わっても低い方を出し続ける。
import { describe, expect, it } from 'vitest';
import { PLATE_LIFE, PlateLife, type PlateWant } from '../src/ui/plate-life';
import { lineShape } from '../src/ui/line-split';

const DT = 1 / 60;
const NONE: PlateWant = { act: '', why: '', red: false, holdS: Infinity, shape: '', kt: NaN };
const want = (act: string, o: Partial<PlateWant> = {}): PlateWant => ({ ...NONE, act, why: 'わけ', shape: lineShape(act), ...o });
const TURN = want('南東へ全速で転舵', { red: true });
const STORM = want('18 kt 以下に減速！', { kt: 18, holdS: 5 });
const SHOAL = want('12 kt 以下に減速！', { kt: 12 });

interface Run { act: string; red: boolean; calm: boolean; s: number }
/** 秒 s の間 同じ命令を渡す。戻りは板の姿の並び（変わった時だけ） */
const drive = (l: PlateLife, w: PlateWant, s: number, obeyed = false, over = NaN): Run[] => {
  const out: Run[] = [];
  for (let i = 0; i < Math.round(s / DT); i++) {
    l.step(w, obeyed, over, DT);
    const last = out.at(-1);
    if (last && last.act === l.act && last.red === l.red && last.calm === l.calm) last.s += DT;
    else out.push({ act: l.act, red: l.red, calm: l.calm, s: DT });
  }
  return out;
};

describe('最短 1.2 秒', () => {
  it('一瞬で消えた命令も、静かな姿で 1.2 秒まで読める', () => {
    const l = new PlateLife();
    drive(l, TURN, 0.2);
    const r = drive(l, NONE, 3);
    expect(r.map((x) => [x.act !== '', x.calm])).toEqual([[true, true], [false, false]]);
    expect(0.2 + r[0]!.s).toBeCloseTo(PLATE_LIFE.minS, 1);
  });
  it('赤い命令は、言われなくなったらすぐ消える。琥珀（減速・止まれ・識別）は「できた」を半秒見せる', () => {
    const l = new PlateLife();
    drive(l, TURN, 3);
    expect(drive(l, NONE, 0.1).at(-1)!.act).toBe('');
    for (const w of [STORM, want('あと 4 秒で止まれ'), want('識別せよ 5')]) {
      drive(l, w, 3);
      const r = drive(l, NONE, 5);
      expect([r[0]!.act, r[0]!.calm]).toEqual([w.act, true]);
      expect(r[0]!.s).toBeCloseTo(PLATE_LIFE.calmS, 1);
    }
  });
  it('赤い命令は待たせない', () => {
    const l = new PlateLife();
    drive(l, STORM, 0.1);
    drive(l, TURN, DT);
    expect([l.act, l.red]).toEqual([TURN.act, true]);
  });
});

describe('できた命令', () => {
  it('向けたら、赤でも即座に静かになり、0.5 秒（生まれてから 1.2 秒）で上の 1 行へ移る。大きく外れたら、また赤で出る', () => {
    const l = new PlateLife();
    drive(l, TURN, 0.3);
    const r = drive(l, TURN, 2, true);
    expect(r[0]).toMatchObject({ act: TURN.act, calm: true });
    expect(0.3 + r[0]!.s).toBeCloseTo(PLATE_LIFE.minS, 1);
    expect([l.act, l.moved]).toEqual(['', true]);
    drive(l, TURN, DT, false);
    expect([l.act, l.red, l.calm, l.moved]).toEqual([TURN.act, true, false, false]);
    drive(l, TURN, 2);
    expect(drive(l, TURN, 2, true)[0]!.s).toBeCloseTo(PLATE_LIFE.calmS, 1); // もう 1.2 秒は過ぎている
  });
  it('静かな間に外れたら、そのまま赤へ戻る（出直さない）', () => {
    const l = new PlateLife();
    drive(l, TURN, 1);
    drive(l, TURN, 0.2, true);
    expect(l.calm).toBe(true);
    drive(l, TURN, DT);
    expect([l.act, l.calm, l.moved]).toEqual([TURN.act, false, false]);
  });
});

describe('別の命令に替わる時', () => {
  it('「あと 1 秒で止まれ」→「今すぐ止まれ！」→「全速で走り 投下で転舵」: 静かな姿（できた）を挟まず、その場で替わる', () => {
    const l = new PlateLife();
    drive(l, want('あと 3 秒で止まれ'), 2);
    for (const w of [want('今すぐ止まれ！'), want('全速で走り 投下で転舵', { holdS: 5 })]) {
      const r = drive(l, w, 2.5);
      expect(r).toHaveLength(1);
      expect(r[0]).toMatchObject({ act: w.act, calm: false });
    }
    // 1.2 秒より若くても、逆の事を言う板は残さない
    drive(l, want('今すぐ止まれ！'), 0.3);
    drive(l, want('全速で走り 投下で転舵'), DT);
    expect([l.act, l.calm]).toEqual(['全速で走り 投下で転舵', false]);
    // 速さの命令 → 識別 → 速さの命令も同じ
    for (const w of [STORM, want('識別せよ 5'), STORM]) {
      expect(drive(l, w, 1.5).map((x) => [x.act, x.calm])).toEqual([[w.act, false]]);
    }
    expect(drive(l, NONE, 0.1)[0]!.calm).toBe(true); // もう何も言われていない＝できた
  });
  it('守るまで出す浅瀬の減速は、超えている間はほかの琥珀に譲らない', () => {
    const l = new PlateLife();
    drive(l, SHOAL, 2, false, 12);
    drive(l, want('識別せよ 5'), 0.5, false, 12);
    expect([l.act, l.calm]).toEqual([SHOAL.act, false]);
    drive(l, want('識別せよ 5'), DT);
    expect(l.act).toBe('識別せよ 5');
  });
});

describe('速さの限り', () => {
  it('暴風の減速は 5 秒で言い終え、同じ形の文の浅瀬の減速は、その後でも板に出る', () => {
    const l = new PlateLife();
    const r = drive(l, STORM, 7);
    expect(r[0]!.s).toBeCloseTo(5, 1);
    expect(l.moved).toBe(true);
    drive(l, SHOAL, DT);
    expect([l.act, l.moved]).toEqual([SHOAL.act, false]);
    expect(drive(l, SHOAL, 20)).toHaveLength(1); // 守るまで
  });
  it('入れ替わる 2 つの限りの間、板は低い方のまま（高い方は上の 1 行＝other）', () => {
    const l = new PlateLife();
    drive(l, SHOAL, 1, false, 12);
    for (let k = 0; k < 6; k++) {
      expect(drive(l, STORM, 0.7, false, 12).map((x) => x.act)).toEqual([SHOAL.act]);
      expect(l.other).toBe(true);
      expect(drive(l, SHOAL, 0.7, false, 12).map((x) => x.act)).toEqual([SHOAL.act]);
      expect(l.other).toBe(false);
    }
  });
  it('低い方が過ぎれば 2.5 秒で高い方へ。もっと低い限りは待たせない', () => {
    const l = new PlateLife();
    drive(l, SHOAL, 1);
    const r = drive(l, STORM, 4);
    expect(r.map((x) => x.act)).toEqual([SHOAL.act, STORM.act]);
    expect(r[0]!.s).toBeCloseTo(PLATE_LIFE.slowKeepS, 1);
    drive(l, SHOAL, DT);
    expect(l.act).toBe(SHOAL.act);
  });
  it('限りのすぐ上と下を針が揺れても、板はちらつかない: 静まるのは 1 回だけ早く、すぐまた破ったら、1 秒続けて守るまで琥珀のまま', () => {
    const l = new PlateLife();
    drive(l, SHOAL, 2, false, 12);
    const seen: Run[] = [];
    for (let k = 0; k < 30; k++) seen.push(...drive(l, NONE, 0.15), ...drive(l, SHOAL, 0.15, false, 12));
    seen.push(...drive(l, NONE, 4));
    const changes = seen.filter((x, i) => i === 0 || x.act !== seen[i - 1]!.act || x.calm !== seen[i - 1]!.calm);
    expect(changes.map((x) => (x.act === '' ? 'none' : x.calm ? 'calm' : 'hot'))).toEqual(['calm', 'hot', 'calm', 'none']);
  });
  it('しばらく守った後は、初めてと同じ', () => {
    const l = new PlateLife();
    drive(l, SHOAL, 2);
    drive(l, NONE, 4);
    drive(l, SHOAL, 2);
    expect(l.act).toBe(SHOAL.act);
    drive(l, NONE, DT);
    expect(l.calm).toBe(true);
  });
  it('守るまで出す限り（浅瀬）は、ほかの知らせが行を取っても、超えている間は消えない', () => {
    const l = new PlateLife();
    drive(l, SHOAL, 2, false, 12);
    const r = drive(l, NONE, 5, false, 12);
    expect(r).toHaveLength(1);
    expect([l.act, l.calm]).toEqual([SHOAL.act, false]);
    expect(drive(l, NONE, 2).at(-1)!.act).toBe('');
  });
});
