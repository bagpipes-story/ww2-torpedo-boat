// 曲がれの合図（v0.13.20。ui/turn-cue）: 方位の付いた命令は、言われた方へ向けたら矢印が消え（できたと分かる）、大きく外れたらまた出る。爆弾の命令は、矢印に従って舵を切っても矢印が反対へ跳ばない。
// 上の 1 行は赤にしない（赤く叫ぶのは板・札・舵輪だけ）。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { BoatTelemetry } from '../src/core/boat-telemetry';
import { TURN_ANY, TURN_LEFT, TURN_NONE, TURN_READY, TURN_RIGHT, TURN_TO, createHudView, type HudView } from '../src/core/hud-view';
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
  it('言われた方へ向けた間だけ obeyed（板が静かになる）', () => {
    const v = createHudView();
    const cue = new TurnCue();
    v.headingDeg = 45;
    cue.write(v, null, AWAY_JA, LINE_ORDER, 0);
    expect(cue.obeyed).toBe(false);
    v.headingDeg = 130;
    cue.write(v, null, AWAY_JA, LINE_ORDER, 0);
    expect(cue.obeyed).toBe(true);
    cue.write(v, null, '投下で転舵', LINE_ORDER, 0);
    expect(cue.obeyed).toBe(false);
  });
  it('頭の名だけが替わっても（航過！ → 掃射！）、向けた事は続く＝ 20 度外れていても、また赤くならない', () => {
    const v = createHudView();
    const cue = new TurnCue();
    const at = (deg: number, text: string): boolean => {
      v.headingDeg = deg;
      cue.write(v, null, text, LINE_ORDER, 0);
      return cue.obeyed;
    };
    expect(at(45, `米PT 航過！ ${AWAY_JA}`)).toBe(false);
    expect(at(125, `米PT 航過！ ${AWAY_JA}`)).toBe(true);
    expect(at(115, `米PT 航過！ ${AWAY_JA}`)).toBe(true);
    expect(at(115, `米PT 掃射！ ${AWAY_JA}`)).toBe(true);
    expect(at(115, `米PT 掃射！ ${AWAY2_JA}`)).toBe(false); // 方位が替われば数え直す
  });
  it('上の 1 行は赤を使わない', () => {
    expect(readFileSync('src/ui/info-line.ts', 'utf8')).not.toContain('TXT_RED');
  });
});

/** 1 本の爆撃: 投下を待つ文 → 落ちてくる文（着弾まで 3.5 秒）を、操舵手（矢印の側へいっぱいに切る）と一緒に進める。戻りは段ごとの矢印の並び（変わった時だけ） */
function run(texts: { ready: string; drop: string }, o: { start: number; bombDeg: number; lag: number }): { ready: number[]; drop: number[]; v: HudView } {
  const v = createHudView();
  v.headingDeg = 0;
  v.homeDeg = NaN;
  const cue = new TurnCue();
  const t = { hud: { bombDeg: NaN } } as unknown as BoatTelemetry;
  let rudder = o.start;
  const phase = (text: string, s: number): number[] => {
    const seen: number[] = [];
    for (let i = 0; i < s * 60; i++) {
      v.headingDeg = (v.headingDeg + rudder * 0.4 + 360) % 360;
      cue.write(v, t, text, LINE_ORDER, rudder);
      if (seen.at(-1) !== v.turn) seen.push(v.turn);
      const want = v.turn === TURN_LEFT ? -1 : v.turn === TURN_RIGHT ? 1 : rudder; // 用意の間は、今の舵のまま待つ
      rudder += Math.max(-o.lag, Math.min(o.lag, want - rudder));
    }
    return seen;
  };
  const ready = phase(texts.ready, 1.6);
  t.hud!.bombDeg = o.bombDeg;
  return { ready, drop: phase(texts.drop, 3.5), v };
}

describe('爆弾の矢印（投下を待つ → 投下の瞬間に片側）', () => {
  const JA = { ready: '爆撃進路 ・ 1 番機 ・ 投下で転舵（旋回中は逆へ）', drop: '爆弾投下！ 旋回と逆へ転舵！' };
  const EN = { ready: 'Bomb run · Plane 1 · Turn at the drop (other way if turning)', drop: 'Bomb away! Turn the other way!' };
  it('投下を待つ間は用意（両側・動かない）だけ。落ちたら片側に 1 回だけ決まり、従って舵を切っても着弾まで変わらない', () => {
    for (const texts of [JA, EN]) {
      for (const start of [-1, -0.4, 0, 0.4, 1]) {
        for (const bombDeg of [20, 170, 200, 340]) {
          for (const lag of [0.02, 0.2, 2]) {
            const r = run(texts, { start, bombDeg, lag });
            expect(r.ready, `${texts.drop} ${start}`).toEqual([TURN_READY]);
            expect(r.drop, `${texts.drop} 舵 ${start} 輪 ${bombDeg} 遅れ ${lag}`).toHaveLength(1);
          }
        }
      }
    }
  });
  /** 落ちている間に文が at(秒) で替わっても、従う舵手の矢印は 1 回だけ */
  const during = (at: (s: number) => string, kind: (s: number) => number = () => LINE_ORDER): number[] => {
    const v = createHudView();
    v.homeDeg = NaN;
    const cue = new TurnCue();
    const t = { hud: { bombDeg: NaN } } as unknown as BoatTelemetry;
    let rudder = 1;
    const seen: number[] = [];
    for (let i = -60; i < 210; i++) {
      v.headingDeg = (v.headingDeg + rudder * 0.4 + 360) % 360;
      if (i === 0) t.hud!.bombDeg = 90;
      cue.write(v, t, i < 0 ? JA.ready : at(i / 60), i < 0 ? LINE_ORDER : kind(i / 60), rudder);
      if (i >= 0 && v.turn !== TURN_NONE && seen.at(-1) !== v.turn) seen.push(v.turn);
      const want = v.turn === TURN_LEFT ? -1 : v.turn === TURN_RIGHT ? 1 : rudder;
      rudder += Math.max(-0.05, Math.min(0.05, want - rudder));
    }
    return seen;
  };
  it('落ちてくる間に、同じ行の後ろの物（僚艇の HP と「被弾！」・浅瀬の m・暴風）が替わっても、付いても取れても、決めた側は変わらない', () => {
    for (const fall of ['爆弾投下！ 旋回と逆へ転舵！', '爆弾投下（僚艇へ）！ 転舵して連れて逃げよ', 'Bomb away! Turn the other way!']) {
      const plain = during(() => fall);
      expect(plain, fall).toHaveLength(1);
      expect(during((s) => `${fall} ・ 僚艇 ${s > 1 && s < 2 ? '被弾！ ' : ''}HP ${s < 1 ? 100 : 91}`), fall).toEqual(plain);
      expect(during((s) => `${fall} ・ 浅瀬 ${250 - 50 * Math.floor(s * 2)} m 減速`), fall).toEqual(plain);
      expect(during((s) => (s < 0.8 ? `${fall} ・ 浅瀬 100 m 減速` : s < 1.6 ? fall : `${fall} ・ 暴風 18 kt 以下`)), fall).toEqual(plain);
    }
  });
  it('ほかの知らせが一瞬 行を取っても、同じ爆弾が空にある間は決めた側のまま', () => {
    const fall = '爆弾投下！ 旋回と逆へ転舵！';
    expect(during((s) => (s > 0.8 && s < 1.1 ? '沿岸砲！' : fall), (s) => (s > 0.8 && s < 1.1 ? LINE_INFO : LINE_ORDER))).toEqual([TURN_LEFT]);
  });
  it('「旋回と逆へ」は、投下の瞬間に曲がっていた側の反対', () => {
    expect(run(JA, { start: 1, bombDeg: 90, lag: 0.2 }).drop).toEqual([TURN_LEFT]);
    expect(run(JA, { start: -1, bombDeg: 270, lag: 0.2 }).drop).toEqual([TURN_RIGHT]);
    expect(run(EN, { start: 1, bombDeg: 90, lag: 0.2 }).drop).toEqual([TURN_LEFT]);
  });
  it('ただの「転舵！」は、海の上の輪（爆弾の落ちる点）から離れる側', () => {
    for (const drop of ['爆弾投下！ 転舵！', 'Bomb away! Turn!', 'Bomb at the VIP boat! Turn, lead it clear']) {
      const at = (bombDeg: number): number[] => run({ ready: JA.ready, drop }, { start: 0, bombDeg, lag: 0.2 }).drop;
      expect(at(40), drop).toEqual([TURN_LEFT]);
      expect(at(320), drop).toEqual([TURN_RIGHT]);
    }
  });
  it('次の 1 発は決め直す。夜の水上機の「爆撃進路！ 転舵でかわせ」は、今すぐどちらへでも', () => {
    const v = createHudView();
    v.headingDeg = 0;
    const cue = new TurnCue();
    const t = { hud: { bombDeg: 40 } } as unknown as BoatTelemetry;
    const at = (text: string, deg = 0): number => {
      v.headingDeg = deg;
      cue.write(v, t, text, LINE_ORDER, 0);
      return v.turn;
    };
    expect(at('爆弾投下！ 転舵！')).toBe(TURN_LEFT);
    expect(at(JA.ready)).toBe(TURN_READY);
    t.hud!.bombDeg = 300;
    expect(at('爆弾投下！ 転舵！')).toBe(TURN_RIGHT);
    for (const s of ['爆撃進路！転舵でかわせ', 'Bomb run! Turn to evade']) expect(at(s), s).toBe(TURN_ANY);
  });
});
